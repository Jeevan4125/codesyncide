import assert from "node:assert/strict";
import test from "node:test";
import { createServer } from "vite";

test("user settings sync across windows without rebroadcasting remote updates", async () => {
  const previousWindow = globalThis.window;
  const broadcasts = [];
  let receiveSettings;
  const vite = await createServer({
    configFile: false,
    root: process.cwd(),
    server: { middlewareMode: true },
    appType: "custom",
  });

  globalThis.window = {
    localStorage: {
      getItem: () => null,
      setItem: () => {},
    },
    electronAPI: {
      getStore: async () => null,
      setStore: async () => {},
      broadcastSettings: (settings) => broadcasts.push({ ...settings }),
      onSettingsSync: (callback) => {
        receiveSettings = callback;
        return () => {};
      },
    },
  };

  try {
    const { SettingsStore } = await vite.ssrLoadModule(
      "/src/renderer/modules/settings/store/SettingsStore.ts",
    );
    await new Promise((resolve) => setImmediate(resolve));

    SettingsStore.set("editor.fontSize", 18);
    assert.equal(broadcasts.at(-1)["editor.fontSize"], 18);

    const broadcastCount = broadcasts.length;
    receiveSettings({
      ...SettingsStore.getAllUser(),
      "editor.fontSize": 22,
    });

    assert.equal(SettingsStore.get("editor.fontSize"), 22);
    assert.equal(broadcasts.length, broadcastCount);

    assert.equal(SettingsStore.syncToOpenWindows(), true);
    assert.equal(broadcasts.at(-1)["editor.fontSize"], 22);
  } finally {
    if (previousWindow === undefined) {
      delete globalThis.window;
    } else {
      globalThis.window = previousWindow;
    }
    await vite.close();
  }
});
