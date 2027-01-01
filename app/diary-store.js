// 心情日記：寫在 vault 的 Daily/YYYY-MM-DD.md 裡一個有標記的區塊，區塊以外的內容原樣保留。沒有 vault 時存在這台電腦，接上後併入。
const fs = require('fs'), path = require('path');
const MOOD = ['<!-- mood:start -->', '<!-- mood:end -->', '## 心情日記'], HABIT = ['<!-- habits:start -->', '<!-- habits:end -->', '## 習慣'], DAY = /^\d{4}-\d{2}-\d{2}$/;
const fail = m => { throw Error(m); };
function pick(text, [A, Z] = MOOD) { // 區塊內容；沒有區塊回傳 null
  const a = text.indexOf(A); if (a < 0) return null; const z = text.indexOf(Z, a); if (z < 0) fail(`這天的日記區塊不完整，請在 Obsidian 檢查 ${A} 和 ${Z} 標記。`);
  return text.slice(a + A.length, z).replace(/^\r?\n|\r?\n$/g, '');
}
function place(text, body, [A, Z, HEAD] = MOOD) {
  const nl = text.includes('\r\n') ? '\r\n' : '\n', a = text.indexOf(A), block = [A, ...body.split('\n'), Z].join(nl);
  if (a >= 0) return text.slice(0, a) + block + text.slice(text.indexOf(Z, a) + Z.length);
  const m = text.match(/(?:\r?\n)*[ \t]*!\[\[[^\]\n]*\.base[^\]\n]*\]\]\s*$/), at = m ? m.index : text.length, top = text.slice(0, at).replace(/\s+$/, ''); // Obsidian 的資料庫檢視留在最後
  return (top ? top + nl + nl : '') + HEAD + nl + nl + block + nl + (m ? nl + text.slice(at).trim() + nl : '');
}
const tidy = s => String(s || '').normalize('NFC').replace(/<!--|-->/g, '').replace(/\s+/g, ' ').trim().slice(0, 40); // 習慣名稱
const marks = body => (body || '').split(/\r?\n/).map(l => l.match(/^\s*[-*+] \[([ xX])\]\s+(.+?)\s*$/)).filter(Boolean).map(m => ({ name: m[2].normalize('NFC'), on: m[1] !== ' ' }));
const clean = t => t.replace(/\r\n?/g, '\n').replace(/<!-- (mood|habits):(start|end) -->/g, '').replace(/\s+$/, '');
module.exports = function (base, where) { // where()：vault 的 Daily 資料夾，沒有就是空字串
  const local = path.join(base, 'diary'), put = (p, t) => { fs.mkdirSync(path.dirname(p), { recursive: true }); const q = path.join(path.dirname(p), `.${path.basename(p)}.tmp`); fs.writeFileSync(q, t); fs.renameSync(q, p); };
  function raw(p) { // 不存在回傳 null；還在雲端或讀不到就丟出錯誤，避免蓋掉原內容
    if (fs.existsSync(path.join(path.dirname(p), `.${path.basename(p)}.icloud`))) fail('這天的檔案還沒從 iCloud 下載，請先在 Finder 或 Obsidian 打開它。');
    try { const s = fs.statSync(p); if (process.platform === 'darwin' && s.size && !s.blocks) fail('這天的檔案還沒從 iCloud 下載，請先在 Finder 或 Obsidian 打開它。'); return fs.readFileSync(p, 'utf8'); } catch (e) { if (e.code === 'ENOENT') return null; throw e; }
  }
  const write = (dir, day, body) => { const p = path.join(dir, day + '.md'), t = raw(p); if (!body && (t === null || pick(t) === null)) return; put(p, place(t === null ? '---\ntags:\n  - daily\n---\n' : t, body)); };
  const read = (dir, day) => { const t = raw(path.join(dir, day + '.md')); return t === null ? '' : clean(pick(t) ?? ''); };
  const ticks = (d, day) => marks(pick(raw(path.join(d, day + '.md')) ?? '', HABIT));
  const edit = (d, day, list) => { const p = path.join(d, day + '.md'), t = raw(p); put(p, place(t === null ? '---\ntags:\n  - daily\n---\n' : t, list.map(h => `- [${h.on ? 'x' : ' '}] ${h.name}`).join('\n'), HABIT)); };
  const file = path.join(base, 'habits.json'), names = () => { try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch (e) { if (e.code === 'ENOENT') return []; throw e; } };
  // 這天要顯示的習慣：清單上的，加上這天勾過但已從清單移除的
  const shown = (d, day) => { const had = ticks(d, day), all = names(); return [...all.map(name => ({ name, on: had.some(h => h.name === name && h.on) })), ...had.filter(h => h.on && !all.includes(h.name))]; };
  const dir = () => { const w = where(); if (!w) return local; fs.accessSync(path.dirname(w)); return w; }; // vault 不在時丟出錯誤
  function adopt(d) { // 之前存在本機的併進 vault
    if (d === local || !fs.existsSync(local)) return; for (const n of fs.readdirSync(local)) { const day = n.slice(0, -3); if (!DAY.test(day) || !n.endsWith('.md')) continue; const mine = read(local, day), there = read(d, day);
      if (mine && !there.includes(mine)) write(d, day, there ? there + '\n\n---\n\n' + mine : mine); const on = ticks(local, day).filter(h => h.on); if (on.length) edit(d, day, [...ticks(d, day).filter(h => !on.some(o => o.name === h.name)), ...on]); fs.renameSync(path.join(local, n), path.join(local, n + '.merged')); }
  }
  return {
    load(day) { if (!DAY.test(day)) return { error: '日期有誤' }; try { const d = dir(); adopt(d); return { text: read(d, day), habits: shown(d, day) }; } catch (e) { return { error: '讀不到這天的日記：' + e.message }; } },
    // base 是上次載入的內容；Obsidian 也改過時兩版都留
    save(day, text, was) { if (!DAY.test(day)) return { error: '日期有誤' }; text = clean(text); try { const d = dir(), now = read(d, day); if (now === text) return { text };
      if (now !== clean(was) && now) { const both = text + '\n\n---\n\nObsidian 版本：\n\n' + now; write(d, day, both); return { text: both, merged: true }; } write(d, day, text); return { text }; } catch (e) { return { error: '日記沒有存檔：' + e.message }; } },
    tick(day, name, on) { if (!DAY.test(day)) return { error: '日期有誤' }; try { const d = dir(); adopt(d); const l = shown(d, day), h = l.find(x => x.name === name); if (!h) return { habits: l }; h.on = !!on; edit(d, day, l); return { habits: l }; } catch (e) { return { error: '習慣沒有存檔：' + e.message }; } },
    // 清單改動。改名會一起改當天已勾的項目，以前的日記不動
    habits(list, day, was, now) { try { const l = [...new Set(list.map(tidy).filter(Boolean))].slice(0, 50); if (was && DAY.test(day)) { const d = dir(), had = ticks(d, day); if (had.some(h => h.name === was)) edit(d, day, had.map(h => h.name === was ? { ...h, name: tidy(now) } : h)); } put(file, JSON.stringify(l)); return { names: l }; } catch (e) { return { error: '習慣清單沒有存檔：' + e.message }; } },
    names: () => { try { return { names: names() }; } catch { return { error: `習慣清單讀不出來，原檔在 ${file}。` }; } },
    month(ym) { const out = [], count = {}; if (!/^\d{4}-\d{2}$/.test(ym)) return { days: out, count }; try { const d = dir(); for (let i = 1; i <= 31; i++) { const day = `${ym}-${String(i).padStart(2, '0')}`; try { const on = ticks(d, day).filter(h => h.on); for (const h of on) count[h.name] = (count[h.name] || 0) + 1; if (on.length || read(d, day)) out.push(day); } catch {} } } catch {} return { days: out, count }; }
  };
};
module.exports.place = place; module.exports.pick = pick;
