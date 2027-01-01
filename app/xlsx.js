// 最小的 Excel 讀寫：只處理文字、數字、日期與布林，不執行巨集，也不看公式（讀存檔時的計算結果）
const zlib = require('zlib');
const un = s => s.replace(/&(?:#x([\da-f]+)|#(\d+)|(\w+));/gi, (m, h, d, n) => h ? String.fromCodePoint(parseInt(h, 16)) : d ? String.fromCodePoint(+d) : { lt: '<', gt: '>', amp: '&', quot: '"', apos: "'" }[n] ?? m);
const esc = s => String(s).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const MAX = 200e6;
function unzip(b) { // 回傳 { 檔名: () => Buffer }
  let e = b.length - 22; while (e >= 0 && b.readUInt32LE(e) !== 0x06054b50) e--; if (e < 0) throw Error('不是有效的 Excel 或 ZIP 檔');
  const out = new Map(); let p = b.readUInt32LE(e + 16), total = 0;
  for (let i = b.readUInt16LE(e + 10); i > 0; i--) { if (b.readUInt32LE(p) !== 0x02014b50) throw Error('壓縮檔已損壞');
    const how = b.readUInt16LE(p + 10), size = b.readUInt32LE(p + 20), full = b.readUInt32LE(p + 24), n = b.readUInt16LE(p + 28), at = b.readUInt32LE(p + 42), name = b.toString('utf8', p + 46, p + 46 + n);
    out.set(name, () => { if ((total += full) > MAX) throw Error('檔案太大，無法讀取'); const s = at + 30 + b.readUInt16LE(at + 26) + b.readUInt16LE(at + 28), d = b.subarray(s, s + size); return how === 0 ? d : how === 8 ? zlib.inflateRawSync(d, { maxOutputLength: MAX }) : (() => { throw Error('不支援這種壓縮方式'); })(); });
    p += 46 + n + b.readUInt16LE(p + 30) + b.readUInt16LE(p + 32); }
  return out;
}
const texts = s => [...s.replace(/<rPh\b[\s\S]*?<\/rPh>/g, '').matchAll(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g)].map(m => un(m[1])).join('');
function open(buf) { // sheet(名稱) → 二維陣列；沒有這張工作表回傳 null
  const z = unzip(buf), get = n => { const f = z.get(n); return f ? f().toString('utf8') : ''; }, attr = (s, k) => { const m = s.match(new RegExp(`\\s${k}="([^"]*)"`)); return m ? un(m[1]) : ''; };
  const wb = get('xl/workbook.xml'); if (!wb) throw Error('不是 Excel 活頁簿'); const rel = new Map([...get('xl/_rels/workbook.xml.rels').matchAll(/<Relationship\s[^>]*>/g)].map(m => [attr(m[0], 'Id'), attr(m[0], 'Target')]));
  const sheets = new Map([...wb.matchAll(/<sheet\s[^>]*>/g)].map(m => [attr(m[0], 'name'), rel.get(attr(m[0], 'r:id')) || ''])); let shared = null;
  const col = r => { let n = 0; for (const c of r) { const k = c.charCodeAt(0); if (k < 65) break; n = n * 26 + k - 64; } return n - 1; };
  return { names: [...sheets.keys()], sheet(name) { if (!sheets.has(name)) return null; const t = sheets.get(name), xml = get(t.startsWith('/') ? t.slice(1) : 'xl/' + t); shared ||= [...get('xl/sharedStrings.xml').matchAll(/<si>([\s\S]*?)<\/si>|<si\/>/g)].map(m => texts(m[1] || ''));
    const rows = []; for (const r of xml.matchAll(/<row\b[^>]*?(?:\/>|>([\s\S]*?)<\/row>)/g)) { const row = []; for (const c of (r[1] || '').matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) { const k = attr(c[1], 't'), i = col(attr(c[1], 'r')), v = (c[2] || '').match(/<v(?:\s[^>]*)?>([\s\S]*?)<\/v>/); let x = null;
        if (k === 'inlineStr') x = texts(c[2] || ''); else if (v) x = k === 's' ? shared[+v[1]] : k === 'str' ? un(v[1]) : k === 'b' ? v[1] === '1' : k === 'e' ? null : k === 'd' ? v[1].slice(0, 10) : +v[1]; row[i < 0 ? row.length : i] = x; } rows.push(Array.from(row, x => x ?? null)); } return rows; } };
}
const serial = s => { const [y, m, d] = s.split('-').map(Number); return Date.UTC(y, m - 1, d) / 864e5 + 25569; }, fromSerial = n => new Date(Math.round((n - 25569) * 864e5)).toISOString().slice(0, 10);
const ref = (c, r) => { let s = ''; for (c++; c; c = Math.floor((c - 1) / 26)) s = String.fromCharCode(65 + (c - 1) % 26) + s; return s + r; };
// 每張表：{ name, rows, widths }，第一列是標題。{ date:'2027-01-01' } 寫成日期
function write(list) {
  const cell = (v, c, r) => { const a = ref(c, r), s = r === 1 ? ' s="1"' : ''; return v === null || v === undefined || v === '' ? '' : v.date ? `<c r="${a}" s="2"><v>${serial(v.date)}</v></c>` : typeof v === 'number' ? `<c r="${a}" s="3"><v>${v}</v></c>` : `<c r="${a}"${s} t="inlineStr"><is><t xml:space="preserve">${esc(v)}</t></is></c>`; };
  const X = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n', M = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main', R = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships', P = 'http://schemas.openxmlformats.org/package/2006', T = 'application/vnd.openxmlformats-officedocument.spreadsheetml';
  const files = [['[Content_Types].xml', `${X}<Types xmlns="${P}/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="${T}.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="${T}.styles+xml"/>${list.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="${T}.worksheet+xml"/>`).join('')}</Types>`],
    ['_rels/.rels', `${X}<Relationships xmlns="${P}/relationships"><Relationship Id="rId1" Type="${R}/officeDocument" Target="xl/workbook.xml"/></Relationships>`],
    ['xl/workbook.xml', `${X}<workbook xmlns="${M}" xmlns:r="${R}"><sheets>${list.map((s, i) => `<sheet name="${esc(s.name)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets></workbook>`],
    ['xl/_rels/workbook.xml.rels', `${X}<Relationships xmlns="${P}/relationships">${list.map((_, i) => `<Relationship Id="rId${i + 1}" Type="${R}/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}<Relationship Id="rId${list.length + 1}" Type="${R}/styles" Target="styles.xml"/></Relationships>`],
    ['xl/styles.xml', `${X}<styleSheet xmlns="${M}"><numFmts count="2"><numFmt numFmtId="164" formatCode="yyyy\\-mm\\-dd"/><numFmt numFmtId="165" formatCode="#,##0.##;\\-#,##0.##"/></numFmts><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="4"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/><xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/></cellXfs></styleSheet>`],
    ...list.map((s, i) => { const w = Math.max(1, ...s.rows.map(r => r.length)); return [`xl/worksheets/sheet${i + 1}.xml`, `${X}<worksheet xmlns="${M}"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>${Array.from({ length: w }, (_, c) => `<col min="${c + 1}" max="${c + 1}" width="${(s.widths || [])[c] || 12}" customWidth="1"/>`).join('')}</cols><sheetData>${s.rows.map((r, y) => `<row r="${y + 1}">${r.map((v, c) => cell(v, c, y + 1)).join('')}</row>`).join('')}</sheetData>${s.rows.length > 1 ? `<autoFilter ref="A1:${ref(w - 1, s.rows.length)}"/>` : ''}</worksheet>`]; })];
  const parts = [], dir = []; let at = 0;
  for (const [n, t] of files) { const name = Buffer.from(n), raw = Buffer.from(t), d = zlib.deflateRawSync(raw), h = Buffer.alloc(30), c = Buffer.alloc(46); h.writeUInt32LE(0x04034b50); h.writeUInt16LE(20, 4); h.writeUInt16LE(0x800, 6); h.writeUInt16LE(8, 8); h.writeUInt16LE(0x21, 12); h.writeUInt32LE(zlib.crc32(raw), 14); h.writeUInt32LE(d.length, 18); h.writeUInt32LE(raw.length, 22); h.writeUInt16LE(name.length, 26);
    c.writeUInt32LE(0x02014b50); c.writeUInt16LE(20, 4); h.copy(c, 6, 4, 30); c.writeUInt32LE(at, 42); parts.push(h, name, d); dir.push(c, name); at += 30 + name.length + d.length; }
  const cd = Buffer.concat(dir), e = Buffer.alloc(22); e.writeUInt32LE(0x06054b50); e.writeUInt16LE(files.length, 8); e.writeUInt16LE(files.length, 10); e.writeUInt32LE(cd.length, 12); e.writeUInt32LE(at, 16); return Buffer.concat([...parts, cd, e]);
}
module.exports = { unzip, open, write, fromSerial };
