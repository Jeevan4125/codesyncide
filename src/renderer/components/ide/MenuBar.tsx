import React, { useState, useRef, useEffect, useCallback } from 'react';
import { SettingsStore } from '../../modules/settings';
import {
  File,
  Edit,
  Search,
  Eye,
  GitBranch,
  Play,
  AlignLeft,
  Terminal,
  HelpCircle,
  Save,
  FolderOpen,
  Plus,
  Copy,
  Undo,
  Redo,
  Trash2,
  Settings,
  User,
  LogOut,
  ChevronDown,
  Sparkles,
  AlertCircle,
  Code,
  SplitSquareHorizontal,
  SplitSquareVertical,
  PanelLeft,
  PanelRight,
  PanelBottom,
  LayoutPanelLeft,
  Maximize,
  Minimize,
  RefreshCw,
  StepForward,
  StepBack,
  SkipForward,
  SkipBack,
  ArrowUp,
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  Zap,
  BookOpen,
  Video,
  Globe,
  Lock,
  Shield,
  Info,
  Keyboard,
  Command,
  MessageSquare,
  Users,
  Lightbulb,
  Youtube,
  Gift,
  Hash,
  Type,
  Variable,
  FunctionSquare,
  MapPin,
  Clock,
  X,
  FolderPlus,
  FolderInput,
  FilesIcon,
  FileText,
} from 'lucide-react';
import { useAuth } from '../AuthContext';
import { useNavigate } from 'react-router-dom';
import QuickOpen from './QuickOpen';
import { SplitViewManager, unsplitEditor } from './EditorManager/SplitViewManager';
import SelectionMenuItems from './Selection';
import {
  ViewMenuItems,
  EditorLayoutModal,
  ViewSettingsModal,
  FullScreenModal,
  OpenViewModal,
} from './View';
import WelcomeModal from './Help/WelcomeModal';
import ReleaseNotesModal from './Help/ReleaseNotesModal';
import KeyboardShortcutsModal from './Help/KeyboardShortcutsModal';
import AboutModal from './Help/AboutModal';
import LicenseModal from './Help/LicenseModal';
import PrivacyModal from './Help/PrivacyModal';
import AccessibilityModal from './Help/AccessibilityModal';
import WalkthroughModal from './Help/WalkthroughModal';
import TipsAndTricksModal from './Help/TipsAndTricksModal';
import EditorPlayground from './Help/EditorPlayground';
import ProcessExplorer from './Help/ProcessExplorer';
import GoToFileModal from './GoTo/GoToFileModal';
import GoToSymbolModal from './GoTo/GoToSymbolModal';
import GoToLineModal from './GoTo/GoToLineModal';
import GoToDefinitionModal from './GoTo/GoToDefinitionModal';
import {
  selectAllInEditor,
  expandSelection,
  shrinkSelection,
  copyLineUp,
  copyLineDown,
  moveLineUp,
  moveLineDown,
  duplicateSelection,
  addCursorAbove,
  addCursorBelow,
  addCursorsToLineEnds,
  addNextOccurrence,
  addPreviousOccurrence,
  selectAllOccurrences,
  toggleWordWrap,
  toggleColumnSelection,
  getActiveEditor,
  setActiveEditor,
  executeMonacoAction,
  simulateKeyPress,
  toggleLineComment,
  toggleBlockComment,
  copyFilePath,
  copyRelativePath,
  openFind,
  openReplace,
  openFindInFiles,
  openReplaceInFiles,
  setSearchPanelToggle,
} from './editorAccess';

// ===== HELPER: SAFELY ACCESS ELECTRON API =====
const getElectronAPI = () => {
  if (typeof window !== 'undefined' && window.electronAPI) {
    return window.electronAPI;
  }
  console.warn('⚠️ ElectronAPI not available - running in web mode');
  return null;
};

interface MenuItem {
  label: string;
  icon?: React.ReactNode;
  shortcut?: string;
  action?: () => void;
  items?: MenuItem[];
  disabled?: boolean;
}

interface MenuBarProps {
  editorRef?: React.RefObject<any>;
  onNewFile?: () => void;
  onNewFolder?: () => void;
  onOpenFile?: () => void;
  onCloneRepository?: () => void;
  onSave?: () => void;
  onSaveAll?: () => void;
  onSaveAs?: () => void;
  onUndo?: () => void;
  onRedo?: () => void;
  onCut?: () => void;
  onCopy?: () => void;
  onPaste?: () => void;
  onDelete?: () => void;
  onFind?: () => void;
  onReplace?: () => void;
  onFindInFiles?: () => void;
  onReplaceInFiles?: () => void;
  onToggleSidebar?: () => void;
  onToggleTerminal?: () => void;
  onToggleAI?: () => void;
  onRun?: () => void;
  onRunWithoutDebugging?: () => void;
  onStopDebugging?: () => void;
  onToggleBreakpoint?: () => void;
  onStepOver?: () => void;
  onStepInto?: () => void;
  onStepOut?: () => void;
  onSettings?: () => void;
  onToggleRightSidebar?: () => void;
  onSelectAll?: () => void;
  onDuplicateLine?: () => void;
  onMoveLineUp?: () => void;
  onMoveLineDown?: () => void;
  onGoToFile?: () => void;
  onGoToSymbol?: () => void;
  onGoToLine?: () => void;
  onNewTerminal?: () => void;
  onSplitTerminal?: () => void;
  onNewTerminalWindow?: () => void;
  onRunTask?: () => void;
  onRunBuildTask?: () => void;
  onRunActiveFile?: () => void;
  onRunSelectedText?: () => void;
  onShowRunningTasks?: () => void;
  onRestartRunningTask?: () => void;
  onTerminateTask?: () => void;
  onConfigureTasks?: () => void;
  onConfigureBuildTask?: () => void;
  onClearTerminal?: () => void;
  onKillTerminal?: () => void;
  onDocumentation?: () => void;
  onKeyboardShortcuts?: () => void;
  onAbout?: () => void;
  onReportIssue?: () => void;
  onToggleDevTools?: () => void;
  onOpenCommandPalette?: () => void;
  onOpenFileByPath?: (path: string) => void;
  onGoToSymbolInWorkspace?: (symbol: string) => void;
  onGoToLineInEditor?: (line: number) => void;
  onRunCommandByName?: (command: string) => void;
  onOpenSearch?: () => void;
  files?: Array<{ id: string; name: string; path: string; type: 'file' | 'folder' }>;
  recentFiles?: Array<{ id?: string; name: string; path: string }>;
  symbols?: Array<{ name: string; type: string; file: string }>;
  commands?: Array<{ label: string; shortcut?: string; action?: () => void }>;
  onNewWindow?: () => void;
  onNewWindowWithProfile?: () => void;
  onOpenWorkspaceFromFile?: () => void;
  onOpenRecentItem?: (path: string) => void;
  onClearRecentlyOpened?: () => void;
  onAddFolderToWorkspace?: () => void;
  onSaveWorkspaceAs?: () => void;
  onDuplicateWorkspace?: () => void;
  onCloseEditor?: () => void;
  onCloseAllEditors?: () => void;
  onCloseWindow?: () => void;
  onCloseFolder?: () => void;
  onExitApp?: () => void;
  onToggleSearchPanel?: (open: boolean, showReplace?: boolean) => void;
  onToggleLineComment?: () => void;
  onToggleBlockComment?: () => void;
  onCopyPath?: () => void;
  onCopyRelativePath?: () => void;
  onEmmetExpand?: () => void;
}

// Helper function to get textarea (fallback)
const getTextarea = (): HTMLTextAreaElement | null => {
  const active = document.activeElement;
  if (active && active.tagName === 'TEXTAREA') {
    return active as HTMLTextAreaElement;
  }
  const textareas = document.querySelectorAll('textarea');
  return textareas.length > 0 ? (textareas[0] as HTMLTextAreaElement) : null;
};

