const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { EventEmitter } = require('node:events');
const test = require('node:test');
const {
  AndroidDevService,
  getDefaultSdkRoots,
  parseAvds,
  parseDeviceProfiles,
  parseDevices,
  parseSystemImages,
} = require('./androidDevService');

test('parseAvds returns the installed virtual-device names', () => {
  assert.deepEqual(
    parseAvds('Available Android Virtual Devices:\n---------\n Name: Pixel_API_35\n Device: pixel_6\n Name: Tablet_API_34\n'),
    ['Pixel_API_35', 'Tablet_API_34'],
  );
});

test('parseDeviceProfiles reads actual Android SDK profile IDs and names', () => {
  assert.deepEqual(parseDeviceProfiles([
    '---------',
    'id: 41 or "pixel_6"',
    '    Name: Pixel 6',
    '    OEM : Google',
    '---------',
    'id: 56 or "pixel_fold"',
    '    Name: Pixel Fold',
  ].join('\n')), [
    { id: 'pixel_6', name: 'Pixel 6' },
    { id: 'pixel_fold', name: 'Pixel Fold' },
  ]);
});

test('parseSystemImages returns only repository packages and checks installed SDK paths', async (t) => {
  const sdkRoot = await fs.promises.mkdtemp(path.join(os.tmpdir(), 'codesync-system-images-'));
  t.after(() => fs.promises.rm(sdkRoot, { recursive: true, force: true }));
  const installedPath = path.join(sdkRoot, 'system-images', 'android-36.1', 'google_apis_playstore', 'x86_64');
  await fs.promises.mkdir(installedPath, { recursive: true });
  const output = [
    'Installed Packages:',
    'system-images;android-36.1;google_apis_playstore;x86_64 | 4 | Google Play',
    'Available Packages:',
    'system-images;android-34;google_apis;x86_64 | 14 | Google APIs',
    'system-images;android-35;google_apis_playstore;x86_64 | 9 | Google Play',
    'system-images;android-36;google_apis;x86_64 | 7 | Google APIs',
    'system-images;android-36.1;google_apis_playstore;x86_64 | 4 | Google Play',
    'system-images;android-36;google_apis_playstore;x86_64 | 7 | Google Play',
    'system-images;android-36;android-tv;x86_64 | 3 | Android TV',
  ].join('\n');

  assert.deepEqual(parseSystemImages(output, sdkRoot), [
    {
      apiLevel: 34,
      androidVersion: 'Android 14',
      variant: 'google_apis',
      packageId: 'system-images;android-34;google_apis;x86_64',
      installed: false,
    },
    {
      apiLevel: 35,
      androidVersion: 'Android 15',
      variant: 'google_apis_playstore',
      packageId: 'system-images;android-35;google_apis_playstore;x86_64',
      installed: false,
    },
    {
      apiLevel: 36,
      androidVersion: 'Android 16',
      variant: 'google_apis',
      packageId: 'system-images;android-36;google_apis;x86_64',
      installed: false,
    },
    {
      apiLevel: 36,
      androidVersion: 'Android 16',
      variant: 'google_apis_playstore',
      packageId: 'system-images;android-36;google_apis_playstore;x86_64',
      installed: false,
    },
    {
      apiLevel: 36,
      androidVersion: 'Android 16',
      variant: 'google_apis_playstore',
      packageId: 'system-images;android-36.1;google_apis_playstore;x86_64',
      installed: true,
    },
  ]);
});

