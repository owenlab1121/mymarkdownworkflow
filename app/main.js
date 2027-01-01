const { app, BrowserWindow, ipcMain, Menu, dialog, shell, session, utilityProcess } = require('electron');
const { execFile } = require('child_process');
const fs = require('fs'), path = require('path');

const TARGETS = require('./targets'); // 匯出目的地
// 資料夾名稱固定用英文。第一次啟動時，把舊名稱「Markdown Sorted3」的資料複製過來
app.setPath('userData', process.env.SORTED_MD_DATA || path.join(app.getPath('appData'), 'myworkflow'));
const DATA = app.getPath('userData'), OLD = process.env.SORTED_MD_OLD || path.join(app.getPath('appData'), 'Markdown Sorted3');
if (!fs.existsSync(path.join(DATA, 'pages.json')) && !fs.existsSync(path.join(DATA, 'draft.json'))) {
  fs.mkdirSync(DATA, { recursive: true });
  for (const n of ['pages.json', 'draft.json', 'imported.json', 'look.json']) try { fs.copyFileSync(path.join(OLD, n), path.join(DATA, n), fs.constants.COPYFILE_EXCL); } catch {}
}
const store = require('./store.js')(DATA), { read, write } = store;
const wait = ms => new Promise(r => setTimeout(r, ms));
const mac = (process.env.SORTED_MD_PLATFORM || process.platform) === 'darwin';
let win, busy = false;

const run = (cmd, args) => new Promise((ok, no) =>
  execFile(cmd, args, { timeout: 20000 }, (e, out, err) => e ? no(Error(err.trim() || e.message)) : ok(out)));

ipcMain.handle('load', () => ({ pages: store.load(), vault: store.expand(store.config().vault), targets: TARGETS.map(({ id, name, hint, unsupported, needsDate }) => ({ id, name, hint, unsupported, needsDate })), mac, sent: Object.fromEntries(TARGETS.map(t => [t.id, read(t.file) || {}])), look: read('look.json') }));
// 關閉視窗前也要存好，所以用同步
ipcMain.on('save', (e, name, data) => {
  try { if (name === 'pages') e.returnValue = store.save(data); else { if (name === 'look') write('look.json', data); e.returnValue = {}; } }
  catch (x) { e.returnValue = { error: x.message }; }
});
ipcMain.handle('refresh-pages', () => store.refresh());

/* ---- 知識庫：索引與搜尋在獨立程序執行，不連網 ---- */
let kb = null, kbId = 0; const kbWait = new Map();
function startKb() {
  kb = utilityProcess.fork(path.join(__dirname, 'kb-worker.js'), [], { serviceName: 'kb' });
  kb.on('message', m => { if (m.ev) return win && win.webContents.send('kb', m); const p = kbWait.get(m.id); kbWait.delete(m.id); if (p) m.err ? p[1](Error(m.err)) : p[0](m.ok); });
  kb.on('exit', () => { kb = null; for (const p of kbWait.values()) p[1](Error('知識庫程序中斷，請按重新整理。')); kbWait.clear(); });
  openVault();
}
const openVault = () => kbCall('open', { dir: store.expand(store.config().vault), dataDir: DATA, appRoot: __dirname }).catch(() => {});
function kbCall(op, args) { if (!kb) startKb(); return new Promise((ok, no) => { const id = ++kbId; kbWait.set(id, [ok, no]); kb.postMessage({ id, op, args }); }); }
ipcMain.handle('kb', (_, op, args) => ['status', 'list', 'search', 'note', 'resolve', 'rescan'].includes(op) ? kbCall(op, args) : null);
ipcMain.handle('choose-vault', async () => {
  const r = await dialog.showOpenDialog(win, { title: '選擇 Obsidian 知識庫資料夾', properties: ['openDirectory', 'createDirectory'] }); if (r.canceled) return null;
  store.setConfig({ vault: r.filePaths[0] }); await openVault(); return { vault: r.filePaths[0], pages: store.load() };
});
ipcMain.on('open-obsidian', async (_, rel) => { const v = store.expand(store.config().vault), p = path.resolve(v, String(rel)); if (!v || !p.startsWith(v + path.sep)) return;
  shell.openExternal('obsidian://open?path=' + encodeURIComponent(p)).catch(() => shell.showItemInFolder(p)); });
