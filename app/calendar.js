// Apple 行事曆：唯讀。用系統內建的 osascript 執行 calendar.jxa，結果只送到畫面，不另外存檔
const path = require('path'), { execFile } = require('child_process');
const OSA = process.env.SORTED_MD_OSASCRIPT || '/usr/bin/osascript';
const run = (args, timeout) => new Promise(ok => execFile(OSA, ['-l', 'JavaScript', path.join(__dirname, 'calendar.jxa'), ...args], { timeout, maxBuffer: 1 << 24 }, (err, out, bad) => { try { ok(JSON.parse(out)); } catch { ok({ error: String(bad || err && err.message || '').trim().slice(0, 300) || '沒有回應' }); } }));
module.exports = async (date, ask) => {
  if (!/^\d{4}-\d\d-\d\d$/.test(date)) return { error: '日期有誤' };
  if (ask) await run([date, 'ask'], 130000); // 等使用者在 macOS 的視窗按允許；結果以下面重新讀到的為準
  return run([date], 20000);
};
