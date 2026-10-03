// src/renderer/components/ide/Sidebar.tsx

import React, { useEffect, useState, useRef, useCallback, useMemo } from "react";
import type * as monacoEditor from "monaco-editor";
import {
  FolderTree,
  Search,
  GitBranch,
  Users,
  Settings,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  LogOut,
  Sparkles,
  Phone,
  MoreVertical,
  Crown,
  Shield,
  User,
  Circle,
  UserMinus,
  Ban,
  UserCheck,
  Play,
  Terminal,
  type LucideIcon,
  // ===== NEW: Hub icon =====
  Zap,
} from "lucide-react";
import FileExplorer, { FileItem, type OpenEditorTab } from "./FileExplorer";
import SearchPanel from "./SearchPanel";
import { useAuth } from "../AuthContext";
import { useNavigate } from "react-router-dom";
import { useCollaboration } from "../../modules/team-collaboration";
import type { ActiveFileInfo } from "./Outline";
import BreakpointManager, { Breakpoint } from "./BreakpointManager";

// ===== NEW: Export SidebarTab with "hub" =====
export type SidebarTab =
  | "explorer"
  | "search"
  | "source"
  | "run"
  | "collaboration"
  | "settings"
  | "hub";

interface SidebarProps {
  isOpen: boolean;
  onToggle: () => void;
  onToggleAI?: () => void;
  isAIOpen?: boolean;
  fileTree?: FileItem[];
  rootFolderName?: string | null;
  selectedFileId?: string;
  onFileSelect?: (file: FileItem) => void;
  onFileCreate?: (parentId: string, name: string) => void;
  onFolderCreate?: (parentId: string, name: string) => void;
  onFileDelete?: (fileId: string) => void;
  onFileRename?: (fileId: string, newName: string) => void;
  onFileDuplicate?: (fileId: string) => void;
  onFileCopy?: (fileId: string) => void;
  onExplorerClick?: () => void;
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
  onOpenFolder?: () => void;
  triggerNewFile?: number;
  triggerNewFolder?: number;
  expandedFolders?: Set<string>;
  onToggleFolder?: (folderId: string) => void;
  onCollaborationClick?: () => void;
  onTabChange?: (tab: SidebarTab) => void;
  onLeaveRoom?: () => void;
  onOpenManageMenu?: (anchor: { x: number; y: number }) => void;

  // Search-related props
  onSearchFileSelect?: (path: string) => void;
  searchFiles?: Array<{ id: string; name: string; path: string; type: "file" | "folder" }>;
  searchFileTree?: any[];
  onSearchClose?: () => void;
  onSearch?: (term: string) => void;
  isSearchOpen?: boolean;
  fileContent?: Record<string, string>;
  onReplace?: (searchTerm: string, replaceTerm: string, filePaths: string[]) => void;
  onToggleSearchPanel?: (open: boolean, showReplace?: boolean) => void;

  // Run & Debug related props
  onRunAndDebug?: () => void;
  onSelectDebugger?: (debuggerId: string) => void;
  onJsDebugTerminal?: () => void;
  onDebugUrl?: (url: string) => void;
  onCreateLaunchJson?: () => void;

  // Open New Search Editor
  onOpenNewSearchEditor?: () => void;

  // ===== Outline + Timeline props =====
  activeFileInfo?: ActiveFileInfo | null;
  activeEditor?: monacoEditor.editor.IStandaloneCodeEditor | null;
  activeMonaco?: typeof monacoEditor | null;

  // ===== Timeline diff / open-file props =====
  onOpenDiff?: (filePath: string, fileName: string, oldContent: string, newContent: string, label: string) => void;
  onOpenFile?: (filePath: string) => void;
  registerSaveRecorder?: (recordSave: (filePath: string, newContent: string) => void) => void;

  /** NEW: ids of files with unsaved changes, passed through to FileExplorer's unsaved-dot indicator. */
  unsavedFileIds?: Set<string>;

  /** NEW: currently open editor tabs, rendered as a VS Code-style "Open Editors" section in the Explorer. */
  openTabs?: OpenEditorTab[];
  /** NEW: called when the user closes a tab from the "Open Editors" list. */
  onCloseTab?: (fileId: string) => void;

  // ===== NEW: Developer Hub content =====
  hubContent?: React.ReactNode;
}

interface TabDef {
  id: SidebarTab;
  icon: LucideIcon;
  label: string;
  tooltip: string;
}

// ===== NEW: Add "hub" to default tab order =====
const DEFAULT_TAB_ORDER: SidebarTab[] = ["explorer", "search", "source", "run", "collaboration", "hub"];
const TAB_ORDER_STORAGE_KEY = "sidebar.tabOrder";

const panelContainerStyle: React.CSSProperties = {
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
};

const panelHeaderStyle: React.CSSProperties = {
  borderBottom: "1px solid var(--vsc-side-bar-border)",
  backgroundColor: "var(--vsc-side-bar-background)",
};

