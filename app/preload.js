const { contextBridge, ipcRenderer: ipc } = require('electron');
contextBridge.exposeInMainWorld('api', {
  load: () => ipc.invoke('load'),
  save: (name, data) => ipc.sendSync('save', name, data),
  import: (target, items) => ipc.invoke('import', target, items),
  openFile: () => ipc.invoke('open-file'),
  brief: (date, dir) => ipc.invoke('brief', date, dir),
  chooseBrief: () => ipc.invoke('choose-brief'),
  openLink: u => ipc.send('open-link', u),
  refreshPages: () => ipc.invoke('refresh-pages'),
  kb: (op, args) => ipc.invoke('kb', op, args),
  onKb: f => ipc.on('kb', (_, s) => f(s)),
  chooseVault: () => ipc.invoke('choose-vault'),
  openObsidian: rel => ipc.send('open-obsidian', rel),
  onCommand: f => ipc.on('cmd', (_, id) => f(id))
});
