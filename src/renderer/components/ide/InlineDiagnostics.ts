import type * as monacoEditor from "monaco-editor";
import { SettingsStore } from "../../modules/settings";

type InlineDiagnosticEditor = monacoEditor.editor.IStandaloneCodeEditor;
type MonacoApi = typeof monacoEditor;
type Marker = monacoEditor.editor.IMarker;

const MAX_INLINE_DIAGNOSTICS = 100;
const MAX_INLINE_MESSAGE_LENGTH = 180;
const TAILWIND_DATA_PROVIDER_ID = "c2x-project-tailwind";

const TAILWIND_V3_DIRECTIVES = [
  "@tailwind",
  "@apply",
  "@layer",
  "@variants",
  "@responsive",
  "@screen",
  "@config",
];

const TAILWIND_V4_DIRECTIVES = [
  "@apply",
  "@layer",
  "@config",
  "@source",
  "@theme",
  "@utility",
  "@variant",
  "@custom-variant",
  "@plugin",
  "@reference",
];

function normalizeMessage(message: string): string {
  return message.replace(/\s+/g, " ").trim();
}

function getSeverityClass(marker: Marker, monaco: MonacoApi): string {
  if (marker.severity === monaco.MarkerSeverity.Error) return "error";
  if (marker.severity === monaco.MarkerSeverity.Warning) return "warning";
  if (marker.severity === monaco.MarkerSeverity.Hint) return "hint";
  return "info";
}

function getDiagnosticRange(
  marker: Marker,
  model: monacoEditor.editor.ITextModel,
): monacoEditor.Range | null {
  if (!Number.isFinite(marker.startLineNumber) || !Number.isFinite(marker.endLineNumber)) return null;
  return model.validateRange({
    startLineNumber: marker.startLineNumber,
    startColumn: marker.startColumn,
    endLineNumber: marker.endLineNumber,
    endColumn: marker.endColumn,
  });
}

export function createInlineDiagnosticDecorations(
  markers: Marker[],
  model: monacoEditor.editor.ITextModel,
  monaco: MonacoApi,
): monacoEditor.editor.IModelDeltaDecoration[] {
  const uniqueMarkers = new Map<string, Marker>();
  for (const marker of markers) {
    const message = normalizeMessage(marker.message);
    if (!message) continue;
    const range = getDiagnosticRange(marker, model);
    if (!range) continue;
    const key = [
      range.startLineNumber,
      range.startColumn,
      range.endLineNumber,
      range.endColumn,
      marker.severity,
      marker.source || "",
      marker.code || "",
      message,
    ].join("\u0000");
    if (!uniqueMarkers.has(key)) uniqueMarkers.set(key, marker);
  }

  const orderedMarkers = [...uniqueMarkers.values()]
    .sort((left, right) => {
      const leftRange = getDiagnosticRange(left, model);
      const rightRange = getDiagnosticRange(right, model);
      if (!leftRange || !rightRange) return 0;
      return leftRange.endLineNumber - rightRange.endLineNumber ||
        leftRange.endColumn - rightRange.endColumn ||
        right.severity - left.severity ||
        normalizeMessage(left.message).localeCompare(normalizeMessage(right.message));
    })
    .slice(0, MAX_INLINE_DIAGNOSTICS);

  return orderedMarkers.flatMap((marker) => {
    const range = getDiagnosticRange(marker, model);
    if (!range) return [];
    const lineEndColumn = model.getLineMaxColumn(range.endLineNumber);
    const inlineRange = model.validateRange({
      startLineNumber: range.endLineNumber,
      startColumn: lineEndColumn,
      endLineNumber: range.endLineNumber,
      endColumn: lineEndColumn,
    });
    const message = normalizeMessage(marker.message);
    const severity = getSeverityClass(marker, monaco);
    const inlineMessage = message.length > MAX_INLINE_MESSAGE_LENGTH
      ? `${message.slice(0, MAX_INLINE_MESSAGE_LENGTH - 1).trimEnd()}…`
      : message;

    return [{
      range: inlineRange,
      options: {
        stickiness: monaco.editor.TrackedRangeStickiness.NeverGrowsWhenTypingAtEdges,
        showIfCollapsed: true,
        after: {
          content: `  ${inlineMessage}`,
          inlineClassName: `c2x-inline-diagnostic c2x-inline-diagnostic-${severity}`,
          cursorStops: monaco.editor.InjectedTextCursorStops.None,
        },
      },
    }];
  });
}

