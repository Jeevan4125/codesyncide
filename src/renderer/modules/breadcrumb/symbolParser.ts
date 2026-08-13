import type * as monacoEditor from "monaco-editor";
import { BreadcrumbItem, BreadcrumbSymbol } from "./types";

/**
 * Symbol kinds supported by Monaco Editor
 */
export enum SymbolKind {
  File = 0,
  Module = 1,
  Namespace = 2,
  Package = 3,
  Class = 4,
  Method = 5,
  Property = 6,
  Field = 7,
  Constructor = 8,
  Enum = 9,
  Interface = 10,
  Function = 11,
  Variable = 12,
  Constant = 13,
  String = 14,
  Number = 15,
  Boolean = 16,
  Array = 17,
  Object = 18,
  Key = 19,
  Null = 20,
  EnumMember = 21,
  Struct = 22,
  Event = 23,
  Operator = 24,
  TypeParameter = 25,
}

/**
 * Map Monaco symbol kinds to human-readable labels
 */
export const SymbolKindLabel: Record<number, string> = {
  [SymbolKind.File]: "File",
  [SymbolKind.Module]: "Module",
  [SymbolKind.Namespace]: "Namespace",
  [SymbolKind.Package]: "Package",
  [SymbolKind.Class]: "Class",
  [SymbolKind.Method]: "Method",
  [SymbolKind.Property]: "Property",
  [SymbolKind.Field]: "Field",
  [SymbolKind.Constructor]: "Constructor",
  [SymbolKind.Enum]: "Enum",
  [SymbolKind.Interface]: "Interface",
  [SymbolKind.Function]: "Function",
  [SymbolKind.Variable]: "Variable",
  [SymbolKind.Constant]: "Constant",
  [SymbolKind.String]: "String",
  [SymbolKind.Number]: "Number",
  [SymbolKind.Boolean]: "Boolean",
  [SymbolKind.Array]: "Array",
  [SymbolKind.Object]: "Object",
  [SymbolKind.Key]: "Key",
  [SymbolKind.Null]: "Null",
  [SymbolKind.EnumMember]: "Enum Member",
  [SymbolKind.Struct]: "Struct",
  [SymbolKind.Event]: "Event",
  [SymbolKind.Operator]: "Operator",
  [SymbolKind.TypeParameter]: "Type Parameter",
};

/**
 * Map symbol kinds to icon names
 */
export const SymbolKindIcon: Record<number, string> = {
  [SymbolKind.File]: "File",
  [SymbolKind.Module]: "Package",
  [SymbolKind.Namespace]: "Package",
  [SymbolKind.Package]: "Package",
  [SymbolKind.Class]: "Class",
  [SymbolKind.Method]: "Function",
  [SymbolKind.Property]: "Variable",
  [SymbolKind.Field]: "Variable",
  [SymbolKind.Constructor]: "Constructor",
  [SymbolKind.Enum]: "Enum",
  [SymbolKind.Interface]: "Interface",
  [SymbolKind.Function]: "Function",
  [SymbolKind.Variable]: "Variable",
  [SymbolKind.Constant]: "Constant",
  [SymbolKind.String]: "String",
  [SymbolKind.Number]: "Number",
  [SymbolKind.Boolean]: "Boolean",
  [SymbolKind.Array]: "Array",
  [SymbolKind.Object]: "Object",
  [SymbolKind.Key]: "Key",
  [SymbolKind.Null]: "Null",
  [SymbolKind.EnumMember]: "Enum",
  [SymbolKind.Struct]: "Struct",
  [SymbolKind.Event]: "Event",
  [SymbolKind.Operator]: "Operator",
  [SymbolKind.TypeParameter]: "Type",
};

/**
 * Parse Monaco document symbols into breadcrumb items
 */
export function parseDocumentSymbols(
  symbols: monacoEditor.languages.DocumentSymbol[],
  filePath: string
): BreadcrumbItem[] {
  const items: BreadcrumbItem[] = [];

  const traverse = (
    symbol: monacoEditor.languages.DocumentSymbol,
    parentId?: string
  ): BreadcrumbItem => {
    const id = `${parentId || "root"}-${symbol.name}-${symbol.range.startLineNumber}`;
    const item: BreadcrumbItem = {
      id,
      label: symbol.name,
      type: mapSymbolKindToType(symbol.kind),
      range: symbol.range,
      symbol: symbol,
      children: [],
    };

    if (symbol.children && symbol.children.length > 0) {
      item.children = symbol.children.map((child) => traverse(child, id));
    }

    return item;
  };

  symbols.forEach((symbol) => {
    const item = traverse(symbol);
    items.push(item);
  });

  return items;
}

