// Notion 式編輯器：內容永遠是純 Markdown 文字，這裡只改變「看起來」與「怎麼輸入」。
import { EditorState, Compartment, Facet, Prec, Transaction } from '@codemirror/state';
import { EditorView, ViewPlugin, Decoration, WidgetType, keymap, drawSelection, placeholder, gutter, GutterMarker } from '@codemirror/view';
import { history, historyKeymap, defaultKeymap, undo, redo, moveLineUp, moveLineDown } from '@codemirror/commands';
import { autocompletion, startCompletion, pickedCompletion, closeCompletion } from '@codemirror/autocomplete';

const ITEM = /^(\s*)([-*+]|\d+[.)])[ \t]+(?:\[([^\]]*)\][ \t]+)?/; // 縮排、符號、[標記]
const HEAD = /^(#{1,6})[ \t]+/;
const MARK = /^(x|X| |活動|event|e)$/;
const indentOf = s => s.match(/^\s*/)[0].replace(/\t/g, '    ').length;
const itemOf = text => { const m = text.match(ITEM); return m && (m[3] === undefined || MARK.test(m[3]) ? m : text.match(/^(\s*)([-*+]|\d+[.)])[ \t]+/)); };
const bodyOf = text => text.replace(HEAD, '').slice(HEAD.test(text) ? 0 : (itemOf(text) || [text.match(/^\s*/)[0]])[0].length);

