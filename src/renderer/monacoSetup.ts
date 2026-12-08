import { loader } from "@monaco-editor/react";
import * as monaco from "monaco-editor";

import EditorWorker from "monaco-editor/editor/editor.worker.js?worker";
import JsonWorker from "monaco-editor/language/json/json.worker.js?worker";
import CssWorker from "monaco-editor/language/css/css.worker.js?worker";
import HtmlWorker from "monaco-editor/language/html/html.worker.js?worker";
import TsWorker from "monaco-editor/language/typescript/ts.worker.js?worker";

import { registerPrettierFormattingProviders } from "./modules/prettier-formatter";
import { initializeEmmet, setupEmmet } from "./modules/editor/emmet";

self.MonacoEnvironment = {
  getWorker(_moduleId: string, label: string) {
    if (label === "json") return new JsonWorker();
    if (label === "css" || label === "scss" || label === "less") return new CssWorker();
    if (label === "html" || label === "handlebars" || label === "razor") return new HtmlWorker();
    if (label === "typescript" || label === "javascript") return new TsWorker();
    return new EditorWorker();
  },
};

loader.config({ monaco });

// Register Prettier providers
registerPrettierFormattingProviders(monaco);

// Initialize Emmet globally
initializeEmmet(monaco);

// ============================================
// Monaco Theme Management
// ============================================
//
// Previously this only ever picked one of Monaco's 3 built-in themes
// (vs-dark / vs / hc-black) based on the app theme's "kind". That meant
// every "dark" theme in the Theme Manager (there are several, each with a
// different editorBackground) rendered as the exact same plain VS Dark —
// so switching between them looked like nothing happened: the editor pane
// always stayed the same black. Fixed by generating a real Monaco theme
// (via monaco.editor.defineTheme) from the *actual* selected theme's
// colors, so the editor background/foreground genuinely follows whichever
// theme is picked instead of collapsing into 3 generic buckets.

const CUSTOM_MONACO_THEME_PREFIX = "codesync-";

/** Reads the CSS custom properties ThemeService.applyToDom sets on <html> for the editor. */
function readEditorColorsFromDom(): { background: string; foreground: string; lineHighlight: string } {
  const styles = getComputedStyle(document.documentElement);
  const background = styles.getPropertyValue('--vsc-editor-background').trim() || '#1e1e1e';
  const foreground = styles.getPropertyValue('--vsc-editor-foreground').trim() || '#d4d4d4';
  return { background, foreground, lineHighlight: background };
}

/**
 * Builds/refreshes a Monaco theme named after the current app theme id from
 * the CSS variables ThemeService just applied to the DOM, and returns its
 * name. Falls back to a built-in Monaco base ('vs-dark' / 'vs' / 'hc-black')
 * for syntax token rules, since those are still good defaults - only the
 * editor chrome colors (background/foreground/etc.) are overridden per-theme.
 */
function defineMonacoThemeFromDom(): string {
  const themeId = document.documentElement.dataset.themeId || 'default';
  const themeKind = document.documentElement.dataset.themeKind;
  const base: 'vs-dark' | 'vs' | 'hc-black' =
    themeKind === 'light' ? 'vs' : themeKind === 'high-contrast' ? 'hc-black' : 'vs-dark';

  const { background, foreground, lineHighlight } = readEditorColorsFromDom();
  const name = `${CUSTOM_MONACO_THEME_PREFIX}${themeId}`;

  monaco.editor.defineTheme(name, {
    base,
    inherit: true,
    rules: [],
    colors: {
      'editor.background': background,
      'editor.foreground': foreground,
      'editor.lineHighlightBackground': lineHighlight,
      'editorGutter.background': background,
      'minimap.background': background,
      'editorError.foreground': '#f14c4c',
      'editorWarning.foreground': '#e5a84b',
      'editorInfo.foreground': '#75beff',
      'editorHint.foreground': '#a0a0a0',
    },
  });

  return name;
}

/**
 * Get the Monaco theme name that reflects the currently applied app theme.
 */
export const getMonacoTheme = (): string => {
  try {
    return defineMonacoThemeFromDom();
  } catch (error) {
    console.warn('Failed to build Monaco theme from app theme, falling back:', error);
    const themeKind = document.documentElement.dataset.themeKind;
    if (themeKind === 'light') return 'vs';
    if (themeKind === 'high-contrast') return 'hc-black';
    return 'vs-dark';
  }
};

/**
 * Update Monaco editor theme
 */
export const updateMonacoTheme = (themeName?: string) => {
  try {
    const theme = themeName || getMonacoTheme();
    monaco.editor.setTheme(theme);
  } catch (error) {
    console.warn('Failed to update Monaco theme:', error);
  }
};

/**
 * Watch for theme changes on the document element and update Monaco
 */
export const watchMonacoThemeChanges = () => {
  const observer = new MutationObserver(() => {
    updateMonacoTheme();
  });

  observer.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ['data-theme-kind', 'data-theme-id']
  });

  // Initial theme set
  updateMonacoTheme();

  return observer;
};

// Start watching for theme changes
const themeObserver = watchMonacoThemeChanges();

// Cleanup on page unload (optional)
window.addEventListener('beforeunload', () => {
  if (themeObserver) {
    themeObserver.disconnect();
  }
});

// The setupEmmet function will be called in EditorPanel for each editor instance
// For now, we just initialize the global providers