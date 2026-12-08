const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { registerAndroidIpcHandlers } = require('./androidIpcHandlers');

function createHarness() {
  const handlers = new Map();
  const ipcMain = {
    handle(channel, handler) {
      if (handlers.has(channel)) throw new Error(`Handler already registered: ${channel}`);
      handlers.set(channel, handler);
    },
  };
  const service = {
    listDeviceProfiles: async () => [{ id: 'pixel_8', name: 'Pixel 8' }],
    listSystemImages: async () => [{ apiLevel: 36, installed: true }],
  };
  const sender = { isDestroyed: () => false, send() {} };
  const caller = {};
  registerAndroidIpcHandlers({
    ipcMain,
    androidDevService: service,
    getAndroidCallerWindow(event) {
      assert.equal(event.sender, sender);
      return caller;
    },
    getAndroidSdkInfo: () => ({ sdkAvailable: true }),
    store: { set() {} },
    dialog: {},
    logcatWindows: new Map(),
    sdkInstallWindows: new Map(),
  });
  return { handlers, ipcMain, sender, service };
}

test('registers matching profile and system-image handlers once', async () => {
  const { handlers, ipcMain, sender } = createHarness();
  const profileHandler = handlers.get('android:list-device-profiles');
  const imageHandler = handlers.get('android:list-system-images');

  assert.equal(typeof profileHandler, 'function');
  assert.equal(typeof imageHandler, 'function');
  assert.deepEqual(await profileHandler({ sender }), [{ id: 'pixel_8', name: 'Pixel 8' }]);
  assert.deepEqual(await imageHandler({ sender }), [{ apiLevel: 36, installed: true }]);
  assert.equal(registerAndroidIpcHandlers({
    ipcMain,
    androidDevService: {},
    getAndroidCallerWindow() {},
    getAndroidSdkInfo() {},
    store: {},
    dialog: {},
    logcatWindows: new Map(),
    sdkInstallWindows: new Map(),
  }), false);
});

test('every Android preload invoke has a registered main-process handler', () => {
  const preload = fs.readFileSync(path.join(__dirname, 'preload.js'), 'utf8');
  const main = fs.readFileSync(path.join(__dirname, 'main.js'), 'utf8');
  const androidHandlers = fs.readFileSync(path.join(__dirname, 'androidIpcHandlers.js'), 'utf8');
  const invokedChannels = new Set(
    [...preload.matchAll(/ipcRenderer\.invoke\('(android:[^']+)'/g)].map((match) => match[1]),
  );
  const mainChannels = new Set([
    ...[...main.matchAll(/ipcMain\.handle\('(android:[^']+)'/g)].map((match) => match[1]),
    ...[...androidHandlers.matchAll(/'(android:[^']+)':\s*(?:async\s*)?\(/g)].map((match) => match[1]),
  ]);
  assert.deepEqual([...invokedChannels].filter((channel) => !mainChannels.has(channel)), []);
});