test('parseDevices preserves physical, virtual, unauthorized, and offline ADB states', () => {
  assert.deepEqual(
    parseDevices([
      'List of devices attached',
      'emulator-5554 device product:sdk_gphone64_x86_64 model:Pixel_8 transport_id:1',
      'R5CT12345 unauthorized usb:1-1',
      '192.168.1.12:5555 offline',
      '',
    ].join('\n')),
    [
      {
        serial: 'emulator-5554',
        state: 'device',
        kind: 'emulator',
        model: 'Pixel 8',
        product: 'sdk_gphone64_x86_64',
        transportId: '1',
        androidVersion: null,
        apiLevel: null,
        resolution: null,
        bootCompleted: false,
      },
      {
        serial: 'R5CT12345',
        state: 'unauthorized',
        kind: 'physical',
        model: 'R5CT12345',
        product: null,
        transportId: null,
        androidVersion: null,
        apiLevel: null,
        resolution: null,
        bootCompleted: false,
      },
      {
        serial: '192.168.1.12:5555',
        state: 'offline',
        kind: 'physical',
        model: '192.168.1.12:5555',
        product: null,
        transportId: null,
        androidVersion: null,
        apiLevel: null,
        resolution: null,
        bootCompleted: false,
      },
    ],
  );
});

test('default SDK search includes the platform environment and common SDK roots', () => {
  const roots = getDefaultSdkRoots(
    { ANDROID_HOME: 'D:\\Android\\sdk', LOCALAPPDATA: 'C:\\Users\\Tester\\AppData\\Local' },
    'C:\\Users\\Tester',
    'win32',
  );
  assert.ok(roots.includes('D:\\Android\\sdk'));
  assert.ok(roots.includes('C:\\Android\\Sdk'));
  assert.ok(roots.includes('C:\\Users\\Tester\\AppData\\Local\\Android\\Sdk'));
});

test('Windows SDK discovery and AVD launch use detected executables and GUI-safe boot options', async (t) => {
  const sdkRoot = await fs.promises.mkdtemp(path.join(os.tmpdir(), 'codesync-android-sdk-'));
  t.after(() => fs.promises.rm(sdkRoot, { recursive: true, force: true }));
  const adbPath = path.join(sdkRoot, 'platform-tools', 'adb.exe');
  const emulatorPath = path.join(sdkRoot, 'emulator', 'emulator.exe');
  await fs.promises.mkdir(path.dirname(adbPath), { recursive: true });
  await fs.promises.mkdir(path.dirname(emulatorPath), { recursive: true });
  await fs.promises.writeFile(adbPath, '');
  await fs.promises.writeFile(emulatorPath, '');

  const child = new EventEmitter();
  child.pid = 7812;
  child.exitCode = null;
  child.unref = () => {};
  const calls = [];
  let adbDeviceChecks = 0;
  const startedEvents = [];
  const service = new AndroidDevService({
    paths: { androidSdkPath: sdkRoot },
    platform: 'win32',
    env: {},
    bootTimeoutMs: 2000,
    execFile: async (executable, args) => {
      calls.push({ executable, args });
      if (args[0] === '-list-avds') return { stdout: 'Pixel_API_35\n' };
      if (args[0] === 'devices') {
        adbDeviceChecks += 1;
        return { stdout: adbDeviceChecks === 1
          ? 'List of devices attached\n'
          : 'List of devices attached\nemulator-5554 device product:sdk_gphone64_x86_64 model:Pixel_8\n' };
      }
      if (args.includes('emu')) return { stdout: 'Pixel_API_35\nOK\n' };
      if (args.at(-1) === 'sys.boot_completed') return { stdout: '1\n' };
      return { stdout: '' };
    },
    spawn: (executable, args, options) => {
      calls.push({ executable, args, options });
      return child;
    },
  });
  service.on('emulatorStarted', (event) => startedEvents.push(event));

  assert.equal(service.getSdkInfo().sdkAvailable, true);
  assert.deepEqual(await service.listAvds(), ['Pixel_API_35']);
  assert.deepEqual(await service.startEmulator('Pixel_API_35'), {
    avdName: 'Pixel_API_35',
    pid: 7812,
    serial: 'emulator-5554',
  });
  const emulatorLaunch = calls.find((call) => call.executable === emulatorPath && call.args[0] === '-avd');
  assert.ok(emulatorLaunch);
  assert.ok(emulatorLaunch.args.includes('-no-snapshot-load'));
  assert.equal(emulatorLaunch.options.windowsHide, false);
  assert.equal(emulatorLaunch.options.env.ANDROID_HOME, sdkRoot);
  assert.equal(emulatorLaunch.options.env.ANDROID_SDK_ROOT, sdkRoot);
  assert.equal(service.getEmulatorPid('Pixel_API_35'), 7812);
  assert.deepEqual(startedEvents, [{ avdName: 'Pixel_API_35', pid: 7812 }]);
});

