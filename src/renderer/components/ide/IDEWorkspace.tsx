// src/renderer/components/ide/IDEWorkspace.tsx

import React, { useCallback, useEffect, useState, useRef, useMemo } from 'react';
import { useAuth } from '../AuthContext';
import Sidebar, { type SidebarTab } from './Sidebar';
import MenuBar from './MenuBar';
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
import { SettingsStore } from '../../modules/settings';
import {
  getParserDescriptor,
  resolveSupportedLanguage,
} from '../../modules/prettier-formatter/utils/languageParserMap';
import { BreadcrumbItem as BreadcrumbItemType } from '../../modules/breadcrumb/types';
import CollaborationPage from '../../modules/team-collaboration/components/CollaborationPage';
import CollaborationSidebar from '../../modules/team-collaboration/components/CollaborationSidebar';
import { useCollaboration } from '../../modules/team-collaboration';
import NotificationToast from '../../modules/team-collaboration/components/NotificationToast';
import CommandPalette from './CommandPalette/CommandPalette';
import { useCommandPalette } from './CommandPalette/useCommandPalette';
import ManageMenu from './ManageMenu/ManageMenu';
import EditorRequestToast from './EditorManager/EditorRequestToast';
import { useRegisterCoreCommands } from '../../services/useRegisterCoreCommands';
import { useKeyboardShortcutManager } from '../../services/useKeyboardShortcutManager';
import { CommandService } from '../../services/CommandService';
import { ThemePickers } from '../../modules/theme-manager';
import { SplitViewManager, SplitDirection } from './EditorManager/SplitViewManager';
import NewFileTypeModal, { type NewFileTypeOption } from './NewFileTypeModal';
import CloneRepositoryModal from './CloneRepositoryModal';
import { EditorTabManager } from './EditorManager/EditorTabManager';
import BreakpointUI from './BreakpointUI';
import BreakpointManager from './BreakpointManager';
import { X, Bug } from 'lucide-react';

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
  const { isGuest } = useAuth();
  const { isInRoom, isConnected, error, leaveRoom } = useCollaboration();

  // ===== WORKSPACE AND TERMINAL STORE =====
  const { setWorkspace, workspacePath, clearWorkspace } = useWorkspaceStore();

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
  const [isTerminalOpen, setIsTerminalOpen] = useState(true);

  // ===== MAIN-PANEL VIEW STATE =====
  const [mainPanelView, setMainPanelView] = useState<'editor' | 'collaboration'>('editor');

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

  const [isAICollapsed, setIsAICollapsed] = useState(false);

  // ===== MULTI-ROOT WORKSPACE STATE =====
  const [rootTrees, setRootTrees] = useState<FileTreeNode[]>([]);
  const [currentWorkspaceFilePath, setCurrentWorkspaceFilePath] = useState<string | null>(null);

  const [openFiles, setOpenFiles] = useState<OpenFile[]>([]);
  const [activeFileId, setActiveFileId] = useState<string | null>(null);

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
  const [isCloning, setIsCloning] = useState(false);
  const [cloneError, setCloneError] = useState<string | null>(null);
  const [cloneProgress, setCloneProgress] = useState<string>('');

  // ===== State for recent files =====
  const [recentFiles, setRecentFiles] = useState<RecentFile[]>([]);
  const [recentFilesLoaded, setRecentFilesLoaded] = useState(false);

  // ===== State for Status Bar features =====
  const [isColumnSelection, setIsColumnSelection] = useState(false);
  const [isPrettierEnabled, setIsPrettierEnabled] = useState(true);
  const [notificationCount, setNotificationCount] = useState(0);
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
  const showToast = useCallback((message: string, type: ToastData['type'] = 'info') => {
    const id = ++toastIdRef.current;
    setToasts((prev) => [...prev, { id, message, type }]);
  }, []);

  const dismissToast = useCallback((id: number) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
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
      const imageResult = await api.readImage(filePath);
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
  try {
    textResult = await api.readFile(filePath);
  } catch (err) {
    console.error('readFile threw:', err);
    showToast(`Error reading ${fileName}: ${err}`, 'error');
    return;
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
[rootTrees, openFiles, showToast]
);
  

  // ============================================================
  // 3. OPEN FILE BY PATH - depends on rootTrees, openFileById
  // ============================================================
  function normalizePath(p: string): string {
  return p.replace(/\\/g, '/').toLowerCase();
}

const handleOpenFileByPath = useCallback(
  (filePath: string) => {
    if (rootTrees.length === 0) return;
    const target = normalizePath(filePath);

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
  [rootTrees, openFileById, showToast]
);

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

  // ===== OPEN SETTINGS AS NORMAL FILE =====
  const handleOpenSettings = useCallback(() => {
    const existing = openFiles.find(f => f.language === "settings" && f.name === "Settings");
    if (existing) {
      setActiveFileId(existing.id);
      return;
    }
    const settingsFile: OpenFile = {
      id: `settings-editor-${Date.now()}`,
      path: "Settings",
      name: "Settings",
      language: "settings",
      content: "",
      isDirty: false,
    };
    setOpenFiles((prev) => [...prev, settingsFile]);
    setActiveFileId(settingsFile.id);
    showToast('Opened Settings', 'success');
  }, [openFiles, showToast]);

  // ===== OPEN PROFILES AS NORMAL FILE =====
  const handleOpenProfiles = useCallback(() => {
    const existing = openFiles.find(f => f.language === "profiles" && f.name === "Profiles");
    if (existing) {
      setActiveFileId(existing.id);
      return;
    }

    const profilesFile: OpenFile = {
      id: `profiles-editor-${Date.now()}`,
      path: "Profiles",
      name: "Profiles",
      language: "profiles",
      content: "",
      isDirty: false,
    };

    setOpenFiles((prev) => [...prev, profilesFile]);
    setActiveFileId(profilesFile.id);
    showToast('Opened Profiles', 'success');
  }, [openFiles, showToast]);

  // ===== OPEN KEYBOARD SHORTCUTS AS NORMAL FILE =====
  const handleOpenKeyboardShortcuts = useCallback(() => {
    const existing = openFiles.find(f => f.language === "keyboard-shortcuts" && f.name === "Keyboard Shortcuts");
    if (existing) {
      setActiveFileId(existing.id);
      return;
    }

    const shortcutsFile: OpenFile = {
      id: `keyboard-shortcuts-editor-${Date.now()}`,
      path: "Keyboard Shortcuts",
      name: "Keyboard Shortcuts",
      language: "keyboard-shortcuts",
      content: "",
      isDirty: false,
    };

    setOpenFiles((prev) => [...prev, shortcutsFile]);
    setActiveFileId(shortcutsFile.id);
    showToast('Opened Keyboard Shortcuts', 'success');
  }, [openFiles, showToast]);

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

  // ===== HANDLE EDITOR TAB MANAGER REQUESTS =====
  useEffect(() => {
    const unsubscribe = EditorTabManager.subscribe((request) => {
      if (request.pageId === 'settings') {
        handleOpenSettings();
      } else if (request.pageId === 'settings.json') {
        handleOpenSettingsJson();
      } else if (request.pageId === 'profiles') {
        handleOpenProfiles();
      } else if (request.pageId === 'keyboardShortcuts') {
        handleOpenKeyboardShortcuts();
      }
    });
    
    return unsubscribe;
  }, [handleOpenSettings, handleOpenSettingsJson, handleOpenProfiles, handleOpenKeyboardShortcuts]);

  const handleFormattingError = useCallback(
    (_filePath: string, message: string) => {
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

  const toggleTerminal = useCallback(() => setIsTerminalOpen((prev) => !prev), []);

  const handleCollaborationClick = useCallback(() => {
    setMainPanelView('collaboration');
    setIsRightSidebarOpen(true);
  }, []);

  useRegisterCoreCommands({
    toggleSidebar: () => setIsSidebarOpen((open) => !open),
    toggleTerminal,
    exitCollaborationView: () => setMainPanelView('editor'),
  });
  useKeyboardShortcutManager();

  const handleCloseCollaboration = useCallback(() => {
    if (isInRoom) {
      leaveRoom();
    }
    setMainPanelView('editor');
    setIsRightSidebarOpen(false);
  }, [isInRoom, leaveRoom]);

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

            const filesToOpen: FileTreeNode[] = [];
            const restoredIds = new Set<string>();

            for (const editor of session.openEditors) {
              if (restoredIds.has(editor.id)) continue;
              restoredIds.add(editor.id);

              if (editor.isUntitled) continue;

              let foundNode: FileTreeNode | null = null;
              for (const root of rootTrees.length > 0 ? rootTrees : [result.tree]) {
                if (root) {
                  const node = findNodeInTree(root, editor.path);
                  if (node) {
                    foundNode = node;
                    break;
                  }
                }
              }

              if (foundNode) {
                filesToOpen.push(foundNode);
              }
            }

            for (const node of filesToOpen) {
              const alreadyOpen = openFiles.some(f => f.id === node.id);
              if (!alreadyOpen) {
                try {
                  if (!isImageFile(node.name)) {
                    const readResult = await api.readFile(node.path);
                    if (readResult.success) {
                      const newFile: OpenFile = {
                        id: node.id,
                        path: node.path,
                        name: node.name,
                        language: languageFromFileName(node.name),
                        content: readResult.content || '',
                        isDirty: false,
                      };
                      setOpenFiles((prev) => {
                        if (prev.some(f => f.id === node.id)) return prev;
                        return [...prev, newFile];
                      });
                    }
                  } else {
                    try {
                      const imageResult = await api.readImage(node.path);
                      if (imageResult.success && imageResult.data) {
                        const newFile: OpenFile = {
                          id: node.id,
                          path: node.path,
                          name: node.name,
                          language: 'image',
                          content: imageResult.data,
                          isDirty: false,
                          isImage: true,
                          imageSrc: imageResult.data,
                          imageMimeType: imageResult.mimeType,
                          imageSize: imageResult.size || 0,
                        };
                        setOpenFiles((prev) => {
                          if (prev.some(f => f.id === node.id)) return prev;
                          return [...prev, newFile];
                        });
                      }
                    } catch (imgErr) {
                      console.error(`[Session] Failed to open image:`, imgErr);
                    }
                  }
                } catch (err) {
                  console.error(`[Session] Failed to open ${node.path}:`, err);
                }
              }
            }

            if (session.activeEditorId) {
              const activeExists = filesToOpen.some(node => node.id === session.activeEditorId);
              if (activeExists) {
                setActiveFileId(session.activeEditorId);
              } else if (filesToOpen.length > 0) {
                setActiveFileId(filesToOpen[0].id);
              }
            } else if (filesToOpen.length > 0) {
              setActiveFileId(filesToOpen[0].id);
            }

            if (filesToOpen.length > 0) {
              showToast(`Restored ${filesToOpen.length} editor${filesToOpen.length > 1 ? 's' : ''}`, 'info');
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
    const api = window.electronAPI;
    if (!api) return;
    try {
      console.log('Loading recent files...');
      const files = await api.getRecentFiles();
      console.log('Recent files loaded:', files);
      setRecentFiles(files || []);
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
      const result = await api.readTree(folderPath);
      if (result.success && result.tree) {
        const newTree = result.tree;
        console.log('📂 Tree loaded successfully:', newTree.name);
        
        if (!options.addToWorkspace) {
          setWorkspace(folderPath);
          console.log('[IDEWorkspace] Workspace set to:', folderPath);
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
        await loadRecentFiles();
        showToast(`Opened folder: ${newTree.name}`, 'success');
        
        // ===== ADD NOTIFICATION =====
        notificationService.notifyProjectOpened(newTree.name);
      } else {
        console.error('Failed to read folder:', result.error);
        showToast(result.error ?? 'Failed to open folder', 'error');
      }
    },
    [loadRecentFiles, showToast, setWorkspace]
  );

  const refreshTrees = useCallback(async () => {
    const api = window.electronAPI;
    if (!api || rootTrees.length === 0) return;
    const results = await Promise.all(rootTrees.map((r) => api.readTree(r.path)));
    setRootTrees((prev) =>
      results.map((res, i) => (res.success && res.tree ? res.tree : prev[i]))
    );
  }, [rootTrees]);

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
          const result = await api.readTree(path);
          if (result.success && result.tree) {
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

  const handleOpenCloneModal = useCallback(() => {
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
    [showToast, loadRecentFiles]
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
    for (const folder of folders) {
      await loadTree(folder.path, { addToWorkspace: true });
    }
    setCurrentWorkspaceFilePath(filePath);
    showToast(`Opened workspace: ${filePath.split(/[/\\]/).pop()}`, 'success');
  }, [loadTree, showToast]);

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
    
    if (rootTrees.length - 1 === 1) {
      const remainingRoot = rootTrees.filter((_, i) => i !== index);
      setWorkspace(remainingRoot[0].path);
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
}, [rootTrees, openFiles, activeFileId, showToast, clearWorkspace, setWorkspace]);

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

  const handleRun = useCallback(async () => {
    console.log('[IDEWorkspace] Run button clicked - Smart Run System');

    setIsTerminalOpen(true);
    try {
      const session = await runCurrentFile();

      if (!session) {
        showToast('No runnable configuration found', 'info');
      } else {
        showToast(`Running: ${session.name}`, 'success');
      }
    } catch (error) {
      console.error('[IDEWorkspace] Run failed:', error);
      showToast(error instanceof Error ? error.message : 'Unable to start the project', 'error');
    }
  }, [runCurrentFile, setIsTerminalOpen, showToast]);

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
      showToast('Select code in the editor first', 'info');
      return;
    }
    const selectedText = model.getValueInRange(selection).trim();
    if (!selectedText) return;
    const language = model.getLanguageId?.() || '';
    const command = language.includes('python') ? `python -c "${selectedText.replace(/"/g, '\\"').replace(/\r?\n/g, '; ')}"` : `node -e "${selectedText.replace(/"/g, '\\"').replace(/\r?\n/g, '; ')}"`;
    await runInTerminal(command);
  }, [runInTerminal, showToast]);

  const handleSelectDebugger = useCallback(async (debuggerId: string) => {
    if (debuggerId === 'node' || debuggerId === 'python') {
      await handleRun();
      return;
    }
    if (debuggerId === 'chrome' || debuggerId === 'edge' || debuggerId === 'browser') {
      if (activeFileInfo?.name.toLowerCase() === 'index.html') {
        window.dispatchEvent(new CustomEvent('openLiveServer', { detail: { path: activeFileInfo.path } }));
      } else {
        showToast('Open index.html to debug a web app', 'info');
      }
      return;
    }
    showToast(`${debuggerId} debugger is not configured in this workspace`, 'info');
  }, [activeFileInfo, handleRun, showToast]);

  const handleJavaScriptDebugTerminal = useCallback(async () => {
    await runInTerminal('node --inspect');
    showToast('JavaScript Debug Terminal started', 'success');
  }, [runInTerminal, showToast]);

  const handleDebugUrl = useCallback((url: string) => {
    window.dispatchEvent(new CustomEvent('openLocalhostPreview', { detail: { url } }));
  }, []);

  const handleShowRunningTasks = useCallback(() => {
    const running = terminals.filter((terminal) => terminal.status === 'running').length;
    setIsTerminalOpen(true);
    showToast(`${running} running terminal task${running === 1 ? '' : 's'}`, 'info');
  }, [setIsTerminalOpen, showToast, terminals]);

  const handleRestartRunningTask = useCallback(async () => {
    stopRun();
    await handleRun();
  }, [handleRun, stopRun]);

  const handleTerminateTask = useCallback(() => {
    stopRun();
    showToast('Running task terminated', 'info');
  }, [showToast, stopRun]);

  const handleNewTerminalWindow = useCallback(() => {
    window.electronAPI?.openNewWindow?.(workspacePath || null);
  }, [workspacePath]);

  const handleConfigureTasks = useCallback(() => {
    showToast('Task configuration uses package.json scripts and project files', 'info');
  }, [showToast]);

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

    window.addEventListener('codesync-navigate', handleNavigate as EventListener);
    window.addEventListener('codesync-hub-navigate', handleHubNavigate as EventListener);
    window.addEventListener('codesync-open-file', handleOpenFileEvent as EventListener);
    window.addEventListener('codesync-open-diff', handleOpenDiffEvent as EventListener);
    return () => {
      window.removeEventListener('codesync-navigate', handleNavigate as EventListener);
      window.removeEventListener('codesync-hub-navigate', handleHubNavigate as EventListener);
      window.removeEventListener('codesync-open-file', handleOpenFileEvent as EventListener);
      window.removeEventListener('codesync-open-diff', handleOpenDiffEvent as EventListener);
    };
  }, [handleOpenFileByPath, handleOpenDiff]);

  // Listen for toast events from CodeSync Hub
  useEffect(() => {
    const handleShowToast = (event: CustomEvent) => {
      const { message, type } = event.detail;
      showToast(message, type);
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
      if (!file || !api) return;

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
    [openFiles, rootTrees, refreshTrees, showToast]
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

  const handleReorderTabs = useCallback((fromIndex: number, toIndex: number) => {
    setOpenFiles((prev) => {
      if (fromIndex < 0 || toIndex < 0 || fromIndex >= prev.length || toIndex >= prev.length) {
        return prev;
      }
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
      const id = `untitled-${Date.now()}`;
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

  const handleGoToSymbol = useCallback(
    (symbol: string) => {
      showToast(`Navigating to symbol: ${symbol}`, 'info');
    },
    [showToast]
  );

  const handleGoToLine = useCallback(
    (line: number) => {
      showToast(`Navigating to line: ${line}`, 'info');
    },
    [showToast]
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

  const getSymbols = useCallback(() => {
    const allSymbols = [
      { name: 'IDEWorkspace', type: 'component', file: 'ide/IDEWorkspace.tsx' },
      { name: 'MenuBar', type: 'component', file: 'ide/MenuBar.tsx' },
      { name: 'EditorPanel', type: 'component', file: 'ide/EditorPanel.tsx' },
      { name: 'Sidebar', type: 'component', file: 'ide/Sidebar.tsx' },
      { name: 'FileExplorer', type: 'component', file: 'ide/FileExplorer.tsx' },
      { name: 'handleSaveFile', type: 'function', file: 'ide/IDEWorkspace.tsx' },
      { name: 'handleContentChange', type: 'function', file: 'ide/IDEWorkspace.tsx' },
      { name: 'handleFileSelect', type: 'function', file: 'ide/IDEWorkspace.tsx' },
      { name: 'handleFileDelete', type: 'function', file: 'ide/IDEWorkspace.tsx' },
      { name: 'handleFileRename', type: 'function', file: 'ide/IDEWorkspace.tsx' },
      { name: 'renderFileTree', type: 'function', file: 'ide/FileExplorer.tsx' },
      { name: 'toggleFolder', type: 'function', file: 'ide/FileExplorer.tsx' },
      { name: 'findPathById', type: 'function', file: 'ide/IDEWorkspace.tsx' },
      { name: 'findNodeById', type: 'function', file: 'ide/IDEWorkspace.tsx' },
      { name: 'toFileItem', type: 'function', file: 'ide/IDEWorkspace.tsx' },
    ];

    return allSymbols;
  }, []);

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
    exitCollaborationView,
  });
  useKeyboardShortcutManager();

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
      const target = e.target as HTMLElement;
      if (
        target.tagName === 'INPUT' ||
        target.tagName === 'TEXTAREA' ||
        target.closest('.monaco-editor')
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

  const handlePrettierClick = useCallback(() => {
    console.log('📋 Prettier clicked');
    const editor = getMonacoEditor();
    if (editor && typeof editor.trigger === 'function') {
      try {
        editor.trigger('keyboard', 'editor.action.formatDocument', null);
        showToast('Formatting document with Prettier...', 'info');
      } catch (e) {
        console.warn('Prettier format failed:', e);
        showToast('Prettier: Could not format document', 'error');
      }
    } else {
      showToast('Prettier: No editor found', 'error');
    }
  }, [showToast]);

  const handleNotificationsClick = useCallback(() => {
    console.log('📋 Notifications clicked');
    setNotificationCount(0);
    showToast('No new notifications', 'info');
  }, [showToast]);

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

  return (
    <div className="h-full w-full flex flex-col bg-background text-primary overflow-hidden">
      <MenuBar
        editorRef={editorPanelRef}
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
        onToggleRightSidebar={() => setIsRightSidebarOpen(!isRightSidebarOpen)}
        onRun={handleRun}
        onRunWithoutDebugging={handleRun}
        onStopDebugging={handleTerminateTask}
        onNewTerminal={() => addTerminal(undefined, workspacePath || undefined)}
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

      <div className="flex-1 flex overflow-hidden min-h-0">
        <Sidebar
          isOpen={isSidebarOpen}
          onToggle={() => setIsSidebarOpen(!isSidebarOpen)}
          onToggleAI={toggleAI}
          isAIOpen={!isAICollapsed}
          fileTree={rootTrees.map(toFileItem)}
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
          registerSaveRecorder={registerTimelineSaveRecorder}
          unsavedFileIds={dirtyFileIds}
          openTabs={openFiles.map((f) => ({ id: f.id, name: f.name, path: f.path }))}
          onCloseTab={closeTab}
          onTabChange={setActiveSidebarTab}
          hubContent={
            <HubSidebar 
              activeTab={activeHubTab} 
              onTabChange={setActiveHubTab} 
            />
          }
        />

        <div
          className="flex-1 flex flex-col overflow-hidden min-w-0 min-h-0"
          style={{
            height: 'calc(100% - 8px)',
            minHeight: 0,
            margin: '0 0 4px',
          }}
        >
          <div className="flex-1 flex overflow-hidden min-h-0">
            <div 
              className="flex-1 overflow-hidden relative"
              style={{
                backgroundColor: "var(--vsc-editor-background, #1e1e1e)",
                borderBottomLeftRadius: "12px",
                borderBottomRightRadius: "12px",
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

              {isInRoom && mainPanelView === 'editor' && (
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
                className="h-full w-full overflow-hidden"
                style={{
                  borderBottomLeftRadius: "1px",
                  borderBottomRightRadius: "1px",
                }}
              >
                {shouldShowCollaboration ? (
                  <CollaborationPage />
                ) : activeSidebarTab === 'hub' ? (
                  <CodeSyncHub activeTab={activeHubTab} />
                ) : (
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
                    onOpenFolder={handleOpenFile}
                    onAskAI={openAIAssistant}
                    onCloneRepository={handleOpenCloneModal}
                    onOpenRecentFile={handleOpenRecentFile}
                    onRemoveRecentFile={handleRemoveRecentFile}
                    recentFiles={recentFiles}
                    fileTree={rootTrees}
                    onEditorMount={handleEditorMount}
                    onOpenSettings={handleOpenSettings}
                    onOpenSettingsJson={handleOpenSettingsJson}
                    onOpenProfiles={handleOpenProfiles}
                    onOpenKeyboardShortcuts={handleOpenKeyboardShortcuts}
                    onCloseOtherTabs={handleCloseOtherTabs}
                    onCloseTabsToRight={handleCloseTabsToRight}
                    onCloseSavedTabs={handleCloseSavedTabs}
                    onCloseAllTabs={handleCloseAllTabs}
                    onTogglePinTab={handleTogglePinTab}
                    onSplitRight={handleSplitRight}
                    onAddFileToChat={handleAddFileToChat}
                    onFindFileReferences={handleFindFileReferences}
                    workspaceRoot={rootTrees.length > 0 ? rootTrees[0].path : undefined}
                    onBreakpointsChange={(filePath: string, lines: number[]) => {
                      console.log('[Breakpoints]', filePath, lines);
                    }}
                  />
                )}
              </div>
            </div>

            {isInRoom && (
              <CollaborationSidebar
                isOpen={isRightSidebarOpen}
                onToggle={() => setIsRightSidebarOpen(!isRightSidebarOpen)}
                onClose={handleCloseCollaboration}
              />
            )}
          </div>

          {isTerminalOpen && (
            <div className="flex-shrink-0 overflow-visible" style={{ maxHeight: "70vh" }}>
              <BottomPanel
                onClose={() => setIsTerminalOpen(false)}
                problems={diagnosticProblems}
                onProblemClick={handleProblemClick}
                activeTab={activeBottomPanel}
                onTabChange={setActiveBottomPanel}
              />
            </div>
          )}
        </div>

        <AISidebar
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
        />

        <GuestModal
          isOpen={guestModalOpen}
          onClose={() => setGuestModalOpen(false)}
          featureName={restrictedFeature}
        />
      </div>

      <StatusBar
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
        notificationCount={notificationCount}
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
      />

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

      <EditorRequestToast />

      <NewFileTypeModal
        isOpen={showNewFileModal}
        onClose={() => setShowNewFileModal(false)}
        onSelect={handleSelectNewFileType}
      />

      <CloneRepositoryModal
        isOpen={showCloneModal}
        onClose={() => setShowCloneModal(false)}
        onClone={handleCloneRepository}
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