const crypto = require('crypto');
const fs = require('fs/promises');
const nodeFs = require('fs');
const path = require('path');
const { Readable } = require('stream');
const {
  MANIFEST_FILE,
  PERMISSIONS,
  validateNativeExtensionManifest,
} = require('./nativeExtensionManifest');

const HOST_ID_PATTERN = /^[a-z0-9][a-z0-9_-]{0,63}\.[a-z0-9][a-z0-9_-]{0,63}$/;
const MAX_WORKSPACE_FILE_BYTES = 2 * 1024 * 1024;
const MAX_STORAGE_VALUE_BYTES = 1024 * 1024;
const MAX_EXTENSION_RESOURCE_BYTES = 50 * 1024 * 1024;
const MAX_DIRECTORY_ENTRIES = 2000;
const RESOURCE_EXTENSIONS = new Set([
  '.js', '.mjs', '.json', '.css', '.svg', '.png', '.jpg', '.jpeg', '.gif',
  '.woff', '.woff2',
]);
const EVENT_NAMES = new Set([
  'workspace.changed',
  'editor.changed',
  'file.opened',
  'view.opened',
]);

const MIME_TYPES = new Map([
  ['.js', 'text/javascript; charset=utf-8'],
  ['.mjs', 'text/javascript; charset=utf-8'],
  ['.json', 'application/json; charset=utf-8'],
  ['.css', 'text/css; charset=utf-8'],
  ['.svg', 'image/svg+xml'],
  ['.png', 'image/png'],
  ['.jpg', 'image/jpeg'],
  ['.jpeg', 'image/jpeg'],
  ['.gif', 'image/gif'],
  ['.woff', 'font/woff'],
  ['.woff2', 'font/woff2'],
]);

function isWithin(parent, target) {
  const relative = path.relative(parent, target);
  return relative !== '' && !relative.startsWith(`..${path.sep}`) &&
    relative !== '..' && !path.isAbsolute(relative);
}

function resolveExtensionResource(extensionRoot, requestPath) {
  if (typeof requestPath !== 'string' || requestPath.includes('\0')) {
    throw new TypeError('Invalid extension resource path.');
  }
  const decoded = decodeURIComponent(requestPath);
  const normalized = decoded.replace(/\\/g, '/').replace(/^\/+/, '');
  if (!normalized || /^[a-zA-Z]:/.test(normalized) ||
      normalized.split('/').some((segment) => !segment || segment === '.' || segment === '..')) {
    throw new TypeError('Invalid extension resource path.');
  }
  const resolvedRoot = path.resolve(extensionRoot);
  const resolvedPath = path.resolve(resolvedRoot, ...normalized.split('/'));
  if (!isWithin(resolvedRoot, resolvedPath) ||
      !RESOURCE_EXTENSIONS.has(path.extname(resolvedPath).toLowerCase())) {
    throw new TypeError('Extension resource is not allowed.');
  }
  return resolvedPath;
}

function validateNativeExtensionId(id) {
  if (typeof id !== 'string' || !HOST_ID_PATTERN.test(id)) {
    throw new TypeError('Invalid C2X extension identifier.');
  }
  return id;
}

function validateLanguageConfiguration(configuration) {
  const invalid = () => {
    throw new TypeError('Language configuration contains unsupported or invalid fields.');
  };
  const isText = (value) => typeof value === 'string' && value.length > 0 && value.length <= 128;
  const isPair = (pair) =>
    Array.isArray(pair) && pair.length === 2 && pair.every(isText);
  const isPairList = (pairs) =>
    Array.isArray(pairs) && pairs.length <= 100 && pairs.every(isPair);
  const isObject = (value) =>
    value !== null && typeof value === 'object' && !Array.isArray(value);

  if (!isObject(configuration)) invalid();
  const allowedFields = new Set([
    'brackets', 'comments', 'autoClosingPairs', 'surroundingPairs',
  ]);
  if (Object.keys(configuration).some((field) => !allowedFields.has(field))) invalid();

  if (configuration.brackets !== undefined && !isPairList(configuration.brackets)) invalid();
  if (configuration.comments !== undefined) {
    const { comments } = configuration;
    if (!isObject(comments) ||
        Object.keys(comments).some((field) => !['lineComment', 'blockComment'].includes(field)) ||
        (comments.lineComment !== undefined &&
          (typeof comments.lineComment !== 'string' || comments.lineComment.length > 128)) ||
        (comments.blockComment !== undefined && !isPair(comments.blockComment))) {
      invalid();
    }
  }
  for (const field of ['autoClosingPairs', 'surroundingPairs']) {
    const pairs = configuration[field];
    if (pairs === undefined) continue;
    if (!Array.isArray(pairs) || pairs.length > 100 || pairs.some((pair) => {
      if (!isObject(pair) ||
          Object.keys(pair).some((key) => !['open', 'close', 'notIn'].includes(key)) ||
          !isText(pair.open) || !isText(pair.close)) {
        return true;
      }
      return pair.notIn !== undefined &&
        (!Array.isArray(pair.notIn) || pair.notIn.length > 10 || !pair.notIn.every(isText));
    })) {
      invalid();
    }
  }
  return configuration;
}

function isExtensionRequestAllowed(id, url) {
  const extensionOrigin = `c2x-extension://${validateNativeExtensionId(id)}/`;
  return typeof url === 'string' &&
    (url.startsWith(extensionOrigin) || url.startsWith('data:') || url.startsWith('blob:'));
}

class NativeExtensionHost {
  constructor({
    app,
    BrowserWindow,
    protocol,
    session,
    ipcMain,
    extensionService,
    getMainWindow,
    services = {},
  }) {
    this.app = app;
    this.BrowserWindow = BrowserWindow;
    this.protocol = protocol;
    this.session = session;
    this.ipcMain = ipcMain;
    this.extensionService = extensionService;
    this.getMainWindow = getMainWindow;
    this.services = services;
    this.hosts = new Map();
    this.hostsByWebContents = new Map();
    this.statuses = new Map();
    this.commands = new Map();
    this.declaredCommands = new Map();
    this.eventSubscribers = new Map();
    this.rendererRequests = new Map();
    this.rendererRequestSequence = 0;
    this.developmentWatchers = new Map();
    this.developmentReloadTimers = new Map();
    this.runtimeLogs = [];
    this.started = false;
    this.handlersRegistered = false;
    this.registeredExtensionSessions = new WeakSet();
  }

  static registerScheme(protocol) {
    protocol.registerSchemesAsPrivileged([{
      scheme: 'c2x-extension',
      privileges: {
        standard: true,
        secure: true,
        supportFetchAPI: true,
        corsEnabled: true,
        codeCache: true,
      },
    }]);
  }

  async initialize() {
    this.protocol.handle('c2x-extension', (request) => this.handleProtocolRequest(request));
    this.registerIpcHandlers();
    await this.seedSampleExtension();
    this.started = true;
    await this.restoreEnabledExtensions();
  }