const MenuBar: React.FC<MenuBarProps> = ({
  editorRef,
  onNewFile,
  onNewFolder,
  onOpenFile,
  onCloneRepository,
  onSave,
  onSaveAll,
  onSaveAs,
  onUndo,
  onRedo,
  onCut,
  onCopy,
  onPaste,
  onDelete,
  onFind,
  onReplace,
  onFindInFiles,
  onReplaceInFiles,
  onToggleSidebar,
  onToggleTerminal,
  onToggleAI,
  onRun,
  onRunWithoutDebugging,
  onStopDebugging,
  onToggleBreakpoint,
  onStepOver,
  onStepInto,
  onStepOut,
  onSettings,
  onToggleRightSidebar,
  onSelectAll,
  onDuplicateLine,
  onMoveLineUp,
  onMoveLineDown,
  onGoToFile,
  onGoToSymbol,
  onGoToLine,
  onNewTerminal,
  onSplitTerminal,
  onNewTerminalWindow,
  onRunTask,
  onRunBuildTask,
  onRunActiveFile,
  onRunSelectedText,
  onShowRunningTasks,
  onRestartRunningTask,
  onTerminateTask,
  onConfigureTasks,
  onConfigureBuildTask,
  onClearTerminal,
  onKillTerminal,
  onDocumentation,
  onKeyboardShortcuts,
  onAbout,
  onReportIssue,
  onToggleDevTools,
  onOpenCommandPalette,
  onOpenFileByPath,
  onGoToSymbolInWorkspace,
  onGoToLineInEditor,
  onRunCommandByName,
  onOpenSearch: onOpenSearchProp,
  files = [],
  recentFiles = [],
  symbols = [],
  commands = [],
  onNewWindow,
  onNewWindowWithProfile,
  onOpenWorkspaceFromFile,
  onOpenRecentItem,
  onClearRecentlyOpened,
  onAddFolderToWorkspace,
  onSaveWorkspaceAs,
  onDuplicateWorkspace,
  onCloseEditor,
  onCloseAllEditors,
  onCloseWindow,
  onCloseFolder,
  onExitApp,
  onToggleSearchPanel,
  onToggleLineComment,
  onToggleBlockComment,
  onCopyPath,
  onCopyRelativePath,
  onEmmetExpand,
}) => {
  const { user, isGuest, logout } = useAuth();
  const navigate = useNavigate();
  const [openMenu, setOpenMenu] = useState<string | null>(null);
  const [openSubmenuLabel, setOpenSubmenuLabel] = useState<string | null>(null);
  const [submenuPos, setSubmenuPos] = useState<{ top: number; left: number } | null>(null);
  const [showUserMenu, setShowUserMenu] = useState(false);
  const [isQuickOpenOpen, setIsQuickOpenOpen] = useState(false);
  const [splitDirection, setSplitDirection] = useState(SplitViewManager.getState().direction);
  const [isSearchPanelOpen, setIsSearchPanelOpen] = useState(false);

  // View modal states
  const [showEditorLayout, setShowEditorLayout] = useState(false);
  const [showViewSettings, setShowViewSettings] = useState(false);
  const [showFullScreenModal, setShowFullScreenModal] = useState(false);
  const [showOpenViewModal, setShowOpenViewModal] = useState(false);
  const [isFullScreen, setIsFullScreen] = useState(false);
  const [zoomLevel, setZoomLevel] = useState(100);
  const [viewSettings, setViewSettings] = useState({
    minimap: Boolean(SettingsStore.get("editor.minimap.enabled")),
    breadcrumbs: true,
    statusBar: true,
    editorTabs: true,
  });

  useEffect(() => {
    const unsubscribe = SettingsStore.subscribe(() => {
      setViewSettings((prev) => ({
        ...prev,
        minimap: Boolean(SettingsStore.get("editor.minimap.enabled")),
      }));
    });
    return unsubscribe;
  }, []);

  // Help modal states
  const [showWelcome, setShowWelcome] = useState(false);
  const [showReleaseNotes, setShowReleaseNotes] = useState(false);
  const [showKeyboardShortcuts, setShowKeyboardShortcuts] = useState(false);
  const [showAbout, setShowAbout] = useState(false);
  const [showLicense, setShowLicense] = useState(false);
  const [showPrivacy, setShowPrivacy] = useState(false);
  const [showAccessibility, setShowAccessibility] = useState(false);
  const [showWalkthrough, setShowWalkthrough] = useState(false);
  const [showTipsAndTricks, setShowTipsAndTricks] = useState(false);
  const [showEditorPlayground, setShowEditorPlayground] = useState(false);
  const [showProcessExplorer, setShowProcessExplorer] = useState(false);

  // Go To modal states
  const [showGoToFile, setShowGoToFile] = useState(false);
  const [showGoToSymbol, setShowGoToSymbol] = useState(false);
  const [showGoToLine, setShowGoToLine] = useState(false);
  const [showGoToDefinition, setShowGoToDefinition] = useState(false);
  const [goToDefinitionSymbol, setGoToDefinitionSymbol] = useState<string>('');
  const [currentLineCount, setCurrentLineCount] = useState(0);
  const [goToMode, setGoToMode] = useState<'workspace' | 'editor'>('workspace');

  const timeoutRef = useRef<NodeJS.Timeout | null>(null);
  const menuRefs = useRef<{ [key: string]: HTMLDivElement | null }>({});
  const submenuRowRefs = useRef<{ [key: string]: HTMLDivElement | null }>({});

  // Sync split state
  useEffect(() => {
    return SplitViewManager.subscribe((state) => {
      setSplitDirection(state.direction);
    });
  }, []);

  useEffect(() => {
    const openQuickOpen = () => setIsQuickOpenOpen(true);
    window.addEventListener('openQuickOpen', openQuickOpen);
    return () => window.removeEventListener('openQuickOpen', openQuickOpen);
  }, []);

  // Register search panel toggle callback
  useEffect(() => {
    setSearchPanelToggle((open: boolean) => {
      setIsSearchPanelOpen(open);
      if (onToggleSearchPanel) {
        onToggleSearchPanel(open, false);
      }
    });
  }, [onToggleSearchPanel]);

  // Global keyboard shortcuts
  useEffect(() => {
    const handleGlobalKeyDown = (e: KeyboardEvent) => {
      // Ctrl+Shift+F - Find in Files
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key === 'f') {
        e.preventDefault();
        handleFindInFiles();
      }
      // Ctrl+Shift+H - Replace in Files
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key === 'h') {
        e.preventDefault();
        handleReplaceInFiles();
      }
      // Escape - Close search panel
      if (e.key === 'Escape' && isSearchPanelOpen) {
        setIsSearchPanelOpen(false);
        if (onToggleSearchPanel) {
          onToggleSearchPanel(false, false);
        }
      }
    };

    window.addEventListener('keydown', handleGlobalKeyDown);
    return () => {
      window.removeEventListener('keydown', handleGlobalKeyDown);
    };
  }, [isSearchPanelOpen]);

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  const getUserInitials = () => {
    if (isGuest) return 'GU';
    if (user && 'full_name' in user && user.full_name) {
      const names = user.full_name.split(' ');
      return names
        .map((n) => n[0])
        .join('')
        .toUpperCase()
        .slice(0, 2);
    }
    return 'U';
  };

  const getUserDisplayName = () => {
    if (isGuest) return 'Guest User';
    if (user && 'full_name' in user && user.full_name) {
      return user.full_name;
    }
    return 'User';
  };

  const getUserEmail = () => {
    if (isGuest) return 'guest@temporary.local';
    if (user && 'email' in user && user.email) {
      return user.email;
    }
    return 'user@example.com';
  };

  const handleMenuClick = (menuName: string) => {
    setOpenMenu(openMenu === menuName ? null : menuName);
    setOpenSubmenuLabel(null);
    setSubmenuPos(null);
  };

  const handleMenuEnter = (menuName: string) => {
    if (timeoutRef.current) {
      clearTimeout(timeoutRef.current);
      timeoutRef.current = null;
    }
    setOpenMenu(menuName);
  };

  const handleMenuLeave = () => {
    if (timeoutRef.current) {
      clearTimeout(timeoutRef.current);
      timeoutRef.current = null;
    }
    timeoutRef.current = setTimeout(() => {
      setOpenMenu(null);
      setOpenSubmenuLabel(null);
      setSubmenuPos(null);
    }, 200);
  };

  const handleMenuItemClick = (action?: () => void) => {
    setOpenMenu(null);
    setOpenSubmenuLabel(null);
    setSubmenuPos(null);
    if (action) action();
  };

  const openSubmenu = useCallback((label: string) => {
    setOpenSubmenuLabel(label);
    const rowEl = submenuRowRefs.current[label];
    if (rowEl) {
      const rect = rowEl.getBoundingClientRect();
      setSubmenuPos({ top: rect.top, left: rect.right + 2 });
    }
  }, []);

  const closeSubmenu = useCallback((label: string) => {
    setOpenSubmenuLabel((prev) => (prev === label ? null : prev));
  }, []);

  // ===== EDIT MENU ACTIONS =====

  const handleFind = useCallback(() => {
    console.log('🔍 Find (Ctrl+F)');
    if (onFind) {
      onFind();
      return;
    }
    openFind();
  }, [onFind]);

  const handleReplace = useCallback(() => {
    console.log('🔄 Replace (Ctrl+H)');
    if (onReplace) {
      onReplace();
      return;
    }
    openReplace();
  }, [onReplace]);

  const handleFindInFiles = useCallback(() => {
    console.log('🔍 Find in Files (Ctrl+Shift+F)');
    if (onFindInFiles) {
      onFindInFiles();
      return;
    }
    setIsSearchPanelOpen(true);
    if (onToggleSearchPanel) {
      onToggleSearchPanel(true, false);
    }
    openFindInFiles();
  }, [onFindInFiles, onToggleSearchPanel]);

  const handleReplaceInFiles = useCallback(() => {
    console.log('🔄 Replace in Files (Ctrl+Shift+H)');
    if (onReplaceInFiles) {
      onReplaceInFiles();
      return;
    }
    setIsSearchPanelOpen(true);
    if (onToggleSearchPanel) {
      onToggleSearchPanel(true, true);
    }
    openReplaceInFiles();
  }, [onReplaceInFiles, onToggleSearchPanel]);

  const handleToggleLineComment = useCallback(() => {
    console.log('📝 Toggle Line Comment (Ctrl+/)');
    if (onToggleLineComment) {
      onToggleLineComment();
      return;
    }
    toggleLineComment();
  }, [onToggleLineComment]);

  const handleToggleBlockComment = useCallback(() => {
    console.log('📝 Toggle Block Comment (Shift+Alt+A)');
    if (onToggleBlockComment) {
      onToggleBlockComment();
      return;
    }
    toggleBlockComment();
  }, [onToggleBlockComment]);

  const handleEmmetExpand = useCallback(() => {
    console.log('✨ Emmet: Expand Abbreviation (Ctrl+E)');
    if (onEmmetExpand) {
      onEmmetExpand();
      return;
    }
    executeMonacoAction('editor.emmet.action.expandAbbreviation');
  }, [onEmmetExpand]);

  const handleCopyPath = useCallback(() => {
    console.log('📋 Copy Path (Shift+Alt+C)');
    if (onCopyPath) {
      onCopyPath();
      return;
    }
    copyFilePath();
  }, [onCopyPath]);

  const handleCopyRelativePath = useCallback(() => {
    console.log('📋 Copy Relative Path (Ctrl+K Ctrl+Shift+C)');
    if (onCopyRelativePath) {
      onCopyRelativePath();
      return;
    }
    copyRelativePath();
  }, [onCopyRelativePath]);

  // ===== VIEW HANDLERS =====

  const handleToggleSidebar = useCallback(() => {
    if (onToggleSidebar) {
      onToggleSidebar();
    }
  }, [onToggleSidebar]);

  const handleToggleRightSidebar = useCallback(() => {
    if (onToggleRightSidebar) {
      onToggleRightSidebar();
    }
  }, [onToggleRightSidebar]);

  const handleToggleTerminal = useCallback(() => {
    if (onToggleTerminal) {
      onToggleTerminal();
    }
  }, [onToggleTerminal]);

  const handleToggleAI = useCallback(() => {
    if (onToggleAI) {
      onToggleAI();
    }
  }, [onToggleAI]);

  const handleToggleFullScreen = useCallback(() => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen().catch((err) => {
        console.error('Error attempting to enable fullscreen:', err);
      });
      setIsFullScreen(true);
    } else {
      if (document.exitFullscreen) {
        document.exitFullscreen().catch((err) => {
          console.error('Error attempting to exit fullscreen:', err);
        });
        setIsFullScreen(false);
      }
    }
    setShowFullScreenModal(false);
  }, []);

  const handleZoomIn = useCallback(() => {
    setZoomLevel((prev) => Math.min(prev + 10, 200));
    document.body.style.zoom = `${Math.min(zoomLevel + 10, 200)}%`;
    console.log(`🔍 Zoom In: ${Math.min(zoomLevel + 10, 200)}%`);
  }, [zoomLevel]);

  const handleZoomOut = useCallback(() => {
    setZoomLevel((prev) => Math.max(prev - 10, 50));
    document.body.style.zoom = `${Math.max(zoomLevel - 10, 50)}%`;
    console.log(`🔍 Zoom Out: ${Math.max(zoomLevel - 10, 50)}%`);
  }, [zoomLevel]);

  const handleToggleViewSetting = useCallback((setting: string, value: boolean) => {
    setViewSettings((prev) => ({ ...prev, [setting]: value }));
    console.log(`📋 View Setting: ${setting} = ${value}`);

    switch (setting) {
      case 'minimap':
        SettingsStore.set("editor.minimap.enabled", value);
        break;
      case 'breadcrumbs':
        const breadcrumbs = document.querySelector('.breadcrumbs-container');
        if (breadcrumbs) {
          (breadcrumbs as HTMLElement).style.display = value ? 'flex' : 'none';
        }
        break;
      case 'statusBar':
        const statusBar = document.querySelector('.status-bar');
        if (statusBar) {
          (statusBar as HTMLElement).style.display = value ? 'flex' : 'none';
        }
        break;
      case 'editorTabs':
        const tabs = document.querySelector('.tab-bar');
        if (tabs) {
          (tabs as HTMLElement).style.display = value ? 'flex' : 'none';
        }
        break;
    }
  }, []);

  const handleLayoutChange = useCallback((layout: string) => {
    console.log('📋 Layout changed to:', layout);
    switch (layout) {
      case 'single':
        unsplitEditor();
        break;
      case 'split-right':
        if (SplitViewManager.splitRight) {
          SplitViewManager.splitRight();
        }
        break;
      case 'split-down':
        if (SplitViewManager.splitDown) {
          SplitViewManager.splitDown();
        }
        break;
      case 'grid-2x2':
        console.log('📋 2x2 Grid layout - coming soon');
        break;
      case 'grid-3x2':
        console.log('📋 3x2 Grid layout - coming soon');
        break;
    }
  }, []);

  // ===== VIEW MENU ITEM HANDLERS =====

  const handleOpenExplorer = useCallback(() => {
    console.log('📋 Explorer');
    if (onToggleSidebar) {
      onToggleSidebar();
    }
  }, [onToggleSidebar]);

  const handleOpenSearch = useCallback(() => {
    console.log('📋 Search');
    openFind();
  }, []);

  const handleOpenView = useCallback(() => {
    console.log('📋 Open View');
    setShowOpenViewModal(true);
  }, []);

  const handleOpenSourceControl = useCallback(() => {
    console.log('📋 Source Control');
    if (onToggleSidebar) {
      onToggleSidebar();
    }
  }, [onToggleSidebar]);

  const handleOpenDebug = useCallback(() => {
    console.log('📋 Debug');
    if (onToggleSidebar) {
      onToggleSidebar();
    }
  }, [onToggleSidebar]);

  const handleOpenExtensions = useCallback(() => {
    console.log('📋 Extensions');
    alert('Extensions panel coming soon!');
  }, []);

  const handleOpenChat = useCallback(() => {
    console.log('📋 Chat');
    if (onToggleAI) {
      onToggleAI();
    }
  }, [onToggleAI]);

  const handleOpenBrowser = useCallback(() => {
    console.log('📋 Browser');
    alert('Browser panel coming soon!');
  }, []);

  const handleOpenProblems = useCallback(() => {
    console.log('📋 Problems');

    const problemsPanel = document.querySelector('.problems-panel, .panel-problems');
    if (problemsPanel) {
      (problemsPanel as HTMLElement).focus();
      (problemsPanel as HTMLElement).style.display = 'flex';
      console.log('✅ Problems panel focused');
      return;
    }

    const editorElement = document.querySelector('.monaco-editor');
    if (editorElement) {
      const editor =
        (editorElement as any).__editor ||
        (editorElement as any)._editor ||
        (editorElement as any).editor;
      if (editor && typeof editor.trigger === 'function') {
        editor.trigger('keyboard', 'editor.action.marker.next', null);
        console.log('✅ Problems triggered via editor.trigger');
        return;
      }

      const event = new KeyboardEvent('keydown', {
        key: 'm',
        code: 'KeyM',
        ctrlKey: true,
        shiftKey: true,
        bubbles: true,
        cancelable: true,
        composed: true,
      });
      editorElement.dispatchEvent(event);
      console.log('✅ Problems triggered via keyboard event');
    }
  }, []);

  const handleOpenOutput = useCallback(() => {
    console.log('📋 Output');

    const outputPanel = document.querySelector('.output-panel, .panel-output');
    if (outputPanel) {
      (outputPanel as HTMLElement).style.display = 'flex';
      (outputPanel as HTMLElement).focus();
      console.log('✅ Output panel opened');
      return;
    }

    const terminalElement = document.querySelector('.terminal-container, .bottom-panel');
    if (terminalElement) {
      (terminalElement as HTMLElement).style.display = 'flex';
      const outputTab = terminalElement.querySelector('[data-tab="output"], .tab-output');
      if (outputTab) {
        (outputTab as HTMLElement).click();
      }
      console.log('✅ Output panel opened via terminal');
      return;
    }

    alert('Output panel coming soon!');
  }, []);

  const handleOpenDebugConsole = useCallback(() => {
    console.log('📋 Debug Console');

    const debugConsole = document.querySelector('.debug-console, .panel-debug-console');
    if (debugConsole) {
      (debugConsole as HTMLElement).style.display = 'flex';
      (debugConsole as HTMLElement).focus();
      console.log('✅ Debug Console opened');
      return;
    }

    const terminalElement = document.querySelector('.terminal-container, .bottom-panel');
    if (terminalElement) {
      (terminalElement as HTMLElement).style.display = 'flex';
      const debugTab = terminalElement.querySelector('[data-tab="debug"], .tab-debug');
      if (debugTab) {
        (debugTab as HTMLElement).click();
      }
      console.log('✅ Debug Console opened via terminal');
      return;
    }

    alert('Debug Console coming soon!');
  }, []);

  const handleOpenCommandPalette = useCallback(() => {
    if (onOpenCommandPalette) {
      onOpenCommandPalette();
    } else {
      setIsQuickOpenOpen(true);
    }
  }, [onOpenCommandPalette]);

  const handleToggleWordWrap = useCallback(() => {
    toggleWordWrap();
  }, []);

  // ===== SELECTION HANDLERS =====

  const handleSelectAll = useCallback(() => {
    if (onSelectAll) {
      onSelectAll();
      return;
    }
    selectAllInEditor();
  }, [onSelectAll]);

  const handleExpandSelection = useCallback(() => {
    expandSelection();
  }, []);

  const handleShrinkSelection = useCallback(() => {
    shrinkSelection();
  }, []);

  const handleCopyLineUp = useCallback(() => {
    copyLineUp();
  }, []);

  const handleCopyLineDown = useCallback(() => {
    copyLineDown();
  }, []);

  const handleMoveLineUpAction = useCallback(() => {
    if (onMoveLineUp) {
      onMoveLineUp();
      return;
    }
    moveLineUp();
  }, [onMoveLineUp]);

  const handleMoveLineDownAction = useCallback(() => {
    if (onMoveLineDown) {
      onMoveLineDown();
      return;
    }
    moveLineDown();
  }, [onMoveLineDown]);

  const handleDuplicateSelection = useCallback(() => {
    if (onDuplicateLine) {
      onDuplicateLine();
      return;
    }
    duplicateSelection();
  }, [onDuplicateLine]);

  const handleAddCursorAbove = useCallback(() => {
    addCursorAbove();
  }, []);

  const handleAddCursorBelow = useCallback(() => {
    addCursorBelow();
  }, []);

  const handleAddCursorsToLineEnds = useCallback(() => {
    addCursorsToLineEnds();
  }, []);

  const handleAddNextOccurrence = useCallback(() => {
    addNextOccurrence();
  }, []);

  const handleAddPreviousOccurrence = useCallback(() => {
    addPreviousOccurrence();
  }, []);

  const handleSelectAllOccurrences = useCallback(() => {
    selectAllOccurrences();
  }, []);

  const handleToggleColumnSelectionMode = useCallback(() => {
    console.log('📋 Column Selection Mode - Toggle');
    toggleColumnSelection();
  }, []);

  // ===== GO TO HANDLERS =====

  const handleGoToFile = useCallback(() => {
    if (onGoToFile) {
      onGoToFile();
      return;
    }
    setShowGoToFile(true);
  }, [onGoToFile]);

  const handleGoToSymbolWorkspace = useCallback(() => {
    if (onGoToSymbol) {
      onGoToSymbol();
      return;
    }
    setGoToMode('workspace');
    setShowGoToSymbol(true);
  }, [onGoToSymbol]);

  const handleGoToSymbolEditor = useCallback(() => {
    setGoToMode('editor');
    setShowGoToSymbol(true);
  }, []);

  const handleGoToLine = useCallback(() => {
    if (onGoToLine) {
      onGoToLine();
      return;
    }
    setShowGoToLine(true);
  }, [onGoToLine]);

  const handleGoToLineExecute = useCallback((line: number) => {
    console.log(`📋 Go to line: ${line}`);
    const editorElement = document.querySelector('.monaco-editor');
    if (editorElement) {
      const event = new KeyboardEvent('keydown', {
        key: 'g',
        code: 'KeyG',
        ctrlKey: true,
        metaKey: true,
        bubbles: true,
        cancelable: true,
        composed: true,
      });
      editorElement.dispatchEvent(event);

      setTimeout(() => {
        const inputEvent = new KeyboardEvent('keydown', {
          key: String(line),
          code: `Digit${line}`,
          bubbles: true,
          cancelable: true,
          composed: true,
        });
        editorElement.dispatchEvent(inputEvent);

        setTimeout(() => {
          const enterEvent = new KeyboardEvent('keydown', {
            key: 'Enter',
            code: 'Enter',
            bubbles: true,
            cancelable: true,
            composed: true,
          });
          editorElement.dispatchEvent(enterEvent);
        }, 100);
      }, 100);
    } else {
      alert(`Go to line: ${line}`);
    }
  }, []);

  const handleGoToDefinition = useCallback(() => {
    console.log('📋 Go to Definition');
    const editorElement = document.querySelector('.monaco-editor');
    if (editorElement) {
      const event = new KeyboardEvent('keydown', {
        key: 'F12',
        code: 'F12',
        bubbles: true,
        cancelable: true,
        composed: true,
      });
      editorElement.dispatchEvent(event);
    }
  }, []);

  const handleGoToDeclaration = useCallback(() => {
    console.log('📋 Go to Declaration');
    const editorElement = document.querySelector('.monaco-editor');
    if (editorElement) {
      const event = new KeyboardEvent('keydown', {
        key: 'F12',
        code: 'F12',
        ctrlKey: true,
        metaKey: true,
        bubbles: true,
        cancelable: true,
        composed: true,
      });
      editorElement.dispatchEvent(event);
    }
  }, []);

  const handleGoToTypeDefinition = useCallback(() => {
    console.log('📋 Go to Type Definition');
    const editorElement = document.querySelector('.monaco-editor');
    if (editorElement) {
      const event = new KeyboardEvent('keydown', {
        key: 't',
        code: 'KeyT',
        ctrlKey: true,
        shiftKey: true,
        bubbles: true,
        cancelable: true,
        composed: true,
      });
      editorElement.dispatchEvent(event);
    }
  }, []);

  const handleGoToImplementations = useCallback(() => {
    console.log('📋 Go to Implementations');
    const editorElement = document.querySelector('.monaco-editor');
    if (editorElement) {
      const event = new KeyboardEvent('keydown', {
        key: 'F12',
        code: 'F12',
        ctrlKey: true,
        metaKey: true,
        bubbles: true,
        cancelable: true,
        composed: true,
      });
      editorElement.dispatchEvent(event);
    }
  }, []);

  const handleGoToReferences = useCallback(() => {
    console.log('📋 Go to References');
    const editorElement = document.querySelector('.monaco-editor');
    if (editorElement) {
      const event = new KeyboardEvent('keydown', {
        key: 'F12',
        code: 'F12',
        shiftKey: true,
        bubbles: true,
        cancelable: true,
        composed: true,
      });
      editorElement.dispatchEvent(event);
    }
  }, []);

  const handleGoToBracket = useCallback(() => {
    console.log('📋 Go to Bracket');
    const editorElement = document.querySelector('.monaco-editor');
    if (editorElement) {
      const event = new KeyboardEvent('keydown', {
        key: '\\',
        code: 'Backslash',
        ctrlKey: true,
        shiftKey: true,
        bubbles: true,
        cancelable: true,
        composed: true,
      });
      editorElement.dispatchEvent(event);
    }
  }, []);

  const handleNavigateBack = useCallback(() => {
    if (window.history.length > 1) {
      window.history.back();
    }
  }, []);

  const handleNavigateForward = useCallback(() => {
    if (window.history.length > 1) {
      window.history.forward();
    }
  }, []);

  const handleLastEditLocation = useCallback(() => {
    console.log('📋 Go to last edit location');
    const editorElement = document.querySelector('.monaco-editor');
    if (editorElement) {
      const event = new KeyboardEvent('keydown', {
        key: 'q',
        code: 'KeyQ',
        ctrlKey: true,
        metaKey: true,
        bubbles: true,
        cancelable: true,
        composed: true,
      });
      editorElement.dispatchEvent(event);
    }
  }, []);

  const handleSwitchEditor = useCallback(() => {
    console.log('📋 Switch Editor');
    const editorElement = document.querySelector('.monaco-editor');
    if (editorElement) {
      const event = new KeyboardEvent('keydown', {
        key: 'Tab',
        code: 'Tab',
        ctrlKey: true,
        metaKey: true,
        bubbles: true,
        cancelable: true,
        composed: true,
      });
      editorElement.dispatchEvent(event);
    }
  }, []);

  const handleSwitchGroup = useCallback(() => {
    console.log('📋 Switch group');
    const editorElement = document.querySelector('.monaco-editor');
    if (editorElement) {
      const event = new KeyboardEvent('keydown', {
        key: 'Tab',
        code: 'Tab',
        ctrlKey: true,
        altKey: true,
        metaKey: true,
        bubbles: true,
        cancelable: true,
        composed: true,
      });
      editorElement.dispatchEvent(event);
    }
  }, []);

  const handleNextProblem = useCallback(() => {
    console.log('📋 Next Problem');
    const editorElement = document.querySelector('.monaco-editor');
    if (editorElement) {
      const event = new KeyboardEvent('keydown', {
        key: 'F8',
        code: 'F8',
        bubbles: true,
        cancelable: true,
        composed: true,
      });
      editorElement.dispatchEvent(event);
    }
  }, []);

  const handlePreviousProblem = useCallback(() => {
    console.log('📋 Previous Problem');
    const editorElement = document.querySelector('.monaco-editor');
    if (editorElement) {
      const event = new KeyboardEvent('keydown', {
        key: 'F8',
        code: 'F8',
        shiftKey: true,
        bubbles: true,
        cancelable: true,
        composed: true,
      });
      editorElement.dispatchEvent(event);
    }
  }, []);

  const handleNextChange = useCallback(() => {
    console.log('📋 Next change');
    const editorElement = document.querySelector('.monaco-editor');
    if (editorElement) {
      const event = new KeyboardEvent('keydown', {
        key: 'F12',
        code: 'F12',
        ctrlKey: true,
        shiftKey: true,
        bubbles: true,
        cancelable: true,
        composed: true,
      });
      editorElement.dispatchEvent(event);
    }
  }, []);

  const handlePreviousChange = useCallback(() => {
    console.log('📋 Previous change');
    const editorElement = document.querySelector('.monaco-editor');
    if (editorElement) {
      const event = new KeyboardEvent('keydown', {
        key: 'F11',
        code: 'F11',
        ctrlKey: true,
        shiftKey: true,
        bubbles: true,
        cancelable: true,
        composed: true,
      });
      editorElement.dispatchEvent(event);
    }
  }, []);

  // ===== HELP MENU ACTIONS =====

  const handleOpenDocumentation = () => {
    window.open('https://code.visualstudio.com/docs', '_blank');
  };

  const handleOpenYoutube = () => {
    window.open('https://www.youtube.com/@code', '_blank');
  };

  const handleOpenFeatureRequests = () => {
    window.open('https://github.com/microsoft/vscode/issues', '_blank');
  };

  const handleReportIssue = () => {
    window.open('https://github.com/microsoft/vscode/issues/new', '_blank');
  };

  const handleCheckForUpdates = useCallback(async () => {
    console.log('🔍 Checking for updates...');

    const api = getElectronAPI();
    if (!api) {
      console.warn('⚠️ Electron API not available - running in web mode');
      alert('⚠️ Update checker is only available in the desktop application.\n\nPlease use the installed version to check for updates.');
      return;
    }

    try {
      console.log('📡 Calling checkForUpdates...');

      if (typeof api.checkForUpdates !== 'function') {
        console.warn('⚠️ checkForUpdates is not a function on ElectronAPI');
        alert('⚠️ Update check not available in this version.');
        return;
      }

      const result = await api.checkForUpdates();
      console.log('📤 Update check result:', result);

      if (!result) {
        alert('❌ No response from update check');
        return;
      }

      if (!result.success) {
        alert(`❌ Failed to check for updates:\n${result.error || 'Unknown error'}`);
        return;
      }

      if (result.updateAvailable) {
        const version = result.version || 'new version';
        const userChoice = window.confirm(
          `🎉 A new version (${version}) is available!\n\n` + `Would you like to download it now?`
        );

        if (userChoice) {
          alert(`📥 Downloading update...\n\nThe application will restart when ready.`);
        }
      } else {
        alert(`✅ You are running the latest version\n\nVersion: ${result.version || 'unknown'}`);
      }
    } catch (error) {
      console.error('❌ Update check error:', error);
      alert(
        `❌ Failed to check for updates:\n${error instanceof Error ? error.message : 'Unknown error'}`
      );
    }
  }, []);

  // Log Electron API status on mount
  useEffect(() => {
    const api = getElectronAPI();
    if (api) {
      console.log('✅ ElectronAPI is available');
      console.log('✅ checkForUpdates exists:', typeof api.checkForUpdates === 'function');
    } else {
      console.warn('⚠️ ElectronAPI is NOT available - running in web mode');
    }
  }, []);

  const handleAskCodeSync = () => {
    if (onToggleAI) {
      onToggleAI();
    }
  };

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === 'p') {
        e.preventDefault();
        setIsQuickOpenOpen(true);
      }
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key === 'P') {
        e.preventDefault();
        handleOpenCommandPalette();
      }
      if ((e.ctrlKey || e.metaKey) && e.key === 'g') {
        e.preventDefault();
        handleGoToLine();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (openMenu) {
        const menuElement = menuRefs.current[openMenu];
        if (menuElement && !menuElement.contains(event.target as Node)) {
          setOpenMenu(null);
          setOpenSubmenuLabel(null);
          setSubmenuPos(null);
        }
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [openMenu]);

  useEffect(() => {
    return () => {
      if (timeoutRef.current) {
        clearTimeout(timeoutRef.current);
      }
    };
  }, []);

  // ===== Build the "Open Recent" submenu from live recentFiles prop =====
  const openRecentItems: MenuItem[] =
    recentFiles && recentFiles.length > 0
      ? [
          ...recentFiles.slice(0, 15).map((f) => ({
            label: f.name,
            icon: <FileText size={14} className="text-secondary" />,
            action: () => {
              console.log('📁 Opening recent item:', f.path);
              if (onOpenRecentItem) {
                onOpenRecentItem(f.path);
              }
            },
          })),
          { label: '---' },
          {
            label: 'Clear Recent Items',
            icon: <Trash2 size={14} className="text-red-400" />,
            action: onClearRecentlyOpened,
          },
        ]
      : [
          {
            label: 'No recent folders or files',
            action: undefined,
            disabled: true,
          },
        ];

  const menus = [
    {
      id: 'file',
      label: 'File',
      icon: <File size={14} />,
      items: [
        {
          label: 'New File',
          icon: <Plus size={14} />,
          shortcut: 'Ctrl+N',
          action: onNewFile,
        },
        {
          label: 'New Folder',
          icon: <Plus size={14} />,
          shortcut: 'Ctrl+Alt+Windows+N',
          action: onNewFolder,
        },
        {
          label: 'New Window',
          shortcut: 'Ctrl+Shift+N',
          icon: <FilesIcon size={14} />,
          action: onNewWindow,
        },
        {
          label: 'New Window with Profile',
          icon: <User size={14} />,
          action: onNewWindowWithProfile,
        },
        { label: '---' },
        {
          label: 'Open File...',
          icon: <FileText size={14} />,
          shortcut: 'Ctrl+O',
          action: onOpenFile,
        },
        {
          label: 'Open Folder...',
          icon: <FolderOpen size={14} />,
          shortcut: 'Ctrl+K Ctrl+O',
          action: onOpenFile,
        },
        {
          label: 'Clone Repository...',
          icon: <GitBranch size={14} />,
          shortcut: 'Ctrl+Shift+C',
          action: onCloneRepository,
        },
        
        {
          label: 'Open Workspace from File...',
          icon: <FolderOpen size={14} />,
          action: onOpenWorkspaceFromFile,
        },
        {
          label: 'Open Recent',
          icon: <Clock size={14} />,
          items: openRecentItems,
        },
        {
          label: 'Add Folder to Workspace...',
          icon: <FolderPlus size={14} />,
          action: onAddFolderToWorkspace,
        },
        {
          label: 'Save Workspace As...',
          icon: <Save size={14} />,
          action: onSaveWorkspaceAs,
        },
        {
          label: 'Duplicate Workspace',
          icon: <Copy size={14} />,
          action: onDuplicateWorkspace,
        },
        { label: '---' },
        {
          label: 'Save',
          icon: <Save size={14} />,
          shortcut: 'Ctrl+S',
          action: onSave,
        },
        {
          label: 'Save As...',
          icon: <Save size={14} />,
          shortcut: 'Ctrl+Shift+S',
          action: onSaveAs,
        },
        {
          label: 'Save All',
          icon: <Save size={14} />,
          shortcut: 'Ctrl+K S',
          action: onSaveAll,
        },
        { label: '---' },
        { label: 'Close Editor', shortcut: 'Ctrl+W', action: onCloseEditor },
        {
        label: 'Close Folder',
        shortcut: 'Ctrl+K F',
        action: onCloseFolder,
      },
        { label: 'Close All Editors', shortcut: 'Ctrl+K Ctrl+W', action: onCloseAllEditors },
        { label: 'Close Window', shortcut: 'Ctrl+Shift+W', action: onCloseWindow },
        { label: '---' },
        { 
          label: 'Exit', 
          icon: <X size={14} />, 
          shortcut: 'Alt+F4', 
          action: onExitApp 
        },
      ],
    },
    {
      id: 'edit',
      label: 'Edit',
      icon: <Edit size={14} />,
      items: [
        {
          label: 'Undo',
          icon: <Undo size={14} />,
          shortcut: 'Ctrl+Z',
          action: onUndo,
        },
        {
          label: 'Redo',
          icon: <Redo size={14} />,
          shortcut: 'Ctrl+Y',
          action: onRedo,
        },
        { label: '---' },
        { label: 'Cut', shortcut: 'Ctrl+X', action: onCut },
        { label: 'Copy', shortcut: 'Ctrl+C', action: onCopy },
        { label: 'Paste', shortcut: 'Ctrl+V', action: onPaste },
        { label: 'Delete', shortcut: 'Delete', action: onDelete },
        { label: '---' },
        { 
          label: 'Find', 
          shortcut: 'Ctrl+F', 
          action: handleFind 
        },
        { 
          label: 'Replace', 
          shortcut: 'Ctrl+H', 
          action: handleReplace 
        },
        {
          label: 'Find in Files',
          shortcut: 'Ctrl+Shift+F',
          action: handleFindInFiles,
        },
        { 
          label: 'Replace in Files', 
          shortcut: 'Ctrl+Shift+H',
          action: handleReplaceInFiles,
        },
        { label: '---' },
        { 
          label: 'Toggle Line Comment', 
          shortcut: 'Ctrl+/',
          action: handleToggleLineComment,
        },
        { 
          label: 'Toggle Block Comment', 
          shortcut: 'Shift+Alt+A',
          action: handleToggleBlockComment,
        },
        { 
          label: 'Emmet: Expand Abbreviation', 
          shortcut: 'Ctrl+E',
          action: handleEmmetExpand,
        },
        { label: '---' },
        { 
          label: 'Copy Path', 
          shortcut: 'Shift+Alt+C',
          action: handleCopyPath,
        },
        { 
          label: 'Copy Relative Path', 
          shortcut: 'Ctrl+K Ctrl+Shift+C',
          action: handleCopyRelativePath,
        },
      ],
    },
    {
      id: 'selection',
      label: 'Selection',
      icon: <Search size={14} />,
      items: SelectionMenuItems({
        onSelectAll: handleSelectAll,
        onExpandSelection: handleExpandSelection,
        onShrinkSelection: handleShrinkSelection,
        onCopyLineUp: handleCopyLineUp,
        onCopyLineDown: handleCopyLineDown,
        onMoveLineUp: handleMoveLineUpAction,
        onMoveLineDown: handleMoveLineDownAction,
        onDuplicateSelection: handleDuplicateSelection,
        onAddCursorAbove: handleAddCursorAbove,
        onAddCursorBelow: handleAddCursorBelow,
        onAddCursorsToLineEnds: handleAddCursorsToLineEnds,
        onAddNextOccurrence: handleAddNextOccurrence,
        onAddPreviousOccurrence: handleAddPreviousOccurrence,
        onSelectAllOccurrences: handleSelectAllOccurrences,
        onToggleColumnSelectionMode: handleToggleColumnSelectionMode,
      }),
    },
    {
      id: 'view',
      label: 'View',
      icon: <Eye size={14} />,
      items: ViewMenuItems({
        minimapEnabled: viewSettings.minimap,
        onToggleSidebar: handleToggleSidebar,
        onToggleRightSidebar: handleToggleRightSidebar,
        onToggleTerminal: handleToggleTerminal,
        onToggleAI: handleToggleAI,
        onOpenCommandPalette: handleOpenCommandPalette,
        onToggleFullScreen: () => setShowFullScreenModal(true),
        onZoomIn: handleZoomIn,
        onZoomOut: handleZoomOut,
        onOpenEditorLayout: () => setShowEditorLayout(true),
        onOpenViewSettings: () => setShowViewSettings(true),
        onToggleMinimap: () => handleToggleViewSetting('minimap', !viewSettings.minimap),
        onToggleBreadcrumbs: () =>
          handleToggleViewSetting('breadcrumbs', !viewSettings.breadcrumbs),
        onToggleStatusBar: () => handleToggleViewSetting('statusBar', !viewSettings.statusBar),
        onToggleEditorTabs: () => handleToggleViewSetting('editorTabs', !viewSettings.editorTabs),
        onOpenExplorer: handleOpenExplorer,
        onOpenSearch: handleOpenSearch,
        onOpenView: handleOpenView,
        onOpenSourceControl: handleOpenSourceControl,
        onOpenDebug: handleOpenDebug,
        onOpenExtensions: handleOpenExtensions,
        onToggleWordWrap: handleToggleWordWrap,
        onOpenChat: handleOpenChat,
        onOpenBrowser: handleOpenBrowser,
        onOpenProblems: handleOpenProblems,
        onOpenOutput: handleOpenOutput,
        onOpenDebugConsole: handleOpenDebugConsole,
      }),
    },
    {
      id: 'go',
      label: 'Go',
      icon: <GitBranch size={14} />,
      items: [
        {
          label: 'Back',
          shortcut: 'Alt+Left',
          icon: <ArrowLeft size={14} />,
          action: handleNavigateBack,
        },
        {
          label: 'Forward',
          shortcut: 'Alt+Right',
          icon: <ArrowRight size={14} />,
          action: handleNavigateForward,
        },
        {
          label: 'Last Edit Location',
          shortcut: 'Ctrl+K Ctrl+Q',
          icon: <Clock size={14} />,
          action: handleLastEditLocation,
        },
        { label: '---' },
        {
          label: 'Switch Editor',
          shortcut: 'Ctrl+Tab',
          icon: <File size={14} />,
          action: handleSwitchEditor,
        },
        {
          label: 'Switch Group',
          shortcut: 'Ctrl+Alt+Tab',
          icon: <LayoutPanelLeft size={14} />,
          action: handleSwitchGroup,
        },
        { label: '---' },
        {
          label: 'Go to File...',
          shortcut: 'Ctrl+P',
          icon: <Search size={14} />,
          action: handleGoToFile,
        },
        {
          label: 'Go to Symbol in Workspace...',
          shortcut: 'Ctrl+T',
          icon: <Hash size={14} />,
          action: handleGoToSymbolWorkspace,
        },
        {
          label: 'Go to Symbol in Editor...',
          shortcut: 'Ctrl+Shift+O',
          icon: <Code size={14} />,
          action: handleGoToSymbolEditor,
        },
        { label: '---' },
        {
          label: 'Go to Definition',
          shortcut: 'F12',
          icon: <FunctionSquare size={14} />,
          action: handleGoToDefinition,
        },
        {
          label: 'Go to Declaration',
          shortcut: 'Ctrl+F12',
          icon: <File size={14} />,
          action: handleGoToDeclaration,
        },
        {
          label: 'Go to Type Definition',
          shortcut: 'Ctrl+Shift+T',
          icon: <Type size={14} />,
          action: handleGoToTypeDefinition,
        },
        {
          label: 'Go to Implementations',
          shortcut: 'Ctrl+F12',
          icon: <Code size={14} />,
          action: handleGoToImplementations,
        },
        {
          label: 'Go to References',
          shortcut: 'Shift+F12',
          icon: <MapPin size={14} />,
          action: handleGoToReferences,
        },
        { label: '---' },
        {
          label: 'Go to Line/Column...',
          shortcut: 'Ctrl+G',
          icon: <Hash size={14} />,
          action: handleGoToLine,
        },
        {
          label: 'Go to Bracket',
          shortcut: 'Ctrl+Shift+\\',
          icon: <Code size={14} />,
          action: handleGoToBracket,
        },
        { label: '---' },
        {
          label: 'Next Problem',
          shortcut: 'F8',
          icon: <AlertCircle size={14} className="text-red-400" />,
          action: handleNextProblem,
        },
        {
          label: 'Previous Problem',
          shortcut: 'Shift+F8',
          icon: <AlertCircle size={14} className="text-red-400" />,
          action: handlePreviousProblem,
        },
        {
          label: 'Next Change',
          shortcut: 'Ctrl+Shift+F12',
          icon: <ArrowDown size={14} className="text-green-400" />,
          action: handleNextChange,
        },
        {
          label: 'Previous Change',
          shortcut: 'Ctrl+Shift+F11',
          icon: <ArrowUp size={14} className="text-green-400" />,
          action: handlePreviousChange,
        },
      ],
    },
    {
      id: 'run',
      label: 'Run',
      icon: <Play size={14} />,
      items: [
        {
          label: 'Start Debugging',
          icon: <Play size={14} />,
          shortcut: 'F5',
          action: onRun,
        },
        {
          label: 'Run Without Debugging',
          shortcut: 'Ctrl+F5',
          action: onRunWithoutDebugging,
        },
        {
          label: 'Stop Debugging',
          shortcut: 'Shift+F5',
          action: onStopDebugging,
        },
        { label: 'Restart Debugging', shortcut: 'Ctrl+Shift+F5' },
        { label: '---' },
        { label: 'Open Configurations' },
        { label: 'Add Configuration...' },
        { label: '---' },
        {
          label: 'Step Over',
          icon: <StepForward size={14} />,
          shortcut: 'F10',
          action: onStepOver,
        },
        {
          label: 'Step Into',
          icon: <StepForward size={14} />,
          shortcut: 'F11',
          action: onStepInto,
        },
        {
          label: 'Step Out',
          icon: <StepBack size={14} />,
          shortcut: 'Shift+F11',
          action: onStepOut,
        },
        { label: 'Continue', shortcut: 'F5' },
        { label: '---' },
        {
          label: 'Toggle Breakpoint',
          shortcut: 'F9',
          action: onToggleBreakpoint,
        },
        { label: 'New Breakpoint' },
        { label: 'Enable All Breakpoints' },
        { label: 'Disable All Breakpoints' },
        { label: 'Remove All Breakpoints' },
        { label: '---' },
        { label: 'Run Task', shortcut: 'Ctrl+Shift+B' },
      ],
    },
    {
      id: 'terminal',
      label: 'Terminal',
      icon: <Terminal size={14} />,
      items: [
        {
          label: 'New Terminal',
          shortcut: 'Ctrl+Shift+`',
          action: onNewTerminal,
        },
        { label: 'Split Terminal', shortcut: 'Ctrl+Shift+5', action: onSplitTerminal },
        { label: 'New Terminal Window', shortcut: 'Ctrl+Shift+Alt+', action: onNewTerminalWindow },
        { label: '---' },
        { label: 'Run Task...', shortcut: 'Ctrl+Shift+B', action: onRunTask },
        { label: 'Run Build Task...', shortcut: 'Ctrl+Shift+B', action: onRunBuildTask },
        { label: 'Run Active File', shortcut: 'Ctrl+Shift+Enter', action: onRunActiveFile },
        { label: 'Run Selected Text', shortcut: 'Ctrl+Shift+Enter', action: onRunSelectedText },
        { label: '---' },
        { label: 'Show Running Tasks...', action: onShowRunningTasks },
        { label: 'Restart Running Task...', action: onRestartRunningTask },
        { label: 'Terminate Task...', action: onTerminateTask },
        { label: '---' },
        { label: 'Configure Tasks...', action: onConfigureTasks },
        { label: 'Configure Default Build Task...', action: onConfigureBuildTask },
        { label: '---' },
        {
          label: 'Clear Terminal',
          shortcut: 'Ctrl+K',
          action: onClearTerminal,
        },
        { label: 'Kill Terminal', action: onKillTerminal },
      ],
    },
    {
      id: 'help',
      label: 'Help',
      icon: <HelpCircle size={14} />,
      items: [
        {
          label: 'Welcome',
          icon: <Info size={14} />,
          action: () => setShowWelcome(true),
        },
        {
          label: 'Show All Commands',
          shortcut: 'Ctrl+Shift+P',
          icon: <Command size={14} />,
          action: handleOpenCommandPalette,
        },
        { label: '---' },
        {
          label: 'Documentation',
          icon: <BookOpen size={14} />,
          action: handleOpenDocumentation,
        },
        {
          label: 'Editor Playground',
          icon: <Code size={14} />,
          action: () => setShowEditorPlayground(true),
        },
        {
          label: 'Open Walkthrough...',
          icon: <Users size={14} />,
          action: () => setShowWalkthrough(true),
        },
        {
          label: 'Show Release Notes',
          icon: <Gift size={14} />,
          action: () => setShowReleaseNotes(true),
        },
        {
          label: 'Get Started with Accessibility Features',
          icon: <Users size={14} />,
          action: () => setShowAccessibility(true),
        },
        {
          label: 'Ask CodeSync',
          icon: <Sparkles size={14} className="text-blue-500" />,
          action: handleAskCodeSync,
        },
        { label: '---' },
        {
          label: 'Keyboard Shortcuts Reference',
          icon: <Keyboard size={14} />,
          action: () => setShowKeyboardShortcuts(true),
        },
        {
          label: 'Video Tutorials',
          icon: <Video size={14} />,
          action: handleOpenYoutube,
        },
        {
          label: 'Tips and Tricks',
          icon: <Lightbulb size={14} />,
          action: () => setShowTipsAndTricks(true),
        },
        { label: '---' },
        {
          label: 'Join Us on YouTube',
          icon: <Youtube size={14} className="text-red-500" />,
          action: handleOpenYoutube,
        },
        {
          label: 'Search Feature Requests',
          icon: <Search size={14} />,
          action: handleOpenFeatureRequests,
        },
        {
          label: 'Report Issue',
          icon: <AlertCircle size={14} className="text-red-500" />,
          action: handleReportIssue,
        },
        { label: '---' },
        {
          label: 'View License',
          icon: <Lock size={14} />,
          action: () => setShowLicense(true),
        },
        {
          label: 'Privacy Statement',
          icon: <Shield size={14} />,
          action: () => setShowPrivacy(true),
        },
        { label: '---' },
        {
          label: 'Toggle Developer Tools',
          icon: <Code size={14} />,
          action: onToggleDevTools,
        },
        {
          label: 'Open Process Explorer',
          icon: <RefreshCw size={14} />,
          action: () => setShowProcessExplorer(true),
        },
        { label: '---' },
        {
          label: 'Check for Updates...',
          icon: <RefreshCw size={14} />,
          action: handleCheckForUpdates,
        },
        {
          label: 'About',
          icon: <Info size={14} />,
          action: () => setShowAbout(true),
        },
      ],
    },
  ];

  // ===== RENDER MENU ITEMS WITH PROPER SUBMENU POSITIONING =====
  const renderMenuItems = (items: MenuItem[], isSubmenu: boolean = false) => {
    return items.map((item, index) => {
      if (item.label === '---') {
        return <hr key={index} className="border-border my-1" />;
      }
      if (item.label === 'Clone Repository...' && !onCloneRepository) {
        return null;
      }

      // ===== Submenu (e.g. "Open Recent") — floating panel anchored to its own row =====
      if (item.items && item.items.length > 0) {
        const isSubOpen = openSubmenuLabel === item.label;
        return (
          <div
            key={index}
            className="relative"
            ref={(el) => (submenuRowRefs.current[item.label] = el)}
            onMouseEnter={() => openSubmenu(item.label)}
            onMouseLeave={() => closeSubmenu(item.label)}
          >
            <button
              type="button"
              className="flex items-center justify-between w-full px-3 py-1.5 text-xs hover:bg-btn-hover hover:text-primary transition-colors duration-150 rounded text-secondary"
            >
              <span className="flex items-center gap-2">
                {item.icon && <span className="text-secondary">{item.icon}</span>}
                {item.label}
              </span>
              <ChevronDown size={12} className="-rotate-90 text-secondary/50" />
            </button>
            {isSubOpen && submenuPos && (
              <div
                className="fixed min-w-[260px] max-w-[320px] bg-card border border-border rounded-md shadow-2xl z-[60] py-1.5 max-h-[70vh] overflow-y-auto"
                style={{
                  left: submenuPos.left,
                  top: submenuPos.top,
                }}
                onMouseEnter={() => {
                  if (timeoutRef.current) {
                    clearTimeout(timeoutRef.current);
                    timeoutRef.current = null;
                  }
                  setOpenSubmenuLabel(item.label);
                }}
                onMouseLeave={() => setOpenSubmenuLabel(null)}
              >
                {renderMenuItems(item.items, true)}
              </div>
            )}
          </div>
        );
      }

      const isAskCodeSync = item.label === 'Ask CodeSync';
      const isExit = item.label === 'Exit';
      const isClearRecent = item.label === 'Clear Recent Items';
      const isNoRecent = item.label === 'No recent folders or files';
      
      return (
        <button
          key={index}
          disabled={item.disabled}
          onClick={() => handleMenuItemClick(item.action)}
          className={`flex items-center justify-between w-full px-3 py-1.5 text-xs hover:bg-btn-hover hover:text-primary transition-colors duration-150 rounded ${
            isAskCodeSync ? 'text-blue-400 font-medium' : 'text-secondary'
          } ${isExit ? 'text-red-500 hover:text-red-400 hover:bg-red-500/10' : ''} ${
            isClearRecent ? 'text-red-400 hover:text-red-300 hover:bg-red-500/10' : ''
          } ${isNoRecent ? 'text-secondary/40 cursor-default hover:bg-transparent' : ''} ${
            item.disabled ? 'opacity-40 cursor-default hover:bg-transparent hover:text-secondary' : ''
          }`}
        >
          <span className="flex items-center gap-2">
            {item.icon && <span className="text-secondary">{item.icon}</span>}
            {item.label}
            {isAskCodeSync && (
              <span className="ml-1 text-[8px] bg-blue-500/20 text-blue-400 px-1.5 py-0.5 rounded-full font-normal">
                AI
              </span>
            )}
          </span>
          {item.shortcut && <span className="text-[10px] text-secondary/50">{item.shortcut}</span>}
        </button>
      );
    });
  };

  return (
    <>
      <div className="h-8 bg-topbar border-b border-border flex items-center px-2 gap-1 flex-shrink-0 no-drag">
        {/* Left: Menu items */}
        <div className="flex items-center gap-1">
          {menus.map((menu) => (
            <div
              key={menu.id}
              className="relative"
              ref={(el) => (menuRefs.current[menu.id] = el)}
              onMouseEnter={() => handleMenuEnter(menu.id)}
              onMouseLeave={handleMenuLeave}
            >
              <button
                onClick={() => handleMenuClick(menu.id)}
                className={`px-2.5 py-0.5 text-xs rounded transition-colors duration-150 ${
                  openMenu === menu.id
                    ? 'bg-btn-hover text-primary'
                    : 'text-secondary hover:text-primary hover:bg-btn-hover'
                }`}
              >
                {menu.label}
              </button>

              {openMenu === menu.id && (
                <div
                  className="absolute left-0 top-full mt-0.5 min-w-[240px] bg-card border border-border rounded-md shadow-lg z-50 py-1 max-h-[80vh] overflow-y-auto"
                  onMouseEnter={() => {
                    if (timeoutRef.current) {
                      clearTimeout(timeoutRef.current);
                      timeoutRef.current = null;
                    }
                  }}
                  onMouseLeave={handleMenuLeave}
                >
                  {renderMenuItems(menu.items)}
                </div>
              )}
            </div>
          ))}
        </div>

        {/* Center: Undo/Redo + VS Code-like Search / Command Palette button */}
        <div className="flex-1 flex justify-center items-center gap-1.5">
          <button
            onClick={onUndo}
            className="p-1 rounded hover:bg-btn-hover text-secondary hover:text-primary transition-colors duration-150"
            title="Undo (Ctrl+Z)"
          >
            <Undo size={13} />
          </button>
          <button
            onClick={onRedo}
            className="p-1 rounded hover:bg-btn-hover text-secondary hover:text-primary transition-colors duration-150"
            title="Redo (Ctrl+Y)"
          >
            <Redo size={13} />
          </button>
          <button
            onClick={() => setIsQuickOpenOpen(true)}
            className="flex items-center gap-3 px-5 py-1.5 rounded-md bg-btn hover:bg-btn-hover border border-border transition-all duration-200 group min-w-[280px] max-w-[500px] h-[30px]"
            title="Quick Open (Ctrl+P)"
          >
            <Search size={15} className="text-secondary group-hover:text-primary flex-shrink-0" />
            <span className="text-xs text-secondary group-hover:text-primary truncate font-normal">
              Search files by name...
            </span>
            <div className="ml-auto flex items-center gap-1.5 flex-shrink-0">
              <span className="text-[10px] text-secondary bg-card px-2 py-0.5 rounded-sm">
                Ctrl+P
              </span>
            </div>
          </button>
        </div>

        {/* Right: Quick actions & User Menu */}
        <div className="flex items-center gap-1">
          <button
            onClick={onRun}
            className="h-6 px-2.5 rounded bg-primary/20 hover:bg-primary/30 text-primary text-[10px] font-medium flex items-center gap-1 transition-colors duration-150"
            title="Run (F5)"
          >
            <Play size={12} />
            Run
          </button>
          <button
            onClick={onSave}
            className="p-1 rounded hover:bg-btn-hover text-secondary hover:text-primary transition-colors duration-150"
            title="Save (Ctrl+S)"
          >
            <Save size={13} />
          </button>
          <div className="w-px h-5 bg-border mx-1" />

          <button
            onClick={onToggleSidebar}
            className="p-1 rounded hover:bg-btn-hover text-secondary hover:text-primary transition-colors duration-150"
            title="Toggle Primary Side Bar (Ctrl+B)"
          >
            <PanelLeft size={15} />
          </button>
          <button
            onClick={onToggleTerminal}
            className="p-1 rounded hover:bg-btn-hover text-secondary hover:text-primary transition-colors duration-150"
            title="Toggle Panel (Ctrl+`)"
          >
            <PanelBottom size={15} />
          </button>
          <button
            onClick={onToggleAI}
            className="p-1 rounded hover:bg-btn-hover text-secondary hover:text-primary transition-colors duration-150"
            title="Toggle AI Assistant (Ctrl+Shift+A)"
          >
            <PanelRight size={15} />
          </button>

          <div className="w-px h-5 bg-border mx-1" />

          <div className="flex items-center gap-0.5 rounded px-0.5">
            <button
              onClick={() => SplitViewManager.splitRight()}
              className={`p-1 rounded hover:bg-btn-hover transition-colors duration-150 ${
                splitDirection === 'right' ? 'text-primary bg-primary/10' : 'text-secondary'
              }`}
              title="Split Editor Right"
            >
              <SplitSquareHorizontal size={14} />
            </button>
            <button
              onClick={() => SplitViewManager.splitDown()}
              className={`p-1 rounded hover:bg-btn-hover transition-colors duration-150 ${
                splitDirection === 'down' ? 'text-primary bg-primary/10' : 'text-secondary'
              }`}
              title="Split Editor Down"
            >
              <SplitSquareVertical size={14} />
            </button>
          </div>

          <div className="relative">
            <button
              onClick={() => setShowUserMenu(!showUserMenu)}
              className="flex items-center gap-1.5 p-0.5 rounded hover:bg-btn-hover transition-colors duration-150"
              title="User Menu"
            >
              <div
                className={`w-6 h-6 rounded-full flex items-center justify-center ${
                  isGuest ? 'bg-secondary/30' : 'bg-primary/20'
                }`}
              >
                <span
                  className={`text-[10px] font-semibold ${isGuest ? 'text-secondary' : 'text-primary'}`}
                >
                  {getUserInitials()}
                </span>
              </div>
              <ChevronDown size={12} className="text-secondary" />
            </button>

            {showUserMenu && (
              <>
                <div className="fixed inset-0 z-40" onClick={() => setShowUserMenu(false)} />
                <div className="absolute right-0 top-full mt-1 w-56 bg-card border border-border rounded-md shadow-lg z-50 overflow-hidden">
                  <div className="px-3 py-2 border-b border-border">
                    <p className="text-xs font-medium text-primary truncate">
                      {getUserDisplayName()}
                      {isGuest && (
                        <span className="ml-2 px-1.5 py-0.5 text-[8px] bg-secondary/20 text-secondary rounded-full font-medium">
                          Guest
                        </span>
                      )}
                    </p>
                    <p className="text-xs text-secondary/70 truncate">{getUserEmail()}</p>
                  </div>
                  <button
                    className="w-full px-3 py-2 text-left text-xs text-secondary hover:bg-btn-hover transition-colors duration-150 flex items-center gap-2"
                    title="Profile"
                  >
                    <User size={14} />
                    Profile
                  </button>
                  <button
                    onClick={onSettings}
                    className="w-full px-3 py-2 text-left text-xs text-secondary hover:bg-btn-hover transition-colors duration-150 flex items-center gap-2"
                    title="Settings"
                  >
                    <Settings size={14} />
                    Settings
                  </button>
                  <button
                    onClick={handleLogout}
                    className="w-full px-3 py-2 text-left text-xs text-red-500 hover:bg-red-500/10 transition-colors duration-150 flex items-center gap-2 border-t border-border"
                    title="Sign Out"
                  >
                    <LogOut size={14} />
                    Sign Out
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      </div>

      {/* Quick Open */}
      <QuickOpen
        isOpen={isQuickOpenOpen}
        onClose={() => setIsQuickOpenOpen(false)}
        onOpenFile={onOpenFileByPath}
        onGoToSymbol={onGoToSymbolInWorkspace}
        onGoToLine={onGoToLineInEditor}
        onRunCommand={onRunCommandByName}
        onOpenSearch={handleOpenSearch}
        files={files}
        recentFiles={recentFiles as any}
        symbols={symbols}
        commands={commands}
      />

      {/* View Modals */}
      <EditorLayoutModal
        isOpen={showEditorLayout}
        onClose={() => setShowEditorLayout(false)}
        onLayoutChange={handleLayoutChange}
        currentLayout={
          splitDirection === 'right'
            ? 'split-right'
            : splitDirection === 'down'
              ? 'split-down'
              : 'single'
        }
      />

      <ViewSettingsModal
        isOpen={showViewSettings}
        onClose={() => setShowViewSettings(false)}
        onToggleSetting={handleToggleViewSetting}
        settings={viewSettings}
      />

      <FullScreenModal
        isOpen={showFullScreenModal}
        onClose={() => setShowFullScreenModal(false)}
        isFullScreen={isFullScreen}
        onToggleFullScreen={handleToggleFullScreen}
      />

      <OpenViewModal
        isOpen={showOpenViewModal}
        onClose={() => setShowOpenViewModal(false)}
        onToggleSidebar={onToggleSidebar}
        onToggleTerminal={onToggleTerminal}
        onToggleAI={onToggleAI}
        onToggleRightSidebar={onToggleRightSidebar}
        onOpenSearch={handleOpenSearch}
        onOpenSourceControl={handleOpenSourceControl}
        onOpenDebug={handleOpenDebug}
        onOpenExtensions={handleOpenExtensions}
        onOpenProblems={handleOpenProblems}
        onOpenOutput={handleOpenOutput}
        onOpenDebugConsole={handleOpenDebugConsole}
        onOpenChat={handleOpenChat}
        onOpenBrowser={handleOpenBrowser}
      />

      {/* Help Modals */}
      <WelcomeModal isOpen={showWelcome} onClose={() => setShowWelcome(false)} />
      <ReleaseNotesModal isOpen={showReleaseNotes} onClose={() => setShowReleaseNotes(false)} />
      <KeyboardShortcutsModal
        isOpen={showKeyboardShortcuts}
        onClose={() => setShowKeyboardShortcuts(false)}
      />
      <AboutModal isOpen={showAbout} onClose={() => setShowAbout(false)} />
      <LicenseModal isOpen={showLicense} onClose={() => setShowLicense(false)} />
      <PrivacyModal isOpen={showPrivacy} onClose={() => setShowPrivacy(false)} />
      <AccessibilityModal isOpen={showAccessibility} onClose={() => setShowAccessibility(false)} />
      <WalkthroughModal isOpen={showWalkthrough} onClose={() => setShowWalkthrough(false)} />
      <TipsAndTricksModal isOpen={showTipsAndTricks} onClose={() => setShowTipsAndTricks(false)} />
      <EditorPlayground
        isOpen={showEditorPlayground}
        onClose={() => setShowEditorPlayground(false)}
      />
      <ProcessExplorer isOpen={showProcessExplorer} onClose={() => setShowProcessExplorer(false)} />

      {/* Go To Modals */}
      <GoToFileModal
        isOpen={showGoToFile}
        onClose={() => setShowGoToFile(false)}
        files={files}
        onFileSelect={(fileId) => {
          const file = files.find((f) => f.id === fileId);
          if (file && onOpenFileByPath) {
            onOpenFileByPath(file.path);
          }
          setShowGoToFile(false);
        }}
      />

      <GoToSymbolModal
        isOpen={showGoToSymbol}
        onClose={() => setShowGoToSymbol(false)}
        symbols={symbols}
        onSymbolSelect={(symbol) => {
          if (onGoToSymbolInWorkspace) {
            onGoToSymbolInWorkspace(symbol);
          }
          setShowGoToSymbol(false);
        }}
        currentFile={files.find((f) => f.id === 'active')?.path}
        mode={goToMode}
      />

      <GoToLineModal
        isOpen={showGoToLine}
        onClose={() => setShowGoToLine(false)}
        onGoToLine={handleGoToLineExecute}
        maxLine={currentLineCount || 1000}
        currentFile={files.find((f) => f.id === 'active')?.path}
      />

      <GoToDefinitionModal
        isOpen={showGoToDefinition}
        onClose={() => setShowGoToDefinition(false)}
        definitions={[
          {
            name: goToDefinitionSymbol || 'Example',
            file: 'src/example.ts',
            line: 42,
            type: 'Function',
            preview: 'function example() { return true; }',
          },
        ]}
        onSelect={(def) => {
          console.log('Selected definition:', def);
          if (onGoToLineInEditor) {
            onGoToLineInEditor(def.line);
          }
          setShowGoToDefinition(false);
        }}
        currentSymbol={goToDefinitionSymbol}
      />
    </>
  );
};

export default MenuBar;