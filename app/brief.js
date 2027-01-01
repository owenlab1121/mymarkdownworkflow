/* 每日簡報頁籤 */
let briefDate = null, briefBusy = 0;
const note = (s, bad) => { $('bMsg').textContent = s; $('bMsg').className = bad ? 'bad' : ''; };
async function loadBrief(date, dir, keep) {
  const id = ++briefBusy; if (!keep) note('讀取中…'); const r = await api.brief(date, dir); return id === briefBusy ? r : null; // 只採用最後一次
}
function put(r, date) { $('bPick').hidden = !r.pick; briefDate = r.date || date; $('bDate').textContent = day(briefDate); if (r.error) { note(r.error, true); $('bBody').replaceChildren(); return; } note(''); renderMd($('bBody'), r.text, true); $('bBody').scrollTop = 0; }
async function openBrief() { // 今天沒有就顯示最近一份，並說清楚
  const t = iso(new Date()); let r = await loadBrief(t, 0); if (!r) return; if (!r.none) return put(r, t);
  r = await loadBrief(t, -1); if (!r) return; if (r.none) { briefDate = t; $('bDate').textContent = day(t); $('bBody').replaceChildren(); return note('還沒有任何每日簡報。'); }
  put(r, t); if (!r.error) note('今天的簡報還沒寫入，先顯示最近一份。');
}
async function showBrief(k) { const r = await loadBrief(k, 0); if (!r) return; if (r.none) { briefDate = k; $('bDate').textContent = day(k); $('bBody').replaceChildren(); note('這天沒有每日簡報。'); } else put(r, k); }
async function stepBrief(dir) { const from = briefDate || iso(new Date()), r = await loadBrief(from, dir, true); if (!r) return; if (r.none) note(dir < 0 ? '沒有更早的簡報了。' : '沒有更新的簡報了。'); else put(r, from); }
$('bPick').onclick = async () => { if (await api.chooseBrief()) { $('bPick').hidden = true; openBrief(); } };
$('bPrev').onclick = () => stepBrief(-1); $('bNext').onclick = () => stepBrief(1); $('bToday').onclick = openBrief; $('bReload').onclick = () => briefDate ? showBrief(briefDate) : openBrief();
// 開著頁籤過夜：回到視窗時，若今天的簡報剛寫入就換上
addEventListener('focus', async () => { const t = iso(new Date()); if (tab !== 'brief' || briefDate === t || !/還沒寫入/.test($('bMsg').textContent)) return; const r = await loadBrief(t, 0, true); if (r && !r.none) put(r, t); });
