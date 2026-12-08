const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { ExtensionService } = require('./extensionService');
const {
  NativeExtensionHost,
  isExtensionRequestAllowed,
  resolveExtensionResource,
  validateNativeExtensionId,
} = require('./nativeExtensionHost');
const { validateNativeExtensionManifest } = require('./nativeExtensionManifest');

const sampleManifest = {
  id: 'acme.demo',
  name: 'Demo Extension',
  publisher: 'acme',
  version: '1.2.3',
  description: 'Test extension',
  main: 'main.mjs',
  c2xApiVersion: '^1.0.0',
  activationEvents: ['onStartupFinished', 'onCommand:acme.demo.run'],
  dependencies: [],
  permissions: ['commands', 'storage'],
  contributes: {
    commands: [{ command: 'acme.demo.run', title: 'Run Demo' }],
    extensionSettings: [{
      id: 'acme.demo.enabled',
      label: 'Enabled',
      type: 'boolean',
      default: true,
    }],
  },
};

test('native manifest validation returns a normalized, versioned C2X extension contract', () => {
  const manifest = validateNativeExtensionManifest(sampleManifest);
  assert.equal(manifest.id, 'acme.demo');
  assert.equal(manifest.c2xApiVersion, '^1.0.0');
  assert.equal(manifest.contributes.commands[0].command, 'acme.demo.run');
  assert.equal(Object.isFrozen(manifest), true);
});

test('native manifests reject incompatible APIs, unsafe entry points, unknown permissions, and undeclared commands', () => {
  for (const [field, value] of [
    ['c2xApiVersion', '^2.0.0'],
    ['main', '../escape.mjs'],
    ['permissions', ['node']],
    ['activationEvents', ['onFakeEvent']],
    ['dependencies', ['../outside']],
  ]) {
    assert.throws(
      () => validateNativeExtensionManifest({ ...sampleManifest, [field]: value }),
      /Invalid C2X extension manifest/,
      field,
    );
  }
  assert.throws(
    () => validateNativeExtensionManifest({
      ...sampleManifest,
      contributes: { commands: [{ command: 'core.danger', title: 'Collision' }] },
    }),
    /prefixed by the extension id/,
  );
  assert.throws(
    () => validateNativeExtensionManifest({
      ...sampleManifest,
      activationEvents: ['onCommand:acme.demo.missing'],
    }),
    /must reference a contributed command/,
  );
  for (const activationEvent of [
    'onStartup',
    'onStartupFinished',
    'onWorkspaceOpen',
    'onFileOpen',
    'onLanguage:typescript',
    'onView:explorer',
  ]) {
    assert.equal(
      validateNativeExtensionManifest({ ...sampleManifest, activationEvents: [activationEvent] })
        .activationEvents[0],
      activationEvent,
    );
  }
});

test('native extension identifiers and protocol resources are constrained to package assets', () => {
  assert.equal(validateNativeExtensionId('acme.demo'), 'acme.demo');
  assert.throws(() => validateNativeExtensionId('../escape'), /Invalid C2X extension identifier/);
  const root = path.resolve('test-extension');
  assert.equal(
    resolveExtensionResource(root, '/lib/main.mjs'),
    path.join(root, 'lib', 'main.mjs'),
  );
  for (const resource of [
    '/../outside.mjs',
    '/%2e%2e/outside.mjs',
    '/C:/outside.mjs',
    '/index.html',
    '/nested/%2e%2e/main.mjs',
  ]) {
    assert.throws(() => resolveExtensionResource(root, resource), /Invalid|not allowed/);
  }
});

test('extension sessions block external network requests and resources from other extensions', () => {
  assert.equal(isExtensionRequestAllowed('acme.demo', 'c2x-extension://acme.demo/main.mjs'), true);
  assert.equal(isExtensionRequestAllowed('acme.demo', 'data:text/javascript,0'), true);
  assert.equal(isExtensionRequestAllowed('acme.demo', 'blob:https://c2x.invalid/id'), true);
  assert.equal(isExtensionRequestAllowed('acme.demo', 'https://example.com/'), false);
  assert.equal(isExtensionRequestAllowed('acme.demo', 'http://localhost:3000/'), false);
  assert.equal(isExtensionRequestAllowed('acme.demo', 'c2x-extension://other.ext/main.mjs'), false);
});

