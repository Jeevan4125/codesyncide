// src/renderer/components/ide/EditorManager/VirtualTabHost.tsx

import React, {
  useCallback,
  useEffect,
  useState,
  forwardRef,
  useRef,
  useImperativeHandle,
  useLayoutEffect,
} from "react";
import { X, Settings as SettingsIcon, FileJson, UserCircle, Keyboard, Search, Circle } from "lucide-react";
import EditorPanel, { OpenFile, type EditorPanelHandle, type RecentFile } from "../EditorPanel";
import { EditorTabManager, EditorPageId } from "./EditorTabManager";
import { SettingsEditor, SettingsJsonEditor } from "../../../modules/settings";
import { ProfilesEditor } from "../../../modules/profiles";
import {
  KeyboardShortcutsEditor,
  ShortcutJsonEditor,
} from "../../../modules/keyboard-shortcuts";
import { SplitDirection, SplitViewManager, unsplitEditor, setSplitRatio } from "./SplitViewManager";
import { Splitter } from "./Splitter";
import type { FileTreeNode } from "../../../electron.d";

type VirtualTabId =
  | "keybindings.json";

interface VirtualTab {
  id: VirtualTabId;
  title: string;
  icon: React.ReactNode;
}

const VIRTUAL_TABS: Record<VirtualTabId, VirtualTab> = {
  "keybindings.json": {
    id: "keybindings.json",
    title: "keybindings.json",
    icon: <FileJson size={13} className="text-[#cbcb41]" />,
  },
};

// ===== UPDATED PROPS INTERFACE =====
interface VirtualTabHostProps {
  // EditorPanel props
  openFiles: OpenFile[];
  visibleFileIds?: string[];
  activeFileId: string | null;
  onSelectTab: (id: string) => void;
  onCloseTab: (id: string) => void;
  onContentChange: (id: string, content: string) => void;
  onSave: (id: string) => void;
  onReorderTabs?: (fromIndex: number, toIndex: number) => void;
  onFormattingError?: (filePath: string, message: string) => void;
  onFileNavigate?: (path: string) => void;
  onFolderNavigate?: (path: string) => void;
  onSymbolNavigate?: (symbol: any) => void;
  formatOnPaste?: boolean;
  workspaceName?: string;
  recentFiles?: RecentFile[];
  onCloseOtherTabs?: (id: string) => void;
  onCloseTabsToRight?: (index: number) => void;
  onCloseSavedTabs?: () => void;
  onCloseAllTabs?: () => void;
  onTogglePinTab?: (id: string) => void;
  onSplitRight?: (id: string) => void;
  onAddFileToChat?: (path: string) => void;
  onFindFileReferences?: (path: string) => void;
  workspaceRoot?: string;

  // VirtualTabHost specific
  splitDirection?: SplitDirection;
  onNewFile?: () => void;
  onOpenFolder?: () => void;
  onAskAI?: () => void;
  onCloneRepository?: () => void;
  onOpenRecentFile?: (path: string) => void;
  onRemoveRecentFile?: (path: string) => void;
  fileTree?: FileTreeNode[];

  // ===== NEW: Add onEditorMount callback =====
  onEditorMount?: (editor: any, monaco: any) => void;

  // ===== NEW: Callback for opening settings.json as a normal file =====
  onOpenSettingsJson?: () => void;

  // ===== NEW: Callback for opening Settings Editor as a normal file =====
  onOpenSettings?: () => void;

  // ===== NEW: Callback for opening Profiles Editor as a normal file =====
  onOpenProfiles?: () => void;

  // ===== NEW: Callback for opening Keyboard Shortcuts Editor as a normal file =====
  onOpenKeyboardShortcuts?: () => void;

  // ===== NEW: Breakpoint callback =====
  onBreakpointsChange?: (filePath: string, lines: number[]) => void;
}

// Helper function to flatten file tree
function flattenFileTree(tree: FileTreeNode[]): Array<{ id: string; name: string; path: string; type: 'file' | 'folder' }> {
  const result: Array<{ id: string; name: string; path: string; type: 'file' | 'folder' }> = [];

  const traverse = (node: FileTreeNode) => {
    result.push({
      id: node.id,
      name: node.name,
      path: node.path,
      type: node.type,
    });
    if (node.children) {
      node.children.forEach(traverse);
    }
  };

  tree.forEach(traverse);
  return result;
}

