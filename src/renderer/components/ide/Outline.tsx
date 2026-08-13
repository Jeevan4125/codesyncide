// src/renderer/components/ide/Outline.tsx

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type * as monacoEditor from "monaco-editor";
import { ChevronDown, ChevronRight, ListTree, Search, RefreshCw } from "lucide-react";

export interface ActiveFileInfo {
  path: string;
  name: string;
  language: string;
}

interface OutlineProps {
  editor: monacoEditor.editor.IStandaloneCodeEditor | null;
  monaco: typeof monacoEditor | null;
  activeFile: ActiveFileInfo | null;
  defaultCollapsed?: boolean;
  isOpen?: boolean;
  onToggle?: () => void;
}

interface OutlineSymbol {
  id: string;
  name: string;
  detail?: string;
  kind: string;
  startLine: number;
  startColumn: number;
  endLine: number;
  children: OutlineSymbol[];
}

// ---- symbol kind -> colored-letter badge ----
const KIND_BADGE: Record<string, { label: string; color: string }> = {
  module: { label: "M", color: "#4FC1FF" },
  namespace: { label: "N", color: "#4FC1FF" },
  class: { label: "C", color: "#EE9D28" },
  interface: { label: "I", color: "#B180D7" },
  type: { label: "T", color: "#4FC1FF" },
  alias: { label: "T", color: "#4FC1FF" },
  enum: { label: "E", color: "#EE9D28" },
  "enum member": { label: "E", color: "#75BEFF" },
  function: { label: "F", color: "#B180D7" },
  "local function": { label: "F", color: "#B180D7" },
  method: { label: "M", color: "#B180D7" },
  getter: { label: "G", color: "#75BEFF" },
  setter: { label: "S", color: "#75BEFF" },
  constructor: { label: "C", color: "#B180D7" },
  property: { label: "P", color: "#75BEFF" },
  variable: { label: "V", color: "#75BEFF" },
  var: { label: "V", color: "#75BEFF" },
  "local var": { label: "V", color: "#75BEFF" },
  let: { label: "V", color: "#75BEFF" },
  const: { label: "C", color: "#4FC1FF" },
  parameter: { label: "P", color: "#75BEFF" },
  string: { label: "S", color: "#CE9178" },
  key: { label: "K", color: "#9CDCFE" },
  selector: { label: "#", color: "#D7BA7D" },
  heading: { label: "H", color: "#4EC9B0" },
  default: { label: "•", color: "#C5C5C5" },
};

const badgeFor = (kind: string) => KIND_BADGE[kind] ?? KIND_BADGE.default;

let idCounter = 0;
const nextId = () => `sym-${idCounter++}`;

// ---- TypeScript/JavaScript navigation-tree conversion ----
function convertTsNode(node: any, model: monacoEditor.editor.ITextModel): OutlineSymbol {
  const span = node.spans?.[0];
  const startPos = span ? model.getPositionAt(span.start) : { lineNumber: 1, column: 1 };
  const endPos = span ? model.getPositionAt(span.start + span.length) : startPos;
  return {
    id: nextId(),
    name: node.text || "<anonymous>",
    kind: node.kind || "default",
    startLine: startPos.lineNumber,
    startColumn: startPos.column,
    endLine: endPos.lineNumber,
    children: (node.childItems || []).map((c: any) => convertTsNode(c, model)),
  };
}

