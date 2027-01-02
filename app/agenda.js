/* 小月曆下方：Apple 行事曆的當日行程（只有 Mac） */
const Agenda = (() => {
  let date = '', seq = 0, on = false, asking = false; const box = $('agList'), hm = t => { const d = new Date(t); return pad(d.getHours()) + ':' + pad(d.getMinutes()); };
  const note = (s, label, fn) => { box.replaceChildren(el('p', 'hint', s)); if (label) { const b = el('button', '', label); b.onclick = fn; box.append(b); } };
  function time(e, from, to) { if (e.all || e.start <= from && e.end >= to) return '整天'; return e.start < from ? `到 ${hm(e.end)}` : hm(e.start); }
  function draw(r) {
    const [y, m, d] = date.split('-').map(Number), from = +new Date(y, m - 1, d), to = +new Date(y, m - 1, d + 1), now = Date.now();
    const l = r.events.filter(e => e.start < to && (e.end > from || e.start >= from)).sort((a, b) => b.all - a.all || a.start - b.start); if (!l.length) return note('沒有行程');
    box.replaceChildren(...l.map(e => { const t = time(e, from, to), x = el('div', 'ag' + (t !== '整天' && e.end <= now ? ' past' : t !== '整天' && e.start <= now ? ' live' : '')), bar = el('i'), b = el('div'); if (/^#[0-9a-f]{6}$/.test(e.color)) bar.style.background = e.color;
      b.append(el('b', '', e.title || '（無標題）'), el('span', '', t === '整天' ? t : e.start < from ? t : t + (e.end > e.start ? '–' + (e.end > to ? '隔天' : hm(e.end)) : ''))); if (e.place) b.append(el('span', '', ' ' + e.place.split('\n')[0])); x.title = [e.title, e.place, e.cal].filter(Boolean).join('\n'); x.append(bar, b); return x; }));
  }
  async function load(ask) {
    if (!on || asking) return; const id = ++seq; $('agDate').textContent = date === lastDay ? '今日行程' : `${+date.slice(5, 7)}/${+date.slice(8)} 週${WK[new Date(...date.split('-').map((v, i) => i === 1 ? v - 1 : +v)).getDay()]} 行程`; $('agToday').hidden = date === lastDay;
    if (ask) { asking = true; note('請在 macOS 的詢問視窗按「允許完整取用」。'); } let r; try { r = await api.agenda(date, !!ask); } catch { r = { error: '' }; } if (ask) { asking = false; if (id === seq && !r.error && r.status === 0) return note('還沒有取得允許。', '再試一次', () => load(true)); }
    if (id !== seq) return; if (r.error !== undefined) return note('讀不到 Apple 行事曆。' + r.error, '再試一次', () => load()); if (r.status === 3) return draw(r);
    if (r.status === 0) return note('可以在這裡顯示 Apple 行事曆的行程，只讀取，不修改。', '顯示行程', () => load(true));
    note(r.status === 1 ? '這台 Mac 限制了行事曆的存取。' : '請到「系統設定 > 隱私權與安全性 > 行事曆」，把「我的工作流」設為「完整取用」，再回到這裡。');
  }
  let prev = ''; const today = () => { if (!date || date === prev) date = lastDay; prev = lastDay; load(); }; // 跨日時，原本看今天的會換成新的今天
  $('agToday').onclick = () => { date = lastDay; load(); }; addEventListener('focus', () => load()); setInterval(() => load(), 300000);
  return { start() { on = true; $('agenda').hidden = false; today(); }, today, open(d) { date = d; load(); } };
})();
