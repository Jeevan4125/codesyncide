const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');
const { EventEmitter } = require('node:events');
const { PassThrough } = require('node:stream');
const {
  FlutterDevService,
  detectFlutterProject,
  resolveFlutterExecutable,
  resolveFlutterRoot,
} = require('./flutterDevService');

async function createFixture() {
  const root = await fs.promises.mkdtemp(path.join(os.tmpdir(), 'codesync-flutter-'));
  await fs.promises.mkdir(path.join(root, 'apps', 'sample', 'lib'), { recursive: true });
  await fs.promises.mkdir(path.join(root, 'apps', 'sample', 'android'), { recursive: true });
  await fs.promises.writeFile(path.join(root, 'apps', 'sample', 'pubspec.yaml'), 'name: sample\n');
  await fs.promises.writeFile(path.join(root, 'apps', 'sample', 'lib', 'main.dart'), 'void main() {}\n');
  return root;
}

test('detectFlutterProject walks up from main.dart to the project root within the workspace', async (t) => {
  const root = await createFixture();
  t.after(() => fs.promises.rm(root, { recursive: true, force: true }));
  const project = detectFlutterProject(root, path.join(root, 'apps', 'sample', 'lib', 'main.dart'));
  assert.equal(project.root, path.join(root, 'apps', 'sample'));
  assert.equal(project.mainPath, path.join(root, 'apps', 'sample', 'lib', 'main.dart'));
  assert.equal(project.hasAndroid, true);
  assert.equal(project.hasLockfile, false);
});

test('detectFlutterProject rejects a matching project outside the opened workspace', async (t) => {
  const root = await createFixture();
  t.after(() => fs.promises.rm(root, { recursive: true, force: true }));
  assert.equal(
    detectFlutterProject(path.join(root, 'empty'), path.join(root, 'apps', 'sample', 'lib', 'main.dart')),
    null,
  );
});

test('resolveFlutterRoot accepts an SDK root and discovers the executable', async (t) => {
  const root = await fs.promises.mkdtemp(path.join(os.tmpdir(), 'codesync-flutter-sdk-'));
  t.after(() => fs.promises.rm(root, { recursive: true, force: true }));
  const bin = path.join(root, 'bin');
  await fs.promises.mkdir(bin);
  await fs.promises.writeFile(path.join(bin, 'flutter'), '');
  assert.equal(resolveFlutterRoot(root, {}, 'linux'), root);
});

test('Windows Flutter resolution accepts an SDK root or batch file and requires a real file', async (t) => {
  const root = await fs.promises.mkdtemp(path.join(os.tmpdir(), 'codesync flutter windows '));
  t.after(() => fs.promises.rm(root, { recursive: true, force: true }));
  await fs.promises.mkdir(path.join(root, 'bin'));
  const executable = path.join(root, 'bin', 'flutter.bat');
  await fs.promises.writeFile(executable, '@echo off\n');

  assert.deepEqual(resolveFlutterExecutable(root, {}, 'win32'), { root, executable });
  assert.deepEqual(resolveFlutterExecutable(executable, {}, 'win32'), { root, executable });
  assert.equal(resolveFlutterExecutable(path.join(root, 'missing'), {}, 'win32'), null);
});