const Sidebar: React.FC<SidebarProps> = ({
  isOpen,
  onToggle,
  onExplorerClick,
  onToggleAI,
  isAIOpen = false,
  fileTree = [],
  rootFolderName = null,
  selectedFileId,
  onFileSelect,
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
  onOpenFolder,
  triggerNewFile,
  triggerNewFolder,
  expandedFolders,
  onToggleFolder,
  onCollaborationClick,
  onTabChange,
  onLeaveRoom,
  onOpenManageMenu,

  // Search props
  onSearchFileSelect,
  searchFiles = [],
  searchFileTree = [],
  onSearchClose,
  onSearch,
  isSearchOpen = true,
  fileContent = {},
  onReplace,
  onToggleSearchPanel,

  // Run & Debug props
  onRunAndDebug,
  onSelectDebugger,
  onJsDebugTerminal,
  onDebugUrl,
  onCreateLaunchJson,

  // Open New Search Editor
  onOpenNewSearchEditor,

  // ===== Outline + Timeline props =====
  activeFileInfo,
  activeEditor,
  activeMonaco,

  // ===== Timeline diff / open-file props =====
  onOpenDiff,
  onOpenFile,
  registerSaveRecorder,

  // ===== Unsaved-dot indicator prop =====
  unsavedFileIds,

  // ===== Open Editors prop =====
  openTabs,
  onCloseTab,

  // ===== NEW: Hub content =====
  hubContent,
}) => {
  const { user, isGuest, logout } = useAuth();
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState<SidebarTab>("explorer");
  const { isInRoom, participants, room, leaveRoom } = useCollaboration();
  const [showParticipantMenu, setShowParticipantMenu] = useState<string | null>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  const [panelWidth, setPanelWidth] = useState(240);
  const [isResizing, setIsResizing] = useState(false);

  const [runSectionOpen, setRunSectionOpen] = useState(true);
  const [breakpointsSectionOpen, setBreakpointsSectionOpen] = useState(true);
  const [debugUrlValue, setDebugUrlValue] = useState("");
  const [showDebuggerPicker, setShowDebuggerPicker] = useState(false);

  const [changesSectionOpen, setChangesSectionOpen] = useState(true);

  const [tabOrder, setTabOrder] = useState<SidebarTab[]>(() => {
    try {
      const saved = localStorage.getItem(TAB_ORDER_STORAGE_KEY);
      if (saved) {
        const parsed: SidebarTab[] = JSON.parse(saved);
        const merged = [...parsed.filter((t) => DEFAULT_TAB_ORDER.includes(t))];
        DEFAULT_TAB_ORDER.forEach((t) => {
          if (!merged.includes(t)) merged.push(t);
        });
        return merged;
      }
    } catch (e) {
      // ignore corrupt storage
    }
    return DEFAULT_TAB_ORDER;
  });
  const [draggedTab, setDraggedTab] = useState<SidebarTab | null>(null);
  const [dragOverTab, setDragOverTab] = useState<SidebarTab | null>(null);
  const dragHoldTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pointerDownPos = useRef<{ x: number; y: number } | null>(null);
  const pendingDragTab = useRef<SidebarTab | null>(null);
  const tabButtonRefs = useRef<Map<SidebarTab, HTMLButtonElement>>(new Map());

  // ===== BREAKPOINT STATE =====
  const [breakpoints, setBreakpoints] = useState<Breakpoint[]>([]);
  const manager = BreakpointManager.getInstance();

  // ===== LOAD BREAKPOINTS =====
  const loadBreakpoints = useCallback(() => {
    const all = manager.getBreakpoints();
    setBreakpoints(all);
  }, []);

  // ===== SUBSCRIBE TO BREAKPOINT CHANGES =====
  useEffect(() => {
    loadBreakpoints();
    const unsubscribe = manager.addListener(() => {
      loadBreakpoints();
    });
    return () => unsubscribe();
  }, [loadBreakpoints]);

  // ===== GROUP BREAKPOINTS BY FILE =====
  const groupedBreakpoints = useMemo(() => {
    const groups: Record<string, Breakpoint[]> = {};
    for (const bp of breakpoints) {
      if (bp.enabled) {
        if (!groups[bp.filePath]) {
          groups[bp.filePath] = [];
        }
        groups[bp.filePath].push(bp);
      }
    }
    for (const key of Object.keys(groups)) {
      groups[key].sort((a, b) => a.line - b.line);
    }
    return groups;
  }, [breakpoints]);

  const totalBreakpoints = breakpoints.filter(bp => bp.enabled).length;

  // Get file name from path
  const getFileName = (filePath: string) => {
    const parts = filePath.split(/[/\\]/);
    return parts[parts.length - 1] || filePath;
  };

  const persistTabOrder = useCallback((order: SidebarTab[]) => {
    try {
      localStorage.setItem(TAB_ORDER_STORAGE_KEY, JSON.stringify(order));
    } catch (e) {
      // ignore write failures
    }
  }, []);

  const HOLD_MS = 180;
  const MOVE_THRESHOLD = 4;

  const reorderTabs = useCallback(
    (fromId: SidebarTab, toId: SidebarTab) => {
      if (fromId === toId) return;
      setTabOrder((prev) => {
        const fromIndex = prev.indexOf(fromId);
        const toIndex = prev.indexOf(toId);
        if (fromIndex === -1 || toIndex === -1) return prev;
        const next = [...prev];
        next.splice(fromIndex, 1);
        next.splice(toIndex, 0, fromId);
        persistTabOrder(next);
        return next;
      });
    },
    [persistTabOrder]
  );

  const handlePointerDown = useCallback((e: React.PointerEvent, tabId: SidebarTab) => {
    if (e.button !== 0) return;
    pointerDownPos.current = { x: e.clientX, y: e.clientY };
    pendingDragTab.current = tabId;

    if (dragHoldTimer.current) clearTimeout(dragHoldTimer.current);
    dragHoldTimer.current = setTimeout(() => {
      setDraggedTab(tabId);
    }, HOLD_MS);
  }, []);

  const handlePointerMove = useCallback(
    (e: React.PointerEvent) => {
      if (!pointerDownPos.current) return;

      const dx = e.clientX - pointerDownPos.current.x;
      const dy = e.clientY - pointerDownPos.current.y;
      const moved = Math.sqrt(dx * dx + dy * dy) > MOVE_THRESHOLD;

      if (moved && !draggedTab && dragHoldTimer.current) {
        clearTimeout(dragHoldTimer.current);
        dragHoldTimer.current = null;
        pendingDragTab.current = null;
        pointerDownPos.current = null;
        return;
      }

      if (!draggedTab) return;

      const target = document.elementFromPoint(e.clientX, e.clientY) as HTMLElement | null;
      if (!target) return;
      const btn = target.closest("[data-tab-id]") as HTMLElement | null;
      if (btn) {
        const overId = btn.getAttribute("data-tab-id") as SidebarTab;
        if (overId && overId !== dragOverTab) {
          setDragOverTab(overId);
        }
      }
    },
    [draggedTab, dragOverTab]
  );

  const handlePointerUp = useCallback(
    (e: React.PointerEvent) => {
      if (dragHoldTimer.current) {
        clearTimeout(dragHoldTimer.current);
        dragHoldTimer.current = null;
      }

      if (draggedTab) {
        const target = document.elementFromPoint(e.clientX, e.clientY) as HTMLElement | null;
        const btn = target?.closest("[data-tab-id]") as HTMLElement | null;
        const dropId = (btn?.getAttribute("data-tab-id") as SidebarTab | null) ?? dragOverTab;
        if (dropId) {
          reorderTabs(draggedTab, dropId);
        }
      }

      setDraggedTab(null);
      setDragOverTab(null);
      pendingDragTab.current = null;
      pointerDownPos.current = null;
    },
    [draggedTab, dragOverTab, reorderTabs]
  );

  const handlePointerCancel = useCallback(() => {
    if (dragHoldTimer.current) {
      clearTimeout(dragHoldTimer.current);
      dragHoldTimer.current = null;
    }
    setDraggedTab(null);
    setDragOverTab(null);
    pendingDragTab.current = null;
    pointerDownPos.current = null;
  }, []);

  // ===== NEW: Add "hub" to allTabDefs =====
  const allTabDefs: Record<SidebarTab, TabDef> = {
    explorer: { id: "explorer", icon: FolderTree, label: "Explorer", tooltip: "Explorer (Ctrl+Shift+E)" },
    search: { id: "search", icon: Search, label: "Search", tooltip: "Search (Ctrl+Shift+F)" },
    source: { id: "source", icon: GitBranch, label: "Source Control", tooltip: "Source Control (Ctrl+Shift+G)" },
    run: { id: "run", icon: Play, label: "Run and Debug", tooltip: "Run and Debug (Ctrl+Shift+D)" },
    collaboration: { id: "collaboration", icon: Users, label: "Collaboration", tooltip: "Collaboration (Ctrl+Shift+C)" },
    settings: { id: "settings", icon: Settings, label: "Settings", tooltip: "Settings (Ctrl+ ,)" },
    hub: { id: "hub", icon: Zap, label: "Developer Hub", tooltip: "Developer Hub" },
  };

  const mainTabs: TabDef[] = tabOrder.map((id) => allTabDefs[id]).filter(Boolean);

  const handleDragStart = useCallback((e: React.DragEvent, tabId: SidebarTab) => {
    e.preventDefault();
  }, []);

  // ============================================================
  // FIX: dragging the resize handle used to hard-clamp at a 170px
  // minimum (`newWidth >= 170 && newWidth <= 500`), so once you
  // dragged past that point nothing happened — the panel just sat
  // stuck at 170px, which felt like the drag was "limited"/broken.
  //
  // VS Code's actual behavior: if you keep dragging the handle past
  // the minimum width toward the activity bar, the sidebar closes
  // entirely. This replicates that — once the pointer crosses
  // CLOSE_DRAG_THRESHOLD (measured the same way as newWidth, i.e.
  // distance from the activity bar), we close the sidebar via
  // onToggle() and reset panelWidth back to a sane default so the
  // next time it's reopened it isn't stuck tiny.
  // ============================================================
  useEffect(() => {
    const MIN_PANEL_WIDTH = 170;
    const MAX_PANEL_WIDTH = 500;
    const CLOSE_DRAG_THRESHOLD = 80; // px from the activity bar — drag past this to close
    const DEFAULT_PANEL_WIDTH = 240;

    const handleMouseMove = (e: MouseEvent) => {
      if (!isResizing) return;
      const newWidth = e.clientX - 48;

      if (newWidth < CLOSE_DRAG_THRESHOLD) {
        // Dragged far enough toward/past the activity bar — close the sidebar.
        setIsResizing(false);
        if (isOpen) {
          onToggle();
        }
        setPanelWidth(DEFAULT_PANEL_WIDTH);
        return;
      }

      const clamped = Math.min(Math.max(newWidth, MIN_PANEL_WIDTH), MAX_PANEL_WIDTH);
      setPanelWidth(clamped);
    };
    const handleMouseUp = () => setIsResizing(false);

    if (isResizing) {
      document.addEventListener("mousemove", handleMouseMove);
      document.addEventListener("mouseup", handleMouseUp);
      document.body.style.cursor = "col-resize";
      document.body.style.userSelect = "none";
    }
    return () => {
      document.removeEventListener("mousemove", handleMouseMove);
      document.removeEventListener("mouseup", handleMouseUp);
      document.body.style.cursor = "";
      document.body.style.userSelect = "";
    };
  }, [isResizing, isOpen, onToggle]);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setShowParticipantMenu(null);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const handleFileSelect = (file: FileItem) => {
    onFileSelect?.(file);
  };

  useEffect(() => {
    if (triggerNewFile !== undefined || triggerNewFolder !== undefined) {
      setActiveTab("explorer");
    }
  }, [triggerNewFile, triggerNewFolder]);

  const handleFileCreate = (parentId: string, name: string) => {
    onFileCreate?.(parentId, name);
  };

  const handleFolderCreate = (parentId: string, name: string) => {
    onFolderCreate?.(parentId, name);
  };

  const handleFileDelete = (fileId: string) => {
    onFileDelete?.(fileId);
  };

  const handleLogout = async () => {
    await logout();
    navigate("/login");
  };

  const handleLeaveRoom = async () => {
    if (onLeaveRoom) {
      onLeaveRoom();
    } else {
      await leaveRoom();
    }
    setActiveTab("explorer");
    setShowParticipantMenu(null);
  };

  const getUserInitials = () => {
    if (isGuest) return "GU";
    if (user && "full_name" in user && user.full_name) {
      const names = user.full_name.split(" ");
      return names.map((n) => n[0]).join("").toUpperCase().slice(0, 2);
    }
    return "U";
  };

  const getUserDisplayName = () => {
    if (isGuest) return "Guest User";
    if (user && "full_name" in user && user.full_name) {
      return user.full_name;
    }
    return "User";
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case "online":
        return "text-green-500";
      case "away":
        return "text-yellow-500";
      case "offline":
        return "text-gray-500";
      default:
        return "text-gray-500";
    }
  };

  const getRoleIcon = (role: string, size = 11) => {
    switch (role) {
      case "owner":
        return <Crown size={size} className="text-yellow-500" />;
      case "editor":
        return <Shield size={size} className="text-blue-400" />;
      case "viewer":
        return <User size={size} className="text-secondary/40" />;
      default:
        return null;
    }
  };

  const getCurrentUserRole = () => {
    if (!user) return null;
    const currentParticipant = participants.find((p) => p.userId === user.id);
    return currentParticipant?.role || null;
  };

  const isOwner = getCurrentUserRole() === "owner";
  const currentUserId = user?.id;

  // ============================================================
  // FIX: this is now a REAL toggle.
  //
  // Previously this function only ever called setActiveTab(...) —
  // it never touched `isOpen` (which lives in the parent via
  // isSidebarOpen/onToggle). That meant once the panel was opened it
  // could never be closed again by clicking an activity-bar icon;
  // clicking the same icon repeatedly just kept re-selecting the same
  // tab with no visible effect, and clicking a different icon always
  // just switched content but never opened/closed anything itself.
  //
  // New behavior (matches VS Code):
  //   - Clicking the tab that is ALREADY active while the panel is
  //     OPEN closes the panel (calls onToggle()).
  //   - Clicking any tab while the panel is CLOSED opens the panel
  //     and switches to that tab.
  //   - Clicking a DIFFERENT tab while the panel is already open just
  //     switches tabs (keeps it open) — this matches VS Code too.
  // ============================================================
  const handleTabClick = (tabId: SidebarTab) => {
    const isSameTabAlreadyOpen = activeTab === tabId && isOpen;

    if (isSameTabAlreadyOpen) {
      // Closing: same icon clicked again while its panel is showing.
      if (tabId === "search" && onToggleSearchPanel) {
        onToggleSearchPanel(false);
      }
      onToggle();
      return;
    }

    setActiveTab(tabId);
    onTabChange?.(tabId);

    // Panel was closed (or we're switching tabs while closed) — open it.
    if (!isOpen) {
      onToggle();
    }

    if (tabId === "collaboration" && onCollaborationClick) {
      onCollaborationClick();
    }
    if (tabId === "explorer" && onExplorerClick) {
      onExplorerClick();
    }
    if (tabId === "search" && onToggleSearchPanel) {
      onToggleSearchPanel(true, false);
    }
  };

  const onlineCount = participants.filter((p) => p.status === "online").length;
  const unsavedCount = unsavedFileIds?.size ?? 0;

  const handleMakeEditor = (participantId: string) => {
    console.log("Make Editor:", participantId);
    setShowParticipantMenu(null);
  };

  const handleMakeViewer = (participantId: string) => {
    console.log("Make Viewer:", participantId);
    setShowParticipantMenu(null);
  };

  const handleRemoveUser = (participantId: string) => {
    console.log("Remove User:", participantId);
    setShowParticipantMenu(null);
  };

  const handleBlockUser = (participantId: string) => {
    console.log("Block User:", participantId);
    setShowParticipantMenu(null);
  };

  const handleDebugUrlSubmit = () => {
    if (debugUrlValue.trim() && onDebugUrl) {
      onDebugUrl(debugUrlValue.trim());
    }
  };

  // ===== RENDER BREAKPOINTS SECTION =====
  const renderBreakpointsSection = () => (
    <>
      <button
        onClick={() => setBreakpointsSectionOpen(!breakpointsSectionOpen)}
        className="w-full flex items-center gap-1 px-3 py-1.5 text-[11px] font-semibold text-[var(--vsc-descriptionForeground)]/80 hover:text-[var(--vsc-foreground)] transition-colors"
      >
        <ChevronRight
          size={12}
          className={`transition-transform ${breakpointsSectionOpen ? "rotate-90" : ""}`}
        />
        BREAKPOINTS
        {totalBreakpoints > 0 && (
          <span className="ml-auto text-[9px] text-red-400 bg-red-400/10 px-1.5 py-0.5 rounded">
            {totalBreakpoints}
          </span>
        )}
      </button>

      {breakpointsSectionOpen && (
        <div className="px-2 pb-3 space-y-1">
          {totalBreakpoints === 0 ? (
            <p className="text-[10px] text-[var(--vsc-descriptionForeground)]/40 text-center py-2">
              No breakpoints set
            </p>
          ) : (
            Object.entries(groupedBreakpoints).map(([filePath, bps]) => (
              <div
                key={filePath}
                className="rounded border border-[var(--vsc-sideBar-border)]/50 overflow-hidden"
              >
                {/* ===== FILE NAME HEADER ===== */}
                <div className="px-2 py-1 bg-[var(--vsc-toolbar-hoverBackground)]/30 border-b border-[var(--vsc-sideBar-border)]/50 flex items-center gap-1">
                  <span className="text-[8px] font-medium text-[var(--vsc-foreground)]/70 truncate flex-1">
                    {getFileName(filePath)}
                  </span>
                  <span className="text-[7px] text-[var(--vsc-descriptionForeground)]/30">
                    {bps.length}
                  </span>
                </div>
                {/* ===== BREAKPOINT LINES ===== */}
                <div className="divide-y divide-[var(--vsc-sideBar-border)]/30">
                  {bps.map((bp) => (
                    <div
                      key={bp.id}
                      className="px-2 py-0.5 flex items-center gap-1.5 hover:bg-[var(--vsc-toolbar-hoverBackground)]/30 transition-colors cursor-pointer group"
                      onClick={() => {
                        if (onSearchFileSelect) {
                          onSearchFileSelect(bp.filePath);
                        }
                      }}
                    >
                      <span className="text-red-400 text-[8px]">●</span>
                      <span className="text-[9px] text-[var(--vsc-foreground)]/70">
                        Line {bp.line}
                      </span>
                      {bp.condition && (
                        <span className="text-[7px] text-[var(--vsc-descriptionForeground)]/30 ml-auto opacity-0 group-hover:opacity-100 transition-opacity">
                          cond: {bp.condition}
                        </span>
                      )}
                      {bp.logMessage && (
                        <span className="text-[7px] text-[var(--vsc-descriptionForeground)]/30 ml-auto opacity-0 group-hover:opacity-100 transition-opacity">
                          log: {bp.logMessage}
                        </span>
                      )}
                      {bp.hitCount && bp.hitCount > 0 && (
                        <span className="text-[7px] text-[var(--vsc-descriptionForeground)]/20 ml-auto">
                          hit {bp.hitCount}
                        </span>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            ))
          )}
        </div>
      )}
    </>
  );

  return (
    <div className="relative flex h-full">
      {/* Activity Bar */}
      <div className="flex flex-col items-center py-2 w-[48px] flex-shrink-0 h-full">
        <div className="flex-1 flex flex-col items-center gap-1">
          {mainTabs.map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id && isOpen;
            const isDragging = draggedTab === tab.id;
            const isDragOver = dragOverTab === tab.id && draggedTab !== tab.id;
            return (
              <button
                key={tab.id}
                data-tab-id={tab.id}
                onPointerDown={(e) => handlePointerDown(e, tab.id)}
                onPointerMove={handlePointerMove}
                onPointerUp={handlePointerUp}
                onPointerCancel={handlePointerCancel}
                onDragStart={(e) => handleDragStart(e, tab.id)}
                onClick={() => {
                  if (!draggedTab) handleTabClick(tab.id);
                }}
                style={{ touchAction: "none" }}
                className={`relative p-2 rounded transition-all duration-150 w-full flex items-center justify-center group select-none ${
                  isActive ? "text-[var(--vsc-activityBar-foreground)]" : "text-[var(--vsc-activityBar-inactiveForeground)] hover:text-[var(--vsc-activityBar-foreground)]"
                } ${isDragging ? "opacity-30 cursor-grabbing" : "cursor-pointer"} ${
                  isDragOver ? "ring-2 ring-[var(--vsc-focusBorder)] ring-inset" : ""
                }`}
                title={tab.tooltip}
              >
                <Icon size={20} />
                {isActive && (
                  <span className="absolute left-0 top-1/2 -translate-y-1/2 w-[2px] h-5 bg-[var(--vsc-activityBar-activeBorder)] rounded-r" />
                )}
                {tab.id === "collaboration" && isInRoom && (
                  <span className="absolute top-1 right-1 w-2 h-2 bg-green-500 rounded-full animate-pulse" />
                )}
                {tab.id === "explorer" && unsavedCount > 0 && (
                  <span
                    className="absolute top-0.5 right-1.5 min-w-[15px] h-[15px] px-[3px] rounded-full bg-red-500 text-white text-[9px] font-semibold leading-none flex items-center justify-center shadow-sm"
                    title={`${unsavedCount} unsaved file${unsavedCount === 1 ? "" : "s"}`}
                  >
                    {unsavedCount > 99 ? "99+" : unsavedCount}
                  </span>
                )}
              </button>
            );
          })}

          <button
            onClick={onToggleAI}
            className={`relative p-2 rounded transition-all duration-150 w-full flex items-center justify-center group ${
              isAIOpen ? "text-[var(--vsc-activityBar-foreground)]" : "text-[var(--vsc-activityBar-inactiveForeground)] hover:text-[var(--vsc-activityBar-foreground)]"
            }`}
            title="AI Assistant (Ctrl+Shift+A)"
          >
            <Sparkles size={20} />
            {isAIOpen && (
              <span className="absolute left-0 top-1/2 -translate-y-1/2 w-[2px] h-5 bg-[var(--vsc-activityBar-activeBorder)] rounded-r" />
            )}
          </button>
        </div>

        <div className="flex flex-col items-center gap-1 pt-2 w-full">
          <button
            onClick={() => {
              if (activeTab === "settings" && isOpen) {
                onToggle();
                return;
              }
              setActiveTab("settings");
              onTabChange?.("settings");
              if (!isOpen) onToggle();
            }}
            className={`relative p-1 rounded transition-all duration-150 w-full flex items-center justify-center group ${
              activeTab === "settings" && isOpen ? "text-[var(--vsc-activityBar-foreground)]" : "text-[var(--vsc-activityBar-inactiveForeground)] hover:text-[var(--vsc-activityBar-foreground)]"
            }`}
            title={getUserDisplayName()}
          >
            <div
              className={`w-7 h-7 rounded-full flex items-center justify-center ${
                isGuest ? "bg-[var(--vsc-activityBar-inactiveForeground)]/30" : "bg-[var(--vsc-activityBar-foreground)]/20"
              }`}
            >
              <span className={`text-xs font-semibold ${isGuest ? "text-[var(--vsc-activityBar-inactiveForeground)]" : "text-[var(--vsc-activityBar-foreground)]"}`}>
                {getUserInitials()}
              </span>
            </div>
            {activeTab === "settings" && isOpen && (
              <span className="absolute left-0 top-1/2 -translate-y-1/2 w-[2px] h-5 bg-[var(--vsc-activityBar-activeBorder)] rounded-r" />
            )}
          </button>

          <button
            onClick={(e) => {
              if (onOpenManageMenu) {
                const rect = e.currentTarget.getBoundingClientRect();
                onOpenManageMenu({ x: rect.right + 4, y: rect.top });
              } else {
                if (activeTab === "settings" && isOpen) {
                  onToggle();
                  return;
                }
                setActiveTab("settings");
                onTabChange?.("settings");
                if (!isOpen) onToggle();
              }
            }}
            className={`relative p-2 rounded transition-all duration-150 w-full flex items-center justify-center group ${
              activeTab === "settings" && isOpen ? "text-[var(--vsc-activityBar-foreground)]" : "text-[var(--vsc-activityBar-inactiveForeground)] hover:text-[var(--vsc-activityBar-foreground)]"
            }`}
            title="Manage"
          >
            <Settings size={20} />
            {activeTab === "settings" && isOpen && (
              <span className="absolute left-0 top-1/2 -translate-y-1/2 w-[2px] h-5 bg-[var(--vsc-activityBar-activeBorder)] rounded-r" />
            )}
          </button>
        </div>
      </div>

      {/* Sidebar Panel */}
      <div
        style={{ 
          width: isOpen ? `${panelWidth}px` : "0px",
          opacity: isOpen ? 1 : 0,
          pointerEvents: isOpen ? "auto" : "none",
          transition: "none"
        }}
        className="relative bg-[var(--vsc-sideBar-background)] flex flex-col h-full flex-shrink-0 overflow-hidden"
      >
<div className="flex-1 overflow-y-auto">
          <div className={activeTab === "explorer" ? "h-full" : "hidden"}>
            <FileExplorer
              files={fileTree}
              onFileSelect={handleFileSelect}
              onFileCreate={handleFileCreate}
              onFolderCreate={handleFolderCreate}
              onFileDelete={handleFileDelete}
              onFileRename={onFileRename}
              onFileDuplicate={onFileDuplicate}
              onFileCopy={onFileCopy}
              onFileCut={onFileCut}
              onFilePaste={onFilePaste}
              onFileMove={onFileMove}
              onRevealInExplorer={onRevealInExplorer}
              onOpenWithDefaultApp={onOpenWithDefaultApp}
              onOpenInTerminal={onOpenInTerminal}
              onCopyPath={onCopyPath}
              onCopyRelativePath={onCopyRelativePath}
              onRunFile={onRunFile}
              onAddToChat={onAddToChat}
              onFindReferences={onFindReferences}
              hasClipboardItem={hasClipboardItem}
              selectedFileId={selectedFileId}
              emptyStateAction={onOpenFolder}
              triggerNewFile={triggerNewFile}
              triggerNewFolder={triggerNewFolder}
              expandedFolders={expandedFolders}
              onToggleFolder={onToggleFolder}
              // ===== Pass Outline/Timeline + diff/open-file props =====
              activeFileInfo={activeFileInfo}
              activeEditor={activeEditor}
              activeMonaco={activeMonaco}
              onOpenDiff={ onOpenDiff}
              onOpenFile={onOpenFile}
              registerSaveRecorder={registerSaveRecorder}
              // ===== Unsaved-dot indicator =====
              unsavedFileIds={unsavedFileIds}
              rootFolderName={rootFolderName}
              // ===== Open Editors section =====
              openTabs={openTabs}
              onCloseTab={onCloseTab}
            />
          </div>

          {activeTab === "search" && (
            <SearchPanel
              isOpen={isSearchOpen}
              onClose={onSearchClose}
              files={searchFiles}
              fileTree={searchFileTree}
              onFileSelect={onSearchFileSelect}
              onSearch={onSearch}
              fileContent={fileContent}
              onReplace={onReplace}
              initialShowReplace={false}
              onOpenNewSearchEditor={onOpenNewSearchEditor}
            />
          )}

          {/* Source Control */}
          {activeTab === "source" && (
            <div className="flex flex-col" style={panelContainerStyle}>
              <div
                className="flex items-center justify-between px-4 py-2 flex-shrink-0"
                style={panelHeaderStyle}
              >
                <span className="text-[11px] font-semibold tracking-wide uppercase text-[var(--vsc-descriptionForeground)]/80">
                  Source Control
                </span>
                <button
                  className="p-1 rounded hover:bg-[var(--vsc-toolbar-hoverBackground)] transition-colors text-[var(--vsc-descriptionForeground)]/60 hover:text-[var(--vsc-descriptionForeground)]"
                  title="More Actions"
                >
                  <MoreVertical size={14} />
                </button>
              </div>

              <div className="flex-1 overflow-y-auto flex flex-col">
                <div className="flex items-center gap-2 px-3 py-2 flex-shrink-0">
                  <GitBranch size={14} className="text-[var(--vsc-descriptionForeground)]" />
                  <span className="text-xs text-[var(--vsc-foreground)]">main</span>
                </div>

                <div className="border-t border-[var(--vsc-sideBar-border)]" />

                <button
                  onClick={() => setChangesSectionOpen(!changesSectionOpen)}
                  className="w-full flex items-center gap-1 px-3 py-1.5 text-[11px] font-semibold text-[var(--vsc-descriptionForeground)]/80 hover:text-[var(--vsc-foreground)] transition-colors"
                >
                  <ChevronDown size={12} className={`transition-transform ${changesSectionOpen ? "" : "-rotate-90"}`} />
                  Changes
                </button>

                {changesSectionOpen && (
                  <div className="px-3 pb-4">
                    <p className="text-[11px] text-[var(--vsc-descriptionForeground)]/60 text-center py-4">
                      No changes
                    </p>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Run and Debug */}
          {activeTab === "run" && (
            <div className="flex flex-col" style={panelContainerStyle}>
              <div
                className="flex items-center justify-between px-4 py-2 flex-shrink-0"
                style={panelHeaderStyle}
              >
                <span className="text-[11px] font-semibold tracking-wide uppercase text-[var(--vsc-descriptionForeground)]/80">
                  Run and Debug
                </span>
                <button
                  className="p-1 rounded hover:bg-[var(--vsc-toolbar-hoverBackground)] transition-colors text-[var(--vsc-descriptionForeground)]/60 hover:text-[var(--vsc-descriptionForeground)]"
                  title="More Actions"
                >
                  <MoreVertical size={14} />
                </button>
              </div>

              <div className="flex-1 overflow-y-auto flex flex-col">
                {/* RUN SECTION */}
                <button
                  onClick={() => setRunSectionOpen(!runSectionOpen)}
                  className="w-full flex items-center gap-1 px-3 py-1.5 text-[11px] font-semibold text-[var(--vsc-descriptionForeground)]/80 hover:text-[var(--vsc-foreground)] transition-colors"
                >
                  <ChevronDown size={12} className={`transition-transform ${runSectionOpen ? "" : "-rotate-90"}`} />
                  Run
                </button>

                {runSectionOpen && (
                  <div className="px-3 pb-4 space-y-3">
                    <button
                      onClick={() => setShowDebuggerPicker(true)}
                      className="w-full py-2 rounded bg-blue-600 hover:bg-blue-500 text-white text-xs font-medium transition-colors flex items-center justify-center gap-2"
                      title="Run and Debug (Ctrl+Shift+D)"
                    >
                      <Play size={13} />
                      Run and Debug
                    </button>

                    <p className="text-[11px] text-[var(--vsc-descriptionForeground)]/60 leading-relaxed">
                      To customize Run and Debug{" "}
                      <button onClick={onCreateLaunchJson} className="text-blue-400 hover:text-blue-300 hover:underline">
                        create a launch.json file
                      </button>
                      .
                    </p>

                    <p className="text-[11px] text-[var(--vsc-descriptionForeground)]/60 leading-relaxed">
                      Debug using a{" "}
                      <button className="text-blue-400 hover:text-blue-300 hover:underline">terminal command</button> or in
                      an{" "}
                      <button className="text-blue-400 hover:text-blue-300 hover:underline">interactive chat</button>.
                    </p>

                    <button
                      onClick={onJsDebugTerminal}
                      className="w-full py-2 rounded bg-blue-600 hover:bg-blue-500 text-white text-xs font-medium transition-colors flex items-center justify-center gap-2"
                      title="JavaScript Debug Terminal"
                    >
                      <Terminal size={13} />
                      JavaScript Debug Terminal
                    </button>

                    <p className="text-[11px] text-[var(--vsc-descriptionForeground)]/60 leading-relaxed">
                      You can use the JavaScript Debug Terminal to debug Node.js processes run on the command line.
                    </p>

                    <div className="space-y-1.5">
                      <button
                        onClick={handleDebugUrlSubmit}
                        className="w-full py-2 rounded bg-blue-600 hover:bg-blue-500 text-white text-xs font-medium transition-colors flex items-center justify-center gap-2"
                        title="Debug URL"
                      >
                        Debug URL
                      </button>
                      <input
                        type="text"
                        value={debugUrlValue}
                        onChange={(e) => setDebugUrlValue(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") handleDebugUrlSubmit();
                        }}
                        placeholder="http://localhost:3000"
                        className="w-full bg-[var(--vsc-input-background)] border border-[var(--vsc-input-border)] rounded px-2 py-1 text-[11px] text-[var(--vsc-input-foreground)] placeholder-[var(--vsc-descriptionForeground)]/40 outline-none focus:border-[var(--vsc-focusBorder)]"
                      />
                    </div>
                  </div>
                )}

                {showDebuggerPicker && (
                  <div className="fixed inset-0 z-[100] flex items-start justify-center pt-3 bg-black/20" onMouseDown={() => setShowDebuggerPicker(false)}>
                    <div className="w-[min(730px,calc(100vw-24px))] rounded border border-[var(--vsc-focus-border)] bg-[var(--vsc-menu-background,#252526)] shadow-2xl p-1" onMouseDown={(event) => event.stopPropagation()}>
                      <input autoFocus placeholder="Select debugger" className="w-full px-2 py-1.5 mb-1 rounded bg-[var(--vsc-input-background,#3c3c3c)] text-xs outline-none border border-[var(--vsc-focus-border)]" />
                      {[
                        ['node', 'Node.js'],
                        ['vscode-extension', 'VS Code Extension Development'],
                        ['chrome', 'Web App (Chrome)'],
                        ['edge', 'Web App (Edge)'],
                        ['browser', 'Web App (Integrated Browser)'],
                        ['python', 'Python'],
                      ].map(([id, label]) => (
                        <button key={id} className="w-full text-left px-2 py-1.5 text-xs text-[var(--vsc-menu-foreground)] hover:bg-[var(--vsc-menu-selection-background)]" onClick={() => { setShowDebuggerPicker(false); onSelectDebugger?.(id); }}>
                          {label}
                        </button>
                      ))}
                      <div className="border-t border-[var(--vsc-menu-border)] my-1" />
                      {['More Node.js options...', 'More Dart & Flutter options...', 'More Python Debugger options...', 'Install an extension for TypeScript JSX...'].map((label) => (
                        <button key={label} className="w-full text-left px-2 py-1.5 text-xs text-[var(--vsc-menu-foreground)] hover:bg-[var(--vsc-menu-selection-background)]" onClick={() => { setShowDebuggerPicker(false); onSelectDebugger?.(label); }}>
                          {label}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                <div className="border-t border-[var(--vsc-sideBar-border)]" />

                {/* ===== BREAKPOINTS SECTION - AT THE BOTTOM ===== */}
                {renderBreakpointsSection()}
              </div>
            </div>
          )}

          {/* Collaboration */}
{activeTab === "collaboration" && (
  <div className="flex flex-col" style={panelContainerStyle} key="collaboration-panel">
              <div
                className="flex items-center justify-between px-4 py-2 flex-shrink-0"
                style={panelHeaderStyle}
              >
                <span className="text-[11px] font-semibold tracking-wide uppercase text-[var(--vsc-descriptionForeground)]/80">
                  Collaboration
                </span>
                {isInRoom && room ? (
                  <button
                    onClick={handleLeaveRoom}
                    className="text-[9px] text-red-500 hover:text-red-400 hover:bg-red-500/10 px-2 py-0.5 rounded transition-colors"
                  >
                    Leave
                  </button>
                ) : (
                  <button
                    className="p-1 rounded hover:bg-[var(--vsc-toolbar-hoverBackground)] transition-colors text-[var(--vsc-descriptionForeground)]/60 hover:text-[var(--vsc-descriptionForeground)]"
                    title="More Actions"
                  >
                    <MoreVertical size={14} />
                  </button>
                )}
              </div>

              <div className="flex-1 overflow-y-auto">
                {isInRoom && room ? (
                  <div className="p-3 space-y-2">
                    <div className="px-2 py-1 bg-[var(--vsc-sideBarSectionHeader-background)] rounded">
                      <div className="text-[8px] text-[var(--vsc-descriptionForeground)]/40">Room</div>
                      <div className="text-xs text-[var(--vsc-foreground)] font-medium">{room.name}</div>
                      <div className="text-[8px] text-[var(--vsc-descriptionForeground)]/40 mt-0.5">
                        ID: {room.inviteCode} • {participants.length} members
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 px-2">
                      <Circle size={6} className="text-green-500 fill-green-500" />
                      <span className="text-[9px] text-[var(--vsc-descriptionForeground)]/60">{onlineCount} online</span>
                      {participants.length - onlineCount > 0 && (
                        <span className="text-[9px] text-[var(--vsc-descriptionForeground)]/40">
                          • {participants.length - onlineCount} offline
                        </span>
                      )}
                    </div>

                    <div className="space-y-0.5 max-h-[200px] overflow-y-auto">
                      {participants.map((participant) => {
                        const isCurrentUser = participant.userId === currentUserId;
                        const isParticipantOwner = participant.role === "owner";
                        const showActions = isOwner && !isCurrentUser;

                        return (
                          <div
                            key={participant.id}
                            className="flex items-center gap-2 px-2 py-1 rounded hover:bg-[var(--vsc-toolbar-hoverBackground)] transition-colors group relative"
                          >
                            <div className="relative flex-shrink-0">
                              <div className="w-6 h-6 rounded-full bg-[var(--vsc-activityBar-foreground)]/10 flex items-center justify-center">
                                <span className="text-[8px] font-semibold text-[var(--vsc-foreground)]">
                                  {participant.username.slice(0, 2).toUpperCase()}
                                </span>
                              </div>
                              <Circle
                                size={7}
                                className={`absolute -bottom-0.5 -right-0.5 ${getStatusColor(
                                  participant.status
                                )} fill-current`}
                              />
                            </div>

                            <div className="flex-1 min-w-0">
                              <div className="flex items-center gap-1">
                                <span className="text-[10px] text-[var(--vsc-foreground)] truncate">
                                  {participant.username}
                                  {isCurrentUser && (
                                    <span className="text-[8px] text-[var(--vsc-descriptionForeground)]/40 ml-1">(You)</span>
                                  )}
                                </span>
                                {getRoleIcon(participant.role)}
                                {participant.isTyping && (
                                  <span className="text-[6px] text-[var(--vsc-foreground)]/50 animate-pulse">typing...</span>
                                )}
                              </div>
                              {participant.currentFile && (
                                <div className="text-[7px] text-[var(--vsc-descriptionForeground)]/30 truncate">
                                  {participant.currentFile}
                                </div>
                              )}
                            </div>

                            {showActions && (
                              <div className="relative" ref={menuRef}>
                                <button
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setShowParticipantMenu(
                                      showParticipantMenu === participant.id ? null : participant.id
                                    );
                                  }}
                                  className="p-0.5 rounded hover:bg-[var(--vsc-toolbar-hoverBackground)] transition-colors text-[var(--vsc-descriptionForeground)]/30 hover:text-[var(--vsc-descriptionForeground)]"
                                >
                                  <MoreVertical size={12} />
                                </button>

                                {showParticipantMenu === participant.id && (
                                  <div className="absolute right-0 top-full mt-1 bg-[var(--vsc-sideBar-background)] border border-[var(--vsc-sideBar-border)] rounded shadow-lg p-1 min-w-[140px] z-50">
                                    {!isParticipantOwner && (
                                      <>
                                        <button
                                          onClick={() => handleMakeEditor(participant.id)}
                                          className="w-full text-left px-3 py-1.5 text-[10px] text-[var(--vsc-descriptionForeground)] hover:text-[var(--vsc-foreground)] hover:bg-[var(--vsc-toolbar-hoverBackground)] rounded transition-colors flex items-center gap-2"
                                        >
                                          <UserCheck size={12} />
                                          Make Editor
                                        </button>
                                        <button
                                          onClick={() => handleMakeViewer(participant.id)}
                                          className="w-full text-left px-3 py-1.5 text-[10px] text-[var(--vsc-descriptionForeground)] hover:text-[var(--vsc-foreground)] hover:bg-[var(--vsc-toolbar-hoverBackground)] rounded transition-colors flex items-center gap-2"
                                        >
                                          <User size={12} />
                                          Make Viewer
                                        </button>
                                        <div className="border-t border-[var(--vsc-sideBar-border)] my-1" />
                                      </>
                                    )}
                                    <button
                                      onClick={() => handleRemoveUser(participant.id)}
                                      className="w-full text-left px-3 py-1.5 text-[10px] text-red-500 hover:bg-red-500/10 rounded transition-colors flex items-center gap-2"
                                    >
                                      <UserMinus size={12} />
                                      Remove User
                                    </button>
                                    <button
                                      onClick={() => handleBlockUser(participant.id)}
                                      className="w-full text-left px-3 py-1.5 text-[10px] text-red-500 hover:bg-red-500/10 rounded transition-colors flex items-center gap-2"
                                    >
                                      <Ban size={12} />
                                      Block User
                                    </button>
                                  </div>
                                )}
                              </div>
                            )}
                          </div>
                        );
                      })}

                      {participants.length === 0 && (
                        <div className="text-center py-4 text-[var(--vsc-descriptionForeground)]/30 text-[9px]">No participants</div>
                      )}
                    </div>

                    <button
                      onClick={handleLeaveRoom}
                      className="w-full mt-2 py-1.5 rounded bg-red-500/10 hover:bg-red-500/20 text-red-500 text-[10px] font-medium transition-colors flex items-center justify-center gap-1.5"
                    >
                      <Phone size={12} className="rotate-135" />
                      Leave Meeting
                    </button>
                  </div>
                ) : (
                  <div className="p-3 space-y-2">
                    <button
                      onClick={onCollaborationClick}
                      className="w-full py-2 rounded bg-[var(--vsc-activityBar-foreground)]/10 hover:bg-[var(--vsc-activityBar-foreground)]/20 text-[var(--vsc-foreground)] text-xs font-medium transition-colors"
                    >
                      Open Collaboration
                    </button>
                  </div>
                )}
              </div>
            </div>
          )}

{/* ===== CodeSync Hub Sidebar Navigation ===== */}
{activeTab === "hub" && (
  <div className="h-full flex flex-col" style={panelContainerStyle} key="hub-panel">
    <div
      className="flex items-center justify-between px-4 py-2 flex-shrink-0"
      style={panelHeaderStyle}
    >
      <span className="text-[11px] font-semibold tracking-wide uppercase text-[var(--vsc-descriptionForeground)]/80">
        Developer Hub
      </span>
    </div>
    <div className="flex-1 overflow-y-auto">
      {hubContent}
    </div>
  </div>
)}

          {activeTab === "settings" && (
            <div className="p-3 space-y-4">
              <div className="bg-[var(--vsc-toolbar-hoverBackground)] rounded p-4 border border-[var(--vsc-sideBar-border)]">
                <div className="flex items-center gap-3">
                  <div
                    className={`w-12 h-12 rounded-full flex items-center justify-center flex-shrink-0 ${
                      isGuest ? "bg-[var(--vsc-activityBar-inactiveForeground)]/30" : "bg-[var(--vsc-activityBar-foreground)]/20"
                    }`}
                  >
                    <span className={`text-lg font-semibold ${isGuest ? "text-[var(--vsc-activityBar-inactiveForeground)]" : "text-[var(--vsc-activityBar-foreground)]"}`}>
                      {getUserInitials()}
                    </span>
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium text-[var(--vsc-foreground)] truncate">
                      {getUserDisplayName()}
                      {isGuest && (
                        <span className="ml-2 px-1.5 py-0.5 text-[8px] bg-[var(--vsc-activityBar-inactiveForeground)]/20 text-[var(--vsc-activityBar-inactiveForeground)] rounded-full font-medium">
                          Guest
                        </span>
                      )}
                    </p>
                    <p className="text-xs text-[var(--vsc-descriptionForeground)]/70 truncate">
                      {isGuest ? "guest@temporary.local" : user && "email" in user ? user.email : "user@example.com"}
                    </p>
                  </div>
                </div>
              </div>

              <div className="space-y-1">
                <div className="text-xs font-medium text-[var(--vsc-descriptionForeground)] uppercase tracking-wider px-2 py-1">
                  Preferences
                </div>
                <button
                  className="w-full text-left px-3 py-2 text-xs text-[var(--vsc-descriptionForeground)] hover:bg-[var(--vsc-toolbar-hoverBackground)] rounded transition-colors duration-150 flex items-center gap-2"
                  onClick={() => {
                    if (isGuest) navigate("/login");
                  }}
                  title="Open Settings"
                >
                  <Settings size={14} />
                  Settings
                </button>
                <button
                  className="w-full text-left px-3 py-2 text-xs text-[var(--vsc-descriptionForeground)] hover:bg-[var(--vsc-toolbar-hoverBackground)] rounded transition-colors duration-150 flex items-center gap-2"
                  onClick={() => {
                    if (isGuest) navigate("/login");
                  }}
                  title="Keyboard Shortcuts"
                >
                  <Settings size={14} />
                  Keyboard Shortcuts
                </button>
                <button
                  onClick={handleLogout}
                  className="w-full text-left px-3 py-2 text-xs text-red-500 hover:bg-red-500/10 rounded transition-colors duration-150 flex items-center gap-2 mt-2 border-t border-[var(--vsc-sideBar-border)] pt-2"
                  title="Sign Out"
                >
                  <LogOut size={14} />
                  Sign Out
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {isOpen && (
        <div
          onMouseDown={() => setIsResizing(true)}
          className={`absolute top-0 bottom-0 w-1 cursor-col-resize z-20 hover:bg-[var(--vsc-focusBorder)]/50 transition-colors ${
            isResizing ? "bg-[var(--vsc-focusBorder)]" : "bg-transparent"
          }`}
          style={{ left: `${48 + panelWidth - 2}px` }}
        />
      )}
    </div>
  );
};

export default Sidebar;