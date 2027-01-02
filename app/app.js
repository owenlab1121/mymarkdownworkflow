const $ = id => document.getElementById(id), P = SortedMD;
const ed = MDEditor.create($('ed'), () => ready && changed());
const el = (t, c, s) => { const e = document.createElement(t); if (c) e.className = c; if (s !== undefined) e.textContent = s; return e; };
const WK = '日一二三四五六', pad = n => String(n).padStart(2, '0');
const iso = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const SAMPLE = `# 明天\n\n## 工作\n- 09:00-10:30 寫季度報告 #專注 !10\n- 11:00 回覆客戶信件 30m\n- [活動] 14:00-15:00 產品會議 地點:會議室A\n\n## 個人\n- 買牛奶\n- 19:00 整理行李 1h\n`;
let pages = [], cur = null, tab = 'edit';
let sent = {}, allSent = {}, targets = [], items = [], busy = false, ready = false, view = new Date(), lastDay = '', saveT = null;

/* ---- 外觀 ---- */
const THEMES = { 跟隨系統: null, 紙白: ['#f4f5f3', '#1d2421', '#0b6e5b'], 暖米: ['#f3ead9', '#3a2e22', '#a34a1c'], 霧藍: ['#e6edf4', '#1c2a3a', '#1f5fa8'],
  櫻粉: ['#f8e9ec', '#3b2229', '#a83258'], 森林: ['#17221d', '#e3ece6', '#6fcf9f'], 深夜: ['#15171c', '#e4e6eb', '#7aa7ff'], 高對比: ['#000000', '#ffffff', '#ffd60a'] };
let isRaw = false;
let look = { size: 15, theme: '跟隨系統', custom: null };
const sysDark = matchMedia('(prefers-color-scheme:dark)');
const lum = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255).map(v => v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4).reduce((a, v, i) => a + v * [.2126, .7152, .0722][i], 0);
const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m); return (x + .05) / (y + .05); };
const colors = () => look.theme === '自訂' && look.custom || THEMES[look.theme] || THEMES[sysDark.matches ? '深夜' : '紙白'];
function paint() {
  const [bg, ink, acc] = colors(), r = document.documentElement;
  r.style.setProperty('--bg', bg); r.style.setProperty('--ink', ink); r.style.setProperty('--acc', acc);
  r.style.setProperty('--on', ratio(acc, '#ffffff') >= ratio(acc, '#101010') ? '#ffffff' : '#101010');
  r.classList.toggle('dark', lum(bg) < .18); r.style.fontSize = look.size + 'px';
  if (isRaw !== !!look.raw) { isRaw = !!look.raw; ed.setRaw(isRaw); if (window.diaryReady) Diary.setRaw(isRaw); $('raw').setAttribute('aria-pressed', isRaw); }
  $('size').value = look.size; $('sizeOut').textContent = look.size;
  $('cBg').value = bg; $('cInk').value = ink; $('cAcc').value = acc;
  $('contrast').textContent = ratio(bg, ink) < 4.5 ? '文字和背景太接近，可能不易閱讀。' : ratio(bg, acc) < 3 ? '強調色和背景太接近，日期標題可能不易閱讀。' : '';
  $('themes').replaceChildren(...[...Object.keys(THEMES), ...(look.custom ? ['自訂'] : [])].map(n => {
    const c = n === '自訂' ? look.custom : THEMES[n] || THEMES[sysDark.matches ? '深夜' : '紙白'], b = el('button');
    const dot = el('i'); dot.style.background = c[2]; b.append(dot, n); b.style.background = c[0]; b.style.color = c[1];
    if (n === look.theme) b.style.borderColor = c[2]; b.setAttribute('aria-pressed', n === look.theme);
    b.onclick = () => setLook({ theme: n }); return b; }));
}
function setLook(o) { Object.assign(look, o); look.size = Math.min(26, Math.max(12, look.size)); paint(); const s = document.documentElement.style; look.vars = Object.fromEntries(['bg', 'ink', 'acc', 'on'].map(k => [k, s.getPropertyValue('--' + k)])); const r = api.save('look', look); if (r.error) say('外觀設定未儲存：' + r.error, true); }
sysDark.onchange = paint;
$('size').oninput = () => setLook({ size: +$('size').value });
['cBg', 'cInk', 'cAcc'].forEach(i => $(i).oninput = () => setLook({ theme: '自訂', custom: [$('cBg').value, $('cInk').value, $('cAcc').value] }));

