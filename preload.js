const { contextBridge, ipcRenderer } = require('electron');

const call = (name, ...args) => ipcRenderer.invoke('api', name, ...args);
contextBridge.exposeInMainWorld('blush', {
  desktop: true,
  defaultDir: () => call('defaultDir'),
  scan: dir => call('scan', dir),
  probe: p => call('probe', p),
  keyframe: (p, t) => call('keyframe', p, t),
  subs: (p, spec) => call('subs', p, spec),
  tmdbSearch: q => call('tmdbSearch', q),
  tmdbSet: (p, id) => call('tmdbSet', p, id),
  settings: () => call('settings'),
  setTmdbKey: k => call('setTmdbKey', k),
  setLan: on => call('setLan', on),
  setRemote: (on, token, url) => call('setRemote', on, token, url),
  stopStreams: () => call('stopStreams'),
  openExternal: p => ipcRenderer.invoke('open-external', p),
  openUrl: u => ipcRenderer.invoke('open-url', u),
  reveal: p => ipcRenderer.invoke('reveal', p),
  openFolder: p => ipcRenderer.invoke('open-folder', p),
  pickFolder: current => ipcRenderer.invoke('pick-folder', current),
  pickPoster: (filmPath, oldPoster) => ipcRenderer.invoke('pick-poster', filmPath, oldPoster),
  updateStatus: () => ipcRenderer.invoke('update-status'),
  installUpdate: () => ipcRenderer.invoke('install-update'),
  version: () => ipcRenderer.invoke('version'),
  cast: (action, arg) => ipcRenderer.invoke('cast', action, arg),
  on: (ch, fn) => ipcRenderer.on(ch, (_e, v) => fn(v))
});
