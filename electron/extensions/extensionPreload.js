const { contextBridge, ipcRenderer } = require('electron');

const commandHandlers = new Map();
const eventHandlers = new Map();
const terminalDataHandlers = new Set();

function invoke(method, ...args) {
  return ipcRenderer.invoke('extension-host:api', method, ...args);
}

function disposable(dispose) {
  let active = true;
  return Object.freeze({
    dispose() {
      if (!active) return;
      active = false;
      dispose();
    },
  });
}

const c2xApi = Object.freeze({
  apiVersion: '1.0.0',
  commands: Object.freeze({
    async registerCommand(id, handler) {
      if (typeof handler !== 'function') throw new TypeError('Command handler must be a function.');
      if (commandHandlers.has(id)) throw new Error(`Command is already registered: ${id}`);
      commandHandlers.set(id, handler);
      try {
        await invoke('commands.register', id);
      } catch (error) {
        commandHandlers.delete(id);
        throw error;
      }
      return disposable(() => {
        commandHandlers.delete(id);
        ipcRenderer.send('extension-host:unregister-command', id);
      });
    },
  }),
  window: Object.freeze({
    showInformationMessage: (message) => invoke('window.showInformationMessage', message),
    showWarningMessage: (message) => invoke('window.showWarningMessage', message),
    showErrorMessage: (message) => invoke('window.showErrorMessage', message),
  }),
  workspace: Object.freeze({
    getRoot: () => invoke('workspace.getRoot'),
    readFile: (relativePath) => invoke('workspace.readFile', relativePath),
    writeFile: (relativePath, content) => invoke('workspace.writeFile', relativePath, content),
    listFiles: (relativePath) => invoke('workspace.listFiles', relativePath),
  }),
  editor: Object.freeze({
    getActiveTextDocument: () => invoke('editor.getActiveTextDocument'),
    insertText: (text) => invoke('editor.insertText', text),
    setSelection: (range) => invoke('editor.setSelection', range),
    revealLine: (line) => invoke('editor.revealLine', line),
  }),
  languages: Object.freeze({
    async registerLanguageConfiguration(language, configuration) {
      await invoke('languages.configure', language, 'register', configuration);
      return disposable(() => {
        void invoke('languages.configure', language, 'unregister').catch((error) => {
          ipcRenderer.send('extension-host:log', {
            level: 'error',
            message: `Could not remove language configuration: ${error.message}`,
          });
        });
      });
    },
  }),
  diagnostics: Object.freeze({
    publish(uri, diagnostics) {
      return invoke('diagnostics.publish', uri, diagnostics);
    },
  }),
  terminal: Object.freeze({
    create: (options) => invoke('terminal.create', options),
    write: (terminalId, data) => invoke('terminal.write', terminalId, data),
    dispose: (terminalId) => invoke('terminal.dispose', terminalId),
    onData(callback) {
      if (typeof callback !== 'function') throw new TypeError('Terminal data listener must be a function.');
      terminalDataHandlers.add(callback);
      return disposable(() => terminalDataHandlers.delete(callback));
    },
  }),
  debug: Object.freeze({
    log: (message) => invoke('debug.log', message),
  }),
  git: Object.freeze({
    status: (workspacePath) => invoke('git.status', workspacePath),
    stage: (files) => invoke('git.stage', files),
    commit: (message) => invoke('git.commit', message),
  }),
  settings: Object.freeze({
    get: (id) => invoke('settings.get', id),
    set: (id, value, scope = 'user') => invoke('settings.set', id, value, scope),
  }),
  extensions: Object.freeze({
    list: () => invoke('extensions.list'),
    get: (id) => invoke('extensions.get', id),
    enable: (id) => invoke('extensions.enable', id),
    disable: (id) => invoke('extensions.disable', id),
  }),
  storage: Object.freeze({
    get: (key) => invoke('storage.get', key),
    set: (key, value) => invoke('storage.set', key, value),
    delete: (key) => invoke('storage.delete', key),
  }),
  events: Object.freeze({
    async on(name, callback) {
      if (typeof callback !== 'function') throw new TypeError('Event listener must be a function.');
      const handlers = eventHandlers.get(name) || new Set();
      handlers.add(callback);
      eventHandlers.set(name, handlers);
      try {
        await invoke('events.subscribe', name);
      } catch (error) {
        handlers.delete(callback);
        if (!handlers.size) eventHandlers.delete(name);
        throw error;
      }
      return disposable(() => {
        handlers.delete(callback);
        if (!handlers.size) {
          eventHandlers.delete(name);
          void invoke('events.unsubscribe', name).catch((error) => {
            ipcRenderer.send('extension-host:log', {
              level: 'error',
              message: `Could not remove event subscription: ${error.message}`,
            });
          });
        }
      });
    },
  }),
});

contextBridge.exposeInMainWorld('c2x', c2xApi);
ipcRenderer.on('extension-host:execute-command', (_event, request) => {
  const handler = commandHandlers.get(request?.commandId);
  Promise.resolve()
    .then(() => {
      if (!handler) throw new Error(`Command handler is not registered: ${request?.commandId}`);
      return handler();
    })
    .then((value) => ipcRenderer.send('extension-host:command-result', {
      requestId: request.requestId,
      value,
    }))
    .catch((error) => ipcRenderer.send('extension-host:command-result', {
      requestId: request.requestId,
      error: error.message || 'Extension command failed.',
      errorStack: typeof error.stack === 'string' ? error.stack : undefined,
    }));
});
ipcRenderer.on('extension-host:event', (_event, event) => {
  for (const callback of eventHandlers.get(event?.name) || []) {
    Promise.resolve()
      .then(() => callback(event.payload))
      .catch((error) => {
        ipcRenderer.send('extension-host:log', {
          level: 'error',
          message: `Event handler failed: ${error.message}`,
          stack: error.stack,
        });
      });
  }
});
ipcRenderer.on('extension-host:terminal-data', (_event, event) => {
  for (const callback of terminalDataHandlers) {
    Promise.resolve()
      .then(() => callback(event.terminalId, event.data))
      .catch((error) => {
        ipcRenderer.send('extension-host:log', {
          level: 'error',
          message: `Terminal data listener failed: ${error.message}`,
          stack: error.stack,
        });
      });
  }
});