/* ---- 時鐘與月曆 ---- */
function tick() {
  const d = new Date(); $('hm').textContent = `${pad(d.getHours())}:${pad(d.getMinutes())}`; $('sec').textContent = pad(d.getSeconds());
  if (iso(d) !== lastDay) { // 開啟時與跨日：「今天」「明天」要重新計算
    lastDay = iso(d); view = d; $('today').textContent = `${d.getFullYear()}年${d.getMonth() + 1}月${d.getDate()}日 週${WK[d.getDay()]}`; render(); Agenda.today(); }
  setTimeout(tick, 1000 - d.getMilliseconds());
}
function calendar() {
  const y = view.getFullYear(), m = view.getMonth(), g = $('grid'); $('month').textContent = `${y}年${m + 1}月`;
  g.replaceChildren(...[...WK].map(w => el('span', '', w)));
  const has = tab === 'diary' ? { has: Diary.has } : new Set(items.map(i => i.date)), start = 1 - new Date(y, m, 1).getDay(), rows = Math.ceil((new Date(y, m + 1, 0).getDate() + 1 - start) / 7);
  for (let i = 0; i < rows * 7; i++) {
    const d = new Date(y, m, start + i), k = iso(d), b = el('button', (d.getMonth() !== m ? 'out ' : '') + (k === lastDay ? 'now ' : '') + (has.has(k) ? 'has' : ''), d.getDate());
    b.setAttribute('aria-label', k + (has.has(k) ? tab === 'diary' ? '，有日記' : '，有項目' : '')); b.onclick = () => { Agenda.open(k); if (tab === 'brief') return showBrief(k); if (tab === 'diary') return Diary.open(k); if (tab === 'book') return Book.at(k); setTab('edit'); goDay(k); }; g.append(b);
  }
}
const insert = t => ed.insert(t);
function goDay(k, text = '') {
  const lines = ed.value.split('\n'); let at = -1, lv = 0, end = lines.length;
  for (let i = 0; i < lines.length; i++) {
    const m = lines[i].match(/^(#{1,6})\s+(\S+)/); if (!m) continue;
    if (at < 0) { if (P.parseDate(m[2], new Date()) === k) { at = i; lv = m[1].length; } }
    else if (m[1].length <= lv) { end = i; break; }
  }
  if (!text) ed.focus();
  if (at < 0) {
    ed.caret(ed.value.length);
    insert((ed.value.trim() ? (ed.value.endsWith('\n\n') ? '' : ed.value.endsWith('\n') ? '\n' : '\n\n') : '') + `# ${k}\n- ${text}`);
  } else {
    while (end > at + 1 && !lines[end - 1].trim()) end--;
    const p = lines.slice(0, end).join('\n').length; ed.caret(p); insert((/^\s*[-*+]\s+$/.test(lines[end - 1]) ? '' : '\n- ') + text);
  }
}
const month = n => { view = new Date(view.getFullYear(), view.getMonth() + n, 1); calendar(); if (tab === 'diary') Diary.month(iso(view).slice(0, 7)); };
$('prev').onclick = () => month(-1); $('next').onclick = () => month(1); $('month').onclick = () => { view = new Date(); month(0); };
$('clock').onclick = () => { setTab('edit'); ed.focus(); insert($('hm').textContent + ' '); };

/* ---- 編輯與預覽 ---- */
const say = (s, bad) => { $('msg').textContent = s; $('msg').className = bad ? 'bad' : ''; };
const noDate = i => target().needsDate && !i.date;
const pending = () => !target().id ? [] : items.filter(i => !i.done && !noDate(i) && !i.errors.length && !sent[i.key]);
const day = k => { if (!k) return '未排日期'; const [y, m, d] = k.split('-').map(Number); return `${k} 週${WK[new Date(y, m - 1, d).getDay()]}`; };
function render() {
  const r = P.parse(ed.value); items = r.items; const box = $('list'), top = box.scrollTop; box.replaceChildren();
  if (!items.length) box.append(el('div', 'empty', '在左邊用「- 」開頭寫下任務，這裡會顯示匯出後的樣子。'));
  const groups = new Map(); items.forEach(i => { const k = i.date || ''; groups.has(k) || groups.set(k, []); groups.get(k).push(i); });
  [...groups.keys()].sort((a, b) => (a || '9') < (b || '9') ? -1 : 1).forEach(k => {
    box.append(el('h3', '', day(k)));
    groups.get(k).sort((a, b) => (a.time ?? -1) - (b.time ?? -1)).forEach(i => {
      const row = el('div', 'row' + (sent[i.key] ? ' sent' : '') + (i.done ? ' skip' : ''));
      row.append(el('div', 't', i.time === undefined ? '' : P.hhmm(i.time) + (i.duration ? '–' + P.hhmm((i.time + i.duration) % 1440) : '')));
      const mid = el('div'), c = el('div', 'chips'), add = s => c.append(el('span', '', s)); mid.append(el('div', 'n', i.label || '（無標題）'));
      if (i.type === 'event') add('活動'); if (i.time === undefined && i.duration) add(i.duration + ' 分鐘');
      if (i.list) add('清單 ' + i.list); if (i.calendar) add('行事曆 ' + i.calendar); if (i.location) add('地點 ' + i.location);
      if (i.type === 'task') i.tags.forEach(t => add('#' + t));
      if (i.earlyAlert) add(i.earlyAlert === 'none' ? '不提醒' : `提前 ${i.earlyAlert} 分`); if (i.lock && i.type === 'task' && !target().unsupported.includes('lock')) add('鎖定');
      if (c.children.length) mid.append(c); i.errors.forEach(e => mid.append(el('div', 'err', `第 ${i.line} 行：${e}`))); row.append(mid);
      const s = el('div', 's', i.done ? '已完成，略過' : i.errors.length ? '需修正' : sent[i.key] ? '已送出' : noDate(i) ? '沒有日期，無法匯出' : '待匯出');
      if (sent[i.key] && !i.done && !i.errors.length) { const b = el('button', '', '再送一次'); b.disabled = busy; b.onclick = () => run([i], true); s.append(b); }
      row.append(s); box.append(row); }); });
  r.notes.forEach(n => box.append(el('p', 'hint', `第 ${n.line} 行：${n.text}`))); box.scrollTop = top;
  const n = pending().length; $('go').textContent = busy ? '匯出中…' : n ? `匯出 ${n} 筆` : '匯出'; $('go').disabled = busy || !n || !ready; $('dest').disabled = busy;
  calendar();
}
const target = () => targets.find(t => t.id === look.dest && !t.off) || targets.find(t => !t.off) || { unsupported: [] };
function useTarget() { const t = target(); sent = allSent[t.id] || {}; $('dest').value = t.id || ''; $('dest').title = t.hint || ''; $('dest').hidden = !t.id; }
$('dest').onchange = () => { setLook({ dest: $('dest').value }); useTarget(); say(target().hint); render(); };
async function run(list, force) {
  if (busy || !ready || !list.length) return; const to = target(); busy = true; render(); say(`正在送出 ${list.length} 筆到 ${to.name}…`);
  try {
    const r = await api.import(to.id, list.map(i => ({ key: i.key, params: i.params, force: !!force }))); allSent[to.id] = r.sent; useTarget(); const had = r.had ? `，${r.had} 筆原本就有，沒有重複建立` : '';
    r.cancel ? say('已取消匯出') : r.error ? say(`送出 ${r.done} 筆後中斷${had}：${r.error}`, true) : say(`已送出 ${r.done} 筆到 ${to.name}${had}`);
  } catch (e) { say('匯出失敗：' + e.message, true); }
  busy = false; render();
}
function save() { clearTimeout(saveT); saveT = null; if (cur) cur.text = ed.value; const r = api.save('pages', { pages, active: cur && cur.id }); if (r.error) say(r.error, true); else if (r.note) toast(r.note); }
function changed() { if (!busy) say(''); render(); clearTimeout(saveT); saveT = setTimeout(save, 400); }
addEventListener('beforeunload', () => { if (saveT) save(); });
/* ---- 頁面 ---- */
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const nameOf = p => p.title.trim() || '未命名';
let toastT = null;
function toast(s, label, fn) { clearTimeout(toastT); const t = $('toast'); t.replaceChildren(s); if (label) { const b = el('button', '', label); b.onclick = () => { t.replaceChildren(); fn(); }; t.append(b); } toastT = setTimeout(() => t.replaceChildren(), 8000); }
function listPages() {
  $('pages').replaceChildren(...pages.map(p => {
    const row = el('div', 'pg' + (p === cur ? ' on' : '')), a = el('button', 'pn', nameOf(p)), x = el('button', 'px', '×');
    if (p === cur) a.setAttribute('aria-current', 'page'); a.onclick = () => { openPage(p); setTab('edit'); ed.focus(); };
    a.ondblclick = () => { $('title').focus(); $('title').select(); };
    x.setAttribute('aria-label', '刪除頁面 ' + nameOf(p)); x.title = '刪除頁面'; x.onclick = () => removePage(p); row.append(a, x); return row; }));
}
function openPage(p) {
  if (p === cur) return; if (cur) { cur.text = ed.value; }
  cur = p; ready = false; ed.load(p.text); ready = true; $('title').value = p.title; if (!busy) say(''); listPages(); render(); save();
}
let vaultDir = '';
function usePages(r) { // 載入整份頁面清單
  pages = r.pages.length ? r.pages : [{ id: uid(), title: '範例', text: SAMPLE }]; cur = pages.find(p => p.id === r.active) || pages[0];
  ready = false; $('title').value = cur.title; ed.load(cur.text); ready = true; listPages(); if (lastDay) render(); if (r.error) say(r.error, true);
}
addEventListener('focus', async () => { // 在 Obsidian 改過的頁面，回到視窗時更新
  if (!ready || !vaultDir) return; if (saveT) save(); const before = ed.value, id = cur.id, r = await api.refreshPages(); if (!r || !r.pages.length) return;
  if (cur.id !== id || ed.value !== before) return; const p = r.pages.find(x => x.id === id); pages = r.pages; cur = p || pages[0]; if (ed.value !== cur.text) { ready = false; ed.load(cur.text); ready = true; } if (document.activeElement !== $('title')) $('title').value = cur.title; listPages(); render();
});
function addPage(title = '', text = '', at = pages.length) { const p = { id: uid(), title, text }; pages.splice(at, 0, p); openPage(p); setTab('edit'); title || $('title').focus(); return p; }
function removePage(p) {
  if (p === cur) p.text = ed.value; const i = pages.indexOf(p); pages.splice(i, 1);
  if (!pages.length) pages.push({ id: uid(), title: '', text: '' });
  if (p === cur) { cur = null; openPage(pages[Math.min(i, pages.length - 1)]); } else { listPages(); save(); }
  toast(`已刪除「${nameOf(p)}」`, '復原', () => { pages.splice(i, 0, p); openPage(p); setTab('edit'); });
}
$('newPage').onclick = () => addPage();
$('title').oninput = () => { cur.title = $('title').value; listPages(); clearTimeout(saveT); saveT = setTimeout(save, 400); };
$('title').onkeydown = e => { if (e.key === 'Enter' && !e.isComposing && e.keyCode !== 229) { e.preventDefault(); ed.focus(); } };

/* ---- 頁籤 ---- */
function setTab(t) {
  const was = tab; tab = t;
  for (const [id, k] of [['Edit', 'edit'], ['Brief', 'brief'], ['Kb', 'kb'], ['Diary', 'diary'], ['Book', 'book']]) { $('view' + id).hidden = t !== k; $('tab' + id).setAttribute('aria-selected', t === k); }
  if (was !== t) { if (was === 'diary') Diary.flush(); calendar(); if (t === 'diary') Diary.show(); if (t === 'book') Book.show(); if (t === 'brief') openBrief(); if (t === 'kb') openKb(); }
}
$('tabEdit').onclick = CMDtab('edit'); $('tabBrief').onclick = CMDtab('brief'); $('tabKb').onclick = CMDtab('kb'); $('tabDiary').onclick = CMDtab('diary'); $('tabBook').onclick = CMDtab('book');
function CMDtab(t) { return () => setTab(t); }
async function openFile() { const t = await api.openFile(); if (t == null) return; addPage(t.name, t.text.replace(/\r\n?/g, '\n')); ed.focus(); }
function winKeys() { // Windows 的按鍵名稱
  const t = s => s.replace(/⌘ ?/g, 'Ctrl+').replace(/⌥/g, 'Alt+').replace(/⇧/g, 'Shift+');
  document.querySelectorAll('[title]').forEach(e => { e.title = t(e.title); }); document.querySelectorAll('#helpDlg code').forEach(e => { e.textContent = t(e.textContent); });
  document.querySelectorAll('.mac').forEach(e => { e.hidden = true; }); document.querySelectorAll('.win').forEach(e => { e.hidden = false; });
}
const modal = d => d.open || d.showModal();
const CMD = { look: () => modal($('lookDlg')), help: () => modal($('helpDlg')), open: openFile, import: () => tab !== 'edit' || document.querySelector('dialog[open]') || run(pending()),
  bigger: () => setLook({ size: look.size + 1 }), smaller: () => setLook({ size: look.size - 1 }), reset: () => setLook({ size: 15 }), undo: () => (tab === 'diary' ? Diary.box : ed).undo(), redo: () => (tab === 'diary' ? Diary.box : ed).redo(),
  newPage: () => addPage(), tabEdit: () => setTab('edit'), tabBrief: () => setTab('brief'), tabKb: () => setTab('kb'), tabDiary: () => setTab('diary'), tabBook: () => setTab('book'), find: () => { setTab('kb'); $('kq').focus(); $('kq').select(); },
  raw: () => { setLook({ raw: !look.raw }); (tab === 'diary' ? Diary.box : ed).focus(); } };
api.onCommand(id => CMD[id]()); $('look').onclick = CMD.look; $('help').onclick = CMD.help; $('file').onclick = openFile; $('go').onclick = CMD.import; $('raw').onclick = CMD.raw;

paint();
Promise.all([api.load(), new Promise(r => addEventListener('DOMContentLoaded', r))]).then(([s]) => { allSent = s.sent; targets = s.targets; if (!s.mac) winKeys(); takeTargets({ targets: s.targets, sent: s.sent }); if (s.look) { Object.assign(look, s.look); if (!(look.theme in THEMES) && look.theme !== '自訂') look.theme = '跟隨系統'; }
  usePages(s.pages); setTab('edit'); vaultDir = s.vault; useTarget(); render(); paint(); tick(); if (s.mac) Agenda.start(); });
