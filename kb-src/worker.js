// 知識庫索引程序：掃描 vault、解析屬性、計算向量、搜尋。只讀 vault，索引只寫進 app 自己的資料夾，全程不連網。
import fs from 'node:fs'; import path from 'node:path'; import os from 'node:os'; import crypto from 'node:crypto'; import { pathToFileURL } from 'node:url';
import * as yaml from 'js-yaml'; import { Converter } from 'opencc-js/t2cn'; import * as ort from 'onnxruntime-web';

const DIM = 512, MODEL = 'bge-small-zh-v1.5-q/1', SKIP = new Set(['.obsidian', '.trash', '.git', 'node_modules', 'Templates', 'Categories', 'Attachments']);
const QUERY = '为这个句子生成表示以用于检索相关文章：';
const port = process.parentPort, sleep = ms => new Promise(r => setTimeout(r, ms));
const emit = d => port.postMessage({ ev: 'status', ...d });
const simp = Converter({ from: 'twp', to: 'cn' });
let vault = null, data = null, root = null, notes = new Map(), vec = new Map(), gen = 0, watcher = null, modelError = '', progress = { done: 0, total: 0 }, scanError = '', dirty = false;

/* ---- 向量模型 ---- */
let session = null, vocab; const jobs = { hi: [], lo: [] }; let running = false;
async function loadModel() {
  ort.env.wasm.numThreads = Math.max(1, Math.min(4, Math.floor(os.cpus().length / 2)));
  ort.env.wasm.wasmPaths = pathToFileURL(path.join(root, 'vendor')).href + '/'; ort.env.logLevel = 'error';
  vocab = new Map(fs.readFileSync(path.join(root, 'model/vocab.txt'), 'utf8').split('\n').map((t, i) => [t, i]));
  session = await ort.InferenceSession.create(fs.readFileSync(path.join(root, 'model/bge.onnx')));
}
function tokens(text, max = 384) { // BERT WordPiece；繁體先轉簡體，模型以簡體訓練
  const t = simp(text).toLowerCase().normalize('NFD').replace(/\p{Mn}/gu, ''), out = [101];
  for (const w of t.match(/[\u3400-\u9fff\uf900-\ufaff]|[\p{P}\p{S}]|[^\s\p{P}\p{S}\u3400-\u9fff\uf900-\ufaff]+/gu) || []) {
    if (out.length >= max - 1) break; if (w.length > 100) { out.push(100); continue; }
    const sub = []; for (let i = 0; i < w.length;) { let j = w.length, id; while (j > i && (id = vocab.get((i ? '##' : '') + w.slice(i, j))) === undefined) j--; if (j === i) { sub.splice(0, sub.length, 100); break; } sub.push(id); i = j; }
    out.push(...sub);
  }
  out.length = Math.min(out.length, max - 1); out.push(102); return out;
}
async function infer(text) {
  const ids = tokens(text), n = ids.length, t = f => new ort.Tensor('int64', BigInt64Array.from(ids, f), [1, n]);
  const r = await session.run({ input_ids: t(BigInt), attention_mask: t(() => 1n), token_type_ids: t(() => 0n) }), o = r[session.outputNames[0]].data;
  let l = 0; for (let i = 0; i < DIM; i++) l += o[i] * o[i]; l = Math.sqrt(l) || 1;
  const v = new Int8Array(DIM); for (let i = 0; i < DIM; i++) v[i] = Math.max(-127, Math.min(127, Math.round(o[i] / l * 400))); return v; // 壓成 1/4 大小
}
function embed(text, hi) { return new Promise((ok, no) => { jobs[hi ? 'hi' : 'lo'].push([text, ok, no]); pump(); }); }
async function pump() { if (running) return; running = true; let j; while ((j = jobs.hi.shift() || jobs.lo.shift())) { try { j[1](await infer(j[0])); } catch (e) { j[2](e); } await new Promise(r => setImmediate(r)); /* 讓出事件迴圈，單執行緒時搜尋才插得進來 */ } running = false; }
const norm = v => { let s = 0; for (let i = 0; i < DIM; i++) s += v[i] * v[i]; return Math.sqrt(s) || 1; };
const cos = (a, na, b) => { let s = 0, q = 0; for (let i = 0; i < DIM; i++) { s += a[i] * b[i]; q += b[i] * b[i]; } return s / (na * Math.sqrt(q) || 1); };

