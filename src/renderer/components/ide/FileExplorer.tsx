// src/renderer/components/ide/FileExplorer.tsx

import React, { useEffect, useState, useRef, useMemo, useCallback } from "react";
import type * as monacoEditor from "monaco-editor";
import ConfirmDialog from "./ConfirmDialog";
import ContextMenu, { ContextMenuItem } from "./ContextMenu";
import Outline, { type ActiveFileInfo } from "./Outline";
import Timeline from "./Timeline";
import {
  File,
  Folder,
  ChevronDown,
  ChevronRight,
  Plus,
  Search,
  Trash2,
  FolderPlus,
  Play,
  PanelRightOpen,
  MonitorPlay,
  Share2,
  ClipboardCopy,
  FolderOpen as RevealIcon,
  Clock,
  MessageSquarePlus,
  FileSearch,
  Terminal,
  Scissors,
  Clipboard,
  Edit3,
  Copy,
  MoreVertical,
  ChevronUp,
  X,
} from "lucide-react";
import { getFileIcon as getFileIconFromMap, getFolderIcon } from "../../utils/fileIcons";
import { useIconThemeId } from "../../modules/theme-manager";
// ===== ADDED: Workspace & Git store imports =====
import { useWorkspaceStore } from "../../store/workspaceStore";
import { useGitStore } from "../../store/gitStore";
import {
  buildGitDecorationMap,
  getGitDecorationForItem,
  injectDeletedGitNodes,
  normalizePath,
  type GitDecoration,
} from "../../utils/gitDecorationHelper";
import { FileCode2, Minus, RotateCcw } from "lucide-react";

export interface FileItem {
  id: string;
  name: string;
  type: "file" | "folder";
  children?: FileItem[];
  expanded?: boolean;
  language?: string;
  /** Optional path for workspace detection */
  path?: string;
}

/** A single entry in the "Open Editors" list — one per open tab. */
export interface OpenEditorTab {
  id: string;
  name: string;
  /** Optional path shown greyed-out to the right of the name, VS Code-style, to disambiguate same-named files. */
  path?: string;
}

interface FileExplorerProps {
  files: FileItem[];
  onFileSelect?: (file: FileItem) => void;
  onFolderToggle?: (folder: FileItem) => void;
  onFileCreate?: (parentId: string, name: string) => void;
  onFolderCreate?: (parentId: string, name: string) => void;
  onFileDelete?: (fileId: string) => void;
  onFileRename?: (fileId: string, newName: string) => void;
  onFileDuplicate?: (fileId: string) => void;
  onFileCopy?: (fileId: string) => void;
  onFileCut?: (fileId: string) => void;
  onFilePaste?: (targetFolderId: string) => void;
  onFileMove?: (sourceId: string, targetFolderId: string) => void;
  onRevealInExplorer?: (fileId: string) => void;
  onOpenWithDefaultApp?: (fileId: string) => void;
  onOpenInTerminal?: (fileId: string) => void;
  onCopyPath?: (fileId: string) => void;
  onCopyRelativePath?: (fileId: string) => void;
  onRunFile?: (fileId: string) => void;
  onAddToChat?: (fileId: string) => void;
  onFindReferences?: (fileId: string) => void;
  hasClipboardItem?: boolean;
  expandedFolders?: Set<string>;
  onToggleFolder?: (folderId: string) => void;
  selectedFileId?: string;
  emptyStateAction?: () => void;
  triggerNewFile?: number;
  triggerNewFolder?: number;

  // ===== Outline + Timeline integration =====
  activeEditor?: monacoEditor.editor.IStandaloneCodeEditor | null;
  activeMonaco?: typeof monacoEditor | null;
  activeFileInfo?: ActiveFileInfo | null; // { path, name, language }
  
  // ===== FIXED: onOpenDiff signature matching Timeline =====
  /** 
   * Called when the user clicks a "save" entry in Timeline.
   * Opens a diff view with old ↔ new content.
   * Signature matches Timeline component's onOpenDiff.
   */
  onOpenDiff?: (filePath: string, fileName: string, oldContent: string, newContent: string, label: string) => void;
  
  /** Called when a Timeline undo/redo entry is clicked — opens the file as a normal tab. */
  onOpenFile?: (filePath: string) => void;
  
  showOutline?: boolean; // default true
  showTimeline?: boolean; // default true
  registerSaveRecorder?: (recordSave: (filePath: string, newContent: string) => void) => void;

  /** NEW: ids of files with unsaved changes (dirty tabs), for the unsaved-changes dot indicator. */
  unsavedFileIds?: Set<string>;

  /** Name of the currently opened root folder, shown as a section header above the tree. */
  rootFolderName?: string | null;

  /** List of currently open editor tabs, rendered as a VS Code-style "Open Editors" section above the tree. Omit or pass [] to hide the section entirely. */
  openTabs?: OpenEditorTab[];
  /** Called when the user clicks the close (x) button on an open-editor row. */
  onCloseTab?: (fileId: string) => void;

  // ===== ADDED: Workspace root path from parent =====
  workspaceRootPath?: string | null;
}

type PendingAction =
  | { kind: "file"; parentId: string }
  | { kind: "folder"; parentId: string }
  | { kind: "rename"; targetId: string; targetName: string }
  | { kind: "delete"; targetId: string; targetName: string }
  | null;

interface MenuState {
  x: number;
  y: number;
  item: FileItem;
}

// ===== NEW: Custom tooltip state shape, replaces native `title` attribute
// on tree rows so we can style it (rounded corners, theme colors, etc.)
// instead of relying on the browser's unstyleable native tooltip. =====
interface CustomTooltipState {
  text: string;
  x: number;
  y: number;
}

// Helper to count total items for status bar
const countItems = (items: FileItem[]): number => {
  let count = items.length;
  for (const item of items) {
    if (item.children) {
      count += countItems(item.children);
    }
  }
  return count;
};

// --- Pure helpers moved outside the component so they aren't re-created on every render ---

const findItem = (items: FileItem[], id: string): FileItem | null => {
  for (const item of items) {
    if (item.id === id) return item;
    if (item.children) {
      const found = findItem(item.children, id);
      if (found) return found;
    }
  }
  return null;
};

const isSameOrDescendant = (
  items: FileItem[],
  ancestorId: string,
  id: string,
): boolean => {
  const ancestor = findItem(items, ancestorId);
  if (!ancestor) return false;
  if (ancestor.id === id) return true;
  const search = (node: FileItem): boolean => {
    if (node.id === id) return true;
    if (node.children) {
      return node.children.some(search);
    }
    return false;
  };
  return search(ancestor);
};

const filterItems = (items: FileItem[], query: string): FileItem[] => {
  if (!query.trim()) return items;

  const lowerQuery = query.toLowerCase();
  const filterRecursive = (item: FileItem): FileItem | null => {
    const nameMatches = item.name.toLowerCase().includes(lowerQuery);
    let filteredChildren: FileItem[] | undefined;

    if (item.children) {
      filteredChildren = item.children
        .map((child) => filterRecursive(child))
        .filter((child): child is FileItem => child !== null);
    }

    if (nameMatches || (filteredChildren && filteredChildren.length > 0)) {
      return {
        ...item,
        children: filteredChildren || item.children,
      };
    }
    return null;
  };

  return items
    .map((item) => filterRecursive(item))
    .filter((item): item is FileItem => item !== null);
};

