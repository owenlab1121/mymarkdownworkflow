/* 日記頁籤：每天一篇短文，Markdown 與表情符號，寫進當天的日記檔 */
const Diary = (() => {
  const MOODS = ['😊', '🥰', '😌', '🤩', '😐', '😴', '😮‍💨', '😢', '😠', '😰', '🤒', '🎉']; let date = '', saved = '', ok = false, timer = null, seq = 0, marks = new Set(), ym = '';
  const say = (s, bad) => { $('dMsg').textContent = s; $('dMsg').className = bad ? 'bad' : ''; };
  const box = MDEditor.create($('dEd'), () => { if (!ok) return; clearTimeout(timer); timer = setTimeout(flush, 600); mood(); }, { prose: true, placeholder: '今天過得怎麼樣？可以用 Markdown 和表情符號' }), set = t => { ok = false; box.load(t); ok = true; mood(); };
  const first = () => MOODS.find(m => box.value.split('\n')[0].trim() === m); // 第一行單獨一個表情就是當天心情
  function mood() { const now = first(); document.querySelectorAll('#dMood [data-m]').forEach(b => b.setAttribute('aria-pressed', b.dataset.m === now)); }
  function flush() {
    clearTimeout(timer); timer = null; if (!ok || !date || box.value.trimEnd() === saved) return true; const r = api.diarySave(date, box.value, saved); if (r.error) { say(r.error, true); return false; }
    saved = r.text; if (r.merged) { set(r.text); say('這天的日記在 Obsidian 也改過，兩個版本都留在下面。'); } else say('已存檔'); r.text ? marks.add(date) : marks.delete(date); calendar(); return true;
  }
  async function open(d) {
    if (timer && !flush()) return; const id = ++seq; ok = false; $('dEd').inert = true; $('dDate').textContent = day(d); say('讀取中…'); const r = await api.diary(d); if (id !== seq) return; date = d;
    if (r.error) { box.load(''); saved = ''; say(r.error, true); return; } saved = r.text; set(r.text); $('dEd').inert = false; say(''); if (tab === 'diary') { box.focus(); box.caret(box.value.length); } month(d.slice(0, 7), true);
  }
  async function month(m, force) { if (m === ym && !force) return; ym = m; const l = await api.diaryMonth(m); if (m !== ym) return; marks = new Set(l); calendar(); }
  const step = n => { const [y, m, d] = (date || iso(new Date())).split('-').map(Number); view = new Date(y, m - 1, d + n); open(iso(view)); };
  $('dMood').append(...MOODS.map(m => { const b = el('button', '', m); b.dataset.m = m; b.setAttribute('aria-label', '心情 ' + m); b.onclick = () => { if (!ok) return; const now = first(), rest = now ? box.value.split('\n').slice(1).join('\n').replace(/^\n/, '') : box.value; set(now === m ? rest : m + '\n\n' + rest); box.focus(); box.caret(box.value.length); timer = 1; flush(); }; return b; }));
  const more = el('button', '', '更多表情'); more.onclick = () => { box.focus(); api.emoji(); }; $('dMood').append(more);
  $('dPrev').onclick = () => step(-1); $('dNext').onclick = () => step(1); $('dToday').onclick = () => { view = new Date(); open(iso(view)); };
  addEventListener('beforeunload', () => { if (timer) flush(); }); addEventListener('focus', async () => { if (tab !== 'diary' || timer || !ok) return; const d = date, r = await api.diary(d); if (d === date && !timer && !r.error && r.text !== saved && box.value.trimEnd() === saved) { saved = r.text; set(r.text); } });
  return { open, flush, month, show: () => { if (!date || !ok) open(date || iso(new Date())); else { month(iso(view).slice(0, 7), true); box.focus(); } }, has: k => marks.has(k), setRaw: v => box.setRaw(v), undo: () => box.undo(), redo: () => box.redo(), box };
})();