/**
 * Find the deepest symbol at a given position
 */
export function findSymbolAtPosition(
  symbols: BreadcrumbItem[],
  position: monacoEditor.IPosition
): BreadcrumbItem | null {
  let deepestMatch: BreadcrumbItem | null = null;
  let deepestDepth = -1;

  const search = (items: BreadcrumbItem[], depth: number) => {
    for (const item of items) {
      if (!item.range) continue;

      const { startLineNumber, startColumn, endLineNumber, endColumn } = item.range;
      
      const isInRange =
        (position.lineNumber > startLineNumber ||
          (position.lineNumber === startLineNumber &&
            position.column >= startColumn)) &&
        (position.lineNumber < endLineNumber ||
          (position.lineNumber === endLineNumber &&
            position.column <= endColumn));

      if (isInRange && depth > deepestDepth) {
        deepestMatch = item;
        deepestDepth = depth;
      }

      if (item.children && item.children.length > 0) {
        search(item.children, depth + 1);
      }
    }
  };

  search(symbols, 0);
  return deepestMatch;
}

/**
 * Build breadcrumb path from file path and current symbol
 */
export function buildBreadcrumbPath(
  workspaceName: string,
  filePath: string,
  symbol: BreadcrumbItem | null
): BreadcrumbItem[] {
  const pathItems: BreadcrumbItem[] = [];

  // Add workspace root
  pathItems.push({
    id: "workspace",
    label: workspaceName || "Workspace",
    type: "workspace",
  });

  // Split file path into parts
  const parts = filePath.split(/[/\\]/);
  let currentPath = "";

  // Add folder structure (excluding the filename)
  for (let i = 0; i < parts.length - 1; i++) {
    const part = parts[i];
    if (!part) continue;
    currentPath += part + "/";
    pathItems.push({
      id: `folder-${i}`,
      label: part,
      type: "folder",
      path: currentPath,
    });
  }

  // Add file
  const fileName = parts[parts.length - 1] || "Untitled";
  pathItems.push({
    id: "file",
    label: fileName,
    type: "file",
    path: filePath,
  });

  // Add symbol path if available
  if (symbol) {
    const symbolPath: BreadcrumbItem[] = [];
    let current: BreadcrumbItem | undefined = symbol;
    
    // Build symbol hierarchy
    const buildSymbolHierarchy = (item: BreadcrumbItem) => {
      if (item.children && item.children.length > 0) {
        // Find which child contains the current position
        // For now, just add the symbol itself
      }
      symbolPath.push(item);
    };

    // Add the symbol and its ancestors
    // This would need to traverse up the tree if we had parent references
    symbolPath.push(symbol);
    
    // Reverse to get parent -> child order
    symbolPath.reverse().forEach((item) => {
      pathItems.push({
        ...item,
        type: item.type,
      });
    });
  }

  return pathItems;
}

/**
 * Map Monaco symbol kind to breadcrumb type
 */
function mapSymbolKindToType(kind: number): BreadcrumbItem["type"] {
  switch (kind) {
    case SymbolKind.Class:
      return "class";
    case SymbolKind.Interface:
      return "interface";
    case SymbolKind.Enum:
      return "enum";
    case SymbolKind.Struct:
      return "struct";
    case SymbolKind.Function:
      return "function";
    case SymbolKind.Method:
      return "method";
    case SymbolKind.Constructor:
      return "constructor";
    case SymbolKind.Variable:
      return "variable";
    case SymbolKind.Constant:
      return "constant";
    case SymbolKind.Property:
      return "property";
    case SymbolKind.Field:
      return "field";
    case SymbolKind.Module:
      return "module";
    case SymbolKind.Namespace:
      return "namespace";
    case SymbolKind.Package:
      return "package";
    default:
      return "file";
  }
}

/**
 * Get icon name for a symbol kind
 */
export function getSymbolIcon(kind: number): string {
  return SymbolKindIcon[kind] || "File";
}

/**
 * Get label for a symbol kind
 */
export function getSymbolLabel(kind: number): string {
  return SymbolKindLabel[kind] || "Symbol";
}