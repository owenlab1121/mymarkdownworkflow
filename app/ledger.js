// 記帳的資料模型與計算。畫面、主程序與測試共用，不碰檔案。
(function (root) {
  const TYPES = { expense: '支出', income: '收入', transfer: '轉帳', repay: '繳卡費', withdrawal: '提領', deposit: '存入', top_up: '儲值' };
  const ACCTS = { cash: '現金', bank: '銀行', credit_card: '信用卡', wallet: '錢包', custom: '其他' }, EVERY = { day: '天', week: '週', month: '月', year: '年' };
  const moves = t => t.type !== 'expense' && t.type !== 'income', r2 = n => Math.round((n + Number.EPSILON) * 100) / 100;
  const pad = n => String(n).padStart(2, '0'), iso = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const valid = s => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s || ''); if (!m) return false; const d = new Date(+m[1], m[2] - 1, +m[3]); return iso(d) === s; };
  const addMonths = (ym, n) => { const [y, m] = ym.split('-').map(Number), d = new Date(y, m - 1 + n, 1); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`; };
  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  const CATS = [['飲食', ['早餐', '午餐', '晚餐', '飲料點心', '食材']], ['居住', ['房租房貸', '水費', '電費', '瓦斯費', '網路電話']], ['交通', ['大眾運輸', '加油', '停車']], ['生活', ['日用品', '服飾', '醫療', '娛樂', '學習']], ['其他', ['禮金', '稅金保險', '雜項']]];
  const empty = () => ({ v: 1, accounts: [{ id: 'cash', name: '現金', type: 'cash', initial: 0, active: true }, { id: 'bank', name: '銀行', type: 'bank', initial: 0, active: true }, { id: 'card', name: '信用卡', type: 'credit_card', initial: 0, active: true }],
    cats: [...CATS.flatMap(([group, l]) => l.map(name => ({ group, name, type: 'expense' }))), ...['薪水', '獎金', '利息', '其他收入'].map(name => ({ group: '收入', name, type: 'income' }))], txs: [], rules: [] });
  // 分期：parts 是每期 [本金, 利息與手續費]，first 是第一期的月份
  const split = (amount, n) => { const each = Math.floor(amount / n), out = Array.from({ length: n }, () => [each, 0]); out[0][0] = r2(amount - each * (n - 1)); return out; };
  // 一筆交易在報表上的收支：[月份, 收入或支出, 金額, 群組, 分類]
  function lines(t) {
    const out = [], ym = t.date.slice(0, 7);
    if (!moves(t)) { if (t.inst) t.inst.parts.forEach((p, i) => out.push([addMonths(t.inst.first, i), t.type, p[0] + p[1], t.group || '', t.cat || '', i + 1])); else out.push([ym, t.type, t.amount, t.group || '', t.cat || '', 0]); }
    if (t.fee) out.push([ym, 'expense', t.fee, '手續費', '銀行手續費', 0]); return out;
  }
  // upto：只算到這天；之後的日期是預定，不影響餘額
  function report(db, match, upto) {
    const cap = upto ? upto.slice(0, 7) : '9999-99', r = { income: 0, expense: 0, months: {}, cats: new Map() };
    for (const t of db.txs) { if (upto && t.date > upto) continue; for (const [ym, k, a, g, c] of lines(t)) { if (!ym.startsWith(match) || ym > cap) continue; r[k] += a; (r.months[ym] ||= { income: 0, expense: 0 })[k] += a;
      const key = JSON.stringify([k, g, c]); r.cats.set(key, (r.cats.get(key) || 0) + a); } }
    r.income = r2(r.income); r.expense = r2(r.expense); for (const m of Object.values(r.months)) { m.income = r2(m.income); m.expense = r2(m.expense); }
    r.cats = [...r.cats].map(([k, a]) => { const [type, group, cat] = JSON.parse(k); return { type, group, cat, amount: r2(a) }; }).sort((a, b) => b.amount - a.amount); return r;
  }
  function balances(db, upto) {
    const b = new Map(db.accounts.map(a => [a.id, +a.initial || 0])), add = (id, n) => b.has(id) && b.set(id, b.get(id) + n), ym = upto.slice(0, 7);
    for (const t of db.txs) { if (t.date > upto) continue;
      if (t.type === 'income') add(t.acct, t.amount); else if (t.type === 'expense') add(t.acct, -(t.inst ? t.inst.parts.reduce((s, p, i) => s + p[0] + (addMonths(t.inst.first, i) <= ym ? p[1] : 0), 0) : t.amount)); // 分期本金在購買時就算未繳
      else { add(t.acct, -t.amount); add(t.to, t.amount); } if (t.fee) add(t.acct, -t.fee); }
    return new Map([...b].map(([k, v]) => [k, r2(v)]));
  }
  // 週期：第 i 次的日期。每月 31 號遇到小月就用月底
  function nth(rule, i) {
    const [y, m, d] = rule.start.split('-').map(Number), n = i * (rule.n || 1), day = rule.day || d;
    if (rule.every === 'day' || rule.every === 'week') return iso(new Date(y, m - 1, d + n * (rule.every === 'week' ? 7 : 1)));
    const t = new Date(y, m - 1 + (rule.every === 'year' ? n * 12 : n), 1); return iso(new Date(t.getFullYear(), t.getMonth(), Math.min(day, new Date(t.getFullYear(), t.getMonth() + 1, 0).getDate())));
  }
  function post(db, today) { // 把到期的週期交易記進來；done 記下次要從第幾次開始，刪掉的不會再長回來
    let count = 0; for (const r of db.rules) for (let i = r.done || 0; i < 5000; i++) { const date = nth(r, i); if (date > today || r.end && date > r.end) break;
      db.txs.push({ ...r.tx, id: `${r.id}@${date}`, date }); r.done = i + 1; count++; } return count;
  }
  const next = r => { const d = nth(r, r.done || 0); return r.end && d > r.end ? null : d; };
  function check(t, db) { // 回傳錯誤訊息，沒有問題回傳空字串
    if (!TYPES[t.type]) return '交易類型有誤'; if (!valid(t.date)) return '請填日期'; if (!Number.isFinite(t.amount) || !t.amount) return '請填金額，不能是 0'; if (Math.abs(t.amount) > 1e12) return '金額太大';
    if (!db.accounts.some(a => a.id === t.acct)) return '請選帳戶'; if (moves(t)) { if (t.amount < 0) return '這種交易的金額要大於 0'; if (!db.accounts.some(a => a.id === t.to)) return '請選轉入帳戶'; if (t.to === t.acct) return '轉出和轉入不能是同一個帳戶'; }
    if (t.inst && t.amount < 0) return '分期金額要大於 0'; if (t.fee && !(t.fee > 0)) return '手續費要大於 0'; return '';
  }
  root.Ledger = { TYPES, ACCTS, EVERY, empty, lines, report, balances, nth, next, post, check, split, moves, addMonths, valid, iso, uid, r2 };
  if (typeof module !== 'undefined') module.exports = root.Ledger;
})(typeof window !== 'undefined' ? window : globalThis);
