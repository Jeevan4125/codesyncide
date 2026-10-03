import React, { useState, useEffect, useRef, useCallback, useMemo } from "react";
import { ChevronRight, MoreHorizontal, Eye, EyeOff } from "lucide-react";
import { useSettingValue, SettingsStore } from "../../modules/settings";
import BreadcrumbItem from "./BreadcrumbItem";
import BreadcrumbDropdown from "./BreadcrumbDropdown";
import BreadcrumbPathPicker, { PathPickerEntry } from "./BreadcrumbPathPicker";
import { BreadcrumbState, BreadcrumbItem as BreadcrumbItemType } from "../../modules/breadcrumb/types";
import { breadcrumbService } from "../../modules/breadcrumb/breadcrumbService";
import type * as monacoEditor from "monaco-editor";

export interface FileTreeNode {
  id: string;
  name: string;
  path: string;
  type: "file" | "folder";
  children?: FileTreeNode[];
  hasGitChange?: boolean;
}

interface BreadcrumbsProps {
  editor: monacoEditor.editor.IStandaloneCodeEditor | null;
  workspaceName?: string;
  onFileNavigate?: (path: string) => void;
  onSymbolNavigate?: (symbol: BreadcrumbItemType) => void;
  onFolderNavigate?: (path: string) => void;
  className?: string;
  fileTree?: FileTreeNode[];
}

// Normalize path separators
const normalizePath = (p: string): string =>
  (p || "").replace(/\\/g, "/").replace(/^\/+|\/+$/g, "");

// Get the parent directory path
const getParentPath = (path: string): string => {
  const normalized = normalizePath(path);
  const parts = normalized.split("/").filter(Boolean);
  parts.pop();
  return parts.join("/");
};

// Find a node by path in the tree
const findNodeByPath = (
  nodes: FileTreeNode[],
  targetPath: string
): FileTreeNode | null => {
  const normalizedTarget = normalizePath(targetPath);
  
  for (const node of nodes) {
    const normalizedNodePath = normalizePath(node.path);
    if (normalizedNodePath === normalizedTarget || node.id === targetPath) {
      return node;
    }
    if (node.children) {
      const found = findNodeByPath(node.children, targetPath);
      if (found) return found;
    }
  }
  return null;
};

// Get children at a specific path
const findChildrenAtPath = (tree: FileTreeNode[], folderPath: string): FileTreeNode[] => {
  const target = normalizePath(folderPath);
  
  if (!target) return tree;

  let node = findNodeByPath(tree, target);
  if (node) {
    return node.children || [];
  }

  const segments = target.split("/").filter(Boolean);
  let currentLevel: FileTreeNode[] | undefined = tree;
  let foundMatch = false;

  for (const segment of segments) {
    const match: FileTreeNode | undefined = currentLevel?.find((n: FileTreeNode) => n.name === segment);
    if (match) {
      currentLevel = match.children;
      foundMatch = true;
    } else {
      const pathMatch: FileTreeNode | undefined = currentLevel?.find((n: FileTreeNode) => 
        normalizePath(n.path).endsWith(segment)
      );
      if (pathMatch) {
        currentLevel = pathMatch.children;
        foundMatch = true;
      } else {
        foundMatch = false;
        break;
      }
    }
  }

  if (foundMatch && currentLevel) {
    return currentLevel;
  }

  for (const root of tree) {
    const found = findNodeByPath([root], target);
    if (found) {
      return found.children || [];
    }
  }

  return [];
};

const toPickerEntries = (nodes: FileTreeNode[]): PathPickerEntry[] => {
  const folders = nodes
    .filter((n) => n.type === "folder")
    .sort((a, b) => a.name.localeCompare(b.name));
  const files = nodes
    .filter((n) => n.type === "file")
    .sort((a, b) => a.name.localeCompare(b.name));

  return [...folders, ...files].map((n) => ({
    id: n.id,
    name: n.name,
    path: n.path,
    type: n.type,
    hasGitChange: n.hasGitChange,
  }));
};