/* ---- 筆記解析 ---- */
const flat = x => x == null ? [] : Array.isArray(x) ? (x.length === 1 && Array.isArray(x[0]) && x[0].length === 1 && typeof x[0][0] === 'string' ? [`[[${x[0][0]}]]`] : x.flatMap(flat)) : typeof x === 'object' ? [JSON.stringify(x)] : [String(x)];
const bare = s => s.replace(/^\[\[|\]\]$/g, '').split('|').pop().split('/').pop().trim();
function parse(rel, text) {
  const m = text.match(/^\uFEFF?---\r?\n([\s\S]*?)\r?\n---[ \t]*(?:\r?\n|$)/); let fm = {}, body = text;
  if (m) { body = text.slice(m[0].length); try { const y = yaml.load(m[1], { schema: yaml.CORE_SCHEMA }); if (y && typeof y === 'object' && !Array.isArray(y)) fm = y; } catch { fm = {}; } }
  body = body.replace(/^[ \t]*!\[\[[^\]]*\.base[^\]]*\]\][ \t]*$/gm, ''); // Obsidian 的資料庫檢視只在 Obsidian 有用
  const title = path.basename(rel, '.md'), alias = flat(fm.aliases ?? fm.alias).map(s => s.trim().toLowerCase()), cats = [...new Set(flat(fm.categories ?? fm.category).map(bare).filter(Boolean))];
  const inline = [...body.replace(/```[\s\S]*?```/g, '').matchAll(/(?:^|\s)#([\p{L}\p{N}_\/-]*\p{L}[\p{L}\p{N}_\/-]*)/gu)].map(x => x[1]);
  const tags = [...new Set([...flat(fm.tags).map(s => s.replace(/^#/, '')), ...inline].filter(Boolean))];
  if (!cats.length && tags.some(t => /^(daily|weekly|monthly|quarterly|yearly)$/.test(t))) cats.push('Daily'); // 日記沒有 categories，另成一類
  const d = (flat(fm.date)[0] || flat(fm.created)[0] || (title.match(/\d{4}-\d{2}-\d{2}/) || [''])[0]).slice(0, 10);
  const links = [...text.matchAll(/\[\[([^\]|#\n]+)/g)].map(x => x[1].split('/').pop().trim().toLowerCase());
  return { rel, title, alias, fm, body, cats, tags, date: /^\d{4}-\d{2}/.test(d) ? d : '', links: new Set(links), low: simp((title + '\n' + body + '\n' + alias.join(' ')).toLowerCase()) };
}
function chunks(n) { // 依標題與段落切成約 320 字，帶上標題給模型參考
  const out = []; let head = '', buf = '', pos = 0, start = 0;
  const flush = () => { const t = buf.trim(); if (t.replace(/[\s\p{P}\p{S}]/gu, '').length >= 4) out.push({ at: start, text: `${n.title}${head ? '｜' + head : ''}\n${t}` }); buf = ''; };
  for (const line of n.body.split('\n')) {
    const h = line.match(/^#{1,6}\s+(.*)/); if (h) { flush(); head = h[1].slice(0, 60); }
    for (let i = 0; i < Math.max(line.length, 1); i += 320) { const part = line.slice(i, i + 320); if (buf && buf.length + part.length > 320) flush(); if (!buf) start = pos + i; buf += part + '\n'; }
    pos += line.length + 1;
  }
  flush(); out.length = Math.min(out.length, 200); if (!out.length) /* 超長的紀錄檔只取前段做語意，關鍵字仍搜全文 */ out.push({ at: 0, text: n.title });
  for (const c of out) c.h = crypto.createHash('sha1').update(c.text).digest('base64').slice(0, 20); return out;
}

/* ---- 索引檔：index.json 記雜湊順序，vectors.bin 依序放向量 ---- */
const key = () => crypto.createHash('sha1').update(vault).digest('hex').slice(0, 12);
function loadIndex() { vec = new Map(); try {
  const d = path.join(data, 'kb', key()), i = JSON.parse(fs.readFileSync(path.join(d, 'index.json'), 'utf8')), b = fs.readFileSync(path.join(d, i.bin));
  if (i.model === MODEL && b.length === i.hashes.length * DIM) i.hashes.forEach((h, k) => vec.set(h, new Int8Array(b.buffer, b.byteOffset + k * DIM, DIM))); } catch { /* 沒有或壞掉就重建 */ } }
function saveIndex() {
  const live = new Set(); for (const n of notes.values()) for (const c of n.chunks) live.add(c.h); const hs = [...vec.keys()].filter(h => live.has(h)), b = Buffer.alloc(hs.length * DIM);
  hs.forEach((h, k) => b.set(new Uint8Array(vec.get(h).buffer, vec.get(h).byteOffset, DIM), k * DIM));
  const d = path.join(data, 'kb', key()); fs.mkdirSync(d, { recursive: true }); const bin = `vectors-${Date.now()}.bin`, f = path.join(d, 'index.json');
  fs.writeFileSync(path.join(d, bin), b); fs.writeFileSync(f + '.tmp', JSON.stringify({ model: MODEL, bin, hashes: hs })); fs.renameSync(f + '.tmp', f);
  for (const x of fs.readdirSync(d)) if (/^vectors-\d+\.bin$/.test(x) && x !== bin) fs.unlinkSync(path.join(d, x));
  dirty = false;
}

/* ---- 掃描 ---- */
async function walk(dir, out = []) {
  for (const e of await fs.promises.readdir(dir, { withFileTypes: true })) { if (e.name.startsWith('.') || (dir === vault && SKIP.has(e.name))) continue; const p = path.join(dir, e.name);
    if (e.isDirectory()) await walk(p, out); else if (e.isFile() && e.name.endsWith('.md')) out.push(p); } return out;
}
let scanning = null, again = false;
function scan() { if (scanning) { again = true; return scanning; } const g = gen; return scanning = (async () => { do { again = false; await scanOnce(g); } while (again && g === gen); })().finally(() => { scanning = null; }); }
async function scanOnce(g) {
  let files; try { files = await walk(vault); scanError = ''; } catch (e) { scanError = { ENOENT: '找不到知識庫資料夾。', EPERM: process.platform !== 'darwin' ? '沒有權限讀取知識庫資料夾。' : 'macOS 不允許讀取知識庫資料夾。請到「系統設定 > 隱私權與安全性 > 檔案與檔案夾」允許這個 app。', EACCES: '沒有權限讀取知識庫資料夾。' }[e.code] || e.message; emit(status()); return; }
  const seen = new Set(); let changed = false, failed = 0;
  for (let i = 0; i < files.length; i += 16) { if (g !== gen) return;
    await Promise.all(files.slice(i, i + 16).map(async p => { const rel = path.relative(vault, p).split(path.sep).join('/').normalize('NFC'); seen.add(rel);
      try { const s = await fs.promises.stat(p), o = notes.get(rel); if (o && o.m === s.mtimeMs && o.size === s.size) return; const t = await fs.promises.readFile(p, 'utf8'); if (g !== gen) return;
        const n = parse(rel, t); Object.assign(n, { m: s.mtimeMs, size: s.size, file: p, chunks: chunks(n) }); notes.set(rel, n); changed = true; } catch (e) { if (e.code === 'ENOENT') seen.delete(rel); else failed++; } })); }
  if (g !== gen) return; for (const r of [...notes.keys()]) if (!seen.has(r)) { notes.delete(r); changed = true; }
  if (failed) scanError = `有 ${failed} 個檔案讀不到，可能還在從 iCloud 下載。`; if (changed) { dirty = true; } emit({ ...status(), changed }); build();
}
let building = false;
async function build() { // 新的先算；每算一段就讓出時間，搜尋不會卡住
  if (building || modelError) return; building = true; const g = gen; let last = Date.now();
  try { if (!session) await loadModel();
    for (;;) { const todo = []; let total = 0; for (const n of [...notes.values()].sort((a, b) => b.date < a.date ? -1 : 1)) for (const c of n.chunks) { total++; if (!vec.has(c.h)) todo.push(c); }
      progress = { done: total - todo.length, total }; emit(status()); if (!todo.length || g !== gen) break; const v0 = scanStamp();
      for (const c of todo) { if (g !== gen) return; if (!vec.has(c.h)) { vec.set(c.h, await embed(c.text)); dirty = true; } progress.done++;
        if (Date.now() - last > 1000 && progress.done % 5 === 0) emit(status()); if (Date.now() - last > 30000) { saveIndex(); last = Date.now(); } if (scanStamp() !== v0) break; } }
    if (dirty && g === gen) saveIndex();
  } catch (e) { modelError = e.message; } finally { building = false; emit(status()); if (g !== gen && vault) build(); }
}
let stamp = 0; const scanStamp = () => stamp;
const status = () => ({ vault, notes: notes.size, ...progress, ready: !modelError && progress.total > 0 && progress.done >= progress.total, error: scanError, modelError });

/* ---- 查詢 ---- */
const row = n => ({ rel: n.rel, title: n.title, date: n.date, cats: n.cats, tags: n.tags.slice(0, 8), m: n.m });
const match = (n, f) => (!f.cat || (f.cat === '\0' ? !n.cats.length : n.cats.includes(f.cat))) && (!f.tag || n.tags.some(t => t === f.tag || t.startsWith(f.tag + '/')));
const count = a => { const m = new Map(); a.forEach(x => m.set(x, (m.get(x) || 0) + 1)); return [...m].sort((x, y) => y[1] - x[1] || (x[0] < y[0] ? -1 : 1)); };
const clip = (n, at) => n.body.slice(Math.max(0, at), at + 220).replace(/^\s*(?:#{1,6}|>|[-*+](?: \[.\])?|```\w*)(?=\s|$)/gm, ' ').replace(/!?\[\[(?:[^\]|]*\|)?([^\]]*)\]\]/g, '$1').replace(/\*\*|<!--.*?-->/g, '').replace(/\s+/g, ' ').trim();
const ops = {
  open({ dir, dataDir, appRoot }) { gen++; stamp++; watcher?.close(); watcher = null; vault = dir || null; data = dataDir; root = appRoot; notes = new Map(); progress = { done: 0, total: 0 }; scanError = ''; if (!vault) { vec = new Map(); return status(); }
    loadIndex(); let t; try { watcher = fs.watch(vault, { recursive: true }, (_, f) => { if (f && /(^|[\/\\])\.obsidian/.test(String(f))) return; clearTimeout(t); t = setTimeout(ops.rescan, 1500); }); watcher.on('error', () => {}); } catch { /* 沒有監看也能手動更新 */ }
    const s = scanning; (s || Promise.resolve()).then(scan); return status(); },
  rescan() { if (!vault) return status(); stamp++; scan(); return status(); },
  status,
  list({ cat, tag, sort = 'date', desc = true, limit = 200 }) {
    const all = [...notes.values()], hit = all.filter(n => match(n, { cat, tag })), val = { date: n => n.date, title: n => n.title.toLowerCase(), cats: n => n.cats.join(), tags: n => n.tags.join(), m: n => n.m }[sort] || (n => n.date);
    hit.sort((a, b) => { const x = val(a), y = val(b); if (!x !== !y) return x ? -1 : 1; return (x < y ? -1 : x > y ? 1 : a.title < b.title ? -1 : 1) * (desc ? -1 : 1); }); // 空值永遠在最後
    return { rows: hit.slice(0, limit).map(row), total: hit.length, all: all.length, cats: count(all.flatMap(n => n.cats)), none: all.filter(n => !n.cats.length).length, tags: count(all.filter(n => match(n, { cat })).flatMap(n => n.tags)).slice(0, 60) };
  },
  async search({ q, cat, tag, limit = 50 }) { // 關鍵字與語意各自排名，再合併
    const terms = simp(q.toLowerCase()).split(/\s+/).filter(Boolean); if (!terms.length) return { rows: [] }; const pool = [...notes.values()].filter(n => match(n, { cat, tag })), best = new Map();
    const kw = pool.map(n => { const tl = simp(n.title.toLowerCase()); let s = 0, at = -1; for (const t of terms) { const i = n.low.indexOf(t); if (i < 0) return null; const c = n.low.split(t).length - 1; s += Math.min(c, 5) + (tl.includes(t) ? 12 : 0); if (at < 0) at = Math.max(0, i - n.title.length - 1); } return { n, s, at }; }).filter(Boolean).sort((a, b) => b.s - a.s || (b.n.date < a.n.date ? -1 : 1));
    kw.forEach((x, i) => best.set(x.n, { score: 1 / (20 + i), at: Math.max(0, x.at - 40), why: 'kw' }));
    let semantic = false; if (session && vec.size) { semantic = true; const v = await embed(QUERY + q, true), nv = norm(v);
      const sem = pool.map(n => { let s = -1, at = 0; for (const c of n.chunks) { const e = vec.get(c.h); if (e) { const x = cos(v, nv, e); if (x > s) { s = x; at = c.at; } } } return { n, s, at }; }).sort((a, b) => b.s - a.s).filter((x, _, a) => x.s >= .3 && x.s >= a[0].s - .15).slice(0, 60); // 太遠的不列出
      sem.forEach((x, i) => { const o = best.get(x.n); if (o) { o.score += 1 / (20 + i); o.why = 'both'; } else best.set(x.n, { score: 1 / (20 + i), at: x.at, why: 'sem' }); }); }
    const r = [...best].sort((a, b) => b[1].score - a[1].score); return { rows: r.slice(0, limit).map(([n, b]) => ({ ...row(n), snip: clip(n, b.at), why: b.why })), total: r.length, semantic };
  },
  note({ rel }) { const n = notes.get(rel); if (!n) return null; const me = n.title.toLowerCase(), props = Object.entries(n.fm).map(([k, v]) => [k, flat(v)]).filter(([, v]) => v.length);
    return { ...row(n), file: n.file, body: n.body, props, back: [...notes.values()].filter(o => o !== n && o.links.has(me)).map(row).sort((a, b) => b.date < a.date ? -1 : 1).slice(0, 50), related: related(n) }; },
  resolve({ name }) { const s = name.split('#')[0].split('/').pop().trim().toLowerCase(); for (const n of notes.values()) if (n.title.toLowerCase() === s) return n.rel; for (const n of notes.values()) if (n.alias.includes(s)) return n.rel; return null; }
};
function center(n) { const s = new Float32Array(DIM); let k = 0; for (const c of n.chunks) { const e = vec.get(c.h); if (e) { k++; for (let i = 0; i < DIM; i++) s[i] += e[i]; } } return k ? s : null; }
function related(n) { const a = center(n); if (!a) return []; const na = norm(a), out = []; for (const o of notes.values()) { if (o === n) continue; const b = center(o); if (b) out.push([cos(a, na, b), o]); } return out.sort((x, y) => y[0] - x[0]).slice(0, 6).filter(x => x[0] > .55).map(([s, o]) => ({ ...row(o), score: s })); }
port.on('message', async ({ data: { id, op, args } }) => { try { port.postMessage({ id, ok: await ops[op](args || {}) }); } catch (e) { port.postMessage({ id, err: e.message }); } });