  registerIpcHandlers() {
    if (this.handlersRegistered) return;
    this.ipcMain.handle('extension-host:api', async (event, method, ...args) => {
      try {
        return await this.handleApiRequest(event.sender, method, args);
      } catch (error) {
        const host = this.hostsByWebContents.get(event.sender.id);
        if (host) this.log(host, `API call failed: ${error.message}`, 'error', error.stack);
        throw error;
      }
    });
    this.ipcMain.handle('extensions:commands', (event) => {
      if (event.sender !== this.getMainWindow()?.webContents) {
        throw new Error('Extension command lists are only available to the C2X renderer.');
      }
      return this.listCommands();
    });
    this.ipcMain.handle('extensions:execute-command', (event, commandId) => {
      if (event.sender !== this.getMainWindow()?.webContents) {
        throw new Error('Extension commands can only be executed by the C2X renderer.');
      }
      return this.executeCommand(commandId);
    });
    this.ipcMain.handle('extensions:renderer-response', (event, requestId, result) => {
      if (event.sender !== this.getMainWindow()?.webContents) {
        throw new Error('Invalid extension renderer response.');
      }
      const pending = this.rendererRequests.get(requestId);
      if (!pending) return false;
      this.rendererRequests.delete(requestId);
      clearTimeout(pending.timer);
      pending.resolve(result);
      return true;
    });
    this.ipcMain.handle('extensions:emit-event', (event, name, payload) => {
      if (event.sender !== this.getMainWindow()?.webContents ||
          !EVENT_NAMES.has(name) ||
          !payload || typeof payload !== 'object' ||
          Array.isArray(payload) ||
          Object.keys(payload).length > 10 ||
          Object.values(payload).some((value) =>
            typeof value === 'string' && value.length > 2048)) {
        return false;
      }
      this.emitEvent(name, payload);
      return true;
    });

    this.ipcMain.on('extension-host:command-result', (event, result) => {
      const host = this.hostsByWebContents.get(event.sender.id);
      const pending = host?.commandRequests.get(result?.requestId);
      if (!pending) return;
      host.commandRequests.delete(result.requestId);
      clearTimeout(pending.timer);
      if (result.error) {
        const error = new Error(result.error);
        if (typeof result.errorStack === 'string') error.stack = result.errorStack.slice(0, 12000);
        const host = this.hostsByWebContents.get(event.sender.id);
        if (host) this.log(host, `Command failed: ${result.error}`, 'error', result.errorStack);
        pending.reject(error);
      }
      else pending.resolve(result.value);
    });
    this.ipcMain.on('extension-host:unregister-command', (event, commandId) => {
      const host = this.hostsByWebContents.get(event.sender.id);
      const command = this.commands.get(commandId);
      if (!host || command?.extensionId !== host.manifest.id) return;
      this.commands.delete(commandId);
      this.notifyCommandChange();
    });
    this.ipcMain.on('extension-host:log', (event, entry) => {
      const host = this.hostsByWebContents.get(event.sender.id);
      if (host) this.log(
        host,
        String(entry?.message || ''),
        entry?.level || 'info',
        typeof entry?.stack === 'string' ? entry.stack : undefined,
      );
    });
    this.handlersRegistered = true;
  }

  async handleProtocolRequest(request) {
    let url;
    try {
      url = new URL(request.url);
      const id = validateNativeExtensionId(url.hostname);
      const record = this.extensionService.getInstalledRecord(id);
      if (!record) return new Response('Extension not installed.', { status: 404 });
      if (!record.native || (record.development && !this.isDevelopmentMode())) {
        return new Response('Extension runtime is unavailable for this package.', { status: 403 });
      }
      const root = path.resolve(record.installationPath);
      if (!record.development &&
          path.dirname(root) !== path.resolve(this.extensionService.extensionsDirectory)) {
        return new Response('Invalid extension installation path.', { status: 403 });
      }
      if (url.pathname === '/__host.html') {
        return new Response(
          '<!doctype html><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src \'none\'; script-src \'self\'; style-src \'self\'; img-src \'self\' data:; font-src \'self\'; connect-src \'none\'; object-src \'none\'; base-uri \'none\'; form-action \'none\'"><title>C2X Extension Host</title>',
          { headers: { 'Content-Type': 'text/html; charset=utf-8', 'X-Content-Type-Options': 'nosniff' } },
        );
      }
      const filePath = resolveExtensionResource(root, url.pathname);
      const resolvedRealPath = await fs.realpath(filePath);
      const realRoot = await fs.realpath(root);
      if (!isWithin(realRoot, resolvedRealPath)) {
        return new Response('Extension resource is outside its package.', { status: 403 });
      }
      const stat = await fs.stat(resolvedRealPath);
      if (!stat.isFile()) return new Response('Extension resource not found.', { status: 404 });
      if (stat.size > MAX_EXTENSION_RESOURCE_BYTES) {
        return new Response('Extension resource exceeds the 50 MB host limit.', { status: 413 });
      }
      return new Response(Readable.toWeb(nodeFs.createReadStream(resolvedRealPath)), {
        headers: {
          'Content-Type': MIME_TYPES.get(path.extname(resolvedRealPath).toLowerCase()) ||
            'application/octet-stream',
          'X-Content-Type-Options': 'nosniff',
          'Cache-Control': 'no-store',
          'Content-Length': String(stat.size),
        },
      });
    } catch (error) {
      const status = error.code === 'ENOENT' ? 404 : 400;
      return new Response(error.message || 'Invalid extension resource.', { status });
    }
  }

  async seedSampleExtension() {
    const sampleId = 'c2x.hello';
    if (this.extensionService.getInstalledRecord(sampleId)) return;
    const source = path.join(__dirname, 'samples', 'c2x-hello-extension');
    const target = path.join(this.extensionService.extensionsDirectory, sampleId);
    const manifest = await this.readAndValidateManifest(source);
    await fs.mkdir(this.extensionService.extensionsDirectory, { recursive: true });
    await fs.cp(source, target, { recursive: true, errorOnExist: true, force: false });
    this.extensionService.setInstalledRecord(sampleId, {
      id: sampleId,
      namespace: manifest.publisher,
      name: sampleId.slice(sampleId.indexOf('.') + 1),
      displayName: manifest.name,
      publisher: manifest.publisher,
      description: manifest.description,
      version: manifest.version,
      iconUrl: null,
      downloadCount: null,
      rating: null,
      categories: ['Samples'],
      tags: ['C2X Native'],
      engines: {},
      dependencies: manifest.dependencies,
      homepage: null,
      registry: 'C2X',
      installedAt: new Date().toISOString(),
      enabled: true,
      integrity: 'bundled',
      installationPath: target,
      execution: 'inactive',
      native: true,
      grantedPermissions: [...manifest.permissions],
    });
  }

  async readAndValidateManifest(directory) {
    const manifestPath = path.join(directory, MANIFEST_FILE);
    const raw = JSON.parse(await fs.readFile(manifestPath, 'utf8'));
    const manifest = validateNativeExtensionManifest(raw);
    const entryPath = path.resolve(directory, manifest.main);
    if (!isWithin(path.resolve(directory), entryPath)) {
      throw new Error('C2X extension entry point is outside its package directory.');
    }
    const realEntry = await fs.realpath(entryPath);
    if (!isWithin(await fs.realpath(directory), realEntry) || !(await fs.stat(realEntry)).isFile()) {
      throw new Error('C2X extension entry point is not a package file.');
    }
    return manifest;
  }

  listInstalled() {
    return this.extensionService.listInstalled().map((extension) => {
      const status = this.statuses.get(extension.id) || {
        state: extension.development && !this.isDevelopmentMode()
          ? 'development-only'
          : extension.enabled ? 'inactive' : 'disabled',
      };
      const dependencies = extension.dependencies || [];
      const dependencyStatus = dependencies.map((id) => {
        const dependency = this.extensionService.getInstalledRecord(id);
        return {
          id,
          installed: Boolean(dependency?.native),
          enabled: Boolean(dependency?.native && dependency.enabled),
          active: ['active', 'running'].includes(this.statuses.get(id)?.state),
        };
      });
      return { ...extension, runtimeStatus: status, dependencyStatus };
    });
  }

  listCommands() {
    const allCommands = new Map(this.declaredCommands);
    for (const [id, command] of this.commands) allCommands.set(id, command);
    return [...allCommands.values()]
      .filter((command) => this.extensionService.getInstalledRecord(command.extensionId)?.enabled)
      .map(({ id, title, extensionId }) => ({ id, title, extensionId }));
  }

  getRuntimeLogs(id) {
    if (id !== undefined) validateNativeExtensionId(id);
    return this.runtimeLogs
      .filter((entry) => id === undefined || entry.id === id)
      .map((entry) => ({ ...entry }));
  }

  async restoreEnabledExtensions() {
    const records = this.extensionService.listInstalled().filter((record) =>
      record.native && record.enabled && (!record.development || this.isDevelopmentMode()));
    for (const record of records) {
      try {
        const manifest = await this.readAndValidateManifest(record.installationPath);
        if (manifest.id !== record.id) throw new Error('Installed extension manifest id does not match its stored record.');
        const missingPermissions = this.getMissingPermissions(record, manifest);
        this.statuses.set(record.id, missingPermissions.length
          ? { state: 'permission-required', version: manifest.version, missingPermissions }
          : { state: 'inactive', version: manifest.version });
        this.declareCommands(manifest);
        if (record.development && this.isDevelopmentMode()) {
          await this.watchDevelopmentExtension(record.id, record.installationPath);
        }
      } catch (error) {
        this.setStatus(record.id, { state: 'failed', error: `Manifest validation failed: ${error.message}` });
      }
    }
    this.notifyCommandChange();
    for (const record of records) {
      try {
        const manifest = await this.getManifest(record.id);
        const activationEvent = this.getStartupActivationEvent(manifest) ||
          this.getWorkspaceActivationEvent(manifest);
        if (activationEvent) await this.activate(record.id, activationEvent);
      } catch (error) {
        if (this.statuses.get(record.id)?.state !== 'permission-required') {
          this.setStatus(record.id, { state: 'failed', error: error.message });
        }
        this.logForId(record.id, `Startup activation failed: ${error.message}`, 'error');
      }
    }
  }