const VirtualTabHost = forwardRef<EditorPanelHandle, VirtualTabHostProps>((props, ref) => {
  const [openVirtualTabs, setOpenVirtualTabs] = useState<VirtualTabId[]>([]);
  const [activeVirtualTab, setActiveVirtualTab] = useState<VirtualTabId | null>(
    null,
  );

  // We need two refs to handle splitting
  const editorPanelRef = useRef<EditorPanelHandle | null>(null);
  const editorPanelRef2 = useRef<EditorPanelHandle | null>(null);

  // --- SPLIT VIEW: live ratio driven by SplitViewManager -----------------
  const [primarySize, setPrimarySize] = useState<number>(
    () => SplitViewManager.getState().splitRatio * 100,
  );

  useEffect(() => {
    return SplitViewManager.subscribe((state) => {
      setPrimarySize(state.splitRatio * 100);
    });
  }, []);

  const handleSplitterResize = useCallback((newPrimarySize: number) => {
    setPrimarySize(newPrimarySize);
    setSplitRatio(newPrimarySize / 100);
  }, []);

  // --- SPLIT VIEW: each pane tracks its OWN active tab --------------------
  const [primaryActiveId, setPrimaryActiveId] = useState<string | null>(
    props.activeFileId,
  );
  // FIX: Start with null instead of props.activeFileId
  const [secondaryActiveId, setSecondaryActiveId] = useState<string | null>(null);

  // --- SPLIT VIEW: each pane also tracks its OWN set of visible tabs -----
  const [primaryTabIds, setPrimaryTabIds] = useState<string[]>(() =>
    props.openFiles.map((f) => f.id),
  );
  // FIX: Start empty
  const [secondaryTabIds, setSecondaryTabIds] = useState<string[]>([]);

  const isSplit = !!props.splitDirection && props.splitDirection !== "none";
  const prevIsSplitRef = useRef(isSplit);

  // FIX: Track if we're in the middle of opening a split
  const isOpeningSplitRef = useRef(false);
  // FIX: Track if we're in the middle of closing a split
  const isClosingSplitRef = useRef(false);

  // FIX: Store secondary tabs before they get cleared
  const pendingSecondaryTabsRef = useRef<string[]>([]);
  const pendingSecondaryActiveRef = useRef<string | null>(null);

  // FIX: Track if initial virtual tabs have been opened
  const hasInitializedTabsRef = useRef(false);

  // Always-fresh refs so effects never act on stale closures of these
  // lists when React batches multiple state updates in the same tick
  const primaryTabIdsRef = useRef(primaryTabIds);
  const secondaryTabIdsRef = useRef(secondaryTabIds);
  const primaryActiveIdRef = useRef(primaryActiveId);
  const secondaryActiveIdRef = useRef(secondaryActiveId);

  useEffect(() => {
    primaryTabIdsRef.current = primaryTabIds;
  }, [primaryTabIds]);

  useEffect(() => {
    secondaryTabIdsRef.current = secondaryTabIds;
  }, [secondaryTabIds]);

  useEffect(() => {
    primaryActiveIdRef.current = primaryActiveId;
  }, [primaryActiveId]);

  useEffect(() => {
    secondaryActiveIdRef.current = secondaryActiveId;
  }, [secondaryActiveId]);

  // Whenever a NEW file becomes the globally-active file, route it into the
  // primary pane.
  useEffect(() => {
    setPrimaryActiveId(props.activeFileId);
    if (props.activeFileId) {
      setPrimaryTabIds((prev) =>
        prev.includes(props.activeFileId!) ? prev : [...prev, props.activeFileId!],
      );
    }
  }, [props.activeFileId]);

  // FIX: Use useLayoutEffect instead of useEffect to seed the split BEFORE browser paints
  useLayoutEffect(() => {
    if (isSplit && !prevIsSplitRef.current) {
      // Split just opened - clone ONLY the currently active file, like
      // VS Code's "Split Right"/"Split Down" (not the whole tab strip).
      const activeId = primaryActiveIdRef.current;
      if (activeId) {
        setSecondaryActiveId(activeId);
        setSecondaryTabIds([activeId]);
        // FIX: Mark that we're opening a split
        isOpeningSplitRef.current = true;
        isClosingSplitRef.current = false;
      }
    } else if (!isSplit && prevIsSplitRef.current) {
      // Split just closed (unsplit). Fold secondary's tabs into primary so
      // the primary pane's tab strip/content doesn't regress to a stale or
      // empty view.
      console.log('🔄 Split closing - merging secondary tabs into primary');
      
      // FIX: Use pending refs if available, otherwise use current refs
      let secondaryIdsNow = pendingSecondaryTabsRef.current;
      let secondaryActiveNow = pendingSecondaryActiveRef.current;
      
      // If pending is empty, try the current refs
      if (secondaryIdsNow.length === 0) {
        secondaryIdsNow = secondaryTabIdsRef.current;
        secondaryActiveNow = secondaryActiveIdRef.current;
      }
      
      const primaryIdsNow = primaryTabIdsRef.current;

      console.log('📊 Closing - Primary tabs:', primaryIdsNow);
      console.log('📊 Closing - Secondary tabs (pending):', secondaryIdsNow);

      // Merge secondary tabs into primary
      let mergedTabs = [...primaryIdsNow];
      if (secondaryIdsNow && secondaryIdsNow.length > 0) {
        secondaryIdsNow.forEach((id) => {
          if (!mergedTabs.includes(id)) {
            mergedTabs.push(id);
          }
        });
        
        console.log('📋 Merged tabs (primary + secondary):', mergedTabs);
        // FIX: Always set to a new array to trigger re-render
        setPrimaryTabIds([...mergedTabs]);
      }

      // Set primary active ID
      let newActiveId = null;
      if (primaryActiveIdRef.current && mergedTabs.includes(primaryActiveIdRef.current)) {
        newActiveId = primaryActiveIdRef.current;
        console.log('🎯 Keeping primary active:', newActiveId);
      } else if (secondaryActiveNow && secondaryIdsNow?.includes(secondaryActiveNow)) {
        newActiveId = secondaryActiveNow;
        console.log('🎯 Using secondary active:', newActiveId);
      } else if (secondaryIdsNow && secondaryIdsNow.length > 0) {
        newActiveId = secondaryIdsNow[secondaryIdsNow.length - 1];
        console.log('🎯 Using last secondary tab:', newActiveId);
      } else if (mergedTabs.length > 0) {
        newActiveId = mergedTabs[mergedTabs.length - 1];
        console.log('🎯 Using last primary tab:', newActiveId);
      } else {
        newActiveId = props.activeFileId || null;
        console.log('🎯 Falling back to props.activeFileId:', newActiveId);
      }
      
      setPrimaryActiveId(newActiveId);

      // Clear secondary state and pending refs
      setSecondaryTabIds([]);
      setSecondaryActiveId(null);
      pendingSecondaryTabsRef.current = [];
      pendingSecondaryActiveRef.current = null;
      isOpeningSplitRef.current = false;
      isClosingSplitRef.current = false;
    }
    prevIsSplitRef.current = isSplit;
  }, [isSplit, props.activeFileId]);

  // VS Code behavior: if the secondary pane loses its last tab (e.g. the
  // user closed it, or it was the only file and got closed globally), the
  // split group itself auto-closes instead of sitting there empty showing
  // "No file open".
  useEffect(() => {
    // Don't auto-close while we're in the middle of opening a split
    if (isOpeningSplitRef.current || isClosingSplitRef.current) {
      return;
    }

    if (isSplit && secondaryTabIds.length === 0) {
      console.log('🔄 Auto-closing split - secondary is empty');
      isClosingSplitRef.current = true;
      
      // Merge any remaining tabs before unsplitting
      const secondaryIdsNow = secondaryTabIdsRef.current;
      const primaryIdsNow = primaryTabIdsRef.current;
      
      // Store pending tabs
      pendingSecondaryTabsRef.current = secondaryIdsNow || [];
      pendingSecondaryActiveRef.current = secondaryActiveIdRef.current;
      
      if (secondaryIdsNow && secondaryIdsNow.length > 0) {
        const mergedTabs = [...primaryIdsNow];
        secondaryIdsNow.forEach((id) => {
          if (!mergedTabs.includes(id)) {
            mergedTabs.push(id);
          }
        });
        setPrimaryTabIds(mergedTabs);
        console.log('📋 Auto-close - Merged tabs:', mergedTabs);
      }
      
      setSecondaryActiveId(null);
      unsplitEditor();
      
      setTimeout(() => {
        isClosingSplitRef.current = false;
      }, 200);
    }
  }, [isSplit, secondaryTabIds]);

  // Same VS Code behavior, mirrored for the primary pane: if primary loses
  // its last tab while secondary still has tabs, collapse the split and
  // let secondary become the surviving single pane.
  useEffect(() => {
    if (isSplit && primaryTabIds.length === 0 && secondaryTabIds.length > 0) {
      // Promote secondary's tabs/active id into PRIMARY before unsplitting
      setPrimaryTabIds(secondaryTabIds);
      setPrimaryActiveId(secondaryActiveId);
      setSecondaryTabIds([]);
      unsplitEditor();
    }
  }, [isSplit, primaryTabIds, secondaryTabIds, secondaryActiveId]);

  // Reset the opening flag once the split is fully established
  useEffect(() => {
    if (isOpeningSplitRef.current && secondaryTabIds.length > 0) {
      isOpeningSplitRef.current = false;
    }
  }, [secondaryTabIds]);

  // If a file is closed entirely (removed from the global list), make sure
  // neither pane keeps pointing at, or listing, a tab that no longer exists
  useEffect(() => {
    const openIds = new Set(props.openFiles.map((f) => f.id));

    setPrimaryTabIds((prevIds) => {
      const nextIds = prevIds.filter((id) => openIds.has(id));
      setPrimaryActiveId((cur) =>
        cur && nextIds.includes(cur) ? cur : nextIds[nextIds.length - 1] ?? null,
      );
      return nextIds;
    });

    setSecondaryTabIds((prevIds) => {
      const nextIds = prevIds.filter((id) => openIds.has(id));
      setSecondaryActiveId((cur) =>
        cur && nextIds.includes(cur) ? cur : nextIds[nextIds.length - 1] ?? null,
      );
      return nextIds;
    });
  }, [props.openFiles]);

  // ===== FIX: Reset the primary pane's imperative-handle ref whenever it
  // goes empty (no active file). =====
  useEffect(() => {
    if (!primaryActiveId) {
      editorPanelRef.current = null;
    }
  }, [primaryActiveId]);

  useEffect(() => {
    if (!secondaryActiveId) {
      editorPanelRef2.current = null;
    }
  }, [secondaryActiveId]);

  // ===== FIX: When the primary pane transitions from empty -> has a file
  // force a focus pass once the new EditorPanel/Monaco instance has had time to mount. =====
  const prevPrimaryActiveIdRef = useRef<string | null>(primaryActiveId);
  useEffect(() => {
    const wasEmpty = !prevPrimaryActiveIdRef.current;
    const isNowFilled = !!primaryActiveId;

    if (wasEmpty && isNowFilled) {
      let attempts = 0;
      const maxAttempts = 10;
      const tryFocus = () => {
        attempts++;
        const handle = editorPanelRef.current;
        if (handle && typeof (handle as any).goToLine === 'function') {
          try {
            (handle as any).goToLine(1);
          } catch {
            // ignore
          }
          const textarea = document.querySelector(
            '.monaco-editor textarea.inputarea'
          ) as HTMLTextAreaElement | null;
          textarea?.focus();
          return;
        }
        if (attempts < maxAttempts) {
          setTimeout(tryFocus, 100);
        }
      };
      const timer = setTimeout(tryFocus, 250);
      return () => clearTimeout(timer);
    }

    prevPrimaryActiveIdRef.current = primaryActiveId;
  }, [primaryActiveId]);

  // --- Per-pane close handlers ---------------------------------------
  const handlePrimaryCloseTab = useCallback(
    (id: string) => {
      setPrimaryTabIds((prev) => {
        const next = prev.filter((t) => t !== id);

        setPrimaryActiveId((cur) =>
          cur === id ? next[next.length - 1] ?? null : cur,
        );

        const stillOpenElsewhere = isSplit && secondaryTabIds.includes(id);
        if (!stillOpenElsewhere) {
          props.onCloseTab(id);
        }

        return next;
      });
    },
    [isSplit, secondaryTabIds, props],
  );

  const handleSecondaryCloseTab = useCallback(
    (id: string) => {
      setSecondaryTabIds((prev) => {
        const next = prev.filter((t) => t !== id);

        setSecondaryActiveId((cur) =>
          cur === id ? next[next.length - 1] ?? null : cur,
        );

        const stillOpenElsewhere = primaryTabIds.includes(id);
        if (!stillOpenElsewhere) {
          props.onCloseTab(id);
        }

        return next;
      });
    },
    [primaryTabIds, props],
  );

  // ===== FIX: use primaryActiveId (state) as the dependency instead of
  // editorPanelRef.current. =====
  useImperativeHandle(
    ref,
    () => ({
      undo: () => editorPanelRef.current?.undo?.(),
      redo: () => editorPanelRef.current?.redo?.(),
      getPosition: () => editorPanelRef.current?.getPosition?.() ?? null,
      getDiagnosticsCount: () => editorPanelRef.current?.getDiagnosticsCount?.() ?? { errors: 0, warnings: 0 },
      getEOL: () => editorPanelRef.current?.getEOL?.() ?? "LF",
      onStatusChange: (cb) => editorPanelRef.current?.onStatusChange?.(cb) ?? (() => {}),
      goToLine: (line: number) => editorPanelRef.current?.goToLine?.(line),
      getBreakpoints: () => editorPanelRef.current?.getBreakpoints?.() ?? [],
      toggleBreakpoint: (line: number) => editorPanelRef.current?.toggleBreakpoint?.(line),
      clearBreakpoints: () => editorPanelRef.current?.clearBreakpoints?.(),
    }),
    [primaryActiveId],
  );

  const openVirtual = useCallback((id: VirtualTabId) => {
    setOpenVirtualTabs((prev) => (prev.includes(id) ? prev : [...prev, id]));
    setActiveVirtualTab(id);
  }, []);

  useEffect(() => {
    const supported: Partial<Record<EditorPageId, VirtualTabId | null>> = {
      "keybindings.json": "keybindings.json",
      extensions: null,
      snippets: null,
      tasks: null,
      themes: null,
    };

    if (!hasInitializedTabsRef.current) {
      const lastRequest = EditorTabManager.getLastRequest();
      if (lastRequest) {
        const target = supported[lastRequest.pageId];
        if (target) {
          openVirtual(target);
          hasInitializedTabsRef.current = true;
        }
      }
    }

    const unsubscribe = EditorTabManager.subscribe((request) => {
      const target = supported[request.pageId];
      if (target) {
        openVirtual(target);
      }
    });

    return unsubscribe;
  }, [openVirtual]);

  const closeVirtualTab = useCallback(
    (id: VirtualTabId) => {
      setOpenVirtualTabs((prev) => prev.filter((t) => t !== id));
      setActiveVirtualTab((current) => {
        if (current !== id) return current;
        const remaining = openVirtualTabs.filter((t) => t !== id);
        return remaining.length > 0 ? remaining[remaining.length - 1] : null;
      });
    },
    [openVirtualTabs],
  );

  const handleSelectRealTab = useCallback(
    (fileId: string) => {
      setActiveVirtualTab(null);
      props.onSelectTab(fileId);
    },
    [props],
  );

  const handleOpenSettingsJson = useCallback(() => {
    if (props.onOpenSettingsJson) {
      props.onOpenSettingsJson();
    }
  }, [props]);

  const handleOpenSettings = useCallback(() => {
    if (props.onOpenSettings) {
      props.onOpenSettings();
    }
  }, [props]);

  const handleOpenProfiles = useCallback(() => {
    if (props.onOpenProfiles) {
      props.onOpenProfiles();
    }
  }, [props]);

  const handleOpenKeyboardShortcuts = useCallback(() => {
    if (props.onOpenKeyboardShortcuts) {
      props.onOpenKeyboardShortcuts();
    }
  }, [props]);

  const handlePrimarySelectTab = useCallback(
    (id: string) => {
      setPrimaryActiveId(id);
      props.onSelectTab(id);
    },
    [props],
  );

  const handleSecondarySelectTab = useCallback((id: string) => {
    setSecondaryActiveId(id);
  }, []);

  // ===== FIX: Enhanced unsplit handler - stores tabs before clearing =====
  const handleUnsplit = useCallback(() => {
    console.log('🔲 Unsplit triggered - current state:', {
      isSplit,
      secondaryTabIds: secondaryTabIdsRef.current,
      secondaryActiveId: secondaryActiveIdRef.current,
      primaryTabIds: primaryTabIdsRef.current,
    });

    // If we're not in a split, do nothing
    if (!isSplit) return;

    // Mark that we're closing the split
    isClosingSplitRef.current = true;

    // Get current state from refs (always fresh)
    const secondaryIds = secondaryTabIdsRef.current;
    const secondaryActive = secondaryActiveIdRef.current;
    const primaryIds = primaryTabIdsRef.current;

    console.log('📊 Before merge - Primary tabs:', primaryIds);
    console.log('📊 Before merge - Secondary tabs:', secondaryIds);

    // STORE the secondary tabs in pending refs BEFORE clearing
    pendingSecondaryTabsRef.current = secondaryIds || [];
    pendingSecondaryActiveRef.current = secondaryActive;

    // Merge secondary into primary
    let mergedTabs = [...primaryIds];
    if (secondaryIds && secondaryIds.length > 0) {
      secondaryIds.forEach((id) => {
        if (!mergedTabs.includes(id)) {
          mergedTabs.push(id);
        }
      });
      
      console.log('📋 After merge - Combined tabs:', mergedTabs);
      setPrimaryTabIds([...mergedTabs]); // Create new array to force re-render
    }

    // Set primary active ID
    let newActiveId = null;
    if (primaryActiveIdRef.current && mergedTabs.includes(primaryActiveIdRef.current)) {
      newActiveId = primaryActiveIdRef.current;
      console.log('🎯 Keeping primary active:', newActiveId);
    } else if (secondaryActive && secondaryIds?.includes(secondaryActive)) {
      newActiveId = secondaryActive;
      console.log('🎯 Using secondary active:', newActiveId);
    } else if (secondaryIds && secondaryIds.length > 0) {
      newActiveId = secondaryIds[secondaryIds.length - 1];
      console.log('🎯 Using last secondary tab:', newActiveId);
    } else if (mergedTabs.length > 0) {
      newActiveId = mergedTabs[mergedTabs.length - 1];
      console.log('🎯 Using last primary tab:', newActiveId);
    } else {
      newActiveId = props.activeFileId || null;
      console.log('🎯 Falling back to props.activeFileId:', newActiveId);
    }
    
    setPrimaryActiveId(newActiveId);

    // Clear secondary state
    setSecondaryTabIds([]);
    setSecondaryActiveId(null);
    
    console.log('🔄 Calling unsplitEditor()');
    unsplitEditor();
    
    // Reset the closing flag after state updates
    setTimeout(() => {
      isClosingSplitRef.current = false;
      // Don't clear pending refs here - the useLayoutEffect will use them
      console.log('✅ Split close complete');
    }, 200);
  }, [isSplit, props.activeFileId]);

  const showingVirtualTab = activeVirtualTab !== null;

  // 1. Render Virtual keybindings.json page
  if (showingVirtualTab) {
    return (
      <div
        className="h-full flex flex-col"
        style={{
          background: "rgba(30, 30, 30, 0.85)",
          backdropFilter: "blur(8px)",
          borderRadius: "12px",
          margin: "4px",
          border: "1px solid var(--vsc-side-bar-border)",
          boxShadow: "0 4px 24px rgba(0, 0, 0, 0.08), 0 1px 4px rgba(0, 0, 0, 0.04)",
          overflow: "hidden",
          color: "var(--vsc-foreground)",
        }}
      >
        <div
          className="flex items-center overflow-x-auto flex-shrink-0 scrollbar-thin px-2 py-1.5 gap-0.5"
          style={{
            background: "rgba(30, 30, 30, 0.3)",
            backdropFilter: "blur(4px)",
            borderBottom: "1px solid var(--vsc-side-bar-border)",
          }}
        >
          {props.openFiles.map((file: OpenFile) => (
            <div
              key={file.id}
              onClick={() => handleSelectRealTab(file.id)}
              className="group flex items-center gap-1.5 px-3 py-1 text-xs cursor-pointer select-none flex-shrink-0 transition-all duration-150 rounded-md text-secondary hover:bg-btn-hover/30 hover:text-primary"
              style={{ background: "transparent" }}
              title={file.path}
            >
              <span className="truncate max-w-[120px]">{file.name}</span>
              {file.isDirty && (
                <Circle size={8} className="fill-current text-secondary flex-shrink-0" />
              )}
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  props.onCloseTab(file.id);
                }}
                className="p-0.5 rounded hover:bg-btn-hover flex-shrink-0 opacity-0 group-hover:opacity-100 transition-all duration-150"
                title="Close"
              >
                <X size={10} className="text-secondary hover:text-primary" />
              </button>
            </div>
          ))}

          {openVirtualTabs.map((tabId) => {
            const tab = VIRTUAL_TABS[tabId];
            const isActive = activeVirtualTab === tabId;
            return (
              <div
                key={tabId}
                onClick={() => setActiveVirtualTab(tabId)}
                className={`group flex items-center gap-1.5 px-3 py-1 text-xs cursor-pointer select-none flex-shrink-0 transition-all duration-150 rounded-md ${
                  isActive
                    ? 'bg-white/10 text-primary'
                    : 'text-secondary hover:bg-btn-hover/30 hover:text-primary'
                }`}
                style={{
                  backdropFilter: isActive ? "blur(4px)" : "none",
                  background: isActive ? "rgba(255, 255, 255, 0.08)" : "transparent",
                }}
                title={tab.title}
              >
                {tab.icon}
                <span className="truncate max-w-[120px]">{tab.title}</span>
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    closeVirtualTab(tabId);
                  }}
                  className={`p-0.5 rounded hover:bg-btn-hover flex-shrink-0 transition-all duration-150 ${
                    isActive ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'
                  }`}
                  title="Close"
                >
                  <X size={10} className="text-secondary hover:text-primary" />
                </button>
              </div>
            );
          })}
        </div>

        <div className="flex-1 overflow-hidden">
          {activeVirtualTab === "keybindings.json" ? (
            <ShortcutJsonEditor />
          ) : (
            <div className="p-4 text-secondary">Unknown virtual tab</div>
          )}
        </div>
      </div>
    );
  }

  const secondarySize = 100 - primarySize;
  const shouldShowSplit = isSplit && (secondaryTabIds.length > 0 || isOpeningSplitRef.current);

  // Build common props for EditorPanel
  const editorPanelCommonProps = {
    openFiles: props.openFiles,
    onContentChange: props.onContentChange,
    onSave: props.onSave,
    onReorderTabs: props.onReorderTabs,
    onFormattingError: props.onFormattingError,
    onFileNavigate: props.onFileNavigate,
    onFolderNavigate: props.onFolderNavigate,
    onSymbolNavigate: props.onSymbolNavigate,
    formatOnPaste: props.formatOnPaste,
    workspaceName: props.workspaceName,
    recentFiles: props.recentFiles,
    onNewFile: props.onNewFile,
    onOpenFolder: props.onOpenFolder,
    onAskAI: props.onAskAI,
    onCloneRepository: props.onCloneRepository,
    onOpenRecentFile: props.onOpenRecentFile,
    onRemoveRecentFile: props.onRemoveRecentFile,
    fileTree: props.fileTree,
    onEditorMount: props.onEditorMount,
    onBreakpointsChange: props.onBreakpointsChange,
    onCloseOtherTabs: props.onCloseOtherTabs,
    onCloseTabsToRight: props.onCloseTabsToRight,
    onCloseSavedTabs: props.onCloseSavedTabs,
    onCloseAllTabs: props.onCloseAllTabs,
    onTogglePinTab: props.onTogglePinTab,
    onSplitRight: props.onSplitRight,
    onAddFileToChat: props.onAddFileToChat,
    onFindFileReferences: props.onFindFileReferences,
    workspaceRoot: props.workspaceRoot,
  };

  // 2. Render Normal / Split Editor Panels
  return (
    <div className="h-full flex flex-col bg-background">
      <div
        className={`flex-1 min-h-0 flex ${
          props.splitDirection === "right"
            ? "flex-row"
            : props.splitDirection === "down"
              ? "flex-col"
              : "flex-col"
        }`}
      >
        {/* Primary Editor Panel */}
        <div
          className="min-w-0 min-h-0 overflow-hidden"
          style={shouldShowSplit ? { flex: `0 0 ${primarySize}%` } : { flex: "1 1 auto" }}
        >
          <EditorPanel
            // FIX: Add key to force re-render when split state changes
            key={`primary-${isSplit ? 'split' : 'single'}-${primaryActiveId || 'none'}`}
            {...editorPanelCommonProps}
            visibleFileIds={primaryTabIds}
            activeFileId={primaryActiveId}
            onSelectTab={handlePrimarySelectTab}
            onCloseTab={handlePrimaryCloseTab}
            ref={editorPanelRef}
          />
        </div>

        {/* Draggable divider */}
        {shouldShowSplit && (
          <Splitter
            direction={props.splitDirection!}
            primarySize={primarySize}
            onResize={handleSplitterResize}
            minSize={15}
            maxSize={85}
          />
        )}

        {/* Secondary Editor Panel */}
        {shouldShowSplit && (
          <div
            className="min-w-0 min-h-0 overflow-hidden relative"
            style={{ flex: `0 0 ${secondarySize}%` }}
          >
            <button
              onClick={handleUnsplit}
              title="Close split editor"
              className="absolute top-1 right-1 z-30 p-1 rounded bg-topbar/80 border border-border text-secondary hover:text-primary hover:bg-btn-hover transition-colors duration-100"
            >
              <X size={12} />
            </button>
            <EditorPanel
              {...editorPanelCommonProps}
              visibleFileIds={secondaryTabIds}
              activeFileId={secondaryActiveId}
              onSelectTab={handleSecondarySelectTab}
              onCloseTab={handleSecondaryCloseTab}
              ref={editorPanelRef2}
            />
          </div>
        )}
      </div>

      {/* Virtual Tab Chips at the bottom */}
      {openVirtualTabs.length > 0 && (
        <VirtualTabChips
          tabs={openVirtualTabs}
          onSelect={setActiveVirtualTab}
          onClose={closeVirtualTab}
        />
      )}
    </div>
  );
});