// ---- TypeScript/JavaScript symbol extraction ----
async function getTsSymbols(
  monacoNs: typeof monacoEditor,
  model: monacoEditor.editor.ITextModel,
  isTypeScript: boolean
): Promise<OutlineSymbol[]> {
  try {
    // Check if model is disposed
    if (model.isDisposed()) {
      console.warn("Outline: Model is disposed");
      return [];
    }

    if (!monacoNs?.languages?.typescript) {
      console.warn("Outline: TypeScript language support not available");
      return regexParseSymbols(isTypeScript ? "typescript" : "javascript", model.getValue());
    }

    let getWorker: any = null;
    
    try {
      getWorker = isTypeScript
        ? (monacoNs.languages.typescript as any).getTypeScriptWorker
        : (monacoNs.languages.typescript as any).getJavaScriptWorker;
      
      if (!getWorker || typeof getWorker !== 'function') {
        const monaco = (window as any).monaco;
        if (monaco?.languages?.typescript) {
          getWorker = isTypeScript
            ? monaco.languages.typescript.getTypeScriptWorker
            : monaco.languages.typescript.getJavaScriptWorker;
        }
      }
      
      if (!getWorker || typeof getWorker !== 'function') {
        const mainMonaco = (window as any).monaco;
        if (mainMonaco?.languages?.typescript?.getTypeScriptWorker) {
          getWorker = isTypeScript
            ? mainMonaco.languages.typescript.getTypeScriptWorker
            : mainMonaco.languages.typescript.getJavaScriptWorker;
        }
      }
    } catch (e) {
      console.warn("Outline: Failed to get worker factory:", e);
    }
    
    if (typeof getWorker !== 'function') {
      console.warn("Outline: TS/JS worker not available, using regex fallback");
      return regexParseSymbols(isTypeScript ? "typescript" : "javascript", model.getValue());
    }
    
    let workerFactory;
    try {
      workerFactory = await getWorker();
    } catch (e) {
      console.warn("Outline: Failed to create worker factory:", e);
      return regexParseSymbols(isTypeScript ? "typescript" : "javascript", model.getValue());
    }
    
    if (!workerFactory || typeof workerFactory !== 'function') {
      console.warn("Outline: Worker factory not callable, using regex fallback");
      return regexParseSymbols(isTypeScript ? "typescript" : "javascript", model.getValue());
    }
    
    // Check again if model is still valid
    if (model.isDisposed()) {
      console.warn("Outline: Model was disposed during worker creation");
      return [];
    }
    
    let client;
    try {
      client = await workerFactory(model.uri);
    } catch (e) {
      console.warn("Outline: Failed to create worker client:", e);
      return regexParseSymbols(isTypeScript ? "typescript" : "javascript", model.getValue());
    }
    
    if (!client) {
      console.warn("Outline: Worker client not created, using regex fallback");
      return regexParseSymbols(isTypeScript ? "typescript" : "javascript", model.getValue());
    }
    
    let tree;
    try {
      tree = await client.getNavigationTree(model.uri.toString());
    } catch (e) {
      console.warn("Outline: Failed to get navigation tree:", e);
      return regexParseSymbols(isTypeScript ? "typescript" : "javascript", model.getValue());
    }
    
    if (!tree || !tree.childItems) {
      return [];
    }
    
    return (tree.childItems || []).map((c: any) => convertTsNode(c, model));
  } catch (e) {
    console.warn("Outline: TS/JS worker failed, falling back to regex parser", e);
    return regexParseSymbols(isTypeScript ? "typescript" : "javascript", model.getValue());
  }
}

