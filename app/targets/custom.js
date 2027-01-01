// 自訂軟體：把項目填進對方的網址範本，例如 things:///add?title={title}&when={date}
const { shell } = require('electron');
const KEYS = ['title', 'date', 'time', 'datetime', 'duration', 'list', 'tags', 'notes'], BAD = /^(https?|file|javascript|data|vbscript|about|blob|ftp|smb|ms-.*|search-ms|shell|chrome.*|devtools|view-source)$/i;
function check({ name, url }) {
  if (!String(name || '').trim()) return '請填名稱'; const m = String(url || '').trim().match(/^([a-z][a-z0-9+.-]*):./i); if (!m) return '網址要用軟體自己的開頭，例如 things:///add?title={title}';
  if (BAD.test(m[1])) return `不能用 ${m[1]}: 開頭的網址`; if (!/\{title\}/.test(url)) return '網址裡要有 {title}'; const x = [...url.matchAll(/\{(\w+)\}/g)].map(k => k[1]).find(k => !KEYS.includes(k)); return x ? `不認得 {${x}}` : '';
}
function fill(url, p) { const [date = '', time = ''] = (p.date || '').split(' '), notes = [p.location && '地點：' + p.location, p.calendar && '行事曆：' + p.calendar, p.duration && `時長：${p.duration} 分鐘`].filter(Boolean).join('\n');
  const v = { title: p.title, date, time, datetime: time ? `${date}T${time}:00` : date, duration: p.duration, list: p.list, tags: p.tags, notes }; return url.trim().replace(/@\{time\}/g, time ? '@{time}' : '').replace(/\{(\w+)\}/g, (_, k) => encodeURIComponent(v[k] || '')); }
module.exports = { check, fill, KEYS, make: c => ({ id: c.id, name: c.name, file: `sent-${c.id}.json`, unsupported: ['lock'], hint: '', custom: true, url: c.url,
  async send(items, { wait, sent }) { const open = process.env.SORTED_MD_URLS ? u => require('fs').appendFileSync(process.env.SORTED_MD_URLS, u + '\n') : u => shell.openExternal(u, { activate: false });
    for (const it of items) { const u = fill(c.url, it.params); try { await open(u); } catch { throw Error(`打不開「${c.name}」，請確認已安裝，且網址範本正確。`); } sent(it.key); await wait(+(process.env.SORTED_MD_GAP ?? 700)); } } }) };
