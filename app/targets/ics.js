// 行事曆檔（.ics）：Outlook、Google 日曆等多數行事曆軟體都能匯入。UID 固定，同一筆再匯入時多數軟體會更新而不是重複
const crypto = require('crypto');
const pad = n => String(n).padStart(2, '0'), esc = s => String(s).replace(/[\\;,]/g, '\\$&').replace(/\r?\n/g, '\\n');
const stamp = d => `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}`, time = d => `${stamp(d)}T${pad(d.getHours())}${pad(d.getMinutes())}00`;
function fold(l) { let out = '', n = 0; for (const c of l) { const b = Buffer.byteLength(c); if (n + b > 74) { out += '\r\n '; n = 1; } out += c; n += b; } return out; } // 規格：每行最多 75 位元組
function event({ key, params: p }, now) {
  const [date, t] = p.date.split(' '), [y, m, d] = date.split('-').map(Number), [h, mi] = (t || '0:0').split(':').map(Number);
  const a = new Date(y, m - 1, d, h, mi), z = t ? new Date(y, m - 1, d, h, mi + +(p.duration || 30)) : new Date(y, m - 1, d + 1);
  const desc = [p.list && '清單：' + p.list, p.calendar && '行事曆：' + p.calendar, !t && p.duration && `時長：${p.duration} 分鐘`, p.tags && p.tags.split(',').map(x => '#' + x).join(' ')].filter(Boolean).join('\n');
  return ['BEGIN:VEVENT', `UID:${crypto.createHash('sha1').update(key).digest('hex')}@myworkflow`, `DTSTAMP:${now}`, t ? 'DTSTART:' + time(a) : 'DTSTART;VALUE=DATE:' + stamp(a), t ? 'DTEND:' + time(z) : 'DTEND;VALUE=DATE:' + stamp(z), 'SUMMARY:' + esc(p.title),
    ...(desc ? ['DESCRIPTION:' + esc(desc)] : []), ...(p.location ? ['LOCATION:' + esc(p.location)] : []), ...(p.tags ? ['CATEGORIES:' + p.tags.split(',').map(esc).join(',')] : []),
    ...(t && p.earlyAlert !== 'none' ? ['BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:' + esc(p.title), `TRIGGER:-PT${+(p.earlyAlert || 0)}M`, 'END:VALARM'] : []), 'END:VEVENT'];
}
const build = items => { const now = new Date().toISOString().replace(/[-:]|\.\d+/g, ''); return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//myworkflow//ZH-TW', 'CALSCALE:GREGORIAN', ...items.flatMap(i => event(i, now)), 'END:VCALENDAR'].map(fold).join('\r\n') + '\r\n'; };
module.exports = {
  id: 'ics', name: '行事曆檔（.ics）', file: 'sent-ics.json', platforms: ['win32', 'linux'], unsupported: ['lock'], needsDate: true, build,
  hint: '會存成一個 .ics 檔，再用 Outlook、Google 日曆等軟體匯入。沒有日期的項目無法匯出，沒寫時長的算 30 分鐘。',
  async send(items, { save, sent }) { const d = new Date(); await save(`我的工作流-${stamp(d)}-${pad(d.getHours())}${pad(d.getMinutes())}.ics`, build(items)); items.forEach(i => sent(i.key)); }
};