// ---- regex fallback parser ----
function regexParseSymbols(language: string, text: string): OutlineSymbol[] {
  const lines = text.split(/\r?\n/);
  const result: OutlineSymbol[] = [];

  const push = (name: string, kind: string, lineIdx: number, col = 1) => {
    result.push({
      id: nextId(),
      name,
      kind,
      startLine: lineIdx + 1,
      startColumn: col,
      endLine: lineIdx + 1,
      children: [],
    });
  };

  // For TypeScript/JavaScript
  if (language === "typescript" || language === "javascript") {
    const classRegex = /^\s*(export\s+)?(abstract\s+)?class\s+([A-Za-z_][A-Za-z0-9_]*)/;
    const functionRegex = /^\s*(export\s+)?(async\s+)?function\s+([A-Za-z_][A-Za-z0-9_]*)/;
    const interfaceRegex = /^\s*(export\s+)?interface\s+([A-Za-z_][A-Za-z0-9_]*)/;
    const typeRegex = /^\s*(export\s+)?type\s+([A-Za-z_][A-Za-z0-9_]*)\s*=/;
    const enumRegex = /^\s*(export\s+)?enum\s+([A-Za-z_][A-Za-z0-9_]*)/;
    const constRegex = /^\s*(export\s+)?const\s+([A-Za-z_][A-Za-z0-9_]*)\s*=/;
    const arrowFunctionRegex = /^\s*(const|let|var)\s+([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(async\s+)?\([^)]*\)\s*=>/;

    lines.forEach((line, i) => {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('//') || trimmed.startsWith('/*') || trimmed.startsWith('*')) return;

      const indent = line.match(/^\s*/)?.[0].length || 0;

      // Class
      const classMatch = trimmed.match(classRegex);
      if (classMatch) {
        push(classMatch[3], "class", i, indent + 1);
        return;
      }

      // Interface
      const interfaceMatch = trimmed.match(interfaceRegex);
      if (interfaceMatch) {
        push(interfaceMatch[2], "interface", i, indent + 1);
        return;
      }

      // Type
      const typeMatch = trimmed.match(typeRegex);
      if (typeMatch) {
        push(typeMatch[2], "type", i, indent + 1);
        return;
      }

      // Enum
      const enumMatch = trimmed.match(enumRegex);
      if (enumMatch) {
        push(enumMatch[2], "enum", i, indent + 1);
        return;
      }

      // Const
      const constMatch = trimmed.match(constRegex);
      if (constMatch && !constMatch[2].includes('=')) {
        push(constMatch[2], "const", i, indent + 1);
        return;
      }

      // Function
      const functionMatch = trimmed.match(functionRegex);
      if (functionMatch) {
        push(functionMatch[3], "function", i, indent + 1);
        return;
      }

      // Arrow function
      const arrowMatch = trimmed.match(arrowFunctionRegex);
      if (arrowMatch) {
        push(arrowMatch[2], "function", i, indent + 1);
        return;
      }

      // Method inside class (simplified)
      const methodMatch = trimmed.match(/^\s*(async\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*\([^)]*\)\s*\{/);
      if (methodMatch) {
        const methodName = methodMatch[2];
        if (methodName && !['if', 'for', 'while', 'switch', 'try', 'catch', 'with', 'get', 'set'].includes(methodName)) {
          push(methodName, "method", i, indent + 1);
          return;
        }
      }
    });

    return result;
  }

  if (language === "python") {
    const stack: { indent: number; node: OutlineSymbol }[] = [];
    lines.forEach((line, i) => {
      const m = line.match(/^(\s*)(class|def)\s+([A-Za-z_][A-Za-z0-9_]*)/);
      if (!m) return;
      const indent = m[1].length;
      const node: OutlineSymbol = {
        id: nextId(),
        name: m[3],
        kind: m[2] === "class" ? "class" : "function",
        startLine: i + 1,
        startColumn: indent + 1,
        endLine: i + 1,
        children: [],
      };
      while (stack.length && stack[stack.length - 1].indent >= indent) stack.pop();
      if (stack.length) stack[stack.length - 1].node.children.push(node);
      else result.push(node);
      stack.push({ indent, node });
    });
    return result;
  }

  if (language === "css" || language === "scss" || language === "less") {
    lines.forEach((line, i) => {
      const m = line.match(/^([.#]?[a-zA-Z0-9_\-&,.\s>*[\]="':]+)\s*\{/);
      if (m && m[1].trim()) push(m[1].trim(), "selector", i);
    });
    return result;
  }

  if (language === "json" || language === "jsonc") {
    lines.forEach((line, i) => {
      const m = line.match(/^\s*"([^"]+)"\s*:/);
      if (m) push(m[1], "key", i, line.indexOf('"') + 1);
    });
    return result;
  }

  if (language === "markdown") {
    const stack: { level: number; node: OutlineSymbol }[] = [];
    lines.forEach((line, i) => {
      const m = line.match(/^(#{1,6})\s+(.*)/);
      if (!m) return;
      const level = m[1].length;
      const node: OutlineSymbol = {
        id: nextId(),
        name: m[2].trim(),
        kind: "heading",
        startLine: i + 1,
        startColumn: 1,
        endLine: i + 1,
        children: [],
      };
      while (stack.length && stack[stack.length - 1].level >= level) stack.pop();
      if (stack.length) stack[stack.length - 1].node.children.push(node);
      else result.push(node);
      stack.push({ level, node });
    });
    return result;
  }

  if (language === "html" || language === "xml") {
    lines.forEach((line, i) => {
      const m = line.match(/<([a-zA-Z][a-zA-Z0-9-]*)\b[^>]*\bid=["']([^"']+)["']/);
      if (m) push(`${m[1]}#${m[2]}`, "selector", i);
    });
    return result;
  }

  // Generic fallback
  lines.forEach((line, i) => {
    const cls = line.match(/\bclass\s+([A-Za-z_][A-Za-z0-9_]*)/);
    const fn = line.match(/\b(?:function|fn|func|def)\s+([A-Za-z_][A-Za-z0-9_]*)/);
    if (cls) push(cls[1], "class", i);
    else if (fn) push(fn[1], "function", i);
  });

  return result;
}

function flatten(nodes: OutlineSymbol[]): OutlineSymbol[] {
  const out: OutlineSymbol[] = [];
  const walk = (n: OutlineSymbol) => {
    out.push(n);
    n.children.forEach(walk);
  };
  nodes.forEach(walk);
  return out;
}

function filterTree(nodes: OutlineSymbol[], query: string): OutlineSymbol[] {
  if (!query.trim()) return nodes;
  const q = query.toLowerCase();
  const rec = (n: OutlineSymbol): OutlineSymbol | null => {
    const children = n.children.map(rec).filter((c): c is OutlineSymbol => c !== null);
    if (n.name.toLowerCase().includes(q) || children.length > 0) {
      return { ...n, children };
    }
    return null;
  };
  return nodes.map(rec).filter((n): n is OutlineSymbol => n !== null);
}

const Outline: React.FC<OutlineProps> = ({ 
  editor, 
  monaco, 
  activeFile, 
  defaultCollapsed = true,
  isOpen: externalIsOpen,
  onToggle 
}) => {
  const [internalCollapsed, setInternalCollapsed] = useState(!!defaultCollapsed);
  const isCollapsed = externalIsOpen !== undefined ? !externalIsOpen : internalCollapsed;
  
  const [symbols, setSymbols] = useState<OutlineSymbol[]>([]);
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [activeSymbolId, setActiveSymbolId] = useState<string | null>(null);
  const [isHovering, setIsHovering] = useState(false);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const modelRef = useRef<monacoEditor.editor.ITextModel | null>(null);
  const isMountedRef = useRef(true);

  const isTsLike = useMemo(
    () => ["typescript", "javascript"].includes(activeFile?.language ?? ""),
    [activeFile?.language]
  );

  const handleToggle = useCallback(() => {
    if (onToggle) {
      onToggle();
    } else {
      setInternalCollapsed(prev => !prev);
    }
  }, [onToggle]);

  const refresh = useCallback(async () => {
    // Check if component is still mounted
    if (!isMountedRef.current) {
      return;
    }

    if (!editor || !monaco || !activeFile) {
      if (isMountedRef.current) {
        setSymbols([]);
        setLoading(false);
      }
      return;
    }
    
    const model = editor.getModel();
    if (!model || model.isDisposed()) {
      if (isMountedRef.current) {
        setSymbols([]);
        setLoading(false);
      }
      return;
    }
    
    modelRef.current = model;
    
    if (isMountedRef.current) {
      setLoading(true);
      setError(null);
    }
    
    try {
      let tree: OutlineSymbol[];
      if (isTsLike) {
        tree = await getTsSymbols(monaco, model, activeFile.language === "typescript");
      } else {
        tree = regexParseSymbols(activeFile.language, model.getValue());
      }
      
      if (isMountedRef.current) {
        setSymbols(tree);
      }
    } catch (e) {
      console.error("Outline: failed to compute symbols", e);
      if (isMountedRef.current) {
        setError("Could not build outline for this file");
        setSymbols([]);
      }
    } finally {
      if (isMountedRef.current) {
        setLoading(false);
      }
    }
  }, [editor, monaco, activeFile, isTsLike]);

  // Refresh when active file changes or editor is available
  useEffect(() => {
    if (activeFile && editor && monaco) {
      refresh();
    } else {
      setSymbols([]);
    }
  }, [activeFile, editor, monaco, refresh]);

  // Track content changes
  useEffect(() => {
    if (!editor) return;
    
    const model = editor.getModel();
    if (!model || model.isDisposed()) return;
    
    const disposable = model.onDidChangeContent(() => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
      debounceRef.current = setTimeout(() => {
        // Check if model is still valid before refreshing
        const currentModel = editor.getModel();
        if (currentModel && !currentModel.isDisposed() && isMountedRef.current) {
          refresh();
        }
      }, 400);
    });
    
    return () => {
      disposable.dispose();
      if (debounceRef.current) {
        clearTimeout(debounceRef.current);
        debounceRef.current = null;
      }
    };
  }, [editor, refresh]);

  // Track cursor position for highlighting
  useEffect(() => {
    if (!editor) return;
    
    const flat = flatten(symbols);
    const disposable = editor.onDidChangeCursorPosition((e) => {
      const line = e.position.lineNumber;
      let best: OutlineSymbol | null = null;
      for (const s of flat) {
        if (s.startLine <= line) {
          if (!best || s.startLine > best.startLine) best = s;
        }
      }
      if (isMountedRef.current) {
        setActiveSymbolId(best?.id ?? null);
      }
    });
    
    return () => {
      disposable.dispose();
    };
  }, [editor, symbols]);

  // Cleanup on unmount
  useEffect(() => {
    isMountedRef.current = true;
    
    return () => {
      isMountedRef.current = false;
      // Clear any pending debounce timers
      if (debounceRef.current) {
        clearTimeout(debounceRef.current);
        debounceRef.current = null;
      }
      // Clear model reference
      modelRef.current = null;
    };
  }, []);

  const toggle = (id: string) => {
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const goTo = (sym: OutlineSymbol) => {
    if (!editor) return;
    const model = editor.getModel();
    if (!model || model.isDisposed()) return;
    
    editor.setPosition({ lineNumber: sym.startLine, column: sym.startColumn });
    editor.revealLineInCenter(sym.startLine);
    editor.focus();
  };

  const displayed = useMemo(() => filterTree(symbols, query), [symbols, query]);

  const renderNode = (node: OutlineSymbol, level: number): React.ReactNode => {
    const hasChildren = node.children.length > 0;
    const isExpanded = expanded.has(node.id) || query.trim().length > 0;
    const badge = badgeFor(node.kind);
    const isActive = activeSymbolId === node.id;

    return (
      <div key={node.id}>
        <div
          className="flex items-center gap-1 px-2 py-0.5 cursor-pointer text-xs"
          style={{
            paddingLeft: `${level * 12 + 6}px`,
            backgroundColor: isActive ? "var(--vsc-menu-selection-background)" : "transparent",
            color: isActive ? "var(--vsc-menu-selection-foreground)" : "var(--vsc-foreground)",
          }}
          onClick={() => goTo(node)}
          onMouseEnter={(e) => {
            if (!isActive) e.currentTarget.style.backgroundColor = "var(--vsc-menu-background)";
          }}
          onMouseLeave={(e) => {
            if (!isActive) e.currentTarget.style.backgroundColor = "transparent";
          }}
          title={`${node.name} — line ${node.startLine}`}
        >
          <span
            className="flex-shrink-0 w-3 h-3 flex items-center justify-center"
            onClick={(e) => {
              if (hasChildren) {
                e.stopPropagation();
                toggle(node.id);
              }
            }}
          >
            {hasChildren ? (
              isExpanded ? (
                <ChevronDown size={10} style={{ color: "var(--vsc-description-foreground)" }} />
              ) : (
                <ChevronRight size={10} style={{ color: "var(--vsc-description-foreground)" }} />
              )
            ) : null}
          </span>
          <span
            className="flex-shrink-0 w-3 h-3 flex items-center justify-center rounded-sm text-[8px] font-bold"
            style={{ color: badge.color, border: `1px solid ${badge.color}55` }}
          >
            {badge.label}
          </span>
          <span className="truncate text-[11px]">{node.name}</span>
          <span
            className="ml-auto text-[9px] flex-shrink-0"
            style={{ color: "var(--vsc-description-foreground)" }}
          >
            {node.startLine}
          </span>
        </div>
        {hasChildren && isExpanded && (
          <div>{node.children.map((c) => renderNode(c, level + 1))}</div>
        )}
      </div>
    );
  };

  if (isCollapsed) {
    return (
      <div
        className="flex flex-col flex-shrink-0"
        style={{
          borderTop: "1px solid var(--vsc-side-bar-border)",
          backgroundColor: "var(--vsc-side-bar-background)",
          color: "var(--vsc-foreground)",
        }}
      >
        <div
          className="flex items-center justify-between px-3 py-0.5 cursor-pointer select-none"
          onClick={handleToggle}
        >
          <div className="flex items-center gap-1 min-w-0">
            <ChevronRight size={10} style={{ color: "var(--vsc-description-foreground)" }} />
            <ListTree size={11} style={{ color: "var(--vsc-description-foreground)" }} />
            <span
              className="text-[10px] font-semibold uppercase tracking-wider truncate"
              style={{ color: "var(--vsc-description-foreground)" }}
            >
              OUTLINE
            </span>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      className="flex flex-col flex-shrink-0"
      style={{
        borderTop: "1px solid var(--vsc-side-bar-border)",
        backgroundColor: "var(--vsc-side-bar-background)",
        color: "var(--vsc-foreground)",
      }}
      onMouseEnter={() => setIsHovering(true)}
      onMouseLeave={() => setIsHovering(false)}
    >
      <div
        className="flex items-center justify-between px-3 py-0.5 cursor-pointer select-none"
        onClick={handleToggle}
      >
        <div className="flex items-center gap-1 min-w-0">
          <ChevronDown size={10} style={{ color: "var(--vsc-description-foreground)" }} />
          <ListTree size={11} style={{ color: "var(--vsc-description-foreground)" }} />
          <span
            className="text-[10px] font-semibold uppercase tracking-wider truncate"
            style={{ color: "var(--vsc-description-foreground)" }}
          >
            OUTLINE
          </span>
          {symbols.length > 0 && (
            <span
              className="text-[9px] ml-0.5"
              style={{ color: "var(--vsc-description-foreground)" }}
            >
              ({symbols.length})
            </span>
          )}
        </div>
        <div className="flex items-center gap-0.5 flex-shrink-0">
          <button
            className="p-0.5 rounded hover:bg-[var(--vsc-toolbar-hoverBackground)]"
            style={{ color: "var(--vsc-description-foreground)" }}
            onClick={(e) => {
              e.stopPropagation();
              setIsSearchOpen((s) => !s);
            }}
            title="Filter symbols"
          >
            <Search size={10} />
          </button>
          <button
            className="p-0.5 rounded hover:bg-[var(--vsc-toolbar-hoverBackground)]"
            style={{ color: "var(--vsc-description-foreground)" }}
            onClick={(e) => {
              e.stopPropagation();
              refresh();
            }}
            title="Refresh Outline"
          >
            <RefreshCw size={10} className={loading ? "animate-spin" : ""} />
          </button>
        </div>
      </div>

      {isSearchOpen && (
        <div className="px-2 pb-1">
          <input
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter..."
            className="w-full rounded px-1.5 py-0.5 text-[10px] outline-none"
            style={{
              backgroundColor: "var(--vsc-input-background)",
              color: "var(--vsc-input-foreground)",
              border: "1px solid var(--vsc-input-border)",
            }}
          />
        </div>
      )}

      <div className="max-h-[220px] overflow-y-auto pb-0.5">
        {!activeFile ? (
          <div className="px-3 py-1 text-[10px]" style={{ color: "var(--vsc-description-foreground)" }}>
            No file open.
          </div>
        ) : loading ? (
          <div className="px-3 py-1 text-[10px]" style={{ color: "var(--vsc-description-foreground)" }}>
            Loading...
          </div>
        ) : error ? (
          <div className="px-3 py-1 text-[10px]" style={{ color: "var(--vsc-description-foreground)" }}>
            {error}
          </div>
        ) : displayed.length === 0 ? (
          <div className="px-3 py-1 text-[10px]" style={{ color: "var(--vsc-description-foreground)" }}>
            No symbols found.
          </div>
        ) : (
          displayed.map((n) => renderNode(n, 0))
        )}
      </div>
    </div>
  );
};

export default React.memo(Outline);