ipcMain.handle('import', async (_, id, items) => {
  const t = TARGETS.find(x => x.id === id); if (!t) return { done: 0, had: 0, error: '找不到這個匯出目的地', sent: {} };
  const sent = read(t.file) || {}; if (busy) return { done: 0, had: 0, error: '匯出進行中', sent };
  const save = async (name, text) => {
    let p = process.env.SORTED_MD_SAVE; if (!p) { const r = await dialog.showSaveDialog(win, { defaultPath: path.join(app.getPath('downloads'), name) }); if (r.canceled) throw Object.assign(Error('已取消'), { cancel: true }); p = r.filePath; }
    fs.writeFileSync(p, text); if (!process.env.SORTED_MD_SAVE) shell.showItemInFolder(p); };
  busy = true; let done = 0, had = 0, error = null, cancel = false;
  const mark = key => { sent[key] = Date.now(); write(t.file, sent); }; // 逐筆記錄，中途失敗也不會重複
  try { await t.send(items.filter(it => it.force || !sent[it.key]), { run, wait, save, sent: k => { done++; mark(k); }, exists: k => { had++; mark(k); } }); }
  catch (e) { error = e.message; cancel = !!e.cancel; }
  busy = false; return { done, had, error, cancel, sent };
});
// 每日簡報：唯讀 NotePlan 日記檔中的簡報區塊，不寫入、不另存、不連網
const brief = store.config().brief; let BRIEF = process.env.SORTED_MD_BRIEF || store.expand(brief.dir); // 位置與區塊標記在 config.json 或 defaults.json
const limit = (p, ms) => Promise.race([p, wait(ms).then(() => { throw Object.assign(Error('timeout'), { code: 'TIMEOUT' }); })]);
async function readBrief(day) {
  const text = await limit(fs.promises.readFile(path.join(BRIEF, day + '.md'), 'utf8'), 15000);
  const at = text.indexOf(brief.start); if (at < 0) return null;
  const from = text.indexOf('-->', at), to = text.indexOf(brief.end, at);
  return from > 0 && to > from ? { text: text.slice(from + 3, to).trim() } : { broken: true };
}
// dir：0 只看當天；-1／1 往前／往後找最近一份
ipcMain.handle('brief', async (_, date, dir = 0) => {
  const want = String(date).replace(/-/g, ''); if (!/^\d{8}$/.test(want)) return { error: '日期有誤' }; if (!BRIEF) return { error: '還沒設定每日簡報的資料夾。請選擇存放 20270101.md 這類日記檔的資料夾。', pick: true };
  const iso = d => `${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6)}`;
  try {
    const names = await limit(fs.promises.readdir(BRIEF), 15000), cloud = new Set();
    let days = [...new Set(names.map(n => { const m = n.match(/^\.?(\d{8})\.md(\.icloud)?$/); if (m && m[2]) cloud.add(m[1]); return m && m[1]; }).filter(Boolean))].sort();
    days = dir < 0 ? days.filter(d => d < want).reverse() : dir > 0 ? days.filter(d => d > want) : days.filter(d => d === want);
    for (const d of days.slice(0, 40)) {
      if (cloud.has(d) && !names.includes(d + '.md')) { if (!dir) return { date: iso(d), error: '這天的檔案還沒從 iCloud 下載。請在 NotePlan 打開這天的日記，再按重新整理。' }; continue; }
      const r = await readBrief(d); if (!r) continue;
      return { date: iso(d), ...(r.broken ? { error: '這天的簡報區塊不完整，可能正在寫入。請稍後再重新整理。' } : r) };
    }
    return { none: true };
  } catch (e) {
    return { pick: ['ENOENT', 'EPERM', 'EACCES', 'ENOTDIR'].includes(e.code), error: { ENOENT: '找不到每日簡報的資料夾。', EPERM: !mac ? '沒有權限讀取每日簡報的資料夾。' : 'macOS 不允許讀取 NotePlan 資料夾。請到「系統設定 > 隱私權與安全性 > 檔案與檔案夾」允許這個 app，再重新開啟。',
      EACCES: '沒有權限讀取每日簡報的資料夾。', TIMEOUT: '讀取逾時，檔案可能還在從 iCloud 下載。請稍後再重新整理。' }[e.code] || '讀不到簡報：' + e.message };
  }
});
ipcMain.handle('choose-brief', async () => {
  const r = await dialog.showOpenDialog(win, { title: '選擇每日簡報的資料夾', properties: ['openDirectory'] }); if (r.canceled) return false;
  BRIEF = r.filePaths[0]; store.setConfig({ brief: { ...(read('config.json') || {}).brief, dir: BRIEF } }); return true;
});
ipcMain.on('open-link', (_, u) => { if (/^https?:\/\//i.test(u)) shell.openExternal(u); });
ipcMain.handle('open-file', async () => {
  const r = await dialog.showOpenDialog(win, { properties: ['openFile'], filters: [{ name: 'Markdown', extensions: ['md', 'markdown', 'txt'] }] });
  return r.canceled ? null : { name: path.basename(r.filePaths[0]).replace(/\.[^.]+$/, ''), text: fs.readFileSync(r.filePaths[0], 'utf8') };
});

function create() {
  session.defaultSession.setSpellCheckerEnabled(false); // 不下載字典，完全離線
  win = new BrowserWindow({
    width: 1280, height: 800, minWidth: 780, minHeight: 540, title: '我的工作流', show: false,
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, sandbox: true, spellcheck: false }
  });
  win.loadFile('index.html');
  win.once('ready-to-show', () => win.show());
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.webContents.on('will-navigate', e => e.preventDefault()); // 拖檔案進來不會換頁
  win.on('closed', () => { win = null; });
}
const cmd = (label, id, accelerator) => ({ label, accelerator, click: () => win && win.webContents.send('cmd', id) });
function menu() {
  Menu.setApplicationMenu(Menu.buildFromTemplate([
    ...(mac ? [{ label: '我的工作流', submenu: [{ role: 'about', label: '關於' }, { type: 'separator' }, cmd('外觀設定…', 'look', 'Cmd+,'), { type: 'separator' }, { role: 'hide', label: '隱藏' }, { role: 'hideOthers', label: '隱藏其他' }, { type: 'separator' }, { role: 'quit', label: '結束' }] }] : []),
    { label: '檔案', submenu: [cmd('新頁面', 'newPage', 'CmdOrCtrl+N'), cmd('開啟 Markdown…', 'open', 'CmdOrCtrl+O'), cmd('匯出', 'import', 'CmdOrCtrl+Return'), { type: 'separator' }, { role: 'close', label: '關閉視窗' }, ...(mac ? [] : [{ role: 'quit', label: '結束' }])] },
    { label: '編輯', submenu: [cmd('還原', 'undo', 'CmdOrCtrl+Z'), cmd('重做', 'redo', 'CmdOrCtrl+Shift+Z'), { type: 'separator' }, { role: 'cut', label: '剪下' }, { role: 'copy', label: '拷貝' }, { role: 'paste', label: '貼上' }, { role: 'selectAll', label: '全選' }] },
    { label: '顯示', submenu: [cmd('編輯', 'tabEdit', 'CmdOrCtrl+1'), cmd('每日簡報', 'tabBrief', 'CmdOrCtrl+2'), cmd('我的知識庫', 'tabKb', 'CmdOrCtrl+3'), cmd('搜尋知識庫', 'find', 'CmdOrCtrl+F'), { type: 'separator' }, cmd('切換原始碼', 'raw', 'CmdOrCtrl+/'), { type: 'separator' }, cmd('放大文字', 'bigger', 'CmdOrCtrl+Plus'), { ...cmd('放大文字', 'bigger', 'CmdOrCtrl+='), visible: false }, cmd('縮小文字', 'smaller', 'CmdOrCtrl+-'), cmd('預設大小', 'reset', 'CmdOrCtrl+0'), { type: 'separator' }, ...(mac ? [] : [cmd('外觀設定…', 'look', 'Ctrl+,')]), { role: 'togglefullscreen', label: '全螢幕' }] },
    { label: '視窗', submenu: [{ role: 'minimize', label: '縮到最小' }, { role: 'front', label: '全部移到最前' }] },
    { label: '說明', role: 'help', submenu: [cmd('編輯與語法', 'help'), ...(mac ? [{ label: 'Sorted³ 匯入介面文件', click: () => shell.openExternal('https://www.sortedapp.com/blog/url-scheme') }] : [])] }
  ]));
}
app.setAppUserModelId('io.github.owenlab1121.myworkflow'); // Windows 工作列
if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on('second-instance', () => { if (win) { win.restore(); win.focus(); } });
  app.whenReady().then(() => { menu(); create(); startKb(); app.on('activate', () => win || create()); });
  app.on('window-all-closed', () => mac || app.quit());
}