test('Windows Flutter batch commands use cmd call with unquoted executable and safe arguments', async (t) => {
  const root = await fs.promises.mkdtemp(path.join(os.tmpdir(), 'codesync flutter windows '));
  t.after(() => fs.promises.rm(root, { recursive: true, force: true }));
  await fs.promises.mkdir(path.join(root, 'bin'));
  await fs.promises.mkdir(path.join(root, 'bin', 'mingit', 'cmd'), { recursive: true });
  const executable = path.join(root, 'bin', 'flutter.bat');
  await fs.promises.writeFile(executable, '@echo off\n');
  await fs.promises.writeFile(path.join(root, 'bin', 'mingit', 'cmd', 'git.exe'), '');

  let spawnArgs;
  const service = new FlutterDevService({
    flutterPath: root,
    platform: 'win32',
    env: { Path: 'C:\\Tools\\existing', SystemRoot: 'C:\\Windows' },
    spawn: (executable, args, options) => {
      spawnArgs = { executable, args, options };
      return {};
    },
  });

  service._createProcess(['pub', 'get'], root);

  assert.equal(spawnArgs.executable, path.win32.join('C:\\Windows', 'System32', 'cmd.exe'));
  assert.deepEqual(spawnArgs.args, [
    '/d',
    '/c',
    'call',
    executable,
    'pub',
    'get',
  ]);
  assert.equal(spawnArgs.args[3].includes('"'), false);
  assert.equal(spawnArgs.options.cwd, root);
  const childPath = spawnArgs.options.env.PATH.split(path.win32.delimiter);
  assert.ok(childPath.includes('C:\\Tools\\existing'));
  assert.ok(childPath.includes('C:\\Windows\\System32'));
  assert.ok(childPath.includes('C:\\Windows\\System32\\Wbem'));
  assert.ok(childPath.includes('C:\\Windows\\System32\\WindowsPowerShell\\v1.0'));
  assert.ok(childPath.includes(path.join(root, 'bin', 'mingit', 'cmd')));
  assert.equal('Path' in spawnArgs.options.env, false);
  assert.throws(
    () => service._createProcess(['run', '&', 'whoami'], root),
    /unsafe for the Windows command processor/,
  );
});

test('Flutter doctor streams output and reports completion for its session', async (t) => {
  const workspacePath = await createFixture();
  const sdkRoot = await fs.promises.mkdtemp(path.join(os.tmpdir(), 'codesync-flutter-doctor-'));
  t.after(() => Promise.all([
    fs.promises.rm(workspacePath, { recursive: true, force: true }),
    fs.promises.rm(sdkRoot, { recursive: true, force: true }),
  ]));
  await fs.promises.mkdir(path.join(sdkRoot, 'bin'));
  await fs.promises.writeFile(path.join(sdkRoot, 'bin', 'flutter'), '');

  let spawnArgs;
  const service = new FlutterDevService({
    flutterPath: sdkRoot,
    platform: 'linux',
    spawn: (executable, args, options) => {
      spawnArgs = { executable, args, options };
      const child = new EventEmitter();
      child.stdout = new PassThrough();
      child.stderr = new PassThrough();
      queueMicrotask(() => {
        child.stdout.write('Doctor summary: all checks passed\n');
        child.emit('close', 0);
      });
      return child;
    },
  });
  const events = [];
  service.onEvent((event) => events.push(event));

  const result = await service.runDoctor('doctor-session', workspacePath);

  assert.deepEqual(result, { id: 'doctor-session' });
  assert.deepEqual(spawnArgs.args, ['doctor', '-v']);
  assert.equal(spawnArgs.options.cwd, workspacePath);
  assert.ok(events.some((event) => event.type === 'status' && event.command === 'doctor' && event.status === 'running'));
  assert.ok(events.some((event) => event.type === 'output' && event.command === 'doctor' && event.chunk.includes('all checks passed')));
  assert.ok(events.some((event) => event.type === 'status' && event.command === 'doctor' && event.status === 'complete'));
});

test('Flutter run stops before pub get and app launch when executable verification fails', async (t) => {
  const projectRoot = await createFixture();
  const sdkRoot = await fs.promises.mkdtemp(path.join(os.tmpdir(), 'codesync-flutter-invalid-run-'));
  t.after(() => Promise.all([
    fs.promises.rm(projectRoot, { recursive: true, force: true }),
    fs.promises.rm(sdkRoot, { recursive: true, force: true }),
  ]));
  await fs.promises.writeFile(path.join(projectRoot, 'apps', 'sample', 'pubspec.lock'), 'packages: {}\n');
  await fs.promises.mkdir(path.join(sdkRoot, 'bin'));
  await fs.promises.writeFile(path.join(sdkRoot, 'bin', 'flutter'), '');

  const failedChild = new EventEmitter();
  failedChild.stdout = new PassThrough();
  failedChild.stderr = new PassThrough();
  failedChild.exitCode = null;
  const commands = [];
  const service = new FlutterDevService({
    flutterPath: sdkRoot,
    platform: 'linux',
    env: { PATH: '' },
    spawn: (executable, args) => {
      commands.push(args);
      queueMicrotask(() => {
        failedChild.stderr.write('Flutter executable failed validation\n');
        failedChild.exitCode = 1;
        failedChild.emit('close', 1);
      });
      return failedChild;
    },
  });
  const events = [];
  service.onEvent((event) => events.push(event));

  await service.runProject({
    workspacePath: projectRoot,
    activeFilePath: path.join(projectRoot, 'apps', 'sample', 'lib', 'main.dart'),
    deviceId: 'emulator-5554',
  });
  await new Promise((resolve) => setImmediate(resolve));

  assert.deepEqual(commands, [['--version']]);
  assert.ok(events.some((event) => event.type === 'output' && event.stream === 'stderr' && event.chunk.includes('failed validation')));
  assert.ok(events.some((event) => event.type === 'error' && event.error.includes('exit code 1')));
  assert.equal(service.getRunStatus(), null);
});

