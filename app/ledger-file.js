// 記帳資料與 Excel 互轉。能讀這個 app 存出的檔，也能讀「Excel 記帳本」的交易、帳戶、分類與預定交易工作表（使用者自己的檔案，app 不附帶）
const L = require('./ledger.js'), X = require('./xlsx.js');
const flip = o => Object.fromEntries(Object.entries(o).map(([k, v]) => [v, k])), T = flip(L.TYPES), A = flip(L.ACCTS), E = flip(L.EVERY);
const str = v => v === null || v === undefined ? '' : String(v).trim(), num = v => typeof v === 'number' ? v : str(v) ? +str(v).replace(/,/g, '') : 0;
const date = v => { if (typeof v === 'number') return v > 0 && v < 2958466 ? X.fromSerial(v) : ''; const m = str(v).match(/^(\d{4})[-\/](\d{1,2})[-\/](\d{1,2})/); return m ? `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}` : ''; };
const table = rows => { const h = (rows[0] || []).map(str); return rows.slice(1).filter(r => r.some(v => str(v))).map(r => k => r[h.findIndex(x => x === k || x.includes(`(${k})`))]); };
function toExcel(db, today) {
  const acct = id => (db.accounts.find(a => a.id === id) || {}).name || '', inst = t => t.inst ? `${t.inst.first};${t.inst.parts.map(p => p.join('+')).join(';')}` : '';
  const row = t => [L.TYPES[t.type], t.group, t.cat, t.amount, acct(t.acct), acct(t.to), t.fee || '', t.note], H = ['類型', '群組', '分類', '金額', '帳戶', '轉入帳戶', '手續費', '備註'];
  const r = L.report(db, '', today), bal = L.balances(db, today);
  return X.write([
    { name: '交易', widths: [22, 12, 9, 12, 14, 12, 14, 14, 9, 30, 30], rows: [['編號', '日期', ...H, '分期'], ...[...db.txs].sort((a, b) => a.date < b.date ? -1 : 1).map(t => [t.id, { date: t.date }, ...row(t), inst(t)])] },
    { name: '每月統計', rows: [['月份', '收入', '支出', '結餘'], ...Object.keys(r.months).sort().map(k => [k, r.months[k].income, r.months[k].expense, L.r2(r.months[k].income - r.months[k].expense)])] },
    { name: '分類統計', widths: [9, 14, 16, 12], rows: [['類型', '群組', '分類', '金額'], ...r.cats.map(c => [L.TYPES[c.type], c.group, c.cat, c.amount])] },
    { name: '帳戶', widths: [14, 16], rows: [['編號', '名稱', '類型', '期初餘額', '目前餘額', '結帳日', '繳款日', '狀態'], ...db.accounts.map(a => [a.id, a.name, L.ACCTS[a.type], +a.initial || 0, bal.get(a.id), a.stmt || '', a.due || '', a.active === false ? '停用' : '啟用'])] },
    { name: '分類', widths: [14, 16], rows: [['群組', '分類', '類型', '狀態'], ...db.cats.map(c => [c.group, c.name, L.TYPES[c.type], c.off ? '停用' : '啟用'])] },
    { name: '週期', widths: [22], rows: [['編號', '起始日', '每', '單位', '截止日', '已記次數', '每月幾號', ...H], ...db.rules.map(r => [r.id, { date: r.start }, r.n || 1, L.EVERY[r.every], r.end ? { date: r.end } : '', r.done || 0, r.day || '', ...row(r.tx)])] }]);
}
function fromExcel(buf) {
  const x = X.open(buf), own = x.names.includes('交易') && x.names.includes('帳戶'), theirs = x.names.includes('Raw_Transactions') && x.names.includes('Master_Accounts'); if (!own && !theirs) throw Error('這個檔案不是記帳資料。可以匯入這個 app 存出的 Excel，或「Excel 記帳本」的 .xlsm 檔。');
  const db = { v: 1, accounts: [], cats: [], txs: [], rules: [] }, skip = []; const ids = new Map(), get = n => table(x.sheet(n) || []);
  const acct = v => ids.get(str(v)) || '', note = (w, why) => skip.push(`${w}：${why}`);
  const put = (t, w) => { const why = L.check(t, db); if (why) { note(w, why); return; } db.txs.push(t); };
  const tx = (id, d, type, g, f) => { const t = { id, date: d, type, amount: L.r2(num(g(f[0]))), acct: acct(g(f[1])) }; if (L.moves(t)) t.to = acct(g(f[2])); if (!L.moves(t) || str(g(f[4]))) { t.group = str(g(f[3])); t.cat = str(g(f[4])); } const n = str(g(f[5])); if (n) t.note = n; return t; };
  if (own) {
    for (const g of get('帳戶')) { const id = str(g('編號')) || L.uid(), a = { id, name: str(g('名稱')), type: A[str(g('類型'))] || 'custom', initial: num(g('期初餘額')), active: str(g('狀態')) !== '停用' }; if (num(g('結帳日'))) a.stmt = num(g('結帳日')); if (num(g('繳款日'))) a.due = num(g('繳款日')); db.accounts.push(a); ids.set(a.name, id); }
    for (const g of get('分類')) db.cats.push({ group: str(g('群組')), name: str(g('分類')), type: T[str(g('類型'))] || 'expense', ...(str(g('狀態')) === '停用' ? { off: true } : {}) });
    const F = ['金額', '帳戶', '轉入帳戶', '群組', '分類', '備註'], make = (g, id, d) => { const t = tx(id, d, T[str(g('類型'))], g, F); if (num(g('手續費'))) t.fee = num(g('手續費')); return t; };
    for (const g of get('交易')) { const t = make(g, str(g('編號')) || L.uid(), date(g('日期'))), i = str(g('分期')); if (/^\d{4}-\d{2};/.test(i)) { const [first, ...p] = i.split(';'); t.inst = { first, parts: p.map(s => s.split('+').map(Number)) }; } put(t, `${t.date || '沒有日期'} ${t.note || t.cat || ''}`); }
    for (const g of get('週期')) { const r = { id: str(g('編號')), start: date(g('起始日')), n: num(g('每')) || 1, every: E[str(g('單位'))], done: num(g('已記次數')) }; const { id, date: _, ...t } = make(g, '', date(g('起始日'))); r.tx = t; if (date(g('截止日'))) r.end = date(g('截止日')); if (num(g('每月幾號'))) r.day = num(g('每月幾號'));
      const why = !r.every ? '週期有誤' : L.check({ ...t, date: r.start }, db); why ? note(`週期 ${t.note || t.cat || r.id}`, why) : db.rules.push(r); }
  } else {
    for (const g of get('Master_Accounts')) { const ty = str(g('Account Type')), a = { id: str(g('ID')), name: str(g('Account Name')), type: L.ACCTS[ty] ? ty : 'custom', initial: num(g('Initial Balance')), active: str(g('Active')) !== 'N' }; if (num(g('Statement Date'))) a.stmt = num(g('Statement Date')); if (num(g('Payment Due Date'))) a.due = num(g('Payment Due Date')); db.accounts.push(a); ids.set(a.name, a.id); }
    for (const g of get('Master_Categories')) { const ty = str(g('交易類型')); if (ty === 'expense' || ty === 'income') db.cats.push({ group: str(g('群組')), name: str(g('分類')), type: ty, ...(g('啟用') === false ? { off: true } : {}) }); }
    for (const g of get('Raw_Transactions')) { const ty = str(g('Type')), t = tx(str(g('ID')) || L.uid(), date(g('Date')), ty, g, ['Amount', 'Account', 'Target Account', 'Group', 'Category', 'Note']), i = str(g('Installments')).split('|'), w = `${t.date} ${t.note || t.cat || ''}`;
      if (i[0] === 'IP2' && i[6]) { t.inst = { first: date(+i[1]).slice(0, 7), parts: i[6].split(';').map(p => { const [a, b, c] = p.split(':').map(Number); return [a, L.r2((b || 0) + (c || 0))]; }) }; if (!/^\d{4}-\d{2}$/.test(t.inst.first) || Math.abs(t.inst.parts.reduce((s, p) => s + p[0], 0) - t.amount) > .01) { delete t.inst; note(w, '分期格式看不懂，已當成一次付清'); } }
      else if (str(g('Installments'))) note(w, '分期格式看不懂，已當成一次付清'); put(t, w); }
    const series = new Map(); for (const g of get('Scheduled_Transactions')) if (str(g('Status')) === 'pending' && date(g('Date'))) { const k = str(g('SeriesID')) || str(g('ID')); if (!series.has(k) || date(series.get(k)('Date')) > date(g('Date'))) series.set(k, g); }
    for (const [id, g] of series) { const [every, n] = str(g('Repeat')).split(':'), start = date(g('Date')), { id: _, date: __, ...t } = tx('', start, str(g('Type')), g, ['Amount', 'Account', 'Target', 'Group', 'Category', 'Note']), r = { id, start, every: L.EVERY[every] ? every : 'month', n: +n || 1, done: 0, tx: t };
      if (num(g('AnchorDay'))) r.day = num(g('AnchorDay')); if (date(g('EndDate'))) r.end = date(g('EndDate')); if (!L.EVERY[every]) r.end = start; const why = L.check({ ...t, date: start }, db); why ? note(`預定 ${str(g('Title'))}`, why) : db.rules.push(r); }
  }
  if (!db.accounts.length) throw Error('檔案裡沒有帳戶資料'); return { db, skip };
}
// 壓縮檔裡可能有好幾本：回傳名稱讓使用者選
function books(buf, name) { if (/\.zip$/i.test(name)) return [...X.unzip(buf)].filter(([n]) => /\.xls[xm]$/i.test(n) && !/(^|\/)(~\$|\._)/.test(n)).map(([n, f]) => ({ name: n, read: f })); return [{ name, read: () => buf }]; }
// 合併：編號相同的保留目前這一份；同名帳戶對到現有帳戶
function merge(a, b) {
  const map = new Map(), out = structuredClone(a); let added = 0;
  for (const x of b.accounts) { const h = out.accounts.find(y => y.name === x.name); if (h) map.set(x.id, h.id); else { const id = out.accounts.some(y => y.id === x.id) ? L.uid() : x.id; map.set(x.id, id); out.accounts.push({ ...x, id }); } }
  const fix = t => ({ ...t, acct: map.get(t.acct) || t.acct, ...(t.to ? { to: map.get(t.to) || t.to } : {}) }), have = new Set(out.txs.map(t => t.id)), rules = new Set(out.rules.map(r => r.id)), ck = c => JSON.stringify([c.type, c.group, c.name]), cats = new Set(out.cats.map(ck));
  for (const c of b.cats) if (!cats.has(ck(c))) out.cats.push(c); for (const t of b.txs) if (!have.has(t.id)) { out.txs.push(fix(t)); added++; } for (const r of b.rules) if (!rules.has(r.id)) out.rules.push({ ...r, tx: fix(r.tx) }); return { db: out, added };
}
module.exports = { toExcel, fromExcel, books, merge };