  async getManifest(id) {
    const record = this.extensionService.getInstalledRecord(id);
    if (!record) return null;
    if (!record.native) throw new Error('Only validated C2X-native extensions can run in the native host.');
    return this.readAndValidateManifest(record.installationPath);
  }

  async grantPermissions(id, permissions) {
    const record = this.extensionService.getInstalledRecord(validateNativeExtensionId(id));
    if (!record) throw new Error('Extension is not installed.');
    if (!record.native) throw new Error('Only C2X-native extensions have C2X API permissions.');
    const manifest = await this.getManifest(id);
    if (!Array.isArray(permissions) ||
        permissions.some((permission) => !manifest.permissions.includes(permission)) ||
        new Set(permissions).size !== permissions.length) {
      throw new TypeError('Granted permissions must be unique permissions requested by the extension.');
    }
    const wasActive = this.hosts.get(id)?.state === 'active';
    if (wasActive) await this.deactivate(id);
    const updated = {
      ...record,
      grantedPermissions: [...permissions],
    };
    this.extensionService.setInstalledRecord(id, updated);
    this.setStatus(id, {
      state: 'inactive',
      version: manifest.version,
      missingPermissions: this.getMissingPermissions(updated, manifest),
    });
    const activationEvent = wasActive
      ? null
      : updated.enabled
        ? this.getStartupActivationEvent(manifest) || this.getWorkspaceActivationEvent(manifest)
        : null;
    if (updated.enabled && (wasActive || activationEvent)) {
      try {
        await this.activate(id, activationEvent);
      } catch (error) {
        if (this.statuses.get(id)?.state !== 'permission-required') throw error;
      }
    }
    return { id, grantedPermissions: updated.grantedPermissions };
  }

  async activate(id, activationEvent = null, stack = new Set()) {
    validateNativeExtensionId(id);
    const record = this.extensionService.getInstalledRecord(id);
    if (!record) throw new Error('Extension is not installed.');
    if (!record.native) throw new Error('Only validated C2X-native extensions can run in the native host.');
    if (record.development && !this.isDevelopmentMode()) {
      throw new Error('Unpacked development extensions cannot run in packaged C2X builds.');
    }
    if (!record.enabled) throw new Error('Extension is disabled.');
    const existing = this.hosts.get(id);
    if (existing?.state === 'active') return { state: 'active' };
    if (existing?.state === 'activating') return existing.activationPromise;
    if (stack.has(id)) throw new Error(`C2X extension dependency cycle detected at ${id}.`);

    const manifest = await this.readAndValidateManifest(record.installationPath);
    this.logForId(id, 'Manifest validated.');
    if (manifest.id !== id) throw new Error('Installed extension manifest id does not match its stored record.');
    if (manifest.c2xApiVersion.replace(/^[^0-9]*/, '').split('.')[0] !== '1') {
      throw new Error(`Extension requires unsupported C2X API ${manifest.c2xApiVersion}.`);
    }
    const missingPermissions = this.getMissingPermissions(record, manifest);
    if (missingPermissions.length) {
      this.setStatus(id, {
        state: 'permission-required',
        missingPermissions,
      });
      throw new Error(`Administrator approval is required for: ${missingPermissions.join(', ')}.`);
    }
    if (activationEvent && !manifest.activationEvents.includes(activationEvent)) {
      throw new Error(`Extension ${id} does not subscribe to ${activationEvent}.`);
    }

    const nextStack = new Set(stack);
    nextStack.add(id);
    this.setStatus(id, { state: 'resolving', version: manifest.version });
    try {
      for (const dependencyId of manifest.dependencies) {
        const dependency = this.extensionService.getInstalledRecord(dependencyId);
        if (!dependency || !dependency.native || !dependency.enabled) {
          throw new Error(`Required C2X extension dependency ${dependencyId} is not installed and enabled.`);
        }
        await this.activate(dependencyId, null, nextStack);
      }
    } catch (error) {
      this.setStatus(id, { state: 'failed', version: manifest.version, error: error.message });
      this.logForId(id, `Dependency resolution failed: ${error.message}`, 'error', error.stack);
      throw error;
    }

    const extensionSession = this.session.fromPartition(`c2x-extension-${encodeURIComponent(id)}`, {
      cache: false,
    });
    if (!this.registeredExtensionSessions.has(extensionSession)) {
      extensionSession.protocol.handle('c2x-extension', (request) => this.handleProtocolRequest(request));
      this.registeredExtensionSessions.add(extensionSession);
    }
    extensionSession.webRequest.onBeforeRequest((details, callback) => {
      callback({ cancel: !isExtensionRequestAllowed(id, details.url) });
    });
    const win = new this.BrowserWindow({
      width: 1,
      height: 1,
      show: false,
      skipTaskbar: true,
      webPreferences: {
        session: extensionSession,
        preload: path.join(__dirname, 'extensionPreload.js'),
        nodeIntegration: false,
        contextIsolation: true,
        sandbox: true,
        webSecurity: true,
        allowRunningInsecureContent: false,
        webviewTag: false,
        devTools: false,
      },
    });
    const host = {
      id,
      manifest,
      record,
      window: win,
      contents: win.webContents,
      state: 'activating',
      commandRequests: new Map(),
      terminalIds: new Set(),
      terminalSubscriptions: new Map(),
      activationPromise: null,
      eventSubscriptions: new Set(),
    };
    this.hosts.set(id, host);
    this.hostsByWebContents.set(host.contents.id, host);
    this.log(host, 'Loading isolated extension runtime.');
    this.setStatus(id, { state: 'loading', version: manifest.version });
    win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
    win.webContents.on('will-attach-webview', (event) => event.preventDefault());
    win.webContents.on('render-process-gone', (_event, details) => {
      void this.handleCrash(host, `Extension renderer crashed (${details.reason}).`);
    });
    win.on('closed', () => {
      if (host.closing) return;
      if (this.hosts.get(id) === host) {
        void this.cleanupHost(host);
        this.setStatus(id, { state: 'crashed', error: 'Extension host window closed unexpectedly.' });
      }
    });

    const entryUrl = `c2x-extension://${id}/${manifest.main}`;
    try {
      await win.loadURL(`c2x-extension://${id}/__host.html`);
      win.webContents.on('will-navigate', (event) => event.preventDefault());
      host.activationPromise = Promise.race([
        win.webContents.executeJavaScript(
          `(async () => {
            const extensionModule = await import(${JSON.stringify(entryUrl)});
            if (typeof extensionModule.activate !== 'function') {
              throw new Error('C2X extension entry point must export activate(c2x).');
            }
            await extensionModule.activate(window.c2x);
            return true;
          })()`,
          true,
        ),
        new Promise((_, reject) => setTimeout(() => reject(new Error('Extension activation timed out.')), 15000)),
      ]);
      this.setStatus(id, { state: 'activating', version: manifest.version });
      await host.activationPromise;
      host.state = 'active';
      this.setStatus(id, { state: 'running', version: manifest.version });
      this.log(host, 'Extension activation completed.');
      return { state: 'active' };
    } catch (error) {
      this.log(host, `Activation failed: ${error.message}`, 'error', error.stack);
      await this.destroyHost(host, { deactivate: false });
      this.setStatus(id, { state: 'failed', error: error.message });
      throw error;
    }
  }