VirtualTabHost.displayName = "VirtualTabHost";

const VirtualTabChips: React.FC<{
  tabs: VirtualTabId[];
  onSelect: (id: VirtualTabId) => void;
  onClose: (id: VirtualTabId) => void;
}> = ({ tabs, onSelect, onClose }) => {
  return (
    <div className="flex items-center gap-1.5 px-2 py-1 bg-[#1e1e1e] border-t border-border flex-shrink-0">
      <span className="text-[10px] uppercase tracking-wide text-secondary/60 px-1">
        Open
      </span>
      {tabs.map((tabId) => {
        const tab = VIRTUAL_TABS[tabId];
        return (
          <button
            key={tabId}
            onClick={() => onSelect(tabId)}
            className="group flex items-center gap-1.5 px-2 py-0.5 rounded text-[11px] text-secondary hover:bg-btn-hover hover:text-primary transition-colors duration-100"
          >
            {tab.icon}
            {tab.title}
            <span
              onClick={(e) => {
                e.stopPropagation();
                onClose(tabId);
              }}
              className="opacity-0 group-hover:opacity-100 p-0.5 rounded hover:bg-btn-hover"
            >
              <X size={10} />
            </span>
          </button>
        );
      })}
    </div>
  );
};

export default VirtualTabHost;