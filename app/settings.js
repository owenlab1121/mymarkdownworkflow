/* 管理匯出軟體、密碼鎖 */
function takeTargets(r) { targets = r.targets; allSent = r.sent; const on = targets.filter(t => !t.off); $('dest').replaceChildren(...on.map(t => { const o = el('option', '', t.name); o.value = t.id; return o; })); useTarget(); render(); }
async function doTarget(op, a) { const r = await api.targets(op, a); if (r.error) return r.error; takeTargets(r); listTargets(); return ''; }
function listTargets() {
  const mk = (t, fn) => { const b = el('button', '', t); b.type = 'button'; b.onclick = fn; return b; };
  $('gList').replaceChildren(...targets.map(t => {
    const d = el('div', 'tg'), h = el('div', 'tgh'), l = el('label'), c = el('input'); c.type = 'checkbox'; c.checked = !t.off; c.onchange = () => doTarget('toggle', { id: t.id, on: c.checked }); l.append(c, ' ', el('b', '', t.name)); h.append(l, el('span', 'm', t.count ? `已送出 ${t.count} 筆` : '')); d.append(h);
    if (t.count) { const b = mk('清除紀錄', () => { if (b.dataset.sure) doTarget('forget', { id: t.id }); else { b.dataset.sure = 1; b.textContent = '確定清除？之後會重送'; } }); h.append(b); }
    if (t.custom) { h.append(mk('編輯', () => { form.id = t.id; $('gName').value = t.name; $('gUrl').value = t.url; $('gAdd').textContent = '儲存'; $('gName').focus(); }), mk('刪除', () => doTarget('remove', { id: t.id }))); d.append(el('code', 'tgu', t.url)); } else if (t.hint) d.append(el('p', 'hint', t.hint));
    for (const o of t.options) { const r = el('label', 'tgo'), i = el('input'); if (o.check) { i.type = 'checkbox'; i.checked = !!t.opts[o.key]; i.onchange = () => doTarget('opt', { id: t.id, key: o.key, value: i.checked }); r.append(i, ' ' + o.label); } else { i.value = t.opts[o.key] || ''; i.placeholder = '軟體的預設清單'; i.onchange = () => doTarget('opt', { id: t.id, key: o.key, value: i.value.trim() }); r.append(o.label + ' ', i); } d.append(r); } return d; }));
}
const form = { id: null }, clearForm = () => { form.id = null; $('gName').value = $('gUrl').value = ''; $('gAdd').textContent = '新增'; $('gErr').textContent = ''; };
$('gForm').onsubmit = async e => { e.preventDefault(); const err = await doTarget(form.id ? 'edit' : 'add', { id: form.id, name: $('gName').value, url: $('gUrl').value }); if (err) $('gErr').textContent = err; else clearForm(); };
$('gThings').onclick = () => { form.id = null; $('gName').value = 'Things 3'; $('gUrl').value = 'things:///add?title={title}&when={date}@{time}&list={list}&tags={tags}&notes={notes}'; };
$('gOpen').onclick = CMD.targets = () => { clearForm(); listTargets(); modal($('gDlg')); };
/* 密碼鎖 */
async function lockPane(code) {
  const s = await api.lockState(), b = $('kBodyLock'); b.replaceChildren(); const pw = (id, t) => { const l = el('label', 'tgo', t + ' '), i = el('input'); i.type = 'password'; i.id = id; i.autocomplete = 'off'; l.append(i); return l; }, err = el('p', 'err'), act = (t, fn, c) => { const x = el('button', c, t); x.type = 'button'; x.onclick = fn; return x; };
  if (code) { b.append(el('p', '', '密碼鎖已開啟。請把這組復原碼抄到安全的地方。忘記密碼時只能靠它解鎖，關掉這個視窗後就看不到了。'), el('output', 'rcode', code)); return; }
  b.append(el('p', 'hint', '打開 app 時要輸入密碼。密碼鎖只擋住這個 app，Obsidian 裡的檔案和記帳資料沒有加密，能用這台電腦的人還是找得到檔案。')); if (s.on) b.append(pw('lOld', '目前的密碼')); b.append(pw('lNew', s.on ? '新密碼' : '密碼'), pw('lNew2', '再輸入一次'));
  const set = act(s.on ? '更改密碼' : '開啟密碼鎖', async () => { if ($('lNew').value !== $('lNew2').value) { err.textContent = '兩次輸入的密碼不一樣。'; return; } const r = await api.lockSet($('lNew').value, s.on ? $('lOld').value : ''); if (r.error) err.textContent = r.error; else lockPane(r.code); }, 'pri'), p = el('p'); p.append(set);
  if (s.on) { p.append(' ', act('關閉密碼鎖', async () => { const r = await api.lockRemove($('lOld').value); if (r.error) err.textContent = r.error; else lockPane(); }), ' ', act('立即上鎖', () => api.lockNow()));
    const l = el('label', 'tgo', '閒置多久自動上鎖 '), i = el('select'); i.append(...[[0, '不自動上鎖'], [1, '1 分鐘'], [5, '5 分鐘'], [10, '10 分鐘'], [30, '30 分鐘'], [60, '1 小時']].map(([v, t]) => { const o = el('option', '', t); o.value = v; o.selected = v === s.idle; return o; })); i.onchange = () => api.lockIdle(+i.value); l.append(i); b.append(err, p, l, el('p', 'hint', '電腦鎖定螢幕或睡眠時也會上鎖。')); } else b.append(err, p);
}
$('lockBtn').onclick = CMD.lock = () => { lockPane(); modal($('lockDlg')); };
window.diaryReady = true;
