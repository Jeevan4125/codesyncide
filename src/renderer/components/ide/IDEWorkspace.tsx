// src/renderer/components/ide/IDEWorkspace.tsx

import React, { useCallback, useEffect, useState, useRef, useMemo } from 'react';
import { useAuth } from '../AuthContext';
import httpApi from '../../services/api';
import Sidebar, { type SidebarTab } from './Sidebar';
import MenuBar from './MenuBar';
import { useCodingActivity } from './useCodingActivity';
import { languageFromFileName, type OpenFile, type EditorPanelHandle } from './EditorPanel';
import VirtualTabHost from './EditorManager/VirtualTabHost';
import type { FileItem } from './FileExplorer';
import BottomPanel from '../bottom-panel/BottomPanel';
import StatusBar from './StatusBar';
import GuestModal from './GuestModal';
import ToastContainer, { type ToastData } from './Toast';
import { AISidebar } from '../../modules/ai-assistant';
import type { FileTreeNode, RecentFile } from '../../electron.d';
import HubSidebar from '../hub/HubSidebar';
// REMOVE THIS IMPORT - we'll define HubTab locally to avoid conflict
// import type { HubTab } from '../hub/CodeSyncHub';
import {
  prettierService,
  isFormattableFile,
  invalidatePrettierConfigCache,
  isPrettierConfigFile,
} from '../../modules/prettier-formatter';
import { loadPrettierConfigForFile } from '../../modules/prettier-formatter/services/configLoader';
import { SettingsStore, SETTINGS_SCHEMA, supportsWorkspaceScope } from '../../modules/settings';
import {
  getParserDescriptor,
  resolveSupportedLanguage,
} from '../../modules/prettier-formatter/utils/languageParserMap';
import { BreadcrumbItem as BreadcrumbItemType } from '../../modules/breadcrumb/types';
import CollaborationPage from '../../modules/team-collaboration/components/CollaborationPage';
import CollaborationSidebar from '../../modules/team-collaboration/components/CollaborationSidebar';
import AndroidEmulatorPanel from './AndroidEmulatorPanel';
import LoadingIndicator from '../LoadingIndicator';
import { useCollaboration } from '../../modules/team-collaboration';
import { collaborationApi } from '../../modules/team-collaboration/services/collaborationApi';
import { socketService } from '../../modules/team-collaboration/services/socketService';
import NotificationToast from '../../modules/team-collaboration/components/NotificationToast';
import CommandPalette from './CommandPalette/CommandPalette';
import CodeRadarPanel, { type CodeRadarDiagnostic } from './CodeRadarPanel';
import CodeConnectionsPanel, {
  type CodeConnectionFile,
} from './CodeConnectionsPanel';
import { useCommandPalette } from './CommandPalette/useCommandPalette';
import ManageMenu from './ManageMenu/ManageMenu';
import { useRegisterCoreCommands } from '../../services/useRegisterCoreCommands';
import { useRegisterGitCommands } from '../../services/useRegisterGitCommands';
import { useKeyboardShortcutManager } from '../../services/useKeyboardShortcutManager';
import { CommandService } from '../../services/CommandService';
import { CommandRegistry } from '../../services/CommandRegistry';
import { ThemePickers } from '../../modules/theme-manager';
import { SplitViewManager, SplitDirection } from './EditorManager/SplitViewManager';
import NewFileTypeModal, { type NewFileTypeOption } from './NewFileTypeModal';
import CloneRepositoryModal from './CloneRepositoryModal';
import { EditorTabManager } from './EditorManager/EditorTabManager';
import BreakpointUI from './BreakpointUI';
import BreakpointManager from './BreakpointManager';
import { X, Bug, Circle, FileCode2, FolderOpen, Play, Save, Users, Minimize2 } from 'lucide-react';

// ===== SESSION PERSISTENCE IMPORTS =====
import sessionService from '../../services/WorkspaceSessionService';
import type { WorkspaceSession } from '../../services/WorkspaceSessionService';

// ===== IMPORT EDITOR ACCESS FUNCTIONS =====
import {
  openFind,
  openReplace,
  openFindInFiles,
  openReplaceInFiles,
  setSearchPanelToggle,
  getActiveEditor,
  executeMonacoAction,
  toggleLineComment,
  toggleBlockComment,
  copyFilePath,
  copyRelativePath,
} from '../ide/editorAccess';

// ===== NEW MODAL IMPORTS =====
import IndentSizeModal from './IndentSizeModal';
import LanguageModal from './LanguageModal';
import EncodingModal from './EncodingModal';
import EolModal from './EolModal';
import ConfirmModal from './ConfirmModal';
import GoToLineModal from '.././ide/GoTo/GoToLineModal';

// ===== SAFE DIALOG UTILITIES =====
import { safePrompt, safeConfirm, safeAlert } from '../../utils/dialogUtils';

// ===== WORKSPACE STORE IMPORTS =====
import { useWorkspaceStore } from '../../store/workspaceStore';
import { useGitStore } from '../../store/gitStore';
// ===== FIX: import PanelTab so BottomPanel tab state has ONE canonical type =====
import { PanelTab, useTerminalStore } from '../../store/terminalStore';

// ===== RUN SYSTEM IMPORTS =====
import { useRunSystem } from '../../hooks/useRunSystem';

// ===== CODESYNC HUB IMPORTS =====
import CodeSyncHub from '../hub/CodeSyncHub';
import { recordAnalyticsEvent } from '../../services/teamAnalyticsService';
import { notificationService } from '../../services/notificationService';
import { useNotificationStore } from '../../store/notificationStore';

// ===== DEFINE HubTab LOCALLY to avoid import conflict =====
export type HubTab = 'overview' | 'analytics' | 'activity' | 'project-map' | 'time-machine' | 'tasks' | 'snapshots' | 'settings';

// ===== IMAGE EXTENSION DETECTION =====
const IMAGE_EXTENSIONS = new Set([
  '.png', '.jpg', '.jpeg', '.gif', '.webp', 
  '.svg', '.bmp', '.ico', '.avif'
]);

const isImageFile = (fileName: string): boolean => {
  const ext = fileName.substring(fileName.lastIndexOf('.')).toLowerCase();
  return IMAGE_EXTENSIONS.has(ext);
};

interface ClipboardItem {
  fileId: string;
  path: string;
  mode: 'copy' | 'cut';
}

// ===== DIAGNOSTIC PROBLEM TYPE =====
// Kept identical in shape to BottomPanel's DiagnosticProblem so the contract
// between the two never drifts. Extended with endLine/endColumn so the full
// diagnostic RANGE (not just the start position) survives from Monaco's
// marker collection all the way to click-to-navigate + highlight.
interface DiagnosticProblem {
  filePath: string;
  fileName: string;
  line: number;
  column: number;
  message: string;
  severity: 'error' | 'warning' | 'info';
  source?: string;
  endLine?: number;
  endColumn?: number;
}

// ============================================================
// DIAGNOSTICS: PATH NORMALIZATION (Bug #2)
// ============================================================
// Used ONLY for internal matching between Monaco model URIs and
// OpenFile.path — never used to change what's actually displayed.
function normalizeDiagnosticPath(path: string): string {
  if (!path) return '';
  return path
    .replace(/\\/g, '/')
    .replace(/^\/([A-Za-z]):/, '$1:')
    .toLowerCase();
}

// Convert a single tree node into the shape FileExplorer expects
function toFileItem(node: FileTreeNode): FileItem {
  return {
    id: node.id,
    name: node.name,
    type: node.type,
    path: node.path,
    children: node.children?.map(toFileItem),
  };
}

// Look up a node's filesystem path by its tree id, within a single tree
function findPathById(node: FileTreeNode, id: string): string | null {
  if (node.id === id) return node.path;
  if (node.children) {
    for (const child of node.children) {
      const found = findPathById(child, id);
      if (found) return found;
    }
  }
  return null;
}

// Look up a full node (path, name, type) by its tree id, within a single tree
function findNodeById(node: FileTreeNode, id: string): FileTreeNode | null {
  if (node.id === id) return node;
  if (node.children) {
    for (const child of node.children) {
      const found = findNodeById(child, id);
      if (found) return found;
    }
  }
  return null;
}

// ===== Multi-root ("workspace") helpers — search across every open root folder =====
function findPathInForest(roots: FileTreeNode[], id: string): string | null {
  for (const root of roots) {
    const found = findPathById(root, id);
    if (found) return found;
  }
  return null;
}

function findNodeInForest(roots: FileTreeNode[], id: string): FileTreeNode | null {
  for (const root of roots) {
    const found = findNodeById(root, id);
    if (found) return found;
  }
  return null;
}

function findContainingRootPath(roots: FileTreeNode[], id: string): string | null {
  for (const root of roots) {
    if (findNodeById(root, id)) return root.path;
  }
  return null;
}

// Helper function to get Monaco editor instance
const getMonacoEditor = (): any => {
  if (typeof window !== 'undefined') {
    const win = window as any;
    if (win.__activeEditor && typeof win.__activeEditor.getModel === 'function') {
      return win.__activeEditor;
    }
  }
  
  const editorElement = document.querySelector('.monaco-editor');
  if (editorElement) {
    const editor = 
      (editorElement as any).__editor ||
      (editorElement as any)._editor ||
      (editorElement as any).editor ||
      (editorElement as any).getEditor?.();
    
    if (editor && typeof editor.getModel === 'function') {
      if (typeof window !== 'undefined') {
        (window as any).__activeEditor = editor;
      }
      return editor;
    }
  }
  
  if (typeof window !== 'undefined') {
    const win = window as any;
    if (win.monaco?.editor) {
      const editors = win.monaco.editor.getEditors?.() || [];
      if (editors.length > 0 && typeof editors[0].getModel === 'function') {
        return editors[0];
      }
    }
  }
  
  return null;
};

