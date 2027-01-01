// Sorted³：用它的網址介面新增，一次一筆
const BUNDLE = 'com.staysorted.Sorted', OPEN = process.env.SORTED_MD_OPEN || '/usr/bin/open'; // 測試時可替換
const GAP = +(process.env.SORTED_MD_GAP ?? 700);
const FIELDS = ['title', 'type', 'date', 'duration', 'earlyAlert', 'list', 'tags', 'lock', 'calendar', 'location'];
const url = p => 'sorted://x-callback-url/add?' + FIELDS.filter(k => p[k]).map(k => `${k}=${encodeURIComponent(String(p[k]))}`).join('&');
module.exports = {
  id: 'sorted', name: 'Sorted³', file: 'imported.json', platforms: ['darwin'], unsupported: [], hint: '', options: [{ key: 'list', label: '沒寫清單時放到' }],
  async send(items, { run, wait, sent }) {
    const open = (...a) => run(OPEN, ['-g', '-b', BUNDLE, ...a]);
    try {
      const up = await run('/usr/bin/pgrep', ['Sorted$|Sorted³$']).then(() => true, () => false);
      if (!up) { await open(); await wait(GAP * 5); } // 等 Sorted³ 開好
      for (const it of items) { await open(url(it.params)); sent(it.key); await wait(GAP); }
    } catch (e) { throw /Unable to find application|LSCopy|-10814/.test(e.message) ? Error('這台 Mac 找不到 Sorted³') : e; }
  }
};