function joinWorkspacePath(root: string, fileName: string): string {
  const separator = root.includes("\\") ? "\\" : "/";
  return `${root.replace(/[\\/]+$/, "")}${separator}${fileName}`;
}

async function readWorkspaceFile(root: string, fileName: string): Promise<string | null> {
  const api = window.electronAPI;
  if (!api?.readFile) return null;
  const result = await api.readFile(joinWorkspacePath(root, fileName));
  if (!result.success && result.error &&
      !/ENOENT|not found|no such file/i.test(result.error)) {
    console.warn(`[InlineDiagnostics] Could not inspect ${fileName}:`, result.error);
  }
  return result.success && typeof result.content === "string" ? result.content : null;
}

async function detectProjectTailwindVersion(workspaceRoot: string | undefined): Promise<3 | 4 | null> {
  if (!workspaceRoot) return null;
  const packageJsonText = await readWorkspaceFile(workspaceRoot, "package.json");
  if (!packageJsonText) return null;

  let packageJson: {
    dependencies?: Record<string, string>;
    devDependencies?: Record<string, string>;
    optionalDependencies?: Record<string, string>;
    scripts?: Record<string, string>;
    postcss?: unknown;
  };
  try {
    packageJson = JSON.parse(packageJsonText);
  } catch (error) {
    console.warn("[InlineDiagnostics] Could not parse workspace package.json:", error);
    return null;
  }

  const dependencies = {
    ...packageJson.dependencies,
    ...packageJson.devDependencies,
    ...packageJson.optionalDependencies,
  };
  const tailwindVersion = dependencies.tailwindcss;
  const postcssTailwindVersion = dependencies["@tailwindcss/postcss"];
  const tailwindInstalled = Boolean(tailwindVersion || postcssTailwindVersion);
  if (!tailwindInstalled) return null;

  const configNames = [
    "tailwind.config.js",
    "tailwind.config.cjs",
    "tailwind.config.mjs",
    "tailwind.config.ts",
  ];
  const postcssConfigNames = [
    "postcss.config.js",
    "postcss.config.cjs",
    "postcss.config.mjs",
    "postcss.config.json",
    ".postcssrc",
    ".postcssrc.json",
    ".postcssrc.yaml",
    ".postcssrc.yml",
    ".postcssrc.js",
    ".postcssrc.cjs",
    ".postcssrc.mjs",
  ];
  const [tailwindConfigs, postcssConfigs] = await Promise.all([
    Promise.all(configNames.map((fileName) => readWorkspaceFile(workspaceRoot, fileName))),
    Promise.all(postcssConfigNames.map((fileName) => readWorkspaceFile(workspaceRoot, fileName))),
  ]);
  const tailwindConfigExists = tailwindConfigs.some((content) => content !== null);
  const postcssConfigContents = postcssConfigs.filter((content): content is string => content !== null);
  const postcssUsesTailwind = postcssConfigContents.some((content) =>
    /(?:@tailwindcss\/postcss|tailwindcss)/i.test(content),
  ) || /(?:@tailwindcss\/postcss|tailwindcss)/i.test(JSON.stringify(packageJson.postcss ?? ""));
  const scriptsUseTailwind = Object.values(packageJson.scripts || {})
    .some((script) => /(?:@tailwindcss\/cli|tailwindcss)/i.test(script));

  if (!tailwindConfigExists && !postcssUsesTailwind && !scriptsUseTailwind) {
    return null;
  }

  const version = String(postcssTailwindVersion || tailwindVersion);
  return /^\s*(?:\^|~)?4(?:\.|$)/.test(version) || Boolean(postcssTailwindVersion)
    ? 4
    : 3;
}