  async deactivate(id) {
    let host = this.hosts.get(id);
    if (!host) {
      this.setStatus(id, { state: this.extensionService.getInstalledRecord(id)?.enabled ? 'inactive' : 'disabled' });
      return { state: this.statuses.get(id).state };
    }
    if (host.state === 'activating') await host.activationPromise.catch(() => {});
    host = this.hosts.get(id);
    if (!host) {
      return { state: this.statuses.get(id)?.state || 'inactive' };
    }
    this.setStatus(id, { state: 'deactivating', version: host.manifest.version });
    this.log(host, 'Deactivating extension.');
    if (host.state === 'active') {
      try {
        await Promise.race([
          host.contents.executeJavaScript(
            `(async () => {
              const extensionModule = await import(${JSON.stringify(`c2x-extension://${id}/${host.manifest.main}`)});
              if (typeof extensionModule.deactivate === 'function') await extensionModule.deactivate();
              return true;
            })()`,
            true,
          ),
          new Promise((_, reject) => setTimeout(() => reject(new Error('Extension deactivate() timed out.')), 5000)),
        ]);
      } catch (error) {
        this.log(host, `deactivate() failed: ${error.message}`, 'error', error.stack);
      }
    }
    this.setStatus(id, { state: 'unloading', version: host.manifest.version });
    await this.destroyHost(host, { deactivate: false });
    this.setStatus(id, { state: 'inactive' });
    this.log(host, 'Extension unloaded.');
    return { state: 'inactive' };
  }

  async destroyHost(host, { deactivate = false } = {}) {
    if (deactivate && host.state === 'active') {
      await this.deactivate(host.id);
      return;
    }
    host.closing = true;
    await this.cleanupHost(host);
    if (!host.window.isDestroyed()) host.window.destroy();
  }

  async cleanupHost(host) {
    for (const [requestId, pending] of host.commandRequests) {
      clearTimeout(pending.timer);
      pending.reject(new Error(`Extension ${host.id} stopped before the command completed.`));
      host.commandRequests.delete(requestId);
    }
    for (const command of this.commands.values()) {
      if (command.extensionId === host.id) this.commands.delete(command.id);
    }
    for (const name of host.eventSubscriptions) {
      this.eventSubscribers.get(name)?.delete(host.id);
    }
    for (const disposable of host.terminalSubscriptions.values()) {
      disposable.dispose();
    }
    host.terminalSubscriptions.clear();
    for (const terminalId of host.terminalIds) {
      const terminal = this.services.terminalProcesses?.get(terminalId);
      try {
        if (terminal?.process && !terminal.process.destroyed) terminal.process.kill();
      } catch (error) {
        this.log(host, `Could not stop terminal ${terminalId}: ${error.message}`, 'error');
      }
      this.services.terminalProcesses?.delete(terminalId);
    }
    host.terminalIds.clear();
    if (host.contents && !host.contents.isDestroyed()) {
      this.hostsByWebContents.delete(host.contents.id);
    }
    if (this.hosts.get(host.id) === host) this.hosts.delete(host.id);
    this.notifyCommandChange();
  }

  async handleCrash(host, message) {
    if (this.hosts.get(host.id) !== host) return;
    this.log(host, message, 'error');
    await this.cleanupHost(host);
    this.setStatus(host.id, { state: 'crashed', error: message });
    if (!host.window.isDestroyed()) host.window.destroy();
  }

  async executeCommand(commandId) {
    const command = this.commands.get(commandId) || this.declaredCommands.get(commandId);
    if (!command) throw new Error(`C2X extension command is not registered: ${commandId}`);
    const host = this.hosts.get(command.extensionId);
    if (!host || host.state !== 'active') {
      const activation = `onCommand:${commandId}`;
      await this.activate(command.extensionId, activation);
    }
    const activeHost = this.hosts.get(command.extensionId);
    if (!activeHost || activeHost.state !== 'active') {
      throw new Error(`Extension ${command.extensionId} did not activate.`);
    }
    if (!this.commands.has(commandId)) {
      throw new Error(`Extension ${command.extensionId} activated without registering command ${commandId}.`);
    }
    const requestId = crypto.randomUUID();
    const result = await new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        activeHost.commandRequests.delete(requestId);
        const error = new Error(`Extension command ${commandId} timed out; its isolated runtime was stopped.`);
        reject(error);
        void this.handleCrash(activeHost, error.message);
      }, 30000);
      activeHost.commandRequests.set(requestId, { resolve, reject, timer });
      activeHost.contents.send('extension-host:execute-command', {
        requestId,
        commandId,
      });
    });
    return { result };
  }

  async setEnabled(id, enabled) {
    const record = this.extensionService.getInstalledRecord(id);
    if (!record) throw new Error('Extension is not installed.');
    if (typeof enabled !== 'boolean') throw new TypeError('Enabled state must be boolean.');
    if (enabled && record.development && !this.isDevelopmentMode()) {
      throw new Error('Unpacked development extensions cannot be enabled in packaged C2X builds.');
    }
    if (enabled && !record.native) {
      throw new Error('Only validated C2X-native packages can be enabled.');
    }
    if (!enabled) {
      const dependents = this.getEnabledDependents(id);
      if (dependents.length) {
        throw new Error(`Disable dependent extensions first: ${dependents.join(', ')}.`);
      }
      await this.deactivate(id);
    }
    const updated = await this.extensionService.setEnabled(id, enabled);
    if (enabled) {
      const manifest = await this.getManifest(id);
      this.declareCommands(manifest);
      this.notifyCommandChange();
      const activationEvent = this.getStartupActivationEvent(manifest) ||
        this.getWorkspaceActivationEvent(manifest);
      if (activationEvent) {
        await this.activate(id, activationEvent).catch((error) => {
          this.setStatus(id, {
            state: this.statuses.get(id)?.state === 'permission-required' ? 'permission-required' : 'failed',
            error: error.message,
          });
          throw error;
        });
      } else {
        const missingPermissions = this.getMissingPermissions(updated, manifest);
        this.setStatus(id, missingPermissions.length
          ? { state: 'permission-required', version: manifest.version, missingPermissions }
          : { state: 'inactive', version: manifest.version });
      }
    } else {
      this.setStatus(id, { state: 'disabled' });
      this.notifyCommandChange();
    }
    return { ...updated, runtimeStatus: this.statuses.get(id) };
  }

  async uninstall(id) {
    const dependents = this.getEnabledDependents(id);
    if (dependents.length) {
      throw new Error(`Uninstall dependent extensions first: ${dependents.join(', ')}.`);
    }
    await this.deactivate(id);
    await this.stopDevelopmentWatcher(id);
    const result = await this.extensionService.uninstall(id);
    this.statuses.delete(id);
    for (const [commandId, command] of this.declaredCommands) {
      if (command.extensionId === id) this.declaredCommands.delete(commandId);
    }
    this.notifyCommandChange();
    return result;
  }

  getEnabledDependents(id) {
    return this.extensionService.listInstalled()
      .filter((record) => record.native && record.enabled && record.id !== id &&
        Array.isArray(record.dependencies) && record.dependencies.includes(id))
      .map((record) => record.id);
  }

  getMissingPermissions(record, manifest) {
    const granted = new Set(record.grantedPermissions || []);
    return manifest.permissions.filter((permission) => !granted.has(permission));
  }

  isDevelopmentMode() {
    return process.env.NODE_ENV === 'development' && !this.app.isPackaged;
  }

  async loadDevelopmentExtension(directory) {
    if (!this.isDevelopmentMode()) {
      throw new Error('Loading unpacked extensions is available only in an unpackaged development build.');
    }
    const record = await this.extensionService.registerDevelopmentExtension(directory);
    try {
      const manifest = await this.readAndValidateManifest(record.installationPath);
      const missingPermissions = this.getMissingPermissions(record, manifest);
      this.statuses.set(record.id, missingPermissions.length
        ? { state: 'permission-required', version: manifest.version, missingPermissions }
        : { state: 'inactive', version: manifest.version });
      this.declareCommands(manifest);
      this.logForId(record.id, `Discovered unpacked extension at ${record.installationPath}.`);
      await this.watchDevelopmentExtension(record.id, record.installationPath);
      const event = this.getStartupActivationEvent(manifest) ||
        this.getWorkspaceActivationEvent(manifest);
      if (event) {
        await this.activate(record.id, event).catch((error) => {
          if (this.statuses.get(record.id)?.state !== 'permission-required') {
            this.setStatus(record.id, { state: 'failed', error: error.message });
          }
          this.logForId(record.id, `Development activation failed: ${error.message}`, 'error', error.stack);
        });
      }
      this.notifyCommandChange();
      return this.listInstalled().find((item) => item.id === record.id);
    } catch (error) {
      await this.stopDevelopmentWatcher(record.id);
      this.statuses.set(record.id, { state: 'failed', error: error.message });
      this.logForId(record.id, `Development extension validation failed: ${error.message}`, 'error', error.stack);
      throw error;
    }
  }

  async watchDevelopmentExtension(id, directory) {
    await this.stopDevelopmentWatcher(id);
    const { default: chokidar } = await import('chokidar');
    const watcher = chokidar.watch(directory, {
      ignoreInitial: true,
      ignored: (filePath) => /(^|[\\/])(?:node_modules|\.git)(?:[\\/]|$)/.test(filePath),
      awaitWriteFinish: { stabilityThreshold: 250, pollInterval: 100 },
    });
    watcher.on('all', (_event, filePath) => {
      if (!this.extensionService.getInstalledRecord(id)?.enabled) return;
      this.logForId(id, `Development source changed: ${path.basename(filePath)}.`);
      clearTimeout(this.developmentReloadTimers.get(id));
      const timer = setTimeout(() => {
        this.developmentReloadTimers.delete(id);
        void this.reloadExtension(id).catch((error) => {
          this.logForId(id, `Development reload failed for ${path.basename(filePath)}: ${error.message}`, 'error', error.stack);
        });
      }, 200);
      this.developmentReloadTimers.set(id, timer);
    });
    watcher.on('error', (error) => {
      this.logForId(id, `Development file watcher failed: ${error.message}`, 'error', error.stack);
    });
    this.developmentWatchers.set(id, watcher);
    await new Promise((resolve, reject) => {
      watcher.once('ready', resolve);
      watcher.once('error', reject);
    });
  }

  async stopDevelopmentWatcher(id) {
    clearTimeout(this.developmentReloadTimers.get(id));
    this.developmentReloadTimers.delete(id);
    const watcher = this.developmentWatchers.get(id);
    if (!watcher) return;
    this.developmentWatchers.delete(id);
    await watcher.close();
  }

  async reloadExtension(id) {
    validateNativeExtensionId(id);
    const record = this.extensionService.getInstalledRecord(id);
    if (!record?.native) throw new Error('Only installed C2X-native extensions can be reloaded.');
    if (!record.enabled) throw new Error('Enable the extension before reloading it.');
    let manifest;
    try {
      manifest = await this.readAndValidateManifest(record.installationPath);
    } catch (error) {
      this.logForId(id, `Reload validation failed; the current runtime was left unchanged: ${error.message}`, 'error', error.stack);
      throw error;
    }
    if (manifest.id !== id) throw new Error('Extension manifest id does not match the installed identifier.');
    this.logForId(id, 'Reload requested; validating manifest and dependencies.');
    this.extensionService.setInstalledRecord(id, {
      ...record,
      version: manifest.version,
      dependencies: manifest.dependencies,
    });
    await this.deactivate(id);
    for (const [commandId, command] of this.declaredCommands) {
      if (command.extensionId === id) this.declaredCommands.delete(commandId);
    }
    this.declareCommands(manifest);
    this.notifyCommandChange();
    const result = await this.activate(id, null);
    this.logForId(id, 'Extension reloaded successfully.');
    return result;
  }

  async activateWhenReady(id) {
    const manifest = await this.getManifest(id);
    const record = this.extensionService.getInstalledRecord(id);
    const missingPermissions = this.getMissingPermissions(record, manifest);
    if (missingPermissions.length) {
      this.setStatus(id, {
        state: 'permission-required',
        version: manifest.version,
        missingPermissions,
      });
      return { state: 'permission-required', missingPermissions };
    }
    const event = this.getStartupActivationEvent(manifest) ||
      this.getWorkspaceActivationEvent(manifest);
    if (!event) {
      this.setStatus(id, { state: 'inactive', version: manifest.version });
      return { state: 'inactive' };
    }
    return this.activate(id, event);
  }

  isActive(id) {
    return this.hosts.get(validateNativeExtensionId(id))?.state === 'active';
  }

  async refreshDeclaredCommands(id) {
    const extensionId = validateNativeExtensionId(id);
    const manifest = await this.getManifest(extensionId);
    if (!manifest) throw new Error('Extension is not installed.');
    for (const [commandId, command] of this.declaredCommands) {
      if (command.extensionId === extensionId) this.declaredCommands.delete(commandId);
    }
    this.declareCommands(manifest);
    this.notifyCommandChange();
    return manifest;
  }

  async handleApiRequest(sender, method, args) {
    const host = this.hostsByWebContents.get(sender.id);
    if (!host || !['activating', 'active'].includes(host.state)) {
      throw new Error('Extension API is unavailable outside an active C2X extension host.');
    }
    this.log(host, `API call: ${String(method).slice(0, 100)}.`);
    const [first, second, third] = args;
    switch (method) {
      case 'commands.register': {
        this.requirePermission(host, 'commands');
        if (typeof first !== 'string') throw new TypeError('Command id must be a string.');
        const contributed = host.manifest.contributes.commands.find((entry) => entry.command === first);
        if (!contributed) throw new Error('Command is not declared in the extension manifest.');
        const existing = this.commands.get(first);
        if (existing && existing.extensionId !== host.id) {
          throw new Error(`Command is already registered by another extension: ${first}`);
        }
        this.commands.set(first, {
          id: first,
          title: contributed.title,
          extensionId: host.id,
        });
        this.notifyCommandChange();
        return true;
      }
      case 'languages.configure': {
        this.requirePermission(host, 'languages.configure');
        if (typeof first !== 'string' || !/^[a-z0-9][a-z0-9._+-]{0,63}$/i.test(first)) {
          throw new TypeError('Language identifiers must be 1-64 safe characters.');
        }
        if (!['register', 'unregister'].includes(second)) {
          throw new TypeError('Language configuration action must be register or unregister.');
        }
        if (second === 'register') {
          validateLanguageConfiguration(third);
          if (Buffer.byteLength(JSON.stringify(third), 'utf8') > 32768) {
            throw new TypeError('Language configuration must be no larger than 32 KB.');
          }
        }
        this.sendToMainRenderer('extensions:language-configuration', {
          extensionId: host.manifest.id,
          action: second,
          language: first,
          ...(second === 'register' ? { configuration: third } : {}),
        });
        return true;
      }
      case 'events.subscribe': {
        if (!EVENT_NAMES.has(first)) throw new TypeError('Unsupported C2X extension event.');
        this.requirePermission(host,
          first === 'workspace.changed' || first === 'file.opened' ? 'workspace.read' : 'editor.read');
        const subscribers = this.eventSubscribers.get(first) || new Set();
        subscribers.add(host.manifest.id);
        this.eventSubscribers.set(first, subscribers);
        host.eventSubscriptions.add(first);
        return true;
      }
      case 'events.unsubscribe':
        if (EVENT_NAMES.has(first)) {
          this.eventSubscribers.get(first)?.delete(host.manifest.id);
          host.eventSubscriptions.delete(first);
        }
        return true;
      case 'window.showInformationMessage':
      case 'window.showWarningMessage':
      case 'window.showErrorMessage': {
        this.requirePermission(host, 'window.message');
        if (typeof first !== 'string' || first.length > 2000) throw new TypeError('Message must be a string of 2000 characters or fewer.');
        return this.requestRenderer('window.showMessage', {
          extensionId: host.id,
          message: first,
          type: method === 'window.showErrorMessage' ? 'error'
            : method === 'window.showWarningMessage' ? 'warning' : 'info',
        });
      }
      case 'workspace.getRoot': {
        this.requirePermission(host, 'workspace.read');
        return this.services.getWorkspacePath();
      }
      case 'workspace.readFile': {
        this.requirePermission(host, 'workspace.read');
        const filePath = await this.resolveWorkspacePath(first, false);
        const stat = await fs.stat(filePath);
        if (!stat.isFile() || stat.size > MAX_WORKSPACE_FILE_BYTES) {
          throw new Error(`Workspace files must be regular files no larger than ${MAX_WORKSPACE_FILE_BYTES} bytes.`);
        }
        return fs.readFile(filePath, 'utf8');
      }
      case 'workspace.writeFile': {
        this.requirePermission(host, 'workspace.write');
        if (typeof second !== 'string' || Buffer.byteLength(second, 'utf8') > MAX_WORKSPACE_FILE_BYTES) {
          throw new TypeError(`Workspace content must be a string no larger than ${MAX_WORKSPACE_FILE_BYTES} bytes.`);
        }
        const filePath = await this.resolveWorkspacePath(first, true);
        await fs.mkdir(path.dirname(filePath), { recursive: true });
        const resolvedParent = await fs.realpath(path.dirname(filePath));
        const workspaceRoot = await fs.realpath(this.services.getWorkspacePath());
        if (resolvedParent !== workspaceRoot && !isWithin(workspaceRoot, resolvedParent)) {
          throw new Error('Workspace path parent resolves outside the active workspace.');
        }
        await fs.writeFile(filePath, second, { encoding: 'utf8', flag: 'w' });
        return true;
      }
      case 'workspace.listFiles': {
        this.requirePermission(host, 'workspace.read');
        return this.listWorkspaceFiles(first);
      }
      case 'editor.getActiveTextDocument':
        this.requirePermission(host, 'editor.read');
        return this.requestRenderer('editor.getActiveTextDocument');
      case 'editor.insertText':
        this.requirePermission(host, 'editor.write');
        if (typeof first !== 'string' || first.length > MAX_WORKSPACE_FILE_BYTES) throw new TypeError('Inserted text is too large.');
        return this.requestRenderer('editor.insertText', first);
      case 'editor.setSelection':
        this.requirePermission(host, 'editor.write');
        return this.requestRenderer('editor.setSelection', first);
      case 'editor.revealLine':
        this.requirePermission(host, 'editor.read');
        return this.requestRenderer('editor.revealLine', first);
      case 'diagnostics.publish': {
        this.requirePermission(host, 'diagnostics.publish');
        if (typeof first !== 'string' || first.length > 2000 || !Array.isArray(second) || second.length > 500) {
          throw new TypeError('Diagnostics require a document URI and at most 500 markers.');
        }
        this.sendToMainRenderer('extensions:diagnostics', {
          extensionId: host.id,
          uri: first,
          diagnostics: second,
        });
        return true;
      }
      case 'settings.get':
        this.requirePermission(host, 'settings.read');
        if (typeof first === 'string' && first.startsWith(`${host.id}.`)) {
          return this.getExtensionSetting(host, first);
        }
        return this.requestRenderer('settings.get', first);
      case 'settings.set':
        this.requirePermission(host, 'settings.write');
        if (typeof first === 'string' && first.startsWith(`${host.id}.`)) {
          return this.setExtensionSetting(host, first, second);
        }
        return this.requestRenderer('settings.set', first, second, third);
      case 'terminal.create': {
        this.requirePermission(host, 'terminal.create');
        const workspaceRoot = this.services.getWorkspacePath();
        if (!workspaceRoot) throw new Error('Open a workspace before creating an extension terminal.');
        const cwd = first?.cwd ? await this.resolveWorkspacePath(first.cwd, false) : workspaceRoot;
        const terminalId = `c2x-extension:${host.id}:${crypto.randomUUID()}`;
        const result = this.services.createTerminal(terminalId, {
          cwd,
          profile: first?.profile,
          cols: first?.cols,
          rows: first?.rows,
        });
        if (!result.success) throw new Error(result.error || 'Could not create extension terminal.');
        host.terminalIds.add(terminalId);
        const terminal = this.services.terminalProcesses.get(terminalId);
        if (terminal?.process?.onData) {
          const disposable = terminal.process.onData((data) => {
            if (!host.contents.isDestroyed()) host.contents.send('extension-host:terminal-data', { terminalId, data });
          });
          host.terminalSubscriptions.set(terminalId, disposable);
        }
        return { terminalId, pid: result.pid, cwd: result.cwd };
      }
      case 'terminal.write': {
        this.requirePermission(host, 'terminal.write');
        const terminal = this.requireOwnedTerminal(host, first);
        if (typeof second !== 'string' || second.length > 100000) throw new TypeError('Terminal input is too large.');
        terminal.process.write(second);
        return true;
      }
      case 'terminal.dispose': {
        this.requirePermission(host, 'terminal.create');
        this.requireOwnedTerminal(host, first);
        const disposable = host.terminalSubscriptions.get(first);
        disposable?.dispose();
        host.terminalSubscriptions.delete(first);
        const terminal = this.services.terminalProcesses.get(first);
        if (terminal?.process && !terminal.process.destroyed) terminal.process.kill();
        this.services.terminalProcesses.delete(first);
        host.terminalIds.delete(first);
        return true;
      }
      case 'debug.log': {
        this.requirePermission(host, 'debug.output');
        if (typeof first !== 'string' || first.length > 10000) throw new TypeError('Debug output must be a string of 10000 characters or fewer.');
        this.sendToMainRenderer('extensions:debug-output', { extensionId: host.id, message: first });
        return true;
      }
      case 'git.status': {
        this.requirePermission(host, 'git.read');
        const root = first ? await this.resolveWorkspacePath(first, false) : this.services.getWorkspacePath();
        if (!root) throw new Error('Open a workspace before querying Git status.');
        return this.services.git.status(root);
      }
      case 'git.stage': {
        this.requirePermission(host, 'git.write');
        const root = this.services.getWorkspacePath();
        if (!root || !Array.isArray(first) || first.length > 100) throw new TypeError('Git stage requires a workspace and up to 100 relative file paths.');
        return this.services.git.stage(root, first);
      }
      case 'git.commit': {
        this.requirePermission(host, 'git.write');
        const root = this.services.getWorkspacePath();
        if (!root || typeof first !== 'string' || !first.trim() || first.length > 500) throw new TypeError('Git commit requires a workspace and message of 1-500 characters.');
        return this.services.git.commit(root, first);
      }
      case 'extensions.list':
        return this.listInstalled().map(({ id, displayName, version, enabled, runtimeStatus }) => ({
          id, name: displayName, version, enabled, status: runtimeStatus.state,
        }));
      case 'extensions.get':
        {
          const extension = this.listInstalled().find((item) => item.id === first);
          return extension ? {
            id: extension.id,
            name: extension.displayName,
            version: extension.version,
            enabled: extension.enabled,
            status: extension.runtimeStatus.state,
          } : null;
        }
      case 'extensions.enable':
      case 'extensions.disable': {
        this.requirePermission(host, 'extensions.manage');
        if (first === host.id) throw new Error('An extension cannot change its own enabled state.');
        return this.setEnabled(first, method === 'extensions.enable');
      }
      case 'storage.get':
        this.requirePermission(host, 'storage');
        return this.readStorage(host, first);
      case 'storage.set':
        this.requirePermission(host, 'storage');
        return this.writeStorage(host, first, second);
      case 'storage.delete':
        this.requirePermission(host, 'storage');
        return this.deleteStorage(host, first);
      default:
        throw new Error(`Unknown C2X Extension API method: ${method}`);
    }
  }

  requirePermission(host, permission) {
    if (!PERMISSIONS.has(permission) ||
        !host.manifest.permissions.includes(permission) ||
        !(host.record.grantedPermissions || []).includes(permission)) {
      const error = new Error(`Extension ${host.id} does not have the ${permission} permission.`);
      this.log(host, `Permission denied: ${permission}.`, 'warn');
      throw error;
    }
  }

  getExtensionSetting(host, settingId) {
    const definition = host.manifest.contributes.extensionSettings.find((item) => item.id === settingId);
    if (!definition) throw new Error(`Extension setting is not declared: ${settingId}`);
    const values = this.extensionService.store.get('extensionSettings', {});
    const value = values?.[host.id]?.[settingId];
    if (value === undefined) return definition.default;
    this.validateExtensionSettingValue(definition, value);
    return value;
  }

  setExtensionSetting(host, settingId, value) {
    const definition = host.manifest.contributes.extensionSettings.find((item) => item.id === settingId);
    if (!definition) throw new Error(`Extension setting is not declared: ${settingId}`);
    this.validateExtensionSettingValue(definition, value);
    const values = this.extensionService.store.get('extensionSettings', {});
    if (!values || typeof values !== 'object' || Array.isArray(values)) {
      throw new Error('Stored extension settings are invalid.');
    }
    this.extensionService.store.set('extensionSettings', {
      ...values,
      [host.id]: {
        ...(values[host.id] || {}),
        [settingId]: value,
      },
    });
    return value;
  }

  validateExtensionSettingValue(definition, value) {
    const validType = definition.type === 'boolean'
      ? typeof value === 'boolean'
      : definition.type === 'number'
        ? typeof value === 'number' && Number.isFinite(value)
        : typeof value === 'string';
    if (!validType ||
        (definition.type === 'number' && definition.minimum !== undefined && value < definition.minimum) ||
        (definition.type === 'number' && definition.maximum !== undefined && value > definition.maximum) ||
        (definition.options && !definition.options.includes(value))) {
      throw new TypeError(`Invalid value for extension setting ${definition.id}.`);
    }
  }

  async readExtensionSettings(id) {
    const extensionId = validateNativeExtensionId(id);
    const installed = await this.extensionService.readInstalledManifest(extensionId);
    if (!installed.native) throw new Error('Individual settings are available only for native C2X extensions.');
    const values = this.extensionService.store.get('extensionSettings', {});
    if (!values || typeof values !== 'object' || Array.isArray(values)) {
      throw new Error('Stored extension settings are invalid.');
    }
    return {
      id: extensionId,
      settings: installed.manifest.contributes.extensionSettings.map((definition) => {
        const configured = values[extensionId]?.[definition.id];
        if (configured !== undefined) this.validateExtensionSettingValue(definition, configured);
        return {
          ...definition,
          value: configured === undefined ? definition.default : configured,
          configured: configured !== undefined,
        };
      }),
    };
  }

  async updateExtensionSetting(id, settingId, value) {
    const extensionId = validateNativeExtensionId(id);
    const installed = await this.extensionService.readInstalledManifest(extensionId);
    if (!installed.native) throw new Error('Individual settings are available only for native C2X extensions.');
    const definition = installed.manifest.contributes.extensionSettings
      .find((setting) => setting.id === settingId);
    if (!definition) throw new Error(`Extension setting is not declared: ${settingId}`);
    this.validateExtensionSettingValue(definition, value);
    const values = this.extensionService.store.get('extensionSettings', {});
    if (!values || typeof values !== 'object' || Array.isArray(values)) {
      throw new Error('Stored extension settings are invalid.');
    }
    this.extensionService.store.set('extensionSettings', {
      ...values,
      [extensionId]: { ...(values[extensionId] || {}), [settingId]: value },
    });
    return { id: extensionId, settingId, value };
  }

  async resetExtensionSetting(id, settingId) {
    const extensionId = validateNativeExtensionId(id);
    const installed = await this.extensionService.readInstalledManifest(extensionId);
    if (!installed.native) throw new Error('Individual settings are available only for native C2X extensions.');
    const definition = installed.manifest.contributes.extensionSettings
      .find((setting) => setting.id === settingId);
    if (!definition) throw new Error(`Extension setting is not declared: ${settingId}`);
    const values = this.extensionService.store.get('extensionSettings', {});
    if (!values || typeof values !== 'object' || Array.isArray(values)) {
      throw new Error('Stored extension settings are invalid.');
    }
    const extensionValues = { ...(values[extensionId] || {}) };
    delete extensionValues[settingId];
    const next = { ...values };
    if (Object.keys(extensionValues).length) next[extensionId] = extensionValues;
    else delete next[extensionId];
    this.extensionService.store.set('extensionSettings', next);
    return { id: extensionId, settingId, value: definition.default };
  }

  async resolveWorkspacePath(relativePath, allowMissing) {
    const root = this.services.getWorkspacePath();
    if (!root) throw new Error('No workspace is open.');
    if (typeof relativePath !== 'string' || !relativePath.trim() || path.isAbsolute(relativePath)) {
      throw new TypeError('Workspace paths must be non-empty relative paths.');
    }
    const resolvedRoot = await fs.realpath(root);
    const resolved = path.resolve(resolvedRoot, relativePath);
    if (resolved !== resolvedRoot && !isWithin(resolvedRoot, resolved)) {
      throw new Error('Workspace path must remain inside the active workspace.');
    }
    const existing = await fs.realpath(resolved).catch((error) => {
      if (!allowMissing || error.code !== 'ENOENT') throw error;
      return null;
    });
    if (existing && existing !== resolvedRoot && !isWithin(resolvedRoot, existing)) {
      throw new Error('Workspace path resolves outside the active workspace.');
    }
    if (allowMissing) {
      let existingParent = path.dirname(resolved);
      let parent;
      while (!parent) {
        try {
          parent = await fs.realpath(existingParent);
        } catch (error) {
          if (error.code !== 'ENOENT') throw error;
          const nextParent = path.dirname(existingParent);
          if (nextParent === existingParent) throw error;
          existingParent = nextParent;
        }
      }
      if (parent !== resolvedRoot && !isWithin(resolvedRoot, parent)) {
        throw new Error('Workspace path parent resolves outside the active workspace.');
      }
    } else if (!existing) {
      throw new Error('Workspace file does not exist.');
    }
    return existing || resolved;
  }

  async listWorkspaceFiles(relativePath = '.') {
    const root = this.services.getWorkspacePath();
    if (!root) throw new Error('No workspace is open.');
    const target = relativePath === '.' ? root : await this.resolveWorkspacePath(relativePath, false);
    const results = [];
    const visit = async (directory, depth) => {
      if (results.length >= MAX_DIRECTORY_ENTRIES || depth > 4) return;
      for (const entry of await fs.readdir(directory, { withFileTypes: true })) {
        if (entry.name === 'node_modules' || entry.name === '.git') continue;
        const fullPath = path.join(directory, entry.name);
        results.push({
          path: path.relative(root, fullPath),
          type: entry.isDirectory() ? 'directory' : entry.isFile() ? 'file' : 'other',
        });
        if (entry.isDirectory()) await visit(fullPath, depth + 1);
        if (results.length >= MAX_DIRECTORY_ENTRIES) break;
      }
    };
    await visit(target, 0);
    return results;
  }

  requireOwnedTerminal(host, terminalId) {
    if (typeof terminalId !== 'string' || !host.terminalIds.has(terminalId)) {
      throw new Error('Terminal is not owned by this extension.');
    }
    const terminal = this.services.terminalProcesses.get(terminalId);
    if (!terminal?.process || terminal.process.destroyed) throw new Error('Extension terminal is no longer available.');
    return terminal;
  }

  getStoragePath(host, key) {
    if (typeof key !== 'string' || !/^[a-zA-Z0-9][a-zA-Z0-9._-]{0,127}$/.test(key)) {
      throw new TypeError('Storage keys may contain only letters, numbers, dots, underscores, and hyphens.');
    }
    const root = path.join(this.app.getPath('userData'), 'extension-data', host.id);
    return { root, file: path.join(root, `${key}.json`) };
  }

  async readStorage(host, key) {
    const { file } = this.getStoragePath(host, key);
    try {
      const stat = await fs.stat(file);
      if (!stat.isFile() || stat.size > MAX_STORAGE_VALUE_BYTES) throw new Error('Extension storage value is too large.');
      return JSON.parse(await fs.readFile(file, 'utf8'));
    } catch (error) {
      if (error.code === 'ENOENT') return undefined;
      throw error;
    }
  }

  async writeStorage(host, key, value) {
    const serialized = JSON.stringify(value);
    if (serialized === undefined || Buffer.byteLength(serialized, 'utf8') > MAX_STORAGE_VALUE_BYTES) {
      throw new TypeError(`Extension storage values must be JSON serializable and no larger than ${MAX_STORAGE_VALUE_BYTES} bytes.`);
    }
    const { root, file } = this.getStoragePath(host, key);
    await fs.mkdir(root, { recursive: true });
    const temp = `${file}.${crypto.randomUUID()}.tmp`;
    await fs.writeFile(temp, serialized, { flag: 'wx' });
    await fs.rename(temp, file);
    return true;
  }

  async deleteStorage(host, key) {
    const { file } = this.getStoragePath(host, key);
    try {
      await fs.unlink(file);
      return true;
    } catch (error) {
      if (error.code === 'ENOENT') return false;
      throw error;
    }
  }

  getManagedExtension(id) {
    const extensionId = validateNativeExtensionId(id);
    const record = this.extensionService.getInstalledRecord(extensionId);
    if (!record) throw new Error(`Extension ${extensionId} is not installed.`);
    const extensionsRoot = path.resolve(this.extensionService.extensionsDirectory);
    const extensionDirectory = path.resolve(record.installationPath || path.join(extensionsRoot, extensionId));
    if (path.dirname(extensionDirectory) !== extensionsRoot || path.basename(extensionDirectory) !== extensionId) {
      throw new Error('Stored extension installation path is invalid.');
    }
    const userData = path.resolve(this.app.getPath('userData'));
    return {
      id: extensionId,
      record,
      extensionDirectory,
      storageDirectory: path.resolve(userData, 'extension-data', extensionId),
    };
  }

  async getStorageInfo(id) {
    const { id: extensionId, extensionDirectory, storageDirectory } = this.getManagedExtension(id);
    const extensionSettings = this.extensionService.store.get('extensionSettings', {});
    const settings = extensionSettings?.[extensionId] || {};
    const installed = await this.extensionService.readInstalledManifest(extensionId);
    const settingDefinitions = installed.manifest?.contributes?.extensionSettings || [];
    const files = [];
    let storageBytes = 0;
    const measure = async (directory, relative = '', collect = false) => {
      let entries;
      try {
        entries = await fs.readdir(directory, { withFileTypes: true });
      } catch (error) {
        if (error.code === 'ENOENT') return;
        throw error;
      }
      for (const entry of entries) {
        const absolute = path.join(directory, entry.name);
        const filePath = path.join(relative, entry.name);
        if (entry.isSymbolicLink()) throw new Error('Extension storage contains a symbolic link; refusing to inspect it.');
        if (entry.isDirectory()) {
          await measure(absolute, filePath, collect);
        } else if (entry.isFile()) {
          const stat = await fs.stat(absolute);
          if (collect) {
            storageBytes += stat.size;
            files.push({ name: filePath, sizeBytes: stat.size });
          }
        }
      }
    };
    await measure(storageDirectory, '', true);
    const measureDirectory = async (directory) => {
      let total = 0;
      let entries;
      try {
        entries = await fs.readdir(directory, { withFileTypes: true });
      } catch (error) {
        if (error.code === 'ENOENT') return 0;
        throw error;
      }
      for (const entry of entries) {
        const absolute = path.join(directory, entry.name);
        if (entry.isSymbolicLink()) throw new Error('Installed extension contains a symbolic link; refusing to inspect it.');
        if (entry.isDirectory()) total += await measureDirectory(absolute);
        else if (entry.isFile()) total += (await fs.stat(absolute)).size;
      }
      return total;
    };
    const installedBytes = await measureDirectory(extensionDirectory);
    return {
      id: extensionId,
      installedDirectory: extensionDirectory,
      storageDirectory,
      storageBytes,
      installedBytes,
      files,
      settings: settingDefinitions.map((definition) => ({
        id: definition.id,
        type: definition.type,
        configured: Object.prototype.hasOwnProperty.call(settings, definition.id),
      })),
    };
  }

  async clearExtensionData(id) {
    const { id: extensionId, storageDirectory } = this.getManagedExtension(id);
    if (this.hosts.get(extensionId)?.state === 'active') {
      throw new Error('Disable the extension before clearing its persistent data.');
    }
    await fs.rm(storageDirectory, { recursive: true, force: true });
    const settings = this.extensionService.store.get('extensionSettings', {});
    if (!settings || typeof settings !== 'object' || Array.isArray(settings)) {
      throw new Error('Stored extension settings are invalid.');
    }
    const next = { ...settings };
    delete next[extensionId];
    this.extensionService.store.set('extensionSettings', next);
    return { id: extensionId, cleared: true };
  }

  getExtensionFolder(id) {
    const { extensionDirectory } = this.getManagedExtension(id);
    return extensionDirectory;
  }

  async requestRenderer(method, ...args) {
    const win = this.getMainWindow();
    if (!win || win.isDestroyed() || win.webContents.isDestroyed()) {
      throw new Error('C2X renderer is unavailable.');
    }
    const requestId = `ext-renderer-${++this.rendererRequestSequence}`;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.rendererRequests.delete(requestId);
        reject(new Error(`C2X renderer did not respond to ${method}.`));
      }, 5000);
      this.rendererRequests.set(requestId, {
        resolve: (result) => {
          if (result?.success === false) reject(new Error(result.error || `${method} failed.`));
          else resolve(result?.value);
        },
        reject,
        timer,
      });
      win.webContents.send('extensions:renderer-request', { requestId, method, args });
    });
  }

  emitEvent(name, payload) {
    void this.activateForEvent(name, payload);
    const subscribers = this.eventSubscribers.get(name);
    if (subscribers) {
      for (const id of subscribers) {
        const host = this.hosts.get(id);
        if (host?.state === 'active' && !host.contents.isDestroyed()) {
          host.contents.send('extension-host:event', { name, payload });
        }
      }
    }
  }

  async activateForEvent(name, payload) {
    const candidates = [];
    if (name === 'workspace.changed' && payload?.path) {
      candidates.push('onWorkspaceOpen', 'workspaceFolderOpen');
    } else if (name === 'editor.changed' && payload?.path) {
      if (typeof payload.language === 'string' && payload.language) {
        candidates.push(`onLanguage:${payload.language}`);
      }
    } else if (name === 'file.opened') {
      candidates.push('onFileOpen');
      if (typeof payload?.language === 'string' && payload.language) {
        candidates.push(`onLanguage:${payload.language}`);
      }
    } else if (name === 'view.opened' && typeof payload?.viewId === 'string') {
      candidates.push(`onView:${payload.viewId}`);
    } else {
      return;
    }

    for (const record of this.extensionService.listInstalled()) {
      if (!record.native || !record.enabled || this.hosts.get(record.id)?.state === 'active') continue;
      try {
        const manifest = await this.getManifest(record.id);
        const activationEvent = candidates.find((candidate) =>
          manifest.activationEvents.includes(candidate));
        if (activationEvent) await this.activate(record.id, activationEvent);
      } catch (error) {
        if (this.statuses.get(record.id)?.state !== 'permission-required') {
          this.setStatus(record.id, { state: 'failed', error: error.message });
        }
        this.logForId(record.id, `Activation for ${name} failed: ${error.message}`, 'error', error.stack);
      }
    }
  }

  sendToMainRenderer(channel, payload) {
    const win = this.getMainWindow();
    if (win && !win.isDestroyed() && !win.webContents.isDestroyed()) {
      win.webContents.send(channel, payload);
    }
  }

  notifyCommandChange() {
    this.sendToMainRenderer('extensions:commands-changed', this.listCommands());
  }

  declareCommands(manifest) {
    for (const command of manifest.contributes.commands) {
      this.declaredCommands.set(command.command, {
        id: command.command,
        title: command.title,
        extensionId: manifest.id,
      });
    }
  }

  getStartupActivationEvent(manifest) {
    if (manifest.activationEvents.includes('onStartup')) return 'onStartup';
    if (manifest.activationEvents.includes('onStartupFinished')) return 'onStartupFinished';
    return null;
  }

  getWorkspaceActivationEvent(manifest) {
    if (this.services.getWorkspacePath() && manifest.activationEvents.includes('onWorkspaceOpen')) {
      return 'onWorkspaceOpen';
    }
    if (this.services.getWorkspacePath() && manifest.activationEvents.includes('workspaceFolderOpen')) {
      return 'workspaceFolderOpen';
    }
    return null;
  }

  setStatus(id, status) {
    this.statuses.set(id, status);
    this.logForId(id, `Lifecycle: ${status.state}${status.error ? ` — ${status.error}` : ''}`,
      status.error ? 'error' : 'info', status.stack);
    this.sendToMainRenderer('extensions:runtime-status', { id, status });
  }

  log(host, message, level = 'info', stack) {
    const entry = {
      id: host.id,
      level: ['info', 'warn', 'error'].includes(level) ? level : 'info',
      message: String(message).slice(0, 4000),
      timestamp: new Date().toISOString(),
      ...(typeof stack === 'string' ? { stack: stack.slice(0, 12000) } : {}),
    };
    this.runtimeLogs.push(entry);
    if (this.runtimeLogs.length > 1000) this.runtimeLogs.splice(0, this.runtimeLogs.length - 1000);
    console[level === 'error' ? 'error' : level === 'warn' ? 'warn' : 'log'](
      `[Extension ${host.id}] ${entry.message}`,
    );
    this.sendToMainRenderer('extensions:log', entry);
  }

  logForId(id, message, level, stack) {
    this.log({ id }, message, level, stack);
  }

  async dispose() {
    for (const id of [...this.hosts.keys()]) {
      await this.deactivate(id);
    }
    for (const id of [...this.developmentWatchers.keys()]) {
      await this.stopDevelopmentWatcher(id);
    }
    for (const pending of this.rendererRequests.values()) {
      clearTimeout(pending.timer);
      pending.reject(new Error('C2X is shutting down.'));
    }
    this.rendererRequests.clear();
  }
}

module.exports = {
  EVENT_NAMES,
  MAX_STORAGE_VALUE_BYTES,
  NativeExtensionHost,
  isExtensionRequestAllowed,
  resolveExtensionResource,
  validateNativeExtensionId,
};
