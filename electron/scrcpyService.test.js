const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { EventEmitter } = require('node:events');
const { PassThrough } = require('node:stream');
const test = require('node:test');
const { ScrcpyService, resolveScrcpyExecutable } = require('./scrcpyService');

function createChild(pid = 4321) {
  const child = new EventEmitter();
  child.pid = pid;
  child.exitCode = null;
  child.stdout = new PassThrough();
  child.stderr = new PassThrough();
  child.kill = () => {
    child.exitCode = 0;
    child.emit('exit', 0, null);
    return true;
  };
  child.unref = () => {};
  return child;
}

async function createScrcpyFixture() {
  const root = await fs.promises.mkdtemp(path.join(os.tmpdir(), 'codesync-scrcpy-'));
  const executable = path.join(root, 'scrcpy.exe');
  await fs.promises.writeFile(executable, '');
  return { root, executable };
}

test('scrcpy discovery resolves configured executable paths and PATH installs', async (t) => {
  const { root, executable } = await createScrcpyFixture();
  t.after(() => fs.promises.rm(root, { recursive: true, force: true }));
  assert.equal(resolveScrcpyExecutable(root, {}, 'win32'), executable);
  assert.equal(resolveScrcpyExecutable(executable, {}, 'win32'), executable);
  assert.equal(
    resolveScrcpyExecutable(null, { PATH: root }, 'win32'),
    executable,
  );
  assert.equal(resolveScrcpyExecutable(path.join(root, 'missing'), {}, 'win32'), null);
});

test('scrcpy starts only authorized physical devices with an explicit serial and embedded window title', async (t) => {
  const { root, executable } = await createScrcpyFixture();
  t.after(() => fs.promises.rm(root, { recursive: true, force: true }));
  const child = createChild();
  const spawnCalls = [];
  const events = [];
  const androidDevService = {
    getSdkInfo: () => ({ adbAvailable: true }),
    listDevices: async () => [{
      serial: 'JRJFUOKVT8UK7DG6',
      kind: 'physical',
      state: 'device',
      model: 'CPH2495',
    }],
  };
  const service = new ScrcpyService({
    scrcpyPath: executable,
    platform: 'win32',
    env: { PATH: '', SystemRoot: 'C:\\Windows' },
    androidDevService,
    execFile: async (file, args) => {
      assert.equal(file, executable);
      assert.deepEqual(args, ['--version']);
      return { stdout: 'scrcpy 3.3.4' };
    },
    spawn: (file, args, options) => {
      spawnCalls.push({ file, args, options });
      return child;
    },
  });
  service.on('event', (event) => events.push(event));

  const session = await service.startMirror('JRJFUOKVT8UK7DG6');
  assert.deepEqual(session, {
    serial: 'JRJFUOKVT8UK7DG6',
    pid: 4321,
    windowTitle: 'CodeSync scrcpy JRJFUOKVT8UK7DG6',
    status: 'starting',
  });
  assert.deepEqual(spawnCalls[0].args, [
    '--serial',
    'JRJFUOKVT8UK7DG6',
    '--window-title',
    'CodeSync scrcpy JRJFUOKVT8UK7DG6',
    '--no-audio',
  ]);
  assert.equal(spawnCalls[0].options.shell, undefined);
  assert.equal(service.markAttached(session.serial), true);
  assert.equal(service.getMirror(session.serial).status, 'running');
  assert.ok(events.some((event) => event.type === 'status' && event.status === 'running'));

  child.stderr.write('scrcpy device connected\n');
  assert.ok(events.some((event) => event.type === 'output' && event.stream === 'stderr' && event.chunk.includes('device connected')));
  child.exitCode = 0;
  child.emit('exit', 0, null);
  assert.equal(service.getMirror(session.serial), null);
});

test('scrcpy reports actionable ADB authorization and missing-install errors', async () => {
  const androidDevService = {
    getSdkInfo: () => ({ adbAvailable: true }),
    listDevices: async () => [{ serial: 'PHONE123', kind: 'physical', state: 'unauthorized' }],
  };
  const service = new ScrcpyService({
    platform: 'win32',
    env: { PATH: '' },
    androidDevService,
  });
  await assert.rejects(service.startMirror('PHONE123'), /Unlock your phone and accept the RSA authorization prompt/);

  androidDevService.listDevices = async () => [{ serial: 'PHONE123', kind: 'physical', state: 'device' }];
  await assert.rejects(service.startMirror('PHONE123'), /Install it from the official Genymobile\/scrcpy GitHub repository/);
});