const sortItems = (items: FileItem[], sortOrder: "asc" | "desc" | null): FileItem[] => {
  const sorted = [...items].sort((a, b) => {
    // Folders first
    if (a.type === "folder" && b.type === "file") return -1;
    if (a.type === "file" && b.type === "folder") return 1;

    // Then sort by name
    const nameCompare = a.name.toLowerCase().localeCompare(b.name.toLowerCase());
    if (sortOrder === "desc") return -nameCompare;
    return nameCompare;
  });

  return sorted.map((item) => ({
    ...item,
    children: item.children ? sortItems(item.children, sortOrder) : undefined,
  }));
};

const FileExplorer: React.FC<FileExplorerProps> = ({
  files,
  onFileSelect,
  onFolderToggle,
  onFileCreate,
  onFolderCreate,
  onFileDelete,
  onFileRename,
  onFileDuplicate,
  onFileCopy,
  onFileCut,
  onFilePaste,
  onFileMove,
  onRevealInExplorer,
  onOpenWithDefaultApp,
  onOpenInTerminal,
  onCopyPath,
  onCopyRelativePath,
  onRunFile,
  onAddToChat,
  onFindReferences,
  hasClipboardItem,
  expandedFolders: expandedFoldersProp,
  onToggleFolder: onToggleFolderProp,
  selectedFileId,
  emptyStateAction,
  triggerNewFile,
  triggerNewFolder,
  activeEditor,
  activeMonaco,
  activeFileInfo,
  onOpenDiff,
  onOpenFile,
  registerSaveRecorder,
  showOutline = true,
  showTimeline = true,
  unsavedFileIds,
  rootFolderName = null,
  openTabs = [],
  onCloseTab,
  workspaceRootPath = null, // ===== ADDED: new prop =====
}) => {
  // ===== ADDED: Workspace store hooks =====
  const { workspacePath } = useWorkspaceStore();
  const iconThemeId = useIconThemeId();

  // --- FIX: support both controlled (parent-owned) and uncontrolled
  // (internal) expanded-folder state. Previously this component ALWAYS
  // used local state and silently ignored the expandedFolders/onToggleFolder
  // props declared in the interface. That meant if the parent unmounted
  // FileExplorer when switching activity-bar views (Explorer -> Search ->
  // Git -> back to Explorer), the internal state was destroyed and the tree
  // reset to collapsed every time. Now, if the parent passes both props,
  // this component defers entirely to the parent's state, which the parent
  // can keep alive across view switches (e.g. by never unmounting this
  // component and toggling visibility with CSS instead). If the parent
  // doesn't pass these props, the component falls back to local state as
  // before, so existing usages keep working unmodified. ---
  const [internalExpandedFolders, setInternalExpandedFolders] = useState<Set<string>>(
    new Set(["1"]),
  );
  const isControlled = expandedFoldersProp !== undefined && onToggleFolderProp !== undefined;
  const expandedFolders = isControlled ? expandedFoldersProp! : internalExpandedFolders;

  const [hoveredItem, setHoveredItem] = useState<string | null>(null);
  const [openEditorsCollapsed, setOpenEditorsCollapsed] = useState(true);
  const [hoveredOpenTab, setHoveredOpenTab] = useState<string | null>(null);
  const [pendingAction, setPendingAction] = useState<PendingAction>(null);
  const [inputValue, setInputValue] = useState("");
  const [menuState, setMenuState] = useState<MenuState | null>(null);

  // ===== NEW: Custom rounded tooltip state (replaces native `title` attr
  // on file/folder rows, which the browser renders with square corners
  // that can't be styled via CSS). =====
  const [customTooltip, setCustomTooltip] = useState<CustomTooltipState | null>(null);
  const tooltipShowTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // --- drag and drop state ---
  const draggedIdRef = useRef<string | null>(null);
  const [draggedId, setDraggedId] = useState<string | null>(null);
  const [dropTargetId, setDropTargetId] = useState<string | null>(null);

  // --- search/filter state ---
  const [searchQuery, setSearchQuery] = useState("");
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const searchInputRef = useRef<HTMLInputElement>(null);

  // --- sort state ---
  const [sortOrder, setSortOrder] = useState<"asc" | "desc" | null>(null);

  // ===== GIT DECORATION INTEGRATION =====
  const gitStatus = useGitStore((state) => state.status);
  const currentWorkspacePath = workspacePath || workspaceRootPath;

  const gitDecorationMap = useMemo(() => {
    return buildGitDecorationMap(gitStatus, currentWorkspacePath);
  }, [gitStatus, currentWorkspacePath]);

  // Refresh Git status on mount or workspace change
  useEffect(() => {
    if (currentWorkspacePath) {
      void useGitStore.getState().refresh(currentWorkspacePath);
    }
  }, [currentWorkspacePath]);

  // Auto-refresh Git status on window focus
  useEffect(() => {
    const handleFocus = () => {
      if (currentWorkspacePath) {
        void useGitStore.getState().refresh(currentWorkspacePath);
      }
    };
    window.addEventListener("focus", handleFocus);
    return () => window.removeEventListener("focus", handleFocus);
  }, [currentWorkspacePath]);

  // --- Ref to track trigger changes - FIX: prevent unwanted triggers ---
  const lastTriggerNewFile = useRef<number | undefined>(triggerNewFile);
  const lastTriggerNewFolder = useRef<number | undefined>(triggerNewFolder);

  // --- PERF FIX #1: memoize filtered+sorted tree. Without this, every
  // keystroke/hover/state change was re-running a deep recursive sort+filter
  // over all 15,675 items, on every single render. This is very likely the
  // dominant cause of "create/delete feels slow" — the UI thread was busy
  // re-sorting the entire tree after every state update triggered by your
  // create/delete flow, not the create/delete operation itself. ---
  const displayedFiles = useMemo(() => {
    const withDeleted = injectDeletedGitNodes(files, gitStatus, currentWorkspacePath);
    const filtered = searchQuery ? filterItems(withDeleted, searchQuery) : withDeleted;
    return sortItems(filtered, sortOrder);
  }, [files, searchQuery, sortOrder, gitStatus, currentWorkspacePath]);

  const toggleFolder = useCallback((folderId: string) => {
    if (isControlled) {
      onToggleFolderProp!(folderId);
    } else {
      setInternalExpandedFolders((prev) => {
        const newSet = new Set(prev);
        if (newSet.has(folderId)) {
          newSet.delete(folderId);
        } else {
          newSet.add(folderId);
        }
        return newSet;
      });
    }
    const folder = findItem(files, folderId);
    if (folder && onFolderToggle) {
      onFolderToggle(folder);
    }
  }, [files, onFolderToggle, isControlled, onToggleFolderProp]);

  const getFileIcon = (fileName: string) => getFileIconFromMap(fileName, iconThemeId);

  // ===== NEW: Tooltip show/hide helpers. Shown after a short delay (VS
  // Code-style hover delay) so it doesn't flash while quickly scanning the
  // tree, and cleared immediately on leave. =====
  const TOOLTIP_DELAY_MS = 350;

  const showTooltipFor = useCallback((el: HTMLElement, text: string) => {
    if (tooltipShowTimer.current) {
      clearTimeout(tooltipShowTimer.current);
      tooltipShowTimer.current = null;
    }
    tooltipShowTimer.current = setTimeout(() => {
      const rect = el.getBoundingClientRect();
      setCustomTooltip({
        text,
        x: rect.left + 12,
        y: rect.bottom + 4,
      });
    }, TOOLTIP_DELAY_MS);
  }, []);

  const hideTooltip = useCallback(() => {
    if (tooltipShowTimer.current) {
      clearTimeout(tooltipShowTimer.current);
      tooltipShowTimer.current = null;
    }
    setCustomTooltip(null);
  }, []);

  useEffect(() => {
    return () => {
      if (tooltipShowTimer.current) clearTimeout(tooltipShowTimer.current);
    };
  }, []);

  // --- Create actions ---
  const startCreateFile = useCallback((parentId: string) => {
    setPendingAction((prev) => {
      if (prev && (prev.kind === "file" || prev.kind === "folder")) return prev;
      return { kind: "file", parentId };
    });
    setInputValue("");
    const expandParent = (id: string) => {
      if (isControlled) {
        if (!expandedFoldersProp!.has(id)) onToggleFolderProp!(id);
      } else {
        setInternalExpandedFolders((prev) => new Set(prev).add(id));
      }
    };
    expandParent(parentId);
    if (parentId === "root" && files[0]) {
      expandParent(files[0].id);
    }
  }, [files, isControlled, expandedFoldersProp, onToggleFolderProp]);

  const startCreateFolder = useCallback((parentId: string) => {
    setPendingAction((prev) => {
      if (prev && (prev.kind === "file" || prev.kind === "folder")) return prev;
      return { kind: "folder", parentId };
    });
    setInputValue("");
    const expandParent = (id: string) => {
      if (isControlled) {
        if (!expandedFoldersProp!.has(id)) onToggleFolderProp!(id);
      } else {
        setInternalExpandedFolders((prev) => new Set(prev).add(id));
      }
    };
    expandParent(parentId);
    if (parentId === "root" && files[0]) {
      expandParent(files[0].id);
    }
  }, [files, isControlled, expandedFoldersProp, onToggleFolderProp]);

  const startDelete = useCallback((targetId: string, targetName: string) => {
    setPendingAction({ kind: "delete", targetId, targetName });
  }, []);

  const startRename = useCallback((targetId: string, targetName: string) => {
    setPendingAction({ kind: "rename", targetId, targetName });
    setInputValue(targetName);
  }, []);

  const cancelPending = useCallback(() => {
    setPendingAction(null);
    setInputValue("");
  }, []);

  // --- Effects for triggers - FIXED: Only trigger when explicitly requested ---
  useEffect(() => {
    if (triggerNewFile !== undefined && triggerNewFile !== lastTriggerNewFile.current) {
      lastTriggerNewFile.current = triggerNewFile;
      if (!pendingAction || (pendingAction.kind !== "file" && pendingAction.kind !== "folder")) {
        startCreateFile("root");
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [triggerNewFile]);

  useEffect(() => {
    if (triggerNewFolder !== undefined && triggerNewFolder !== lastTriggerNewFolder.current) {
      lastTriggerNewFolder.current = triggerNewFolder;
      if (!pendingAction || (pendingAction.kind !== "file" && pendingAction.kind !== "folder")) {
        startCreateFolder("root");
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [triggerNewFolder]);

  // --- Search/filter ---
  const toggleSearch = () => {
    setIsSearchOpen(!isSearchOpen);
    if (!isSearchOpen) {
      setTimeout(() => searchInputRef.current?.focus(), 100);
    } else {
      setSearchQuery("");
    }
  };

  // --- PERF FIX #2: create/delete/rename fire the callback immediately and
  // clear pending state in the same tick. If your onFileCreate/onFileDelete
  // handlers (passed down from the parent) do a synchronous full-tree
  // rebuild, a blocking IPC/backend round trip, or re-read the whole
  // 15k-item tree from disk, THAT is where the actual multi-second delay is
  // coming from — this component can't fix that part since it doesn't own
  // that logic. See note below the file. ---
  const confirmPending = useCallback(() => {
    if (!pendingAction) return;

    if (pendingAction.kind === "file") {
      const name = inputValue.trim();
      if (name && onFileCreate) {
        onFileCreate(pendingAction.parentId, name);
      }
    } else if (pendingAction.kind === "folder") {
      const name = inputValue.trim();
      if (name && onFolderCreate) {
        onFolderCreate(pendingAction.parentId, name);
      }
    } else if (pendingAction.kind === "delete") {
      if (onFileDelete) {
        onFileDelete(pendingAction.targetId);
      }
    } else if (pendingAction.kind === "rename") {
      const name = inputValue.trim();
      if (name && name !== pendingAction.targetName && onFileRename) {
        onFileRename(pendingAction.targetId, name);
      }
    }

    cancelPending();
  }, [pendingAction, inputValue, onFileCreate, onFolderCreate, onFileDelete, onFileRename, cancelPending]);

  const handleInputKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    e.stopPropagation();
    if (e.key === "Enter") {
      confirmPending();
    } else if (e.key === "Escape") {
      cancelPending();
    }
  };

  // --- Render inline input ---
  const renderInlineInputRow = (level: number, renameIcon?: React.ReactNode) => {
    if (!pendingAction || pendingAction.kind === "delete") return null;

    return (
      <div
        className="flex items-center gap-1.5 px-2 py-0.5 relative"
        style={{ paddingLeft: `${level * 16 + 12}px` }}
      >
        <span className="flex-shrink-0">
          {pendingAction.kind === "rename"
            ? renameIcon ?? <File size={14} style={{ color: "var(--vsc-description-foreground)" }} />
            : pendingAction.kind === "folder" ? (
              <Folder size={14} style={{ color: "var(--vsc-folder-closed)" }} />
            ) : (
              <File size={14} style={{ color: "var(--vsc-description-foreground)" }} />
            )}
        </span>
        <input
          ref={(el) => {
            if (el && document.activeElement !== el) el.focus();
          }}
          type="text"
          value={inputValue}
          onChange={(e) => setInputValue(e.target.value)}
          onKeyDown={handleInputKeyDown}
          onBlur={() => {
            if (pendingAction?.kind !== "rename") {
              cancelPending();
            }
          }}
          onClick={(e) => e.stopPropagation()}
          onFocus={(e) => {
            if (pendingAction?.kind === "rename") {
              const dotIndex = pendingAction.targetName.lastIndexOf(".");
              const selectEnd = dotIndex > 0 ? dotIndex : pendingAction.targetName.length;
              e.currentTarget.setSelectionRange(0, selectEnd);
            } else {
              e.currentTarget.select();
            }
          }}
          placeholder={
            pendingAction.kind === "folder" ? "Folder name" : "File name"
          }
          className="flex-1 min-w-0 rounded px-1.5 py-0.5 text-xs outline-none"
          style={{
            backgroundColor: "var(--vsc-input-background)",
            color: "var(--vsc-input-foreground)",
            borderColor: "var(--vsc-input-focus-border)",
            border: "1px solid var(--vsc-input-focus-border)",
          }}
        />
      </div>
    );
  };

  // --- Drag and drop handlers ---
  const handleDragStart = (e: React.DragEvent, item: FileItem) => {
    e.stopPropagation();
    draggedIdRef.current = item.id;
    setDraggedId(item.id);
    e.dataTransfer.effectAllowed = "move";
    e.dataTransfer.setData("text/plain", item.id);
  };

  const handleDragOverItem = (e: React.DragEvent, item: FileItem) => {
    e.preventDefault();
    e.stopPropagation();
    const sourceId = draggedIdRef.current;
    if (!sourceId) return;

    if (item.type !== "folder") {
      e.dataTransfer.dropEffect = "none";
      return;
    }
    if (isSameOrDescendant(files, sourceId, item.id)) {
      e.dataTransfer.dropEffect = "none";
      return;
    }

    e.dataTransfer.dropEffect = "move";
    if (dropTargetId !== item.id) {
      setDropTargetId(item.id);
    }
  };

  const handleDragLeaveItem = (item: FileItem) => {
    setDropTargetId((cur) => (cur === item.id ? null : cur));
  };

  const handleDropOnItem = (e: React.DragEvent, item: FileItem) => {
    e.preventDefault();
    e.stopPropagation();
    const sourceId = draggedIdRef.current;
    resetDragState();

    if (!sourceId || item.type !== "folder") return;
    if (sourceId === item.id) return;
    if (isSameOrDescendant(files, sourceId, item.id)) return;

    if (isControlled) {
      if (!expandedFoldersProp!.has(item.id)) onToggleFolderProp!(item.id);
    } else {
      setInternalExpandedFolders((prev) => new Set(prev).add(item.id));
    }
    onFileMove?.(sourceId, item.id);
  };

  const handleDragEnd = () => {
    resetDragState();
  };

  const resetDragState = () => {
    draggedIdRef.current = null;
    setDraggedId(null);
    setDropTargetId(null);
  };

  // --- Root drop zone ---
  const handleRootDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    if (!draggedIdRef.current) return;
    e.dataTransfer.dropEffect = "move";
    if (dropTargetId !== "root") setDropTargetId("root");
  };

  const handleRootDrop = (e: React.DragEvent) => {
    e.preventDefault();
    const sourceId = draggedIdRef.current;
    resetDragState();
    if (!sourceId) return;
    onFileMove?.(sourceId, "root");
  };

  // --- Context menu ---
  const buildContextMenuItems = (item: FileItem): ContextMenuItem[] => {
    const isFile = item.type === "file";
    const items: ContextMenuItem[] = [];

    // ===== GIT ACTIONS SECTION =====
    const currentStatus = useGitStore.getState().status;
    const git = window.electronAPI?.git;

    if (currentStatus?.isRepository && currentWorkspacePath && git) {
      const decoration = getGitDecorationForItem(item, gitDecorationMap, currentStatus.repositoryRoot || currentWorkspacePath);

      if (decoration && !decoration.isFolder && decoration.gitFile) {
        const gitFile = decoration.gitFile;
        const isStaged = gitFile.staged;
        const isUntracked = gitFile.untracked;
        const isConflicted = currentStatus.conflicts?.includes(gitFile.path);

        items.push({
          id: "git-open-changes",
          label: "Open Changes",
          icon: <FileCode2 size={14} />,
          onClick: async () => {
            const result = await git.diff(currentWorkspacePath, gitFile.path, isStaged);
            if (result.success) {
              onOpenDiff?.(
                gitFile.path,
                gitFile.path.split(/[\\/]/).pop() || gitFile.path,
                result.oldContent || "",
                result.newContent || "",
                `Diff: ${gitFile.path}`
              );
            }
          },
        });

        if (isConflicted) {
          items.push({
            id: "git-resolve-current",
            label: "Accept Current Change",
            onClick: async () => {
              await git.resolveConflict(currentWorkspacePath, gitFile.path, "current");
              void useGitStore.getState().refresh(currentWorkspacePath);
            },
          });
          items.push({
            id: "git-resolve-incoming",
            label: "Accept Incoming Change",
            onClick: async () => {
              await git.resolveConflict(currentWorkspacePath, gitFile.path, "incoming");
              void useGitStore.getState().refresh(currentWorkspacePath);
            },
          });
        }

        if (isStaged) {
          items.push({
            id: "git-unstage",
            label: "Unstage Changes",
            icon: <Minus size={14} />,
            onClick: async () => {
              await git.unstage(currentWorkspacePath, gitFile.path);
              void useGitStore.getState().refresh(currentWorkspacePath);
            },
          });
        } else {
          items.push({
            id: "git-stage",
            label: "Stage Changes",
            icon: <Plus size={14} />,
            onClick: async () => {
              await git.stage(currentWorkspacePath, [gitFile.path]);
              void useGitStore.getState().refresh(currentWorkspacePath);
            },
          });
        }

        items.push({
          id: "git-discard",
          label: isUntracked ? "Delete Untracked File" : "Discard Changes",
          icon: <RotateCcw size={14} />,
          onClick: async () => {
            await git.discard(currentWorkspacePath, gitFile.path, true);
            void useGitStore.getState().refresh(currentWorkspacePath);
          },
        });

        items.push({ id: "git-sep-top", separator: true });
      }
    }

    if (isFile) {
      items.push({
        id: "run",
        label: "Run Code",
        icon: <Play size={14} />,
        shortcut: "Ctrl+Alt+N",
        onClick: () => onRunFile?.(item.id),
      });
      items.push({
        id: "open-side",
        label: "Open to the Side",
        icon: <PanelRightOpen size={14} />,
        shortcut: "Ctrl+Enter",
        onClick: () => onFileSelect?.(item),
      });
      items.push({
        id: "open-with",
        label: "Open With...",
        icon: <MonitorPlay size={14} />,
        onClick: () => onOpenWithDefaultApp?.(item.id),
      });

      // Live Server is intentionally offered only for the conventional
      // HTML entry point. Other source files keep the normal editor menu.
      if (item.name.toLowerCase() === "index.html") {
        items.push({
          id: "open-live-server",
          label: "Open with Live Server",
          icon: <MonitorPlay size={14} />,
          onClick: () => {
            window.dispatchEvent(new CustomEvent("openLiveServer", {
              detail: { path: item.path },
            }));
          },
        });
      }
    } else {
      items.push({
        id: "open-in-terminal",
        label: "Open in Integrated Terminal",
        icon: <Terminal size={14} />,
        onClick: () => onOpenInTerminal?.(item.id),
      });
    }

    items.push({
      id: "reveal",
      label: "Reveal in File Explorer",
      icon: <RevealIcon size={14} />,
      shortcut: "Shift+Alt+R",
      onClick: () => onRevealInExplorer?.(item.id),
    });

    if (isFile) {
      items.push({
        id: "open-terminal-here",
        label: "Open in Integrated Terminal",
        icon: <Terminal size={14} />,
        onClick: () => onOpenInTerminal?.(item.id),
      });
    }

    if (item.type === "folder") {
      items.push({ id: "sep-newitem", separator: true });
      items.push({
        id: "new-file-in-folder",
        label: "New File...",
        icon: <Plus size={14} />,
        onClick: () => startCreateFile(item.id),
      });
      items.push({
        id: "new-folder-in-folder",
        label: "New Folder...",
        icon: <FolderPlus size={14} />,
        onClick: () => startCreateFolder(item.id),
      });
    }

    items.push({ id: "sep-1", separator: true });

    items.push({
      id: "share",
      label: "Share",
      icon: <Share2 size={14} />,
      submenu: [
        {
          id: "copy-path-share",
          label: "Copy Path",
          icon: <Copy size={14} />,
          onClick: () => onCopyPath?.(item.id),
        },
        {
          id: "copy-relative-share",
          label: "Copy Relative Path",
          icon: <ClipboardCopy size={14} />,
          onClick: () => onCopyRelativePath?.(item.id),
        },
      ],
    });

    items.push({ id: "sep-2", separator: true });

    items.push({
      id: "select-compare",
      label: "Select for Compare",
      icon: <FileSearch size={14} />,
      onClick: () => onAddToChat?.(item.id),
    });

    items.push({ id: "sep-3", separator: true });

    items.push({
      id: "find-references",
      label: "Find File References",
      icon: <FileSearch size={14} />,
      onClick: () => onFindReferences?.(item.id),
    });

    items.push({ id: "sep-4", separator: true });

    items.push({
      id: "open-timeline",
      label: "Open Timeline",
      icon: <Clock size={14} />,
      onClick: () => onFindReferences?.(item.id),
    });

    items.push({ id: "sep-5", separator: true });

    items.push({
      id: "add-to-chat",
      label: "Add File to Chat",
      icon: <MessageSquarePlus size={14} />,
      onClick: () => onAddToChat?.(item.id),
    });

    items.push({ id: "sep-6", separator: true });

    items.push({
      id: "cut",
      label: "Cut",
      icon: <Scissors size={14} />,
      shortcut: "Ctrl+X",
      onClick: () => onFileCut?.(item.id),
    });
    items.push({
      id: "copy",
      label: "Copy",
      icon: <Copy size={14} />,
      shortcut: "Ctrl+C",
      onClick: () => onFileCopy?.(item.id),
    });
    items.push({
      id: "paste",
      label: "Paste",
      icon: <Clipboard size={14} />,
      shortcut: "Ctrl+V",
      disabled: !hasClipboardItem,
      onClick: () =>
        onFilePaste?.(item.type === "folder" ? item.id : "root"),
    });

    items.push({ id: "sep-7", separator: true });

    items.push({
      id: "copy-path",
      label: "Copy Path",
      icon: <Copy size={14} />,
      shortcut: "Shift+Alt+C",
      onClick: () => onCopyPath?.(item.id),
    });
    items.push({
      id: "copy-relative-path",
      label: "Copy Relative Path",
      icon: <ClipboardCopy size={14} />,
      shortcut: "Ctrl+K Ctrl+Shift+C",
      onClick: () => onCopyRelativePath?.(item.id),
    });

    items.push({ id: "sep-8", separator: true });

    items.push({
      id: "rename",
      label: "Rename...",
      icon: <Edit3 size={14} />,
      shortcut: "F2",
      onClick: () => startRename(item.id, item.name),
    });
    items.push({
      id: "duplicate",
      label: "Duplicate",
      icon: <Copy size={14} />,
      onClick: () => onFileDuplicate?.(item.id),
    });
    items.push({
      id: "delete",
      label: "Delete",
      icon: <Trash2 size={14} />,
      shortcut: "Del",
      danger: true,
      onClick: () => startDelete(item.id, item.name),
    });

    return items;
  };

  // --- Render file tree with VS Code tree lines ---
  // NOTE: consumes the memoized `displayedFiles` at the top-level call site
  // rather than re-filtering/re-sorting recursively on every call.
  const renderFileTree = (items: FileItem[], level: number = 0) => {
    return items.map((item, index) => {
      const isExpanded = expandedFolders.has(item.id);
      const isSelected = selectedFileId === item.id;
      const isHovered = hoveredItem === item.id;
      const isPendingCreateParent =
        (pendingAction?.kind === "file" || pendingAction?.kind === "folder") &&
        pendingAction.parentId === item.id;
      const isRenamingThis =
        pendingAction?.kind === "rename" && pendingAction.targetId === item.id;
      const isBeingDragged = draggedId === item.id;
      const isDropTarget = dropTargetId === item.id && item.type === "folder";
      const isLastItem = index === items.length - 1;

      if (isRenamingThis) {
        return (
          <div key={item.id}>
            {renderInlineInputRow(
              level,
              item.type === "folder" ? (
                getFolderIcon(item.name, isExpanded, iconThemeId)
              ) : (
                getFileIcon(item.name)
              ),
            )}
            {item.type === "folder" && isExpanded && item.children && (
              <div>{renderFileTree(item.children, level + 1)}</div>
            )}
          </div>
        );
      }

      return (
        <div key={item.id}>
          <div
            draggable
            onDragStart={(e) => handleDragStart(e, item)}
            onDragOver={(e) => handleDragOverItem(e, item)}
            onDragLeave={() => handleDragLeaveItem(item)}
            onDrop={(e) => handleDropOnItem(e, item)}
            onDragEnd={handleDragEnd}
            className="flex items-center gap-0.5 px-2 py-0.5 cursor-pointer group relative"
            style={{
  paddingLeft: `${level * 16 + 8}px`,
  marginLeft: "4px",
  marginRight: "4px",
  width: "calc(100% - 8px)",
  borderRadius: "7px",
  backgroundColor: isSelected
    ? "var(--vsc-menu-selection-background)"
    : isHovered
      ? "var(--vsc-menu-background)"
      : "transparent",
  color: isSelected
    ? "var(--vsc-menu-selection-foreground)"
    : isHovered
      ? "var(--vsc-foreground)"
      : "var(--vsc-foreground)",
  opacity: isBeingDragged ? 0.4 : 1,
  outline: isDropTarget ? "1px solid var(--vsc-quick-input-list-focus-background)" : "none",
  outlineOffset: "-1px",
  transition: isBeingDragged || isDropTarget ? 'none' : 'background-color 0.15s ease',
}}
            onClick={() => {
              if (item.type === "folder") {
                toggleFolder(item.id);
              } else if (onFileSelect) {
                onFileSelect(item);
              }
            }}
            onContextMenu={(e) => {
              e.preventDefault();
              e.stopPropagation();
              hideTooltip();
              setMenuState({ x: e.clientX, y: e.clientY, item });
            }}
            onMouseEnter={(e) => {
              setHoveredItem(item.id);
              const gitDecoration = getGitDecorationForItem(item, gitDecorationMap, gitStatus?.repositoryRoot || currentWorkspacePath);
              const tooltipText = gitDecoration
                ? `${item.type === "folder" ? "Folder" : "File"}: ${item.name} (${gitDecoration.label})`
                : item.type === "folder" ? `Folder: ${item.name}` : `File: ${item.name}`;
              showTooltipFor(e.currentTarget, tooltipText);
            }}
            onMouseLeave={() => {
              setHoveredItem(null);
              hideTooltip();
            }}
          >
            {/* VS Code tree lines - vertical lines */}
            {level > 0 && (
              <div className="absolute top-0 left-0 w-[16px] h-full pointer-events-none">
                {Array.from({ length: level }).map((_, i) => {
                  const isLastInParent = isLastItem && i === level - 1;
                  const leftPos = i * 16 + 8;

                  return (
                    <div
                      key={i}
                      className="absolute top-0 bottom-0"
                      style={{
                        left: `${leftPos}px`,
                        height: isLastInParent ? '50%' : '100%',
                        borderRight: `1px solid var(--vsc-side-bar-border)`,
                      }}
                    />
                  );
                })}

                {!isLastItem ? (
                  <div
                    className="absolute"
                    style={{
                      left: `${(level - 1) * 16 + 8}px`,
                      top: '0',
                      bottom: '50%',
                      width: '8px',
                      borderLeft: `1px solid var(--vsc-side-bar-border)`,
                    }}
                  />
                ) : (
                  <div
                    className="absolute"
                    style={{
                      left: `${(level - 1) * 16 + 8}px`,
                      top: '0',
                      height: '50%',
                      width: '8px',
                      borderLeft: `1px solid var(--vsc-side-bar-border)`,
                    }}
                  />
                )}
              </div>
            )}

            {/* Folder expand/collapse icon */}
            {item.type === "folder" && (
              <span className="flex-shrink-0 w-4 h-4 flex items-center justify-center relative z-10">
                {isExpanded ? (
                  <ChevronDown size={12} style={{ color: "var(--vsc-description-foreground)" }} />
                ) : (
                  <ChevronRight size={12} style={{ color: "var(--vsc-description-foreground)" }} />
                )}
              </span>
            )}

            {/* File/folder icon */}
            <span className="flex-shrink-0 w-4 h-4 flex items-center justify-center relative z-10">
              {item.type === "folder" ? (
                getFolderIcon(item.name, isExpanded, iconThemeId)
              ) : (
                getFileIcon(item.name)
              )}
            </span>

            {/* File/folder name */}
            {(() => {
              const gitDecoration = getGitDecorationForItem(item, gitDecorationMap, gitStatus?.repositoryRoot || currentWorkspacePath);

              return (
                <>
                  <span
                    className="text-xs truncate relative z-10 flex-1 min-w-0"
                    style={{
                      color: isSelected
                        ? "var(--vsc-menu-selection-foreground)"
                        : gitDecoration
                          ? gitDecoration.color
                          : "var(--vsc-foreground)",
                    }}
                  >
                    {searchQuery && item.name.toLowerCase().includes(searchQuery.toLowerCase()) ? (
                      <span dangerouslySetInnerHTML={{
                        __html: item.name.replace(
                          new RegExp(searchQuery, 'gi'),
                          (match) => `<mark style="background-color:var(--vsc-quick-input-list-focus-background);color:var(--vsc-foreground);padding:0 2px;border-radius:2px;">${match}</mark>`
                        )
                      }} />
                    ) : (
                      item.name
                    )}
                  </span>

                  {/* Git Status Badge Decoration - VS Code Style */}
                  {gitDecoration && (
                    <span
                      className="font-mono text-[11px] font-semibold px-1 select-none flex-shrink-0 relative z-10 ml-1"
                      style={{
                        color: gitDecoration.color,
                        opacity: gitDecoration.isFolder ? 0.75 : 1,
                      }}
                      title={gitDecoration.label}
                      onClick={(e) => {
                        if (!gitDecoration.isFolder && gitDecoration.gitFile && onOpenDiff && currentWorkspacePath) {
                          e.stopPropagation();
                          window.electronAPI?.git?.diff(
                            currentWorkspacePath,
                            gitDecoration.gitFile.path,
                            gitDecoration.gitFile.staged
                          ).then((res) => {
                            if (res?.success) {
                              onOpenDiff(
                                gitDecoration.gitFile!.path,
                                gitDecoration.gitFile!.path.split(/[\\/]/).pop() || gitDecoration.gitFile!.path,
                                res.oldContent || '',
                                res.newContent || '',
                                `Diff: ${gitDecoration.gitFile!.path}`
                              );
                            }
                          });
                        }
                      }}
                    >
                      {gitDecoration.code}
                    </span>
                  )}
                </>
              );
            })()}

            {/* Unsaved-changes dot indicator — VS Code style.
                Hidden on hover so it doesn't collide with the action icons,
                exactly like real VS Code's explorer behavior. */}
            {item.type === "file" && unsavedFileIds?.has(item.id) && !isHovered && !pendingAction && (
              <span
                className="flex-shrink-0 relative z-10"
                style={{
                  width: 8,
                  height: 8,
                  borderRadius: "50%",
                  backgroundColor: "var(--vsc-foreground)",
                  opacity: 0.75,
                  marginLeft: "auto",
                  marginRight: 6,
                }}
                title="Unsaved changes"
              />
            )}

            {/* VS Code-like action buttons on hover */}
            {isHovered && !pendingAction && (
              <div className="ml-auto flex items-center gap-0.5 opacity-70 hover:opacity-100 transition-opacity relative z-10">
                {item.type === "folder" && (
                  <>
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        startCreateFile(item.id);
                      }}
                      className="p-0.5 rounded transition-colors duration-150"
                      style={{ color: "var(--vsc-description-foreground)" }}
                      onMouseEnter={(e) => {
                        e.currentTarget.style.backgroundColor = "var(--vsc-input-background)";
                      }}
                      onMouseLeave={(e) => {
                        e.currentTarget.style.backgroundColor = "transparent";
                      }}
                      title="New File"
                    >
                      <Plus size={12} />
                    </button>
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        startCreateFolder(item.id);
                      }}
                      className="p-0.5 rounded transition-colors duration-150"
                      style={{ color: "var(--vsc-description-foreground)" }}
                      onMouseEnter={(e) => {
                        e.currentTarget.style.backgroundColor = "var(--vsc-input-background)";
                      }}
                      onMouseLeave={(e) => {
                        e.currentTarget.style.backgroundColor = "transparent";
                      }}
                      title="New Folder"
                    >
                      <FolderPlus size={12} />
                    </button>
                  </>
                )}
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    setMenuState({ x: e.clientX, y: e.clientY, item });
                  }}
                  className="p-0.5 rounded transition-colors duration-150"
                  style={{ color: "var(--vsc-description-foreground)" }}
                  onMouseEnter={(e) => {
                    e.currentTarget.style.backgroundColor = "var(--vsc-input-background)";
                  }}
                  onMouseLeave={(e) => {
                    e.currentTarget.style.backgroundColor = "transparent";
                  }}
                  title="More Actions"
                >
                  <MoreVertical size={12} />
                </button>
                {item.type === "file" && onFileDelete && (
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      startDelete(item.id, item.name);
                    }}
                    className="p-0.5 rounded transition-colors duration-150"
                    style={{ color: "var(--vsc-description-foreground)" }}
                    onMouseEnter={(e) => {
                      e.currentTarget.style.backgroundColor = "var(--vsc-error-background)";
                      e.currentTarget.style.color = "var(--vsc-error-foreground)";
                    }}
                    onMouseLeave={(e) => {
                      e.currentTarget.style.backgroundColor = "transparent";
                      e.currentTarget.style.color = "var(--vsc-description-foreground)";
                    }}
                    title="Delete File"
                  >
                    <Trash2 size={12} />
                  </button>
                )}
              </div>
            )}
          </div>

          {/* Render children with VS Code tree lines */}
          {item.type === "folder" && isExpanded && (
            <div>
              {item.children && renderFileTree(item.children, level + 1)}
              {isPendingCreateParent && renderInlineInputRow(level + 1)}
            </div>
          )}
        </div>
      );
    });
  };

  // --- Toggle sort order ---
  const toggleSort = () => {
    if (sortOrder === null) setSortOrder("asc");
    else if (sortOrder === "asc") setSortOrder("desc");
    else setSortOrder(null);
  };

  const totalItems = files.length > 0 ? countItems(files) : 0;
  const unsavedCount = unsavedFileIds?.size ?? 0;

  return (
    <div
      className="file-explorer flex flex-col"
      style={{
        height: "calc(100% - 8px)",
        minHeight: 0,
        maxHeight: "calc(100% - 8px)",
        backgroundColor: "var(--vsc-side-bar-background)",
        color: "var(--vsc-foreground)",
        borderRadius: "8px",
        border: "1px solid var(--vsc-side-bar-border)",
        overflow: "hidden",
        boxShadow: "0 4px 24px rgba(0, 0, 0, 0.08), 0 1px 4px rgba(0, 0, 0, 0.04)",
        margin: "4px 0 4px 4px",
        flexShrink: 0,
      }}
    >
      {/* VS Code-like header with actions */}
      <div
        className="flex items-center justify-between px-4 py-2 flex-shrink-0"
        style={{
          borderBottom: "1px solid var(--vsc-side-bar-border)",
          backgroundColor: "var(--vsc-side-bar-background)",
        }}
      >
        <span
          className="text-xs font-semibold uppercase tracking-wider truncate min-w-0"
          style={{ color: "var(--vsc-description-foreground)" }}
        >
          EXPLORER
        </span>
        <div className="flex items-center gap-0.5 flex-shrink-0">
          <button
            type="button"
            className="p-1.5 rounded transition-colors duration-150"
            style={{
              backgroundColor: isSearchOpen ? "var(--vsc-input-background)" : "transparent",
              color: "var(--vsc-description-foreground)",
            }}
            onMouseEnter={(e) => {
              if (!isSearchOpen) {
                e.currentTarget.style.backgroundColor = "var(--vsc-input-background)";
              }
            }}
            onMouseLeave={(e) => {
              if (!isSearchOpen) {
                e.currentTarget.style.backgroundColor = "transparent";
              }
            }}
            onClick={toggleSearch}
            title="Search Files (Ctrl+Shift+F)"
          >
            <Search size={14} />
          </button>
          <button
            className="p-1.5 rounded transition-colors duration-150"
            style={{ color: "var(--vsc-description-foreground)" }}
            onMouseEnter={(e) => {
              e.currentTarget.style.backgroundColor = "var(--vsc-input-background)";
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.backgroundColor = "transparent";
            }}
            onClick={toggleSort}
            title="Sort Files"
          >
            {sortOrder === "asc" ? (
              <ChevronUp size={14} />
            ) : sortOrder === "desc" ? (
              <ChevronDown size={14} />
            ) : (
              <span className="text-[10px] font-medium">AZ</span>
            )}
          </button>
          <button
            className="p-1.5 rounded transition-colors duration-150"
            style={{ color: "var(--vsc-description-foreground)" }}
            onMouseEnter={(e) => {
              e.currentTarget.style.backgroundColor = "var(--vsc-input-background)";
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.backgroundColor = "transparent";
            }}
            onClick={(event) => {
              event.stopPropagation();
              setMenuState(null);
              if (files.length === 0 && emptyStateAction) {
                emptyStateAction();
                return;
              }
              startCreateFile("root");
            }}
            title="New File"
          >
            <Plus size={14} />
          </button>
          <button
            type="button"
            className="p-1.5 rounded transition-colors duration-150"
            style={{ color: "var(--vsc-description-foreground)" }}
            onMouseEnter={(e) => {
              e.currentTarget.style.backgroundColor = "var(--vsc-input-background)";
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.backgroundColor = "transparent";
            }}
            onClick={(event) => {
              event.stopPropagation();
              setMenuState(null);
              if (files.length === 0 && emptyStateAction) {
                emptyStateAction();
                return;
              }
              startCreateFolder("root");
            }}
            title="New Folder"
          >
            <FolderPlus size={14} />
          </button>
        </div>
      </div>

      {/* ===== OPEN EDITORS section — VS Code style ===== */}
      {openTabs.length > 0 && (
        <div className="flex-shrink-0" style={{ borderBottom: "1px solid var(--vsc-side-bar-border)" }}>
          <button
            onClick={() => setOpenEditorsCollapsed((c) => !c)}
            className="w-full flex items-center gap-1 px-3 py-1 text-[11px] font-semibold uppercase tracking-wide text-[var(--vsc-descriptionForeground)]/80 hover:text-[var(--vsc-foreground)] transition-colors"
          >
            <ChevronDown size={12} className={`transition-transform ${openEditorsCollapsed ? "-rotate-90" : ""}`} />
            Open Editors
            {unsavedCount > 0 && (
              <span
                className="ml-auto text-[9px] font-semibold px-1.5 py-0.5 rounded normal-case tracking-normal"
                style={{
                  color: "var(--vsc-descriptionForeground)",
                  backgroundColor: "var(--vsc-toolbar-hoverBackground)",
                }}
                title={`${unsavedCount} unsaved file${unsavedCount === 1 ? "" : "s"}`}
              >
                {unsavedCount} UNSAVED
              </span>
            )}
          </button>

          {!openEditorsCollapsed && (
            <div className="pb-1">
              {openTabs.map((tab) => {
                const isDirty = unsavedFileIds?.has(tab.id) ?? false;
                const isActive = selectedFileId === tab.id;
                const isRowHovered = hoveredOpenTab === tab.id;
                return (
                  <div
                    key={tab.id}
                    className="flex items-center gap-1.5 pl-6 pr-2 py-0.5 cursor-pointer group"
                    style={{
                      backgroundColor: isActive
                        ? "var(--vsc-menu-selection-background)"
                        : isRowHovered
                          ? "var(--vsc-menu-background)"
                          : "transparent",
                      color: isActive ? "var(--vsc-menu-selection-foreground)" : "var(--vsc-foreground)",
                    }}
                    onClick={() => onFileSelect?.({ id: tab.id, name: tab.name, type: "file" })}
                    onMouseEnter={() => setHoveredOpenTab(tab.id)}
                    onMouseLeave={() => setHoveredOpenTab(null)}
                    title={tab.path || tab.name}
                  >
                    <span className="flex-shrink-0 w-4 h-4 flex items-center justify-center">
                      {getFileIcon(tab.name)}
                    </span>
                    <span
                      className="text-xs truncate"
                      style={{ fontStyle: isDirty ? "italic" : "normal" }}
                    >
                      {tab.name}
                    </span>
                    {tab.path && (
                      <span className="text-[9px] truncate opacity-40 min-w-0">{tab.path}</span>
                    )}

                    <span className="ml-auto flex-shrink-0 flex items-center justify-center w-4 h-4">
                      {isRowHovered && onCloseTab ? (
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            onCloseTab(tab.id);
                          }}
                          className="p-0.5 rounded hover:bg-[var(--vsc-input-background)]"
                          style={{ color: "var(--vsc-description-foreground)" }}
                          title="Close"
                        >
                          <X size={12} />
                        </button>
                      ) : isDirty ? (
                        <span
                          style={{
                            width: 8,
                            height: 8,
                            borderRadius: "50%",
                            backgroundColor: "var(--vsc-foreground)",
                            opacity: 0.75,
                          }}
                          title="Unsaved changes"
                        />
                      ) : null}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* VS Code-like search bar */}
      {isSearchOpen && (
        <div className="px-3 pb-2 pt-1">
          <div
            className="flex items-center gap-1.5 rounded px-2.5 py-1"
            style={{
              backgroundColor: "var(--vsc-input-background)",
              borderColor: "var(--vsc-input-border)",
              border: "1px solid var(--vsc-input-border)",
            }}
          >
            <Search size={13} style={{ color: "var(--vsc-description-foreground)" }} />
            <input
              ref={searchInputRef}
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search files..."
              className="flex-1 bg-transparent text-xs outline-none py-0.5"
              style={{
                color: "var(--vsc-input-foreground)",
              }}
            />
            {searchQuery && (
              <button
                onClick={() => setSearchQuery("")}
                className="p-0.5 rounded"
                style={{ color: "var(--vsc-description-foreground)" }}
                onMouseEnter={(e) => {
                  e.currentTarget.style.backgroundColor = "var(--vsc-input-background)";
                }}
                onMouseLeave={(e) => {
                  e.currentTarget.style.backgroundColor = "transparent";
                }}
              >
                <span className="text-xs">✕</span>
              </button>
            )}
            <span
              className="text-[10px] opacity-50"
              style={{ color: "var(--vsc-description-foreground)" }}
            >
              Esc
            </span>
          </div>
        </div>
      )}

      {/* File tree with VS Code styling */}
      <div
        className="file-explorer-tree-scroll flex-1 overflow-y-auto py-1 px-1"
        style={{
          outline: dropTargetId === "root" ? "1px solid var(--vsc-quick-input-list-focus-background)" : "none",
          outlineOffset: "-1px",
          backgroundColor: dropTargetId === "root" ? "var(--vsc-quick-input-list-focus-background)" : "transparent",
          opacity: dropTargetId === "root" ? 0.85 : 1,
          transition: dropTargetId === "root" ? 'background-color 0.15s ease' : 'none',
        }}
        onDragOver={handleRootDragOver}
        onDrop={handleRootDrop}
        onDragLeave={(e) => {
          if (e.currentTarget === e.target) {
            setDropTargetId((cur) => (cur === "root" ? null : cur));
          }
        }}
        onContextMenu={(e) => {
          if (e.target === e.currentTarget && files.length > 0) {
            e.preventDefault();
            setMenuState({
              x: e.clientX,
              y: e.clientY,
              item: { id: "root", name: "", type: "folder" },
            });
          }
        }}
      >
        {files.length === 0 ? (
          <div className="p-4 text-xs" style={{ color: "var(--vsc-description-foreground)", backgroundColor: "transparent" }}>
            <p className="mb-2">No folder opened.</p>
            {emptyStateAction && (
              <button
                onClick={emptyStateAction}
                className="w-full py-2 rounded text-xs font-medium transition-opacity"
                style={{
                  backgroundColor: "var(--vsc-quick-input-list-focus-background)",
                  color: "var(--vsc-foreground)",
                  opacity: 0.8,
                }}
                onMouseEnter={(e) => {
                  e.currentTarget.style.opacity = "1";
                }}
                onMouseLeave={(e) => {
                  e.currentTarget.style.opacity = "0.8";
                }}
              >
                Open Folder
              </button>
            )}
          </div>
        ) : (
          <>
            {renderFileTree(displayedFiles)}
            {pendingAction &&
              (pendingAction.kind === "file" || pendingAction.kind === "folder") &&
              pendingAction.parentId === "root" &&
              renderInlineInputRow(0)}
          </>
        )}
      </div>

      {/* ===== Outline + Timeline sections ===== */}
      {showOutline && (
        <Outline
          editor={activeEditor ?? null}
          monaco={activeMonaco ?? null}
          activeFile={activeFileInfo ?? null}
          defaultCollapsed={true}
        />
      )}
      {showTimeline && (
        <Timeline
          activeFile={
            activeFileInfo ? { path: activeFileInfo.path, name: activeFileInfo.name } : null
          }
          defaultCollapsed={true}
          onOpenDiff={onOpenDiff}
          onOpenFile={onOpenFile}
          editor={activeEditor || undefined}
          registerSaveRecorder={registerSaveRecorder}
        />
      )}

      {/* VS Code-like status bar at bottom of explorer */}
      <div
        className="px-4 py-1 flex items-center justify-between text-[10px] flex-shrink-0"
        style={{
          borderTop: "1px solid var(--vsc-side-bar-border)",
          color: "var(--vsc-description-foreground)",
          backgroundColor: "var(--vsc-side-bar-background)",
        }}
      >
        <span>{totalItems} items</span>
        <span className="truncate max-w-[120px]">
          {files.length > 0 ? files[0]?.name || "" : "No folder"}
        </span>
      </div>

      {/* Context Menu */}
      {menuState && (
        <ContextMenu
          x={menuState.x}
          y={menuState.y}
          items={
            menuState.item.id === "root"
              ? [
                  {
                    id: "new-file",
                    label: "New File...",
                    icon: <Plus size={14} />,
                    onClick: () => startCreateFile("root"),
                  },
                  {
                    id: "new-folder",
                    label: "New Folder...",
                    icon: <FolderPlus size={14} />,
                    onClick: () => startCreateFolder("root"),
                  },
                  { id: "sep-root-1", separator: true },
                  {
                    id: "paste-root",
                    label: "Paste",
                    icon: <Clipboard size={14} />,
                    shortcut: "Ctrl+V",
                    disabled: !hasClipboardItem,
                    onClick: () => onFilePaste?.("root"),
                  },
                ]
              : buildContextMenuItems(menuState.item)
          }
          onClose={() => setMenuState(null)}
        />
      )}

      {/* Confirm Dialog for Delete */}
      <ConfirmDialog
        isOpen={pendingAction?.kind === "delete"}
        title="Confirm Delete"
        message={
          pendingAction?.kind === "delete"
            ? `Are you sure you want to delete '${pendingAction.targetName}'?`
            : ""
        }
        confirmLabel="Delete"
        cancelLabel="Cancel"
        destructive
        onConfirm={confirmPending}
        onCancel={cancelPending}
      />

      {/* ===== NEW: Custom rounded tooltip, replaces native `title`
          attribute on file/folder rows. Fixed-position so it floats above
          the tree regardless of scroll, styled with theme vars + rounded
          corners (swap rounded-md for rounded-lg for more curve). ===== */}
      {customTooltip && (
        <div
          className="fixed z-50 px-2 py-1 text-xs rounded-md shadow-lg pointer-events-none"
          style={{
            left: customTooltip.x,
            top: customTooltip.y,
            backgroundColor: "var(--vsc-editor-background, #1e1e1e)",
            color: "var(--vsc-foreground)",
            border: "1px solid var(--vsc-side-bar-border)",
            maxWidth: "320px",
            whiteSpace: "nowrap",
            overflow: "hidden",
            textOverflow: "ellipsis",
          }}
        >
          {customTooltip.text}
        </div>
      )}
    </div>
  );
};

export default React.memo(FileExplorer);