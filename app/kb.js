/* 我的知識庫頁籤：像資料庫一樣看 vault 的筆記，用關鍵字加語意搜尋。只讀，修改請在 Obsidian。 */
const kb = { cat: null, tag: null, sort: 'date', desc: true, limit: 200, open: null, seq: 0, state: {} };
const kSay = (s, bad) => { $('kMsg').textContent = s; $('kMsg').className = bad ? 'bad' : ''; };
function kStatus(s) {
  kb.state = s; if (s.vault === undefined) return;
  $('kStat').textContent = !s.vault ? '' : s.modelError ? `${s.notes} 則筆記` : s.ready ? `${s.notes} 則筆記` : s.total ? `${s.notes} 則筆記，語意索引 ${Math.floor(s.done / s.total * 100)}%` : '讀取中…';
  if (!s.vault) kSay('還沒有選擇知識庫。請按「選擇資料夾」，選你的 Obsidian vault。'); else if (s.error) kSay(s.error, true); else if (s.modelError) kSay('語意搜尋無法啟動，目前只用關鍵字搜尋：' + s.modelError, true); else kSay('');
}
api.onKb(s => { kStatus(s); if (s.changed && tab === 'kb') kShow(); });
async function kAsk(op, args) { try { return await api.kb(op, args); } catch (e) { kSay(e.message, true); return null; } }
async function openKb() { const s = await kAsk('status'); if (s) kStatus(s); kShow(); }
const chip = s => el('span', 'md-tok', s);
function kSide(r) {
  kb.cats = r.cats.map(c => c[0]);
  const item = (name, n, on, fn) => { const b = el('button', on ? 'on' : ''); b.append(el('span', '', name), el('span', '', n)); b.setAttribute('aria-pressed', on); b.onclick = fn; return b; };
  const pick = o => () => { Object.assign(kb, { limit: 200 }, o); kShow(); };
  $('kSide').replaceChildren(item('全部', r.all, !kb.cat, pick({ cat: null, tag: null })), el('h3', '', '分類'), ...r.cats.map(([c, n]) => item(c, n, kb.cat === c, pick({ cat: c, tag: null }))),
    ...(r.none ? [item('未分類', r.none, kb.cat === '\0', pick({ cat: '\0', tag: null }))] : []), ...(r.tags.length ? [el('h3', '', '標籤')] : []), ...r.tags.map(([t, n]) => item('#' + t, n, kb.tag === t, pick({ tag: kb.tag === t ? null : t }))));
}
async function kShow() {
  const id = ++kb.seq, q = $('kq').value.trim(), f = { cat: kb.cat, tag: kb.tag }, r = await kAsk('list', { ...f, sort: kb.sort, desc: kb.desc, limit: q ? 1 : kb.limit }); if (!r || id !== kb.seq) return; kSide(r); const box = $('kList');
  if (q) { const s = await kAsk('search', { ...f, q }); if (!s || id !== kb.seq) return;
    box.replaceChildren(el('p', 'hint', s.rows.length ? `找到 ${s.total} 則${s.total > s.rows.length ? `，列出最相關的 ${s.rows.length} 則` : ''}${s.semantic ? '' : '（語意索引還沒準備好，先用關鍵字）'}` : '沒有找到。換個說法，或取消左邊的分類再試。'));
    for (const n of s.rows) { const b = el('button', 'hit' + (kb.open === n.rel ? ' on' : '')); b.append(el('b', '', n.title), el('span', 'm', [n.date, n.cats.join('、'), n.why === 'sem' ? '語意相近' : ''].filter(Boolean).join(' · ')), el('p', '', n.snip)); b.dataset.rel = n.rel; b.onclick = () => kOpen(n.rel); box.append(b); } return; }
  const t = el('table', 'kt'), h = t.createTHead().insertRow(), cols = [['title', '標題', ''], ['date', '日期', '7.2rem'], ['cats', '分類', '9rem', 1], ['tags', '標籤', '11rem', 1]];
  for (const [k, l, w, opt] of cols) { const th = el('th', opt ? 'opt' : ''), b = el('button', '', l + (kb.sort === k ? kb.desc ? ' ↓' : ' ↑' : '')); if (w) th.style.width = w; if (kb.sort === k) th.setAttribute('aria-sort', kb.desc ? 'descending' : 'ascending');
    b.onclick = () => { kb.desc = kb.sort === k ? !kb.desc : k === 'date'; kb.sort = k; kShow(); }; th.append(b); h.append(th); }
  const body = t.createTBody(); for (const n of r.rows) { const tr = body.insertRow(); tr.dataset.rel = n.rel; if (kb.open === n.rel) tr.className = 'on'; tr.onclick = () => kOpen(n.rel);
    const a = el('button', 'kn', n.title); a.title = n.rel; tr.insertCell().append(a); const d = tr.insertCell(); d.className = 'kd'; d.textContent = n.date; const c = tr.insertCell(); c.className = 'opt'; c.textContent = n.cats.join('、'); const g = tr.insertCell(); g.className = 'opt'; n.tags.slice(0, 3).forEach(x => g.append(chip('#' + x), ' ')); }
  const top = box.scrollTop; box.replaceChildren(t); box.scrollTop = top; if (!r.rows.length && kb.state.vault) box.append(el('p', 'hint', kb.state.notes ? '這個分類沒有筆記。' : '這個知識庫還沒有筆記。'));
  if (r.total > r.rows.length) { const m = el('button', '', `顯示更多（還有 ${r.total - r.rows.length} 則）`); m.style.marginTop = '.8rem'; m.onclick = () => { kb.limit += 500; kShow(); }; box.append(m); }
}
function kClose() { kb.open = null; $('kNote').hidden = true; $('kBody').classList.remove('narrow'); document.querySelectorAll('#kList .on').forEach(x => x.classList.remove('on')); }
async function kOpen(rel) {
  const n = await kAsk('note', { rel }); if (!n) return kSay('這則筆記已不在知識庫。', true); kb.open = rel; const box = $('kNote'); $('kBody').classList.add('narrow'); box.hidden = false;
  document.querySelectorAll('#kList [data-rel]').forEach(x => x.classList.toggle('on', x.dataset.rel === rel));
  const bar = el('div', 'nbar'), ob = el('button', '', '在 Obsidian 開啟'), x = el('button', '', '×'); x.setAttribute('aria-label', '關閉筆記'); x.onclick = kClose; ob.onclick = () => api.openObsidian(rel); bar.append(el('h2', '', n.title), ob, x);
  const pt = el('table', 'props'); for (const [k, v] of n.props) { const r = pt.insertRow(); r.insertCell().textContent = k; const c = r.insertCell(); v.forEach((s, i) => { if (i) c.append('、'); inline(c, s); }); }
  const body = el('div'); body.className = 'nbody'; renderMd(body, n.body, true); const rel2 = (title, list) => { const d = el('div', 'rel'); d.append(el('h3', '', title)); list.forEach(o => { const b = el('button', '', o.title); b.append(el('span', 'm', [o.date, o.cats.join('、')].filter(Boolean).join(' · '))); b.onclick = () => kOpen(o.rel); d.append(b); }); return d; };
  box.replaceChildren(bar, ...(n.props.length ? [pt] : []), body, ...(n.related.length ? [rel2('內容相近的筆記', n.related)] : []), ...(n.back.length ? [rel2('連到這裡的筆記', n.back)] : [])); box.scrollTop = 0;
}
async function openWiki(name) { const rel = await kAsk('resolve', { name }); if (!rel && (kb.cats || []).includes(name.split('/').pop())) { Object.assign(kb, { cat: name.split('/').pop(), tag: null }); $('kq').value = ''; setTab('kb'); return kShow(); }
  if (!rel) return toast(`知識庫裡沒有「${name}」這則筆記`); setTab('kb'); kOpen(rel); }
let kT = null; $('kq').oninput = e => { clearTimeout(kT); if (!e.isComposing) kT = setTimeout(kShow, 250); }; $('kq').addEventListener('compositionend', () => { clearTimeout(kT); kT = setTimeout(kShow, 250); });
$('kq').onkeydown = e => { if (e.key === 'Escape' && !e.isComposing) { $('kq').value = ''; kShow(); } };
$('kReload').onclick = async () => { const s = await kAsk('rescan'); if (s) kStatus(s); };
$('kPick').onclick = async () => { if (saveT) save(); const r = await api.chooseVault(); if (!r) return; vaultDir = r.vault; kClose(); Object.assign(kb, { cat: null, tag: null }); usePages(r.pages); openKb(); };