test('emulator launch errors are reported immediately instead of waiting for boot timeout', async (t) => {
  const sdkRoot = await fs.promises.mkdtemp(path.join(os.tmpdir(), 'codesync-android-spawn-error-'));
  t.after(() => fs.promises.rm(sdkRoot, { recursive: true, force: true }));
  const emulatorPath = path.join(sdkRoot, 'emulator', 'emulator');
  const adbPath = path.join(sdkRoot, 'platform-tools', 'adb');
  await fs.promises.mkdir(path.dirname(emulatorPath), { recursive: true });
  await fs.promises.mkdir(path.dirname(adbPath), { recursive: true });
  await fs.promises.writeFile(emulatorPath, '');
  await fs.promises.writeFile(adbPath, '');

  const child = new EventEmitter();
  child.pid = 7813;
  child.exitCode = null;
  child.unref = () => {};
  const service = new AndroidDevService({
    paths: { androidSdkPath: sdkRoot },
    platform: 'linux',
    env: {},
    bootTimeoutMs: 60000,
    execFile: async (_executable, args) => {
      if (args[0] === '-list-avds') return { stdout: 'Pixel_API_35\n' };
      return { stdout: 'List of devices attached\n' };
    },
    spawn: () => {
      queueMicrotask(() => child.emit('error', new Error('spawn EACCES')));
      return child;
    },
  });

  await assert.rejects(service.startEmulator('Pixel_API_35'), /Unable to launch.*spawn EACCES/);
});

test('Windows service shutdown asks ADB to stop the emulator before force-killing its process', async (t) => {
  const sdkRoot = await fs.promises.mkdtemp(path.join(os.tmpdir(), 'codesync-android-close-'));
  t.after(() => fs.promises.rm(sdkRoot, { recursive: true, force: true }));
  const adbPath = path.join(sdkRoot, 'platform-tools', 'adb.exe');
  await fs.promises.mkdir(path.dirname(adbPath), { recursive: true });
  await fs.promises.writeFile(adbPath, '');

  const child = new EventEmitter();
  child.pid = 7814;
  child.exitCode = null;
  const calls = [];
  const service = new AndroidDevService({
    paths: { androidSdkPath: sdkRoot },
    platform: 'win32',
    env: {},
    execFile: async (executable, args) => {
      calls.push({ executable, args });
      if (args[0] === 'devices') return { stdout: 'List of devices attached\nemulator-5554 device\n' };
      if (args.includes('emu') && args.at(-1) === 'kill') {
        child.exitCode = 0;
        child.emit('exit', 0);
        return { stdout: 'OK\n' };
      }
      if (args.includes('emu')) return { stdout: 'Pixel_API_35\nOK\n' };
      if (args.at(-1) === 'sys.boot_completed') return { stdout: '1\n' };
      throw new Error(`Unexpected command: ${args.join(' ')}`);
    },
  });
  service.children.set('Pixel_API_35', child);

  await service.close();

  assert.ok(calls.some(({ args }) => args.includes('emu') && args.at(-1) === 'kill'));
  assert.ok(calls.every(({ executable }) => executable !== 'taskkill.exe'));
});

