const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const Module = require('node:module');
const path = require('node:path');
const esbuild = require('esbuild');

const sourcePath = path.join(__dirname, '..', 'src', 'renderer', 'components', 'ide', 'InlineDiagnostics.ts');

function loadInlineDiagnostics(settings = { enabled: true }) {
  const source = fs.readFileSync(sourcePath, 'utf8');
  const compiled = esbuild.transformSync(source, {
    loader: 'ts',
    format: 'cjs',
    target: 'node22',
  }).code;
  const loadedModule = new Module(sourcePath, module);
  loadedModule.filename = sourcePath;
  loadedModule.paths = Module._nodeModulePaths(path.dirname(sourcePath));
  const originalLoad = Module._load;
  Module._load = function load(request, parent, isMain) {
    if (parent?.filename === sourcePath && request === '../../modules/settings') {
      return {
        SettingsStore: {
          get: () => settings.enabled,
          subscribe: (listener) => {
            settings.listener = listener;
            return () => { settings.listener = null; };
          },
        },
      };
    }
    return originalLoad.call(this, request, parent, isMain);
  };
  try {
    loadedModule._compile(compiled, sourcePath);
  } finally {
    Module._load = originalLoad;
  }
  return loadedModule.exports;
}

const monaco = {
  MarkerSeverity: { Hint: 1, Info: 2, Warning: 4, Error: 8 },
  editor: {
    TrackedRangeStickiness: { NeverGrowsWhenTypingAtEdges: 1 },
    InjectedTextCursorStops: { None: 3 },
    EditorOption: { hover: 'hover' },
  },
};

function createModel(lineCount = 5, maxColumn = 120) {
  return {
    uri: { toString: () => 'file:///workspace/styles.css' },
    originalText: 'unchanged source',
    getLineCount: () => lineCount,
    getLineMaxColumn: () => maxColumn,
    validateRange(range) {
      const startLineNumber = Math.max(1, Math.min(lineCount, range.startLineNumber));
      const endLineNumber = Math.max(startLineNumber, Math.min(lineCount, range.endLineNumber));
      const startColumn = Math.max(1, Math.min(maxColumn, range.startColumn));
      const endColumn = Math.max(startColumn, Math.min(maxColumn, range.endColumn));
      return { startLineNumber, startColumn, endLineNumber, endColumn };
    },
  };
}

function createMarker({
  message,
  startLineNumber = 1,
  startColumn = 1,
  endLineNumber = startLineNumber,
  endColumn = startColumn,
  severity = monaco.MarkerSeverity.Error,
  source = 'css',
  code = 'test',
} = {}) {
  return {
    message,
    startLineNumber,
    startColumn,
    endLineNumber,
    endColumn,
    severity,
    source,
    code,
  };
}

test('inline diagnostic messages are anchored at line end and preserve source text', () => {
  const { createInlineDiagnosticDecorations } = loadInlineDiagnostics();
  const model = createModel();
  const decoration = createInlineDiagnosticDecorations([
    createMarker({
      message: 'Unexpected token',
      startLineNumber: 2,
      startColumn: 14,
      endLineNumber: 2,
      endColumn: 18,
    }),
  ], model, monaco)[0];

  assert.deepEqual(decoration.range, {
    startLineNumber: 2,
    startColumn: 120,
    endLineNumber: 2,
    endColumn: 120,
  });
  assert.match(decoration.options.after.content, /Unexpected token/);
  assert.equal(decoration.options.hoverMessage, undefined);
  assert.equal(decoration.options.showIfCollapsed, true);
  assert.equal(model.originalText, 'unchanged source');
});

test('multiline diagnostic indicators are anchored at the end of their final line', () => {
  const { createInlineDiagnosticDecorations } = loadInlineDiagnostics();
  const decoration = createInlineDiagnosticDecorations([
    createMarker({
      message: 'A multiline issue',
      startLineNumber: 1,
      startColumn: 3,
      endLineNumber: 3,
      endColumn: 7,
    }),
  ], createModel(5, 120), monaco)[0];

  assert.deepEqual(decoration.range, {
    startLineNumber: 3,
    startColumn: 120,
    endLineNumber: 3,
    endColumn: 120,
  });
});

test('multiple same-line diagnostics are deduplicated, ordered, severity-styled, and long text is truncated inline', () => {
  const { createInlineDiagnosticDecorations } = loadInlineDiagnostics();
  const model = createModel();
  const warning = createMarker({
    message: 'A warning',
    startColumn: 6,
    endColumn: 9,
    severity: monaco.MarkerSeverity.Warning,
  });
  const error = createMarker({
    message: 'E'.repeat(240),
    startColumn: 16,
    endColumn: 20,
    severity: monaco.MarkerSeverity.Error,
    source: 'css-worker',
  });
  const decorations = createInlineDiagnosticDecorations([error, warning, warning], model, monaco);

  assert.equal(decorations.length, 2);
  assert.equal(decorations[0].range.endColumn, 120);
  assert.match(decorations[0].options.after.inlineClassName, /warning/);
  assert.equal(decorations[1].range.endColumn, 120);
  assert.match(decorations[1].options.after.inlineClassName, /error/);
  assert.match(decorations[1].options.after.content, /…$/);
  assert.equal(decorations[1].options.hoverMessage, undefined);
  assert.ok(decorations[1].options.after.content.includes('E'.repeat(20)));
});