function updateCssService(
  defaults: monacoEditor.css.LanguageServiceDefaults,
  directives: string[] | null,
): void {
  const options = defaults.options;
  const existingProviders = options.data?.dataProviders || {};
  const { [TAILWIND_DATA_PROVIDER_ID]: _tailwindProvider, ...dataProviders } = existingProviders;
  if (directives) {
    dataProviders[TAILWIND_DATA_PROVIDER_ID] = {
      version: 1,
      atDirectives: directives.map((name) => ({
        name,
        description: "Tailwind CSS directive enabled by this workspace's package and build configuration.",
      })),
    };
  }
  defaults.setOptions({
    ...options,
    data: {
      ...options.data,
      dataProviders,
    },
  });
}

let cssConfigurationRequest = 0;

export async function configureProjectCssDiagnostics(
  monaco: MonacoApi,
  workspaceRoot: string | undefined,
): Promise<void> {
  const request = ++cssConfigurationRequest;
  const tailwindVersion = await detectProjectTailwindVersion(workspaceRoot);
  if (request !== cssConfigurationRequest) return;
  const directives = tailwindVersion === 4
    ? TAILWIND_V4_DIRECTIVES
    : tailwindVersion === 3
      ? TAILWIND_V3_DIRECTIVES
      : null;
  updateCssService(monaco.css.cssDefaults, directives);
  updateCssService(monaco.css.scssDefaults, directives);
}

export function attachInlineDiagnostics(
  editor: InlineDiagnosticEditor,
  monaco: MonacoApi,
): () => void {
  const decorations = editor.createDecorationsCollection();
  let disposed = false;
  let previousSignature = "";
  const originalHoverEnabled = editor.getOption(monaco.editor.EditorOption.hover).enabled;
  let diagnosticsHoverSuppressed = false;

  const render = () => {
    if (disposed) return;
    const model = editor.getModel();
    if (!model || SettingsStore.get("editor.inlineDiagnostics") === false) {
      if (diagnosticsHoverSuppressed) {
        editor.updateOptions({ hover: { enabled: originalHoverEnabled } });
        diagnosticsHoverSuppressed = false;
      }
      if (previousSignature) {
        decorations.clear();
        previousSignature = "";
      }
      return;
    }

    const markers = monaco.editor
      .getModelMarkers({ resource: model.uri })
      .filter((marker) =>
        marker.message.trim() &&
        Number.isFinite(marker.startLineNumber) &&
        Number.isFinite(marker.endLineNumber) &&
        marker.startLineNumber > 0 &&
        marker.endLineNumber > 0,
      );
    if (markers.length > 0 && originalHoverEnabled !== "off" && !diagnosticsHoverSuppressed) {
      editor.updateOptions({ hover: { enabled: "onKeyboardModifier" } });
      diagnosticsHoverSuppressed = true;
    } else if (markers.length === 0 && diagnosticsHoverSuppressed) {
      editor.updateOptions({ hover: { enabled: originalHoverEnabled } });
      diagnosticsHoverSuppressed = false;
    }
    const signature = JSON.stringify(markers);
    if (signature === previousSignature) return;
    previousSignature = signature;
    decorations.set(createInlineDiagnosticDecorations(markers, model, monaco));
  };

  const markerListener = monaco.editor.onDidChangeMarkers((uris) => {
    const model = editor.getModel();
    if (model && uris.some((uri) => uri.toString() === model.uri.toString())) {
      render();
    }
  });
  const modelListener = editor.onDidChangeModel(() => {
    previousSignature = "";
    render();
  });
  const settingsListener = SettingsStore.subscribe(render);
  const disposeListener = editor.onDidDispose(() => {
    disposed = true;
    if (diagnosticsHoverSuppressed) {
      editor.updateOptions({ hover: { enabled: originalHoverEnabled } });
    }
    markerListener.dispose();
    modelListener.dispose();
    settingsListener();
    decorations.clear();
  });

  render();

  return () => {
    if (disposed) return;
    disposed = true;
    markerListener.dispose();
    modelListener.dispose();
    settingsListener();
    disposeListener.dispose();
    decorations.clear();
  };
}
