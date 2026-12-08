const assert = require("node:assert/strict");
const test = require("node:test");

test("normalizes menu shortcut labels to keydown registry bindings", async () => {
  const { normalizeKeybinding } = await import(
    "../src/renderer/modules/keyboard-shortcuts/services/ShortcutResolver.ts"
  );
  const cases = [
    ["Ctrl+Shift+P", "ctrl+shift+p"],
    ["Ctrl+K Ctrl+O", "ctrl+k ctrl+o"],
    ["Ctrl+Shift+5", "ctrl+shift+5"],
    ["Shift+Alt+→", "shift+alt+arrowright"],
    ["Alt+Left", "alt+left"],
    ["Ctrl+,", "ctrl+,"],
    ["Ctrl+`", "ctrl+`"],
    ["F12", "f12"],
    ["Delete", "delete"],
  ];

  for (const [label, expected] of cases) {
    assert.equal(normalizeKeybinding(label), expected, label);
  }
});

test("rejects malformed or unsupported modifier labels", async () => {
  const { normalizeKeybinding } = await import(
    "../src/renderer/modules/keyboard-shortcuts/services/ShortcutResolver.ts"
  );
  assert.equal(normalizeKeybinding("Ctrl+Shift+Alt+"), null);
  assert.equal(normalizeKeybinding("Ctrl+Alt+Windows+N"), null);
  assert.equal(normalizeKeybinding(""), null);
});

test("normalizes physical keys and OS modifier events consistently", async () => {
  const { normalizeKeyEvent } = await import(
    "../src/renderer/modules/keyboard-shortcuts/services/ShortcutResolver.ts"
  );
  const event = (key, code, modifiers = {}) => ({
    key,
    code,
    ctrlKey: false,
    metaKey: false,
    shiftKey: false,
    altKey: false,
    ...modifiers,
  });

  assert.equal(
    normalizeKeyEvent(event("%", "Digit5", { ctrlKey: true, shiftKey: true })),
    "ctrl+shift+5",
  );
  assert.equal(
    normalizeKeyEvent(event("ArrowRight", "ArrowRight", { metaKey: true, altKey: true })),
    "ctrl+alt+arrowright",
  );
});

test("formats chord sequences consistently for menu and shortcut labels", async () => {
  const { formatKeybinding } = await import(
    "../src/renderer/modules/keyboard-shortcuts/services/ShortcutResolver.ts"
  );
  assert.equal(formatKeybinding("ctrl+k ctrl+s"), "Ctrl+K Ctrl+S");
  assert.equal(formatKeybinding("shift+alt+arrowright"), "Shift+Alt+Right");
});

test("shortcut contexts honor boolean logic and fail closed for unknown keys", async () => {
  const { matchesShortcutContext } = await import(
    "../src/renderer/modules/keyboard-shortcuts/services/ShortcutContextResolver.ts"
  );
  assert.equal(matchesShortcutContext("sidebarVisible", null, true), true);
  assert.equal(matchesShortcutContext("sidebarVisible && terminalFocus", null, true), false);
  assert.equal(matchesShortcutContext("!editorReadonly", null), true);
  assert.equal(matchesShortcutContext("unknownContext", null), false);
  assert.equal(matchesShortcutContext("!unknownContext", null), false);
  assert.equal(
    matchesShortcutContext("unknownContext || sidebarVisible", null, true),
    true,
  );
});

test("conflict detection ignores mutually exclusive shortcut contexts", async () => {
  const { areShortcutContextsCompatible } = await import(
    "../src/renderer/modules/keyboard-shortcuts/services/ShortcutContextResolver.ts"
  );
  assert.equal(areShortcutContextsCompatible("debuggerFocus", "!debuggerFocus"), false);
  assert.equal(areShortcutContextsCompatible("activeEditor == 'browser'", "activeEditor == 'workbench'"), false);
  assert.equal(areShortcutContextsCompatible("editorTextFocus", "terminalFocus"), true);
  assert.equal(areShortcutContextsCompatible(undefined, "terminalFocus"), true);
});