test('physical-device navigation, rotation, and screenshots use validated ADB arguments', async (t) => {
  const sdkRoot = await fs.promises.mkdtemp(path.join(os.tmpdir(), 'codesync-android-controls-'));
  t.after(() => fs.promises.rm(sdkRoot, { recursive: true, force: true }));
  const adbPath = path.join(sdkRoot, 'platform-tools', 'adb.exe');
  await fs.promises.mkdir(path.dirname(adbPath), { recursive: true });
  await fs.promises.writeFile(adbPath, '');
  const png = Buffer.from('89504e470d0a1a0a', 'hex');
  const calls = [];
  const service = new AndroidDevService({
    paths: { androidSdkPath: sdkRoot },
    platform: 'win32',
    env: {},
    execFile: async (executable, args, options) => {
      calls.push({ executable, args, options });
      if (args[0] === 'devices') return { stdout: 'List of devices attached\nPHONE123 device model:Pixel_8\n' };
      if (args[2] === 'shell' && args[3] === 'getprop') {
        return { stdout: '[ro.product.model]: [Pixel 8]\n[sys.boot_completed]: [1]\n[ro.build.version.release]: [15]\n' };
      }
      if (args[2] === 'shell' && args[3] === 'wm') return { stdout: 'Physical size: 1080x2400\n' };
      if (args[2] === 'shell' && args[3] === 'settings') return { stdout: '1\n' };
      if (args[2] === 'shell' && args[3] === 'cmd') return { stdout: '' };
      if (args.includes('exec-out')) return { stdout: png };
      return { stdout: '' };
    },
  });

  assert.equal(await service.sendKeyEvent('PHONE123', 'back'), true);
  assert.ok(calls.some((call) => call.args.join(' ') === '-s PHONE123 shell input keyevent 4'));
  assert.equal(await service.rotateDevice('PHONE123'), 2);
  assert.ok(calls.some((call) => call.args.join(' ') === '-s PHONE123 shell cmd window user-rotation lock 2'));
  assert.deepEqual(await service.captureScreenshot('PHONE123'), png);
  const screenshotCall = calls.find((call) => call.args.includes('exec-out'));
  assert.deepEqual(screenshotCall.args, ['-s', 'PHONE123', 'exec-out', 'screencap', '-p']);
  assert.equal(screenshotCall.options.encoding, 'buffer');
});

test('stopping Logcat cancels a pending package-filtered startup', async (t) => {
  const sdkRoot = await fs.promises.mkdtemp(path.join(os.tmpdir(), 'codesync-logcat-'));
  t.after(() => fs.promises.rm(sdkRoot, { recursive: true, force: true }));
  const adbPath = path.join(sdkRoot, 'platform-tools', 'adb');
  await fs.promises.mkdir(path.dirname(adbPath), { recursive: true });
  await fs.promises.writeFile(adbPath, '');

  let resolvePidLookup;
  const pidLookup = new Promise((resolve) => { resolvePidLookup = resolve; });
  const calls = [];
  let spawnCount = 0;
  const service = new AndroidDevService({
    paths: { androidSdkPath: sdkRoot },
    platform: 'linux',
    env: {},
    execFile: (executable, args) => {
      calls.push(args);
      return pidLookup;
    },
    spawn: () => { spawnCount += 1; throw new Error('Logcat must not start after Stop.'); },
  });

  const start = service.startLogcat('PHONE123', 'com.example.app');
  assert.deepEqual(calls, [['-s', 'PHONE123', 'shell', 'pidof', 'com.example.app']]);
  assert.equal(service.stopLogcat('PHONE123'), false);
  resolvePidLookup({ stdout: '1234\n' });
  assert.deepEqual(await start, { serial: 'PHONE123', started: false });
  assert.equal(spawnCount, 0);
});

