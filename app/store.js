// 設定與頁面儲存。頁面是 vault 裡的 .md（kepano 的做法：用 categories 屬性分類），本機另留一份鏡像，vault 讀不到時仍可編輯。
const fs = require('fs'), path = require('path'), os = require('os');
const CAT = 'Workflows', HEAD = /^\uFEFF?---\r?\n([\s\S]*?)\r?\n---[ \t]*\r?\n(?:[ \t]*\r?\n)?/;
const pad = n => String(n).padStart(2, '0');
const today = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const expand = p => p ? p.replace(/^~(?=$|[\/\\])/, os.homedir()) : '';
const clean = t => t.normalize('NFC').replace(/[\\/:*?"<>|#^[\]\u0000-\u001f]/g, ' ').replace(/\s+/g, ' ').trim().replace(/^\.+/, '').slice(0, 80).trim().replace(/^(con|prn|aux|nul|com\d|lpt\d)(?=$|\.| )/i, '_$1') || '未命名'; // 最後一段：Windows 保留的檔名
const newHead = () => `---\ncategories:\n  - "[[${CAT}]]"\ncreated: ${today()}\n---\n\n`;
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

module.exports = function (base) {
  const file = n => path.join(base, n);
  function read(name) {
    try { return JSON.parse(fs.readFileSync(file(name), 'utf8')); }
    catch (e) { if (e.code !== 'ENOENT') try { fs.copyFileSync(file(name), file(name + '.bad')); } catch {} return null; } // 壞掉的檔案留一份
  }
  function put(p, text) { const t = path.join(path.dirname(p), `.${path.basename(p)}.tmp`); fs.writeFileSync(t, text); for (let i = 0; ; i++) try { return fs.renameSync(t, p); } catch (e) { // Windows：檔案正被 Obsidian 或防毒軟體讀取時會失敗，稍等再試
    if (i > 4 || !['EPERM', 'EACCES', 'EBUSY'].includes(e.code)) { try { fs.unlinkSync(t); } catch {} throw e; } Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 40); } }
  function write(name, data) { fs.mkdirSync(base, { recursive: true }); put(file(name), JSON.stringify(data, null, 1)); }
  let defaults = {}; try { defaults = JSON.parse(fs.readFileSync(path.join(__dirname, 'defaults.json'), 'utf8')); } catch {}
  const config = () => ({ vault: '', pagesDir: 'Notes', ...defaults, ...read('config.json'), brief: { dir: '', start: '<!-- brief:start', end: '<!-- brief:end', ...defaults.brief, ...(read('config.json') || {}).brief } });
  const setConfig = o => write('config.json', { ...read('config.json'), ...o });

  let known = new Map(), dir = null; // id → { file, title, text, head, m }
  const open = p => { const t = fs.readFileSync(p, 'utf8'), m = t.match(HEAD); return { head: m ? m[0] : '', text: m ? t.slice(m[0].length) : t, m: fs.statSync(p).mtimeMs, fm: m ? m[1] : '' }; };
  const isPage = fm => new RegExp(`^categories:[^\\n]*(?:\\n[ \\t]*-[^\\n]*)*\\[\\[(?:[^\\]]*/)?${CAT}(?:\\|[^\\]]*)?\\]\\]`, 'm').test(fm);
  function free(title, own) { const b = clean(title); for (let i = 1; ; i++) { const n = (i === 1 ? b : `${b} ${i}`) + '.md', p = path.join(dir, n); if (p === own || !fs.existsSync(p) || own && p.toLowerCase() === own.toLowerCase()) return p; } }
  const other = new Map(); // 不是頁面的筆記：沒變就不再讀
  function scan(map, mirror = []) {
    const ids = new Map(Object.entries(map || {}).map(([id, n]) => [n, id])), out = new Map();
    for (const n of fs.readdirSync(dir)) { if (n.startsWith('.') || !n.endsWith('.md')) continue; const p = path.join(dir, n), id = ids.get(n.normalize('NFC')); let o;
      try { const s = fs.statSync(p), k = s.mtimeMs + ':' + s.size; if (!id && (other.get(n) === k || process.platform === 'darwin' && s.size && !s.blocks)) continue; // 還在 iCloud 的先略過，不卡住畫面
        o = open(p); if (!isPage(o.fm)) { other.set(n, k); continue; } }
      catch { const b = id && mirror.find(x => x.id === id); if (b) out.set(id, { file: p, title: b.title, text: b.text, head: '', m: 0 }); continue; } // 讀不到就用本機鏡像
      out.set(id || uid(), { file: p, title: n.slice(0, -3).normalize('NFC'), ...o }); }
    return out;
  }
  const names = () => Object.fromEntries([...known].map(([id, k]) => [id, path.basename(k.file).normalize('NFC')]));
  const result = (order, active, error) => { const at = id => { const i = order.indexOf(id); return i < 0 ? 1e9 : i; }; return { pages: [...known].sort((a, b) => at(a[0]) - at(b[0])).map(([id, k]) => ({ id, title: k.title, text: k.text })), active, error }; };

  function load() {
    let s = read('pages.json'); if (!s) { const d = read('draft.json'); s = d ? { pages: [{ id: uid(), title: '草稿', text: d.text }] } : {}; } // 1.1 以前只有一份草稿
    const v = expand(config().vault); known = new Map(); dir = null;
    const local = s.pages || []; if (!v) return { pages: local, active: s.active };
    try { fs.accessSync(v, fs.constants.R_OK | fs.constants.W_OK); dir = path.join(v, config().pagesDir); fs.mkdirSync(dir, { recursive: true }); known = scan(s.vaulted === v ? s.map : null, local); }
    catch (e) { dir = null; return { pages: local, active: s.active, error: `知識庫資料夾無法使用（${e.code || e.message}），頁面暫時只存在這台電腦。` }; }
    // 第一次接上這個 vault，或離線時改過：把本機版本寫進去
    if (local.length && (s.vaulted !== v || s.pending)) { if (s.vaulted !== v) write(`pages-backup-${Date.now()}.json`, s); const r = save({ pages: s.vaulted === v ? local : [...local, ...result([], null).pages], active: s.active }, s.vaulted === v ? s.at : 0); if (r.error) return { pages: local, active: s.active, error: r.error }; }
    return result(local.map(p => p.id), s.active);
  }
  // 依差異寫檔：新增、改名、改內容；刪除的移到 vault 的 .trash
  function save({ pages, active }, since) {
    let note = '', error = ''; const v = expand(config().vault);
    if (dir) try {
      for (const p of pages) { let k = known.get(p.id);
        if (!k) { const f = free(p.title), head = newHead(); put(f, head + p.text); known.set(p.id, { file: f, title: p.title, text: p.text, head, m: fs.statSync(f).mtimeMs }); continue; }
        if (k.text !== p.text) { let d = null; try { d = open(k.file); } catch (e) { if (e.code !== 'ENOENT') throw e; }
          const newer = since === undefined ? d && d.m !== k.m && d.text !== k.text : d && since && d.m > since; if (d) k.head = d.head; // Obsidian 改過的屬性保留
          if (newer && d.text !== p.text) { const c = new Date(), f = free(`${p.title}（Obsidian 版本 ${pad(c.getHours())}${pad(c.getMinutes())}）`); put(f, d.head + d.text); note = `「${p.title || '未命名'}」在 Obsidian 也改過，那一版已另存成「${path.basename(f, '.md')}」。`; }
          put(k.file, k.head + p.text); k.text = p.text; k.m = fs.statSync(k.file).mtimeMs; }
        if (k.title !== p.title) { const f = free(p.title, k.file); if (f !== k.file && fs.existsSync(k.file)) { fs.renameSync(k.file, f); k.file = f; } k.title = p.title; } }
      const live = new Set(pages.map(p => p.id));
      for (const [id, k] of [...known]) if (!live.has(id)) { const t = path.join(v, '.trash'); fs.mkdirSync(t, { recursive: true }); let f = path.join(t, path.basename(k.file)); if (fs.existsSync(f)) f = f.replace(/\.md$/, ` ${Date.now()}.md`); if (fs.existsSync(k.file)) fs.renameSync(k.file, f); known.delete(id); }
    } catch (e) { error = `頁面沒有寫進知識庫（${e.code || e.message}），已先存在這台電腦。`; }
    try { write('pages.json', { pages, active, at: Date.now(), ...(dir ? { vaulted: v, map: names(), pending: !!error } : (({ vaulted, map }) => vaulted ? { vaulted, map, pending: true } : {})(read('pages.json') || {})) }); } catch (e) { error = '頁面未儲存：' + e.message; }
    return { error, note };
  }
  // 回到視窗時看 Obsidian 有沒有改過；沒變回傳 null
  function refresh() {
    if (!dir) return null; let now; try { now = scan(names(), result([]).pages); } catch { return null; }
    if (now.size === known.size && [...now].every(([id, k]) => known.has(id) && known.get(id).text === k.text && path.basename(known.get(id).file) === path.basename(k.file))) return null;
    const s = read('pages.json') || {}, old = known; known = now; for (const [id, k] of known) { const o = old.get(id); if (o && path.basename(o.file) === path.basename(k.file)) k.title = o.title; }
    return result((s.pages || []).map(p => p.id), s.active);
  }
  return { read, write, config, setConfig, expand, load, save, refresh };
};
