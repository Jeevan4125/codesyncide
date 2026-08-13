import { registerEmmetCompletionProviders } from "./emmetProvider";
import { registerEmmetTabExpansion } from "./emmetCommands";
import { registerSnippetProvider } from "./emmetSnippetProvider";
import { resolveEmmetSyntax } from "./emmetUtils";
import type { MonacoEditorInstance, MonacoNamespace } from "./types";

let isInitialized = false;

export { resolveEmmetSyntax } from "./emmetUtils";
export type { EmmetSyntax, EmmetLanguageBinding } from "./types";

/**
 * Initialize Emmet globally - call once when Monaco is ready
 */
export function initializeEmmet(monacoNS: MonacoNamespace): void {
  if (isInitialized) {
    console.log("✅ Emmet already initialized");
    return;
  }
  
  console.log("🚀 Initializing Emmet...");
  registerEmmetCompletionProviders(monacoNS);
  registerSnippetProvider(monacoNS);
  isInitialized = true;
  console.log("✅ Emmet initialized successfully");
}

/**
 * Attach Emmet to a specific editor instance
 */
export function attachEmmetToEditor(editor: MonacoEditorInstance, monacoNS: MonacoNamespace): void {
  if (!isInitialized) {
    initializeEmmet(monacoNS);
  }
  registerEmmetTabExpansion(editor, monacoNS);
}

/**
 * Setup Emmet for a specific editor (used by EditorPanel)
 */
export function setupEmmet(editor: MonacoEditorInstance, monacoNS: MonacoNamespace): void {
  attachEmmetToEditor(editor, monacoNS);
}

/**
 * Check if Emmet is active for a file
 */
export function isEmmetActiveForFile(filePath: string | undefined, monacoLanguageId: string | undefined): boolean {
  return resolveEmmetSyntax(filePath, monacoLanguageId) !== undefined;
}

/**
 * Debug: Log all registered Emmet syntaxes
 */
export function debugEmmetSyntaxes(): void {
  console.log("📋 Emmet Active Syntaxes:");
  console.log("  Markup: html, xml, xsl, jsx, tsx, vue, pug, slim, haml");
  console.log("  Stylesheet: css, scss, sass, less, stylus");
}