const Breadcrumbs: React.FC<BreadcrumbsProps> = ({
  editor,
  workspaceName = "Workspace",
  onFileNavigate,
  onSymbolNavigate,
  onFolderNavigate,
  className = "",
  fileTree = [],
}) => {
  const [state, setState] = useState<BreadcrumbState>({
    items: [],
    activeIndex: -1,
    isLoading: false,
  });
  const [dropdownItems, setDropdownItems] = useState<BreadcrumbItemType[]>([]);
  const [dropdownPosition, setDropdownPosition] = useState({ x: 0, y: 0 });
  const [showDropdown, setShowDropdown] = useState(false);

  const [showPathPicker, setShowPathPicker] = useState(false);
  const [pathPickerEntries, setPathPickerEntries] = useState<PathPickerEntry[]>([]);
  const [pathPickerCurrentPath, setPathPickerCurrentPath] = useState("");
  const [pathPickerPosition, setPathPickerPosition] = useState({ x: 0, y: 0 });

  const containerRef = useRef<HTMLDivElement>(null);
  const serviceRef = useRef<typeof breadcrumbService | null>(null);
  const fileTreeRef = useRef<FileTreeNode[]>(fileTree);

  const minimapEnabled = Boolean(useSettingValue("editor.minimap.enabled"));

  // Use refs to prevent unnecessary re-renders
  const isMountedRef = useRef(true);
  const isInitializedRef = useRef(false);

  useEffect(() => {
    fileTreeRef.current = fileTree;
  }, [fileTree]);

  // Initialize breadcrumb service - ONLY ONCE
  useEffect(() => {
    // Skip if already initialized
    if (isInitializedRef.current) return;
    if (!editor) {
      console.warn("Breadcrumbs: No editor provided");
      return;
    }

    console.log("Breadcrumbs: Initializing service...");
    serviceRef.current = breadcrumbService;
    serviceRef.current.initialize(editor, workspaceName);

    // Use a debounced state update to prevent excessive re-renders
    let updateTimeout: NodeJS.Timeout | null = null;
    
    const handleUpdate = (newState: BreadcrumbState) => {
      // Only update if the state actually changed
      setState((prevState) => {
        if (JSON.stringify(prevState) === JSON.stringify(newState)) {
          return prevState;
        }
        return newState;
      });
    };

    serviceRef.current.onUpdate(handleUpdate);

    serviceRef.current.onFileNavigate((path) => {
      console.log("Breadcrumbs: File navigate", path);
      onFileNavigate?.(path);
    });

    serviceRef.current.onSymbolNavigate((symbol) => {
      console.log("Breadcrumbs: Symbol navigate", symbol);
      onSymbolNavigate?.(symbol);
    });

    const initialState = serviceRef.current.getState();
    console.log("Breadcrumbs: Initial state", initialState);
    setState(initialState);
    isInitializedRef.current = true;

    return () => {
      isMountedRef.current = false;
      if (updateTimeout) {
        clearTimeout(updateTimeout);
      }
      serviceRef.current?.offUpdate(handleUpdate);
      serviceRef.current?.dispose();
      isInitializedRef.current = false;
    };
  }, [editor, workspaceName, onFileNavigate, onSymbolNavigate]); // Only re-run if these change

  const handleItemClick = useCallback((item: BreadcrumbItemType) => {
    if (!item) return;

    switch (item.type) {
      case "workspace":
        break;
      case "folder":
        onFolderNavigate?.(item.path || "");
        break;
      case "file":
        onFileNavigate?.(item.path || "");
        break;
      default:
        if (item.range && editor) {
          if (serviceRef.current) {
            serviceRef.current.navigateToSymbol(item);
          } else {
            editor.revealRangeInCenter(item.range);
            editor.setSelection(item.range);
            editor.focus();
          }
          onSymbolNavigate?.(item);
        }
        break;
    }
  }, [editor, onFileNavigate, onFolderNavigate, onSymbolNavigate]);

  // ============================================================
  // FIX: this used to re-find the clicked DOM node via
  // document.querySelector(`[data-item-id="${item.id}"]`) and, if
  // that lookup failed (it often did — the same data-item-id is
  // present on two nested elements, and this was only ever wired to
  // a tiny hover-only caret button), silently fell back to:
  //     x: window.innerWidth / 2 - 100
  //     y: window.innerHeight / 2 - 100
  // i.e. dead-center of the screen. That's the "opens in center" bug.
  //
  // Now the caller (BreadcrumbItem) hands us the exact anchorRect of
  // whatever was actually clicked, so we just use it directly — no
  // DOM re-querying, no center-of-screen fallback, always anchored
  // right under the clicked breadcrumb segment (matches real VS Code).
  // ============================================================
  const handleDropdownClick = useCallback((item: BreadcrumbItemType, anchorRect?: DOMRect, clickPoint?: { x: number; y: number }) => {
    if (!item || !item.children || item.children.length === 0) return;

    const siblings = item.children;

    // ============================================================
    // FIX: prefer the raw click point over the element's
    // getBoundingClientRect(). The rect-based math was landing the
    // picker far from where the user actually clicked in practice
    // (custom title bar / transformed ancestor / etc. can all throw
    // rect math off), while clientX/clientY from the click event
    // itself is always exactly where the cursor was. x still aligns
    // to the item's left edge when we have it (keeps the neat
    // left-aligned VS Code look); y comes from the click, offset down
    // slightly so the popup doesn't sit directly under the pointer.
    // ============================================================
    if (clickPoint) {
      setDropdownPosition({
        x: anchorRect?.left ?? clickPoint.x,
        y: clickPoint.y + 14,
      });
    } else if (anchorRect) {
      setDropdownPosition({
        x: anchorRect.left,
        y: anchorRect.bottom + 2,
      });
    } else {
      // Extremely defensive fallback only.
      const barRect = containerRef.current?.getBoundingClientRect();
      setDropdownPosition({
        x: barRect?.left ?? 16,
        y: (barRect?.bottom ?? 32) + 2,
      });
    }

    setDropdownItems(siblings);
    setShowDropdown(true);
  }, []);

  const handleDropdownSelect = useCallback((item: BreadcrumbItemType) => {
    if (item.range && editor) {
      if (serviceRef.current) {
        serviceRef.current.navigateToSymbol(item);
      } else {
        editor.revealRangeInCenter(item.range);
        editor.setSelection(item.range);
        editor.focus();
      }
      onSymbolNavigate?.(item);
    }
    setShowDropdown(false);
  }, [editor, onSymbolNavigate]);

  const resolveFolderPathForSegment = useCallback((item: BreadcrumbItemType): string => {
    if (item.type === "workspace") return "";
    if (item.type === "folder") return item.path || "";
    if (item.type === "file") {
      return getParentPath(item.path || "");
    }
    return "";
  }, []);

  const handlePathSegmentClick = useCallback(
    (item: BreadcrumbItemType, anchorEl: HTMLElement, clickPoint?: { x: number; y: number }) => {
      const folderPath = resolveFolderPathForSegment(item);
      const children = findChildrenAtPath(fileTreeRef.current, folderPath);
      
      const entries = toPickerEntries(children);

      // ============================================================
      // FIX: same as the symbol dropdown — trust the raw click
      // coordinates for the vertical position rather than the
      // element's getBoundingClientRect(), which was landing this
      // picker far below where the segment was actually clicked.
      // x still aligns to the segment's left edge for the familiar
      // left-aligned look; y comes straight from the click.
      // ============================================================
      const rect = anchorEl.getBoundingClientRect();
      const anchorY = clickPoint ? clickPoint.y + 14 : rect.bottom + 2;
      setPathPickerPosition({ 
        x: Math.min(rect.left, window.innerWidth - 320), 
        y: Math.min(anchorY, window.innerHeight - 300) 
      });
      
      setPathPickerCurrentPath(item.type === "file" ? item.path || "" : item.path || "");
      setPathPickerEntries(entries);
      
      if (entries.length > 0) {
        setShowPathPicker(true);
      } else {
        if (item.type === "folder" || item.type === "workspace") {
          onFolderNavigate?.(item.path || "");
        } else {
          onFileNavigate?.(item.path || "");
        }
      }
      
      setShowDropdown(false);
    },
    [resolveFolderPathForSegment, onFileNavigate, onFolderNavigate]
  );

  const handlePathPickerGetChildren = useCallback(
    (folderPath: string): PathPickerEntry[] => {
      const children = findChildrenAtPath(fileTreeRef.current, folderPath);
      return toPickerEntries(children);
    },
    []
  );

  const handlePathPickerSelectFile = useCallback(
    (entry: PathPickerEntry) => {
      setShowPathPicker(false);
      onFileNavigate?.(entry.path);
    },
    [onFileNavigate]
  );

  const handlePathPickerSelectFolder = useCallback(
    (entry: PathPickerEntry) => {
      setShowPathPicker(false);
      onFolderNavigate?.(entry.path);
    },
    [onFolderNavigate]
  );

  // Memoize visible items to prevent unnecessary recalculations
  const { visible, hidden } = useMemo(() => {
    const items = state.items;
    if (items.length <= 5) return { visible: items, hidden: [] };

    return {
      visible: [items[0], ...items.slice(items.length - 3)],
      hidden: items.slice(1, items.length - 3),
    };
  }, [state.items]);

  // Don't render if no items
  if (!state.items || state.items.length === 0) {
    return (
      <div className={`h-6 px-2 flex items-center justify-between text-xs text-secondary/50 ${className}`}>
        <span>No file open</span>
        <button
          onClick={(e) => {
            e.stopPropagation();
            SettingsStore.set("editor.minimap.enabled", !minimapEnabled);
          }}
          className="p-1 rounded hover:bg-btn-hover transition-colors flex items-center justify-center text-secondary hover:text-primary"
          title={minimapEnabled ? "Hide Minimap" : "Show Minimap"}
        >
          {minimapEnabled ? <Eye size={13} className="text-primary" /> : <EyeOff size={13} className="text-secondary/60" />}
        </button>
      </div>
    );
  }

  return (
    <>
      <div
        ref={containerRef}
        className={`h-6 px-2 flex items-center justify-between overflow-x-auto scrollbar-thin bg-background border-b border-border ${className}`}
      >
        <div className="flex items-center gap-0.5 overflow-x-auto flex-1 min-w-0">
        {visible.map((item, index) => {
          const isActive = index === visible.length - 1 && hidden.length === 0;
          const isLast = index === visible.length - 1;
          const hasDropdown = !!(item.children && item.children.length > 0);

          return (
            <div
              key={item.id}
              data-item-id={item.id}
              className="flex items-center"
            >
              <BreadcrumbItem
                item={item}
                isActive={isActive}
                isLast={isLast}
                onClick={handleItemClick}
                onDropdownClick={handleDropdownClick}
                hasDropdown={hasDropdown}
                onPathSegmentClick={handlePathSegmentClick}
              />
            </div>
          );
        })}

        {hidden.length > 0 && (
          <div className="flex items-center gap-0.5">
            <button
              className="p-0.5 rounded hover:bg-btn-hover transition-colors"
              onClick={(e) => {
                const allItems = state.items.slice(1, -3);
                if (allItems.length > 0) {
                  // Anchor to the "..." button itself, not the whole
                  // breadcrumb bar — keeps it right near the cursor.
                  const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
                  setDropdownPosition({
                    x: rect.left,
                    y: rect.bottom + 2,
                  });
                  setDropdownItems(allItems);
                  setShowDropdown(true);
                }
              }}
              title="Show more"
            >
              <MoreHorizontal size={12} className="text-secondary/50" />
            </button>
            <ChevronRight size={12} className="text-secondary/30" />
          </div>
        )}

        {state.isLoading && (
          <div className="ml-2">
            <div className="w-3 h-3 border-2 border-primary/30 border-t-primary rounded-full animate-spin" />
          </div>
        )}
        </div>

        {/* Minimap Toggle Eye Button */}
        <div className="flex items-center flex-shrink-0 pl-2">
          <button
            onClick={(e) => {
              e.stopPropagation();
              SettingsStore.set("editor.minimap.enabled", !minimapEnabled);
            }}
            className="p-1 rounded hover:bg-btn-hover transition-colors flex items-center justify-center text-secondary hover:text-primary"
            title={minimapEnabled ? "Hide Minimap" : "Show Minimap"}
          >
            {minimapEnabled ? <Eye size={13} className="text-primary" /> : <EyeOff size={13} className="text-secondary/60" />}
          </button>
        </div>
      </div>

      {showDropdown && dropdownItems.length > 0 && (
        <BreadcrumbDropdown
          items={dropdownItems}
          onSelect={handleDropdownSelect}
          onClose={() => setShowDropdown(false)}
          position={dropdownPosition}
        />
      )}

      {showPathPicker && pathPickerEntries.length > 0 && (
        <BreadcrumbPathPicker
          entries={pathPickerEntries}
          currentPath={pathPickerCurrentPath}
          position={pathPickerPosition}
          onSelectFile={handlePathPickerSelectFile}
          onSelectFolder={handlePathPickerSelectFolder}
          onClose={() => setShowPathPicker(false)}
          getChildren={handlePathPickerGetChildren}
        />
      )}
    </>
  );
};

export default Breadcrumbs;