test('extension setting definitions persist per extension and undeclared settings are denied', () => {
  const values = {};
  const host = Object.create(NativeExtensionHost.prototype);
  host.extensionService = {
    store: {
      get: (key, fallback) => values[key] ?? fallback,
      set: (key, value) => { values[key] = value; },
    },
  };
  const extension = {
    id: 'acme.demo',
    manifest: validateNativeExtensionManifest(sampleManifest),
  };
  assert.equal(host.getExtensionSetting(extension, 'acme.demo.enabled'), true);
  assert.equal(host.setExtensionSetting(extension, 'acme.demo.enabled', false), false);
  assert.equal(host.getExtensionSetting(extension, 'acme.demo.enabled'), false);
  assert.throws(() => host.getExtensionSetting(extension, 'acme.demo.unknown'), /not declared/);
  assert.throws(() => host.setExtensionSetting(extension, 'acme.demo.enabled', 'false'), /Invalid value/);
});

test('extension settings editor APIs validate values, persist changes, and reset to manifest defaults', async () => {
  const values = {};
  const manifest = validateNativeExtensionManifest({
    ...sampleManifest,
    contributes: {
      ...sampleManifest.contributes,
      extensionSettings: [
        { id: 'acme.demo.enabled', label: 'Enabled', type: 'boolean', default: true },
        { id: 'acme.demo.limit', label: 'Limit', type: 'number', default: 5, minimum: 1, maximum: 10 },
        { id: 'acme.demo.mode', label: 'Mode', type: 'string', default: 'safe', options: ['safe', 'fast'] },
      ],
    },
  });
  const host = Object.create(NativeExtensionHost.prototype);
  host.extensionService = {
    readInstalledManifest: async () => ({ native: true, manifest }),
    store: {
      get: (key, fallback) => values[key] ?? fallback,
      set: (key, value) => { values[key] = value; },
    },
  };
  const before = await host.readExtensionSettings('acme.demo');
  assert.equal(before.settings.find((setting) => setting.id === 'acme.demo.limit').value, 5);
  await host.updateExtensionSetting('acme.demo', 'acme.demo.limit', 8);
  await host.updateExtensionSetting('acme.demo', 'acme.demo.mode', 'fast');
  await assert.rejects(host.updateExtensionSetting('acme.demo', 'acme.demo.limit', 11), /Invalid value/);
  await assert.rejects(host.updateExtensionSetting('acme.demo', 'acme.demo.mode', 'unsafe'), /Invalid value/);
  const changed = await host.readExtensionSettings('acme.demo');
  assert.equal(changed.settings.find((setting) => setting.id === 'acme.demo.limit').value, 8);
  assert.equal(changed.settings.find((setting) => setting.id === 'acme.demo.mode').configured, true);
  await host.resetExtensionSetting('acme.demo', 'acme.demo.limit');
  const reset = await host.readExtensionSettings('acme.demo');
  assert.equal(reset.settings.find((setting) => setting.id === 'acme.demo.limit').value, 5);
  assert.equal(reset.settings.find((setting) => setting.id === 'acme.demo.limit').configured, false);
});

