// Markdown → Sorted³ 項目。瀏覽器與 Node 測試共用。
(function (root) {
  const pad = n => String(n).padStart(2, '0');
  const ymd = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const addDays = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
  const WD = { 日: 0, 天: 0, 一: 1, 二: 2, 三: 3, 四: 4, 五: 5, 六: 6 };

  function realDate(y, m, d) {
    const t = new Date(y, m - 1, d);
    return t.getFullYear() === y && t.getMonth() === m - 1 && t.getDate() === d ? t : null;
  }

  // 回傳 yyyy-MM-dd；不是日期回傳 null；像日期但不存在（2/30）回傳 false
  function parseDate(s, now) {
    const today = addDays(now, 0);
    const rel = { 今天: 0, 今日: 0, today: 0, 明天: 1, 明日: 1, tomorrow: 1, 後天: 2, 大後天: 3 };
    const key = s.toLowerCase();
    if (Object.prototype.hasOwnProperty.call(rel, key)) return ymd(addDays(today, rel[key]));
    let m = s.match(/^(\d{4})[-\/.年](\d{1,2})[-\/.月](\d{1,2})日?$/);
    if (m) { const d = realDate(+m[1], +m[2], +m[3]); return d ? ymd(d) : false; }
    m = s.match(/^(\d{1,2})\/(\d{1,2})$/) || s.match(/^(\d{1,2})月(\d{1,2})日$/);
    if (m) {
      // 沒寫年份：取今天起最近的一次
      for (let y = today.getFullYear(); y <= today.getFullYear() + 8; y++) {
        const d = realDate(y, +m[1], +m[2]);
        if (d && d >= today) return ymd(d);
      }
      return false;
    }
    m = s.match(/^(下)?(?:週|周|星期|禮拜)([一二三四五六日天])$/);
    if (m) {
      const want = WD[m[2]];
      if (m[1]) { // 下週X：下一個週一開始的那週
        const monday = addDays(today, 7 - ((today.getDay() + 6) % 7));
        return ymd(addDays(monday, (want + 6) % 7));
      }
      return ymd(addDays(today, (want - today.getDay() + 7) % 7)); // 週X：今天起最近的一次
    }
    return null;
  }

  function parseTime(s) {
    const m = s.match(/^(\d{1,2})[:：](\d{2})$/);
    if (!m) return null;
    return +m[1] < 24 && +m[2] < 60 ? +m[1] * 60 + +m[2] : false;
  }
  function parseRange(s) {
    const p = s.split(/[-–—~～]/);
    if (p.length !== 2) return null;
    const a = parseTime(p[0]), b = parseTime(p[1]);
    if (a === null || b === null) return null;
    if (a === false || b === false || a === b) return false;
    return { start: a, duration: (b - a + 1440) % 1440 };
  }
  function parseDuration(s) {
    s = s.replace(/^~/, '').toLowerCase();
    let m = s.match(/^(\d+(?:\.\d+)?)(?:h|hr|小時)(?:(\d+)(?:m|min|分鐘|分)?)?$/);
    if (m) return Math.round(+m[1] * 60) + (m[2] ? +m[2] : 0) || null;
    m = s.match(/^(\d+)(?:m|min|分鐘|分)$/);
    return m ? +m[1] || null : null;
  }
  const hhmm = t => `${pad(Math.floor(t / 60))}:${pad(t % 60)}`;

  // 切字，保留 @"有 空格" 為一個 token
  const tokenize = s => s.match(/(?:@|地點[:：]|loc:)"[^"]*"|\S+/gi) || [];
  const unquote = s => s.replace(/^"|"$/g, '');

  function readToken(tok, it, now) {
    let r;
    if ((r = parseDate(tok, now)) !== null) {
      if (r === false) it.errors.push(`日期不存在：${tok}`); else it.date = r;
      return true;
    }
    if ((r = parseRange(tok)) !== null) {
      if (r === false) it.errors.push(`時間有誤：${tok}`);
      else { it.time = r.start; it.duration = r.duration; }
      return true;
    }
    if ((r = parseTime(tok)) !== null) {
      if (r === false) it.errors.push(`時間有誤：${tok}`); else it.time = r;
      return true;
    }
    if ((r = parseDuration(tok)) !== null) { it.duration = r; return true; }
    if (/^!(鎖定|lock)$/i.test(tok)) { it.lock = true; return true; }
    if (/^!(無|none)$/i.test(tok)) { it.earlyAlert = 'none'; return true; }
    if ((r = tok.match(/^!(\d+)(?:m|分|分鐘)?$/i))) { it.earlyAlert = r[1]; return true; }
    return false;
  }

  function parseItem(text, it, now) {
    let toks = tokenize(text);
    // 標籤、清單、地點：任何位置
    toks = toks.filter(t => {
      if (/^#[^\s#]+$/.test(t)) { it.tags.push(t.slice(1)); return false; }
      if (/^@("[^"]+"|[^\s"]+)$/.test(t)) { it.place = unquote(t.slice(1)); return false; }
      const m = t.match(/^(?:地點[:：]|loc:)(.+)$/i);
      if (m) { it.location = unquote(m[1]); return false; }
      return true;
    });
    // 日期、時間、時長、提醒：只看開頭與結尾，避免誤判標題中的字
    while (toks.length && readToken(toks[0], it, now)) toks.shift();
    while (toks.length > 1 && readToken(toks[toks.length - 1], it, now)) toks.pop();
    it.title = toks.join(' ').replace(/\*\*(.+?)\*\*|__(.+?)__/g, '$1$2').replace(/`(.+?)`/g, '$1').trim();
  }

  function parse(md, now) {
    now = now || new Date();
    const items = [], notes = [];
    const heads = []; // 標題堆疊 {level, date|list}
    let stack = [], fence = false;
    md.split(/\r?\n/).forEach((raw, i) => {
      const line = i + 1;
      if (/^\s*(```|~~~)/.test(raw)) { fence = !fence; return; }
      if (fence || !raw.trim()) return;
      let m = raw.match(/^(#{1,6})\s+(.+?)\s*#*$/);
      if (m) {
        const level = m[1].length;
        while (heads.length && heads[heads.length - 1].level >= level) heads.pop();
        const h = { level };
        const words = m[2].split(/\s+/);
        const d = parseDate(words[0], now);
        if (d === false) { h.bad = words[0]; notes.push({ line, text: `標題日期不存在：${words[0]}` }); }
        else if (d) { h.date = d; }
        else h.list = m[2];
        heads.push(h); stack = [];
        return;
      }
      m = raw.match(/^(\s*)(?:[-*+]|\d+[.)])\s+(?:\[([^\]]*)\]\s+)?(.*)$/);
      if (!m && /^\s*(?:[-*+]|\d+[.)])\s*$/.test(raw) || m && !m[3].trim() && !(m[2] || '').trim()) return; // 剛換行、還沒打字的空項目
      if (!m) { notes.push({ line, text: '不是清單項目，不會匯入' }); return; }
      const indent = m[1].replace(/\t/g, '    ').length;
      let mark = m[2], body = m[3];
      const it = { line, type: 'task', tags: [], errors: [], done: false };
      if (mark !== undefined) {
        if (/^x$/i.test(mark)) it.done = true;
        else if (/^(活動|event|e)$/i.test(mark)) it.type = 'event';
        else if (mark.trim()) body = `[${mark}] ${body}`;
      }
      while (stack.length && stack[stack.length - 1].indent >= indent) stack.pop();
      const parent = stack.length ? stack[stack.length - 1].it : null;
      const headDate = heads.filter(h => h.date || h.bad).pop();
      const headList = heads.filter(h => h.list).pop();
      parseItem(body, it, now);
      stack.push({ indent, it });
      if (!it.date) {
        if (parent && parent.date) it.date = parent.date;
        else if (headDate && headDate.bad) it.errors.push(`標題日期不存在：${headDate.bad}`);
        else if (headDate) it.date = headDate.date;
      }
      if (it.time !== undefined && !it.date && !it.errors.length) it.date = ymd(now);
      if (!it.title) it.errors.push('缺少標題');
      if (it.type === 'event') {
        it.calendar = it.place;
        if (!it.date) it.errors.push('活動需要日期');
      } else {
        it.list = it.place || (parent && parent.list) || (headList && headList.list);
        if (it.location) it.errors.push('地點只能用在 [活動]');
      }
      if (parent) {
        it.parent = parent.label || parent.title;
        it.above = [...(parent.above || []), parent.line];
        if (parent.done) it.done = true;
      }
      it.label = it.parent ? `${it.parent}：${it.title}` : it.title;
      items.push(it);
    });

    const seen = {};
    items.forEach(it => {
      const p = { title: it.label, type: it.type };
      if (it.date) p.date = it.date + (it.time !== undefined ? ' ' + hhmm(it.time) : '');
      if (it.duration) p.duration = String(it.duration);
      if (it.earlyAlert) p.earlyAlert = it.earlyAlert;
      if (it.type === 'event') {
        if (it.calendar) p.calendar = it.calendar;
        if (it.location) p.location = it.location;
      } else {
        if (it.list) p.list = it.list;
        if (it.tags.length) p.tags = it.tags.join(',');
        if (it.lock) p.lock = 'true';
      }
      it.params = p;
      const k = JSON.stringify(p);
      seen[k] = (seen[k] || 0) + 1;
      it.key = k + '#' + seen[k]; // 同一份文件內完全相同的兩行視為兩筆
    });
    return { items, notes };
  }
  root.SortedMD = { parse, parseDate, hhmm };
  if (typeof module !== 'undefined') module.exports = root.SortedMD;
})(typeof window !== 'undefined' ? window : globalThis);
