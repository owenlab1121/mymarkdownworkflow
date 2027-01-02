const { contextBridge, ipcRenderer: ipc } = require('electron');
contextBridge.exposeInMainWorld('api', {
  load: () => ipc.invoke('load'),
  save: (name, data) => ipc.sendSync('save', name, data),
  import: (target, items) => ipc.invoke('import', target, items),
  openFile: () => ipc.invoke('open-file'),
  brief: (date, dir) => ipc.invoke('brief', date, dir),
  chooseBrief: () => ipc.invoke('choose-brief'),
  targets: (op, a) => ipc.invoke('targets', op, a),
  diary: day => ipc.invoke('diary', day), diaryMonth: ym => ipc.invoke('diary-month', ym), diarySave: (...a) => ipc.sendSync('diary-save', ...a), habitTick: (...a) => ipc.invoke('habit-tick', ...a), habitSave: (...a) => ipc.invoke('habit-save', ...a), habitNames: () => ipc.invoke('habit-names'), emoji: () => ipc.invoke('emoji'),
  ledger: () => ipc.invoke('ledger'), ledgerSave: db => ipc.invoke('ledger-save', db), ledgerExport: db => ipc.invoke('ledger-export', db), ledgerOpen: n => ipc.invoke('ledger-open', n), ledgerMerge: (...a) => ipc.invoke('ledger-merge', ...a),
  unlock: (s, rc) => ipc.invoke('unlock', s, rc), lockLook: () => ipc.invoke('lock-look'), lockState: () => ipc.invoke('lock-state'), lockSet: (a, b) => ipc.invoke('lock-set', a, b), lockRemove: s => ipc.invoke('lock-remove', s), lockIdle: n => ipc.invoke('lock-idle', n), lockNow: () => ipc.invoke('lock-now'),
  agenda: (day, ask) => ipc.invoke('agenda', day, ask),
  openLink: u => ipc.send('open-link', u),
  refreshPages: () => ipc.invoke('refresh-pages'),
  kb: (op, args) => ipc.invoke('kb', op, args),
  onKb: f => ipc.on('kb', (_, s) => f(s)),
  chooseVault: () => ipc.invoke('choose-vault'),
  openObsidian: rel => ipc.send('open-obsidian', rel),
  onCommand: f => ipc.on('cmd', (_, id) => f(id))
});
