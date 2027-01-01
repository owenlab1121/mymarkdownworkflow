/* Markdown 唯讀顯示（每日簡報與知識庫共用）：一律用 textContent 組畫面，不執行內容裡的 HTML。 */
function inline(box, s) { // **粗體** `程式碼` ~~刪除~~ [連結](網址) 網址 #標籤
  const re = /!?\[\[([^\]|]+)(?:\|([^\]]+))?\]\]|\*\*([^*]+(?:\*(?!\*)[^*]+)*)\*\*|`([^`]+)`|~~(.+?)~~|\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)|(https?:\/\/[^\s<>（）()「」，。、]+)|(^|\s)(#[^\s#]+)/g; let at = 0, m;
  const link = (t, u) => { const a = el('a', '', t); a.href = u; a.title = u; a.onclick = e => { e.preventDefault(); api.openLink(u); }; return a; };
  while ((m = re.exec(s))) {
    box.append(s.slice(at, m.index)); at = re.lastIndex;
    if (m[1]) { const a = el('a', 'wiki', m[2] || m[1]); a.href = '#'; a.onclick = e => { e.preventDefault(); openWiki(m1); }; const m1 = m[1]; box.append(a); }
    else if (m[3]) inline(box.appendChild(el('strong')), m[3]); else if (m[4]) box.append(el('code', '', m[4])); else if (m[5]) inline(box.appendChild(el('s')), m[5]);
    else if (m[6]) box.append(link(m[6], m[7])); else if (m[8]) box.append(link(m[8], m[8])); else box.append(m[9], el('span', 'md-tok', m[10]));
  }
  box.append(s.slice(at)); return box;
}
// 簡報項目 → 編輯頁的一行任務
const plainTask = s => s.replace(/^!{1,3}\s+/, '').replace(/\s*@done\([^)]*\)/g, '').replace(/\*\*|~~|`/g, '').replace(/\[([^\]]+)\]\([^)]*\)/g, '$1').trim();
function renderMd(root, text, tasks) {
  const lines = text.split(/\r?\n/); root.replaceChildren(); let box = root, para = null;
  for (let i = 0; i < lines.length; i++) {
    const s = lines[i]; let m;
    if (/^\s*(```|~~~)/.test(s)) { para = null; const c = []; for (i++; i < lines.length && !/^\s*(```|~~~)/.test(lines[i]); i++) c.push(lines[i]); box.append(el('pre', '', c.join('\n'))); continue; }
    if (!s.trim()) { para = null; continue; }
    if ((m = s.match(/^(#{1,6})\s+(.*)$/))) { para = null;
      if (m[1].length <= 2) { box = root; root.append(inline(el('h4'), m[2])); }
      else { const d = el('details'); d.open = true; d.append(inline(el('summary'), m[2])); root.append(d); box = d; } continue; }
    if (/^\s*([-*_])(\s*\1){2,}\s*$/.test(s)) { para = null; box.append(el('hr')); continue; }
    if ((m = s.match(/^\s*>\s?(.*)$/))) { para = null; const q = box.lastChild && box.lastChild.tagName === 'BLOCKQUOTE' && /^\s*>/.test(lines[i - 1] || '') ? box.lastChild : box.appendChild(el('blockquote')); inline(q.appendChild(el('div')), m[1]); continue; }
    if (/^\s*\|.*\|\s*$/.test(s)) { para = null; const t = el('table');
      for (; i < lines.length && /^\s*\|.*\|\s*$/.test(lines[i]); i++) { if (/^[\s|:-]+$/.test(lines[i])) continue; const tr = t.appendChild(el('tr')); lines[i].trim().slice(1, -1).split('|').forEach(c => inline(tr.appendChild(el(t.rows.length > 1 ? 'td' : 'th')), c.trim())); }
      i--; box.append(t); continue; }
    if ((m = s.match(/^(\s*)(?:[-*+]|(\d+[.)]))\s+(?:\[([ xX\->])\]\s+)?(.*)$/))) { para = null;
      const row = el('div', 'bi'), done = /x/i.test(m[3] || ''), body = el('div'); row.style.setProperty('--in', Math.min(m[1].replace(/\t/g, '    ').length, 12) / 2);
      if (m[3]) { const b = el('span', 'md-box ' + (done ? 'md-done' : 'md-todo')); b.setAttribute('role', 'img'); b.setAttribute('aria-label', done ? '已完成' : '未完成'); row.append(b); if (done) row.classList.add('done'); } else row.append(el('span', 'dot', m[2] || '•'));
      const p = m[3] && m[4].match(/^(!{1,3})\s+(.*)$/); if (p) body.append(el('span', 'pri', p[1])); inline(body, p ? p[2] : m[4]); row.append(body);
      if (tasks && m[3] && !done) { const t = plainTask(m[4]), b = el('button', '', '加入頁面'), has = () => cur && ed.value.includes(t); b.disabled = has(); if (b.disabled) b.textContent = '已加入';
        b.title = '加到目前頁面的今天段落'; b.onclick = () => { if (!has()) { goDay(iso(new Date()), t); toast(`已加到「${nameOf(cur)}」的今天`, '前往', () => setTab('edit')); } b.disabled = true; b.textContent = '已加入'; }; row.append(b); }
      box.append(row); continue; }
    if (para) para.append(el('br')); else para = box.appendChild(el('p')); inline(para, s);
  }
}
