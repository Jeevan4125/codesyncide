/**
 * Shared types for the Prettier formatting module.
 *
 * Kept isolated from the rest of the IDE's type surface so this module can
 * be reasoned about (and unit-tested) independently.
 */

/** Languages this provider knows how to format, keyed the same way Monaco's
 *  `language` id is used elsewhere in the app (see languageFromFileName). */
export type SupportedLanguage =
  | "javascript"
  | "typescript"
  | "javascriptreact"
  | "typescriptreact"
  | "json"
  | "html"
  | "css"
  | "scss"
  | "less"
  | "markdown"
  | "yaml"
  | "graphql";

/** The subset of Prettier options we surface / read from config files.
 *  Names and defaults intentionally mirror Prettier's own Options type. */
export interface PrettierOptionsConfig {
  printWidth?: number;
  tabWidth?: number;
  useTabs?: boolean;
  semi?: boolean;
  singleQuote?: boolean;
  jsxSingleQuote?: boolean;
  trailingComma?: "all" | "es5" | "none";
  bracketSpacing?: boolean;
  bracketSameLine?: boolean;
  arrowParens?: "always" | "avoid";
  quoteProps?: "as-needed" | "consistent" | "preserve";
  endOfLine?: "lf" | "crlf" | "cr" | "auto";
  proseWrap?: "always" | "never" | "preserve";
  htmlWhitespaceSensitivity?: "css" | "strict" | "ignore";
  embeddedLanguageFormatting?: "auto" | "off";
  singleAttributePerLine?: boolean;
}

/** Sensible IDE-wide defaults, used whenever no project config is found.
 *  These match Prettier's own published defaults. */
export const DEFAULT_PRETTIER_OPTIONS: Required<
  Omit<PrettierOptionsConfig, "bracketSameLine" | "singleAttributePerLine">
> &
  Pick<PrettierOptionsConfig, "bracketSameLine" | "singleAttributePerLine"> = {
  printWidth: 80,
  tabWidth: 2,
  useTabs: false,
  semi: true,
  singleQuote: false,
  jsxSingleQuote: false,
  trailingComma: "all",
  bracketSpacing: true,
  bracketSameLine: false,
  arrowParens: "always",
  quoteProps: "as-needed",
  endOfLine: "lf",
  proseWrap: "preserve",
  htmlWhitespaceSensitivity: "css",
  embeddedLanguageFormatting: "auto",
  singleAttributePerLine: false,
};

/** Result returned by a format operation. Errors are captured rather than
 *  thrown across the worker boundary so the UI can degrade gracefully. */
export interface FormatResult {
  success: boolean;
  formatted?: string;
  /** Human-readable message safe to show in a toast / notification. */
  error?: string;
  /** Original Prettier error detail (stack, loc) for logging/debugging. */
  errorDetail?: string;
  /** Translated cursor offset, when `cursorOffset` was provided in the request. */
  cursorOffset?: number;
}

/** Request sent to the formatting Web Worker. */
export interface FormatWorkerRequest {
  requestId: string;
  code: string;
  parser: string;
  options: PrettierOptionsConfig;
  /** When set, formats only this character range (rangeStart/rangeEnd are
   *  passed straight through to Prettier's own range formatting support). */
  range?: { rangeStart: number; rangeEnd: number };
  /** Cursor offset to translate through formatting, for cursor preservation. */
  cursorOffset?: number;
}

/** Response received from the formatting Web Worker. */
export interface FormatWorkerResponse {
  requestId: string;
  success: boolean;
  formatted?: string;
  /** Translated cursor offset, when `cursorOffset` was provided in the request. */
  cursorOffset?: number;
  error?: string;
  errorDetail?: string;
}