test('Flutter run is reported as launched only after the machine protocol confirms app.started', async (t) => {
  const projectRoot = await createFixture();
  const sdkRoot = await fs.promises.mkdtemp(path.join(os.tmpdir(), 'codesync-flutter-run-'));
  t.after(() => Promise.all([
    fs.promises.rm(projectRoot, { recursive: true, force: true }),
    fs.promises.rm(sdkRoot, { recursive: true, force: true }),
  ]));
  await fs.promises.writeFile(path.join(projectRoot, 'apps', 'sample', 'pubspec.lock'), 'packages: {}\n');
  await fs.promises.mkdir(path.join(sdkRoot, 'bin'));
  await fs.promises.writeFile(path.join(sdkRoot, 'bin', 'flutter'), '');

  const createChild = () => {
    const child = new EventEmitter();
    child.stdout = new PassThrough();
    child.stderr = new PassThrough();
    child.stdin = new PassThrough();
    child.exitCode = null;
    child.kill = () => {
      child.exitCode = 0;
      child.emit('close', 0);
      return true;
    };
    return child;
  };
  const runChild = createChild();
  const spawnCalls = [];
  let versionCheckCompleted = false;
  const androidDevService = {
    getSdkInfo: () => ({ sdkAvailable: true, sdkRoot, adbPath: path.join(sdkRoot, 'platform-tools', 'adb') }),
    listDevices: async () => [{
      serial: 'emulator-5554',
      state: 'device',
      bootCompleted: true,
    }],
  };
  const service = new FlutterDevService({
    flutterPath: sdkRoot,
    platform: 'linux',
    env: { PATH: '' },
    androidDevService,
    spawn: (executable, args) => {
      spawnCalls.push({ executable, args });
      if (args[0] === '--version') {
        const versionChild = createChild();
        queueMicrotask(() => {
          versionChild.stdout.write('Flutter 3.38.9\n');
          versionChild.stderr.write('Version check diagnostic\n');
          versionCheckCompleted = true;
          versionChild.exitCode = 0;
          versionChild.emit('close', 0);
        });
        return versionChild;
      }
      assert.equal(versionCheckCompleted, true, 'Flutter run started before executable verification completed');
      return runChild;
    },
  });
  const events = [];
  service.onEvent((event) => events.push(event));

  const result = await service.runProject({
    workspacePath: projectRoot,
    activeFilePath: path.join(projectRoot, 'apps', 'sample', 'lib', 'main.dart'),
    deviceId: 'emulator-5554',
  });
  assert.equal(result.projectRoot, path.join(projectRoot, 'apps', 'sample'));
  await new Promise((resolve) => setImmediate(resolve));
  assert.deepEqual(spawnCalls.map((call) => call.args), [
    ['--version'],
    ['run', '--machine', '-d', 'emulator-5554', '--debug'],
  ]);
  assert.ok(events.some((event) => event.command === 'flutter:version' && event.stream === 'stdout' && event.chunk.includes('Flutter 3.38.9')));
  assert.ok(events.some((event) => event.command === 'flutter:version' && event.stream === 'stderr' && event.chunk.includes('Version check diagnostic')));
  assert.equal(service.getRunStatus().status, 'starting');

  runChild.stdout.write(`${JSON.stringify({ event: 'app.started', params: { appId: 'application-id' } })}\n`);
  assert.equal(service.getRunStatus().status, 'running');
  assert.ok(events.some((event) => event.type === 'status' && event.status === 'running'));
  await service.stopRun();
});