/* ---- 排版顯示 ---- */
const Prose = Facet.define({ combine: v => v.some(Boolean) }); // 日記：一般文章，不是任務清單
const INLINE = [[/(\*\*)([^*\s](?:[^*]*[^*\s])?)\*\*/g, 'b'], [/(~~)([^~]+)~~/g, 's'], [/(`)([^`]+)`/g, 'c'], [/(?<![*\w])(\*)([^*\s](?:[^*]*[^*\s])?)\*(?!\*)/g, 'i']];
class Box extends WidgetType {
  constructor(kind, label) { super(); this.kind = kind; this.label = label; }
  eq(o) { return o.kind === this.kind && o.label === this.label; }
  toDOM(view) {
    const e = document.createElement('span'); e.className = 'md-box md-' + this.kind;
    if (this.kind === 'bullet') { e.textContent = '•'; return e; }
    if (this.kind === 'event') { e.textContent = '活動'; return e; }
    e.setAttribute('role', 'checkbox'); e.setAttribute('aria-checked', this.kind === 'done'); e.setAttribute('aria-label', '完成');
    e.onmousedown = ev => { ev.preventDefault(); toggle(view, view.state.doc.lineAt(view.posAtDOM(e))); };
    return e;
  }
  ignoreEvent() { return true; }
}
function toggle(view, line) {
  const m = itemOf(line.text); if (!m) return;
  const done = /^x$/i.test(m[3] || ''), at = line.from + m[0].length;
  view.dispatch({ changes: { from: line.from, to: at, insert: `${m[1]}${m[2]} [${done ? ' ' : 'x'}] ` }, userEvent: 'input' });
}
const TOKENS = [[/(^|\s)(#[^\s#]+)/g, 'tag'], [/(^|\s)(@(?:"[^"]+"|[^\s"]+))/g, 'list'], [/(^|\s)(![0-9]+|!無|!none|!鎖定|!lock)(?=\s|$)/gi, 'alert'],
  [/(^|\s)(\d{1,2}[:：]\d{2}(?:[-–—~～]\d{1,2}[:：]\d{2})?)(?=\s|$)/g, 'time'], [/(^|\s)(\d{4}-\d{1,2}-\d{1,2})(?=\s|$)/g, 'time']];
function decorate(view) {
  const deco = [], atoms = [], add = (f, t, d) => deco.push(d.range(f, t)), st = view.state, prose = st.facet(Prose);
  for (const { from, to } of view.visibleRanges) for (let p = from; p <= to;) {
    const line = st.doc.lineAt(p), h = line.text.match(HEAD), it = !h && itemOf(line.text); p = line.to + 1;
    let start = 0;
    if (h) {
      start = h[0].length; add(line.from, line.from, Decoration.line({ class: `md-h md-h${Math.min(h[1].length, 3)}` }));
      const active = view.hasFocus && st.selection.ranges.some(r => r.from <= line.to && r.to >= line.from);
      add(line.from, line.from + start, active ? Decoration.mark({ class: 'md-dim' }) : Decoration.replace({}));
    } else if (it) {
      start = it[0].length; const k = it[3] || '', kind = prose && it[3] === undefined ? 'bullet' : /^x$/i.test(k) ? 'done' : /活動|e/i.test(k) ? 'event' : 'todo';
      add(line.from, line.from, Decoration.line({ class: 'md-item' + (kind === 'done' ? ' md-isdone' : ''), attributes: { style: `--in:${Math.min(indentOf(line.text), 24) / 2}` } }));
      const w = Decoration.replace({ widget: new Box(kind) }).range(line.from, line.from + start); deco.push(w); atoms.push(w);
    } else if (prose) { if (/^\s*>/.test(line.text)) add(line.from, line.from, Decoration.line({ class: 'md-quote' })); } else if (line.text.trim()) add(line.from, line.from, Decoration.line({ class: 'md-plain', attributes: { title: '不是任務，不會匯出' } }));
    if (prose) { const on = view.hasFocus && st.selection.ranges.some(r => r.from <= line.to && r.to >= line.from), used = [];
      for (const [re, c] of INLINE) for (const m of line.text.slice(start).matchAll(re)) { const a = line.from + start + m.index, b = a + m[0].length, n = m[1].length; if (used.some(([x, y]) => a < y && b > x)) continue; used.push([a, b]);
        add(a + n, b - n, Decoration.mark({ class: 'md-i-' + c })); for (const [x, y] of [[a, a + n], [b - n, b]]) add(x, y, on ? Decoration.mark({ class: 'md-dim' }) : Decoration.replace({})); } }
    else if (it) for (const [re, c] of TOKENS) for (const m of line.text.slice(start).matchAll(re)) {
      const a = line.from + start + m.index + m[1].length; add(a, a + m[2].length, Decoration.mark({ class: 'md-tok md-t-' + c })); }
  }
  return { deco: Decoration.set(deco, true), atoms: Decoration.set(atoms, true) };
}
const pretty = ViewPlugin.fromClass(class {
  constructor(v) { Object.assign(this, decorate(v)); }
  update(u) {
    // 注音等輸入法組字時不重建，避免打斷選字
    if (u.view.composing) { if (u.docChanged) { this.deco = this.deco.map(u.changes); this.atoms = this.atoms.map(u.changes); } this.stale = true; return; }
    if (this.stale || u.docChanged || u.selectionSet || u.viewportChanged || u.focusChanged) { Object.assign(this, decorate(u.view)); this.stale = false; }
  }
}, { decorations: p => p.deco, provide: p => EditorView.atomicRanges.of(v => v.plugin(p)?.atoms || Decoration.none),
  eventHandlers: { compositionend(e, v) { setTimeout(() => v.dispatch({}), 30); } } });

/* ---- 「/」選單 ---- */
const pad = n => String(n).padStart(2, '0');
const isoIn = n => { const d = new Date(); d.setDate(d.getDate() + n); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
const nextMonday = () => isoIn(7 - (new Date().getDay() + 6) % 7);
const nextHalf = () => { const d = new Date(), t = (Math.floor((d.getHours() * 60 + d.getMinutes()) / 30) + 1) * 30 % 1440; return `${pad(Math.floor(t / 60))}:${pad(t % 60)}`; };
const head = text => (itemOf(text) || ['', ''])[0];
const asItem = text => itemOf(text) ? text : '- ' + bodyOf(text);
// 每個動作：拿到去掉「/…」後的整行，回傳 [新內容, 選取起, 選取迄]（以行首起算）
const end = s => [s, s.length, s.length];
const tail = (add, sel, unit = 0) => text => { const s = asItem(text).replace(/\s*$/, ' ') + add; return [s, s.length - unit - sel, s.length - unit]; }; // 選取數字，單位留著
const lead = (word, sel) => text => { const t = asItem(text), h = head(t), b = t.slice(h.length); return sel ? [h + word + ' ' + b, h.length, h.length + word.length] : end(h + word + ' ' + b); };
const dated = f => text => { const d = f(); return itemOf(text) ? lead(d)(text) : bodyOf(text).trim() ? end(`- ${d} ${bodyOf(text)}`) : end(`# ${d}\n- `); };
const MENU = [
  ['區塊', '待辦任務', '可勾選的任務', 'todo task renwu daiban', t => end(t.match(/^\s*/)[0] + '- [ ] ' + bodyOf(t))],
  ['區塊', '行事曆活動', '匯出成活動，不是任務', 'event calendar huodong', t => end(t.match(/^\s*/)[0] + '- [活動] ' + bodyOf(t))],
  ['區塊', '子項目', '縮排到上一項底下', 'sub child indent zi', t => end('  ' + asItem(t))],
  ['區塊', '清單標題', 'Sorted³ 的清單名稱', 'list heading qingdan', t => end('## ' + bodyOf(t))],
  ['日期', '今天', () => isoIn(0), 'today jintian', dated(() => isoIn(0))],
  ['日期', '明天', () => isoIn(1), 'tomorrow mingtian', dated(() => isoIn(1))],
  ['日期', '後天', () => isoIn(2), 'houtian', dated(() => isoIn(2))],
  ['日期', '下週一', nextMonday, 'monday next week xiazhou', dated(nextMonday)],
  ['設定', '開始時間', nextHalf, 'time start shijian', t => lead(nextHalf(), true)(t)],
  ['設定', '時長', '例如 30m、1.5h', 'duration length shichang', tail('30m', 2, 1)],
  ['設定', '標籤', '#標籤', 'tag biaoqian', tail('#', 0)],
  ['設定', '指定清單', '@清單，活動則是行事曆', 'list calendar zhiding', tail('@', 0)],
  ['設定', '提醒', '提前幾分鐘', 'alert remind tixing', tail('!10', 2)],
  ['設定', '鎖定時間', '自動排程時不移動', 'lock suoding', t => end(asItem(t).replace(/\s*$/, ' ') + '!鎖定')]
];
function slash(ctx) {
  const m = ctx.matchBefore(/(?:^|\s)[\/／][^\s\/／]*$/); if (!m) return null;
  const from = m.from + m.text.search(/[\/／]/), q = ctx.state.sliceDoc(from + 1, ctx.pos).toLowerCase();
  const options = MENU.filter(([, l, , k]) => l.includes(q) || k.split(' ').some(w => w.startsWith(q))).map(([section, label, d, , fn], i) => ({
    label, detail: typeof d === 'function' ? d() : d, section: { name: section, rank: ['區塊', '日期', '設定'].indexOf(section) }, boost: -i,
    apply(view, c, f, t) {
      const line = view.state.doc.lineAt(f), [s, a, b] = fn(line.text.slice(0, f - line.from) + line.text.slice(t - line.from));
      view.dispatch({ changes: { from: line.from, to: line.to, insert: s }, selection: { anchor: line.from + a, head: line.from + b }, annotations: pickedCompletion.of(c), userEvent: 'input.complete', scrollIntoView: true });
    } }));
  return options.length ? { from, options, filter: false } : null;
}

/* ---- 鍵盤 ---- */
const put = (view, line, text, caret) => { view.dispatch({ changes: { from: line.from, to: line.to, insert: text }, selection: { anchor: line.from + caret }, userEvent: 'input', scrollIntoView: true }); return true; };
const single = v => { const r = v.state.selection.main; return v.state.selection.ranges.length === 1 && r.empty ? { pos: r.head, line: v.state.doc.lineAt(r.head) } : null; };
function enter(v) {
  const c = single(v); if (!c) return false; const { line, pos } = c, m = itemOf(line.text), h = line.text.match(HEAD);
  if (m && pos >= line.from + m[0].length) {
    if (!line.text.slice(m[0].length).trim()) return m[1].length >= 2 ? put(v, line, line.text.slice(2), m[0].length - 2) : put(v, line, '', 0);
    const num = m[2].match(/^(\d+)(.)/), t = '\n' + m[1] + (num ? +num[1] + 1 + num[2] : m[2]) + ' ' + (/^[xX ]$/.test(m[3] || '') ? '[ ] ' : '');
    v.dispatch({ changes: { from: pos, insert: t }, selection: { anchor: pos + t.length }, userEvent: 'input', scrollIntoView: true }); return true;
  }
  if (h && pos === line.to) { v.dispatch({ changes: { from: pos, insert: '\n- ' }, selection: { anchor: pos + 3 }, userEvent: 'input', scrollIntoView: true }); return true; }
  return false;
}
function backspace(v) { // 在項目開頭：先退縮排，再變回一般文字
  const c = single(v); if (!c) return false; const m = itemOf(c.line.text); if (!m || c.pos !== c.line.from + m[0].length) return false;
  return m[1].length >= 2 ? put(v, c.line, c.line.text.slice(2), m[0].length - 2) : put(v, c.line, c.line.text.slice(m[0].length), 0);
}
function shift(dir) { return v => {
  const r = v.state.selection.main, changes = []; let any = false;
  for (let p = r.from; p <= r.to;) { const l = v.state.doc.lineAt(p); p = l.to + 1; if (!itemOf(l.text)) continue; any = true;
    if (dir > 0) changes.push({ from: l.from, insert: '  ' }); else if (/^\s/.test(l.text)) changes.push({ from: l.from, to: l.from + l.text.match(/^( {1,2}|\t)/)[0].length }); }
  if (changes.length) v.dispatch({ changes, userEvent: 'input.indent' }); return any; }; }
const bracket = EditorView.inputHandler.of((v, from, to, text) => { // 「[] 」變成待辦
  if (text !== ' ' || from !== to) return false; const l = v.state.doc.lineAt(from); if (l.text.slice(0, from - l.from) !== '[]') return false;
  v.dispatch({ changes: { from: l.from, to: from, insert: '- [ ] ' }, selection: { anchor: l.from + 6 }, userEvent: 'input' }); return true; });

// 排版模式下，游標不停在隱藏的符號裡
const bodyStart = l => l.from + (itemOf(l.text) || [''])[0].length;
const snap = EditorState.transactionFilter.of(tr => {
  if (!tr.selection || tr.docChanged || tr.newSelection.ranges.length > 1 || !tr.newSelection.main.empty) return tr;
  const p = tr.newSelection.main.head, b = bodyStart(tr.newDoc.lineAt(p)); return p < b ? [tr, { selection: { anchor: b }, sequential: true }] : tr;
});
const go = (v, p) => { v.dispatch({ selection: { anchor: p }, scrollIntoView: true, userEvent: 'select' }); return true; };
const home = v => { const c = single(v); return !!c && !!itemOf(c.line.text) && c.pos > bodyStart(c.line) && go(v, Math.max(bodyStart(c.line), v.moveToLineBoundary(v.state.selection.main, false).head)); };
const left = v => { const c = single(v); return !!c && !!itemOf(c.line.text) && c.pos === bodyStart(c.line) && go(v, Math.max(c.line.from - 1, 0)); };
const del = v => { // 行尾按向前刪除：下一項接上來，不留下符號
  const c = single(v); if (!c || c.pos !== c.line.to || c.line.number === v.state.doc.lines) return false; const n = v.state.doc.line(c.line.number + 1);
  if (!itemOf(n.text)) return false; v.dispatch({ changes: { from: c.pos, to: bodyStart(n) }, userEvent: 'delete' }); return true; };
const richKeys = Prec.high(keymap.of([{ key: 'Home', run: home }, { key: 'Mod-ArrowLeft', run: home }, { mac: 'Ctrl-a', run: home }, { key: 'ArrowLeft', run: left }, { key: 'Delete', run: del }]));

/* ---- 拖曳與區塊選單 ---- */
// 區塊範圍：項目帶著子項目；標題帶著底下整段
function blockEnd(doc, n) {
  const t = doc.line(n).text, h = t.match(HEAD); let e = n;
  if (h) { for (let i = n + 1; i <= doc.lines; i++) { const k = doc.line(i).text.match(HEAD); if (k && k[1].length <= h[1].length) break; e = i; } return e; }
  if (itemOf(t)) for (let i = n + 1; i <= doc.lines; i++) { const s = doc.line(i).text; if (!itemOf(s) || indentOf(s) <= indentOf(t)) break; e = i; }
  return e;
}
function moveBlock(view, n, before) { // 把第 n 行的區塊移到第 before 行之前（lines+1 = 最後）
  const doc = view.state.doc, e = blockEnd(doc, n); if (before >= n && before <= e + 1) return;
  const all = doc.toString().split('\n'); let blk = all.slice(n - 1, e);
  if (itemOf(blk[0])) { // 依新位置調整縮排，不會掛到不存在的上層
    const rest = before > e ? all.slice(0, before - 1).filter((_, i) => i < n - 1 || i >= e) : all.slice(0, before - 1);
    const prev = rest[rest.length - 1] || '', next = all[before - 1] || '', old = indentOf(blk[0]);
    const want = itemOf(next) ? indentOf(next) : itemOf(prev) ? Math.min(old, indentOf(prev)) : 0;
    blk = blk.map(s => ' '.repeat(Math.max(0, indentOf(s) - old + want)) + s.trimStart());
  }
  const a = Math.min(n, before), b = Math.max(e, before - 1);
  const mid = before > e ? [...all.slice(e, before - 1), ...blk] : [...blk, ...all.slice(before - 1, n - 1)];
  const at = before > e ? b - blk.length + 1 : a; // 新的起始行
  const from = doc.line(a).from, to = doc.line(b).to, pos = from + mid.slice(0, at - a + 1).join('\n').length;
  view.dispatch({ changes: { from, to, insert: mid.join('\n') }, selection: { anchor: pos }, userEvent: 'move.drop', scrollIntoView: true });
}
class Grip extends GutterMarker { constructor(c) { super(); this.elementClass = c; } eq(o) { return o.elementClass === this.elementClass; } toDOM() { const e = document.createElement('div'); e.className = 'md-grip'; e.textContent = '⠿'; e.title = '拖曳移動，點一下開選單'; return e; } }
const grips = ['', 'md-g1', 'md-g2', 'md-g2'].map(c => new Grip(c)); // 標題較高，把手要對齊文字
const gripFor = t => !t.trim() ? null : grips[Math.min((t.match(HEAD) || ['', ''])[1].length, 3)];
let menu = null;
const closeMenu = () => { if (menu) { menu.remove(); menu = null; removeEventListener('mousedown', outside, true); removeEventListener('keydown', esc, true); } };
const outside = e => { if (!menu.contains(e.target)) closeMenu(); };
const esc = e => { if (e.key === 'Escape') { e.preventDefault(); closeMenu(); } };
function openMenu(view, n, x, y) {
  closeMenu(); const line = view.state.doc.line(n), last = blockEnd(view.state.doc, n); menu = document.createElement('div'); menu.className = 'md-menu'; menu.setAttribute('role', 'menu');
  const set = f => () => { const l = view.state.doc.line(n), s = f(l.text); put(view, l, s, s.length); };
  const ind = t => t.match(/^\s*/)[0];
  [['轉為待辦任務', set(t => ind(t) + '- [ ] ' + bodyOf(t))], ['轉為行事曆活動', set(t => ind(t) + '- [活動] ' + bodyOf(t))], ['轉為清單標題', set(t => '## ' + bodyOf(t))],
    ['複製一份', () => { const d = view.state.doc, s = d.sliceString(line.from, d.line(last).to); view.dispatch({ changes: { from: d.line(last).to, insert: '\n' + s }, userEvent: 'input' }); }],
    [last > n ? `刪除（含底下 ${last - n} 行）` : '刪除', () => { const d = view.state.doc, t = d.line(last).to; view.dispatch({ changes: t < d.length ? { from: line.from, to: t + 1 } : { from: Math.max(0, line.from - 1), to: t }, userEvent: 'delete' }); }]
  ].forEach(([label, fn]) => { const b = document.createElement('button'); b.textContent = label; b.setAttribute('role', 'menuitem'); b.onclick = () => { closeMenu(); fn(); view.focus(); }; menu.append(b); });
  document.body.append(menu); menu.style.left = x + 'px'; menu.style.top = Math.min(y, innerHeight - menu.offsetHeight - 8) + 'px';
  addEventListener('mousedown', outside, true); addEventListener('keydown', esc, true); menu.firstChild.focus();
}
const handles = gutter({ class: 'md-grips', lineMarker: (v, l) => gripFor(v.state.doc.lineAt(l.from).text), lineMarkerChange: u => u.docChanged,
  domEventHandlers: { mousedown(view, block, e) {
    const line = view.state.doc.lineAt(block.from), n = line.number; if (e.button || !line.text.trim()) return false; e.preventDefault(); closeMenu();
    const x0 = e.clientX, y0 = e.clientY, startDoc = view.state.doc; let bar = null, before = null;
    const stop = () => { removeEventListener('mousemove', mv); removeEventListener('mouseup', up); removeEventListener('keydown', key, true); bar?.remove(); document.body.classList.remove('md-dragging'); };
    const mv = ev => {
      if (!bar && Math.hypot(ev.clientX - x0, ev.clientY - y0) < 5) return;
      if (!bar) { bar = document.createElement('div'); bar.className = 'md-drop'; document.body.append(bar); document.body.classList.add('md-dragging'); }
      const box = view.scrollDOM.getBoundingClientRect(); if (ev.clientY < box.top + 30) view.scrollDOM.scrollTop -= 14; else if (ev.clientY > box.bottom - 30) view.scrollDOM.scrollTop += 14;
      const b = view.lineBlockAtHeight(ev.clientY - view.documentTop), low = ev.clientY - view.documentTop > (b.top + b.bottom) / 2;
      before = view.state.doc.lineAt(b.from).number + (low ? 1 : 0);
      const c = view.contentDOM.getBoundingClientRect(); Object.assign(bar.style, { left: c.left + 'px', width: c.width + 'px', top: view.documentTop + (low ? b.bottom : b.top) - 1 + 'px' });
    };
    const up = () => { const drag = !!bar; stop(); if (view.state.doc !== startDoc) return; if (drag) { if (before) moveBlock(view, n, before); view.focus(); } else openMenu(view, n, x0 + 8, y0 + 8); };
    const key = ev => { if (ev.key === 'Escape') { ev.preventDefault(); stop(); } };
    addEventListener('mousemove', mv); addEventListener('mouseup', up); addEventListener('keydown', key, true); return true; } } });

/* ---- 對外介面 ---- */
function create(parent, onChange, opts = {}) {
  const mode = new Compartment(), rich = [pretty, handles, snap, richKeys];
  const state = doc => EditorState.create({ doc, extensions: [
    history(), drawSelection(), EditorView.lineWrapping, bracket, Prose.of(!!opts.prose), placeholder(opts.placeholder || '輸入「/」叫出選單，或用「- 」開始寫任務'), mode.of(raw ? [] : rich),
    autocompletion({ override: [slash], icons: false, interactionDelay: 0, tooltipClass: () => 'md-slash', maxRenderedOptions: 30 }),
    Prec.high(keymap.of([{ key: 'Enter', run: enter }, { key: 'Backspace', run: backspace }, { key: 'Tab', run: shift(1), shift: shift(-1) }, { key: 'Alt-ArrowUp', run: moveLineUp }, { key: 'Alt-ArrowDown', run: moveLineDown }])),
    keymap.of([...historyKeymap, ...defaultKeymap.filter(k => k.key !== 'Mod-Enter')]),
    EditorView.contentAttributes.of({ 'aria-label': 'Markdown 內容', spellcheck: 'false', autocorrect: 'off', autocapitalize: 'off' }),
    EditorView.updateListener.of(u => { if (u.docChanged) onChange(); }) ] });
  let raw = false; const view = new EditorView({ parent, state: state('') });
  return {
    view, get value() { return view.state.doc.toString(); },
    load(t) { view.setState(state(t)); },
    insert(t) { const r = view.state.selection.main; view.dispatch({ changes: { from: r.from, to: r.to, insert: t }, selection: { anchor: r.from + t.length }, userEvent: 'input', scrollIntoView: true }); },
    caret(p) { view.dispatch({ selection: { anchor: p }, scrollIntoView: true }); },
    focus: () => view.focus(), undo: () => undo(view), redo: () => redo(view),
    setRaw(v) { raw = v; closeCompletion(view); closeMenu(); parent.classList.toggle('raw', v); view.dispatch({ effects: mode.reconfigure(v ? [] : rich) }); }
  };
}
window.MDEditor = { create };