test('AVD creation uses a real SDK profile and installed API 36 Google Play image', async (t) => {
  const sdkRoot = await fs.promises.mkdtemp(path.join(os.tmpdir(), 'codesync-avd-manager-'));
  t.after(() => fs.promises.rm(sdkRoot, { recursive: true, force: true }));
  const tools = path.join(sdkRoot, 'cmdline-tools', 'latest', 'bin');
  const image = path.join(sdkRoot, 'system-images', 'android-36.1', 'google_apis_playstore', 'x86_64');
  const emulatorDirectory = path.join(sdkRoot, 'emulator');
  await fs.promises.mkdir(tools, { recursive: true });
  await fs.promises.mkdir(image, { recursive: true });
  await fs.promises.mkdir(emulatorDirectory, { recursive: true });
  const avdManagerPath = path.join(tools, 'avdmanager.bat');
  const sdkManagerPath = path.join(tools, 'sdkmanager.bat');
  await fs.promises.writeFile(path.join(emulatorDirectory, 'emulator.exe'), '');
  await fs.promises.writeFile(avdManagerPath, '');
  await fs.promises.writeFile(sdkManagerPath, '');
  const calls = [];
  const service = new AndroidDevService({
    paths: { androidSdkPath: sdkRoot },
    platform: 'win32',
    env: { SystemRoot: 'C:\\Windows' },
    execFile: async (executable, args) => {
      calls.push({ executable, args });
      if (args.at(-2) === 'list' && args.at(-1) === 'device') {
        return { stdout: 'id: 47 or "pixel_8"\n    Name: Pixel 8\n' };
      }
      if (args.includes('--list')) {
        return { stdout: [
          'Installed Packages:',
          'system-images;android-36.1;google_apis_playstore;x86_64 | 4 | Google Play',
          'Available Packages:',
          'system-images;android-34;google_apis;x86_64 | 14 | Google APIs',
          'system-images;android-35;google_apis;x86_64 | 9 | Google APIs',
          'system-images;android-36;google_apis;x86_64 | 7 | Google APIs',
        ].join('\n') };
      }
      if (args.includes('-list-avds')) return { stdout: '' };
      return { stdout: 'AVD created successfully.\n' };
    },
  });

  assert.deepEqual(await service.listDeviceProfiles(), [{ id: 'pixel_8', name: 'Pixel 8' }]);
  const images = await service.listSystemImages();
  assert.ok(images.some((item) =>
    item.packageId === 'system-images;android-36.1;google_apis_playstore;x86_64' &&
    item.androidVersion === 'Android 16' &&
    item.installed,
  ));
  assert.deepEqual(await service.createAvd({
    name: 'Codesync_Pixel8_Test',
    profileId: 'pixel_8',
    packageId: 'system-images;android-36.1;google_apis_playstore;x86_64',
  }), {
    name: 'Codesync_Pixel8_Test',
    packageId: 'system-images;android-36.1;google_apis_playstore;x86_64',
    profileId: 'pixel_8',
  });
  const createCall = calls.find(({ args }) => args.includes('create'));
  assert.equal(createCall.executable, 'C:\\Windows\\System32\\cmd.exe');
  assert.deepEqual(createCall.args.slice(createCall.args.indexOf('create')), [
    'create',
    'avd',
    '--name',
    'Codesync_Pixel8_Test',
    '--package',
    'system-images;android-36.1;google_apis_playstore;x86_64',
    '--device',
    'pixel_8',
  ]);
});

