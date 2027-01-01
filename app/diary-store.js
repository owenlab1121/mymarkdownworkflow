// 心情日記：寫在 vault 的 Daily/YYYY-MM-DD.md 裡一個有標記的區塊，區塊以外的內容原樣保留。沒有 vault 時存在這台電腦，接上後併入。
const fs = require('fs'), path = require('path');
const A = '<!-- mood:start -->', Z = '<!-- mood:end -->', HEAD = '## 心情日記', DAY = /^\d{4}-\d{2}-\d{2}$/;
const fail = m => { throw Error(m); };
function pick(text) { // 區塊內容；沒有區塊回傳 null
  const a = text.indexOf(A); if (a < 0) return null; const z = text.indexOf(Z, a); if (z < 0) fail('這天的日記區塊不完整，請在 Obsidian 檢查 mood:start 和 mood:end 標記。');
  return text.slice(a + A.length, z).replace(/^\r?\n|\r?\n$/g, '');
}
function place(text, body) {
  const nl = text.includes('\r\n') ? '\r\n' : '\n', a = text.indexOf(A), block = [A, ...body.split('\n'), Z].join(nl);
  if (a >= 0) return text.slice(0, a) + block + text.slice(text.indexOf(Z, a) + Z.length);
  const m = text.match(/(?:\r?\n)*[ \t]*!\[\[[^\]\n]*\.base[^\]\n]*\]\]\s*$/), at = m ? m.index : text.length, top = text.slice(0, at).replace(/\s+$/, ''); // Obsidian 的資料庫檢視留在最後
  return (top ? top + nl + nl : '') + HEAD + nl + nl + block + nl + (m ? nl + text.slice(at).trim() + nl : '');
}
const clean = t => t.replace(/\r\n?/g, '\n').replace(/<!-- mood:(start|end) -->/g, '').replace(/\s+$/, '');
module.exports = function (base, where) { // where()：vault 的 Daily 資料夾，沒有就是空字串
  const local = path.join(base, 'diary'), put = (p, t) => { fs.mkdirSync(path.dirname(p), { recursive: true }); const q = path.join(path.dirname(p), `.${path.basename(p)}.tmp`); fs.writeFileSync(q, t); fs.renameSync(q, p); };
  function raw(p) { // 不存在回傳 null；還在雲端或讀不到就丟出錯誤，避免蓋掉原內容
    if (fs.existsSync(path.join(path.dirname(p), `.${path.basename(p)}.icloud`))) fail('這天的檔案還沒從 iCloud 下載，請先在 Finder 或 Obsidian 打開它。');
    try { const s = fs.statSync(p); if (process.platform === 'darwin' && s.size && !s.blocks) fail('這天的檔案還沒從 iCloud 下載，請先在 Finder 或 Obsidian 打開它。'); return fs.readFileSync(p, 'utf8'); } catch (e) { if (e.code === 'ENOENT') return null; throw e; }
  }
  const write = (dir, day, body) => { const p = path.join(dir, day + '.md'), t = raw(p); if (!body && (t === null || pick(t) === null)) return; put(p, place(t === null ? '---\ntags:\n  - daily\n---\n' : t, body)); };
  const read = (dir, day) => { const t = raw(path.join(dir, day + '.md')); return t === null ? '' : clean(pick(t) ?? ''); };
  const dir = () => { const w = where(); if (!w) return local; fs.accessSync(path.dirname(w)); return w; }; // vault 不在時丟出錯誤
  function adopt(d) { // 之前存在本機的併進 vault
    if (d === local || !fs.existsSync(local)) return; for (const n of fs.readdirSync(local)) { const day = n.slice(0, -3); if (!DAY.test(day) || !n.endsWith('.md')) continue; const mine = read(local, day), there = read(d, day);
      if (mine && !there.includes(mine)) write(d, day, there ? there + '\n\n---\n\n' + mine : mine); fs.renameSync(path.join(local, n), path.join(local, n + '.merged')); }
  }
  return {
    load(day) { if (!DAY.test(day)) return { error: '日期有誤' }; try { const d = dir(); adopt(d); return { text: read(d, day) }; } catch (e) { return { error: '讀不到這天的日記：' + e.message }; } },
    // base 是上次載入的內容；Obsidian 也改過時兩版都留
    save(day, text, was) { if (!DAY.test(day)) return { error: '日期有誤' }; text = clean(text); try { const d = dir(), now = read(d, day); if (now === text) return { text };
      if (now !== clean(was) && now) { const both = text + '\n\n---\n\nObsidian 版本：\n\n' + now; write(d, day, both); return { text: both, merged: true }; } write(d, day, text); return { text }; } catch (e) { return { error: '日記沒有存檔：' + e.message }; } },
    month(ym) { const out = []; if (!/^\d{4}-\d{2}$/.test(ym)) return out; try { const d = dir(); for (let i = 1; i <= 31; i++) { const day = `${ym}-${String(i).padStart(2, '0')}`; try { if (read(d, day)) out.push(day); } catch {} } } catch {} return out; }
  };
};
module.exports.place = place; module.exports.pick = pick;
