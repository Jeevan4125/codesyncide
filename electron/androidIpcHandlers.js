const registeredIpcMainInstances = new WeakSet();

function registerAndroidIpcHandlers({
  ipcMain,
  androidDevService,
  getAndroidCallerWindow,
  getAndroidSdkInfo,
  store,
  dialog,
  logcatWindows,
  sdkInstallWindows,
}) {
  if (registeredIpcMainInstances.has(ipcMain)) return false;

  const handlers = {
    'android:get-sdk-info': (event) => {
      getAndroidCallerWindow(event);
      return getAndroidSdkInfo();
    },
    'android:set-paths': (event, paths) => {
      getAndroidCallerWindow(event);
      androidDevService.setPaths(paths);
      store.set('androidToolPaths', androidDevService.paths);
      return getAndroidSdkInfo();
    },
    'android:pick-sdk-root': async (event) => {
      const win = getAndroidCallerWindow(event);
      const result = await dialog.showOpenDialog(win, { properties: ['openDirectory'] });
      if (result.canceled || result.filePaths.length === 0) return null;
      androidDevService.setPaths({
        ...androidDevService.paths,
        androidSdkPath: result.filePaths[0],
      });
      store.set('androidToolPaths', androidDevService.paths);
      return getAndroidSdkInfo();
    },
    'android:list-avds': (event, forceRefresh) => {
      getAndroidCallerWindow(event);
      return androidDevService.listAvds(Boolean(forceRefresh));
    },
    'android:list-device-profiles': (event) => {
      getAndroidCallerWindow(event);
      return androidDevService.listDeviceProfiles();
    },
    'android:list-system-images': async (event) => {
      getAndroidCallerWindow(event);
      try {
        return await androidDevService.listSystemImages();
      } catch (error) {
        console.error('[Android SDK] Failed to load system images:', error);
        throw error;
      }
    },
    'android:install-system-image': (event, packageId) => {
      getAndroidCallerWindow(event);
      sdkInstallWindows.set(packageId, event.sender);
      return androidDevService.installSystemImage(packageId).catch((error) => {
        sdkInstallWindows.delete(packageId);
        throw error;
      });
    },
    'android:sdk-install-input': (event, packageId, accepted) => {
      getAndroidCallerWindow(event);
      if (sdkInstallWindows.get(packageId) !== event.sender) {
        throw new Error('SDK installation does not belong to this window.');
      }
      return androidDevService.respondToSdkInstall(packageId, accepted);
    },
    'android:create-avd': (event, options) => {
      getAndroidCallerWindow(event);
      return androidDevService.createAvd(options);
    },
    'android:delete-avd': (event, name) => {
      getAndroidCallerWindow(event);
      return androidDevService.deleteAvd(name);
    },
    'android:rename-avd': (event, name, newName) => {
      getAndroidCallerWindow(event);
      return androidDevService.renameAvd(name, newName);
    },
    'android:list-devices': (event) => {
      getAndroidCallerWindow(event);
      return androidDevService.listDevices();
    },
    'android:start-emulator': (event, avdName) => {
      getAndroidCallerWindow(event);
      return androidDevService.startEmulator(avdName);
    },
    'android:stop-emulator': (event, serial) => {
      getAndroidCallerWindow(event);
      return androidDevService.stopEmulator(serial);
    },
    'android:restart-emulator': (event, serial, avdName) => {
      getAndroidCallerWindow(event);
      return androidDevService.restartEmulator(serial, avdName);
    },
    'android:start-logcat': async (event, serial, packageName) => {
      getAndroidCallerWindow(event);
      logcatWindows.set(serial, event.sender);
      try {
        return await androidDevService.startLogcat(serial, packageName);
      } catch (error) {
        logcatWindows.delete(serial);
        throw error;
      }
    },
    'android:stop-logcat': (event, serial) => {
      getAndroidCallerWindow(event);
      if (logcatWindows.get(serial) !== event.sender) {
        throw new Error('Logcat session does not belong to this window.');
      }
      logcatWindows.delete(serial);
      return androidDevService.stopLogcat(serial);
    },
    'android:navigate-device': (event, serial, action) => {
      getAndroidCallerWindow(event);
      return androidDevService.sendKeyEvent(serial, action);
    },
    'android:rotate-device': (event, serial) => {
      getAndroidCallerWindow(event);
      return androidDevService.rotateDevice(serial);
    },
  };

  for (const [channel, handler] of Object.entries(handlers)) {
    ipcMain.handle(channel, handler);
  }
  registeredIpcMainInstances.add(ipcMain);
  console.log(`[Android IPC] Registered ${Object.keys(handlers).length} handlers before renderer load.`);
  return true;
}

module.exports = { registerAndroidIpcHandlers };
