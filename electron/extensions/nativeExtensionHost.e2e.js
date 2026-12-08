const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { app, BrowserWindow, ipcMain, protocol, session } = require('electron');
const Store = require('electron-store');
const { ExtensionService } = require('./extensionService');
const { NativeExtensionHost } = require('./nativeExtensionHost');

app.on('window-all-closed', () => {});
NativeExtensionHost.registerScheme(protocol);

function waitFor(predicate, timeoutMs = 10000) {
  const started = Date.now();
  return new Promise((resolve, reject) => {
    const timer = setInterval(() => {
      if (predicate()) {
        clearInterval(timer);
        resolve();
      } else if (Date.now() - started >= timeoutMs) {
        clearInterval(timer);
        reject(new Error('Timed out waiting for the real Electron extension host.'));
      }
    }, 25);
  });
}

async function run() {
  await app.whenReady();
  const previousNodeEnv = process.env.NODE_ENV;
  process.env.NODE_ENV = 'development';
  const userData = await fs.mkdtemp(path.join(os.tmpdir(), 'c2x-native-extension-e2e-'));
  app.setPath('userData', userData);
  const workspacePath = path.join(userData, 'workspace');
  await fs.mkdir(workspacePath, { recursive: true });
  await fs.writeFile(path.join(workspacePath, 'sample.txt'), 'Workspace fixture; extension must not read file contents.');
  const developmentExtensionPath = path.join(userData, 'unpacked-file-explorer-tools');
  await fs.cp(path.join(__dirname, 'samples', 'c2x-file-explorer-tools'), developmentExtensionPath, {
    recursive: true,
  });

  const store = new Store({ name: 'native-extension-e2e' });
  const extensionService = new ExtensionService({ app, store });
  let mainWindow;
  const host = new NativeExtensionHost({
    app,
    BrowserWindow,
    protocol,
    session,
    ipcMain,
    extensionService,
    getMainWindow: () => mainWindow,
    services: {
      getWorkspacePath: () => workspacePath,
      createTerminal: () => { throw new Error('No terminal should be created in this test.'); },
      terminalProcesses: new Map(),
    },
  });

  try {
    mainWindow = new BrowserWindow({
      show: false,
      webPreferences: {
        preload: path.join(__dirname, 'nativeExtensionHost.e2e-preload.js'),
        nodeIntegration: false,
        contextIsolation: true,
        sandbox: true,
      },
    });
    await mainWindow.loadURL(`data:text/html,${encodeURIComponent(`
      <!doctype html><meta charset="utf-8"><script>
        window.c2xHostTest.onRendererRequest(async (request) => {
          if (request.method === 'window.showMessage') {
            window.c2xHostTest.reportMessage(request.args[0]);
          }
          await window.c2xHostTest.reply(request.requestId, { success: true, value: true });
        });
      </script>
    `)}`);
    host.registerIpcHandlers();
    await host.seedSampleExtension();
    const protocolResponse = await host.handleProtocolRequest({
      url: 'c2x-extension://c2x.hello/main.mjs',
    });
    assert.equal(protocolResponse.status, 200);
    assert.match(await protocolResponse.text(), /export async function activate/);
    await host.initialize();
    await waitFor(() => host.statuses.get('c2x.hello')?.state === 'running');
    await waitFor(() => host.listCommands().some((command) => command.id === 'c2x.hello.sayHello'));

    const message = new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('Sample extension did not call the C2X window API.')), 5000);
      ipcMain.once('c2x-extension-e2e:message', (_event, data) => {
        clearTimeout(timer);
        resolve(data);
      });
    });
    await host.executeCommand('c2x.hello.sayHello');
    assert.deepEqual(await message, {
      extensionId: 'c2x.hello',
      message: 'Hello from the native C2X extension host!',
      type: 'info',
    });

    await host.reloadExtension('c2x.hello');
    assert.equal(host.statuses.get('c2x.hello').state, 'running');
    assert.equal(host.listCommands().some((command) => command.id === 'c2x.hello.sayHello'), true);

    await host.setEnabled('c2x.hello', false);
    assert.equal(host.listCommands().some((command) => command.id === 'c2x.hello.sayHello'), false);
    assert.equal(host.statuses.get('c2x.hello').state, 'disabled');
    assert.equal(extensionService.getInstalledRecord('c2x.hello').enabled, false);

    await host.setEnabled('c2x.hello', true);
    await waitFor(() => host.statuses.get('c2x.hello')?.state === 'running');
    assert.equal(host.listCommands().some((command) => command.id === 'c2x.hello.sayHello'), true);
    assert.equal(extensionService.getInstalledRecord('c2x.hello').enabled, true);

    const helloHostWindow = host.hosts.get('c2x.hello').window;
    helloHostWindow.destroy();
    await waitFor(() => host.statuses.get('c2x.hello')?.state === 'crashed');
    await waitFor(() => !host.hosts.has('c2x.hello'));
    await host.executeCommand('c2x.hello.sayHello');
    assert.equal(host.statuses.get('c2x.hello').state, 'running');

    const developmentExtension = await host.loadDevelopmentExtension(
      developmentExtensionPath,
    );
    assert.equal(developmentExtension.development, true);
    assert.equal(host.statuses.get('c2x.fileexplorertools').state, 'permission-required');
    await assert.rejects(
      host.executeCommand('c2x.fileexplorertools.showWorkspaceInfo'),
      /approval is required/,
    );
    await host.grantPermissions('c2x.fileexplorertools', [
      'commands',
      'window.message',
      'workspace.read',
      'editor.read',
    ]);
    assert.equal(host.statuses.get('c2x.fileexplorertools').state, 'inactive');
    const workspaceMessage = new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('File Explorer Tools did not use the C2X workspace/editor APIs.')), 5000);
      ipcMain.once('c2x-extension-e2e:message', (_event, data) => {
        clearTimeout(timer);
        resolve(data);
      });
    });
    await host.executeCommand('c2x.fileexplorertools.showWorkspaceInfo');
    const workspaceMessageData = await workspaceMessage;
    assert.equal(workspaceMessageData.extensionId, 'c2x.fileexplorertools');
    assert.match(workspaceMessageData.message, /1 files and folders found/);
    assert.match(workspaceMessageData.message, /sample\.txt/);
    assert.equal(host.statuses.get('c2x.fileexplorertools').state, 'running');

    const previousReloadCount = host.getRuntimeLogs('c2x.fileexplorertools')
      .filter((entry) => entry.message === 'Extension reloaded successfully.').length;
    await fs.appendFile(path.join(developmentExtensionPath, 'main.mjs'), '\n// watcher reload test\n');
    await waitFor(() => host.getRuntimeLogs('c2x.fileexplorertools')
      .filter((entry) => entry.message === 'Extension reloaded successfully.').length > previousReloadCount);

    await host.dispose();
    await host.restoreEnabledExtensions();
    await waitFor(() => host.statuses.get('c2x.hello')?.state === 'running');
    assert.equal(host.statuses.get('c2x.fileexplorertools').state, 'inactive');
    assert.equal(host.listCommands().some((command) => command.id === 'c2x.hello.sayHello'), true);
    await host.executeCommand('c2x.fileexplorertools.showWorkspaceInfo');
    assert.equal(host.statuses.get('c2x.fileexplorertools').state, 'running');
    await host.uninstall('c2x.fileexplorertools');
    assert.equal(extensionService.getInstalledRecord('c2x.fileexplorertools'), null);
    assert.equal(await fs.readFile(path.join(developmentExtensionPath, 'main.mjs'), 'utf8').then(() => true), true);

    const dependencyExtensionPath = path.join(userData, 'unpacked-dependency-check');
    await fs.mkdir(dependencyExtensionPath, { recursive: true });
    await fs.writeFile(path.join(dependencyExtensionPath, 'c2x-extension.json'), JSON.stringify({
      id: 'c2x.depcheck',
      name: 'C2X Dependency Check',
      publisher: 'c2x',
      version: '1.0.0',
      description: 'Verifies dependency failures are explicit.',
      main: 'main.mjs',
      c2xApiVersion: '^1.0.0',
      activationEvents: ['onCommand:c2x.depcheck.run'],
      dependencies: ['missing.required'],
      permissions: ['commands'],
      contributes: {
        commands: [{ command: 'c2x.depcheck.run', title: 'Run Dependency Check' }],
      },
    }));
    await fs.writeFile(path.join(dependencyExtensionPath, 'main.mjs'), `
      export async function activate(c2x) {
        await c2x.commands.registerCommand('c2x.depcheck.run', async () => {});
      }
    `);
    await host.loadDevelopmentExtension(dependencyExtensionPath);
    await host.grantPermissions('c2x.depcheck', ['commands']);
    await assert.rejects(host.executeCommand('c2x.depcheck.run'), /dependency missing\.required/);
    assert.equal(host.statuses.get('c2x.depcheck').state, 'failed');
    await host.uninstall('c2x.depcheck');
    console.log('PASS: real Electron host activated commands from both samples, bridged C2X APIs, enforced explicit permissions, reloaded, disabled, restored persisted state, and removed development registration without deleting source.');
  } finally {
    await host.dispose();
    if (mainWindow && !mainWindow.isDestroyed()) mainWindow.destroy();
    await fs.rm(userData, { recursive: true, force: true }).catch((error) => {
      if (error.code !== 'EBUSY' && error.code !== 'EPERM') throw error;
      console.warn(`Electron retained locked temporary session data until process exit: ${userData}`);
    });
    if (previousNodeEnv === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = previousNodeEnv;
  }
}

run().then(
  () => app.exit(0),
  (error) => {
    console.error(error);
    app.exit(1);
  },
);
