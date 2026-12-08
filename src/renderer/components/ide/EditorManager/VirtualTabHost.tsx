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
import { X, Settings as SettingsIcon, FileJson, UserCircle, Keyboard, Search, Circle, Network, Blocks, Terminal as TerminalIcon } from "lucide-react";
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
import ApiTraffic from "../ApiTraffic";
import ExtensionsManager from "../../../modules/extensions/components/ExtensionsManager";
import { useTerminalStore } from "../../../store/terminalStore";

type VirtualTabId =
  | "settings"
  | "profiles"
  | "keyboardShortcuts"
  | "keybindings.json"
  | "apiTraffic"
  | "extensions"
  | "terminal";

interface VirtualTab {
  id: VirtualTabId;
  title: string;
  icon: React.ReactNode;
}

const VIRTUAL_TABS: Record<VirtualTabId, VirtualTab> = {
  settings: {
    id: "settings",
    title: "Settings",
    icon: <SettingsIcon size={13} />,
  },
  profiles: {
    id: "profiles",
    title: "Profiles",
    icon: <UserCircle size={13} />,
  },
  keyboardShortcuts: {
    id: "keyboardShortcuts",
    title: "Keyboard Shortcuts",
    icon: <Keyboard size={13} />,
  },
  "keybindings.json": {
    id: "keybindings.json",
    title: "keybindings.json",
    icon: <FileJson size={13} className="text-[#cbcb41]" />,
  },
  apiTraffic: {
    id: "apiTraffic",
    title: "API Traffic",
    icon: <Network size={13} className="text-cyan-300" />,
  },
  extensions: {
    id: "extensions",
    title: "Extensions",
    icon: <Blocks size={13} />,
  },
  terminal: {
    id: "terminal",
    title: "Terminal",
    icon: <TerminalIcon size={13} className="text-emerald-400" />,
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
  onReorderTabs?: (fromId: string, toId: string) => void;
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
  collaborationSession?: {
    roomId: string;
    role: "owner" | "editor" | "viewer";
  } | null;

  // VirtualTabHost specific
  splitDirection?: SplitDirection;
  onNewFile?: () => void;
  onCreateUntitledFile?: () => void;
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
  const [terminalTabActive, setTerminalTabActive] = useState(false);
  const {
    terminals,
    activeEditorTerminalId,
    setActiveEditorTerminal,
    moveTerminal,
  } = useTerminalStore();
  const editorTerminals = React.useMemo(
    () => terminals.filter((terminal) => terminal.placement === "editor"),
    [terminals],
  );
  const [editorTabOrder, setEditorTabOrder] = useState<string[]>(() => [
    ...props.openFiles.map((file) => `file:${file.id}`),
    ...editorTerminals.map((terminal) => `terminal:${terminal.id}`),
  ]);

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

  useEffect(() => {
    const availableKeys = [
      ...primaryTabIds.map((id) => `file:${id}`),
      ...editorTerminals.map((terminal) => `terminal:${terminal.id}`),
    ];
    setEditorTabOrder((current) => {
      const next = [
      ...current.filter((key) => availableKeys.includes(key)),
      ...availableKeys.filter((key) => !current.includes(key)),
      ];
      return next.length === current.length && next.every((key, index) => key === current[index])
        ? current
        : next;
    });
  }, [primaryTabIds, editorTerminals]);

  const reorderEditorTabs = useCallback((fromKey: string, toKey: string) => {
    setEditorTabOrder((current) => {
      const fromIndex = current.indexOf(fromKey);
      if (fromIndex < 0) return current;
      const next = [...current];
      const [moved] = next.splice(fromIndex, 1);
      const targetIndex = toKey ? next.indexOf(toKey) : next.length;
      if (toKey && targetIndex < 0) return current;
      next.splice(targetIndex, 0, moved);
      return next;
    });
  }, []);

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

  useEffect(() => {
    const openFileIds = new Set(props.openFiles.map((file) => file.id));

    // In the normal editor, the global openFiles collection is the complete
    // tab strip. Keep the pane list synchronized with it so restored sessions
    // render every tab instead of only the active file.
    if (!isSplit) {
      const nextIds = props.openFiles.map((file) => file.id);
      setPrimaryTabIds((current) =>
        current.length === nextIds.length && current.every((id, index) => id === nextIds[index])
          ? current
          : nextIds,
      );
      setPrimaryActiveId((current) => current === props.activeFileId ? current : props.activeFileId);
      return;
    }

    setPrimaryTabIds((prev) => {
      const next = prev.filter((id) => openFileIds.has(id));
      return next.length === prev.length ? prev : next;
    });
    setSecondaryTabIds((prev) => {
      const next = prev.filter((id) => openFileIds.has(id));
      return next.length === prev.length ? prev : next;
    });
  }, [props.openFiles, props.activeFileId, isSplit]);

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
      return nextIds.length === prevIds.length ? prevIds : nextIds;
    });

    setSecondaryTabIds((prevIds) => {
      const nextIds = prevIds.filter((id) => openIds.has(id));
      setSecondaryActiveId((cur) =>
        cur && nextIds.includes(cur) ? cur : nextIds[nextIds.length - 1] ?? null,
      );
      return nextIds.length === prevIds.length ? prevIds : nextIds;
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
    return EditorTabManager.subscribeActive((pageId) => {
      if (pageId === null) {
        setActiveVirtualTab(null);
        setTerminalTabActive(false);
      }
    });
  }, []);

  useEffect(() => {
    const supported: Partial<Record<EditorPageId, VirtualTabId | null>> = {
      settings: "settings",
      profiles: "profiles",
      keyboardShortcuts: "keyboardShortcuts",
      "keybindings.json": "keybindings.json",
      extensions: "extensions",
      snippets: null,
      tasks: null,
      themes: null,
      apiTraffic: "apiTraffic",
      terminal: "terminal",
    };

    if (!hasInitializedTabsRef.current) {
      const pendingRequest = EditorTabManager.consumePendingRequest();
      if (pendingRequest) {
        const target = supported[pendingRequest.pageId];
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
      const remaining = openVirtualTabs.filter((tabId) => tabId !== id);
      const next = activeVirtualTab === id
        ? remaining[remaining.length - 1] ?? null
        : activeVirtualTab;
      setOpenVirtualTabs(remaining);
      setActiveVirtualTab(next);
      if (EditorTabManager.isEditorActive(id)) EditorTabManager.setActiveEditor(next);
    },
    [activeVirtualTab, openVirtualTabs],
  );

  useEffect(() => {
    const handleMoveTerminalToEditor = (event: Event) => {
      const terminalId = (event as CustomEvent<{ terminalId?: string }>).detail?.terminalId;
      if (terminalId) {
        moveTerminal(terminalId, "editor");
        setActiveEditorTerminal(terminalId);
      }
      EditorTabManager.setActiveEditor(null);
      setActiveVirtualTab("terminal");
      setTerminalTabActive(true);
    };
    const handleMoveTerminalToPanel = () => {
      setTerminalTabActive(false);
      setActiveVirtualTab(null);
    };
    window.addEventListener("terminal:move-to-editor", handleMoveTerminalToEditor);
    window.addEventListener("terminal:move-to-panel", handleMoveTerminalToPanel);
    return () => {
      window.removeEventListener("terminal:move-to-editor", handleMoveTerminalToEditor);
      window.removeEventListener("terminal:move-to-panel", handleMoveTerminalToPanel);
    };
  }, [moveTerminal, setActiveEditorTerminal]);

  const handleSelectRealTab = useCallback(
    (fileId: string) => {
      setActiveVirtualTab(null);
      setTerminalTabActive(false);
      EditorTabManager.setActiveEditor(null);
      props.onSelectTab(fileId);
    },
    [props],
  );

  const handleOpenSettingsJson = useCallback(() => {
    if (props.onOpenSettingsJson) {
      props.onOpenSettingsJson();
      setActiveVirtualTab(null);
      setTerminalTabActive(false);
      EditorTabManager.setActiveEditor(null);
    }
  }, [props]);

  const handlePrimarySelectTab = useCallback(
    (id: string) => {
      setActiveVirtualTab(null);
      setTerminalTabActive(false);
      EditorTabManager.setActiveEditor(null);
      if (isSplit) {
        setPrimaryActiveId(id);
      }
      props.onSelectTab(id);
    },
    [isSplit, props.onSelectTab],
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

  const showingVirtualTab = activeVirtualTab !== null && activeVirtualTab !== "terminal";

  // 1. Render Virtual keybindings.json page
  if (showingVirtualTab) {
    return (
      <div
        className="h-full flex flex-col bg-background text-primary"
        style={{
          backdropFilter: "blur(8px)",
          borderRadius: "12px",
          margin: 0,
          border: "1px solid var(--vsc-side-bar-border)",
          overflow: "hidden",
        }}
      >
        <div
          className="flex items-center overflow-x-auto flex-shrink-0 scrollbar-thin px-2 py-1.5 gap-0.5"
          style={{
            backdropFilter: "blur(4px)",
            borderBottom: "1px solid var(--vsc-side-bar-border)",
          }}
        >
          {props.openFiles.map((file: OpenFile) => (
            <div
              key={file.id}
              onMouseDown={(event) => {
                if (event.button === 0) {
                  handleSelectRealTab(file.id);
                }
              }}
              onClick={(event) => {
                event.stopPropagation();
                handleSelectRealTab(file.id);
              }}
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
                onClick={() => {
                  setActiveVirtualTab(tabId);
                  EditorTabManager.setActiveEditor(tabId);
                }}
                className={`group flex items-center gap-1.5 px-3 py-1 text-xs cursor-pointer select-none flex-shrink-0 transition-all duration-150 rounded-md ${
                  isActive
                    ? 'bg-white/10 text-primary'
                    : 'text-secondary hover:bg-btn-hover/30 hover:text-primary'
                }`}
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
          {activeVirtualTab === "settings" ? (
            <SettingsEditor onOpenJson={handleOpenSettingsJson} />
          ) : activeVirtualTab === "profiles" ? (
            <ProfilesEditor />
          ) : activeVirtualTab === "keyboardShortcuts" ? (
            <KeyboardShortcutsEditor onOpenJson={() => EditorTabManager.openEditor("keybindings.json")} />
          ) : activeVirtualTab === "keybindings.json" ? (
            <ShortcutJsonEditor />
          ) : activeVirtualTab === "apiTraffic" ? (
            <ApiTraffic workspacePath={props.workspaceRoot || null} onClose={() => closeVirtualTab("apiTraffic")} />
          ) : activeVirtualTab === "extensions" ? (
            <ExtensionsManager workspacePath={props.workspaceRoot || null} />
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
    onCreateUntitledFile: props.onCreateUntitledFile,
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
    collaborationSession: props.collaborationSession,
    terminalTabOpen: editorTerminals.length > 0,
    terminalTabActive: terminalTabActive && editorTerminals.length > 0,
    activeEditorTerminalId,
    terminalSessions: editorTerminals,
    tabOrder: editorTabOrder,
    onReorderEditorTabs: reorderEditorTabs,
    onSelectTerminalTab: (id: string) => {
      setActiveEditorTerminal(id);
      setActiveVirtualTab("terminal");
      setTerminalTabActive(true);
      EditorTabManager.setActiveEditor(null);
    },
    onCloseTerminalTab: (id: string) => {
      moveTerminal(id, "panel");
      window.dispatchEvent(new CustomEvent("terminal:move-to-panel", { detail: { terminalId: id } }));
    },
  };

  // 2. Render Normal / Split Editor Panels
  return (
    <div className="h-full flex flex-col bg-background">
      {openVirtualTabs.some((tabId) => tabId !== "terminal") && (
        <div className="flex shrink-0 items-center gap-0.5 overflow-x-auto border-b border-border bg-topbar px-2 py-1">
          {openVirtualTabs.filter((tabId) => tabId !== "terminal").map((tabId) => {
            const tab = VIRTUAL_TABS[tabId];
            return (
              <div
                key={tabId}
                role="tab"
                aria-selected="false"
                onClick={() => {
                  setActiveVirtualTab(tabId);
                  EditorTabManager.setActiveEditor(tabId);
                }}
                className="group flex shrink-0 cursor-pointer items-center gap-1.5 rounded px-3 py-1 text-xs text-secondary transition-colors hover:bg-btn-hover hover:text-primary"
                title={tab.title}
              >
                {tab.icon}
                <span>{tab.title}</span>
                <button
                  type="button"
                  onClick={(event) => {
                    event.stopPropagation();
                    closeVirtualTab(tabId);
                  }}
                  className="rounded p-0.5 opacity-0 transition-opacity group-hover:opacity-100 hover:bg-btn-hover"
                  title={`Close ${tab.title}`}
                  aria-label={`Close ${tab.title}`}
                >
                  <X size={10} />
                </button>
              </div>
            );
          })}
        </div>
      )}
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
            key={`primary-${isSplit ? 'split' : 'single'}-${(isSplit ? primaryActiveId : props.activeFileId) || 'none'}`}
            {...editorPanelCommonProps}
            visibleFileIds={primaryTabIds}
            activeFileId={isSplit ? primaryActiveId : props.activeFileId}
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
              terminalTabOpen={false}
              terminalTabActive={false}
              onSelectTerminalTab={undefined}
              onCloseTerminalTab={undefined}
              visibleFileIds={secondaryTabIds}
              activeFileId={secondaryActiveId}
              onSelectTab={handleSecondarySelectTab}
              onCloseTab={handleSecondaryCloseTab}
              ref={editorPanelRef2}
            />
          </div>
        )}
      </div>

    </div>
  );
});

VirtualTabHost.displayName = "VirtualTabHost";

export default VirtualTabHost;