test('extension storage summaries measure bytes without returning stored values and reset only extension-owned data', async () => {
  const userData = await fs.mkdtemp(path.join(os.tmpdir(), 'c2x-extension-storage-'));
  const extensionsDirectory = path.join(userData, 'extensions');
  const installationPath = path.join(extensionsDirectory, 'acme.demo');
  const storageDirectory = path.join(userData, 'extension-data', 'acme.demo');
  const settings = { 'acme.demo': { 'acme.demo.enabled': false } };
  const record = { id: 'acme.demo', installationPath };
  const host = Object.create(NativeExtensionHost.prototype);
  host.app = { getPath: () => userData };
  host.hosts = new Map();
  host.extensionService = {
    extensionsDirectory,
    getInstalledRecord: () => record,
    readInstalledManifest: async () => ({
      manifest: { contributes: { extensionSettings: [{ id: 'acme.demo.enabled', type: 'boolean' }] } },
    }),
    store: {
      get: (key, fallback) => key === 'extensionSettings' ? settings : fallback,
      set: (key, value) => {
        if (key === 'extensionSettings') {
          for (const id of Object.keys(settings)) delete settings[id];
          Object.assign(settings, value);
        }
      },
    },
  };
  try {
    await fs.mkdir(installationPath, { recursive: true });
    await fs.mkdir(storageDirectory, { recursive: true });
    await fs.writeFile(path.join(installationPath, 'main.mjs'), 'code');
    await fs.writeFile(path.join(storageDirectory, 'cache.json'), 'secret');
    const info = await host.getStorageInfo('acme.demo');
    assert.equal(info.storageBytes, 6);
    assert.equal(info.installedBytes, 4);
    assert.equal(info.settings[0].configured, true);
    assert.equal(JSON.stringify(info).includes('secret'), false);
    assert.equal(host.getExtensionFolder('acme.demo'), installationPath);
    await host.clearExtensionData('acme.demo');
    assert.equal(await fs.stat(storageDirectory).then(() => true, () => false), false);
    assert.equal('acme.demo' in settings, false);
    assert.equal(await fs.readFile(path.join(installationPath, 'main.mjs'), 'utf8'), 'code');
  } finally {
    await fs.rm(userData, { recursive: true, force: true });
  }
});

test('workspace APIs reject symlink escapes and allow contained file reads/writes', async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'c2x-extension-workspace-'));
  const outside = await fs.mkdtemp(path.join(os.tmpdir(), 'c2x-extension-outside-'));
  const host = Object.create(NativeExtensionHost.prototype);
  host.services = { getWorkspacePath: () => root };
  try {
    await fs.writeFile(path.join(root, 'source.txt'), 'inside');
    const resolved = await host.resolveWorkspacePath('source.txt', false);
    assert.equal(await fs.readFile(resolved, 'utf8'), 'inside');
    assert.equal(
      await host.resolveWorkspacePath('nested/new.txt', true),
      path.join(await fs.realpath(root), 'nested', 'new.txt'),
    );
    await assert.rejects(host.resolveWorkspacePath('../outside.txt', true), /inside the active workspace/);

    const linkPath = path.join(root, 'linked');
    await fs.symlink(outside, linkPath, 'junction');
    await assert.rejects(host.resolveWorkspacePath(path.join('linked', 'escape.txt'), true), /outside the active workspace/);
  } finally {
    await fs.rm(root, { recursive: true, force: true });
    await fs.rm(outside, { recursive: true, force: true });
  }
});

test('extension API permission checks require both a declared and user-granted permission', () => {
  const host = Object.create(NativeExtensionHost.prototype);
  host.runtimeLogs = [];
  host.getMainWindow = () => null;
  const instance = {
    id: 'acme.demo',
    manifest: validateNativeExtensionManifest(sampleManifest),
    record: { grantedPermissions: ['commands'] },
  };
  assert.throws(() => host.requirePermission(instance, 'storage'), /does not have the storage permission/);
  instance.record.grantedPermissions.push('storage');
  assert.equal(host.requirePermission(instance, 'storage'), undefined);
  assert.throws(() => host.requirePermission(instance, 'filesystem'), /does not have the filesystem permission/);
});

