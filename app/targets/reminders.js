// Apple 提醒事項：用系統內建的 osascript 執行 reminders.jxa，只新增，不修改或刪除既有項目
const fs = require('fs'), path = require('path'), { spawn } = require('child_process');
const OSA = process.env.SORTED_MD_OSASCRIPT || '/usr/bin/osascript', IDLE = 120000; // 第一次要等使用者按允許
const hhmm = t => `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`;
function convert({ key, params: p, force }) {
  const [date, time] = (p.date || '').split(' '), notes = [], min = time && time.split(':').reduce((h, m) => h * 60 + +m, 0);
  if (p.duration) notes.push(time ? `時間：${time}–${hhmm((min + +p.duration) % 1440)}` : `時長：${p.duration} 分鐘`);
  if (p.location) notes.push('地點：' + p.location); if (p.calendar) notes.push('行事曆：' + p.calendar);
  if (p.tags) notes.push(p.tags.split(',').map(t => '#' + t).join(' '));
  return { key, force: !!force, name: p.title, body: notes.join('\n'), list: p.list || '', date: date || '', time: time || '', alert: !time || p.earlyAlert === 'none' ? null : +(p.earlyAlert || 0) };
}
const explain = m => /-1743|not authori[sz]ed|未獲(得)?授權/i.test(m) ? 'macOS 不允許控制「提醒事項」。請到「系統設定 > 隱私權與安全性 > 自動化」，在「我的工作流」底下打開「提醒事項」，再匯出一次。'
  : /-1712|timed out/i.test(m) ? '「提醒事項」沒有回應，請稍後再匯出一次。' : m.replace(/^.*?execution error: /s, '').trim() || '「提醒事項」匯出失敗';
module.exports = {
  id: 'reminders', name: 'Apple 提醒事項', file: 'sent-reminders.json', platforms: ['darwin'], unsupported: ['lock'], convert, options: [{ key: 'list', label: '沒寫清單時放到' }, { key: 'noNewList', label: '找不到清單時放進預設清單，不要新增', check: true }],
  hint: '標籤、時長和地點會寫在備註。找不到同名清單時會新增，可在「管理」改掉。同名又同日的未完成項目不會重複建立。',
  send(items, { sent, exists, opts = {} }) {
    return new Promise((ok, no) => {
      const src = fs.readFileSync(path.join(__dirname, 'reminders.jxa'), 'utf8');
      const c = spawn(OSA, ['-l', 'JavaScript', '-e', src, JSON.stringify(items.map(i => ({ ...convert(i), keep: !!opts.noNewList })))], { stdio: ['ignore', 'ignore', 'pipe'] });
      let buf = '', err = '', bad = null, t; const idle = () => { clearTimeout(t); t = setTimeout(() => { bad = '「提醒事項」沒有回應，請稍後再匯出一次。'; c.kill(); }, IDLE); }; idle();
      const line = l => { if (!l.startsWith('@@')) { if (l.trim()) err += l + '\n'; return; } idle(); const r = JSON.parse(l.slice(2)); r.ok ? sent(r.ok) : r.has ? exists(r.has) : bad = r.err; };
      c.stderr.setEncoding('utf8'); c.stderr.on('data', d => { buf += d; const a = buf.split('\n'); buf = a.pop(); a.forEach(line); });
      c.on('error', e => { clearTimeout(t); no(Error(e.code === 'ENOENT' ? '這台電腦沒有 Apple 提醒事項' : e.message)); });
      c.on('close', code => { clearTimeout(t); if (buf) line(buf); bad || code ? no(Error(explain(bad || err))) : ok(); });
    });
  }
};