test('empty-line marker positions are clamped to a valid source location', () => {
  const { createInlineDiagnosticDecorations } = loadInlineDiagnostics();
  const decorations = createInlineDiagnosticDecorations([
    createMarker({
      message: 'Empty line issue',
      startLineNumber: 99,
      startColumn: 500,
      endLineNumber: 99,
      endColumn: 500,
      severity: monaco.MarkerSeverity.Hint,
    }),
  ], createModel(3, 1), monaco);

  assert.deepEqual(decorations[0].range, {
    startLineNumber: 3,
    startColumn: 1,
    endLineNumber: 3,
    endColumn: 1,
  });
  assert.match(decorations[0].options.after.inlineClassName, /hint/);
});

test('inline decorations update and clear on marker, model, and setting changes', () => {
  const settings = { enabled: true };
  const { attachInlineDiagnostics } = loadInlineDiagnostics(settings);
  let currentModel = createModel();
  let markers = [createMarker({ message: 'Still present' })];
  let markerListener;
  let modelListener;
  let disposeListener;
  let decorationState = [];
  let clearCount = 0;
  const hoverUpdates = [];
  const collection = {
    set(next) { decorationState = next; },
    clear() { decorationState = []; clearCount += 1; },
  };
  const editor = {
    getModel: () => currentModel,
    getOption: () => ({ enabled: 'on', delay: 300 }),
    updateOptions: (options) => hoverUpdates.push(options),
    createDecorationsCollection: () => collection,
    onDidChangeModel(listener) {
      modelListener = listener;
      return { dispose() {} };
    },
    onDidDispose(listener) {
      disposeListener = listener;
      return { dispose() {} };
    },
  };
  const monacoApi = {
    ...monaco,
    editor: {
      ...monaco.editor,
      getModelMarkers: () => markers,
      onDidChangeMarkers(listener) {
        markerListener = listener;
        return { dispose() {} };
      },
    },
  };
  const cleanup = attachInlineDiagnostics(editor, monacoApi);

  assert.equal(decorationState.length, 1);
  assert.deepEqual(hoverUpdates[0], { hover: { enabled: 'onKeyboardModifier' } });
  settings.enabled = false;
  settings.listener();
  assert.equal(decorationState.length, 0);
  assert.deepEqual(hoverUpdates[1], { hover: { enabled: 'on' } });
  settings.enabled = true;
  settings.listener();
  assert.equal(decorationState.length, 1);
  assert.deepEqual(hoverUpdates[2], { hover: { enabled: 'onKeyboardModifier' } });

  markers = [];
  markerListener([currentModel.uri]);
  assert.equal(decorationState.length, 0);
  assert.deepEqual(hoverUpdates[3], { hover: { enabled: 'on' } });

  currentModel = createModel();
  markers = [createMarker({ message: 'New tab diagnostic' })];
  modelListener();
  assert.equal(decorationState.length, 1);
  assert.deepEqual(hoverUpdates[4], { hover: { enabled: 'onKeyboardModifier' } });

  markers = [];
  markerListener([currentModel.uri]);
  assert.equal(decorationState.length, 0);
  disposeListener();
  cleanup();
  assert.equal(decorationState.length, 0);
  assert.ok(clearCount > 0);
});

test('Tailwind directives are enabled only when the workspace config uses Tailwind', async () => {
  const { configureProjectCssDiagnostics } = loadInlineDiagnostics();
  const originalWindow = global.window;
  const values = new Map([
    ['C:\\workspace\\package.json', JSON.stringify({
      devDependencies: { tailwindcss: '^3.4.3' },
    })],
    ['C:\\workspace\\postcss.config.js', 'export default { plugins: { tailwindcss: {} } };'],
  ]);
  global.window = {
    electronAPI: {
      async readFile(filePath) {
        const content = values.get(filePath);
        return content === undefined ? { success: false } : { success: true, content };
      },
    },
  };
  const makeDefaults = () => ({
    options: { validate: true, lint: { unknownProperties: 'warning' }, data: { dataProviders: {} } },
    setOptions(options) { this.options = options; },
  });
  const cssDefaults = makeDefaults();
  const scssDefaults = makeDefaults();
  try {
    await configureProjectCssDiagnostics({
      css: { cssDefaults, scssDefaults },
    }, 'C:\\workspace');
    const directives = cssDefaults.options.data.dataProviders['c2x-project-tailwind'].atDirectives;
    assert.deepEqual(directives.map(({ name }) => name), [
      '@tailwind',
      '@apply',
      '@layer',
      '@variants',
      '@responsive',
      '@screen',
      '@config',
    ]);
    assert.equal(scssDefaults.options.validate, true);
    assert.equal(cssDefaults.options.lint.unknownProperties, 'warning');

    values.set('C:\\workspace\\package.json', JSON.stringify({ devDependencies: { postcss: '^8.0.0' } }));
    await configureProjectCssDiagnostics({
      css: { cssDefaults, scssDefaults },
    }, 'C:\\workspace');
    assert.equal(cssDefaults.options.data.dataProviders['c2x-project-tailwind'], undefined);
  } finally {
    if (originalWindow === undefined) delete global.window;
    else global.window = originalWindow;
  }
});