test('language configuration and event subscriptions use validated, permission-checked API requests', async () => {
  const instance = {
    id: 'acme.demo',
    manifest: validateNativeExtensionManifest({
      ...sampleManifest,
      permissions: ['languages.configure', 'editor.read'],
    }),
    record: { grantedPermissions: ['languages.configure', 'editor.read'] },
    state: 'activating',
    eventSubscriptions: new Set(),
  };
  const host = Object.create(NativeExtensionHost.prototype);
  const sent = [];
  host.hostsByWebContents = new Map([[42, instance]]);
  host.eventSubscribers = new Map();
  host.runtimeLogs = [];
  host.sendToMainRenderer = (channel, payload) => sent.push({ channel, payload });

  assert.equal(await host.handleApiRequest({ id: 42 }, 'languages.configure', [
    'typescript',
    'register',
    { comments: { lineComment: '//' } },
  ]), true);
  assert.deepEqual(sent.at(-1), {
    channel: 'extensions:language-configuration',
    payload: {
      extensionId: 'acme.demo',
      action: 'register',
      language: 'typescript',
      configuration: { comments: { lineComment: '//' } },
    },
  });
  await assert.rejects(
    host.handleApiRequest({ id: 42 }, 'languages.configure', ['typescript', 'register', 'invalid']),
    /unsupported or invalid fields/,
  );
  assert.equal(await host.handleApiRequest({ id: 42 }, 'events.subscribe', ['editor.changed']), true);
  assert.deepEqual([...host.eventSubscribers.get('editor.changed')], ['acme.demo']);
  assert.equal(instance.eventSubscriptions.has('editor.changed'), true);

  await assert.rejects(
    host.handleApiRequest({ id: 42 }, 'events.subscribe', ['workspace.changed']),
    /does not have the workspace.read permission/,
  );
  assert.equal(host.eventSubscribers.has('workspace.changed'), false);
  assert.equal(await host.handleApiRequest({ id: 42 }, 'events.unsubscribe', ['editor.changed']), true);
  assert.equal(host.eventSubscribers.get('editor.changed').has('acme.demo'), false);
  assert.equal(instance.eventSubscriptions.has('editor.changed'), false);
});

test('activation event dispatch matches workspace, file, language, and view conditions', async () => {
  const host = Object.create(NativeExtensionHost.prototype);
  const activated = [];
  const records = [{
    id: 'acme.demo',
    native: true,
    enabled: true,
  }];
  host.extensionService = { listInstalled: () => records };
  host.hosts = new Map();
  host.statuses = new Map();
  let activationEvents = ['onLanguage:typescript'];
  host.getManifest = async () => validateNativeExtensionManifest({ ...sampleManifest, activationEvents });
  host.activate = async (_id, event) => { activated.push(event); };
  host.setStatus = () => {};
  host.logForId = () => {};

  await host.activateForEvent('editor.changed', { path: 'src/index.ts', language: 'typescript' });
  activationEvents = ['onView:explorer'];
  await host.activateForEvent('view.opened', { viewId: 'explorer' });
  activationEvents = ['onWorkspaceOpen'];
  await host.activateForEvent('workspace.changed', { path: 'C:\\workspace' });
  activationEvents = ['onFileOpen'];
  await host.activateForEvent('file.opened', { path: 'src/index.ts', language: 'typescript' });
  assert.deepEqual(activated, [
    'onLanguage:typescript',
    'onView:explorer',
    'onWorkspaceOpen',
    'onFileOpen',
  ]);
});

test('development extension registration validates a real unpacked package and persists its source path', async () => {
  const userData = await fs.mkdtemp(path.join(os.tmpdir(), 'c2x-development-extension-'));
  const extensionPath = path.join(userData, 'unpacked');
  const stored = {};
  const service = new ExtensionService({
    app: { getPath: () => userData },
    store: {
      get: (key, fallback) => stored[key] ?? fallback,
      set: (key, value) => { stored[key] = value; },
    },
  });
  await fs.mkdir(extensionPath);
  await fs.writeFile(path.join(extensionPath, 'c2x-extension.json'), JSON.stringify(sampleManifest));
  await fs.writeFile(path.join(extensionPath, 'main.mjs'), 'export async function activate() {}');
  try {
    const record = await service.registerDevelopmentExtension(extensionPath);
    assert.equal(record.id, sampleManifest.id);
    assert.equal(record.development, true);
    assert.equal(record.installationPath, await fs.realpath(extensionPath));
    assert.deepEqual(record.grantedPermissions, []);
    assert.deepEqual(service.listInstalled(), [record]);
    await service.uninstall(record.id);
    assert.equal(await fs.readFile(path.join(extensionPath, 'main.mjs'), 'utf8'), 'export async function activate() {}');
    assert.deepEqual(service.listInstalled(), []);
  } finally {
    await fs.rm(userData, { recursive: true, force: true });
  }
});