test('SDK image download streams progress and waits for explicit license acceptance', async (t) => {
  const sdkRoot = await fs.promises.mkdtemp(path.join(os.tmpdir(), 'codesync-sdk-install-'));
  t.after(() => fs.promises.rm(sdkRoot, { recursive: true, force: true }));
  const tools = path.join(sdkRoot, 'cmdline-tools', 'latest', 'bin');
  await fs.promises.mkdir(tools, { recursive: true });
  const sdkManagerPath = path.join(tools, 'sdkmanager.bat');
  await fs.promises.writeFile(sdkManagerPath, '');
  const child = new EventEmitter();
  child.stdout = new EventEmitter();
  child.stderr = new EventEmitter();
  const input = [];
  child.stdin = { writable: true, write: (value) => input.push(value) };
  let spawnArgs;
  const service = new AndroidDevService({
    paths: { androidSdkPath: sdkRoot },
    platform: 'win32',
    env: { SystemRoot: 'C:\\Windows' },
    spawn: (executable, args) => { spawnArgs = { executable, args }; return child; },
  });

  test('system image discovery invokes Windows sdkmanager --list and reports its errors', async (t) => {
    const sdkRoot = await fs.promises.mkdtemp(path.join(os.tmpdir(), 'codesync-sdkmanager-list-'));
    t.after(() => fs.promises.rm(sdkRoot, { recursive: true, force: true }));
    const tools = path.join(sdkRoot, 'cmdline-tools', 'latest', 'bin');
    await fs.promises.mkdir(tools, { recursive: true });
    const sdkManagerPath = path.join(tools, 'sdkmanager.bat');
    await fs.promises.writeFile(sdkManagerPath, '');
    const imagePath = path.join(sdkRoot, 'system-images', 'android-36.1', 'google_apis_playstore', 'x86_64');
    await fs.promises.mkdir(imagePath, { recursive: true });
    const calls = [];
    const service = new AndroidDevService({
      paths: { androidSdkPath: sdkRoot },
      platform: 'win32',
      env: { SystemRoot: 'C:\\Windows', PATH: 'C:\\Windows\\System32' },
      execFile: async (executable, args, options) => {
        calls.push({ executable, args, options });
        return {
          stdout: [
            'Installed Packages:',
            'system-images;android-36.1;google_apis_playstore;x86_64 | 4 | Google Play',
            'Available Packages:',
            'system-images;android-34;google_apis;x86_64 | 14 | Google APIs',
            'system-images;android-35;google_apis_playstore;x86_64 | 9 | Google Play',
            'system-images;android-36;google_apis;x86_64 | 7 | Google APIs',
          ].join('\n'),
        };
      },
    });

    const images = await service.listSystemImages();
    assert.deepEqual(calls[0].args, ['/d', '/c', 'call', sdkManagerPath, '--list']);
    assert.equal(calls[0].executable, 'C:\\Windows\\System32\\cmd.exe');
    assert.equal(calls[0].options.timeout, 90000);
    assert.equal(calls[0].options.env.ANDROID_SDK_ROOT, sdkRoot);
    assert.deepEqual(images.map((image) => image.packageId), [
      'system-images;android-34;google_apis;x86_64',
      'system-images;android-35;google_apis_playstore;x86_64',
      'system-images;android-36;google_apis;x86_64',
      'system-images;android-36.1;google_apis_playstore;x86_64',
    ]);
    assert.equal(images.find((image) => image.apiLevel === 36 && image.variant === 'google_apis_playstore').installed, true);

    service.execFile = async () => { throw Object.assign(new Error('sdkmanager unavailable'), { stderr: 'Repository access denied' }); };
    await assert.rejects(service.listSystemImages(), /sdkmanager\.bat.*Repository access denied/);
  });
  const events = [];
  service.on('sdkInstall', (event) => events.push(event));
  const install = service.installSystemImage('system-images;android-35;google_apis;x86_64');
  assert.equal(spawnArgs.args.at(-2), '--install');
  assert.equal(spawnArgs.args.at(-1), 'system-images;android-35;google_apis;x86_64');
  assert.ok(spawnArgs.args.some((argument) => argument === `--sdk_root=${sdkRoot}`));
  child.stdout.emit('data', Buffer.from('Accept this license? (y/n)'));
  assert.ok(events.some((event) => event.type === 'license-required'));
  assert.equal(service.respondToSdkInstall('system-images;android-35;google_apis;x86_64', true), true);
  assert.deepEqual(input, ['y\n']);
  await fs.promises.mkdir(path.join(
    sdkRoot,
    'system-images',
    'android-35',
    'google_apis',
    'x86_64',
  ), { recursive: true });
  child.emit('exit', 0);
  assert.deepEqual(await install, {
    packageId: 'system-images;android-35;google_apis;x86_64',
    installed: true,
  });
});
