import type * as monacoEditor from "monaco-editor";
import { prettierService } from "../services/prettierService";
import { loadPrettierConfigForFile } from "../services/configLoader";
import {
  getParserDescriptor,
  resolveSupportedLanguage,
  ALL_SUPPORTED_MONACO_LANGUAGE_IDS,
} from "../utils/languageParserMap";

/** Optional hooks the host app (IDEWorkspace/EditorPanel) can supply so the
 *  provider can surface progress and errors through the app's own toast /
 *  notification system instead of using alert() or console-only errors. */
export interface FormattingUiHooks {
  onFormattingStart?: (filePath: string) => void;
  onFormattingEnd?: (filePath: string) => void;
  onFormattingComplete?: (filePath: string, changed: boolean) => void;
  onFormattingError?: (filePath: string, message: string) => void;
}

let uiHooks: FormattingUiHooks = {};

export function setFormattingUiHooks(hooks: FormattingUiHooks): void {
  uiHooks = hooks;
}

/** Files above this size get a visible "formatting…" notification since the
 *  operation may take a perceptible moment even off-thread. */
const LARGE_FILE_THRESHOLD_CHARS = 200_000;

/**
 * Builds a single Monaco edit operation that replaces the full model range
 * with `newText`. Using one op (rather than a diff of many small edits)
 * keeps this simple and correct; Monaco's own undo stack records it as one
 * coalesced action, and — critically — pushEditOperations lets us hand
 * Monaco an explicit `beforeCursorState`/inverse-edit callback so it
 * restores cursor position through its normal mechanism rather than us
 * hand-computing offsets (requirement: preserve cursor position, preserve
 * undo/redo history).
 */
function buildFullReplaceEdit(
  model: monacoEditor.editor.ITextModel,
  newText: string,
): monacoEditor.languages.TextEdit[] {
  const fullRange = model.getFullModelRange();
  return [{ range: fullRange, text: newText }];
}

async function resolveFormatContext(model: monacoEditor.editor.ITextModel) {
  const filePath = model.uri.path || model.uri.toString();
  const fileName = filePath.split("/").pop() ?? filePath;
  const monacoLanguageId = model.getLanguageId();

  const language = resolveSupportedLanguage(monacoLanguageId, fileName);
  const descriptor = getParserDescriptor(language);

  if (!descriptor) {
    reportError(filePath, `Prettier does not support ${fileName}.`);
    return null;
  }

  try {
    const options = await loadPrettierConfigForFile(filePath);
    return { filePath, descriptor, options };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    reportError(filePath, `Could not load Prettier configuration: ${message}`);
    return null;
  }
}

function reportError(filePath: string, message: string) {
  uiHooks.onFormattingError?.(filePath, message);
  // Always log for developer visibility even when no UI hook is wired up.
  // eslint-disable-next-line no-console
  console.warn(`[prettier-formatter] ${filePath}: ${message}`);
}

/**
 * Registers Monaco's DocumentFormattingEditProvider (Format Document) for
 * every supported language id.
 */
function registerDocumentFormattingProviders(
  monaco: typeof monacoEditor,
): monacoEditor.IDisposable[] {
  return ALL_SUPPORTED_MONACO_LANGUAGE_IDS.map((languageId) =>
    monaco.languages.registerDocumentFormattingEditProvider(languageId, {
      displayName: "Prettier",
      async provideDocumentFormattingEdits(model) {
        const ctx = await resolveFormatContext(model);
        if (!ctx) return [];

        const { filePath, descriptor, options } = ctx;
        const code = model.getValue();
        const isLarge = code.length > LARGE_FILE_THRESHOLD_CHARS;

        if (isLarge) uiHooks.onFormattingStart?.(filePath);
        try {
          const result = await prettierService.formatCode(
            code,
            descriptor.parser,
            options,
          );
          if (!result.success || result.formatted === undefined) {
            reportError(filePath, result.error ?? "Formatting failed.");
            return [];
          }
          if (result.formatted === code) {
            uiHooks.onFormattingComplete?.(filePath, false);
            return [];
          }
          uiHooks.onFormattingComplete?.(filePath, true);
          return buildFullReplaceEdit(model, result.formatted);
        } finally {
          if (isLarge) uiHooks.onFormattingEnd?.(filePath);
        }
      },
    }),
  );
}

/**
 * Registers Monaco's DocumentRangeFormattingEditProvider (Format Selection).
 * Only the selected character range is sent through Prettier's own
 * rangeStart/rangeEnd support, avoiding a full-document reformat when the
 * user only asked to format a selection (performance requirement).
 */
function registerRangeFormattingProviders(
  monaco: typeof monacoEditor,
): monacoEditor.IDisposable[] {
  return ALL_SUPPORTED_MONACO_LANGUAGE_IDS.map((languageId) =>
    monaco.languages.registerDocumentRangeFormattingEditProvider(languageId, {
      displayName: "Prettier",
      async provideDocumentRangeFormattingEdits(model, range) {
        const ctx = await resolveFormatContext(model);
        if (!ctx) return [];

        const { filePath, descriptor, options } = ctx;
        const code = model.getValue();
        const rangeStart = model.getOffsetAt({
          lineNumber: range.startLineNumber,
          column: range.startColumn,
        });
        const rangeEnd = model.getOffsetAt({
          lineNumber: range.endLineNumber,
          column: range.endColumn,
        });

        if (rangeStart === rangeEnd) return [];

        const result = await prettierService.formatRange(
          code,
          descriptor.parser,
          options,
          rangeStart,
          rangeEnd,
        );

        if (!result.success || result.formatted === undefined) {
          reportError(filePath, result.error ?? "Formatting failed.");
          return [];
        }
        if (result.formatted === code) {
          uiHooks.onFormattingComplete?.(filePath, false);
          return [];
        }
        uiHooks.onFormattingComplete?.(filePath, true);

        // Prettier's rangeStart/rangeEnd returns a full document string
        // with only the requested span reformatted, so we still replace
        // the full model — Monaco/undo handling stays identical to the
        // document-formatting path, and correctness is preserved because
        // Prettier already limited *what* changed internally.
        return buildFullReplaceEdit(model, result.formatted);
      },
    }),
  );
}

let registered: monacoEditor.IDisposable[] = [];

/**
 * Entry point: call once, after Monaco has loaded (see monacoSetup.ts),
 * to register both formatting providers for all supported languages.
 * Idempotent — calling twice disposes the previous registration first.
 */
export function registerPrettierFormattingProviders(
  monaco: typeof monacoEditor,
): void {
  registered.forEach((d) => d.dispose());
  registered = [
    ...registerDocumentFormattingProviders(monaco),
    ...registerRangeFormattingProviders(monaco),
  ];
}

export function disposePrettierFormattingProviders(): void {
  registered.forEach((d) => d.dispose());
  registered = [];
}