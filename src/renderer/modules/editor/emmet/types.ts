import type * as monacoEditor from "monaco-editor";

export type MonacoNamespace = typeof monacoEditor;
export type MonacoEditorInstance = monacoEditor.editor.IStandaloneCodeEditor;
export type MonacoTextModel = monacoEditor.editor.ITextModel;

export type EmmetMarkupSyntax =
  | "html"
  | "xml"
  | "xsl"
  | "jsx"
  | "tsx"
  | "pug"
  | "slim"
  | "haml"
  | "vue";

export type EmmetStylesheetSyntax =
  | "css"
  | "scss"
  | "sass"
  | "less"
  | "stylus";

export type EmmetSyntax = EmmetMarkupSyntax | EmmetStylesheetSyntax;

export interface EmmetLanguageBinding {
  syntax: EmmetSyntax;
  monacoLanguageIds: string[];
  extensions: string[];
}

export interface EmmetExpansionResult {
  abbreviation: string;
  expandedText: string;
  range: monacoEditor.IRange;
}