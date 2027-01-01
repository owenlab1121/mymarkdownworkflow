// 測試共用：app 位置、暫存資料夾、假的 open 指令。ELECTRON 可指定打包好的執行檔
const fs = require('fs'), os = require('os'), path = require('path');
const app = process.env.APP || path.join(__dirname, '..', 'app');
const tmp = path.join(os.tmpdir(), 'myworkflow-test'); fs.mkdirSync(tmp, { recursive: true });
const open = path.join(tmp, 'open'); fs.writeFileSync(open, '#!/bin/bash\n', { mode: 0o755 });
module.exports = { app, tmp, open, get electron() { return process.env.ELECTRON || require('electron'); } };
