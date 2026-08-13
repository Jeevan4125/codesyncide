import type * as monacoEditor from "monaco-editor";
import { TextDocument } from "vscode-languageserver-textdocument";
import { Range, Position } from "vscode-languageserver-types";
import type { EmmetSyntax } from "./types";

export function getModelFilePath(model: monacoEditor.editor.ITextModel): string {
  return model.uri.path || model.uri.toString();
}

export function monacoPositionToLsp(
  position: monacoEditor.IPosition
): Position {
  return Position.create(position.lineNumber - 1, position.column - 1);
}

export function lspRangeToMonaco(
  range: Range
): monacoEditor.IRange {
  return {
    startLineNumber: range.start.line + 1,
    startColumn: range.start.character + 1,
    endLineNumber: range.end.line + 1,
    endColumn: range.end.character + 1,
  };
}

export function modelToTextDocument(
  model: monacoEditor.editor.ITextModel,
  syntax: EmmetSyntax
): TextDocument {
  const uri = model.uri.toString();
  const languageId = model.getLanguageId();
  const version = model.getVersionId();
  const content = model.getValue();

  return TextDocument.create(uri, languageId, version, content);
}

export function isStylesheetSyntax(syntax: EmmetSyntax): boolean {
  const stylesheetSyntaxes: EmmetSyntax[] = ["css", "scss", "sass", "less", "stylus"];
  return stylesheetSyntaxes.includes(syntax);
}

export function resolveEmmetSyntax(
  filePath: string | undefined,
  monacoLanguageId: string | undefined
): EmmetSyntax | null {
  if (!filePath && !monacoLanguageId) return null;

  const languageMap: Record<string, EmmetSyntax> = {
    html: "html",
    xml: "xml",
    xsl: "xsl",
    jsx: "jsx",
    tsx: "jsx",
    vue: "vue",
    pug: "pug",
    slim: "slim",
    haml: "haml",
    css: "css",
    scss: "scss",
    sass: "sass",
    less: "less",
    stylus: "stylus",
  };

  const extensionMap: Record<string, EmmetSyntax> = {
    ".html": "html",
    ".htm": "html",
    ".xml": "xml",
    ".xsl": "xsl",
    ".jsx": "jsx",
    ".tsx": "jsx",
    ".vue": "vue",
    ".pug": "pug",
    ".slim": "slim",
    ".haml": "haml",
    ".css": "css",
    ".scss": "scss",
    ".sass": "sass",
    ".less": "less",
    ".styl": "stylus",
  };

  if (monacoLanguageId && languageMap[monacoLanguageId]) {
    return languageMap[monacoLanguageId];
  }

  if (filePath) {
    const ext = filePath.substring(filePath.lastIndexOf(".")).toLowerCase();
    if (extensionMap[ext]) {
      return extensionMap[ext];
    }
  }

  return null;
}