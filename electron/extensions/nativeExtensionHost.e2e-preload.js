const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('c2xHostTest', {
  onRendererRequest(callback) {
    const handler = (_event, request) => callback(request);
    ipcRenderer.on('extensions:renderer-request', handler);
    return () => ipcRenderer.removeListener('extensions:renderer-request', handler);
  },
  reply(requestId, result) {
    return ipcRenderer.invoke('extensions:renderer-response', requestId, result);
  },
  reportMessage(message) {
    ipcRenderer.send('c2x-extension-e2e:message', message);
  },
});