const IDEWorkspace: React.FC = () => {
  const { isGuest, user } = useAuth();
  const {
    isInRoom,
    isConnected,
    error,
    refreshRoom,
    participants,
    room,
    openRoomForMessage,
    isCollaborationPaused,
    setCollaborationPaused,
  } = useCollaboration();
  const activeParticipant = participants.find((participant) =>
    isGuest
      ? participant.guestId === user?.id
      : user && "id" in user && participant.userId === user.id,
  );
  const collaborationSession =
    isInRoom && room && activeParticipant
      ? { roomId: room.id, role: activeParticipant.role }
      : null;
  const collaborationActive = isInRoom && !isCollaborationPaused;
  const [connectionStatus, setConnectionStatus] = useState<'Connected' | 'Reconnecting' | 'Offline'>('Offline');

  useEffect(() => {
    const socket = socketService.getSocket();
    if (!socket) {
      setConnectionStatus('Offline');
      return;
    }

    const syncStatus = () => {
      setConnectionStatus(
        socket.connected ? 'Connected' : socket.active ? 'Reconnecting' : 'Offline',
      );
    };

    syncStatus();
    socket.on('connect', syncStatus);
    socket.on('disconnect', syncStatus);
    socket.on('connect_error', syncStatus);
    socket.io.on('reconnect_attempt', syncStatus);
    socket.io.on('reconnect', syncStatus);
    socket.io.on('reconnect_failed', syncStatus);
    return () => {
      socket.off('connect', syncStatus);
      socket.off('disconnect', syncStatus);
      socket.off('connect_error', syncStatus);
      socket.io.off('reconnect_attempt', syncStatus);
      socket.io.off('reconnect', syncStatus);
      socket.io.off('reconnect_failed', syncStatus);
    };
  }, [isConnected, isInRoom]);

  // ===== WORKSPACE AND TERMINAL STORE =====
  const { setWorkspace, workspacePath, clearWorkspace } = useWorkspaceStore();
  const gitStatus = useGitStore((state) => state.status);
  const refreshGitStatus = useGitStore((state) => state.refresh);

  // ===== RUN SYSTEM =====
  const { runCurrentFile, stopRun } = useRunSystem();
  const {
    addTerminal,
    splitTerminal,
    clearTerminal,
    killTerminal,
    terminals,
    activeTerminalId,
    setActiveTerminal,
  } = useTerminalStore();

  const editorPanelRef = useRef<EditorPanelHandle | null>(null);
  const editorRef = useRef<any>(null);
  const monacoRef = useRef<any>(null);
  const imageDataCache = useRef<Map<string, string>>(new Map());
  const timelineSaveRecorderRef = useRef<((filePath: string, newContent: string) => void) | null>(null);
  const registerTimelineSaveRecorder = useCallback(
    (recordSave: (filePath: string, newContent: string) => void) => {
      timelineSaveRecorderRef.current = recordSave;
    },
    []
  );
  
  // ===== STATE FOR EDITOR INSTANCE TO TRIGGER RE-RENDERS =====
  const [activeEditorState, setActiveEditorState] = useState<any>(null);
  const [activeMonacoState, setActiveMonacoState] = useState<any>(null);
  
  const [editorStatus, setEditorStatus] = useState<{
  position: { lineNumber: number; column: number } | null;
  errors: number;
  warnings: number;
  eol: 'LF' | 'CRLF';
}>({ position: { lineNumber: 1, column: 1 }, errors: 0, warnings: 0, eol: 'LF' });
  const [isSidebarOpen, setIsSidebarOpen] = useState(true);
  const [isRightSidebarOpen, setIsRightSidebarOpen] = useState(false);
  const [isAndroidPanelOpen, setIsAndroidPanelOpen] = useState(false);
  const [hasOpenedAndroidPanel, setHasOpenedAndroidPanel] = useState(false);
  const [androidPanelInitialTab, setAndroidPanelInitialTab] = useState<'devices' | 'mirror'>('devices');
  const [androidPanelWidth, setAndroidPanelWidth] = useState(() => {
    const stored = Number(localStorage.getItem('c2x.android.panelWidth'));
    return Number.isFinite(stored) && stored >= 300 && stored <= 640 ? stored : 380;
  });
  const androidPanelResizeRef = useRef<{ startX: number; startWidth: number } | null>(null);
  const [isTerminalOpen, setIsTerminalOpen] = useState(true);
  type FocusPhase = 'normal' | 'expanding' | 'title' | 'title-fade-out' | 'workspace' | 'exiting';
  const [focusPhase, setFocusPhase] = useState<FocusPhase>('normal');
  const isFocusMode = focusPhase === 'workspace';
  const isFocusEntryTransition = focusPhase === 'title' || focusPhase === 'title-fade-out';
  const isFocusTransitioning = focusPhase === 'expanding' || isFocusEntryTransition || focusPhase === 'exiting';
  const isNormalWorkspaceVisible = focusPhase === 'normal' || focusPhase === 'exiting';
  const [isFocusTerminalOpen, setIsFocusTerminalOpen] = useState(false);
  const [focusTransitionOrigin, setFocusTransitionOrigin] = useState({ x: 0, y: 0 });
  const [focusEntryOrigin, setFocusEntryOrigin] = useState({ x: 0, y: 0 });
  const focusExitButtonRef = useRef<HTMLButtonElement>(null);
  const previousTerminalVisibilityRef = useRef(true);
  const codingActivity = useCodingActivity();

  useEffect(() => {
    useGitStore.getState().setDisabled(isFocusMode);
    return () => useGitStore.getState().setDisabled(false);
  }, [isFocusMode]);

  useEffect(() => {
    if (isFocusMode) return;
    void refreshGitStatus(workspacePath);
    if (!workspacePath) return;
    const timer = window.setInterval(() => void refreshGitStatus(workspacePath), 30000);
    return () => window.clearInterval(timer);
  }, [workspacePath, refreshGitStatus, isFocusMode]);

  // ===== MAIN-PANEL VIEW STATE =====
  const [mainPanelView, setMainPanelView] = useState<'editor' | 'collaboration'>('editor');
  const [codeRadarFile, setCodeRadarFile] = useState<{
    name: string;
    path: string;
    language: string;
    content: string;
    lineCount: number;
    lineHeight: number;
    scrollHeight: number;
    contentHeight: number;
    scrollTop: number;
  } | null>(null);
  const [codeRadarScanKey, setCodeRadarScanKey] = useState(0);
  const [isCodeConnectionsOpen, setIsCodeConnectionsOpen] = useState(false);
  const [codeConnectionsActiveFile, setCodeConnectionsActiveFile] = useState<CodeConnectionFile | null>(null);

  const [notification, setNotification] = useState<{
    message: string;
    type: 'success' | 'error' | 'info' | 'warning';
  } | null>(null);

  // ===== FIX (Bug #9): activeBottomPanel now uses the store's PanelTab type
  // so it's structurally identical to what BottomPanel/PanelTabs expect
  // (including 'ports'), instead of a narrower locally-declared union that
  // silently dropped a tab. IDEWorkspace's state remains the ONE source of
  // truth — it's threaded into <BottomPanel activeTab={...} onTabChange={...}> below.
  const [activeBottomPanel, setActiveBottomPanel] = useState<PanelTab>('terminal');

  const [guestModalOpen, setGuestModalOpen] = useState(false);
  const [restrictedFeature, setRestrictedFeature] = useState<string>('this feature');

  const [isAICollapsed, setIsAICollapsed] = useState(true);

  const handleFocusModeChange = useCallback((active: boolean, origin?: { x: number; y: number }) => {
    if (!active && (focusPhase === 'exiting' || focusPhase === 'normal')) return;
    if (active && focusPhase !== 'normal') return;
    if (active) {
      setCollaborationPaused(true);
      previousTerminalVisibilityRef.current = isTerminalOpen;
      setIsFocusTerminalOpen(false);
      setIsTerminalOpen(false);
      setFocusEntryOrigin(origin ?? { x: window.innerWidth / 2, y: 20 });
      setFocusPhase('expanding');
      return;
    }
    const exitButton = focusExitButtonRef.current?.getBoundingClientRect();
    setFocusTransitionOrigin(
      origin ??
        (exitButton
          ? {
              x: exitButton.left + exitButton.width / 2,
              y: exitButton.top + exitButton.height / 2,
            }
          : { x: window.innerWidth - 32, y: 24 }),
    );
    setFocusPhase('exiting');
    setIsTerminalOpen(previousTerminalVisibilityRef.current);
    window.setTimeout(() => {
      setCollaborationPaused(false);
      setFocusPhase('normal');
    }, 650);
  }, [focusPhase, isTerminalOpen, setCollaborationPaused]);

  useEffect(() => {
    if (isFocusMode || isCollaborationPaused || !isInRoom) return;
    void refreshRoom();
  }, [isCollaborationPaused, isFocusMode, isInRoom, refreshRoom]);

  useEffect(() => {
    const handleFocusShortcut = (event: KeyboardEvent) => {
      if (event.key === '`' && event.ctrlKey && isFocusMode) {
        event.preventDefault();
        setIsFocusTerminalOpen((open) => {
          setIsTerminalOpen(!open);
          return !open;
        });
      } else if (event.key === 'Escape' && isFocusMode) {
        event.preventDefault();
        handleFocusModeChange(false);
      }
    };
    window.addEventListener('keydown', handleFocusShortcut);
    return () => window.removeEventListener('keydown', handleFocusShortcut);
  }, [handleFocusModeChange, isFocusMode, isTerminalOpen]);

  const openAndroidPanel = useCallback((tab: 'devices' | 'mirror' = 'devices') => {
    setHasOpenedAndroidPanel(true);
    setIsAndroidPanelOpen(true);
    setAndroidPanelInitialTab(tab);
  }, []);

  const handleAndroidPanelResizeStart = useCallback((event: React.MouseEvent<HTMLDivElement>) => {
    event.preventDefault();
    androidPanelResizeRef.current = { startX: event.clientX, startWidth: androidPanelWidth };
    const handleMove = (moveEvent: MouseEvent) => {
      const start = androidPanelResizeRef.current;
      if (!start) return;
      setAndroidPanelWidth(Math.min(640, Math.max(300, start.startWidth + start.startX - moveEvent.clientX)));
    };
    const handleUp = () => {
      androidPanelResizeRef.current = null;
      window.removeEventListener('mousemove', handleMove);
      window.removeEventListener('mouseup', handleUp);
    };
    window.addEventListener('mousemove', handleMove);
    window.addEventListener('mouseup', handleUp);
  }, [androidPanelWidth]);

  useEffect(() => {
    localStorage.setItem('c2x.android.panelWidth', String(androidPanelWidth));
  }, [androidPanelWidth]);

  // ===== MULTI-ROOT WORKSPACE STATE =====
  const [rootTrees, setRootTrees] = useState<FileTreeNode[]>([]);
  const [currentWorkspaceFilePath, setCurrentWorkspaceFilePath] = useState<string | null>(null);

  const [openFiles, setOpenFiles] = useState<OpenFile[]>([]);
  const [activeFileId, setActiveFileId] = useState<string | null>(null);
  const [sharedRoomActivePath, setSharedRoomActivePath] = useState<string | null>(null);

  useEffect(() => {
    const workspacePath = rootTrees[0]?.path ?? null;
    void SettingsStore.setWorkspacePath(workspacePath);
  }, [rootTrees]);

  // ===== FIX (diagnostics): a ref mirror of openFiles so the diagnostics
  // collector / click-to-navigate logic always reads FRESH openFiles without
  // needing to be re-created (and re-subscribed) every time openFiles changes.
  const openFilesRef = useRef<OpenFile[]>([]);
  useEffect(() => {
    openFilesRef.current = openFiles;
  }, [openFiles]);

  const [clipboardItem, setClipboardItem] = useState<ClipboardItem | null>(null);
  const [toasts, setToasts] = useState<ToastData[]>([]);
  const toastIdRef = useRef(0);

  const [expandedFolders, setExpandedFolders] = useState<Set<string>>(new Set());

  const [splitDirection, setSplitDirection] = useState<SplitDirection>(
    SplitViewManager.getState().direction
  );

  const [showNewFileModal, setShowNewFileModal] = useState(false);
  const [showCloneModal, setShowCloneModal] = useState(false);
  const [initialCloneUrl, setInitialCloneUrl] = useState('');
  const [isCloning, setIsCloning] = useState(false);
  const [cloneError, setCloneError] = useState<string | null>(null);
  const [cloneProgress, setCloneProgress] = useState<string>('');

  // ===== State for recent files =====
  const [recentFiles, setRecentFiles] = useState<RecentFile[]>([]);
  const [recentFilesLoaded, setRecentFilesLoaded] = useState(false);

  // ===== State for Status Bar features =====
  const [isColumnSelection, setIsColumnSelection] = useState(false);
  const [isPrettierEnabled, setIsPrettierEnabled] = useState(true);
  const [currentIndentSize, setCurrentIndentSize] = useState(2);
  const [currentEncoding, setCurrentEncoding] = useState('UTF-8');
  const [currentEol, setCurrentEol] = useState<'LF' | 'CRLF'>('LF');
  const [currentLanguage, setCurrentLanguage] = useState('plaintext');

  // ===== MODAL STATES =====
  const [showIndentModal, setShowIndentModal] = useState(false);
  const [showLanguageModal, setShowLanguageModal] = useState(false);
  const [showEncodingModal, setShowEncodingModal] = useState(false);
  const [showEolModal, setShowEolModal] = useState(false);
  const [showConfirmModal, setShowConfirmModal] = useState(false);
  const [confirmModalData, setConfirmModalData] = useState<{
    title: string;
    message: string;
    onConfirm: () => void;
  }>({ title: '', message: '', onConfirm: () => {} });

  // ===== GO TO LINE MODAL STATE =====
  const [showGoToLineModal, setShowGoToLineModal] = useState(false);
  const [goToLineDefault, setGoToLineDefault] = useState(1);
  const [goToLineTotal, setGoToLineTotal] = useState(1000);
  const [currentFileName, setCurrentFileName] = useState<string | undefined>(undefined);

  const [newFileTrigger, setNewFileTrigger] = useState(0);
  const [newFolderTrigger, setNewFolderTrigger] = useState(0);
  const untitledCounter = useRef(1);

  // ===== SEARCH STATE =====
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [fileContentCache, setFileContentCache] = useState<Record<string, string>>({});

  // ===== BREAKPOINT STATE =====
  const [breakpointCount, setBreakpointCount] = useState(0);
  const [showBreakpointUI, setShowBreakpointUI] = useState(false);
  const breakpointManager = BreakpointManager.getInstance();

  // ===== SESSION PERSISTENCE STATE =====
  const [isRestoringSession, setIsRestoringSession] = useState(true);
  const [sessionRestored, setSessionRestored] = useState(false);
  const sessionRestoreAttempted = useRef(false);
  const [fileReadCount, setFileReadCount] = useState(0);
  const fileReadCountRef = useRef(0);
  const [workspaceScanCount, setWorkspaceScanCount] = useState(0);
  const workspaceScanCountRef = useRef(0);

  // ===== CODESYNC HUB STATE =====
  const [activeHubTab, setActiveHubTab] = useState<HubTab>('overview');

  // ===== ACTIVE FILE INFO FOR OUTLINE & TIMELINE =====
  const activeFileInfo = useMemo(() => {
    if (!activeFileId) return null;
    const file = openFiles.find(f => f.id === activeFileId);
    if (!file) return null;
    return {
      path: file.path,
      name: file.name,
      language: file.language,
    };
  }, [activeFileId, openFiles]);

  useEffect(() => {
    if (activeFileInfo?.language) {
      setCurrentLanguage(activeFileInfo.language);
    } else if (!activeFileId) {
      setCurrentLanguage('plaintext');
    }
  }, [activeFileId, activeFileInfo?.language]);

  // ===== DIRTY FILE IDS FOR EXPLORER UNSAVED-DOT INDICATOR =====
  const dirtyFileIds = useMemo(() => {
    const set = new Set<string>();
    openFiles.forEach((f) => {
      if (f.isDirty) set.add(f.id);
    });
    return set;
  }, [openFiles]);

  // ===== GET EDITOR INSTANCE - use state first, then ref, then fallback =====
  const getEditorInstance = useCallback(() => {
    if (activeEditorState) return activeEditorState;
    if (editorRef.current) return editorRef.current;
    return getMonacoEditor();
  }, [activeEditorState]);

  const getMonacoInstance = useCallback(() => {
    if (activeMonacoState) return activeMonacoState;
    if (monacoRef.current) return monacoRef.current;
    if (typeof window !== 'undefined' && (window as any).monaco) {
      return (window as any).monaco;
    }
    return null;
  }, [activeMonacoState]);

  // ============================================================
  // 1. TOAST FUNCTIONS - FIRST (no dependencies)
  // ============================================================
  const showToast = useCallback((
    message: string,
    type: ToastData['type'] = 'info',
    duration?: number,
    playNotificationSound = false,
  ) => {
    const id = ++toastIdRef.current;
    setToasts((prev) => [...prev, { id, message, type, duration }]);
    if (playNotificationSound) {
      window.dispatchEvent(new Event('playNotificationSound'));
    }
  }, []);

  const dismissToast = useCallback((id: number) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const beginFileLoad = useCallback(() => {
    fileReadCountRef.current += 1;
    setFileReadCount(fileReadCountRef.current);
  }, []);

  const endFileLoad = useCallback(() => {
    fileReadCountRef.current = Math.max(0, fileReadCountRef.current - 1);
    setFileReadCount(fileReadCountRef.current);
  }, []);

  // ============================================================
  // 2. OPEN FILE BY ID - depends on rootTrees, openFiles
  // ============================================================
  const openFileById = useCallback(
async (fileId: string, fileName: string) => {
  const api = window.electronAPI;
  if (rootTrees.length === 0 || !api) return;
  const filePath = findPathInForest(rootTrees, fileId);
  if (!filePath) {
    showToast('File not found in workspace', 'error');
    return;
  }

  EditorTabManager.setActiveEditor(null);
  setMainPanelView('editor');

  const existing = openFiles.find((f) => f.id === fileId);
  if (existing) {
    setActiveFileId(fileId);
    return;
  }

  // ===== CHECK IF IMAGE FILE =====
 if (isImageFile(fileName)) {
  console.log('📷 [IDEWorkspace] Detected image file:', fileName);
  console.log('📷 [IDEWorkspace] File path:', filePath);
  
  // Store mimeType and size from the result
  let mimeType = 'image/jpeg';
  let fileSize = 0;
  
  try {
    // Check cache first
    let imageDataUrl = imageDataCache.current.get(filePath);
    
    if (!imageDataUrl) {
      beginFileLoad();
      let imageResult;
      try {
        imageResult = await api.readImage(filePath);
      } finally {
        endFileLoad();
      }
      console.log('📷 [IDEWorkspace] Image read result:', imageResult);
      
      if (!imageResult.success || !imageResult.data) {
        showToast(`Failed to open image: ${imageResult.error ?? 'unknown error'}`, 'error');
        return;
      }
      
      // Store mimeType and size for later use
      mimeType = imageResult.mimeType || 'image/jpeg';
      fileSize = imageResult.size || 0;
      
      // ✅ Now imageResult.data should be a string (data URL)
      if (typeof imageResult.data !== 'string') {
        console.error('📷 [IDEWorkspace] Expected string but got:', typeof imageResult.data);
        console.error('📷 [IDEWorkspace] Value:', imageResult.data);
        showToast('Invalid image data format - expected string', 'error');
        return;
      }
      
      imageDataUrl = imageResult.data;
      console.log('📷 [IDEWorkspace] Image data length:', imageDataUrl.length);
      console.log('📷 [IDEWorkspace] Data URL prefix:', imageDataUrl.substring(0, 50));
      
      // Cache the data URL
      imageDataCache.current.set(filePath, imageDataUrl);
      console.log('📷 [IDEWorkspace] Image cached');
    } else {
      console.log('📷 [IDEWorkspace] Using cached image data');
    }

    // Verify the data URL is valid before storing
    if (typeof imageDataUrl !== 'string') {
      console.error('📷 [IDEWorkspace] Cached data is not a string!');
      showToast('Invalid cached image data', 'error');
      imageDataCache.current.delete(filePath);
      return;
    }

    if (!imageDataUrl.startsWith('data:image/')) {
      console.error('📷 [IDEWorkspace] Invalid data URL format!');
      showToast('Invalid image data format', 'error');
      return;
    }

    // Check if the base64 data is corrupted
    const parts = imageDataUrl.split(',');
    if (parts.length === 2) {
      const base64Data = parts[1];
      // Check for corruption (UTF-8 encoded replacement characters)
      if (base64Data.startsWith('77+9')) {
        console.error('📷 [IDEWorkspace] ❌ CORRUPTED IMAGE DATA!');
        showToast('Image data is corrupted / Missing Image from local storage (Please check the file).', 'error');
        // Remove from cache so it will be re-read
        imageDataCache.current.delete(filePath);
        return;
      }
      console.log('📷 [IDEWorkspace] ✅ Base64 data looks valid, prefix:', base64Data.substring(0, 20));
    }

    const imageFile: OpenFile = {
      id: fileId,
      path: filePath,
      name: fileName,
      language: 'image',
      content: imageDataUrl,
      isDirty: false,
      isImage: true,
      imageSrc: imageDataUrl,
      imageMimeType: mimeType,
      imageSize: fileSize || imageDataUrl.length,
    };

    setOpenFiles((prev) => [...prev, imageFile]);
    setActiveFileId(fileId);
    return;
  } catch (err) {
    console.error('📷 [IDEWorkspace] readImage threw:', err);
    showToast(`Error opening image ${fileName}: ${err}`, 'error');
    return;
  }
}

  // ===== NORMAL TEXT FILE =====
  let textResult;
  beginFileLoad();
  try {
    textResult = await api.readFile(filePath);
  } catch (err) {
    console.error('readFile threw:', err);
    showToast(`Error reading ${fileName}: ${err}`, 'error');
    return;
  } finally {
    endFileLoad();
  }

  if (!textResult.success) {
    console.error('Failed to read file:', textResult.error);
    showToast(`Failed to open ${fileName}: ${textResult.error ?? 'unknown error'}`, 'error');
    return;
  }

  const newFile: OpenFile = {
    id: fileId,
    path: filePath,
    name: fileName,
    language: languageFromFileName(fileName),
    content: textResult.content ?? '',
    isDirty: false,
  };

  setOpenFiles((prev) => [...prev, newFile]);
  setActiveFileId(fileId);

  if (textResult.content) {
    setFileContentCache(prev => ({
      ...prev,
      [filePath]: textResult.content || ''
    }));
  }
},
[rootTrees, openFiles, showToast, beginFileLoad, endFileLoad]
);
  

  // ============================================================
  // 3. OPEN FILE BY PATH - depends on rootTrees, openFileById
  // ============================================================
  function normalizePath(p: string): string {
  return p.replace(/\\/g, '/').toLowerCase();
}

const handleOpenFileByPath = useCallback(
  (filePath: string) => {
    const target = normalizePath(filePath);
    const alreadyOpenFile = openFiles.find((file) => normalizePath(file.path) === target);
    if (alreadyOpenFile) {
      setActiveFileId(alreadyOpenFile.id);
      return;
    }

    if (rootTrees.length === 0) return;

    const findFileByPath = (node: FileTreeNode, path: string): FileTreeNode | null => {
      if (normalizePath(node.path) === path) return node;
      if (node.children) {
        for (const child of node.children) {
          const found = findFileByPath(child, path);
          if (found) return found;
        }
      }
      return null;
    };

    for (const root of rootTrees) {
      const node = findFileByPath(root, target);
      if (node) {
        console.log('FOUND NODE, opening:', node.id, node.name);
        openFileById(node.id, node.name);
        return;
      }
    }

    console.log('NODE NOT FOUND for path:', target);
    showToast('Navigating to problem');
  },
  [rootTrees, openFileById, openFiles, showToast]
);

  const handleOpenSharedFile = useCallback(async (sharedPath: string) => {
    if (!room) return;
    const existing = openFiles.find(
      (file) =>
        file.isShared &&
        file.sharedRoomId === room.id &&
        file.sharedPath === sharedPath,
    );
    if (existing) {
      setActiveFileId(existing.id);
      return;
    }

    try {
      const response = await collaborationApi.getSharedFile(room.id, sharedPath);
      if (!response.success) throw new Error("Could not load the shared file");
      const sharedFile = response.data;
      const id = `shared:${room.id}:${sharedPath}`;
      const file: OpenFile = {
        id,
        path: `/__c2x_shared__/${room.id}/${sharedPath}`,
        name: sharedFile.name,
        language: languageFromFileName(sharedFile.name),
        content: sharedFile.content,
        isDirty: false,
        isShared: true,
        sharedRoomId: room.id,
        sharedPath,
      };
      setOpenFiles((current) =>
        current.some((item) => item.id === id) ? current : [...current, file],
      );
      setActiveFileId(id);
    } catch (openError) {
      const message =
        openError instanceof Error ? openError.message : "Could not open the shared file";
      showToast(message, "error");
    }
  }, [openFiles, room, showToast]);

  // ============================================================
  // 4. HANDLE DIFF OPENING - For Timeline Save entries
  // ============================================================
  const handleOpenDiff = useCallback((filePath: string, fileName: string, oldContent: string, newContent: string, label: string) => {
  const diffId = `diff-${filePath}-${label}`;

  const existing = openFiles.find(f => f.id === diffId);
  if (existing) {
    setOpenFiles(prev => prev.map(f =>
      f.id === diffId
        ? { ...f, diffPayload: { fileName, label, oldContent, newContent, diffLanguage: languageFromFileName(fileName) } }
        : f
    ));
    setActiveFileId(diffId);
    return;
  }

  const diffFile: OpenFile = {
    id: diffId,
    path: filePath,
    name: `${fileName} (${label})`,
    language: 'diff',
    content: newContent,
    isDirty: false,
    diffPayload: {
      fileName,
      label,
      oldContent,
      newContent,
      diffLanguage: languageFromFileName(fileName),
    },
  };

  setOpenFiles((prev) => [...prev, diffFile]);
  setActiveFileId(diffId);
  showToast(`Viewing diff for ${fileName}`, 'info');
}, [openFiles, showToast]);

  // ============================================================
  // 5. BREAKPOINT HANDLERS - depends on handleOpenFileByPath, showToast
  // ============================================================
  const handleViewBreakpoints = useCallback(() => {
    setShowBreakpointUI(true);
  }, []);

  const handleToggleBreakpoint = useCallback(() => {
    const editor = getEditorInstance();
    if (editor && typeof editor.getPosition === 'function') {
      const pos = editor.getPosition();
      if (pos) {
        if (editorPanelRef.current && typeof editorPanelRef.current.toggleBreakpoint === 'function') {
          editorPanelRef.current.toggleBreakpoint(pos.lineNumber);
          const bps = editorPanelRef.current.getBreakpoints();
          setBreakpointCount(bps.length);
        }
      }
    }
  }, [getEditorInstance]);

  const handleClearBreakpoints = useCallback(() => {
    if (editorPanelRef.current && typeof editorPanelRef.current.clearBreakpoints === 'function') {
      editorPanelRef.current.clearBreakpoints();
      setBreakpointCount(0);
      showToast('All breakpoints cleared', 'success');
    }
  }, [showToast]);

  const handleBreakpointClick = useCallback((filePath: string, line: number) => {
    // Open the file and navigate to the line
    handleOpenFileByPath(filePath);
    setTimeout(() => {
      if (editorPanelRef.current && typeof editorPanelRef.current.goToLine === 'function') {
        editorPanelRef.current.goToLine(line);
      }
    }, 100);
    setShowBreakpointUI(false);
  }, [handleOpenFileByPath]);

  // ===== UPDATE BREAKPOINT COUNT =====
  useEffect(() => {
    const updateCount = () => {
      const count = breakpointManager.getTotalBreakpointCount();
      setBreakpointCount(count);
    };
    
    updateCount();
    const unsubscribe = breakpointManager.addListener(updateCount);
    return () => unsubscribe();
  }, [breakpointManager]);

  useEffect(() => {
    return SplitViewManager.subscribe((state) => {
      setSplitDirection(state.direction);
    });
  }, []);

  // ===== REGISTER SEARCH PANEL TOGGLE =====
  useEffect(() => {
    setSearchPanelToggle((open: boolean) => {
      setIsSearchOpen(open);
      const event = new CustomEvent('toggleSearchPanel', {
        detail: { open, showReplace: false }
      });
      window.dispatchEvent(event);
    });

    const handleToggleSearchPanel = (event: CustomEvent) => {
      const { open, showReplace } = event.detail || {};
      if (open !== undefined) {
        setIsSearchOpen(open);
      }
      if (showReplace) {
        const replaceEvent = new CustomEvent('toggleSearchPanel', {
          detail: { open: true, showReplace: true }
        });
        window.dispatchEvent(replaceEvent);
      }
    };

    window.addEventListener('toggleSearchPanel', handleToggleSearchPanel as EventListener);
    return () => {
      window.removeEventListener('toggleSearchPanel', handleToggleSearchPanel as EventListener);
    };
  }, []);

  // ===== LISTEN FOR OPEN SEARCH EDITOR EVENTS =====
  useEffect(() => {
    const handleOpenSearchEditor = (event: CustomEvent) => {
      const { searchTerm, replaceTerm, includeGlob, excludeGlob, caseSensitive, wholeWord, useRegex } = event.detail || {};
      
      if (searchTerm !== undefined) (window as any).__searchTerm = searchTerm;
      if (replaceTerm !== undefined) (window as any).__replaceTerm = replaceTerm;
      if (includeGlob !== undefined) (window as any).__includeGlob = includeGlob;
      if (excludeGlob !== undefined) (window as any).__excludeGlob = excludeGlob;
      if (caseSensitive !== undefined) (window as any).__caseSensitive = caseSensitive;
      if (wholeWord !== undefined) (window as any).__wholeWord = wholeWord;
      if (useRegex !== undefined) (window as any).__useRegex = useRegex;
    };
    
    window.addEventListener('openSearchEditor', handleOpenSearchEditor as EventListener);
    return () => {
      window.removeEventListener('openSearchEditor', handleOpenSearchEditor as EventListener);
    };
  }, []);

  // ===== OPEN SETTINGS.JSON AS NORMAL FILE =====
  const handleOpenSettingsJson = useCallback(() => {
    const existing = openFiles.find(f => f.name === "settings.json" && f.path === "settings.json");
    if (existing) {
      setActiveFileId(existing.id);
      return;
    }

    const settingsFile: OpenFile = {
      id: `settings-json-${Date.now()}`,
      path: "settings.json",
      name: "settings.json",
      language: "settings-json",
      content: "",
      isDirty: false,
    };

    setOpenFiles((prev) => [...prev, settingsFile]);
    setActiveFileId(settingsFile.id);
    showToast('Opened settings.json', 'success');
  }, [openFiles, showToast]);

  const handleOpenSettings = useCallback(() => {
    EditorTabManager.openEditor("settings");
  }, []);

  const handleOpenProfiles = useCallback(() => {
    EditorTabManager.openEditor("profiles");
  }, []);

  const handleOpenKeyboardShortcuts = useCallback(() => {
    EditorTabManager.openEditor("keyboardShortcuts");
  }, []);

  // ===== LISTEN FOR OPEN SETTINGS.JSON EVENTS =====
  useEffect(() => {
    const handleOpenSettingsJsonEvent = () => {
      handleOpenSettingsJson();
    };
    
    window.addEventListener('openSettingsJson', handleOpenSettingsJsonEvent);
    return () => {
      window.removeEventListener('openSettingsJson', handleOpenSettingsJsonEvent);
    };
  }, [handleOpenSettingsJson]);

  // ===== LISTEN FOR OPEN SETTINGS EVENTS =====
  useEffect(() => {
    const handleOpenSettingsEvent = () => {
      handleOpenSettings();
    };
    
    window.addEventListener('openSettings', handleOpenSettingsEvent);
    return () => {
      window.removeEventListener('openSettings', handleOpenSettingsEvent);
    };
  }, [handleOpenSettings]);

  // ===== LISTEN FOR OPEN PROFILES EVENTS =====
  useEffect(() => {
    const handleOpenProfilesEvent = () => {
      handleOpenProfiles();
    };
    
    window.addEventListener('openProfiles', handleOpenProfilesEvent);
    return () => {
      window.removeEventListener('openProfiles', handleOpenProfilesEvent);
    };
  }, [handleOpenProfiles]);

  // ===== LISTEN FOR OPEN KEYBOARD SHORTCUTS EVENTS =====
  useEffect(() => {
    const handleOpenKeyboardShortcutsEvent = () => {
      handleOpenKeyboardShortcuts();
    };
    
    window.addEventListener('openKeyboardShortcuts', handleOpenKeyboardShortcutsEvent);
    return () => {
      window.removeEventListener('openKeyboardShortcuts', handleOpenKeyboardShortcutsEvent);
    };
  }, [handleOpenKeyboardShortcuts]);

  const handleFormattingError = useCallback(
    (filePath: string, message: string) => {
      window.dispatchEvent(new CustomEvent('codesync:output-message', {
        detail: { message: `Prettier failed for ${filePath}: ${message}` },
      }));
      showToast(message, 'error');
    },
    [showToast]
  );

  const requireAuth = (featureName: string) => {
    if (isGuest) {
      setRestrictedFeature(featureName);
      setGuestModalOpen(true);
      return false;
    }
    return true;
  };

  const toggleAIFromCenter = useCallback(() => {
    setIsAICollapsed(!isAICollapsed);
  }, [isAICollapsed]);

  const toggleAIFromHeader = useCallback(() => {
    setIsAICollapsed(!isAICollapsed);
  }, [isAICollapsed]);

  const toggleAI = useCallback(() => {
    setIsAICollapsed(!isAICollapsed);
  }, [isAICollapsed]);

  const openAIAssistant = useCallback(() => {
    setIsAICollapsed(false);
  }, []);

  const openExtensions = useCallback(() => {
    void CommandService.execute('workbench.action.openExtensions');
  }, []);

  const toggleTerminal = useCallback(() => setIsTerminalOpen((prev) => !prev), []);

  const handleCollaborationClick = useCallback(() => {
    setMainPanelView('collaboration');
    setIsRightSidebarOpen(true);
  }, []);

  const createNewTerminal = useCallback(() => {
    addTerminal(undefined, workspacePath || undefined, undefined, workspacePath);
  }, [addTerminal, workspacePath]);

  useEffect(() => {
    const revealTerminal = () => {
      setIsTerminalOpen(true);
      setActiveBottomPanel('terminal');
      useTerminalStore.getState().setActivePanelTab('terminal');
      useTerminalStore.getState().showPanel();
    };
    window.addEventListener('terminal:reveal', revealTerminal);
    return () => window.removeEventListener('terminal:reveal', revealTerminal);
  }, []);

  useEffect(() => {
    const moveTerminalToEditor = () => {
      setActiveBottomPanel('terminal');
      useTerminalStore.getState().setActivePanelTab('terminal');
    };
    window.addEventListener('terminal:move-to-editor', moveTerminalToEditor);
    return () => window.removeEventListener('terminal:move-to-editor', moveTerminalToEditor);
  }, []);

  useEffect(() => {
    const moveTerminalToPanel = () => {
      setIsTerminalOpen(true);
      setActiveBottomPanel('terminal');
      useTerminalStore.getState().setActivePanelTab('terminal');
    };
    window.addEventListener('terminal:move-to-panel', moveTerminalToPanel);
    return () => window.removeEventListener('terminal:move-to-panel', moveTerminalToPanel);
  }, []);

  const extensionCommandDisposables = useRef(new Map<string, () => void>());
  useEffect(() => {
    const api = window.electronAPI?.extensions;
    if (!api) return;
    const syncCommands = (commands: Array<{ id: string; title: string; extensionId: string }>) => {
      const currentIds = new Set(commands.map((command) => command.id));
      for (const [id, dispose] of extensionCommandDisposables.current) {
        if (!currentIds.has(id)) {
          dispose();
          extensionCommandDisposables.current.delete(id);
        }
      }
      for (const command of commands) {
        if (extensionCommandDisposables.current.has(command.id)) continue;
        const dispose = CommandRegistry.register({
          id: command.id,
          title: command.title,
          category: `Extension: ${command.extensionId}`,
          run: async () => {
            try {
              await api.executeCommand(command.id);
            } catch (error) {
              showToast(
                error instanceof Error ? error.message : 'Extension command failed.',
                'error',
              );
            }
          },
        });
        extensionCommandDisposables.current.set(command.id, dispose);
      }
    };

    const removeCommandListener = api.onCommandChange(syncCommands);
    void api.commands().then(syncCommands).catch((error: unknown) => {
      console.error('[Extensions] Could not load native extension commands:', error);
    });
    const removeRequestListener = api.onRendererRequest((request) => {
      void (async () => {
        try {
          const [first, second, third] = request.args;
          let value: unknown;
          if (request.method === 'window.showMessage') {
            const message = first as { extensionId?: unknown; message?: unknown; type?: unknown } | undefined;
            if (typeof message?.message !== 'string') throw new TypeError('Extension message must be a string.');
            const type = message.type === 'error' ? 'error' : 'info';
            showToast(`[${String(message.extensionId || 'Extension')}] ${message.message}`, type);
            value = true;
          } else if (request.method === 'editor.getActiveTextDocument') {
            const editor = getActiveEditor();
            const model = editor?.getModel();
            if (!editor || !model) throw new Error('No active text document is open.');
            value = {
              uri: model.uri.toString(),
              fileName: model.uri.fsPath,
              languageId: model.getLanguageId(),
              version: model.getVersionId(),
              lineCount: model.getLineCount(),
              text: model.getValue(),
              position: editor.getPosition(),
              selection: editor.getSelection(),
            };
          } else if (request.method === 'editor.insertText') {
            const editor = getActiveEditor();
            if (!editor?.getModel()) throw new Error('No active text document is open.');
            const selection = editor.getSelection();
            if (!selection) throw new Error('The active editor has no selection.');
            value = editor.executeEdits('c2x-extension', [{
              range: selection,
              text: first,
              forceMoveMarkers: true,
            }]);
          } else if (request.method === 'editor.setSelection') {
            const editor = getActiveEditor();
            const model = editor?.getModel();
            const range = first as {
              startLineNumber: number;
              startColumn: number;
              endLineNumber: number;
              endColumn: number;
            } | undefined;
            if (!editor || !model || !range ||
                !Number.isInteger(range.startLineNumber) ||
                !Number.isInteger(range.startColumn) ||
                !Number.isInteger(range.endLineNumber) ||
                !Number.isInteger(range.endColumn)) {
              throw new TypeError('Editor selection must contain integer start and end positions.');
            }
            const startLineNumber = Math.max(1, Math.min(model.getLineCount(), range.startLineNumber));
            const endLineNumber = Math.max(1, Math.min(model.getLineCount(), range.endLineNumber));
            const normalized = {
              startLineNumber,
              startColumn: Math.max(1, Math.min(model.getLineMaxColumn(startLineNumber), range.startColumn)),
              endLineNumber,
              endColumn: Math.max(1, Math.min(model.getLineMaxColumn(endLineNumber), range.endColumn)),
            };
            editor.setSelection(normalized);
            editor.focus();
            value = true;
          } else if (request.method === 'editor.revealLine') {
            const editor = getActiveEditor();
            const model = editor?.getModel();
            if (!editor || !model || !Number.isInteger(first)) throw new TypeError('Line number must be an integer.');
            const requestedLine = first as number;
            const line = Math.max(1, Math.min(model.getLineCount(), requestedLine));
            editor.revealLineInCenter(line);
            editor.setPosition({ lineNumber: line, column: 1 });
            value = true;
          } else if (request.method === 'settings.get') {
            if (typeof first !== 'string' || !SETTINGS_SCHEMA.some((setting) => setting.id === first)) {
              throw new Error('Unknown C2X setting.');
            }
            value = SettingsStore.get(first);
          } else if (request.method === 'settings.set') {
            const definition = typeof first === 'string'
              ? SETTINGS_SCHEMA.find((setting) => setting.id === first)
              : undefined;
            const scope = third === 'workspace' ? 'workspace' : 'user';
            if (!definition || (scope === 'workspace' && !supportsWorkspaceScope(definition))) {
              throw new Error('Unknown setting or unsupported setting scope.');
            }
            if (typeof second !== 'boolean' && typeof second !== 'number' && typeof second !== 'string') {
              throw new TypeError('C2X setting values must be strings, numbers, or booleans.');
            }
            SettingsStore.set(first as string, second, scope);
            if (SettingsStore.get(first as string) !== second) throw new Error('C2X rejected the setting value.');
            value = true;
          } else {
            throw new Error(`Unsupported renderer-backed extension operation: ${request.method}`);
          }
          await api.respondRendererRequest(request.requestId, { success: true, value });
        } catch (error) {
          await api.respondRendererRequest(request.requestId, {
            success: false,
            error: error instanceof Error ? error.message : 'Extension renderer operation failed.',
          });
        }
      })();
    });

    return () => {
      removeCommandListener();
      removeRequestListener();
      for (const dispose of extensionCommandDisposables.current.values()) dispose();
      extensionCommandDisposables.current.clear();
    };
  }, [showToast]);

  useEffect(() => {
    const api = window.electronAPI?.extensions;
    if (!api) return;
    const disposables = new Map<string, { dispose(): void }>();
    const removeLanguageListener = api.onLanguageConfiguration((item) => {
      const monaco = getMonacoInstance();
      if (!monaco || typeof item.language !== 'string') return;
      const key = `${item.extensionId}:${item.language}`;
      if (item.action === 'unregister') {
        disposables.get(key)?.dispose();
        disposables.delete(key);
        return;
      }
      const config = item.configuration;
      if (!config || typeof config !== 'object') return;
      disposables.get(key)?.dispose();
      disposables.set(key, monaco.languages.setLanguageConfiguration(item.language, config));
    });
    const removeStatusListener = api.onRuntimeStatus(({ id, status }) => {
      if (status.state === 'active' || status.state === 'running' || status.state === 'activating') return;
      const prefix = `${id}:`;
      for (const [key, disposable] of disposables) {
        if (!key.startsWith(prefix)) continue;
        disposable.dispose();
        disposables.delete(key);
      }
    });
    return () => {
      removeLanguageListener();
      removeStatusListener();
      for (const disposable of disposables.values()) disposable.dispose();
    };
  }, [activeMonacoState, getMonacoInstance]);

  useEffect(() => {
    const api = window.electronAPI?.extensions;
    const monaco = getMonacoInstance();
    if (!api || !monaco) return;
    const markerOwners = new Set<string>();
    const removeDiagnosticsListener = api.onDiagnostics((event) => {
      const model = monaco.editor.getModels().find(
        (candidate: { uri: { toString(): string } }) => candidate.uri.toString() === event.uri,
      );
      if (!model) return;
      const owner = `c2x-extension:${event.extensionId}`;
      markerOwners.add(owner);
      const severity = monaco.MarkerSeverity;
      const markers = event.diagnostics.map((diagnostic) => {
        const startLineNumber = Number(diagnostic.startLineNumber ?? diagnostic.line ?? 1);
        const startColumn = Number(diagnostic.startColumn ?? diagnostic.column ?? 1);
        const endLineNumber = Number(diagnostic.endLineNumber ?? startLineNumber);
        const endColumn = Number(diagnostic.endColumn ?? startColumn);
        if (![startLineNumber, startColumn, endLineNumber, endColumn].every(Number.isInteger) ||
            typeof diagnostic.message !== 'string') return null;
        const validStartLine = Math.max(1, Math.min(model.getLineCount(), startLineNumber));
        const validEndLine = Math.max(validStartLine, Math.min(model.getLineCount(), endLineNumber));
        const validStartColumn = Math.max(1, Math.min(model.getLineMaxColumn(validStartLine), startColumn));
        const validEndColumn = Math.max(
          validEndLine === validStartLine ? validStartColumn : 1,
          Math.min(model.getLineMaxColumn(validEndLine), endColumn),
        );
        const level = String(diagnostic.severity ?? 'error').toLowerCase();
        return {
          startLineNumber: validStartLine,
          startColumn: validStartColumn,
          endLineNumber: validEndLine,
          endColumn: validEndColumn,
          message: diagnostic.message.slice(0, 4000),
          severity: level === 'warning' || level === '2' ? severity.Warning
            : level === 'info' || level === 'information' || level === '3' ? severity.Info
              : level === 'hint' || level === '4' ? severity.Hint : severity.Error,
          source: `C2X Extension: ${event.extensionId}`,
          code: typeof diagnostic.code === 'string' || typeof diagnostic.code === 'number'
            ? String(diagnostic.code)
            : undefined,
        };
      }).filter((marker): marker is NonNullable<typeof marker> => marker !== null);
      monaco.editor.setModelMarkers(model, owner, markers);
    });
    const removeStatusListener = api.onRuntimeStatus(({ id, status }) => {
      if (status.state === 'active' || status.state === 'running' || status.state === 'activating') return;
      const owner = `c2x-extension:${id}`;
      for (const model of monaco.editor.getModels()) monaco.editor.setModelMarkers(model, owner, []);
      markerOwners.delete(owner);
    });
    return () => {
      removeDiagnosticsListener();
      removeStatusListener();
      for (const owner of markerOwners) {
        for (const model of monaco.editor.getModels()) monaco.editor.setModelMarkers(model, owner, []);
      }
    };
  }, [activeMonacoState, getMonacoInstance]);

  useEffect(() => {
    const api = window.electronAPI?.extensions;
    if (!api) return;
    void api.emitEvent('workspace.changed', { path: workspacePath });
  }, [workspacePath]);

  useEffect(() => {
    const api = window.electronAPI?.extensions;
    if (!api) return;
    void api.emitEvent('editor.changed', {
      path: activeFileInfo?.path ?? null,
      language: activeFileInfo?.language ?? null,
      position: getActiveEditor()?.getPosition?.() ?? null,
    });
  }, [activeFileInfo?.path, activeFileInfo?.language, activeFileId, activeEditorState, openFiles]);

  useEffect(() => {
    const api = window.electronAPI?.extensions;
    if (!api || !activeFileInfo?.path) return;
    void api.emitEvent('file.opened', {
      path: activeFileInfo.path,
      language: activeFileInfo.language ?? null,
    });
  }, [activeFileInfo?.path, activeFileInfo?.language]);

  useEffect(() => {
    const api = window.electronAPI?.extensions;
    if (!api || typeof mainPanelView !== 'string') return;
    void api.emitEvent('view.opened', { viewId: mainPanelView });
  }, [mainPanelView]);

  useEffect(() => {
    const api = window.electronAPI?.extensions;
    if (!api) return;
    return api.onDebugOutput(({ extensionId, message }) => {
      window.dispatchEvent(new CustomEvent('c2x-extension-debug-output', {
        detail: { extensionId, message },
      }));
    });
  }, []);

  const pendingKeybinding = useKeyboardShortcutManager(isSidebarOpen);

  const handleCloseCollaboration = useCallback(() => {
    setMainPanelView('editor');
    setIsRightSidebarOpen(false);
  }, []);

  const showCollaborationPanel = useCallback(() => {
    setMainPanelView('collaboration');
  }, []);

  // ===== SEARCH HANDLERS =====
  const handleSearchClose = useCallback(() => {
    setIsSearchOpen(false);
  }, []);

  const handleSearch = useCallback((term: string) => {
    console.log('🔍 Searching for:', term);
  }, []);

  // ===== REPLACE IN FILES HANDLER =====
  const handleReplaceInFiles = useCallback(async (searchTerm: string, replaceTerm: string, filePaths: string[]) => {
    console.log(`🔁 Replacing "${searchTerm}" with "${replaceTerm}" in ${filePaths.length} files`);
    
    const api = window.electronAPI;
    if (!api) {
      showToast('Electron API not available', 'error');
      return;
    }

    let totalReplaced = 0;
    let failedFiles: string[] = [];

    for (const filePath of filePaths) {
      try {
        const readResult = await api.readFile(filePath);
        if (!readResult.success || readResult.content === undefined) {
          failedFiles.push(filePath);
          continue;
        }

        let content = readResult.content;
        let replacedCount = 0;

        if (searchTerm && replaceTerm !== undefined) {
          const regex = new RegExp(searchTerm, 'g');
          const matches = content.match(regex);
          replacedCount = matches ? matches.length : 0;
          content = content.replace(regex, replaceTerm);
        }

        if (replacedCount > 0) {
          const writeResult = await api.writeFile(filePath, content);
          if (writeResult.success) {
            totalReplaced += replacedCount;
            
            const openFile = openFiles.find(f => f.path === filePath);
            if (openFile) {
              setOpenFiles(prev => 
                prev.map(f => 
                  f.path === filePath 
                    ? { ...f, content, isDirty: true }
                    : f
                )
              );
            }
            
            setFileContentCache(prev => ({
              ...prev,
              [filePath]: content
            }));
          } else {
            failedFiles.push(filePath);
          }
        }
      } catch (error) {
        console.error(`Failed to replace in ${filePath}:`, error);
        failedFiles.push(filePath);
      }
    }

    if (totalReplaced > 0) {
      showToast(
        `Replaced ${totalReplaced} occurrence${totalReplaced > 1 ? 's' : ''} in ${filePaths.length - failedFiles.length} file${filePaths.length - failedFiles.length > 1 ? 's' : ''}`,
        'success'
      );
    }
    
    if (failedFiles.length > 0) {
      showToast(
        `Failed to replace in ${failedFiles.length} file${failedFiles.length > 1 ? 's' : ''}`,
        'error'
      );
    }

    if (totalReplaced === 0 && failedFiles.length === filePaths.length) {
      showToast('No replacements were made', 'info');
    }
  }, [openFiles, showToast]);

  // ===== OPEN SEARCH EDITOR AS NORMAL FILE =====
  const handleOpenSearchEditor = useCallback(() => {
    const existingSearch = openFiles.find(f => f.language === "search");
    if (existingSearch) {
      setActiveFileId(existingSearch.id);
      return;
    }

    const searchFile: OpenFile = {
      id: `search-editor-${Date.now()}`,
      path: "Search Editor",
      name: "Search Editor",
      language: "search",
      content: "",
      isDirty: false,
    };

    setOpenFiles((prev) => [...prev, searchFile]);
    setActiveFileId(searchFile.id);
    
    const searchTerm = (window as any).__searchTerm || '';
    const replaceTerm = (window as any).__replaceTerm || '';
    const includeGlob = (window as any).__includeGlob || '';
    const excludeGlob = (window as any).__excludeGlob || '';
    const caseSensitive = (window as any).__caseSensitive || false;
    const wholeWord = (window as any).__wholeWord || false;
    const useRegex = (window as any).__useRegex || false;

    const event = new CustomEvent('openSearchEditor', {
      detail: { 
        searchTerm,
        replaceTerm,
        includeGlob,
        excludeGlob,
        caseSensitive,
        wholeWord,
        useRegex,
      }
    });
    window.dispatchEvent(event);
    
    showToast('Opened Search Editor', 'success');
  }, [openFiles, showToast]);

  // ===== FIND/REPLACE HANDLERS =====
  const handleFind = useCallback(() => {
    console.log('🔍 Find (Ctrl+F)');
    openFind();
  }, []);

  const handleReplace = useCallback(() => {
    console.log('🔄 Replace (Ctrl+H)');
    openReplace();
  }, []);

  const handleFindInFiles = useCallback(() => {
    console.log('🔍 Find in Files (Ctrl+Shift+F)');
    setIsSearchOpen(true);
    openFindInFiles();
    handleOpenSearchEditor();
  }, [handleOpenSearchEditor]);

  const handleReplaceInFilesMenu = useCallback(() => {
    console.log('🔄 Replace in Files (Ctrl+Shift+H)');
    setIsSearchOpen(true);
    const event = new CustomEvent('toggleSearchPanel', {
      detail: { open: true, showReplace: true }
    });
    window.dispatchEvent(event);
    openReplaceInFiles();
    handleOpenSearchEditor();
  }, [handleOpenSearchEditor]);

  const handleToggleLineComment = useCallback(() => {
    console.log('📝 Toggle Line Comment (Ctrl+/)');
    toggleLineComment();
  }, []);

  const handleToggleBlockComment = useCallback(() => {
    console.log('📝 Toggle Block Comment (Shift+Alt+A)');
    toggleBlockComment();
  }, []);

  const handleCopyPath = useCallback(() => {
    console.log('📋 Copy Path (Shift+Alt+C)');
    copyFilePath();
  }, []);

  const handleCopyRelativePath = useCallback(() => {
    console.log('📋 Copy Relative Path (Ctrl+K Ctrl+Shift+C)');
    copyRelativePath();
  }, []);

  // ===== OPEN NEW SEARCH EDITOR =====
  const handleOpenNewSearchEditor = useCallback(() => {
    const searchTerm = (window as any).__searchTerm || '';
    const replaceTerm = (window as any).__replaceTerm || '';
    const includeGlob = (window as any).__includeGlob || '';
    const excludeGlob = (window as any).__excludeGlob || '';
    const caseSensitive = (window as any).__caseSensitive || false;
    const wholeWord = (window as any).__wholeWord || false;
    const useRegex = (window as any).__useRegex || false;
    
    (window as any).__searchTerm = searchTerm;
    (window as any).__replaceTerm = replaceTerm;
    (window as any).__includeGlob = includeGlob;
    (window as any).__excludeGlob = excludeGlob;
    (window as any).__caseSensitive = caseSensitive;
    (window as any).__wholeWord = wholeWord;
    (window as any).__useRegex = useRegex;
    
    handleOpenSearchEditor();
    
    const event = new CustomEvent('openSearchEditor', {
      detail: { 
        searchTerm,
        replaceTerm,
        includeGlob,
        excludeGlob,
        caseSensitive,
        wholeWord,
        useRegex,
      }
    });
    window.dispatchEvent(event);
    
    showToast(searchTerm ? `Opened Search Editor for "${searchTerm}"` : 'Opened Search Editor', 'success');
  }, [showToast, handleOpenSearchEditor]);

  // ============================================================
  // SESSION PERSISTENCE FUNCTIONS
  // ============================================================

  const restoreSession = useCallback(async () => {
  if (sessionRestoreAttempted.current) {
    console.log('[Session] Restore already attempted, skipping');
    return;
  }
  sessionRestoreAttempted.current = true;
  const skipRestore = localStorage.getItem('skipSessionRestore');
  if (skipRestore === 'true') {
    localStorage.removeItem('skipSessionRestore');
    console.log('[Session] Skipping restore — this is a fresh New Window');
    setIsRestoringSession(false);
    setSessionRestored(false);
    return;
  }

  console.log('[Session] Starting session restoration...');
  setIsRestoringSession(true);

  try {
    const session = await sessionService.loadSession();
    
    if (!session) {
      console.log('[Session] No session to restore');
      setIsRestoringSession(false);
      setSessionRestored(false);
      return;
    }

    console.log('[Session] Found session:', session);
    console.log('[Session] Root paths:', session.rootPaths);
    console.log('[Session] Open editors:', session.openEditors.length);

    const api = window.electronAPI;
    if (!api) {
      console.warn('[Session] Electron API not available');
      setIsRestoringSession(false);
      setSessionRestored(false);
      return;
    }

    if (session.workspacePath && session.rootPaths.length > 0) {
      try {
        const result = await api.readTree(session.workspacePath);
        if (result.success && result.tree) {
          console.log(`[Session] Restoring workspace: ${session.workspacePath}`);
          
          setWorkspace(session.workspacePath);
          console.log('[Session] Workspace restored to store:', session.workspacePath);

          let restorationRoots: FileTreeNode[] = [result.tree];
          if (session.rootPaths.length > 1) {
            const loadedRoots: FileTreeNode[] = [];
            for (const rootPath of session.rootPaths) {
              const rootResult = await api.readTree(rootPath);
              if (rootResult.success && rootResult.tree) {
                if (!loadedRoots.some((r) => r.path === rootResult.tree!.path)) {
                  loadedRoots.push(rootResult.tree);
                }
              }
            }
            if (loadedRoots.length > 0) {
              setRootTrees(loadedRoots);
              restorationRoots = loadedRoots;
            }
          } else {
            setRootTrees([result.tree]);
          }

          if (session.expandedFolders && session.expandedFolders.length > 0) {
            setExpandedFolders(new Set(session.expandedFolders));
          }

          if (session.sidebarVisible !== undefined) {
            setIsSidebarOpen(session.sidebarVisible);
          }
          if (session.terminalVisible !== undefined) {
            setIsTerminalOpen(session.terminalVisible);
          }

          if (session.openEditors && session.openEditors.length > 0) {
            console.log(`[Session] Restoring ${session.openEditors.length} editors`);
            
            const findNodeInTree = (node: FileTreeNode, targetPath: string): FileTreeNode | null => {
              const normalize = (p: string) => p.replace(/\\/g, '/').toLowerCase();
              if (normalize(node.path) === normalize(targetPath)) return node;
              if (node.children) {
                for (const child of node.children) {
                  const found = findNodeInTree(child, targetPath);
                  if (found) return found;
                }
              }
              return null;
            };

            const filesToOpen: Array<{ node: FileTreeNode | null; editor: WorkspaceSession['openEditors'][number] }> = [];
            const restoredIds = new Set<string>();

            for (const editor of session.openEditors) {
              if (restoredIds.has(editor.id)) continue;
              restoredIds.add(editor.id);

              if (editor.isUntitled) {
                filesToOpen.push({ node: null, editor });
                continue;
              }

              let foundNode: FileTreeNode | null = null;
              for (const root of restorationRoots) {
                if (root) {
                  const node = findNodeInTree(root, editor.path);
                  if (node) {
                    foundNode = node;
                    break;
                  }
                }
              }

              if (foundNode) {
                filesToOpen.push({ node: foundNode, editor });
              }
            }

            const restoredFiles: Array<OpenFile | null> = await Promise.all(filesToOpen.map(async ({ node, editor }): Promise<OpenFile | null> => {
              try {
                if (!node) {
                  return {
                    id: editor.id,
                    path: editor.path,
                    name: editor.name,
                    language: editor.language || 'plaintext',
                    content: editor.content || '',
                    isDirty: editor.isDirty ?? Boolean(editor.content),
                    isUntitled: true,
                  };
                }

                if (!isImageFile(node.name)) {
                  const readResult = await api.readFile(node.path);
                  if (!readResult.success) return null;
                  return {
                    id: node.id,
                    path: node.path,
                    name: node.name,
                    language: editor.language || languageFromFileName(node.name),
                    content: editor.isDirty && editor.content !== undefined
                      ? editor.content
                      : readResult.content || '',
                    isDirty: editor.isDirty ?? false,
                    isUntitled: editor.isUntitled,
                  } satisfies OpenFile;
                }

                const imageResult = await api.readImage(node.path);
                if (!imageResult.success || !imageResult.data) return null;
                return {
                  id: node.id,
                  path: node.path,
                  name: node.name,
                  language: 'image',
                  content: imageResult.data,
                  isDirty: editor.isDirty ?? false,
                  isImage: true,
                  imageSrc: imageResult.data,
                  imageMimeType: imageResult.mimeType,
                  imageSize: imageResult.size || 0,
                } satisfies OpenFile;
              } catch (err) {
                console.error(`[Session] Failed to restore ${editor.path}:`, err);
                return null;
              }
            }));

            const validRestoredFiles = restoredFiles.filter((file): file is OpenFile => file !== null);
            const missingEditors = session.openEditors.length - filesToOpen.length;
            setOpenFiles((previous) => {
              const existingIds = new Set(previous.map((file) => file.id));
              const restoredIds = new Set(validRestoredFiles.map((file) => file.id));
              return [
                ...previous.filter((file) => !restoredIds.has(file.id)),
                ...validRestoredFiles.filter((file) => !existingIds.has(file.id)),
              ];
            });

            if (session.activeEditorId) {
              const activeExists = validRestoredFiles.some(file => file.id === session.activeEditorId);
              if (activeExists) {
                setActiveFileId(session.activeEditorId);
              } else if (validRestoredFiles.length > 0) {
                setActiveFileId(validRestoredFiles[0].id);
              }
            } else if (validRestoredFiles.length > 0) {
              setActiveFileId(validRestoredFiles[0].id);
            }

            if (validRestoredFiles.length > 0) {
              showToast(`Restored ${validRestoredFiles.length} editor${validRestoredFiles.length > 1 ? 's' : ''}`, 'info');
            }
            if (missingEditors > 0) {
              showToast(`${missingEditors} previously open file${missingEditors > 1 ? 's were' : ' was'} not found and skipped`, 'info');
            }
          }

          console.log('[Session] Session restored successfully');
          setSessionRestored(true);
          setIsRestoringSession(false);
          return;
        }
      } catch (err) {
        console.error('[Session] Failed to restore workspace:', err);
      }
    }

    console.log('[Session] No session to restore');
    setSessionRestored(false);
    setIsRestoringSession(false);
    
  } catch (err) {
    console.error('[Session] Failed to restore session:', err);
    setIsRestoringSession(false);
    setSessionRestored(false);
  }
}, [rootTrees, openFiles, showToast, setWorkspace]);

  const saveCurrentSession = useCallback(async () => {
    if (isRestoringSession) {
      console.log('[Session] Skipping save during restoration');
      return;
    }

    try {
      const session = sessionService.buildSession(
        rootTrees,
        openFiles,
        activeFileId,
        isSidebarOpen,
        isTerminalOpen,
        expandedFolders
      );

      await sessionService.saveSession(session);
      console.log('[Session] Session saved');
    } catch (err) {
      console.error('[Session] Failed to save session:', err);
    }
  }, [rootTrees, openFiles, activeFileId, isSidebarOpen, isTerminalOpen, expandedFolders, isRestoringSession]);

  const saveCurrentSessionDebounced = useCallback(() => {
    if (isRestoringSession) {
      return;
    }

    try {
      const session = sessionService.buildSession(
        rootTrees,
        openFiles,
        activeFileId,
        isSidebarOpen,
        isTerminalOpen,
        expandedFolders
      );

      sessionService.saveSessionDebounced(session);
    } catch (err) {
      console.error('[Session] Failed to save session (debounced):', err);
    }
  }, [rootTrees, openFiles, activeFileId, isSidebarOpen, isTerminalOpen, expandedFolders, isRestoringSession]);

  const clearSession = useCallback(async () => {
    await sessionService.clearSession();
    showToast('Session cleared', 'info');
  }, [showToast]);

  // ===== Load recent files from electron store =====
  const loadRecentFiles = useCallback(async () => {
    const electronApi = window.electronAPI;
    try {
      console.log('Loading recent files...');
      let loadedFiles: RecentFile[] = [];

      try {
        const storedToken = await electronApi?.getStore?.('authToken');
        if (storedToken) {
          const response = await httpApi.get('/workspaces/recent');
          if (response.data?.success && Array.isArray(response.data?.data)) {
            loadedFiles = response.data.data.map((w: any) => ({
              id: String(w.id),
              name: w.name,
              path: w.path,
            }));
            console.log('✅ Account-synced recent workspaces loaded from backend:', loadedFiles);
          }
        }
      } catch (backendErr) {
        console.debug('Backend recent workspaces fetch skipped/unavailable, falling back to local storage.');
      }

      if (!loadedFiles.length && electronApi?.getRecentFiles) {
        const localFiles = await electronApi.getRecentFiles();
        loadedFiles = localFiles || [];
      }

      setRecentFiles(loadedFiles);
      setRecentFilesLoaded(true);
    } catch (err) {
      console.error('Failed to load recent files:', err);
      setRecentFiles([]);
      setRecentFilesLoaded(true);
    }
  }, []);

  // ===== Load (or add) a folder into the workspace =====
  const loadTree = useCallback(
    async (folderPath: string, options: { addToWorkspace?: boolean } = {}) => {
      const api = window.electronAPI;
      if (!api) return;
      console.log('📂 loadTree called with path:', folderPath);
      workspaceScanCountRef.current += 1;
      setWorkspaceScanCount(workspaceScanCountRef.current);
      let result;
      try {
        result = await api.readTree(folderPath);
      } finally {
        workspaceScanCountRef.current = Math.max(0, workspaceScanCountRef.current - 1);
        setWorkspaceScanCount(workspaceScanCountRef.current);
      }
      if (result.success && result.tree) {
        const newTree = result.tree;
        console.log('📂 Tree loaded successfully:', newTree.name);
        
        if (!options.addToWorkspace) {
          setWorkspace(folderPath);
          console.log('[IDEWorkspace] Workspace set to:', folderPath);
        } else if (!workspacePath) {
          setWorkspace(folderPath);
          console.log('[IDEWorkspace] Primary workspace root set to:', folderPath);
        } else {
          console.log('[IDEWorkspace] Added folder to multi-root workspace:', folderPath);
        }
        
        setRootTrees((prev) => {
          if (options.addToWorkspace) {
            if (prev.some((r) => r.path === newTree.path)) {
              return prev;
            }
            return [...prev, newTree];
          }
          return [newTree];
        });
        setExpandedFolders(new Set([newTree.id]));

        // Sync account-level recent workspace with backend if authenticated
        try {
          const storedToken = await window.electronAPI?.getStore?.('authToken');
          if (storedToken) {
            await httpApi.post('/workspaces/recent', {
              projectId: newTree.id,
              workspaceId: newTree.path,
              name: newTree.name,
              path: newTree.path,
            });
            console.log('✅ Recent workspace synced to backend for authenticated user');
          }
        } catch (syncErr) {
          console.warn('Failed to sync recent workspace to backend:', syncErr);
        }

        await loadRecentFiles();
        showToast(`Opened folder: ${newTree.name}`, 'success');
        
        // ===== ADD NOTIFICATION =====
        notificationService.notifyProjectOpened(newTree.name);
      } else {
        console.error('Failed to read folder:', result.error);
        showToast(result.error ?? 'Failed to open folder', 'error');
      }
    },
    [loadRecentFiles, showToast, setWorkspace, workspacePath]
  );

  const refreshTrees = useCallback(async () => {
    const api = window.electronAPI;
    if (!api || rootTrees.length === 0) return;
    const results = await Promise.all(rootTrees.map((r) => api.readTree(r.path)));
    setRootTrees((prev) =>
      results.map((res, i) => (res.success && res.tree ? res.tree : prev[i]))
    );
    if (workspacePath && !isFocusMode) {
      void useGitStore.getState().refresh(workspacePath);
    }
  }, [rootTrees, workspacePath, isFocusMode]);

  const handleRemoveRecentFile = useCallback(
    async (path: string) => {
      const api = window.electronAPI;
      if (!api) return;

      setRecentFiles((prev) => prev.filter((f) => f.path !== path));

      try {
        const currentFiles = await api.getRecentFiles();
        const filtered = (currentFiles || []).filter((f: RecentFile) => f.path !== path);
        await api.setStore('files', filtered);
        showToast('Removed from recent files', 'info');
      } catch (err) {
        console.error('Failed to remove recent file:', err);
        showToast('Failed to remove from recent files', 'error');
        await loadRecentFiles();
      }
    },
    [loadRecentFiles, showToast]
  );

  const handleOpenRecentFile = useCallback(
    async (path: string) => {
      console.log('📁 Opening recent item from menu:', path);
      if (!path) {
        showToast('Invalid path', 'error');
        return;
      }
      try {
        const api = window.electronAPI;
        if (api) {
          const result = api.validatePath
            ? await api.validatePath(path)
            : await api.readTree(path);
          if (result.success) {
            await loadTree(path);
            showToast(`Opened: ${path.split(/[/\\]/).pop()}`, 'success');
          } else {
            showToast(`Cannot open: ${path.split(/[/\\]/).pop()} - folder not found`, 'error');
            await handleRemoveRecentFile(path);
          }
        } else {
          await loadTree(path);
        }
      } catch (err) {
        console.error('Error opening recent file:', err);
        showToast('Failed to open recent item', 'error');
      }
    },
    [loadTree, showToast, handleRemoveRecentFile]
  );

  const handleClearRecentlyOpened = useCallback(async () => {
    const api = window.electronAPI;
    if (!api) return;
    try {
      await api.clearRecentFiles();
      setRecentFiles([]);
      showToast('Cleared recently opened', 'success');
    } catch (err) {
      console.error('Failed to clear recent files:', err);
      showToast('Failed to clear recently opened', 'error');
    }
  }, [showToast]);

  const handleOpenCloneModal = useCallback((repoUrl?: string) => {
    setInitialCloneUrl(repoUrl || '');
    setShowCloneModal(true);
    setCloneError(null);
    setCloneProgress('');
  }, []);

  const handleCloneRepository = useCallback(
    async (repoUrl: string, targetPath: string) => {
      const api = window.electronAPI;
      if (!api) return;

      setIsCloning(true);
      setCloneError(null);
      setCloneProgress('');

      try {
        const result = await api.cloneRepository(repoUrl, targetPath);
        console.log('Clone result:', result);

        if (result.success) {
          setRootTrees(result.tree ? [result.tree] : []);
          if (result.path) setWorkspace(result.path);
          setCurrentWorkspaceFilePath(null);
          showToast(`Repository cloned successfully to ${targetPath}`, 'success');
          setShowCloneModal(false);
          await loadRecentFiles();
          if (result.tree) {
            setExpandedFolders(new Set([result.tree.id]));
          }
        } else {
          setCloneError(result.error || 'Failed to clone repository');
          showToast(`Clone failed: ${result.error}`, 'error');
        }
      } catch (err) {
        const errorMsg = err instanceof Error ? err.message : 'Unknown error';
        console.error('Clone error:', err);
        setCloneError(errorMsg);
        showToast(`Clone failed: ${errorMsg}`, 'error');
      } finally {
        setIsCloning(false);
      }
    },
    [showToast, loadRecentFiles, setWorkspace]
  );

  useEffect(() => {
    const api = window.electronAPI;
    if (!api) return;

    const cleanup = api.onCloneProgress?.((data: string) => {
      setCloneProgress((prev) => prev + data);
    });

    return () => {
      if (cleanup) cleanup();
    };
  }, []);

  useEffect(() => {
    loadRecentFiles();
  }, [loadRecentFiles]);

  useEffect(() => {
    const handleFocus = () => {
      loadRecentFiles();
    };
    window.addEventListener('focus', handleFocus);
    return () => window.removeEventListener('focus', handleFocus);
  }, [loadRecentFiles]);

  useEffect(() => {
    const api = window.electronAPI;
    if (!api?.onOpenFolderPath) {
      console.log('⚠️ onOpenFolderPath not available');
      return;
    }
    
    console.log('📡 Setting up onOpenFolderPath listener');
    const cleanup = api.onOpenFolderPath((folderPath) => {
      console.log('📁 Auto-loading folder in new window:', folderPath);
      setTimeout(() => {
        loadTree(folderPath).then(() => {
          console.log('✅ Folder loaded successfully in new window');
        }).catch((err) => {
          console.error('❌ Failed to load folder in new window:', err);
        });
      }, 100);
    });
    
    return () => {
      console.log('🧹 Cleaning up onOpenFolderPath listener');
      cleanup?.();
    };
  }, [loadTree]);

  useEffect(() => {
    const checkPendingFolder = async () => {
      try {
        const pending = localStorage.getItem('pendingFolderPath');
        if (pending) {
          console.log('📁 Found pending folder in localStorage:', pending);
          localStorage.removeItem('pendingFolderPath');
          setTimeout(() => {
            console.log('📁 Loading folder from localStorage:', pending);
            loadTree(pending);
          }, 100);
          return;
        }
        
        const urlParams = new URLSearchParams(window.location.search);
        const folderFromUrl = urlParams.get('folder');
        if (folderFromUrl) {
          console.log('📁 Found folder in URL:', folderFromUrl);
          const decodedPath = decodeURIComponent(folderFromUrl);
          await loadTree(decodedPath);
        }
      } catch (err) {
        console.error('Error checking pending folder:', err);
      }
    };
    
    const timer = setTimeout(checkPendingFolder, 50);
    return () => clearTimeout(timer);
  }, [loadTree]);

  useEffect(() => {
    let unsubscribe: (() => void) | undefined;
    let cancelled = false;

    const trySubscribe = () => {
      if (cancelled) return;
      if (editorPanelRef.current && typeof editorPanelRef.current.onStatusChange === 'function') {
        unsubscribe = editorPanelRef.current.onStatusChange(setEditorStatus);
      } else {
        setTimeout(trySubscribe, 100);
      }
    };
    trySubscribe();

    return () => {
      cancelled = true;
      unsubscribe?.();
    };
  }, [activeFileId]);

  useEffect(() => {
    if (error) {
      setNotification({ message: error, type: 'error' });
      const timer = setTimeout(() => setNotification(null), 5000);
      return () => clearTimeout(timer);
    }
  }, [error]);

  useEffect(() => {
    if (isInRoom) {
      setNotification({
        message: 'Connected to collaboration room',
        type: 'success',
      });
      setIsRightSidebarOpen(true);
      const timer = setTimeout(() => setNotification(null), 3000);
      return () => clearTimeout(timer);
    }
  }, [isInRoom]);

  useEffect(() => {
    if (isInRoom) {
      setMainPanelView('collaboration');
      setIsRightSidebarOpen(true);
    }
  }, [isInRoom]);

  useEffect(() => {
    const restore = async () => {
      if (!recentFilesLoaded) {
        await new Promise<void>((resolve) => {
          const checkLoaded = () => {
            if (recentFilesLoaded) {
              resolve();
            } else {
              setTimeout(checkLoaded, 100);
            }
          };
          checkLoaded();
        });
      }

      await new Promise(resolve => setTimeout(resolve, 500));
      
      await restoreSession();
    };

    restore();
  }, [recentFilesLoaded, restoreSession]);

useEffect(() => {
  if (rootTrees.length > 0) {
    console.log('[Session] Auto-saving session...', {
      rootTreesLength: rootTrees.length,
      openFilesCount: openFiles.length,
      isRestoringSession
    });
    saveCurrentSessionDebounced();
  } else if (rootTrees.length === 0 && sessionRestored) {
    console.log('[Session] Workspace closed, clearing session...');
    sessionService.clearSession().catch(err => {
      console.error('Failed to clear session after workspace closed:', err);
    });
  }
}, [rootTrees, openFiles, activeFileId, isSidebarOpen, isTerminalOpen, expandedFolders, saveCurrentSessionDebounced]);

useEffect(() => {
  const handleBeforeUnload = () => {
    console.log('[Session] 🔴 BEFOREUNLOAD FIRED! Saving session...');
    const session = sessionService.buildSession(
      rootTrees,
      openFiles,
      activeFileId,
      isSidebarOpen,
      isTerminalOpen,
      expandedFolders
    );
    console.log('[Session] Session data on unload:', {
      rootPaths: session.rootPaths,
      openEditors: session.openEditors.length,
      activeEditorId: session.activeEditorId
    });
    sessionService.saveSession(session).catch(err => {
      console.error('[Session] Failed to save on unload:', err);
    });
  };

  window.addEventListener('beforeunload', handleBeforeUnload);
  return () => {
    window.removeEventListener('beforeunload', handleBeforeUnload);
  };
}, [rootTrees, openFiles, activeFileId, isSidebarOpen, isTerminalOpen, expandedFolders]);

  useEffect(() => {
    const handleBlur = () => {
      if (!isRestoringSession && sessionRestored) {
        saveCurrentSession();
      }
    };
    
    window.addEventListener('blur', handleBlur);
    return () => window.removeEventListener('blur', handleBlur);
  }, [saveCurrentSession, isRestoringSession, sessionRestored]);

  useEffect(() => {
    (window as any).__clearSession = clearSession;
    (window as any).__saveSession = saveCurrentSession;
    (window as any).__loadSession = sessionService.loadSession;
    
    return () => {
      delete (window as any).__clearSession;
      delete (window as any).__saveSession;
      delete (window as any).__loadSession;
    };
  }, [clearSession, saveCurrentSession]);

useEffect(() => {
  const handleOpenPreview = (event: CustomEvent) => {
    const { url } = event.detail;
    if (!url) return;
    
    console.log('[IDEWorkspace] Opening localhost preview:', url);
    
    const title = url.replace(/^https?:\/\//, '');
    
    const existing = openFiles.find(f => f.isWebview && f.webviewUrl === url);
    if (existing) {
      setActiveFileId(existing.id);
      showToast(`Already open: ${title}`, 'info');
      return;
    }
    
    const id = `webview-${Date.now()}`;
    const newFile: OpenFile = {
      id,
      path: url,
      name: title,
      language: 'webview',
      content: '',
      isDirty: false,
      isWebview: true,
      webviewUrl: url,
    };
    
    setTimeout(() => {
      setOpenFiles(prev => [...prev, newFile]);
      setActiveFileId(id);
      setMainPanelView('editor');
      showToast(`Opened ${title}`, 'success');
    }, 0);
  };
  
  window.addEventListener('openLocalhostPreview', handleOpenPreview as EventListener);
  return () => {
    window.removeEventListener('openLocalhostPreview', handleOpenPreview as EventListener);
  };
}, [openFiles, setActiveFileId, showToast, setOpenFiles, setMainPanelView]);

  useEffect(() => {
    const handleOpenLiveServer = async (event: CustomEvent<{ path?: string }>) => {
      setIsTerminalOpen(true);
      try {
        const before = await window.electronAPI?.terminal?.listPorts?.();
        const existingPorts = new Set((before?.ports || []).map((item) => item.port));
        const session = await runCurrentFile();
        if (!session) {
          const filePath = event.detail?.path;
          const directory = filePath?.replace(/[\\/][^\\/]*$/, '');
          const staticResult = directory
            ? await window.electronAPI?.preview?.serveDirectory?.(directory)
            : null;
          if (!staticResult?.success || !staticResult.url) {
            showToast(staticResult?.error || 'Unable to start the project server', 'error');
            return;
          }
          window.dispatchEvent(new CustomEvent('openLocalhostPreview', { detail: { url: staticResult.url } }));
          return;
        }

        // Wait for the server started by this action to bind a new port.
        let port;
        for (let attempt = 0; attempt < 12 && !port; attempt += 1) {
          await new Promise((resolve) => setTimeout(resolve, 500));
          const result = await window.electronAPI?.terminal?.listPorts?.();
          port = result?.ports?.find((item) => !existingPorts.has(item.port) && [5173, 5174, 3000, 4173, 8080].includes(item.port));
        }
        if (!port) {
          const result = await window.electronAPI?.terminal?.listPorts?.();
          port = result?.ports?.find((item) => [5173, 5174, 3000, 4173, 8080].includes(item.port));
        }
        const url = port?.url || 'http://localhost:5173';
        window.dispatchEvent(new CustomEvent('openLocalhostPreview', { detail: { url } }));
      } catch (error) {
        console.error('[IDEWorkspace] Live Server failed:', error);
        showToast('Unable to start Live Server', 'error');
      }
    };

    const listener = (event: Event) => handleOpenLiveServer(event as CustomEvent<{ path?: string }>);
    window.addEventListener('openLiveServer', listener);
    return () => window.removeEventListener('openLiveServer', listener);
  }, [runCurrentFile, setIsTerminalOpen, showToast]);

  const handleOpenFile = useCallback(async () => {
    const api = window.electronAPI;
    if (!api) {
      showToast('Electron API not available', 'error');
      return;
    }
    try {
      const folderPath = await api.openFolderDialog();
      console.log('📁 Selected folder path from dialog:', folderPath);
      if (folderPath) {
        setCurrentWorkspaceFilePath(null);
        await loadTree(folderPath);
        await loadRecentFiles();
        showToast(`Opened folder: ${folderPath.split(/[/\\]/).pop()}`, 'success');
      }
    } catch (err) {
      console.error('Error opening folder:', err);
      showToast('Failed to open folder', 'error');
    }
  }, [loadTree, loadRecentFiles, showToast]);

  const handleAddFolderToWorkspace = useCallback(async () => {
    const api = window.electronAPI;
    if (!api) return;
    const folderPath = await api.openFolderDialog();
    if (!folderPath) return;
    await loadTree(folderPath, { addToWorkspace: true });
    showToast(`Added "${folderPath.split(/[/\\]/).pop()}" to workspace`, 'success');
  }, [loadTree, showToast]);

  const handleOpenWorkspaceFromFile = useCallback(async () => {
    const api = window.electronAPI;
    if (!api?.openWorkspaceFileDialog || !api?.readWorkspaceFile) {
      showToast('Workspace files are not supported in this build', 'error');
      return;
    }
    const filePath = await api.openWorkspaceFileDialog();
    if (!filePath) return;

    const result = await api.readWorkspaceFile(filePath);
    if (!result.success || !result.data) {
      showToast(result.error ?? 'Failed to open workspace file', 'error');
      return;
    }

    const folders = result.data.folders ?? [];
    if (folders.length === 0) {
      showToast('Workspace file has no folders defined', 'error');
      return;
    }

    setRootTrees([]);
    setWorkspace(folders[0].path);
    for (const folder of folders) {
      await loadTree(folder.path, { addToWorkspace: true });
    }
    setCurrentWorkspaceFilePath(filePath);
    showToast(`Opened workspace: ${filePath.split(/[/\\]/).pop()}`, 'success');
  }, [loadTree, setWorkspace, showToast]);

  const handleSaveWorkspaceAs = useCallback(async () => {
    const api = window.electronAPI;
    if (!api?.saveWorkspaceFileDialog || !api?.writeWorkspaceFile) {
      showToast('Workspace files are not supported in this build', 'error');
      return;
    }
    if (rootTrees.length === 0) {
      showToast('Open a folder before saving a workspace', 'info');
      return;
    }

    const defaultName = currentWorkspaceFilePath
      ? currentWorkspaceFilePath.split(/[/\\]/).pop()
      : 'workspace.code-workspace';

    const savePath = await api.saveWorkspaceFileDialog(defaultName);
    if (!savePath) return;

    const data = {
      folders: rootTrees.map((r) => ({ path: r.path, name: r.name })),
    };

    const result = await api.writeWorkspaceFile(savePath, data);
    if (result.success) {
      setCurrentWorkspaceFilePath(savePath);
      showToast(`Workspace saved to ${savePath}`, 'success');
      await loadRecentFiles();
    } else {
      showToast(result.error ?? 'Failed to save workspace', 'error');
    }
  }, [rootTrees, currentWorkspaceFilePath, showToast, loadRecentFiles]);

const handleDuplicateWorkspace = useCallback(() => {
  const api = window.electronAPI;
  if (!api?.openNewWindow) {
    showToast('Multiple windows are not supported in this build', 'error');
    return;
  }

  let folderPathToOpen = null;
  if (rootTrees.length > 0) {
    folderPathToOpen = rootTrees[0].path;
    console.log('🔄 Duplicating workspace with folder:', folderPathToOpen);
  } else {
    console.log('🔄 Duplicating workspace - no folder open');
  }

  try {
    localStorage.setItem('createUntitledOnStart', 'true');
    console.log('📄 Set createUntitledOnStart flag');
  } catch (e) {
    console.error('Failed to set createUntitledOnStart:', e);
  }

  api.openNewWindow(folderPathToOpen);
  
  if (folderPathToOpen) {
    showToast(`Opened duplicate workspace: ${rootTrees[0].name}`, 'success');
  } else {
    showToast('Opened new window', 'success');
  }
}, [rootTrees, showToast]);

  const handleNewWindow = useCallback(() => {
  console.log('🪟 Opening new fresh window (no workspace)');
  window.electronAPI?.openNewWindow?.(null);
}, []);

const handleCloseWorkspace = useCallback(async () => {
  console.log('🔴 Close Workspace called');
  
  const hasDirtyFiles = openFiles.some(f => f.isDirty);
  
  if (hasDirtyFiles) {
    const confirmClose = safeConfirm(
      'You have unsaved changes. Are you sure you want to close the workspace?'
    );
    if (!confirmClose) {
      return;
    }
  }
  
  setOpenFiles([]);
  setActiveFileId(null);
  
  setRootTrees([]);
  setCurrentWorkspaceFilePath(null);
  
  setExpandedFolders(new Set());
  
  clearWorkspace();
  console.log('[IDEWorkspace] Workspace cleared from store');
  
  await sessionService.clearSession();
  console.log('✅ Session cleared after closing workspace');
  
  showToast('Workspace closed - session cleared', 'info');
}, [openFiles, showToast, clearWorkspace]);

const handleCloseFolder = useCallback(async () => {
  console.log('🔴 Close Folder clicked!');
  
  if (rootTrees.length === 0) {
    showToast('No folder to close', 'info');
    return;
  }
  
  const hasDirtyFiles = openFiles.some(f => f.isDirty);
  
  if (hasDirtyFiles) {
    const confirmClose = safeConfirm(
      'You have unsaved changes. Are you sure you want to close the folder?'
    );
    if (!confirmClose) {
      return;
    }
  }
  
  if (rootTrees.length > 1) {
    const folderNames = rootTrees.map((root, index) => 
      `${index + 1}. ${root.name} (${root.path})`
    ).join('\n');
    
    const choice = safePrompt(
      `Select folder to close (enter number 1-${rootTrees.length}):\n\n${folderNames}\n\nEnter 0 to cancel:`,
      '1'
    );
    
    if (choice === null) return;
    
    const index = parseInt(choice, 10) - 1;
    if (isNaN(index) || index < 0 || index >= rootTrees.length) {
      showToast('Invalid selection', 'error');
      return;
    }
    
    const folderToClose = rootTrees[index];
    
    const filesToClose = openFiles.filter(f => f.path.startsWith(folderToClose.path));
    if (filesToClose.length > 0) {
      const fileIds = filesToClose.map(f => f.id);
      setOpenFiles(prev => prev.filter(f => !fileIds.includes(f.id)));
      
      if (activeFileId && fileIds.includes(activeFileId)) {
        const remaining = openFiles.filter(f => !fileIds.includes(f.id));
        setActiveFileId(remaining.length > 0 ? remaining[remaining.length - 1].id : null);
      }
    }
    
    setRootTrees(prev => prev.filter((_, i) => i !== index));
    
    const remainingRoots = rootTrees.filter((_, i) => i !== index);
    if (remainingRoots.length === 1 || normalizePath(folderToClose.path) === normalizePath(workspacePath || '')) {
      if (remainingRoots.length > 0) {
        setWorkspace(remainingRoots[0].path);
      } else {
        clearWorkspace();
      }
    }
    
    showToast(`Closed folder: ${folderToClose.name}`, 'success');
  } else {
    console.log('🔴 Closing single folder, clearing session...');
    
    setOpenFiles([]);
    setActiveFileId(null);
    
    setRootTrees([]);
    setCurrentWorkspaceFilePath(null);
    
    setExpandedFolders(new Set());
    
    clearWorkspace();
    console.log('[IDEWorkspace] Workspace cleared from store');
    
    await sessionService.clearSession();
    console.log('✅ Session cleared after closing folder');
    
    showToast('Folder closed - session cleared', 'success');
  }
}, [rootTrees, openFiles, activeFileId, showToast, clearWorkspace, setWorkspace, workspacePath]);

  const handleNewWindowWithProfile = useCallback(() => {
    showToast('Profiles are not supported yet — opening a default new window.', 'info');
    window.electronAPI?.openNewWindow?.();
  }, [showToast]);

  const handleCloseWindow = useCallback(() => {
    window.electronAPI?.closeCurrentWindow?.();
  }, []);

  const handleExitApp = useCallback(() => {
    window.electronAPI?.exitApp?.();
  }, []);

  const showRunToast = useCallback((
    message: string,
    type: ToastData['type'] = 'info',
  ) => {
    showToast(message, type, undefined, true);
  }, [showToast]);

  const handleRun = useCallback(async () => {
    console.log('[IDEWorkspace] Run button clicked - Smart Run System');

    setIsTerminalOpen(true);
    try {
      const session = await runCurrentFile();

      if (!session) {
        showRunToast('No runnable configuration found');
      } else {
        showRunToast(`Running: ${session.name}`, 'success');
      }
    } catch (error) {
      console.error('[IDEWorkspace] Run failed:', error);
      showRunToast(error instanceof Error ? error.message : 'Unable to start the project', 'error');
    }
  }, [runCurrentFile, setIsTerminalOpen, showRunToast]);

  const handleGoLive = useCallback(() => {
    if (activeFileInfo?.name.toLowerCase() === 'index.html') {
      window.dispatchEvent(new CustomEvent('openLiveServer', {
        detail: { path: activeFileInfo.path },
      }));
      return;
    }

    void handleRun();
  }, [activeFileInfo, handleRun]);

  const runInTerminal = useCallback(async (command: string) => {
    let terminalId = activeTerminalId;
    if (!terminalId) terminalId = addTerminal(undefined, workspacePath || undefined);
    setActiveTerminal(terminalId);
    setIsTerminalOpen(true);
    const api = window.electronAPI;
    if (!api?.terminal) return;
    const status = await api.terminal.getStatus(terminalId);
    if (!status.exists) return;
    await api.terminal.write(terminalId, '\x03').catch(() => {});
    await new Promise((resolve) => setTimeout(resolve, 100));
    await api.terminal.write(terminalId, `${command}\r`);
  }, [activeTerminalId, addTerminal, setActiveTerminal, setIsTerminalOpen, workspacePath]);

  const handleRunTask = useCallback(async () => {
    await handleRun();
  }, [handleRun]);

  const handleRunBuildTask = useCallback(async () => {
    await runInTerminal('npm run build');
  }, [runInTerminal]);

  const handleRunActiveFile = useCallback(async () => {
    await handleRun();
  }, [handleRun]);

  const handleRunSelectedText = useCallback(async () => {
    const editor = getEditorInstance();
    const selection = editor?.getSelection?.();
    const model = editor?.getModel?.();
    if (!selection || !model || selection.isEmpty?.()) {
      showRunToast('Select code in the editor first');
      return;
    }
    const selectedText = model.getValueInRange(selection).trim();
    if (!selectedText) return;
    const language = model.getLanguageId?.() || '';
    const command = language.includes('python') ? `python -c "${selectedText.replace(/"/g, '\\"').replace(/\r?\n/g, '; ')}"` : `node -e "${selectedText.replace(/"/g, '\\"').replace(/\r?\n/g, '; ')}"`;
    await runInTerminal(command);
  }, [runInTerminal, showRunToast]);

  const handleSelectDebugger = useCallback(async (debuggerId: string) => {
    if (debuggerId === 'node' || debuggerId === 'python') {
      await handleRun();
      return;
    }
    if (debuggerId === 'chrome' || debuggerId === 'edge' || debuggerId === 'browser') {
      if (activeFileInfo?.name.toLowerCase() === 'index.html') {
        window.dispatchEvent(new CustomEvent('openLiveServer', { detail: { path: activeFileInfo.path } }));
      } else {
        showRunToast('Open index.html to debug a web app');
      }
      return;
    }
    showRunToast(`${debuggerId} debugger is not configured in this workspace`);
  }, [activeFileInfo, handleRun, showRunToast]);

  const handleJavaScriptDebugTerminal = useCallback(async () => {
    await runInTerminal('node --inspect');
    showRunToast('JavaScript Debug Terminal started', 'success');
  }, [runInTerminal, showRunToast]);

  const handleDebugUrl = useCallback((url: string) => {
    window.dispatchEvent(new CustomEvent('openLocalhostPreview', { detail: { url } }));
  }, []);

  const handleShowRunningTasks = useCallback(() => {
    const running = terminals.filter((terminal) => terminal.status === 'running').length;
    setIsTerminalOpen(true);
    showRunToast(`${running} running terminal task${running === 1 ? '' : 's'}`);
  }, [setIsTerminalOpen, showRunToast, terminals]);

  const handleRestartRunningTask = useCallback(async () => {
    stopRun();
    await handleRun();
  }, [handleRun, stopRun]);

  const handleTerminateTask = useCallback(() => {
    stopRun();
    showRunToast('Running task terminated');
  }, [showRunToast, stopRun]);

  const handleNewTerminalWindow = useCallback(() => {
    window.electronAPI?.openNewWindow?.(workspacePath || null);
  }, [workspacePath]);

  const handleConfigureTasks = useCallback(() => {
    showRunToast('Task configuration uses package.json scripts and project files');
  }, [showRunToast]);

  const handleFileSelect = useCallback(
    (item: FileItem) => {
      openFileById(item.id, item.name);
    },
    [openFileById]
  );

  const handleContentChange = useCallback((id: string, content: string) => {
    setOpenFiles((prev) => prev.map((f) => (f.id === id ? { ...f, content, isDirty: true } : f)));
    
    const file = openFiles.find(f => f.id === id);
    if (file) {
      setFileContentCache(prev => ({
        ...prev,
        [file.path]: content
      }));
    }
  }, [openFiles]);

  // ===== NOTIFICATION SERVICE INTEGRATION =====
  // Sidebar tab state for CodeSync Hub
  const [activeSidebarTab, setActiveSidebarTab] = useState<SidebarTab>('explorer');
  const lastErrorNotifiedRef = useRef<string>('');

  // Listen for navigation events from notifications and Hub
  useEffect(() => {
    const handleNavigate = (event: CustomEvent) => {
      const { target } = event.detail;
      if (target === 'problems-panel') {
        setIsTerminalOpen(true);
        setActiveBottomPanel('problems');
      } else if (target === 'activity' || target === 'activities') {
        setActiveSidebarTab('hub');
        setActiveHubTab('activity');
      }
    };

    const handleHubNavigate = (event: CustomEvent) => {
      const { tab } = event.detail || {};
      if (tab) {
        setActiveSidebarTab('hub');
        setActiveHubTab(tab as HubTab);
      }
    };

    const handleOpenFileEvent = (event: CustomEvent) => {
      const { filePath } = event.detail || {};
      if (filePath) {
        setActiveSidebarTab('explorer');
        handleOpenFileByPath(filePath);
      }
    };

    const handleOpenDiffEvent = (event: CustomEvent) => {
      const { filePath, fileName, oldContent, newContent, label } = event.detail || {};
      if (filePath && fileName) {
        setActiveSidebarTab('explorer');
        handleOpenDiff(filePath, fileName, oldContent || '', newContent || '', label || 'Changes');
      }
    };

    const handleOpenCollaborationChat = (event: CustomEvent) => {
      const { roomId, messageId } = event.detail || {};
      if (typeof roomId !== 'string' || typeof messageId !== 'string') return;
      void openRoomForMessage(roomId, messageId)
        .then(() => {
          setMainPanelView('collaboration');
          setIsRightSidebarOpen(true);
          window.setTimeout(() => {
            window.dispatchEvent(
              new CustomEvent('c2x:open-room-chat', {
                detail: { roomId, messageId },
              }),
            );
          }, 0);
        })
        .catch((openError: unknown) => {
          showToast(
            openError instanceof Error
              ? openError.message
              : 'Could not open the collaboration chat',
            'error',
          );
        });
    };

    window.addEventListener('codesync-navigate', handleNavigate as EventListener);
    window.addEventListener('codesync-hub-navigate', handleHubNavigate as EventListener);
    window.addEventListener('codesync-open-file', handleOpenFileEvent as EventListener);
    window.addEventListener('codesync-open-diff', handleOpenDiffEvent as EventListener);
    window.addEventListener(
      'codesync-open-collaboration-chat',
      handleOpenCollaborationChat as EventListener,
    );
    return () => {
      window.removeEventListener('codesync-navigate', handleNavigate as EventListener);
      window.removeEventListener('codesync-hub-navigate', handleHubNavigate as EventListener);
      window.removeEventListener('codesync-open-file', handleOpenFileEvent as EventListener);
      window.removeEventListener('codesync-open-diff', handleOpenDiffEvent as EventListener);
      window.removeEventListener(
        'codesync-open-collaboration-chat',
        handleOpenCollaborationChat as EventListener,
      );
    };
  }, [handleOpenFileByPath, handleOpenDiff, openRoomForMessage, showToast]);

  // Listen for toast events from CodeSync Hub
  useEffect(() => {
    const handleShowToast = (event: CustomEvent) => {
      const { message, type, duration } = event.detail;
      showToast(message, type, duration);
    };

    window.addEventListener('showToast', handleShowToast as EventListener);
    return () => {
      window.removeEventListener('showToast', handleShowToast as EventListener);
    };
  }, [showToast]);

  const handleSaveFile = useCallback(
    async (id: string) => {
      const api = window.electronAPI;
      const file = openFiles.find((f) => f.id === id);
      if (!file) return;

      if (file.isShared) {
        if (collaborationSession?.role === 'viewer') {
          showToast('Viewers cannot save shared files', 'error');
          return;
        }
        if (!file.sharedRoomId || !file.sharedPath) {
          showToast(`Could not save ${file.name}: shared file identity is missing`, 'error');
          return;
        }
        try {
          await collaborationApi.saveSharedFile(file.sharedRoomId, file.sharedPath);
          setOpenFiles((prev) =>
            prev.map((item) => item.id === id ? { ...item, isDirty: false } : item),
          );
          showToast(`Saved ${file.name} to the shared workspace`, 'success');
        } catch (saveError) {
          showToast(
            saveError instanceof Error ? saveError.message : `Failed to save ${file.name}`,
            'error',
          );
        }
        return;
      }

      if (!api) return;

      if (file.isUntitled) {
        const savePath = await api.saveFileDialog?.(file.name);
        if (!savePath) return;
        const writeResult = await api.writeFile(savePath, file.content);
        if (writeResult.success) {
          timelineSaveRecorderRef.current?.(savePath, file.content);
          const newName = savePath.split(/[/\\]/).pop() ?? file.name;
          setOpenFiles((prev) =>
            prev.map((f) =>
              f.id === id
                ? {
                    ...f,
                    path: savePath,
                    name: newName,
                    language: languageFromFileName(newName),
                    isDirty: false,
                    isUntitled: false,
                  }
                : f
            )
          );
          if (rootTrees.length > 0) await refreshTrees();
          showToast(`Saved ${newName}`, 'success');
          recordAnalyticsEvent({
            activityType: 'file_create',
            source: 'editor',
            details: {
              fileName: newName,
              filePath: savePath,
              action: 'created',
              lines: file.content.split('\n').length,
            },
          });
        } else {
          showToast(`Failed to save ${file.name}`, 'error');
        }
        return;
      }

      let contentToSave = file.content;
      if (
        Boolean(SettingsStore.get('editor.formatOnSave')) &&
        isFormattableFile(file.language, file.name)
      ) {
        try {
          const language = resolveSupportedLanguage(file.language, file.name);
          const descriptor = getParserDescriptor(language);
          if (descriptor) {
            const options = await loadPrettierConfigForFile(file.path);
            const result = await prettierService.formatCode(
              file.content,
              descriptor.parser,
              options
            );
            if (result.success && result.formatted !== undefined) {
              contentToSave = result.formatted;
            } else if (result.error) {
              showToast(`Format on save skipped: ${result.error}`, 'info');
            }
          }
        } catch (err) {
          showToast('Format on save failed; saved without formatting.', 'info');
        }
      }

      const result = await api.writeFile(file.path, contentToSave);
      if (result.success) {
        if (workspacePath && !isFocusMode) {
          void useGitStore.getState().refresh(workspacePath);
        }
        timelineSaveRecorderRef.current?.(file.path, contentToSave);
        setOpenFiles((prev) =>
          prev.map((f) => (f.id === id ? { ...f, content: contentToSave, isDirty: false } : f))
        );
        setFileContentCache(prev => ({
          ...prev,
          [file.path]: contentToSave
        }));
        if (isPrettierConfigFile(file.path)) {
          invalidatePrettierConfigCache();
        }
        
        // ===== ADD NOTIFICATION & ANALYTICS AUDIT =====
        notificationService.notifyFileSaved(file.name);
        recordAnalyticsEvent({
          activityType: 'file_edit',
          source: 'editor',
          details: {
            fileName: file.name,
            filePath: file.path,
            action: 'saved',
            lines: contentToSave.split('\n').length,
          },
        });
      } else {
        console.error('Failed to save file:', result.error);
        showToast(`Failed to save ${file.name}`, 'error');
      }
    },
    [collaborationSession?.role, isFocusMode, openFiles, rootTrees, refreshTrees, showToast]
  );

  const handleSaveAll = useCallback(() => {
    openFiles.filter((f) => f.isDirty).forEach((f) => handleSaveFile(f.id));
  }, [openFiles, handleSaveFile]);

const closeTab = useCallback(
  (id: string) => {
    setOpenFiles((prev) => prev.filter((f) => f.id !== id));
    if (activeFileId === id) {
      const remaining = openFiles.filter((f) => f.id !== id);
      const nextActiveId = remaining.length > 0 ? remaining[remaining.length - 1].id : null;
      setActiveFileId(nextActiveId);

      if (nextActiveId === null) {
        editorRef.current = null;
        monacoRef.current = null;
        setActiveEditorState(null);
        setActiveMonacoState(null);
        if (typeof window !== 'undefined') {
          (window as any).__activeEditor = null;
        }
      }
    }
  },
  [activeFileId, openFiles]
);

useEffect(() => {
  const handleWindowFocus = () => {
    const editor = getEditorInstance();
    if (editor && typeof editor.focus === 'function') {
      requestAnimationFrame(() => {
        try {
          if (typeof editor.updateOptions === 'function') {
            editor.updateOptions({ readOnly: false });
          }
          editor.focus();
        } catch (e) {
          console.warn('Failed to refocus editor on window focus:', e);
        }
      });
    }
  };

  window.addEventListener('focus', handleWindowFocus);
  return () => window.removeEventListener('focus', handleWindowFocus);
}, [getEditorInstance]);

  const handleCloseEditor = useCallback(() => {
    if (activeFileId) closeTab(activeFileId);
  }, [activeFileId, closeTab]);

const handleCloseAllEditors = useCallback(() => {
  setOpenFiles([]);
  setActiveFileId(null);
  editorRef.current = null;
  monacoRef.current = null;
  setActiveEditorState(null);
  setActiveMonacoState(null);
  if (typeof window !== 'undefined') {
    (window as any).__activeEditor = null;
  }
}, []);

  const handleFileCreate = useCallback(
    async (parentId: string, name: string) => {
      const api = window.electronAPI;
      if (rootTrees.length === 0 || !api) return;
      const parentPath = findPathInForest(rootTrees, parentId) ?? rootTrees[0].path;
      const result = await api.createFile(parentPath, name);
      if (result.success) {
        await refreshTrees();
        const fullCreatedPath = result.path || `${parentPath}/${name}`;
        recordAnalyticsEvent({
          activityType: 'file_create',
          source: 'editor',
          details: {
            fileName: name,
            filePath: fullCreatedPath,
            action: 'created',
          },
        });
      }
    },
    [rootTrees, refreshTrees]
  );

  const handleFolderCreate = useCallback(
    async (parentId: string, name: string) => {
      const api = window.electronAPI;
      if (rootTrees.length === 0 || !api) return;
      const parentPath = findPathInForest(rootTrees, parentId) ?? rootTrees[0].path;
      const result = await api.createFolder(parentPath, name);
      if (result.success) await refreshTrees();
    },
    [rootTrees, refreshTrees]
  );

  const handleFileDelete = useCallback(
    async (fileId: string) => {
      const api = window.electronAPI;
      if (rootTrees.length === 0 || !api) return;
      const targetPath = findPathInForest(rootTrees, fileId);
      if (!targetPath) return;
      const fileName = targetPath.split(/[\\/]/).pop() || 'file';
      const result = await api.deletePath(targetPath);
      if (result.success) {
        closeTab(fileId);
        await refreshTrees();
        showToast('Deleted', 'success');
        recordAnalyticsEvent({
          activityType: 'file_delete',
          source: 'editor',
          details: {
            fileName,
            filePath: targetPath,
            action: 'deleted',
          },
        });
      } else {
        showToast(result.error ?? 'Failed to delete', 'error');
      }
    },
    [rootTrees, refreshTrees, closeTab, showToast]
  );

  const handleFileRename = useCallback(
    async (fileId: string, newName: string) => {
      const api = window.electronAPI;
      if (rootTrees.length === 0 || !api) return;
      const targetPath = findPathInForest(rootTrees, fileId);
      if (!targetPath) return;
      const oldFileName = targetPath.split(/[\\/]/).pop() || '';
      const result = await api.renamePath(targetPath, newName);
      if (result.success) {
        const newPath = result.path ?? targetPath;
        setOpenFiles((prev) =>
          prev.map((f) =>
            f.id === fileId
              ? {
                  ...f,
                  name: newName,
                  path: newPath,
                  language: languageFromFileName(newName),
                }
              : f
          )
        );
        await refreshTrees();
        recordAnalyticsEvent({
          activityType: 'file_rename',
          source: 'editor',
          details: {
            fileName: newName,
            filePath: newPath,
            oldPath: targetPath,
            oldName: oldFileName,
            action: 'renamed',
          },
        });
      } else {
        showToast(result.error ?? 'Rename failed', 'error');
      }
    },
    [rootTrees, refreshTrees, showToast]
  );

  const handleFileDuplicate = useCallback(
    async (fileId: string) => {
      const api = window.electronAPI;
      if (rootTrees.length === 0 || !api) return;
      const targetPath = findPathInForest(rootTrees, fileId);
      if (!targetPath) return;
      const result = await api.duplicatePath(targetPath);
      if (result.success) {
        await refreshTrees();
        showToast('Duplicated', 'success');
        const dupName = targetPath.split(/[\\/]/).pop() || 'copy';
        recordAnalyticsEvent({
          activityType: 'file_create',
          source: 'editor',
          details: {
            fileName: dupName,
            filePath: result.path || targetPath,
            action: 'created',
          },
        });
      } else {
        showToast(result.error ?? 'Duplicate failed', 'error');
      }
    },
    [rootTrees, refreshTrees, showToast]
  );

  const handleFileCopy = useCallback(
    (fileId: string) => {
      if (rootTrees.length === 0) return;
      const targetPath = findPathInForest(rootTrees, fileId);
      if (!targetPath) return;
      setClipboardItem({ fileId, path: targetPath, mode: 'copy' });
      showToast('Copied', 'info');
    },
    [rootTrees, showToast]
  );

  const handleFileCut = useCallback(
    (fileId: string) => {
      if (rootTrees.length === 0) return;
      const targetPath = findPathInForest(rootTrees, fileId);
      if (!targetPath) return;
      setClipboardItem({ fileId, path: targetPath, mode: 'cut' });
      showToast('Cut', 'info');
    },
    [rootTrees, showToast]
  );

  const handleFilePaste = useCallback(
    async (targetFolderId: string) => {
      const api = window.electronAPI;
      if (rootTrees.length === 0 || !api || !clipboardItem) return;
      const destFolderPath =
        targetFolderId === 'root'
          ? rootTrees[0].path
          : (findPathInForest(rootTrees, targetFolderId) ?? rootTrees[0].path);

      if (clipboardItem.mode === 'copy') {
        const result = await api.duplicatePath(clipboardItem.path);
        if (result.success) {
          await refreshTrees();
          showToast('Pasted', 'success');
        } else {
          showToast(result.error ?? 'Paste failed', 'error');
        }
      } else {
        const result = await api.movePath(clipboardItem.path, destFolderPath);
        if (result.success) {
          closeTab(clipboardItem.fileId);
          await refreshTrees();
          setClipboardItem(null);
          showToast('Moved', 'success');
        } else {
          showToast(result.error ?? 'Move failed', 'error');
        }
      }
    },
    [rootTrees, clipboardItem, refreshTrees, closeTab, showToast]
  );

  const handleFileMove = useCallback(
    async (sourceId: string, targetFolderId: string) => {
      const api = window.electronAPI;
      if (rootTrees.length === 0 || !api) return;
      const sourcePath = findPathInForest(rootTrees, sourceId);
      if (!sourcePath) return;

      const destFolderPath =
        targetFolderId === 'root'
          ? rootTrees[0].path
          : (findPathInForest(rootTrees, targetFolderId) ?? rootTrees[0].path);

      const result = await api.movePath(sourcePath, destFolderPath);
      if (result.success) {
        if (result.path) {
          setOpenFiles((prev) =>
            prev.map((f) => (f.id === sourceId ? { ...f, path: result.path! } : f))
          );
        }
        await refreshTrees();
        showToast('Moved', 'success');
      } else {
        showToast(result.error ?? 'Move failed', 'error');
      }
    },
    [rootTrees, refreshTrees, showToast]
  );

  const handleReorderTabs = useCallback((fromId: string, toId: string) => {
    setOpenFiles((prev) => {
      const fromIndex = prev.findIndex((file) => file.id === fromId);
      const toIndex = prev.findIndex((file) => file.id === toId);
      if (fromIndex < 0 || toIndex < 0 || fromIndex === toIndex) return prev;
      const updated = [...prev];
      const [moved] = updated.splice(fromIndex, 1);
      updated.splice(toIndex, 0, moved);
      return updated;
    });
  }, []);

  const handleRevealInExplorer = useCallback(
    async (fileId: string) => {
      const api = window.electronAPI;
      if (rootTrees.length === 0 || !api) return;
      const targetPath = findPathInForest(rootTrees, fileId);
      if (!targetPath) return;
      await api.revealInExplorer(targetPath);
    },
    [rootTrees]
  );

  const handleOpenWithDefaultApp = useCallback(
    async (fileId: string) => {
      const api = window.electronAPI;
      if (rootTrees.length === 0 || !api) return;
      const targetPath = findPathInForest(rootTrees, fileId);
      if (!targetPath) return;

      if (targetPath.split(/[\\/]/).pop()?.toLowerCase() === 'index.html') {
        window.dispatchEvent(new CustomEvent('openLiveServer', { detail: { path: targetPath } }));
        return;
      }

      const result = await api.openWithDefaultApp(targetPath);
      if (!result.success) {
        showToast(result.error ?? 'Could not open file', 'error');
      }
    },
    [rootTrees, showToast]
  );

  const handleOpenInTerminal = useCallback(
    async (fileId: string) => {
      const api = window.electronAPI;
      if (rootTrees.length === 0 || !api) return;
      const node = findNodeInForest(rootTrees, fileId);
      if (!node) return;
      const folderPath =
        node.type === 'folder' ? node.path : node.path.replace(/[/\\][^/\\]*$/, '');
      const result = await api.openInTerminal(folderPath);
      if (!result.success) {
        showToast(result.error ?? 'Could not open terminal', 'error');
      }
    },
    [rootTrees, showToast]
  );

  const handleCopyPathFromExplorer = useCallback(
    async (fileId: string) => {
      const api = window.electronAPI;
      if (rootTrees.length === 0 || !api) return;
      const targetPath = findPathInForest(rootTrees, fileId);
      if (!targetPath) return;
      const result = await api.copyPathToClipboard(targetPath);
      showToast(
        result.success ? 'Path copied' : 'Failed to copy path',
        result.success ? 'success' : 'error'
      );
    },
    [rootTrees, showToast]
  );

  const handleCopyRelativePathFromExplorer = useCallback(
    async (fileId: string) => {
      const api = window.electronAPI;
      if (rootTrees.length === 0 || !api) return;
      const targetPath = findPathInForest(rootTrees, fileId);
      if (!targetPath) return;
      const basePath = findContainingRootPath(rootTrees, fileId) ?? rootTrees[0]?.path;
      const result = await api.copyRelativePathToClipboard(targetPath, basePath);
      showToast(
        result.success ? 'Relative path copied' : 'Failed to copy path',
        result.success ? 'success' : 'error'
      );
    },
    [rootTrees, showToast]
  );

  const handleRunFile = useCallback(
    (fileId: string) => {
      if (rootTrees.length === 0) return;
      const node = findNodeInForest(rootTrees, fileId);
      if (node) {
        openFileById(fileId, node.name);
        setActiveBottomPanel('terminal');
        setIsTerminalOpen(true);
        showToast(`Running ${node.name}...`, 'info');
      }
    },
    [rootTrees, openFileById, showToast]
  );

  const handleAddToChat = useCallback(
    (fileId: string) => {
      if (rootTrees.length === 0) return;
      const node = findNodeInForest(rootTrees, fileId);
      if (node) {
        setIsAICollapsed(false);
        showToast(`Added ${node.name} to chat`, 'success');
      }
    },
    [rootTrees, showToast]
  );

  const handleFindReferences = useCallback(
    (fileId: string) => {
      if (rootTrees.length === 0) return;
      const node = findNodeInForest(rootTrees, fileId);
      if (node) {
        showToast(`Searching references for ${node.name}...`, 'info');
      }
    },
    [rootTrees, showToast]
  );

  const handleNewUntitledFile = useCallback(
    (extension: string = '', language: string = 'plaintext') => {
      const id = `untitled-${Date.now()}-${untitledCounter.current}`;
      const name = `Untitled-${untitledCounter.current++}${extension}`;
      const newFile: OpenFile = {
        id,
        path: '',
        name,
        language,
        content: '',
        isDirty: false,
        isUntitled: true,
      };
      setMainPanelView('editor');
      setOpenFiles((prev) => [...prev, newFile]);
      setActiveFileId(id);
    },
    []
  );

  useEffect(() => {
    const shouldCreateUntitled = localStorage.getItem('createUntitledOnStart');
    if (shouldCreateUntitled === 'true') {
      localStorage.removeItem('createUntitledOnStart');
      setTimeout(() => {
        if (openFiles.length === 0) {
          handleNewUntitledFile('', 'plaintext');
          console.log('📄 Created untitled file on startup');
        }
      }, 300);
    }
  }, [handleNewUntitledFile, openFiles.length]);

  const handleNewFile = useCallback(() => {
    setShowNewFileModal(true);
  }, []);

  const handleSelectNewFileType = useCallback(
    (option: NewFileTypeOption) => {
      setShowNewFileModal(false);

      if (option.isProject) {
        handleOpenFile();
        return;
      }

      handleNewUntitledFile(option.extension, option.language);
    },
    [handleNewUntitledFile, handleOpenFile]
  );

  const handleNewFolder = useCallback(() => {
    if (rootTrees.length === 0) {
      handleOpenFile();
      return;
    }
    setNewFolderTrigger((n) => n + 1);
  }, [rootTrees, handleOpenFile]);

  const getSymbols = useCallback(() => {
    const declarationPatterns = [
      /^\s*(?:export\s+)?(?:(?:default|declare|abstract|async)\s+)*(class|interface|enum|type|function|const|let|var)\s+([\w$]+)/,
      /^\s*(?:pub(?:\([^)]*\))?\s+)?(?:async\s+)?(def|fn|func)\s+([\w$]+)/,
      /^\s*(?:pub\s+)?(struct|trait|record)\s+([\w$]+)/,
    ];

    return openFiles.flatMap((file) => {
      const results: Array<{ name: string; type: string; file: string; line: number }> = [];
      file.content.split(/\r?\n/).forEach((line, index) => {
        for (const pattern of declarationPatterns) {
          const match = pattern.exec(line);
          if (match) {
            results.push({
              name: match[2],
              type: match[1].toLowerCase(),
              file: file.path,
              line: index + 1,
            });
            break;
          }
        }
      });
      return results;
    });
  }, [openFiles]);

  const handleGoToLine = useCallback(
    (line: number) => {
      const editor = getActiveEditor();
      const model = editor?.getModel?.();
      if (!editor || !model) {
        showToast('Open a text editor before navigating to a line.', 'info');
        return;
      }

      const lineNumber = Math.min(Math.max(1, Math.floor(line)), model.getLineCount());
      editor.revealLineInCenter(lineNumber);
      editor.setPosition({ lineNumber, column: 1 });
      editor.focus();
    },
    [showToast]
  );

  const handleGoToSymbol = useCallback(
    (symbol: { name: string; type: string; file: string; line?: number }) => {
      const targetFile = openFiles.find((file) => file.path === symbol.file);
      if (!targetFile) {
        showToast(`Could not open ${symbol.file}.`, 'error');
        return;
      }

      setActiveFileId(targetFile.id);
      if (symbol.line) {
        const line = symbol.line;
        window.setTimeout(() => editorPanelRef.current?.goToLine(line), 50);
      }
    },
    [openFiles, showToast]
  );

  const handleRunCommand = useCallback(
    (command: string) => {
      const commandMap: Record<string, () => void> = {
        'Save File': () => activeFileId && handleSaveFile(activeFileId),
        'Save All': handleSaveAll,
        'Toggle Sidebar': () => setIsSidebarOpen(!isSidebarOpen),
        'Toggle Terminal': toggleTerminal,
        'Toggle AI Assistant': toggleAI,
        'Run Code': () => activeFileId && handleRunFile(activeFileId),
        'New File': handleNewFile,
        'New Folder': handleNewFolder,
        'Open Folder': handleOpenFile,
        'Clone Repository': handleOpenCloneModal,
        'New Window': handleNewWindow,
        'Add Folder to Workspace': handleAddFolderToWorkspace,
        'Save Workspace As': handleSaveWorkspaceAs,
        'Close Editor': handleCloseEditor,
        'Close All Editors': handleCloseAllEditors,
        'Format Document': () => {
          showToast('Formatting document...', 'info');
        },
        'Format Selection': () => {
          showToast('Formatting selection...', 'info');
        },
        'Toggle Breakpoint': () => {
          showToast('Toggle breakpoint', 'info');
        },
        'Step Over': () => {
          showToast('Step over', 'info');
        },
        'Step Into': () => {
          showToast('Step into', 'info');
        },
        'Step Out': () => {
          showToast('Step out', 'info');
        },
      };

      if (commandMap[command]) {
        commandMap[command]();
      } else {
        showToast(`Command: ${command}`, 'info');
      }
    },
    [
      activeFileId,
      handleSaveFile,
      handleSaveAll,
      toggleTerminal,
      toggleAI,
      handleRunFile,
      handleNewFile,
      handleNewFolder,
      handleOpenFile,
      handleOpenCloneModal,
      handleNewWindow,
      handleAddFolderToWorkspace,
      handleSaveWorkspaceAs,
      handleCloseEditor,
      handleCloseAllEditors,
      isSidebarOpen,
      showToast,
    ]
  );

  const getFileList = useCallback(() => {
    const result: Array<{
      id: string;
      name: string;
      path: string;
      type: 'file' | 'folder';
    }> = [];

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

    rootTrees.forEach(traverse);

    return result;
  }, [rootTrees]);

  const getCommands = useCallback(() => {
    return [
      { label: 'Save File', shortcut: 'Ctrl+S' },
      { label: 'Save All', shortcut: 'Ctrl+K S' },
      { label: 'Toggle Sidebar', shortcut: 'Ctrl+B' },
      { label: 'Toggle Terminal', shortcut: 'Ctrl+`' },
      { label: 'Toggle AI Assistant', shortcut: 'Ctrl+Shift+A' },
      { label: 'Go to File', shortcut: 'Ctrl+P' },
      { label: 'Go to Symbol', shortcut: 'Ctrl+Shift+O' },
      { label: 'Go to Line', shortcut: 'Ctrl+G' },
      { label: 'Run Code', shortcut: 'F5' },
      { label: 'Format Document', shortcut: 'Shift+Alt+F' },
      { label: 'Format Selection', shortcut: 'Ctrl+K Ctrl+F' },
      { label: 'Toggle Breakpoint', shortcut: 'F9' },
      { label: 'Step Over', shortcut: 'F10' },
      { label: 'Step Into', shortcut: 'F11' },
      { label: 'Step Out', shortcut: 'Shift+F11' },
      { label: 'New File', shortcut: 'Ctrl+N' },
      { label: 'New Folder', shortcut: 'Ctrl+Alt+Windows+N' },
      { label: 'New Window', shortcut: 'Ctrl+Shift+N' },
      { label: 'Open Folder', shortcut: 'Ctrl+K Ctrl+O' },
      { label: 'Clone Repository', shortcut: 'Ctrl+Shift+C' },
      { label: 'Add Folder to Workspace', shortcut: '' },
      { label: 'Save Workspace As', shortcut: '' },
      { label: 'Close Editor', shortcut: 'Ctrl+W' },
      { label: 'Close All Editors', shortcut: 'Ctrl+K Ctrl+W' },
      { label: 'Close Window', shortcut: 'Ctrl+Shift+W' },
    ];
  }, []);

  const handleUndo = useCallback(() => {
    const editor = getMonacoEditor();
    if (editor && typeof editor.trigger === 'function') {
      editor.trigger('keyboard', 'undo', null);
    } else if (editorPanelRef.current) {
      editorPanelRef.current.undo();
    } else {
      document.execCommand?.('undo');
    }
  }, []);

const handleTogglePinTab = useCallback((id: string) => {
  setOpenFiles(prev => 
    prev.map(f => 
      f.id === id ? { ...f, isPinned: !f.isPinned } : f
    )
  );
  
  setOpenFiles(prev => {
    const pinned = prev.filter(f => f.isPinned);
    const unpinned = prev.filter(f => !f.isPinned);
    return [...pinned, ...unpinned];
  });
}, []);

const handleCloseOtherTabs = useCallback((id: string) => {
  setOpenFiles(prev => prev.filter(f => f.id === id || f.isPinned));
}, []);

const handleCloseTabsToRight = useCallback((index: number) => {
  setOpenFiles(prev => prev.slice(0, index + 1));
}, []);

const handleCloseSavedTabs = useCallback(() => {
  setOpenFiles(prev => prev.filter(f => f.isDirty || f.isPinned));
}, []);

const handleCloseAllTabs = useCallback(() => {
  setOpenFiles(prev => prev.filter(f => f.isDirty || f.isPinned));
}, []);

const handleSplitRight = useCallback((id: string) => {
  const file = openFiles.find(f => f.id === id);
  if (!file) {
    showToast('File not found', 'error');
    return;
  }
  
  console.log('[Split Right]', file.path);
  showToast(`Split view for ${file.name}`, 'info');
  
  const event = new CustomEvent('splitEditor', { 
    detail: { fileId: id, direction: 'right' } 
  });
  window.dispatchEvent(event);
}, [openFiles, showToast]);

const handleAddFileToChat = useCallback((path: string) => {
  console.log('[Add File to Chat]', path);
  setIsAICollapsed(false);
  showToast(`Added ${path.split(/[/\\]/).pop()} to chat`, 'success');
  
  const event = new CustomEvent('addFileToChat', { 
    detail: { path } 
  });
  window.dispatchEvent(event);
}, [showToast]);

const handleFindFileReferences = useCallback((path: string) => {
  console.log('[Find File References]', path);
  showToast(`Searching references for ${path.split(/[/\\]/).pop()}...`, 'info');
  
  const event = new CustomEvent('findReferences', { 
    detail: { path } 
  });
  window.dispatchEvent(event);
}, [showToast]);

  const handleRedo = useCallback(() => {
    const editor = getMonacoEditor();
    if (editor && typeof editor.trigger === 'function') {
      editor.trigger('keyboard', 'redo', null);
    } else if (editorPanelRef.current) {
      editorPanelRef.current.redo();
    } else {
      document.execCommand?.('redo');
    }
  }, []);

  const handleCut = useCallback(() => {
    const editor = getMonacoEditor();
    if (editor && typeof editor.trigger === 'function' && editor.hasTextFocus?.()) {
      editor.trigger('keyboard', 'editor.action.clipboardCutAction', null);
      return;
    }
    try {
      document.execCommand?.('cut');
    } catch (e) {
      console.warn('Cut failed:', e);
    }
  }, []);

  const handleCopy = useCallback(() => {
    const editor = getMonacoEditor();
    if (editor && typeof editor.trigger === 'function' && editor.hasTextFocus?.()) {
      editor.trigger('keyboard', 'editor.action.clipboardCopyAction', null);
      return;
    }
    try {
      document.execCommand?.('copy');
    } catch (e) {
      console.warn('Copy failed:', e);
    }
  }, []);

  const handlePaste = useCallback(async () => {
    console.log('📋 Paste triggered');
    
    const editor = getMonacoEditor();
    
    if (editor) {
      try {
        if (typeof editor.trigger === 'function') {
          console.log('📋 Triggering Monaco paste action');
          editor.trigger('keyboard', 'editor.action.clipboardPasteAction', null);
          setTimeout(() => editor.focus(), 50);
          return;
        }
      } catch (e) {
        console.warn('Monaco paste action failed:', e);
      }
      
      try {
        const text = await navigator.clipboard.readText();
        if (text && typeof editor.executeEdits === 'function') {
          const selection = editor.getSelection();
          if (selection) {
            console.log('📋 Pasting text manually:', text.substring(0, 50) + '...');
            editor.executeEdits('paste', [
              {
                range: selection,
                text: text,
                forceMoveMarkers: true,
              },
            ]);
            setTimeout(() => editor.focus(), 50);
            return;
          }
        }
      } catch (e) {
        console.warn('Manual paste failed:', e);
      }
    }
    
    try {
      console.log('📋 Using execCommand paste');
      if (editor && typeof editor.focus === 'function') {
        editor.focus();
      }
      document.execCommand?.('paste');
    } catch (e) {
      console.warn('execCommand paste failed:', e);
      try {
        const textarea = document.createElement('textarea');
        textarea.style.position = 'fixed';
        textarea.style.opacity = '0';
        textarea.style.pointerEvents = 'none';
        document.body.appendChild(textarea);
        textarea.focus();
        document.execCommand('paste');
        const text = textarea.value;
        document.body.removeChild(textarea);
        if (text && editor && typeof editor.executeEdits === 'function') {
          const selection = editor.getSelection();
          if (selection) {
            editor.executeEdits('paste', [
              {
                range: selection,
                text: text,
                forceMoveMarkers: true,
              },
            ]);
            setTimeout(() => editor.focus(), 50);
          }
        }
      } catch (e2) {
        console.warn('Fallback paste failed:', e2);
      }
    }
  }, []);

  const handleDelete = useCallback(() => {
    if (activeFileId) {
      handleFileDelete(activeFileId);
    }
  }, [activeFileId, handleFileDelete]);

  const handleRunLegacy = useCallback(() => {
    if (activeFileId) handleRunFile(activeFileId);
  }, [activeFileId, handleRunFile]);

  const commandPalette = useCommandPalette();

  const [manageMenuAnchor, setManageMenuAnchor] = useState<{ x: number; y: number } | null>(null);

  const handleSettings = useCallback(() => {
    void CommandService.execute('workbench.action.openSettings');
  }, []);

  const handleOpenManageMenu = useCallback((anchor: { x: number; y: number }) => {
    setManageMenuAnchor(anchor);
  }, []);

  const exitCollaborationView = useCallback(() => {
    setMainPanelView('editor');
  }, []);

  const handleExplorerIconClick = useCallback(() => {
    setMainPanelView('editor');
  }, []);

  // ===== HANDLE EDITOR MOUNT - updates both refs and state =====
  const handleEditorMount = useCallback((editor: any, monaco: any) => {
    editorRef.current = editor;
    monacoRef.current = monaco;
    setActiveEditorState(editor);
    setActiveMonacoState(monaco);
    if (typeof window !== 'undefined') {
      (window as any).__activeEditor = editor;
      (window as any).monaco = monaco;
    }
    console.log('🔥 Editor mounted in IDEWorkspace!');
  }, []);

  useRegisterCoreCommands({
    toggleSidebar: () => setIsSidebarOpen((prev) => !prev),
    toggleTerminal,
    newTerminal: createNewTerminal,
    exitCollaborationView,
  });
  const openGitSourceControl = useCallback(() => {
    setIsSidebarOpen(true);
    setActiveSidebarTab('source');
  }, []);
  useRegisterGitCommands({
    workspacePath,
    activeFilePath: activeFileInfo?.path || null,
    gitDisabled: isFocusMode,
    openSourceControl: openGitSourceControl,
    onOpenDiff: handleOpenDiff,
    onCloneRepository: handleOpenCloneModal,
  });

  useEffect(() => {
    const hasDirty = openFiles.some((f) => f.isDirty);
    const handler = (e: BeforeUnloadEvent) => {
      if (hasDirty) {
        e.preventDefault();
        e.returnValue = '';
      }
    };
    window.addEventListener('beforeunload', handler);
    return () => window.removeEventListener('beforeunload', handler);
  }, [openFiles]);

  useEffect(() => {
    const api = window.electronAPI;
    if (!api) return;

    const handleShortcut = (action: string) => {
      switch (action) {
        case 'new-file':
          handleNewFile();
          break;
        case 'new-window':
          handleNewWindow();
          break;
        default:
          console.log('Unknown shortcut:', action);
      }
    };

    if (api.onShortcut) {
      const cleanup = api.onShortcut(handleShortcut);
      return () => {
        cleanup?.();
        if (api.removeShortcutListener) {
          api.removeShortcutListener();
        }
      };
    }
  }, [handleNewFile, handleNewWindow]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented) return;
      const target = e.target as HTMLElement;
      if (
        target.tagName === 'INPUT' ||
        target.tagName === 'TEXTAREA' ||
        target.isContentEditable ||
        target.closest('.monaco-editor, .xterm, [role="textbox"]')
      ) {
        return;
      }

      const ctrl = e.ctrlKey || e.metaKey;
      const shift = e.shiftKey;

      if (ctrl && e.key === 's' && !shift) {
        e.preventDefault();
        if (activeFileId) handleSaveFile(activeFileId);
      }
      if (ctrl && shift && e.key === 'S') {
        e.preventDefault();
        handleSaveAll();
      }
      if (ctrl && e.key === 'w' && !shift) {
        e.preventDefault();
        handleCloseEditor();
      }

      if (ctrl && e.key === 'z' && !shift) {
        e.preventDefault();
        handleUndo();
      }
      if (ctrl && e.key === 'y' && !shift) {
        e.preventDefault();
        handleRedo();
      }
      if (ctrl && e.key === 'x' && !shift) {
        e.preventDefault();
        handleCut();
      }
      if (ctrl && e.key === 'c' && !shift) {
        e.preventDefault();
        handleCopy();
      }
      if (ctrl && e.key === 'v' && !shift) {
        e.preventDefault();
        handlePaste();
      }
      if (e.key === 'Delete' || e.key === 'Del') {
        if (activeFileId) handleDelete();
      }

      if (ctrl && e.key === 'b' && !shift) {
        e.preventDefault();
        setIsSidebarOpen(!isSidebarOpen);
      }
      if (ctrl && shift && e.key === 'B') {
        e.preventDefault();
        setIsRightSidebarOpen(!isRightSidebarOpen);
      }
      if (ctrl && e.key === '`' && !shift) {
        e.preventDefault();
        setIsTerminalOpen(!isTerminalOpen);
      }
      if (ctrl && shift && e.key === 'A') {
        e.preventDefault();
        toggleAI();
      }

      if (ctrl && e.key === 'n' && !shift) {
        e.preventDefault();
        handleNewFile();
      }
      if (ctrl && shift && e.key === 'N') {
        e.preventDefault();
        handleNewWindow();
      }
      if (ctrl && shift && e.key === 'W') {
        e.preventDefault();
        handleCloseWindow();
      }

      if (ctrl && shift && e.key === 'C') {
        e.preventDefault();
        handleOpenCloneModal();
      }

      if (ctrl && e.key === 'g' && !shift) {
        e.preventDefault();
        const currentLine = editorStatus.position?.lineNumber || 1;
        const editor = getMonacoEditor();
        
        const activeFile = openFiles.find(f => f.id === activeFileId);
        setCurrentFileName(activeFile?.name);
        
        if (editor) {
          const model = editor.getModel();
          if (model) {
            const lineCount = model.getLineCount();
            setGoToLineTotal(lineCount);
          }
        }
        setGoToLineDefault(currentLine);
        setShowGoToLineModal(true);
      }

      if (e.key === 'F5' && !ctrl && !shift) {
        e.preventDefault();
        handleRun();
      }

      if (shift && e.altKey && e.key === 'F') {
        e.preventDefault();
      }

      if (ctrl && e.key === 'f' && !shift) {
        e.preventDefault();
        handleFind();
      }
      if (ctrl && e.key === 'h' && !shift) {
        e.preventDefault();
        handleReplace();
      }
      if (ctrl && shift && e.key === 'f') {
        e.preventDefault();
        handleFindInFiles();
      }
      if (ctrl && shift && e.key === 'h') {
        e.preventDefault();
        handleReplaceInFilesMenu();
      }
      if (ctrl && e.key === '/' && !shift) {
        e.preventDefault();
        handleToggleLineComment();
      }
      if (shift && e.altKey && e.key === 'a') {
        e.preventDefault();
        handleToggleBlockComment();
      }
      if (shift && e.altKey && e.key === 'c') {
        e.preventDefault();
        handleCopyPath();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    activeFileId,
    openFiles,
    handleSaveFile,
    handleSaveAll,
    handleCloseEditor,
    handleCloseWindow,
    handleUndo,
    handleRedo,
    handleCut,
    handleCopy,
    handlePaste,
    handleDelete,
    handleRun,
    handleGoToLine,
    toggleAI,
    handleNewFile,
    handleNewWindow,
    handleOpenCloneModal,
    handleFind,
    handleReplace,
    handleFindInFiles,
    handleReplaceInFilesMenu,
    handleToggleLineComment,
    handleToggleBlockComment,
    handleCopyPath,
    isSidebarOpen,
    isRightSidebarOpen,
    isTerminalOpen,
    editorStatus.position,
    getMonacoEditor,
  ]);

  const handleFileNavigate = useCallback(
    (path: string) => {
      if (rootTrees.length === 0) return;

      const findFileByPath = (node: FileTreeNode, targetPath: string): FileTreeNode | null => {
        if (node.path === targetPath && node.type === 'file') {
          return node;
        }
        if (node.children) {
          for (const child of node.children) {
            const found = findFileByPath(child, targetPath);
            if (found) return found;
          }
        }
        return null;
      };

      for (const root of rootTrees) {
        const node = findFileByPath(root, path);
        if (node) {
          openFileById(node.id, node.name);
          return;
        }
      }
    },
    [rootTrees, openFileById]
  );

  const handleFolderNavigate = useCallback(
    (path: string) => {
      if (rootTrees.length === 0) return;

      const findFolderByPath = (node: FileTreeNode, targetPath: string): FileTreeNode | null => {
        if (node.path === targetPath && node.type === 'folder') {
          return node;
        }
        if (node.children) {
          for (const child of node.children) {
            const found = findFolderByPath(child, targetPath);
            if (found) return found;
          }
        }
        return null;
      };

      for (const root of rootTrees) {
        const node = findFolderByPath(root, path);
        if (node) {
          setExpandedFolders((prev) => new Set(prev).add(node.id));
          showToast(`Navigated to folder: ${node.name}`, 'info');
          return;
        }
      }
    },
    [rootTrees, showToast]
  );

  const handleSymbolNavigate = useCallback(
    (symbol: BreadcrumbItemType) => {
      showToast(`Navigated to symbol: ${symbol.label}`, 'info');
    },
    [showToast]
  );

  const shouldShowCollaboration = mainPanelView === 'collaboration';

  const handleIndentSizeChange = useCallback(
    (size: number) => {
      setCurrentIndentSize(size);
      showToast(`Indentation changed to ${size} spaces`, 'success');
    },
    [showToast]
  );

  const handleEncodingChange = useCallback(
    (encoding: string) => {
      setCurrentEncoding(encoding);
      showToast(`Encoding changed to ${encoding}`, 'success');
    },
    [showToast]
  );

  const handleEolChange = useCallback(
    (eol: 'LF' | 'CRLF') => {
      setCurrentEol(eol);
      showToast(`Line ending changed to ${eol}`, 'success');
    },
    [showToast]
  );

  const handleLanguageChange = useCallback(
    (lang: string) => {
      setCurrentLanguage(lang);
      showToast(`Language changed to ${lang}`, 'success');
    },
    [showToast]
  );

  const handleColumnSelectionClick = useCallback(() => {
    console.log('📋 Column Selection clicked');
    setIsColumnSelection((prev) => !prev);

    const editor = getMonacoEditor();
    if (editor && typeof editor.updateOptions === 'function') {
      try {
        const current = editor.getOption('columnSelection') || false;
        const newValue = !current;
        editor.updateOptions({ columnSelection: newValue });
        setIsColumnSelection(newValue);
        showToast(`Column Selection Mode: ${newValue ? 'ON' : 'OFF'}`, 'info');
      } catch (e) {
        console.warn('Failed to toggle column selection:', e);
        showToast('Column Selection: Press Alt+Shift+Click', 'info');
      }
    } else {
      showToast('Column Selection: Press Alt+Shift+Click', 'info');
    }
  }, [showToast]);

  const handlePrettierClick = useCallback(async () => {
    const editor = getMonacoEditor();
    const model = editor?.getModel?.();
    const activeFile = openFiles.find((file) => file.id === activeFileId);
    const fileName = activeFile?.name || model?.uri.path.split('/').pop() || 'active document';

    const terminalStore = useTerminalStore.getState();
    setIsTerminalOpen(true);
    setActiveBottomPanel('output');
    terminalStore.setActivePanelTab('output');
    terminalStore.showPanel();
    if (terminalStore.isPanelCollapsed) terminalStore.toggleCollapse();

    const publishOutput = (message: string) => {
      window.dispatchEvent(new CustomEvent('codesync:output-message', { detail: { message } }));
    };

    if (!editor || !model) {
      publishOutput('Prettier could not run: no active editor document.');
      showToast('Prettier: No editor found', 'error');
      return;
    }

    const formatAction = editor.getAction('editor.action.formatDocument');
    if (!formatAction) {
      publishOutput(`Prettier could not run for ${fileName}: formatter is unavailable.`);
      showToast('Prettier: Formatter is unavailable', 'error');
      return;
    }

    publishOutput(`Formatting ${fileName} with Prettier...`);
    try {
      await formatAction.run();
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      publishOutput(`Prettier failed for ${fileName}: ${message}`);
      console.error(`Prettier format failed for ${fileName}:`, error);
      showToast('Prettier: Could not format document', 'error');
    }
  }, [activeFileId, openFiles, showToast]);

  const handleNotificationsClick = useCallback(() => {
    console.log('📋 Notifications clicked');
  }, []);

  const handlePositionClick = useCallback(() => {
    console.log('📋 Position clicked');
    const currentLine = editorStatus.position?.lineNumber || 1;
    const editor = getMonacoEditor();
    
    const activeFile = openFiles.find(f => f.id === activeFileId);
    setCurrentFileName(activeFile?.name);
    
    if (editor) {
      const model = editor.getModel();
      if (model) {
        const lineCount = model.getLineCount();
        setGoToLineTotal(lineCount);
      }
    }
    setGoToLineDefault(currentLine);
    setShowGoToLineModal(true);
  }, [editorStatus.position, getMonacoEditor, openFiles, activeFileId]);

  const handleGoToLineConfirm = useCallback((line: number) => {
    const editor = getMonacoEditor();
    if (editor && typeof editor.setPosition === 'function') {
      const model = editor.getModel();
      if (model) {
        const lineCount = model.getLineCount();
        if (line <= lineCount) {
          editor.setPosition({ lineNumber: line, column: 1 });
          editor.revealLine(line, 1);
          editor.focus();
          setShowGoToLineModal(false);
        }
      }
    }
  }, []);

  const handleLanguageClick = useCallback(() => {
    console.log('📋 Language clicked');
    setShowLanguageModal(true);
  }, []);

  const handleLanguageModalConfirm = useCallback((lang: string) => {
    const editor = getMonacoEditor();
    if (editor && typeof editor.getModel === 'function') {
      const model = editor.getModel();
      if (model && typeof model.setLanguage === 'function') {
        model.setLanguage(lang);
      }
    }

    if (activeFileId) {
      setOpenFiles((prev) =>
        prev.map((f) => (f.id === activeFileId ? { ...f, language: lang } : f))
      );
    }

    setCurrentLanguage(lang);
    showToast(`Language changed to: ${lang}`, 'success');
    setShowLanguageModal(false);
  }, [showToast, activeFileId]);

  const handleIndentClick = useCallback(() => {
    console.log('📋 Indentation clicked');
    setShowIndentModal(true);
  }, []);

  const handleIndentModalConfirm = useCallback((size: number) => {
    const editor = getMonacoEditor();
    if (editor && typeof editor.updateOptions === 'function') {
      editor.updateOptions({
        tabSize: size,
        insertSpaces: true,
        detectIndentation: false,
      });
      setCurrentIndentSize(size);
      showToast(`Indentation changed to ${size} spaces`, 'success');
    }
    setShowIndentModal(false);
  }, [showToast]);

  const handleEolClick = useCallback(() => {
    console.log('📋 EOL clicked');
    setShowEolModal(true);
  }, []);

  const handleEolModalConfirm = useCallback((eol: 'LF' | 'CRLF') => {
    const editor = getMonacoEditor();
    if (editor && typeof editor.getModel === 'function') {
      const model = editor.getModel();
      if (model && typeof model.setEOL === 'function') {
        model.setEOL(eol === 'LF' ? 0 : 1);
        setCurrentEol(eol);
        showToast(`Line ending changed to: ${eol}`, 'success');
      }
    }
    setShowEolModal(false);
  }, [showToast]);

  const handleEncodingClick = useCallback(() => {
    console.log('📋 Encoding clicked');
    setShowEncodingModal(true);
  }, []);

  const handleEncodingModalConfirm = useCallback((encoding: string) => {
    setCurrentEncoding(encoding);
    showToast(`Encoding changed to: ${encoding}`, 'success');
    safeAlert(
      `Encoding changed to ${encoding}. Please save and reopen the file for changes to take effect.`
    );
    setShowEncodingModal(false);
  }, [showToast]);

  const workspaceDisplayName =
    rootTrees.length === 0
      ? null
      : rootTrees.length === 1
        ? rootTrees[0].name
        : `${rootTrees.length} folders (Workspace)`;
  const activeWorkspaceFile = openFiles.find((file) => file.id === activeFileId);
  useEffect(() => {
    setSharedRoomActivePath(null);
  }, [room?.id]);

  useEffect(() => {
    const socket = socketService.getSocket();
    if (!socket) return;
    const onSharedActiveFile = (event: { roomId: string; filePath: string | null }) => {
      if (event.roomId === room?.id) setSharedRoomActivePath(event.filePath);
    };
    socket.on("shared-files:active", onSharedActiveFile);
    return () => {
      socket.off("shared-files:active", onSharedActiveFile);
    };
  }, [isConnected, room?.id]);

  useEffect(() => {
    if (
      !room ||
      !activeWorkspaceFile?.isShared ||
      activeWorkspaceFile.sharedRoomId !== room.id ||
      !activeWorkspaceFile.sharedPath
    ) {
      return;
    }
    const socket = socketService.getSocket();
    if (!socket?.connected) return;
    socket.emit(
      "shared-files:activate",
      { roomId: room.id, filePath: activeWorkspaceFile.sharedPath },
      (response: { success?: boolean; message?: string }) => {
        if (response?.success) return;
        showToast(response?.message || "Could not synchronize the active shared file", "error");
      },
    );
  }, [
    activeWorkspaceFile?.id,
    activeWorkspaceFile?.isShared,
    activeWorkspaceFile?.sharedPath,
    activeWorkspaceFile?.sharedRoomId,
    room?.id,
    showToast,
  ]);
  const activeFileSharedPath = activeWorkspaceFile?.sharedPath ??
    (activeWorkspaceFile?.path && rootTrees[0]?.path &&
    activeWorkspaceFile.path.replace(/\\/g, "/").startsWith(`${rootTrees[0].path.replace(/\\/g, "/")}/`)
      ? `${rootTrees[0].name}/${activeWorkspaceFile.path.replace(/\\/g, "/").slice(rootTrees[0].path.replace(/\\/g, "/").length + 1)}`
      : null);
  const activeFileBreadcrumb =
    activeWorkspaceFile && rootTrees[0] &&
    activeWorkspaceFile.path.startsWith(rootTrees[0].path)
      ? `${rootTrees[0].name}${activeWorkspaceFile.path.slice(rootTrees[0].path.length)}`
      : activeWorkspaceFile?.path;

  const editorContent = (
    <VirtualTabHost
      ref={editorPanelRef}
      openFiles={openFiles}
      activeFileId={activeFileId}
      onSelectTab={setActiveFileId}
      onCloseTab={closeTab}
      onContentChange={handleContentChange}
      onSave={handleSaveFile}
      onReorderTabs={handleReorderTabs}
      onFormattingError={handleFormattingError}
      onFileNavigate={handleFileNavigate}
      onFolderNavigate={handleFolderNavigate}
      onSymbolNavigate={handleSymbolNavigate}
      workspaceName={workspaceDisplayName || 'Workspace'}
      splitDirection={splitDirection}
      onNewFile={handleNewFile}
      onCreateUntitledFile={() => handleNewUntitledFile('', 'plaintext')}
      onOpenFolder={handleOpenFile}
      onAskAI={openAIAssistant}
      onCloneRepository={handleOpenCloneModal}
      onOpenRecentFile={handleOpenRecentFile}
      onRemoveRecentFile={handleRemoveRecentFile}
      recentFiles={recentFiles}
      fileTree={rootTrees}
      onEditorMount={handleEditorMount}
      onOpenSettingsJson={handleOpenSettingsJson}
      onCloseOtherTabs={handleCloseOtherTabs}
      onCloseTabsToRight={handleCloseTabsToRight}
      onCloseSavedTabs={handleCloseSavedTabs}
      onCloseAllTabs={handleCloseAllTabs}
      onTogglePinTab={handleTogglePinTab}
      onSplitRight={handleSplitRight}
      collaborationSession={collaborationSession}
      onAddFileToChat={handleAddFileToChat}
      onFindFileReferences={handleFindFileReferences}
      workspaceRoot={rootTrees.length > 0 ? rootTrees[0].path : undefined}
      onBreakpointsChange={(filePath: string, lines: number[]) => {
        console.log('[Breakpoints]', filePath, lines);
      }}
    />
  );

  const debugRecentFiles = useCallback(() => {
    console.log('📋 Recent Files List:', recentFiles);
    console.log('📋 Recent Files Count:', recentFiles.length);
    recentFiles.forEach((f, i) => {
      console.log(`  ${i+1}. ${f.name} -> ${f.path}`);
    });
  }, [recentFiles]);

  useEffect(() => {
    (window as any).debugRecentFiles = debugRecentFiles;
    return () => {
      delete (window as any).debugRecentFiles;
    };
  }, [debugRecentFiles]);

  // ============================================================
  // DIAGNOSTICS SYSTEM (rewrite of Bug #1-#8, #19, #22, #26, #27)
  // ============================================================
  // Single source of truth: `diagnosticProblems`. Collected directly from
  // Monaco's models/markers — NEVER from matching one active editor's model
  // against openFiles (that was the "No problems found" bug).
  const [diagnosticProblems, setDiagnosticProblems] = useState<DiagnosticProblem[]>([]);

  const collectMonacoDiagnostics = useCallback((): DiagnosticProblem[] => {
    const monaco = getMonacoInstance();
    if (!monaco || !monaco.editor) {
      // Monaco not mounted yet — safe to return empty, no throw (Bug #6).
      return [];
    }

    let models: any[] = [];
    try {
      models = monaco.editor.getModels() || [];
    } catch (e) {
      console.warn('[Diagnostics] Failed to get models:', e);
      return [];
    }

    const problems: DiagnosticProblem[] = [];
    const seen = new Set<string>();

    for (const model of models) {
      // Guard against models Monaco has already disposed (Bug #19).
      try {
        if (typeof model.isDisposed === 'function' && model.isDisposed()) continue;
      } catch {
        continue;
      }

      let markers: any[] = [];
      try {
        markers = monaco.editor.getModelMarkers({ resource: model.uri }) || [];
      } catch (e) {
        continue;
      }
      if (markers.length === 0) continue;

      const modelPath = (model.uri && (model.uri.path || model.uri.toString())) || '';
      const normalizedModelPath = normalizeDiagnosticPath(modelPath);

      // Resolve filePath/fileName against known openFiles (Bug #2, #3).
      const matchedFile = openFilesRef.current.find(
        (f) => f.path && normalizeDiagnosticPath(f.path) === normalizedModelPath
      );

      const filePath = matchedFile ? matchedFile.path : modelPath;
      const fileName = matchedFile
        ? matchedFile.name
        : modelPath.split(/[/\\]/).pop() || modelPath || 'Untitled';

      for (const marker of markers) {
        // Severity mapping (Bug #4): Error/Warning/Info map directly,
        // Hint is folded into 'info' to stay compatible with the existing UI.
        let severity: 'error' | 'warning' | 'info';
        switch (marker.severity) {
          case monaco.MarkerSeverity.Error:
            severity = 'error';
            break;
          case monaco.MarkerSeverity.Warning:
            severity = 'warning';
            break;
          case monaco.MarkerSeverity.Info:
            severity = 'info';
            break;
          case monaco.MarkerSeverity.Hint:
          default:
            severity = 'info';
            break;
        }

        // ===== FIX: preserve the FULL diagnostic range, not just the
        // start position, so click-to-navigate can select/highlight
        // exactly what Monaco's squiggly underline covers. =====
        const line = marker.startLineNumber ?? 1;
        const column = marker.startColumn ?? 1;
        const endLine = marker.endLineNumber ?? line;
        const endColumn = marker.endColumn ?? column + 1;
        const message = marker.message ?? '';

        // Dedupe key (Bug #8) — now includes end position so two markers
        // that share a start but differ in range are never collapsed
        // into one.
        const key = `${normalizedModelPath}:${line}:${column}:${endLine}:${endColumn}:${severity}:${message}`;
        if (seen.has(key)) continue;
        seen.add(key);

        problems.push({
          filePath,
          fileName,
          line,
          column,
          endLine,
          endColumn,
          message,
          severity,
          source: marker.source || (marker as any).owner || undefined,
        });
      }
    }

    // Sort: errors -> warnings -> info, then file path, line, column (Bug #8).
    const severityRank: Record<string, number> = { error: 0, warning: 1, info: 2 };
    problems.sort((a, b) => {
      const sevDiff = severityRank[a.severity] - severityRank[b.severity];
      if (sevDiff !== 0) return sevDiff;
      const pathDiff = a.filePath.localeCompare(b.filePath);
      if (pathDiff !== 0) return pathDiff;
      if (a.line !== b.line) return a.line - b.line;
      return a.column - b.column;
    });

    return problems;
  }, [getMonacoInstance]);

  const refreshDiagnostics = useCallback(() => {
    setDiagnosticProblems(collectMonacoDiagnostics());
  }, [collectMonacoDiagnostics]);

  // Attach/re-attach the marker listener whenever the Monaco instance
  // changes (i.e. on editor mount). Bounded retry while Monaco hasn't
  // loaded yet (Bug #6, #27); proper dispose on cleanup (Bug #5, #26) so
  // we never accumulate duplicate listeners across renders.
  useEffect(() => {
    let disposable: any = null;
    let retryTimer: ReturnType<typeof setTimeout> | null = null;
    let cancelled = false;

    const attach = () => {
      if (cancelled) return;
      const monaco = getMonacoInstance();
      if (monaco && monaco.editor) {
        // Initial collection as soon as Monaco is available (Bug #27).
        refreshDiagnostics();
        try {
          disposable = monaco.editor.onDidChangeMarkers(() => {
            refreshDiagnostics();
          });
        } catch (e) {
          console.warn('[Diagnostics] Failed to subscribe to marker changes:', e);
        }
      } else {
        retryTimer = setTimeout(attach, 300);
      }
    };

    attach();

    return () => {
      cancelled = true;
      if (retryTimer) clearTimeout(retryTimer);
      if (disposable && typeof disposable.dispose === 'function') {
        disposable.dispose();
      }
    };
  }, [activeMonacoState, getMonacoInstance, refreshDiagnostics]);

  // Also refresh when files are opened/closed — this catches the case where
  // Monaco disposes a model on close without necessarily firing
  // onDidChangeMarkers, so stale entries don't linger (Bug #7, #17, #19).
  useEffect(() => {
    refreshDiagnostics();
  }, [openFiles.length, refreshDiagnostics]);

  // Single source of truth for BOTH the Problems panel and the StatusBar
  // counters (Bug #11) — nobody else computes error/warning counts.
  const diagnosticErrorCount = useMemo(
    () => diagnosticProblems.filter((p) => p.severity === 'error').length,
    [diagnosticProblems]
  );
  const diagnosticWarningCount = useMemo(
    () => diagnosticProblems.filter((p) => p.severity === 'warning').length,
    [diagnosticProblems]
  );

  // ===== BUILD ERROR NOTIFICATIONS =====
  // Placed here (after diagnosticProblems is declared and populated) so
  // TypeScript's control-flow / temporal-dead-zone analysis is satisfied —
  // this useEffect reads diagnosticProblems, which must already exist.
  useEffect(() => {
    const errors = diagnosticProblems.filter(p => p.severity === 'error');
    if (errors.length > 0) {
      // Check if there's a new error we haven't notified about
      const lastError = errors[0];
      const key = `${lastError.filePath}:${lastError.line}`;
      if (lastErrorNotifiedRef.current !== key) {
        lastErrorNotifiedRef.current = key;
        notificationService.notifyBuildError(
          lastError.fileName || lastError.filePath.split(/[/\\]/).pop() || 'unknown',
          lastError.message
        );
      }
    } else {
      // Clear the last error when errors are fixed
      lastErrorNotifiedRef.current = '';
    }
  }, [diagnosticProblems]);

  // ============================================================
  // DIAGNOSTIC HIGHLIGHT DECORATION (VS Code-style click highlight)
  // ============================================================
  // Tracks the decoration IDs from the LAST applied highlight, plus the
  // editor instance they were applied to, so they can be cleared/replaced
  // cleanly no matter which tab/editor they're currently sitting on.
  // This is a purely visual, ephemeral overlay: it never touches the
  // source document, and it never touches Monaco's own squiggly-underline
  // marker decorations (those come from monaco.editor.setModelMarkers via
  // language services, a completely separate decoration channel).
  const diagnosticDecorationRef = useRef<string[]>([]);
  const diagnosticDecorationEditorRef = useRef<any>(null);

  const clearDiagnosticDecoration = useCallback(() => {
    const editor = diagnosticDecorationEditorRef.current;
    if (editor && diagnosticDecorationRef.current.length > 0) {
      try {
        if (typeof editor.deltaDecorations === 'function') {
          editor.deltaDecorations(diagnosticDecorationRef.current, []);
        } else {
          const model = typeof editor.getModel === 'function' ? editor.getModel() : null;
          if (model && typeof model.deltaDecorations === 'function') {
            model.deltaDecorations(diagnosticDecorationRef.current, []);
          }
        }
      } catch (e) {
        // Editor/model may already be disposed (tab closed, etc) — safe to ignore.
      }
    }
    diagnosticDecorationRef.current = [];
    diagnosticDecorationEditorRef.current = null;
  }, []);

  // Clear the decoration whenever the active file changes, so a highlight
  // never lingers on a tab the user has navigated away from.
  useEffect(() => {
    clearDiagnosticDecoration();
  }, [activeFileId, clearDiagnosticDecoration]);

  // Clear on unmount too.
  useEffect(() => {
    return () => {
      clearDiagnosticDecoration();
    };
  }, [clearDiagnosticDecoration]);

  const applyDiagnosticDecoration = useCallback(
    (editor: any, monaco: any, problem: DiagnosticProblem) => {
      if (!editor || !monaco || typeof editor.deltaDecorations !== 'function') return;

      const startLine = problem.line;
      const startColumn = problem.column;
      const endLine = problem.endLine ?? problem.line;
      const endColumn = problem.endColumn ?? problem.column + 1;

      // Only one problem is ever highlighted at a time — always clear
      // whatever was there before applying the new one.
      clearDiagnosticDecoration();

      try {
        const decorationClass =
          problem.severity === 'error'
            ? 'diagnostic-highlight-error'
            : problem.severity === 'warning'
              ? 'diagnostic-highlight-warning'
              : 'diagnostic-highlight-info';

        const newIds = editor.deltaDecorations(
          [],
          [
            {
              range: new monaco.Range(startLine, startColumn, endLine, endColumn),
              options: {
                className: decorationClass,
                isWholeLine: false,
                stickiness:
                  monaco.editor?.TrackedRangeStickiness?.NeverGrowsWhenTypingAtEdges ?? 1,
              },
            },
          ]
        );

        diagnosticDecorationRef.current = newIds;
        diagnosticDecorationEditorRef.current = editor;
      } catch (e) {
        console.warn('[Diagnostics] Failed to apply highlight decoration:', e);
      }
    },
    [clearDiagnosticDecoration]
  );

  // ===== HANDLE PROBLEM CLICK - Navigate to file, line, column, SELECT the
  // exact diagnostic range, scroll it into the center, apply a temporary
  // highlight decoration, and focus the editor. Monaco's own squiggly
  // underline markers are never touched. (Bug #13, #14 + VS Code-style
  // click highlighting) =====
  const handleProblemClick = useCallback(
    (filePath: string, line: number, column?: number) => {
      // BottomPanel only forwards (filePath, line, column); look up the
      // matching problem here to recover its end position for the range
      // select/highlight/reveal calls below.
      const normalizedClickTarget = normalizeDiagnosticPath(filePath);
      const matchedProblem = diagnosticProblems.find(
        (p) =>
          normalizeDiagnosticPath(p.filePath) === normalizedClickTarget &&
          p.line === line &&
          (column === undefined || p.column === column)
      );

      const targetColumn = column ?? matchedProblem?.column ?? 1;
      const targetEndLine = matchedProblem?.endLine ?? line;
      const targetEndColumn = matchedProblem?.endColumn ?? targetColumn + 1;

      const normalizedTarget = normalizedClickTarget;

      // Activate the tab if it's already open; otherwise open it (Bug #14,
      // "do not create duplicate tabs").
      const alreadyOpen = openFilesRef.current.find(
        (f) => f.path && normalizeDiagnosticPath(f.path) === normalizedTarget
      );

      if (alreadyOpen) {
        setActiveFileId(alreadyOpen.id);
      } else {
        handleOpenFileByPath(filePath);
      }

      // Wait until the correct model is actually the active editor's model
      // before navigating — bounded retries instead of a single blind
      // setTimeout, so slow file reads / editor mounts don't lose the jump.
      let attempts = 0;
      const maxAttempts = 30;

      const tryNavigate = () => {
        attempts += 1;
        const editor = getEditorInstance();
        const monaco = getMonacoInstance();

        const isTargetActive =
          !!editor &&
          typeof editor.getModel === 'function' &&
          (() => {
            const model = editor.getModel();
            if (!model || !model.uri) return false;
            return normalizeDiagnosticPath(model.uri.path || '') === normalizedTarget;
          })();

        if (isTargetActive && editorPanelRef.current) {
          try {
            // 1 & 2. Select the exact diagnostic range (also positions the
            // cursor at the selection).
            if (typeof editor.setSelection === 'function') {
              editor.setSelection({
                startLineNumber: line,
                startColumn: targetColumn,
                endLineNumber: targetEndLine,
                endColumn: targetEndColumn,
              });
            } else if (typeof editor.setPosition === 'function') {
              editor.setPosition({ lineNumber: line, column: targetColumn });
            }

            // 3. Scroll the range into the center of the editor.
            if (typeof editor.revealRangeInCenter === 'function') {
              editor.revealRangeInCenter({
                startLineNumber: line,
                startColumn: targetColumn,
                endLineNumber: targetEndLine,
                endColumn: targetEndColumn,
              });
            } else if (typeof editorPanelRef.current.goToLine === 'function') {
              editorPanelRef.current.goToLine(line);
            }

            // 4. Apply the temporary, non-destructive highlight decoration.
            // This never touches Monaco's own squiggly diagnostic markers,
            // which remain visible underneath/alongside it.
            const problemForHighlight: DiagnosticProblem =
              matchedProblem ?? {
                filePath,
                fileName: filePath.split(/[/\\]/).pop() || filePath,
                line,
                column: targetColumn,
                endLine: targetEndLine,
                endColumn: targetEndColumn,
                message: '',
                severity: 'info',
              };

            if (monaco) {
              applyDiagnosticDecoration(editor, monaco, problemForHighlight);
            }

            // 5. Focus the editor.
            if (typeof editor.focus === 'function') {
              editor.focus();
            }
          } catch (e) {
            console.warn('[Diagnostics] Failed to select/highlight range:', e);
          }
          return;
        }

        if (attempts < maxAttempts) {
          setTimeout(tryNavigate, 100);
        }
      };

      setTimeout(tryNavigate, 100);
    },
    [
      handleOpenFileByPath,
      getEditorInstance,
      getMonacoInstance,
      diagnosticProblems,
      applyDiagnosticDecoration,
    ]
  );

  const readCodeRadarFile = useCallback((activeFile: OpenFile) => {
    const editor = getEditorInstance();
    const monaco = getMonacoInstance();
    const model = editor && typeof editor.getModel === 'function' ? editor.getModel() : null;
    const content =
      editor && typeof editor.getValue === 'function'
        ? editor.getValue()
        : activeFile.content;
    const lineCount =
      model && typeof model.getLineCount === 'function'
        ? model.getLineCount()
        : content.split(/\r?\n/).length;
    const lineHeight =
      editor && monaco?.editor?.EditorOption && typeof editor.getOption === 'function'
        ? Number(editor.getOption(monaco.editor.EditorOption.lineHeight)) || 20
        : 20;

    return {
      name: activeFile.name,
      path: activeFile.path,
      language: activeFile.language,
      content,
      lineCount,
      lineHeight,
      scrollHeight:
        editor && typeof editor.getScrollHeight === 'function'
          ? Number(editor.getScrollHeight()) || lineCount * lineHeight
          : lineCount * lineHeight,
      contentHeight:
        editor && typeof editor.getContentHeight === 'function'
          ? Number(editor.getContentHeight()) || lineCount * lineHeight
          : lineCount * lineHeight,
      scrollTop:
        0,
    };
  }, [getEditorInstance, getMonacoInstance]);

  const handleOpenCodeRadar = useCallback(() => {
    if (codeRadarFile) return;
    const activeFile = openFilesRef.current.find((file) => file.id === activeFileId);
    if (!activeFile || !activeFileInfo) {
      showToast('Open a code file before starting Code Radar.', 'info');
      return;
    }
    if (isImageFile(activeFile.name) || activeFile.language === 'webview' || activeFile.isWebview) {
      showToast('Code Radar does not support this file type.', 'info');
      return;
    }

    setCodeRadarFile(readCodeRadarFile(activeFile));
    setCodeRadarScanKey((key) => key + 1);
  }, [
    activeFileId,
    activeFileInfo,
    codeRadarFile,
    readCodeRadarFile,
    showToast,
  ]);

  const handleRescanCodeRadar = useCallback(() => {
    const activeFile = openFilesRef.current.find((file) => file.id === activeFileId);
    if (!activeFile) {
      setCodeRadarFile(null);
      return;
    }
    setCodeRadarFile(readCodeRadarFile(activeFile));
    refreshDiagnostics();
    setCodeRadarScanKey((key) => key + 1);
  }, [
    activeFileId,
    readCodeRadarFile,
    refreshDiagnostics,
  ]);

  const handleOpenCodeConnections = useCallback(() => {
    const activeFile = openFilesRef.current.find((file) => file.id === activeFileId);
    if (!activeFile || !activeFileInfo) {
      showToast('Open a source file before starting Code Connections.', 'info');
      return;
    }
    if (isImageFile(activeFile.name) || activeFile.language === 'webview' || activeFile.isWebview) {
      showToast('Code Connections does not support this file type.', 'info');
      return;
    }

    const editor = getEditorInstance();
    const activeContent =
      editor && typeof editor.getValue === 'function' ? editor.getValue() : activeFile.content;
    setCodeConnectionsActiveFile({
      id: activeFile.id,
      name: activeFile.name,
      path: activeFile.path,
      content: activeContent,
      language: activeFile.language,
    });
    setIsCodeConnectionsOpen(true);
  }, [activeFileId, activeFileInfo, getEditorInstance, showToast]);

  const handleOpenApiTraffic = useCallback(() => {
    EditorTabManager.openEditor('apiTraffic');
  }, []);


  const codeConnectionFiles = useMemo<CodeConnectionFile[]>(
    () =>
      openFiles.map((file) => ({
        id: file.id,
        name: file.name,
        path: file.path,
        content:
          file.id === activeFileId && getEditorInstance()?.getValue
            ? getEditorInstance().getValue()
            : file.content,
        language: file.language,
      })),
    [activeFileId, getEditorInstance, openFiles],
  );

  const handleCodeConnectionNavigate = useCallback(
    (filePath: string, line: number, column: number) => {
      const normalizedTarget = normalizeDiagnosticPath(filePath);
      const alreadyOpen = openFilesRef.current.find(
        (file) => normalizeDiagnosticPath(file.path) === normalizedTarget,
      );
      if (alreadyOpen) {
        setActiveFileId(alreadyOpen.id);
      } else {
        handleOpenFileByPath(filePath);
      }

      let attempts = 0;
      const navigate = () => {
        attempts += 1;
        const editor = getEditorInstance();
        const model = editor && typeof editor.getModel === 'function' ? editor.getModel() : null;
        const isTargetActive =
          model?.uri &&
          normalizeDiagnosticPath(model.uri.path || model.uri.toString?.() || '') === normalizedTarget;

        if (isTargetActive && editor) {
          if (typeof editor.setPosition === 'function') {
            editor.setPosition({ lineNumber: line, column });
          }
          if (typeof editor.revealPositionInCenter === 'function') {
            editor.revealPositionInCenter({ lineNumber: line, column });
          }
          if (typeof editor.focus === 'function') editor.focus();
          return;
        }
        if (attempts < 30) window.setTimeout(navigate, 100);
      };
      window.setTimeout(navigate, 100);
    },
    [getEditorInstance, handleOpenFileByPath],
  );

  const codeRadarDiagnostics = useMemo<CodeRadarDiagnostic[]>(() => {
    if (!codeRadarFile) return [];
    const target = normalizeDiagnosticPath(codeRadarFile.path);
    return diagnosticProblems
      .filter((problem) => normalizeDiagnosticPath(problem.filePath) === target)
      .map((problem) => ({
        filePath: problem.filePath,
        fileName: problem.fileName,
        line: problem.line,
        column: problem.column,
        message: problem.message,
        severity: problem.severity,
        source: problem.source,
      }));
  }, [codeRadarFile, diagnosticProblems]);

  return (
    <div className="h-full w-full flex flex-col bg-background text-primary overflow-hidden">
      {pendingKeybinding && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-4 left-1/2 z-[10000] -translate-x-1/2 rounded border border-border bg-card px-3 py-2 text-xs text-primary shadow-lg"
        >
          {pendingKeybinding} — waiting for the next key
        </div>
      )}
      {isNormalWorkspaceVisible && (
      <MenuBar
        editorRef={editorPanelRef}
        isEditorReadOnly={
          Boolean(activeWorkspaceFile?.isShared && collaborationSession?.role === 'viewer')
        }
        onNewFile={handleNewFile}
        onNewFolder={handleNewFolder}
        onOpenFile={handleOpenFile}
        onCloneRepository={handleOpenCloneModal}
        onSave={() => activeFileId && handleSaveFile(activeFileId)}
        onSaveAll={handleSaveAll}
        onUndo={handleUndo}
        
        onRedo={handleRedo}
        onCut={handleCut}
        onCopy={handleCopy}
        onPaste={handlePaste}
        onDelete={handleDelete}
        onCloseFolder={handleCloseFolder}
        onFind={handleFind}
        onReplace={handleReplace}
        onFindInFiles={handleFindInFiles}
        onReplaceInFiles={handleReplaceInFilesMenu}
        onToggleSidebar={() => setIsSidebarOpen(!isSidebarOpen)}
        onToggleTerminal={toggleTerminal}
        onToggleAI={toggleAI}
        isSidebarOpen={isSidebarOpen}
        isTerminalOpen={isTerminalOpen}
        isAIOpen={!isAICollapsed}
        onToggleSourceControl={() => {
          if (isFocusMode) return;
          setIsSidebarOpen(true);
          setActiveSidebarTab('source');
        }}
        onFocusModeChange={handleFocusModeChange}
        onCodeRadar={handleOpenCodeRadar}
        onAIExplain={toggleAI}
        onCodeConnections={handleOpenCodeConnections}
        onApiTraffic={handleOpenApiTraffic}
        isFocusMode={isFocusMode}
        isFocusTransitioning={isFocusTransitioning}
        onToggleRightSidebar={() => setIsRightSidebarOpen(!isRightSidebarOpen)}
        onRun={handleRun}
        onRunWithoutDebugging={handleRun}
        onStopDebugging={handleTerminateTask}
        onNewTerminal={createNewTerminal}
        onSplitTerminal={() => splitTerminal(activeTerminalId || undefined)}
        onNewTerminalWindow={handleNewTerminalWindow}
        onRunTask={handleRunTask}
        onRunBuildTask={handleRunBuildTask}
        onRunActiveFile={handleRunActiveFile}
        onRunSelectedText={handleRunSelectedText}
        onShowRunningTasks={handleShowRunningTasks}
        onRestartRunningTask={handleRestartRunningTask}
        onTerminateTask={handleTerminateTask}
        onConfigureTasks={handleConfigureTasks}
        onConfigureBuildTask={handleConfigureTasks}
        onClearTerminal={() => activeTerminalId && clearTerminal(activeTerminalId)}
        onKillTerminal={() => activeTerminalId && killTerminal(activeTerminalId)}
        onSettings={handleSettings}
        onOpenFileByPath={handleOpenFileByPath}
        onGoToSymbolInWorkspace={handleGoToSymbol}
        onGoToLineInEditor={handleGoToLine}
        openEditorPaths={openFiles.filter((file) => !file.diffPayload).map(({ path, name }) => ({ path, name }))}
        onRunCommandByName={handleRunCommand}
        files={getFileList()}
        recentFiles={recentFiles}
        symbols={getSymbols()}
        commands={getCommands()}
        onNewWindow={handleNewWindow}
        onNewWindowWithProfile={handleNewWindowWithProfile}
        onOpenWorkspaceFromFile={handleOpenWorkspaceFromFile}
        onOpenRecentItem={handleOpenRecentFile}
        onClearRecentlyOpened={handleClearRecentlyOpened}
        onAddFolderToWorkspace={handleAddFolderToWorkspace}
        onSaveWorkspaceAs={handleSaveWorkspaceAs}
        onDuplicateWorkspace={handleDuplicateWorkspace}
        onCloseEditor={handleCloseEditor}
        onCloseAllEditors={handleCloseAllEditors}
        onCloseWindow={handleCloseWindow}
        onExitApp={handleExitApp}
        onToggleSearchPanel={(open, showReplace) => {
          setIsSearchOpen(open);
          if (showReplace) {
            const event = new CustomEvent('toggleSearchPanel', {
              detail: { open: true, showReplace: true }
            });
            window.dispatchEvent(event);
          }
        }}
      />
      )}

      {codeRadarFile && (
        <CodeRadarPanel
          key={`${codeRadarFile.path}:${codeRadarScanKey}`}
          file={codeRadarFile}
          diagnostics={codeRadarDiagnostics}
          onClose={() => setCodeRadarFile(null)}
          onRescan={handleRescanCodeRadar}
          onIssueClick={(diagnostic) =>
            handleProblemClick(diagnostic.filePath, diagnostic.line, diagnostic.column)
          }
        />
      )}
      {isCodeConnectionsOpen && codeConnectionsActiveFile && (
        <CodeConnectionsPanel
          activeFile={codeConnectionsActiveFile}
          files={codeConnectionFiles}
          onClose={() => {
            setIsCodeConnectionsOpen(false);
            setCodeConnectionsActiveFile(null);
          }}
          onNavigate={handleCodeConnectionNavigate}
        />
      )}

      <div
        className="flex-1 flex overflow-hidden min-h-0 min-w-0"
        style={{
          borderBottomLeftRadius: "12px",
          borderBottomRightRadius: "12px",
        }}
      >
        {focusPhase !== 'title' && <Sidebar
          isOpen={isSidebarOpen}
          onToggle={() => setIsSidebarOpen(!isSidebarOpen)}
          isCollaborationPaused={isCollaborationPaused}
          isGitDisabled={isFocusMode}
          onToggleAI={toggleAI}
          isAIOpen={!isAICollapsed}
          onOpenAndroidEmulator={openAndroidPanel}
          onOpenPhysicalDeviceMirroring={() => openAndroidPanel('mirror')}
          fileTree={rootTrees.map(toFileItem)}
          workspaceRootPath={rootTrees.length > 0 ? rootTrees[0].path : workspacePath}
          rootFolderName={workspaceDisplayName}
          selectedFileId={activeFileId ?? undefined}
          onFileSelect={handleFileSelect}
          onFileCreate={handleFileCreate}
          onFolderCreate={handleFolderCreate}
          onFileDelete={handleFileDelete}
          onFileRename={handleFileRename}
          onExplorerClick={handleExplorerIconClick}
          onFileDuplicate={handleFileDuplicate}
          onFileCopy={handleFileCopy}
          onFileCut={handleFileCut}
          onFilePaste={handleFilePaste}
          onFileMove={handleFileMove}
          onRevealInExplorer={handleRevealInExplorer}
          onOpenWithDefaultApp={handleOpenWithDefaultApp}
          onOpenInTerminal={handleOpenInTerminal}
          onCopyPath={handleCopyPathFromExplorer}
          onCopyRelativePath={handleCopyRelativePathFromExplorer}
          onRunFile={handleRunFile}
          onRunAndDebug={handleRun}
          onSelectDebugger={handleSelectDebugger}
          onJsDebugTerminal={handleJavaScriptDebugTerminal}
          onDebugUrl={handleDebugUrl}
          onAddToChat={handleAddToChat}
          onFindReferences={handleFindReferences}
          hasClipboardItem={clipboardItem !== null}
          onOpenFolder={handleOpenFile}
          onCloneRepository={handleOpenCloneModal}
          triggerNewFile={newFileTrigger}
          triggerNewFolder={newFolderTrigger}
          expandedFolders={expandedFolders}
          onToggleFolder={(folderId: string) => {
            setExpandedFolders((prev) => {
              const newSet = new Set(prev);
              if (newSet.has(folderId)) {
                newSet.delete(folderId);
              } else {
                newSet.add(folderId);
              }
              return newSet;
            });
          }}
          onCollaborationClick={handleCollaborationClick}
          onOpenManageMenu={handleOpenManageMenu}
          onOpenExtensions={openExtensions}
          onSearchFileSelect={handleOpenFileByPath}
          searchFiles={getFileList()}
          searchFileTree={rootTrees}
          onSearchClose={handleSearchClose}
          onSearch={handleSearch}
          isSearchOpen={isSearchOpen}
          fileContent={fileContentCache}
          onReplace={handleReplaceInFiles}
          onToggleSearchPanel={(open, showReplace) => {
            setIsSearchOpen(open);
            if (showReplace) {
              const event = new CustomEvent('toggleSearchPanel', {
                detail: { open: true, showReplace: true }
              });
              window.dispatchEvent(event);
            }
          }}
          onOpenNewSearchEditor={handleOpenNewSearchEditor}
          activeFileInfo={activeFileInfo}
          activeEditor={getEditorInstance()}
          activeMonaco={getMonacoInstance()}
          onOpenDiff={handleOpenDiff}
          onOpenFile={handleOpenFileByPath}
          onOpenSharedFile={handleOpenSharedFile}
          activeSharedFilePath={sharedRoomActivePath ?? activeFileSharedPath}
          registerSaveRecorder={registerTimelineSaveRecorder}
          unsavedFileIds={dirtyFileIds}
          openTabs={openFiles.map((f) => ({ id: f.id, name: f.name, path: f.path }))}
          onCloseTab={closeTab}
          onTabChange={setActiveSidebarTab}
          hubContent={
            <HubSidebar 
              activeTab={activeHubTab} 
              onTabChange={setActiveHubTab} 
            />}
        />}

        <div
          className="flex-1 flex flex-col overflow-hidden min-w-0 min-h-0"
          style={{
            height: 'calc(100% - 8px)',
            minHeight: 0,
            margin: '0 0 4px',
          }}
        >
          <div
            className="flex-1 flex overflow-hidden min-h-0"
            style={{
              borderBottomLeftRadius: "12px",
              borderBottomRightRadius: "12px",
            }}
          >
            <div 
              className="flex-1 min-w-[280px] overflow-hidden relative"
              style={{
                backgroundColor: "var(--vsc-editor-background, #1e1e1e)",
                borderRadius: "12px",
                overflow: "hidden",
              }}
            >
              <div 
                className="absolute bottom-0 left-0 right-0 pointer-events-none"
                style={{
                  height: "2px",
                  backgroundColor: "var(--vsc-side-bar-border, #2d2d2d)",
                  borderBottomLeftRadius: "12px",
                  borderBottomRightRadius: "12px",
                  zIndex: 10,
                }}
              />

              {collaborationActive && mainPanelView === 'editor' && (
                <button
                  onClick={showCollaborationPanel}
                  className="absolute top-2 right-4 z-20 px-3 py-1 rounded-md text-[10px] font-medium border border-border hover:border-primary/30 transition-colors"
                  style={{
                    backdropFilter: 'blur(4px)',
                    background: 'rgba(30, 30, 30, 0.6)',
                    color: 'var(--vsc-editor-foreground, #ccc)',
                  }}
                >
                  Back to Collaboration
                </button>
              )}
              
              <div
                className="flex h-full w-full flex-col overflow-hidden"
                style={{
                  borderRadius: "12px",
                }}
              >
                {!isFocusMode && collaborationActive && (
                  <div className="flex h-9 flex-shrink-0 items-center gap-2 border-b border-border bg-card px-3 text-[10px]">
                    <div className="flex min-w-0 flex-1 items-center gap-2">
                      <FileCode2 size={13} className="flex-shrink-0 text-secondary/60" />
                      <span className="max-w-40 truncate font-medium text-primary" title={workspaceDisplayName || room?.name || 'No project'}>
                        {workspaceDisplayName || room?.name || 'No project'}
                      </span>
                      <span className="text-secondary/30">/</span>
                      <span className="min-w-0 truncate text-secondary/60" title={activeFileBreadcrumb || 'No file selected'}>
                        {activeFileBreadcrumb || 'No file selected'}
                      </span>
                      <span className="ml-1 hidden flex-shrink-0 items-center gap-1 text-secondary/40 md:flex" title="Local filesystem project">
                        <Circle size={6} className="fill-current" />
                        Local files
                      </span>
                    </div>
                    <div className="flex flex-shrink-0 items-center gap-1">
                      <div className="mr-1 hidden items-center gap-1 sm:flex" title={participants.filter((participant) => participant.status === 'online').map((participant) => participant.username).join(', ') || 'No participants online'}>
                        {participants.filter((participant) => participant.status === 'online').slice(0, 3).map((participant) => (
                          <span key={participant.id} className="flex h-5 w-5 items-center justify-center rounded-full border border-border bg-[#252526] text-[8px] text-secondary/80" title={participant.username}>
                            {participant.username.slice(0, 1).toUpperCase()}
                          </span>
                        ))}
                        <span className="ml-1 flex items-center gap-1 text-secondary/60">
                          <Users size={12} />
                          {participants.filter((participant) => participant.status === 'online').length}
                        </span>
                      </div>
                      <span className={`mr-1 flex items-center gap-1 ${connectionStatus === 'Connected' ? 'text-emerald-400/80' : connectionStatus === 'Reconnecting' ? 'text-amber-300/80' : 'text-rose-300/80'}`} title={`${connectionStatus}: local edits remain available when disconnected`}>
                        <Circle size={6} className="fill-current" />
                        {connectionStatus}
                      </span>
                      <button
                        onClick={() => void handleOpenFile()}
                        className="flex items-center gap-1 rounded px-2 py-1 text-secondary/70 hover:bg-btn-hover hover:text-primary"
                        title="Open a local project folder"
                      >
                        <FolderOpen size={12} />
                        <span className="hidden lg:inline">Open Project</span>
                      </button>
                      <button
                        onClick={() => {
                          setIsSidebarOpen(true);
                          setActiveSidebarTab('explorer');
                          showToast('Choose a file from Explorer to open it', 'info');
                        }}
                        className="flex items-center gap-1 rounded px-2 py-1 text-secondary/70 hover:bg-btn-hover hover:text-primary"
                        title="Browse project files in Explorer"
                      >
                        <FileCode2 size={12} />
                        <span className="hidden lg:inline">Open File</span>
                      </button>
                      <button
                        onClick={() => activeFileId && void handleSaveFile(activeFileId)}
                        disabled={
                          !activeWorkspaceFile?.isDirty ||
                          (activeWorkspaceFile.isShared && collaborationSession?.role === 'viewer')
                        }
                        className="flex items-center gap-1 rounded px-2 py-1 text-secondary/70 hover:bg-btn-hover hover:text-primary disabled:cursor-default disabled:opacity-40"
                        title={activeWorkspaceFile?.isDirty ? 'Save active file' : 'No unsaved changes'}
                      >
                        <Save size={12} />
                        <span className="hidden lg:inline">{activeWorkspaceFile?.isDirty ? 'Unsaved' : 'Saved'}</span>
                      </button>
                      <button
                        onClick={() => void handleRun()}
                        disabled={!activeWorkspaceFile}
                        className="flex items-center gap-1 rounded border border-border px-2 py-1 text-secondary/70 hover:bg-btn-hover hover:text-primary disabled:cursor-default disabled:opacity-40"
                        title={activeWorkspaceFile ? 'Run the active file using the local IDE runner' : 'Open a runnable file first'}
                      >
                        <Play size={11} />
                        <span className="hidden lg:inline">Run</span>
                      </button>
                    </div>
                  </div>
                )}
                <div className="relative flex-1 min-h-0 overflow-hidden">
                  <LoadingIndicator
                    message={workspaceScanCount > 0
                      ? 'Opening project and scanning folders...'
                      : fileReadCount > 0
                        ? 'Loading file...'
                        : isRestoringSession
                          ? 'Restoring project session...'
                          : ''}
                    status={workspaceScanCount > 0 || fileReadCount > 0 || isRestoringSession ? 'loading' : 'idle'}
                    className="absolute left-2 right-2 top-2 z-30 rounded border border-[var(--vsc-panel-border,#454545)] bg-[var(--vsc-panel-background,#1e1e1e)]/95 shadow-lg"
                  />
                  {collaborationActive && error && (
                    <div className="absolute left-2 right-2 top-2 z-30 flex items-center justify-between gap-2 rounded border border-amber-500/30 bg-[#252526] px-3 py-2 text-[10px] text-amber-200">
                      <span className="truncate">{error}</span>
                      <button onClick={() => void refreshRoom()} className="flex-shrink-0 underline hover:text-white">
                        Retry
                      </button>
                    </div>
                  )}
                  {collaborationActive ? (
                    rootTrees.length > 0 ? (
                      editorContent
                    ) : (
                      <div className="flex h-full flex-col items-center justify-center px-6 text-center">
                        <FileCode2 size={28} className="mb-4 text-secondary/40" />
                        <h2 className="text-sm font-medium text-primary">Start Collaborating</h2>
                        <p className="mt-2 max-w-md text-xs leading-5 text-secondary/60">
                          Open a project folder to start editing with C2X. Project folders are currently local to this device; no shared-project storage is configured for this room.
                        </p>
                        <div className="mt-5 flex flex-wrap justify-center gap-2">
                          <button
                            onClick={() => void handleOpenFile()}
                            className="flex items-center gap-1.5 rounded border border-border bg-card px-3 py-2 text-xs text-primary hover:bg-btn-hover"
                          >
                            <FolderOpen size={13} />
                            Open Project
                          </button>
                          <button
                            onClick={() => void handleOpenWorkspaceFromFile()}
                            className="flex items-center gap-1.5 rounded border border-border px-3 py-2 text-xs text-secondary hover:bg-btn-hover hover:text-primary"
                            title="Open a C2X workspace file and load its local folders"
                          >
                            <FileCode2 size={13} />
                            Open Workspace File
                          </button>
                        </div>
                        <p className="mt-4 max-w-md text-[10px] leading-4 text-secondary/40">
                          To let other members access the same files, use a shared Git repository or wait until room-backed project storage is configured.
                        </p>
                      </div>
                    )
                  ) : shouldShowCollaboration ? (
                    <CollaborationPage />
                  ) : activeSidebarTab === 'hub' ? (
                    <CodeSyncHub activeTab={activeHubTab} />
                  ) : (
                    editorContent
                  )}
                </div>
              </div>
            </div>

            {collaborationActive && (
              <CollaborationSidebar
                isOpen={isRightSidebarOpen}
                onClose={handleCloseCollaboration}
                onRestore={() => {
                  setMainPanelView('collaboration');
                  setIsRightSidebarOpen(true);
                }}
              />
            )}
            {focusPhase !== 'title' && !isFocusMode && hasOpenedAndroidPanel && (
              <AndroidEmulatorPanel
                isOpen={isAndroidPanelOpen}
                initialTab={androidPanelInitialTab}
                workspacePath={workspacePath}
                activeFilePath={openFiles.find((file) => file.id === activeFileId)?.path || null}
                width={androidPanelWidth}
                onClose={() => setIsAndroidPanelOpen(false)}
                onResizeStart={handleAndroidPanelResizeStart}
              />
            )}
          </div>

          {((!isFocusMode && focusPhase !== 'title') || isFocusTerminalOpen) && <div
            className="min-w-0 flex-shrink-0 overflow-hidden"
            style={{ display: isTerminalOpen ? 'block' : 'none', maxHeight: '70vh' }}
          >
            <BottomPanel
              isOpen={isTerminalOpen}
              onClose={() => setIsTerminalOpen(false)}
              problems={diagnosticProblems}
              onProblemClick={handleProblemClick}
              activeTab={activeBottomPanel}
              onTabChange={setActiveBottomPanel}
            />
          </div>}
        </div>

        {!isFocusMode && focusPhase !== 'title' && <AISidebar
          isOpen={!isAICollapsed}
          onToggle={toggleAIFromHeader}
          isGuest={isGuest}
          isCollapsed={isAICollapsed}
          context={{
            fileName: openFiles.find((f) => f.id === activeFileId)?.name ?? '',
            language: openFiles.find((f) => f.id === activeFileId)?.language ?? 'plaintext',
            selectedCode: '',
            fullContent: openFiles.find((f) => f.id === activeFileId)?.content ?? '',
          }}
        />}

        <GuestModal
          isOpen={guestModalOpen}
          onClose={() => setGuestModalOpen(false)}
          featureName={restrictedFeature}
        />
      </div>

      {!isFocusMode && focusPhase !== 'title' && <StatusBar
        branchName={gitStatus?.isRepository ? gitStatus.branch : undefined}
        incomingCount={gitStatus?.incoming || 0}
        outgoingCount={gitStatus?.outgoing || 0}
        changesCount={gitStatus?.changesCount || 0}
        onBranchClick={() => {
          setIsSidebarOpen(true);
          setActiveSidebarTab('source');
        }}
        errors={diagnosticErrorCount}
        warnings={diagnosticWarningCount}
        position={editorStatus.position}
        indentSize={currentIndentSize}
        encoding={currentEncoding}
        eol={currentEol}
        language={currentLanguage}
        isInRoom={isInRoom}
        isConnected={isConnected}
        onGoLiveClick={handleGoLive}
        onProblemsClick={() => {
          setIsTerminalOpen(true);
          setActiveBottomPanel('problems');
        }}
        isColumnSelection={isColumnSelection}
        onColumnSelectionClick={handleColumnSelectionClick}
        isPrettierEnabled={isPrettierEnabled}
        onPrettierClick={handlePrettierClick}
        onNotificationsClick={handleNotificationsClick}
        onPositionClick={handlePositionClick}
        onLanguageClick={handleLanguageClick}
        onIndentClick={handleIndentClick}
        onEolClick={handleEolClick}
        onEncodingClick={handleEncodingClick}
        onIndentSizeChange={handleIndentSizeChange}
        onLanguageChange={handleLanguageChange}
        onEolChange={handleEolChange}
        onEncodingChange={handleEncodingChange}
        goLiveText="Go Live"
      />}

      {isFocusMode && (
        <button
          ref={focusExitButtonRef}
          type="button"
          onClick={() => handleFocusModeChange(false)}
          className="fixed right-4 top-11 z-[70] flex h-7 items-center gap-1.5 rounded border border-border bg-card/95 px-2.5 text-[10px] text-secondary transition-colors hover:bg-btn-hover hover:text-primary"
          title="Exit Focus Mode (Escape)"
          aria-label="Exit Focus Mode"
        >
          <Minimize2 size={12} />
          Exit Focus
        </button>
      )}

      {isFocusMode && isInRoom && (
        <div className="fixed right-4 top-[4.75rem] z-[70] rounded border border-border bg-card/90 px-2 py-1 text-[10px] text-secondary">
          Collaboration paused
        </div>
      )}

      {focusPhase === 'expanding' && (
        <div
          className="c2x-focus-reveal"
          style={
            {
              '--focus-origin-x': `${focusEntryOrigin.x}px`,
              '--focus-origin-y': `${focusEntryOrigin.y}px`,
            } as React.CSSProperties
          }
          onAnimationEnd={(event) => {
            if (event.animationName === 'c2x-focus-expand') {
              setFocusPhase('title');
            }
          }}
          aria-hidden="true"
        />
      )}

      {isFocusEntryTransition && (
        <div
          className="c2x-focus-title"
          aria-live="polite"
        >
          <div
            className={`c2x-focus-title-content ${
              focusPhase === 'title-fade-out' ? 'c2x-focus-title-content-fade-out' : ''
            }`}
            onAnimationEnd={(event) => {
              if (event.animationName === 'c2x-focus-title-hold') {
                setFocusPhase('title-fade-out');
              } else if (event.animationName === 'c2x-focus-title-fade-out') {
                setFocusPhase('workspace');
              }
            }}
          >
            <div className="text-sm font-semibold tracking-[0.28em] text-primary">FOCUS MODE</div>
            <div className="mt-2 text-xs text-secondary">Distractions off. Let's build.</div>
          </div>
        </div>
      )}

      {focusPhase === 'exiting' && (
        <div
          className="c2x-focus-reveal c2x-focus-reveal-exit"
          style={
            {
              '--focus-origin-x': `${focusTransitionOrigin.x}px`,
              '--focus-origin-y': `${focusTransitionOrigin.y}px`,
            } as React.CSSProperties
          }
          aria-hidden="true"
        />
      )}

      <ToastContainer toasts={toasts} onDismiss={dismissToast} />

      {notification && (
        <NotificationToast
          message={notification.message}
          type={notification.type}
          onClose={() => setNotification(null)}
        />
      )}

      <CommandPalette isOpen={commandPalette.isOpen} onClose={commandPalette.close} />

      <ThemePickers />

      {manageMenuAnchor && (
        <ManageMenu
          x={manageMenuAnchor.x}
          y={manageMenuAnchor.y}
          onClose={() => setManageMenuAnchor(null)}
          onOpenCommandPalette={commandPalette.open}
        />
      )}

      <NewFileTypeModal
        isOpen={showNewFileModal}
        onClose={() => setShowNewFileModal(false)}
        onSelect={handleSelectNewFileType}
      />

      <CloneRepositoryModal
        isOpen={showCloneModal}
        onClose={() => setShowCloneModal(false)}
        onClone={handleCloneRepository}
        initialRepoUrl={initialCloneUrl}
        isCloning={isCloning}
        cloneError={cloneError}
        cloneProgress={cloneProgress}
      />

      <IndentSizeModal
        isOpen={showIndentModal}
        currentSize={currentIndentSize}
        onClose={() => setShowIndentModal(false)}
        onConfirm={handleIndentModalConfirm}
      />

      <LanguageModal
        isOpen={showLanguageModal}
        currentLanguage={currentLanguage}
        onClose={() => setShowLanguageModal(false)}
        onConfirm={handleLanguageModalConfirm}
      />

      <EncodingModal
        isOpen={showEncodingModal}
        currentEncoding={currentEncoding}
        onClose={() => setShowEncodingModal(false)}
        onConfirm={handleEncodingModalConfirm}
      />

      <EolModal
        isOpen={showEolModal}
        currentEol={currentEol}
        onClose={() => setShowEolModal(false)}
        onConfirm={handleEolModalConfirm}
      />

      <GoToLineModal
        isOpen={showGoToLineModal}
        onClose={() => setShowGoToLineModal(false)}
        onGoToLine={handleGoToLineConfirm}
        maxLine={goToLineTotal}
        currentFile={currentFileName}
      />
    </div>
  );
};

export default IDEWorkspace;