import type * as monacoEditor from "monaco-editor";

export interface BreadcrumbItem {
  id: string;
  label: string;
  type: "workspace" | "folder" | "file" | "class" | "interface" | "enum" | 
        "function" | "method" | "variable" | "constant" | "property" | 
        "component" | "module" | "namespace" | "package" | "struct" | 
        "trait" | "object" | "type" | "field" | "constructor";
  path?: string;
  range?: monacoEditor.IRange;
  children?: BreadcrumbItem[];
  symbol?: monacoEditor.languages.DocumentSymbol;
  isActive?: boolean;
}

export interface BreadcrumbSymbol {
  name: string;
  kind: string;
  range: monacoEditor.IRange;
  selectionRange: monacoEditor.IRange;
  children?: BreadcrumbSymbol[];
  detail?: string;
}

export interface BreadcrumbState {
  items: BreadcrumbItem[];
  activeIndex: number;
  isLoading: boolean;
  error?: string;
}

export type BreadcrumbClickHandler = (item: BreadcrumbItem) => void;
export type SymbolClickHandler = (symbol: BreadcrumbSymbol) => void;