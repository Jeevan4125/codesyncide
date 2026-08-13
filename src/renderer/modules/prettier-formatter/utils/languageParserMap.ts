import type { SupportedLanguage } from "../types";

/**
 * Prettier plugin bundle identifiers. Each corresponds to a dynamic import
 * of an official `prettier/plugins/*` module. Grouped so a single parser
 * request only loads the plugins it actually needs (kept small for worker
 * startup speed).
 */
export type PrettierPluginKey =
  | "babel"
  | "estree"
  | "typescript"
  | "postcss"
  | "html"
  | "markdown"
  | "yaml"
  | "graphql";

interface ParserDescriptor {
  parser: string;
  plugins: PrettierPluginKey[];
}

/** Monaco language id -> Prettier parser + plugins. This is the single
 *  source of truth for "how do we format language X". */
const LANGUAGE_TO_PARSER: Record<SupportedLanguage, ParserDescriptor> = {
  javascript: { parser: "babel", plugins: ["babel", "estree"] },
  javascriptreact: { parser: "babel", plugins: ["babel", "estree"] },
  typescript: { parser: "typescript", plugins: ["typescript", "estree"] },
  typescriptreact: { parser: "typescript", plugins: ["typescript", "estree"] },
  json: { parser: "json", plugins: ["babel", "estree"] },
  css: { parser: "css", plugins: ["postcss"] },
  scss: { parser: "scss", plugins: ["postcss"] },
  less: { parser: "less", plugins: ["postcss"] },
  html: { parser: "html", plugins: ["html"] },
  markdown: { parser: "markdown", plugins: ["markdown"] },
  yaml: { parser: "yaml", plugins: ["yaml"] },
  graphql: { parser: "graphql", plugins: ["graphql"] },
};

/** File-extension fallback, used when only a path is available (e.g. before
 *  a Monaco model/language id exists yet). Extensions are lower-cased. */
const EXTENSION_TO_LANGUAGE: Record<string, SupportedLanguage> = {
  js: "javascript",
  mjs: "javascript",
  cjs: "javascript",
  jsx: "javascriptreact",
  ts: "typescript",
  mts: "typescript",
  cts: "typescript",
  tsx: "typescriptreact",
  json: "json",
  jsonc: "json",
  html: "html",
  htm: "html",
  css: "css",
  scss: "scss",
  less: "less",
  md: "markdown",
  markdown: "markdown",
  yml: "yaml",
  yaml: "yaml",
  graphql: "graphql",
  gql: "graphql",
};

/** Monaco reports JSX/TSX under the plain "javascript"/"typescript" id in
 *  this codebase's languageFromFileName mapping (see EditorPanel.tsx), so we
 *  disambiguate using the file extension when it's available. */
export function resolveSupportedLanguage(
  monacoLanguageId: string,
  fileName?: string,
): SupportedLanguage | null {
  const ext = fileName?.split(".").pop()?.toLowerCase();

  if (ext && ext in EXTENSION_TO_LANGUAGE) {
    return EXTENSION_TO_LANGUAGE[ext];
  }

  if (monacoLanguageId in LANGUAGE_TO_PARSER) {
    return monacoLanguageId as SupportedLanguage;
  }

  return null;
}

/** Returns the Prettier parser descriptor for a resolved language, or null
 *  if formatting isn't supported (caller should fall back safely). */
export function getParserDescriptor(
  language: SupportedLanguage | null,
): ParserDescriptor | null {
  if (!language) return null;
  return LANGUAGE_TO_PARSER[language] ?? null;
}

/** Convenience: true if we have any formatting support for this file. */
export function isFormattableFile(
  monacoLanguageId: string,
  fileName?: string,
): boolean {
  return resolveSupportedLanguage(monacoLanguageId, fileName) !== null;
}

/** All Monaco language ids the formatting providers should register against. */
export const ALL_SUPPORTED_MONACO_LANGUAGE_IDS: string[] = [
  "javascript",
  "typescript",
  "json",
  "html",
  "css",
  "scss",
  "less",
  "markdown",
  "yaml",
  "graphql",
];