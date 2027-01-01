/* 日記頁籤：每天一篇短文，Markdown 與表情符號，寫進當天的日記檔 */
const Diary = (() => {
  const MOODS = ['😊', '🥰', '😌', '🤩', '😐', '😴', '😮‍💨', '😢', '😠', '😰', '🤒', '🎉']; let date = '', saved = '', ok = false, timer = null, seq = 0, marks = new Set(), ym = '', habits = [], count = {};
  const say = (s, bad) => { $('dMsg').textContent = s; $('dMsg').className = bad ? 'bad' : ''; };
  const box = MDEditor.create($('dEd'), () => { if (!ok) return; clearTimeout(timer); timer = setTimeout(flush, 600); mood(); }, { prose: true, placeholder: '今天過得怎麼樣？可以用 Markdown 和表情符號' }), set = t => { ok = false; box.load(t); ok = true; mood(); };
  const first = () => MOODS.find(m => box.value.split('\n')[0].trim() === m); // 第一行單獨一個表情就是當天心情
  function mood() { const now = first(); document.querySelectorAll('#dMood [data-m]').forEach(b => b.setAttribute('aria-pressed', b.dataset.m === now)); }
  function flush() {
    clearTimeout(timer); timer = null; if (!ok || !date || box.value.trimEnd() === saved) return true; const r = api.diarySave(date, box.value, saved); if (r.error) { say(r.error, true); return false; }
    saved = r.text; if (r.merged) { set(r.text); say('這天的日記在 Obsidian 也改過，兩個版本都留在下面。'); } else say('已存檔'); r.text || habits.some(h => h.on) ? marks.add(date) : marks.delete(date); calendar(); return true;
  }
  async function open(d) {
    if (timer && !flush()) return; const id = ++seq; ok = false; $('dEd').inert = true; $('dDate').textContent = day(d); say('讀取中…'); const r = await api.diary(d); if (id !== seq) return; date = d; habits = r.habits || []; list(r.error);
    if (r.error) { box.load(''); saved = ''; say(r.error, true); return; } saved = r.text; set(r.text); $('dEd').inert = false; say(''); if (tab === 'diary') { box.focus(); box.caret(box.value.length); } month(d.slice(0, 7), true);
  }
  async function month(m, force) { if (m === ym && !force) return; ym = m; const l = await api.diaryMonth(m); if (m !== ym) return; marks = new Set(l.days); count = l.count; calendar(); list($('dEd').inert); }
  /* 習慣：每天勾選，寫進當天的日記檔 */
  function list(off) {
    const add = el('button', 'hm', habits.length ? '管理習慣' : '＋ 新增習慣'); add.onclick = manage;
    $('dHab').replaceChildren(...(off ? [] : habits.map(h => { const b = el('button', 'hab'); b.setAttribute('role', 'checkbox'); b.setAttribute('aria-checked', h.on); b.append(el('i', '', h.on ? '✓' : ''), h.name); const n = count[h.name] || 0; if (n) b.append(el('span', 'm', `本月 ${n} 天`)); b.onclick = () => tick(h); return b; })), add);
  }
  let queue = Promise.resolve();
  function tick(h) { const d = date, on = h.on = !h.on; list(); queue = queue.then(async () => { const r = await api.habitTick(d, h.name, on); if (r.error) { say(r.error, true); h.on = !on; list(); return; } if (d !== date) return; say('已存檔'); await month(d.slice(0, 7), true); }); }
  const getNames = async () => { const r = await api.habitNames(); if (r.error) $('hErr').textContent = r.error; return r.names; };
  async function manage() { $('hErr').textContent = ''; await draw(); if (!$('hDlg').open) $('hDlg').showModal(); $('hNew').focus(); }
  async function draw() {
    const l = await getNames(), btn = (t, label, fn, off) => { const b = el('button', '', t); b.type = 'button'; b.setAttribute('aria-label', label); b.disabled = !!off; b.onclick = fn; return b; }, swap = (i, j) => { const x = [...l]; [x[i], x[j]] = [x[j], x[i]]; store(x); };
    $('hList').replaceChildren(...(l || []).map((n, i) => { const r = el('div', 'hrow'), x = el('input'); x.value = n; x.maxLength = 40; x.setAttribute('aria-label', '習慣名稱'); x.onchange = () => { const v = x.value.replace(/\s+/g, ' ').trim(); if (!v || v !== n && l.includes(v)) { x.value = n; $('hErr').textContent = v ? '已經有同名的習慣。' : ''; return; } store(l.map(y => y === n ? v : y), n, v); };
      r.append(x, btn('↑', '往上移', () => swap(i, i - 1), !i), btn('↓', '往下移', () => swap(i, i + 1), i === l.length - 1), btn('移除', '移除 ' + n, () => store(l.filter(y => y !== n)))); return r; }));
  }
  async function store(l, was, now) { const r = await api.habitSave(l, iso(new Date()), was, now); $('hErr').textContent = r.error || ''; await draw(); const d = date, q = await api.diary(d); if (d === date && !q.error) { habits = q.habits; await month(ym || d.slice(0, 7), true); } }
  $('hForm').onsubmit = async e => { e.preventDefault(); const v = $('hNew').value.replace(/\s+/g, ' ').trim(), l = await getNames(); if (!v || !l) return; if (l.includes(v)) { $('hErr').textContent = '已經有同名的習慣。'; return; } $('hNew').value = ''; await store([...l, v]); $('hNew').focus(); };
  const step = n => { const [y, m, d] = (date || iso(new Date())).split('-').map(Number); view = new Date(y, m - 1, d + n); open(iso(view)); };
  $('dMood').append(...MOODS.map(m => { const b = el('button', '', m); b.dataset.m = m; b.setAttribute('aria-label', '心情 ' + m); b.onclick = () => { if (!ok) return; const now = first(), rest = now ? box.value.split('\n').slice(1).join('\n').replace(/^\n/, '') : box.value; set(now === m ? rest : m + '\n\n' + rest); box.focus(); box.caret(box.value.length); timer = 1; flush(); }; return b; }));
  const more = el('button', '', '更多表情'); more.onclick = () => { box.focus(); api.emoji(); }; $('dMood').append(more);
  $('dPrev').onclick = () => step(-1); $('dNext').onclick = () => step(1); $('dToday').onclick = () => { view = new Date(); open(iso(view)); };
  addEventListener('beforeunload', () => { if (timer) flush(); }); addEventListener('focus', async () => { if (tab !== 'diary' || !ok) return; await queue; const d = date, r = await api.diary(d); if (d === date && !r.error) { habits = r.habits; list(); } if (d === date && !timer && !r.error && r.text !== saved && box.value.trimEnd() === saved) { saved = r.text; set(r.text); } });
  return { open, flush, month, show: () => { if (!date || !ok) open(date || iso(new Date())); else { month(iso(view).slice(0, 7), true); box.focus(); } }, has: k => marks.has(k), setRaw: v => box.setRaw(v), undo: () => box.undo(), redo: () => box.redo(), box };
})();
