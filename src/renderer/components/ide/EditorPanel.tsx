// src/renderer/components/ide/EditorPanel.tsx

import React, {
  useState,
  useRef,
  useCallback,
  useEffect,
  useMemo,
  forwardRef,
  useImperativeHandle,
} from 'react';
import { createPortal } from 'react-dom';
import Editor, { type OnMount } from '@monaco-editor/react';
import type * as monacoEditor from 'monaco-editor';
import { X, Circle, FileCode2, Plus, FolderOpen, Sparkles, GitBranch, Folder, Pin, Terminal as TerminalIcon } from 'lucide-react';
import { getFileIcon } from '../../utils/fileIcons';
import { useIconThemeId } from '../../modules/theme-manager';
import { setFormattingUiHooks } from '../../modules/prettier-formatter';
import { setupEmmet } from '../../modules/editor/emmet';
import Breadcrumbs from './Breadcrumbs';
import { BreadcrumbItem as BreadcrumbItemType } from '../../modules/breadcrumb/types';
import { getMonacoTheme } from '../../monacoSetup';
import SearchEditor from './SearchEditor';
import { SettingsStore } from '../../modules/settings';
import { SettingsEditor } from '../../modules/settings';
import { ProfilesEditor } from '../../modules/profiles';
import { KeyboardShortcutsEditor } from '../../modules/keyboard-shortcuts';
import { SettingsJsonEditor } from '../../modules/settings';
import ImagePreview from './ImagePreview';
import TabContextMenu from './TabContextMenu';
import ConfirmDialog from './ConfirmDialog';
import { recordLastEditLocation, setActiveEditor, unregisterEditor } from './editorAccess';
import { attachInlineDiagnostics, configureProjectCssDiagnostics } from './InlineDiagnostics';
import BreakpointManager, { BREAKPOINT_STYLES } from './BreakpointManager';
import WebView from './WebView';
import { bindSharedDocument } from '../../modules/team-collaboration/services/sharedDocumentBinding';
import { EditorTypingReporter } from '../../modules/team-collaboration/services/editorTypingReporter';
import { socketService } from '../../modules/team-collaboration/services/socketService';
import MonacoDiffView from './MonacoDiffView';
import TerminalManager from '../terminal/TerminalManager';
import type { TerminalSession } from '../../store/terminalStore';

export interface OpenFile {
  id: string;
  path: string;
  name: string;
  language: string;
  content: string;
  isDirty: boolean;
  isUntitled?: boolean;
  diffPayload?: {
    fileName: string;
    label: string;
    oldContent: string;
    newContent: string;
    diffLanguage: string;
  };
  isImage?: boolean;
  imageSrc?: string;
  imageMimeType?: string;
  imageSize?: number;
  isPinned?: boolean;
  isShared?: boolean;
  sharedRoomId?: string;
  sharedPath?: string;
  // ===== WEBVIEW SUPPORT =====
  isWebview?: boolean;
  webviewUrl?: string;
}

export interface RecentFile {
  id: string;
  name: string;
  path: string;
}

interface EditorPanelProps {
  openFiles: OpenFile[];
  visibleFileIds?: string[];
  activeFileId: string | null;
  onSelectTab: (id: string) => void;
  onCloseTab: (id: string) => void;
  onContentChange: (id: string, content: string) => void;
  onSave: (id: string) => void;
  onReorderTabs?: (fromId: string, toId: string) => void;
  tabOrder?: string[];
  onReorderEditorTabs?: (fromId: string, toId: string) => void;
  onNewFile?: () => void;
  onCreateUntitledFile?: () => void;
  onOpenFolder?: () => void;
  onAskAI?: () => void;
  onCloneRepository?: () => void;
  onOpenRecentFile?: (path: string) => void;
  onRemoveRecentFile?: (path: string) => void;
  onFormattingError?: (filePath: string, message: string) => void;
  onFileNavigate?: (path: string) => void;
  onFolderNavigate?: (path: string) => void;
  onSymbolNavigate?: (symbol: BreadcrumbItemType) => void;
  formatOnPaste?: boolean;
  workspaceName?: string;
  recentFiles?: RecentFile[];
  fileTree?: any[];
  onEditorMount?: (editor: any, monaco: any) => void;
  onBreakpointsChange?: (filePath: string, lines: number[]) => void;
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
    role: 'owner' | 'editor' | 'viewer';
  } | null;
  terminalTabOpen?: boolean;
  terminalTabActive?: boolean;
  activeEditorTerminalId?: string | null;
  terminalSessions?: TerminalSession[];
  onSelectTerminalTab?: (id: string) => void;
  onCloseTerminalTab?: (id: string) => void;
}

export interface EditorPanelHandle {
  undo: () => void;
  redo: () => void;
  getPosition: () => { lineNumber: number; column: number } | null;
  getDiagnosticsCount: () => { errors: number; warnings: number };
  getEOL: () => 'LF' | 'CRLF';
  onStatusChange: (
    cb: (status: {
      position: { lineNumber: number; column: number } | null;
      errors: number;
      warnings: number;
      eol: 'LF' | 'CRLF';
    }) => void
  ) => () => void;
  goToLine: (line: number) => void;
  getBreakpoints: () => number[];
  toggleBreakpoint: (line: number) => void;
  clearBreakpoints: () => void;
}

// ============================================================
// FIXED: expanded to cover the full language list offered in
// LanguageModal (previously only ~10 extensions were recognized,
// everything else silently fell back to 'plaintext'). Also handles
// bare `Dockerfile` (no extension) via a filename check.
// ============================================================
export function languageFromFileName(fileName: string): string {
  // Dockerfile has no extension — check the bare filename first.
  const base = fileName.split(/[/\\]/).pop() || fileName;
  if (/^dockerfile(\..+)?$/i.test(base)) {
    return 'dockerfile';
  }

  const ext = fileName.split('.').pop()?.toLowerCase();
  switch (ext) {
    case 'ts':
    case 'tsx':
      return 'typescript';
    case 'js':
    case 'mjs':
    case 'cjs':
    case 'jsx':
      return 'javascript';
    case 'json':
      return 'json';
    case 'css':
    case 'pcss':
    case 'postcss':
      return 'css';
    case 'scss':
      return 'scss';
    case 'less':
      return 'less';
    case 'html':
    case 'htm':
      return 'html';
    case 'md':
    case 'markdown':
      return 'markdown';
    case 'py':
      return 'python';
    case 'yml':
    case 'yaml':
      return 'yaml';
    case 'xml':
      return 'xml';
    case 'sql':
      return 'sql';
    case 'java':
      return 'java';
    case 'cs':
      return 'csharp';
    case 'cpp':
    case 'cc':
    case 'cxx':
    case 'h':
    case 'hpp':
      return 'cpp';
    case 'go':
      return 'go';
    case 'rs':
      return 'rust';
    case 'php':
      return 'php';
    case 'rb':
      return 'ruby';
    case 'swift':
      return 'swift';
    case 'kt':
    case 'kts':
      return 'kotlin';
    case 'dart':
      return 'dart';
    case 'sh':
    case 'bash':
      return 'shell';
    case 'ps1':
      return 'powershell';
    case 'graphql':
    case 'gql':
      return 'graphql';
    default:
      return 'plaintext';
  }
}

export function createDiffOpenFile(
  filePath: string,
  fileName: string,
  oldContent: string,
  newContent: string,
  label: string
): OpenFile {
  return {
    id: `diff-${filePath}-${Date.now()}`,
    path: filePath,
    name: `${fileName} (${label}) \u2194 ${fileName}`,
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
}

let styleElement: HTMLStyleElement | null = null;

const injectSmoothScrollStyles = (isDark: boolean) => {
  if (styleElement) {
    styleElement.remove();
    styleElement = null;
  }

  styleElement = document.createElement('style');
  styleElement.textContent = `
    .monaco-scrollable-element {
      scroll-behavior: smooth !important;
    }
    .monaco-editor .view-lines {
      will-change: transform;
    }

    .monaco-editor .scrollbar.vertical,
    .monaco-editor .scrollbar.horizontal {
      transition: opacity 0.15s ease-out;
    }
    .monaco-editor .scrollbar.vertical .slider {
      width: 6px !important;
      border-radius: 3px !important;
      background: ${isDark ? 'rgba(255, 255, 255, 0.18)' : 'rgba(0, 0, 0, 0.18)'} !important;
      transition: background 0.12s ease-out;
    }
    .monaco-editor .scrollbar.horizontal .slider {
      height: 6px !important;
      border-radius: 3px !important;
      background: ${isDark ? 'rgba(255, 255, 255, 0.18)' : 'rgba(0, 0, 0, 0.18)'} !important;
      transition: background 0.12s ease-out;
    }
    .monaco-editor .scrollbar .slider:hover {
      background: ${isDark ? 'rgba(255, 255, 255, 0.38)' : 'rgba(0, 0, 0, 0.38)'} !important;
    }
    .monaco-editor .scrollbar .slider.active {
      background: ${isDark ? 'rgba(255, 255, 255, 0.5)' : 'rgba(0, 0, 0, 0.5)'} !important;
    }
    .monaco-editor .scrollbar {
      background: transparent !important;
    }

    .recent-files-scroll {
      scrollbar-width: none !important;
      -ms-overflow-style: none !important;
    }
    .recent-files-scroll::-webkit-scrollbar {
      display: none !important;
      width: 0 !important;
      height: 0 !important;
      background: transparent !important;
    }
    .recent-files-scroll::-webkit-scrollbar-track {
      display: none !important;
      background: transparent !important;
    }
    .recent-files-scroll::-webkit-scrollbar-thumb {
      display: none !important;
      background: transparent !important;
    }

    .monaco-editor {
      border-radius: 0 0 12px 12px !important;
      overflow: hidden !important;
    }
    .monaco-editor .overflow-guard {
      border-radius: 0 0 12px 12px !important;
    }
    .monaco-editor .monaco-scrollable-element {
      border-radius: 0 0 12px 12px !important;
    }

    .monaco-editor,
    .monaco-editor .overflow-guard,
    .monaco-editor .monaco-scrollable-element,
    .monaco-editor .view-lines,
    .monaco-editor .view-line {
      transition: background-color 0.3s ease, color 0.3s ease !important;
    }

    /* CRITICAL FIX: Force editor to accept keyboard input */
    .monaco-editor {
      pointer-events: auto !important;
    }
    .monaco-editor .view-line {
      pointer-events: auto !important;
    }
    .monaco-editor .inputarea {
      pointer-events: auto !important;
      opacity: 1 !important;
      position: absolute !important;
      top: 0 !important;
      left: 0 !important;
      width: 1px !important;
      height: 1px !important;
    }
    .monaco-editor .monaco-scrollable-element {
      pointer-events: auto !important;
    }
    .monaco-editor .overflow-guard {
      pointer-events: auto !important;
    }
    .monaco-editor .cursors-layer {
      pointer-events: none !important;
    }

    ${BREAKPOINT_STYLES}
  `;
  document.head.appendChild(styleElement);
};

const panelSurfaceStyle: React.CSSProperties = {
  background: 'color-mix(in srgb, var(--ide-background, #1e1e1e) 85%, transparent)',
  backdropFilter: 'blur(8px)',
  borderRadius: '12px',
  margin: '4px',
  border: '1px solid var(--vsc-side-bar-border, var(--ide-border, #2d2d2d))',
  boxShadow: '0 4px 24px rgba(0, 0, 0, 0.08), 0 1px 4px rgba(0, 0, 0, 0.04)',
};

const cardBubbleStyle: React.CSSProperties = {
  backdropFilter: 'blur(8px)',
  background: 'color-mix(in srgb, var(--ide-card, #252526) 60%, transparent)',
  border: '1px solid var(--vsc-side-bar-border, var(--ide-border, #2d2d2d))',
};

const ghostButtonStyle: React.CSSProperties = {
  backdropFilter: 'blur(4px)',
  background: 'color-mix(in srgb, var(--ide-btn, #2a2a2a) 55%, transparent)',
  border: '1px solid var(--vsc-side-bar-border, var(--ide-border, #2d2d2d))',
};

const recentRowStyle: React.CSSProperties = {
  backdropFilter: 'blur(4px)',
  background: 'color-mix(in srgb, var(--ide-btn, #2a2a2a) 30%, transparent)',
  border: '1px solid transparent',
};

const tabBarStyle: React.CSSProperties = {
  background: 'color-mix(in srgb, var(--ide-topbar, #252526) 45%, transparent)',
  backdropFilter: 'blur(4px)',
  borderBottom: '1px solid var(--vsc-side-bar-border, var(--ide-border, #2d2d2d))',
};

function activeTabStyle(isActive: boolean): React.CSSProperties {
  return {
    backdropFilter: isActive ? 'blur(4px)' : 'none',
    background: isActive
      ? 'color-mix(in srgb, var(--ide-accent, #007acc) 16%, transparent)'
      : 'transparent',
    boxShadow: isActive
      ? 'inset 0 -2px 0 0 var(--vsc-tab-active-border-top, var(--ide-accent, #007acc))'
      : 'none',
  };
}

function flattenFileTree(tree: any[]): Array<{ id: string; name: string; path: string; type: 'file' | 'folder' }> {
  const result: Array<{ id: string; name: string; path: string; type: 'file' | 'folder' }> = [];

  const traverse = (node: any) => {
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

async function copyToClipboard(text: string): Promise<void> {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return;
    }
  } catch {
    // fall through to legacy path
  }
  try {
    const el = document.createElement('textarea');
    el.value = text;
    el.style.position = 'fixed';
    el.style.opacity = '0';
    document.body.appendChild(el);
    el.select();
    document.execCommand('copy');
    document.body.removeChild(el);
  } catch {
    // best effort only
  }
}

function toRelativePath(fullPath: string, root?: string): string {
  if (!root) return fullPath;
  const normalize = (p: string) => p.replace(/\\/g, '/').replace(/\/+$/, '');
  const nRoot = normalize(root);
  const nPath = normalize(fullPath);
  if (nPath.startsWith(nRoot + '/')) return nPath.slice(nRoot.length + 1);
  if (nPath === nRoot) return '';
  return fullPath;
}

const DiffTabContent: React.FC<{ payload: NonNullable<OpenFile['diffPayload']>; theme: string }> = ({
  payload,
  theme,
}) => {
  const handleDiffMount = useCallback((editor: monacoEditor.editor.IStandaloneDiffEditor) => {
    editor.updateOptions({
      renderSideBySide: true,
      readOnly: true,
      renderOverviewRuler: true,
      ignoreTrimWhitespace: false,
      renderIndicators: true,
      originalEditable: false,
      minimap: { enabled: false },
      fontFamily: 'Consolas, "Courier New", monospace',
      fontSize: 13,
      lineHeight: 1.5,
      scrollBeyondLastLine: false,
    });
  }, []);

  return (
    <div className="h-full flex flex-col" style={{ background: 'var(--ide-background, #1e1e1e)' }}>
      <div
        className="flex items-center gap-2 px-3 py-1.5 text-[12px] flex-shrink-0"
        style={{
          borderBottom: '1px solid var(--vsc-side-bar-border, #2d2d2d)',
          color: 'var(--vsc-foreground)',
          background: 'var(--ide-topbar, #252526)',
        }}
      >
        <span className="opacity-90">{payload.fileName}</span>
        <span className="opacity-50">({payload.label})</span>
        <span className="opacity-50">&#8596;</span>
        <span className="opacity-90">{payload.fileName}</span>
      </div>
      <div className="flex-1 overflow-hidden">
        <MonacoDiffView
          language={payload.diffLanguage}
          original={payload.oldContent}
          modified={payload.newContent}
          theme={theme}
          onMount={handleDiffMount}
          options={{
            readOnly: true,
            renderSideBySide: true,
            automaticLayout: true,
          }}
        />
      </div>
    </div>
  );
};

const EditorPanel = forwardRef<EditorPanelHandle, EditorPanelProps>(
  (
    {
      openFiles: allOpenFiles,
      visibleFileIds,
      activeFileId,
      onSelectTab,
      onCloseTab,
      onContentChange,
      onSave,
      onReorderTabs,
      tabOrder = [],
      onReorderEditorTabs,
      onNewFile,
      onCreateUntitledFile,
      onOpenFolder,
      onAskAI,
      onCloneRepository,
      onOpenRecentFile,
      onRemoveRecentFile,
      onFormattingError,
      onFileNavigate,
      onFolderNavigate,
      onSymbolNavigate,
      formatOnPaste = true,
      workspaceName = 'Workspace',
      recentFiles = [],
      fileTree = [],
      onEditorMount,
      onBreakpointsChange,
      onCloseOtherTabs,
      onCloseTabsToRight,
      onCloseSavedTabs,
      onCloseAllTabs,
      onTogglePinTab,
      onSplitRight,
      onAddFileToChat,
      onFindFileReferences,
      workspaceRoot,
      collaborationSession,
      terminalTabOpen = false,
      terminalTabActive = false,
      activeEditorTerminalId = null,
      terminalSessions = [],
      onSelectTerminalTab,
      onCloseTerminalTab,
    },
    ref
  ) => {
    const iconThemeId = useIconThemeId();
    const openFiles = useMemo(
      () =>
        visibleFileIds ? allOpenFiles.filter((f) => visibleFileIds.includes(f.id)) : allOpenFiles,
      [allOpenFiles, visibleFileIds]
    );

    const [dragTabKey, setDragTabKey] = useState<string | null>(null);
    const [dragOverTabKey, setDragOverTabKey] = useState<string | null>(null);
    const draggingRef = useRef<string | null>(null);
    const editorRef = useRef<monacoEditor.editor.IStandaloneCodeEditor | null>(null);
    const monacoRef = useRef<typeof monacoEditor | null>(null);
    const [editorMountEpoch, setEditorMountEpoch] = useState(0);
    const statusListenersRef = useRef<
      Set<
        (status: {
          position: { lineNumber: number; column: number } | null;
          errors: number;
          warnings: number;
          eol: 'LF' | 'CRLF';
        }) => void
      >
    >(new Set());
    const formattingErrorRef = useRef(onFormattingError);
    const contentChangeTimeoutRef = useRef<NodeJS.Timeout | null>(null);
    const activeFileIdRef = useRef(activeFileId);
    const isUpdatingContentRef = useRef(false);
    const isEditorReadyRef = useRef(false);
    const breakpointManagerRef = useRef<BreakpointManager | null>(null);
    const isEditorFocusedRef = useRef(false);
    const markerDisposableRef = useRef<any>(null);

    const [contextMenu, setContextMenu] = useState<{
      x: number;
      y: number;
      file: OpenFile;
      index: number;
    } | null>(null);
    const [editorContextMenu, setEditorContextMenu] = useState<{ x: number; y: number } | null>(null);
    const [minimapHoverData, setMinimapHoverData] = useState<{
      visible: boolean;
      top: number;
      arrowTop: number;
      startLine: number;
      endLine: number;
      lines: { lineNum: number; text: string; isTarget: boolean }[];
    } | null>(null);
    const [pendingCloseFile, setPendingCloseFile] = useState<OpenFile | null>(null);
    const [pinnedIds, setPinnedIds] = useState<Set<string>>(new Set());

    const activeFile = openFiles.find((f) => f.id === activeFileId) ?? null;
    const isDiffTab = activeFile?.language === 'diff' && !!activeFile.diffPayload;
    const isImageTab = activeFile?.language === 'image' && !!activeFile.isImage;
    const isWebViewTab = activeFile?.language === 'webview' && !!activeFile.isWebview;

    const [monacoTheme, setMonacoTheme] = useState<string>(() => getMonacoTheme());
    const [isDarkTheme, setIsDarkTheme] = useState<boolean>(() => {
      const theme = getMonacoTheme();
      return theme === 'vs-dark' || theme.includes('dark');
    });

    const getBreakpointManager = useCallback(() => {
      if (!breakpointManagerRef.current) {
        breakpointManagerRef.current = BreakpointManager.getInstance();
      }
      return breakpointManagerRef.current;
    }, []);

    useEffect(() => {
      const manager = getBreakpointManager();
      if (editorRef.current && monacoRef.current) {
        manager.initialize(editorRef.current, monacoRef.current);
      }
    }, [getBreakpointManager]);

    const getBreakpoints = useCallback((): number[] => {
      if (!activeFile) return [];
      const manager = getBreakpointManager();
      const bps = manager.getBreakpoints(activeFile.path);
      return bps.filter(bp => bp.enabled).map(bp => bp.line).sort((a, b) => a - b);
    }, [activeFile, getBreakpointManager]);

    const toggleBreakpoint = useCallback((line: number) => {
      if (!activeFile) return;
      const manager = getBreakpointManager();
      manager.toggleBreakpoint(line);

      if (onBreakpointsChange) {
        const bps = manager.getBreakpoints(activeFile.path);
        const lines = bps.filter(bp => bp.enabled).map(bp => bp.line).sort((a, b) => a - b);
        onBreakpointsChange(activeFile.path, lines);
      }
    }, [activeFile, getBreakpointManager, onBreakpointsChange]);

    const clearBreakpoints = useCallback(() => {
      if (!activeFile) return;
      const manager = getBreakpointManager();
      manager.clearBreakpoints(activeFile.path);

      if (onBreakpointsChange) {
        onBreakpointsChange(activeFile.path, []);
      }
    }, [activeFile, getBreakpointManager, onBreakpointsChange]);

    useEffect(() => {
      const manager = getBreakpointManager();
      const unsubscribe = manager.addListener((event) => {
        if (event.type === 'updated' || event.type === 'cleared') {
          if (onBreakpointsChange && activeFile) {
            const bps = manager.getBreakpoints(activeFile.path);
            const lines = bps.filter(bp => bp.enabled).map(bp => bp.line).sort((a, b) => a - b);
            onBreakpointsChange(activeFile.path, lines);
          }
        }
      });
      return () => unsubscribe();
    }, [activeFile, getBreakpointManager, onBreakpointsChange]);

    // FIX: re-focus after window focus
    useEffect(() => {
      const handleWindowFocus = () => {
        if (editorRef.current && isEditorReadyRef.current && !isDiffTab && !isImageTab && !isWebViewTab) {
          requestAnimationFrame(() => {
            try {
              editorRef.current?.updateOptions({
                readOnly: Boolean(activeFile?.isShared && collaborationSession?.role === 'viewer'),
                domReadOnly: Boolean(activeFile?.isShared && collaborationSession?.role === 'viewer'),
              });
              editorRef.current?.focus();
            } catch (e) {
              // ignore
            }
          });
        }
      };

      window.addEventListener('focus', handleWindowFocus);
      return () => window.removeEventListener('focus', handleWindowFocus);
    }, [activeFile?.isShared, collaborationSession?.role, isDiffTab, isImageTab, isWebViewTab]);

    useEffect(() => {
      const observer = new MutationObserver(() => {
        const newTheme = getMonacoTheme();
        const isDark = newTheme === 'vs-dark' || newTheme.includes('dark');

        setMonacoTheme(newTheme);
        setIsDarkTheme(isDark);

        if (editorRef.current) {
          try {
            const monaco = (window as any).monaco;
            if (monaco) {
              monaco.editor.setTheme(newTheme);
            }
          } catch (error) {
            // Ignore
          }
        }

        injectSmoothScrollStyles(isDark);
      });

      observer.observe(document.documentElement, {
        attributes: true,
        attributeFilter: ['data-theme-kind', 'data-theme-id', 'data-theme'],
      });

      const handleThemeChanged = (event: CustomEvent) => {
        const { isDark } = event.detail || {};
        if (isDark !== undefined) {
          const newTheme = isDark ? 'vs-dark' : 'vs-light';
          setMonacoTheme(newTheme);
          setIsDarkTheme(isDark);

          if (editorRef.current) {
            try {
              const monaco = (window as any).monaco;
              if (monaco) {
                monaco.editor.setTheme(newTheme);
              }
            } catch (error) {
              // Ignore
            }
          }
          injectSmoothScrollStyles(isDark);
        }
      };

      window.addEventListener('themeChanged', handleThemeChanged as EventListener);

      return () => {
        observer.disconnect();
        window.removeEventListener('themeChanged', handleThemeChanged as EventListener);
      };
    }, []);

    useEffect(() => {
      injectSmoothScrollStyles(isDarkTheme);
    }, []);

    useEffect(() => {
      activeFileIdRef.current = activeFileId;
      if (
        !activeFile ||
        isDiffTab ||
        isImageTab ||
        isWebViewTab ||
        !editorRef.current ||
        !monacoRef.current ||
        !isEditorReadyRef.current
      ) {
        return;
      }

      const editor = editorRef.current;
      const monaco = monacoRef.current;
      const modelUri = monaco.Uri.parse(
        `inmemory://c2x/${encodeURIComponent(activeFile.path || activeFile.id)}`,
      );
      let model = monaco.editor.getModel(modelUri);
      const language = activeFile.language === 'tsx'
        ? 'typescript'
        : activeFile.language === 'jsx'
          ? 'javascript'
          : activeFile.language;
      if (!model) {
        model = monaco.editor.createModel(activeFile.content, language, modelUri);
      } else if (model.getLanguageId() !== language) {
        monaco.editor.setModelLanguage(model, language);
      }
      if (editor.getModel() !== model) {
        editor.setModel(model);
      }
      setActiveEditor(editor, monaco);
      if (model.getValue() !== activeFile.content && !activeFile.isDirty) {
        isUpdatingContentRef.current = true;
        model.setValue(activeFile.content);
        window.setTimeout(() => {
          isUpdatingContentRef.current = false;
        }, 50);
      }
    }, [activeFileId, activeFile, isDiffTab, isImageTab, isWebViewTab]);

    // Reset editor refs when no active file
    useEffect(() => {
      if (!activeFile) {
        editorRef.current = null;
        monacoRef.current = null;
        isEditorReadyRef.current = false;
        activeFileIdRef.current = null;
      }
    }, [activeFile]);

    const handleEditorChange = useCallback(
      (value: string | undefined) => {
        if (!activeFile) return;

        if (contentChangeTimeoutRef.current) {
          clearTimeout(contentChangeTimeoutRef.current);
          contentChangeTimeoutRef.current = null;
        }

        contentChangeTimeoutRef.current = setTimeout(() => {
          if (activeFile.content !== (value ?? '')) {
            onContentChange(activeFile.id, value ?? '');
          }
          contentChangeTimeoutRef.current = null;
        }, 50);
      },
      [activeFile, onContentChange]
    );

    useEffect(() => {
      return () => {
        if (contentChangeTimeoutRef.current) {
          clearTimeout(contentChangeTimeoutRef.current);
          contentChangeTimeoutRef.current = null;
        }
      };
    }, []);

    // ===== FIXED: computeStatus - count ALL markers from all files =====
    const computeStatus = useCallback(() => {
      const editor = editorRef.current;
      const monacoNs = monacoRef.current;
      if (!editor || !monacoNs) {
        return {
          position: null as { lineNumber: number; column: number } | null,
          errors: 0,
          warnings: 0,
          eol: 'LF' as 'LF' | 'CRLF',
        };
      }
      const pos = editor.getPosition();
      const model = editor.getModel();
      let errors = 0;
      let warnings = 0;
      
      // ===== FIX: Get ALL markers from all models =====
      if (monacoNs.editor) {
        try {
          // Get all markers from all models
          const allMarkers = monacoNs.editor.getModelMarkers({});
          console.log('[EditorPanel] Total markers found:', allMarkers.length);
          
          for (const m of allMarkers) {
            if (m.severity === monacoNs.MarkerSeverity.Error) {
              errors++;
            } else if (m.severity === monacoNs.MarkerSeverity.Warning) {
              warnings++;
            }
          }
        } catch (e) {
          console.warn('[EditorPanel] Error getting markers:', e);
        }
      }
      
      const eol = model?.getEOL() === '\r\n' ? 'CRLF' : ('LF' as 'LF' | 'CRLF');
      
      console.log('[EditorPanel] Status - Errors:', errors, 'Warnings:', warnings);
      
      return {
        position: pos ? { lineNumber: pos.lineNumber, column: pos.column } : null,
        errors,
        warnings,
        eol,
      };
    }, []);

    const broadcastStatus = useCallback(() => {
      const status = computeStatus();
      statusListenersRef.current.forEach((cb) => cb(status));
    }, [computeStatus]);

    useImperativeHandle(
      ref,
      () => ({
        undo: () => {
          const editor = editorRef.current;
          if (!editor) return;
          requestAnimationFrame(() => {
            editor.focus();
          });
          editor.trigger('menu', 'undo', null);
        },
        redo: () => {
          const editor = editorRef.current;
          if (!editor) return;
          requestAnimationFrame(() => {
            editor.focus();
          });
          editor.trigger('menu', 'redo', null);
        },
        getPosition: () => computeStatus().position,
        getDiagnosticsCount: () => {
          const { errors, warnings } = computeStatus();
          return { errors, warnings };
        },
        getEOL: () => computeStatus().eol,
        onStatusChange: (cb) => {
          statusListenersRef.current.add(cb);
          cb(computeStatus());
          return () => {
            statusListenersRef.current.delete(cb);
          };
        },
        goToLine: (line: number) => {
          const editor = editorRef.current;
          if (!editor) return;
          const model = editor.getModel();
          if (!model) return;
          const lineCount = model.getLineCount();
          if (line < 1 || line > lineCount) {
            console.warn(`Line ${line} is out of range (1-${lineCount})`);
            return;
          }
          editor.setPosition({ lineNumber: line, column: 1 });
          editor.revealLine(line, 1);
          requestAnimationFrame(() => {
            editor.focus();
          });
        },
        getBreakpoints,
        toggleBreakpoint,
        clearBreakpoints,
      }),
      [computeStatus, getBreakpoints, toggleBreakpoint, clearBreakpoints]
    );

    useEffect(() => {
      formattingErrorRef.current = onFormattingError;
    }, [onFormattingError]);

    useEffect(() => {
      setFormattingUiHooks({
        onFormattingComplete: (filePath: string, changed: boolean) => {
          window.dispatchEvent(new CustomEvent('codesync:output-message', {
            detail: {
              message: changed
                ? `Prettier formatted ${filePath}.`
                : `Prettier: no changes needed for ${filePath}.`,
            },
          }));
        },
        onFormattingError: (filePath: string, message: string) => {
          formattingErrorRef.current?.(filePath, message);
        },
      });
    }, []);

    const handleEditorMount: OnMount = useCallback(
      (editor, monaco) => {
        editorRef.current = editor;
        monacoRef.current = monaco;
        isEditorReadyRef.current = true;
        setEditorMountEpoch((epoch) => epoch + 1);

        setActiveEditor(editor, monaco);
        attachInlineDiagnostics(editor, monaco);
        console.log('🔥 Editor mounted and stored!');

        const container = editor.getContainerDomNode();
        if (container) {
          (container as any).__editor = editor;
          (container as any)._editor = editor;
          (window as any).__activeEditor = editor;
          console.log('✅ Editor exposed to DOM for GoToLine');

          let hoverTimer: NodeJS.Timeout | null = null;
          let isHoveringMinimap = false;

          const handleMinimapMouseMove = (e: MouseEvent) => {
            const minimapEl = container.querySelector('.minimap') as HTMLElement;
            if (!minimapEl) return;
            const rect = minimapEl.getBoundingClientRect();
            const mouseY = e.clientY;

            const isInMinimap = mouseY >= rect.top && mouseY <= rect.bottom && e.clientX >= rect.left - 90 && e.clientX <= rect.right + 10;

            if (isInMinimap) {
              const model = editor.getModel();
              if (!model) return;
              const lineCount = model.getLineCount();
              const ratio = (mouseY - rect.top) / rect.height;
              const targetLine = Math.max(1, Math.min(lineCount, Math.round(ratio * lineCount)));

              const containerHeight = container.clientHeight || 800;
              const popupHeight = 240;
              const arrowOffset = 24;

              const rawTop = mouseY - rect.top - arrowOffset;
              const maxTop = containerHeight - popupHeight - 60;
              const newTop = Math.max(10, Math.min(maxTop, rawTop));

              const arrowTop = Math.max(16, Math.min(popupHeight - 24, (mouseY - rect.top) - newTop));

              const paddingTop = 16;
              const lineHeight = 26;
              const estimatedIndex = Math.max(0, Math.min(10, Math.round((arrowTop - paddingTop) / lineHeight)));

              const totalLinesToShow = 10;
              let startLine = targetLine - estimatedIndex;
              startLine = Math.max(1, Math.min(startLine, lineCount - totalLinesToShow));
              let endLine = Math.min(lineCount, startLine + totalLinesToShow);

              const lines: NonNullable<typeof minimapHoverData>['lines'] = [];
              for (let i = startLine; i <= endLine; i++) {
                lines.push({ lineNum: i, text: model.getLineContent(i), isTarget: i === targetLine });
              }

              if (!isHoveringMinimap) {
                isHoveringMinimap = true;
                if (hoverTimer) clearTimeout(hoverTimer);
                hoverTimer = setTimeout(() => {
                  setMinimapHoverData({
                    visible: true,
                    top: newTop,
                    arrowTop,
                    startLine,
                    endLine,
                    lines,
                  });
                }, 2000); // 2 seconds hover delay
              } else {
                setMinimapHoverData(prev => prev?.visible ? {
                  visible: true,
                  top: newTop,
                  arrowTop,
                  startLine,
                  endLine,
                  lines,
                } : prev);
              }
            } else {
              isHoveringMinimap = false;
              if (hoverTimer) {
                clearTimeout(hoverTimer);
                hoverTimer = null;
              }
              setMinimapHoverData(null);
            }
          };

          const handleMinimapMouseLeave = () => {
            isHoveringMinimap = false;
            if (hoverTimer) {
              clearTimeout(hoverTimer);
              hoverTimer = null;
            }
            setMinimapHoverData(null);
          };

          const handleMinimapClick = (e: MouseEvent) => {
            const minimapEl = container.querySelector('.minimap') as HTMLElement;
            if (!minimapEl) return;
            const rect = minimapEl.getBoundingClientRect();
            if (e.clientX >= rect.left - 80 && e.clientX <= rect.right + 10) {
              const model = editor.getModel();
              if (!model) return;
              const lineCount = model.getLineCount();
              const ratio = (e.clientY - rect.top) / rect.height;
              const targetLine = Math.max(1, Math.min(lineCount, Math.round(ratio * lineCount)));
              editor.revealLineInCenter(targetLine);
              editor.setPosition({ lineNumber: targetLine, column: 1 });
              editor.focus();
            }
          };

          container.addEventListener('mousemove', handleMinimapMouseMove);
          container.addEventListener('mouseleave', handleMinimapMouseLeave);
          container.addEventListener('click', handleMinimapClick);

          editor.onDidDispose(() => {
            container.removeEventListener('mousemove', handleMinimapMouseMove);
            container.removeEventListener('mouseleave', handleMinimapMouseLeave);
            container.removeEventListener('click', handleMinimapClick);
          });
        }

        setupEmmet(editor, monaco);

        editor.onContextMenu((event) => {
          event.event.preventDefault();
          const browserEvent = event.event.browserEvent as MouseEvent;
          setEditorContextMenu({
            x: browserEvent.clientX,
            y: browserEvent.clientY,
          });
        });

        const manager = getBreakpointManager();
        manager.initialize(editor, monaco);

        // Track focus
        editor.onDidFocusEditorText(() => {
          isEditorFocusedRef.current = true;
          setActiveEditor(editor, monaco);
        });

        editor.onDidBlurEditorText(() => {
          isEditorFocusedRef.current = false;
        });

        // ===== FIX: Broadcast status on various events =====
        editor.onDidChangeCursorPosition(() => broadcastStatus());
        editor.onDidChangeModelContent(() => {
          recordLastEditLocation(editor);
          broadcastStatus();
        });
        editor.onDidChangeModel(() => broadcastStatus());
        
        // ===== FIX: Listen to ALL marker changes =====
        /// ===== FIX: Add proper type for uris parameter =====
const markerDisposable = monaco.editor.onDidChangeMarkers((uris: monacoEditor.Uri[]) => {
  console.log('[EditorPanel] Markers changed for', uris.length, 'files');
  broadcastStatus();
});
        
        // Store for cleanup
        markerDisposableRef.current = markerDisposable;
        
        // Also broadcast initial status
        broadcastStatus();

        const applySettings = () => {
          if (editorRef.current && typeof editorRef.current.updateOptions === 'function') {
            editorRef.current.updateOptions({
              fontSize: Number(SettingsStore.get("editor.fontSize")),
              fontFamily: String(SettingsStore.get("editor.fontFamily")),
              fontLigatures: Boolean(SettingsStore.get("editor.fontLigatures")),
              tabSize: Number(SettingsStore.get("editor.tabSize")),
              insertSpaces: Boolean(SettingsStore.get("editor.insertSpaces")),
              wordWrap: String(SettingsStore.get("editor.wordWrap")) as 'off' | 'on' | 'wordWrapColumn' | 'bounded',
              cursorStyle: String(SettingsStore.get("editor.cursorStyle")) as 'line' | 'block' | 'underline' | 'line-thin' | 'block-outline' | 'underline-thin',
              cursorBlinking: String(SettingsStore.get("editor.cursorBlinking")) as 'blink' | 'smooth' | 'phase' | 'expand' | 'solid',
              renderWhitespace: String(SettingsStore.get("editor.renderWhitespace")) as 'none' | 'boundary' | 'selection' | 'trailing' | 'all',
              lineNumbers: String(SettingsStore.get("editor.lineNumbers")) as 'on' | 'off' | 'relative' | 'interval',
              minimap: { enabled: Boolean(SettingsStore.get("editor.minimap.enabled")) },
              smoothScrolling: Boolean(SettingsStore.get("editor.smoothScrolling")),
            });
          }
        };
        applySettings();
        const unSubSettings = SettingsStore.subscribe(applySettings);

        editor.onDidDispose(() => {
          unSubSettings();
        });

        editor.updateOptions({
          smoothScrolling: true,
          cursorSmoothCaretAnimation: 'off',
          cursorBlinking: 'solid',
          renderWhitespace: 'selection',
          renderControlCharacters: false,
          renderLineHighlight: 'all',
          renderValidationDecorations: 'on',
          renderFinalNewline: 'on',
          codeLens: false,
          inlayHints: { enabled: 'off' },
          automaticLayout: true,
          readOnly: Boolean(activeFile?.isShared && collaborationSession?.role === 'viewer'),
          domReadOnly: Boolean(activeFile?.isShared && collaborationSession?.role === 'viewer'),
        });

        if (container) {
          const applySmoothScroll = (element: Element) => {
            if (element.classList && element.classList.contains('monaco-scrollable-element')) {
              (element as HTMLElement).style.scrollBehavior = 'smooth';
            }
            for (let i = 0; i < element.children.length; i++) {
              applySmoothScroll(element.children[i]);
            }
          };

          applySmoothScroll(container);

          const observer = new MutationObserver(() => {
            const scrollables = container.querySelectorAll('.monaco-scrollable-element');
            scrollables.forEach((el) => {
              (el as HTMLElement).style.scrollBehavior = 'smooth';
            });
          });

          observer.observe(container, {
            childList: true,
            subtree: true,
          });

          (editor as any).__scrollObserver = observer;
        }

        editor.addCommand(monaco.KeyMod.Shift | monaco.KeyMod.Alt | monaco.KeyCode.KeyF, () => {
          if (activeFile?.isShared && collaborationSession?.role === 'viewer') return;
          editor.getAction('editor.action.formatDocument')?.run();
        });

        editor.addCommand(
          monaco.KeyMod.chord(
            monaco.KeyMod.CtrlCmd | monaco.KeyCode.KeyK,
            monaco.KeyMod.CtrlCmd | monaco.KeyCode.KeyF
          ),
          () => {
            if (activeFile?.isShared && collaborationSession?.role === 'viewer') return;
            const selection = editor.getSelection();
            const hasSelection = selection && !selection.isEmpty();
            editor
              .getAction(
                hasSelection ? 'editor.action.formatSelection' : 'editor.action.formatDocument'
              )
              ?.run();
          }
        );

        editor.onDidPaste((e) => {
          if (!formatOnPaste || (activeFile?.isShared && collaborationSession?.role === 'viewer')) return;
          const model = editor.getModel();
          if (!model) return;

          const cursorBefore = editor.getPosition();
          editor.setSelection(e.range);
          editor
            .getAction('editor.action.formatSelection')
            ?.run()
            .finally(() => {
              if (cursorBefore) {
                editor.setPosition(cursorBefore);
              }
            });
        });

        editor.addCommand(monaco.KeyCode.F9, () => {
          const pos = editor.getPosition();
          if (pos) {
            toggleBreakpoint(pos.lineNumber);
          }
        });

        if (onEditorMount) {
          onEditorMount(editor, monaco);
        }

        // CRITICAL: Force focus
        requestAnimationFrame(() => {
          editor.focus();
          console.log('✅ Editor focused on mount');
        });

        return () => {
          const observer = (editor as any).__scrollObserver;
          if (observer) observer.disconnect();
          
          // ===== FIX: Cleanup marker listener =====
          if (markerDisposableRef.current && typeof markerDisposableRef.current.dispose === 'function') {
            markerDisposableRef.current.dispose();
            markerDisposableRef.current = null;
          }
          
          isEditorReadyRef.current = false;
          editorRef.current = null;
          monacoRef.current = null;
          unregisterEditor(editor);
        };
      },
      [
        activeFile?.isShared,
        broadcastStatus,
        collaborationSession?.role,
        formatOnPaste,
        getBreakpointManager,
        onEditorMount,
        toggleBreakpoint,
      ]
    );

    useEffect(() => {
      const file = activeFile;
      const editor = editorRef.current;
      if (
        !file?.isShared ||
        !file.sharedRoomId ||
        !file.sharedPath ||
        collaborationSession?.roomId !== file.sharedRoomId ||
        !editor
      ) {
        return;
      }

      let disposed = false;
      let disposeBinding: (() => void) | null = null;
      const socket = socketService.getSocket();
      const typingReporter =
        socket && ["owner", "editor"].includes(collaborationSession?.role || "")
          ? new EditorTypingReporter(socket, file.sharedRoomId, file.sharedPath)
          : null;
      const bindCurrentModel = async () => {
        disposeBinding?.();
        disposeBinding = null;
        const model = editor.getModel();
        if (!model) return;
        try {
          const cleanup = await bindSharedDocument(
            file.sharedRoomId!,
            file.sharedPath!,
            editor,
            model,
            () => typingReporter?.notifyEdit(),
          );
          if (disposed || editor.getModel() !== model) {
            cleanup();
            return;
          }
          disposeBinding = cleanup;
        } catch (error) {
          console.error("Could not bind the shared Monaco document:", error);
          window.dispatchEvent(
            new CustomEvent("showToast", {
              detail: {
                message: error instanceof Error ? error.message : "Shared document synchronization failed",
                type: "error",
              },
            }),
          );
        }
      };
      const modelChangeListener = editor.onDidChangeModel(() => {
        void bindCurrentModel();
      });
      void bindCurrentModel();

      return () => {
        disposed = true;
        typingReporter?.dispose();
        modelChangeListener.dispose();
        disposeBinding?.();
      };
    }, [
      activeFile?.id,
      activeFile?.isShared,
      activeFile?.sharedPath,
      activeFile?.sharedRoomId,
      collaborationSession?.role,
      collaborationSession?.roomId,
      editorMountEpoch,
    ]);

    useEffect(() => {
      if (!editorMountEpoch || !monacoRef.current) return;
      void configureProjectCssDiagnostics(monacoRef.current, workspaceRoot).catch((error: unknown) => {
        console.error("[InlineDiagnostics] Could not configure project CSS diagnostics:", error);
      });
    }, [editorMountEpoch, workspaceRoot]);

    const handleKeyDown = (e: React.KeyboardEvent) => {
      // Only handle global shortcuts - let all other keys pass through
      if ((e.ctrlKey || e.metaKey) && e.key === 's') {
        e.preventDefault();
        if (
          activeFile &&
          !isSharedReadOnly &&
          !isDiffTab &&
          !isImageTab &&
          !isWebViewTab
        ) {
          onSave(activeFile.id);
        }
        return;
      }

      if (e.key === 'F9') {
        e.preventDefault();
        const editor = editorRef.current;
        const line = editor?.getPosition()?.lineNumber;
        if (line != null) toggleBreakpoint(line);
        return;
      }

      // Let all other key events pass through to the editor
    };

    const handleTabDragStart = (e: React.DragEvent, key: string) => {
      draggingRef.current = key;
      setDragTabKey(key);
      e.dataTransfer.effectAllowed = 'move';
      e.dataTransfer.setData('application/x-c2x-editor-tab', key);
      e.dataTransfer.setData('text/plain', key);
    };

    const handleTabDragOver = (e: React.DragEvent, key: string) => {
      e.preventDefault();
      e.dataTransfer.dropEffect = 'move';
      setDragOverTabKey(key);
    };

    const handleTabDrop = (e: React.DragEvent, targetKey: string) => {
      e.preventDefault();
      e.stopPropagation();
      const terminalId = e.dataTransfer.getData('application/x-c2x-terminal-id');
      if (terminalId) {
        window.dispatchEvent(new CustomEvent('terminal:move-to-editor', {
          detail: { terminalId },
        }));
        resetDragState();
        return;
      }
      const fromKey = e.dataTransfer.getData('application/x-c2x-editor-tab') || draggingRef.current;
      if (fromKey && fromKey !== targetKey) {
        onReorderEditorTabs?.(fromKey, targetKey);
        if (fromKey.startsWith('file:') && targetKey.startsWith('file:')) {
          onReorderTabs?.(fromKey.slice(5), targetKey.slice(5));
        }
      }
      resetDragState();
    };

    const handleTabDragLeave = (key: string) => {
      setDragOverTabKey((current) => current === key ? null : current);
    };

    const handleTabDragEnd = () => {
      resetDragState();
    };

    const resetDragState = () => {
      draggingRef.current = null;
      setDragTabKey(null);
      setDragOverTabKey(null);
    };

    const handleTabContextMenu = useCallback(
      (e: React.MouseEvent, file: OpenFile, index: number) => {
        e.preventDefault();
        e.stopPropagation();

        const target = e.currentTarget as HTMLElement;
        const rect = target.getBoundingClientRect();

        const x = e.clientX;
        const y = Math.min(e.clientY, rect.bottom);

        setContextMenu({ x, y, file, index });
      },
      []
    );

    const closeContextMenu = useCallback(() => setContextMenu(null), []);

    const isPinned = useCallback(
      (file: OpenFile) => file.isPinned ?? pinnedIds.has(file.id),
      [pinnedIds]
    );

    const handleTogglePin = useCallback(
      (id: string) => {
        if (onTogglePinTab) {
          onTogglePinTab(id);
        } else {
          setPinnedIds((prev) => {
            const next = new Set(prev);
            if (next.has(id)) next.delete(id);
            else next.add(id);
            return next;
          });
        }
      },
      [onTogglePinTab]
    );

    const handleCloseOthers = useCallback(
      (id: string) => {
        if (onCloseOtherTabs) {
          onCloseOtherTabs(id);
        } else {
          openFiles.forEach((f) => {
            if (f.id !== id) onCloseTab(f.id);
          });
        }
      },
      [onCloseOtherTabs, openFiles, onCloseTab]
    );

    const handleCloseToRight = useCallback(
      (index: number) => {
        if (onCloseTabsToRight) {
          onCloseTabsToRight(index);
        } else {
          openFiles.slice(index + 1).forEach((f) => onCloseTab(f.id));
        }
      },
      [onCloseTabsToRight, openFiles, onCloseTab]
    );

    const handleCloseSaved = useCallback(() => {
      if (onCloseSavedTabs) {
        onCloseSavedTabs();
      } else {
        openFiles.forEach((f) => {
          if (!f.isDirty) onCloseTab(f.id);
        });
      }
    }, [onCloseSavedTabs, openFiles, onCloseTab]);

    const handleCloseAll = useCallback(() => {
      if (onCloseAllTabs) {
        onCloseAllTabs();
      } else {
        openFiles.forEach((f) => onCloseTab(f.id));
      }
    }, [onCloseAllTabs, openFiles, onCloseTab]);

    const handleCopyPath = useCallback((path: string) => {
      void copyToClipboard(path);
    }, []);

    const handleCopyRelativePath = useCallback(
      (path: string) => {
        void copyToClipboard(toRelativePath(path, workspaceRoot));
      },
      [workspaceRoot]
    );

    const handleCopyBreadcrumbsPath = useCallback(
      (path: string) => {
        const rel = toRelativePath(path, workspaceRoot);
        void copyToClipboard(rel.split(/[/\\]/).join(' > '));
      },
      [workspaceRoot]
    );

    const handleRevealInFileExplorer = useCallback((path: string) => {
      const api = (window as any).electronAPI;
      if (api?.revealInFileExplorer) {
        api.revealInFileExplorer(path);
      } else if (api?.showItemInFolder) {
        api.showItemInFolder(path);
      } else {
        console.warn('[TabContextMenu] No electronAPI method available to reveal in OS file explorer:', path);
      }
    }, []);

    const handleRevealInExplorerView = useCallback(
      (path: string) => {
        if (onFolderNavigate) {
          const parent = path.split(/[/\\]/).slice(0, -1).join('/');
          onFolderNavigate(parent || path);
        }
        onFileNavigate?.(path);
      },
      [onFolderNavigate, onFileNavigate]
    );

    const handleSplitRight = useCallback(
      (id: string) => {
        if (onSplitRight) {
          onSplitRight(id);
        } else {
          console.warn('[TabContextMenu] onSplitRight is not wired up');
        }
      },
      [onSplitRight]
    );

    const handleAddFileToChat = useCallback(
      (path: string) => {
        if (onAddFileToChat) {
          onAddFileToChat(path);
        } else {
          const event = new CustomEvent('addFileToChat', { detail: { path } });
          window.dispatchEvent(event);
        }
      },
      [onAddFileToChat]
    );

    const handleFindFileReferences = useCallback(
      (path: string) => {
        if (onFindFileReferences) {
          onFindFileReferences(path);
        } else {
          const event = new CustomEvent('findFileReferences', { detail: { path } });
          window.dispatchEvent(event);
        }
      },
      [onFindFileReferences]
    );

    // ============================================================
    // CLOSE TAB WITH UNSAVED WARNING - Using ConfirmDialog
    // ============================================================
    const handleCloseTabWithWarning = useCallback((file: OpenFile, event: React.MouseEvent) => {
      event.stopPropagation();
      const hasUnsavedChanges = file.isDirty && file.language !== 'diff' && !file.isImage && !file.isWebview;

      if (hasUnsavedChanges) {
        setPendingCloseFile(file);
      } else {
        onCloseTab(file.id);
      }
    }, [onCloseTab]);

    const confirmPendingClose = useCallback(() => {
      if (pendingCloseFile) {
        onCloseTab(pendingCloseFile.id);
      }
      setPendingCloseFile(null);
    }, [pendingCloseFile, onCloseTab]);

    const cancelPendingClose = useCallback(() => {
      setPendingCloseFile(null);
    }, []);

    const isSharedReadOnly = Boolean(
      activeFile?.isShared && collaborationSession?.role === 'viewer',
    );
    const editorOptions = useMemo<monacoEditor.editor.IStandaloneEditorConstructionOptions>(
      () => ({
        smoothScrolling: true,
        cursorSmoothCaretAnimation: 'off',
        cursorBlinking: 'solid',
        scrollbar: {
          vertical: 'auto',
          horizontal: 'auto',
          verticalScrollbarSize: 6,
          horizontalScrollbarSize: 6,
          useShadows: false,
          verticalHasArrows: false,
          horizontalHasArrows: false,
          alwaysConsumeMouseWheel: false,
        },
        padding: { top: 8, bottom: 8 },
        fontFamily: 'Consolas, "Courier New", monospace',
        fontSize: 13,
        lineHeight: 1.5,
        fontLigatures: true,
        minimap: {
          enabled: Boolean(SettingsStore.get("editor.minimap.enabled")),
          size: 'proportional',
          showSlider: 'always',
          renderCharacters: true,
          maxColumn: 120,
        },
        cursorStyle: 'line',
        cursorWidth: 2,
        cursorSurroundingLines: 3,
        cursorSurroundingLinesStyle: 'default',
        selectionHighlight: true,
        occurrencesHighlight: 'off',
        tabSize: 2,
        insertSpaces: true,
        detectIndentation: true,
        folding: true,
        foldingStrategy: 'indentation',
        foldingHighlight: true,
        renderWhitespace: 'selection',
        renderControlCharacters: false,
        renderLineHighlight: 'all',
        renderFinalNewline: 'on',
        glyphMargin: true,
        lineNumbers: 'on',
        lineNumbersMinChars: 3,
        autoClosingBrackets: 'languageDefined',
        autoClosingQuotes: 'languageDefined',
        autoClosingDelete: 'auto',
        autoIndent: 'advanced',
        formatOnPaste: true,
        formatOnType: true,
        quickSuggestions: {
          other: true,
          comments: false,
          strings: false,
        },
        parameterHints: {
          enabled: true,
          cycle: false,
        },
        colorDecorators: true,
        links: true,
        bracketPairColorization: {
          enabled: true,
          independentColorPoolPerBracketType: false,
        },
        find: {
          addExtraSpaceOnTop: false,
          autoFindInSelection: 'never',
          seedSearchStringFromSelection: 'always',
        },
        accessibilitySupport: 'off',
        codeLens: false,
        inlayHints: { enabled: 'off' },
        contextmenu: false,
        copyWithSyntaxHighlighting: true,
        dropIntoEditor: {
          enabled: true,
        },
        wordWrap: 'off',
        wrappingIndent: 'none',
        automaticLayout: true,
        readOnly: isSharedReadOnly,
        domReadOnly: isSharedReadOnly,
        dragAndDrop: true,
      }),
      [isSharedReadOnly]
    );

    useEffect(() => {
      editorRef.current?.updateOptions({
        readOnly: isSharedReadOnly,
        domReadOnly: isSharedReadOnly,
      });
    }, [isSharedReadOnly]);

    useEffect(() => {
      const closeEditorMenu = () => setEditorContextMenu(null);
      window.addEventListener('mousedown', closeEditorMenu);
      return () => window.removeEventListener('mousedown', closeEditorMenu);
    }, []);

    const handleEditorMenuAction = useCallback((action: string) => {
      setEditorContextMenu(null);
      const editor = editorRef.current;
      if (!editor) return;
      if (
        isSharedReadOnly &&
        ['cut', 'paste', 'format', 'format-with', 'rename', 'refactor'].includes(action)
      ) {
        return;
      }

      if (action === 'copy') {
        document.execCommand('copy');
      } else if (action === 'cut') {
        document.execCommand('cut');
      } else if (action === 'paste') {
        navigator.clipboard.readText().then((text) => editor.trigger('keyboard', 'type', { text })).catch(() => {});
      } else if (action === 'format') {
        editor.getAction('editor.action.formatDocument')?.run();
      } else if (action === 'run') {
        window.dispatchEvent(new CustomEvent('runActiveFile'));
      } else if (action === 'definition') {
        editor.getAction('editor.action.revealDefinition')?.run();
      } else if (action === 'references' || action === 'find-references') {
        editor.getAction('editor.action.referenceSearch.trigger')?.run();
      } else if (action === 'rename') {
        editor.getAction('editor.action.rename')?.run();
      } else if (action === 'format-with' || action === 'format') {
        editor.getAction('editor.action.formatDocument')?.run();
      } else if (action === 'refactor') {
        editor.getAction('editor.action.refactor')?.run();
      } else if (action === 'command-palette') {
        window.dispatchEvent(new CustomEvent('openCommandPalette'));
      } else if (action === 'live-server' && activeFile?.name.toLowerCase() === 'index.html') {
        window.dispatchEvent(new CustomEvent('openLiveServer', { detail: { path: activeFile.path } }));
      } else if (action === 'stop-live-server') {
        window.dispatchEvent(new CustomEvent('stopLiveServer'));
      }
    }, [activeFile, isSharedReadOnly]);

    // Empty state
    if ((openFiles.length === 0 || !activeFile) && !terminalTabActive) {
      return (
        <div
          className="h-full flex flex-col items-center justify-center text-center px-4 overflow-y-auto"
          style={panelSurfaceStyle}
        >
          <div className="w-full max-w-[480px]">
            <div
              className="w-14 h-14 rounded-2xl flex items-center justify-center mx-auto mb-4"
              style={cardBubbleStyle}
            >
              <FileCode2 size={26} className="text-secondary/50" />
            </div>

            <p className="text-sm font-medium text-primary mb-1">No file open</p>
            <p className="text-xs text-secondary/70 max-w-xs mx-auto">
              Select a file from the explorer, or create a new one to start editing.
            </p>

            <div className="flex items-center gap-1.5 flex-wrap justify-center mt-3">
              <button
                onClick={onNewFile}
                className="flex items-center gap-1 px-3 py-1.5 rounded-lg text-[11px] text-secondary hover:bg-btn-hover hover:text-primary transition-all duration-100"
                style={ghostButtonStyle}
              >
                <Plus size={12} />
                New file
              </button>
              <button
                onClick={onOpenFolder}
                className="flex items-center gap-1 px-3 py-1.5 rounded-lg text-[11px] text-secondary hover:bg-btn-hover hover:text-primary transition-all duration-100"
                style={ghostButtonStyle}
              >
                <FolderOpen size={12} />
                Open folder
              </button>
              <button
                onClick={onCloneRepository}
                className="flex items-center gap-1 px-3 py-1.5 rounded-lg text-[11px] text-secondary hover:bg-btn-hover hover:text-primary transition-all duration-100"
                style={ghostButtonStyle}
              >
                <GitBranch size={12} />
                Clone Repository
              </button>
              <button
                onClick={onAskAI}
                className="flex items-center gap-1 px-3 py-1.5 rounded-lg text-[11px] text-secondary hover:bg-btn-hover hover:text-primary transition-all duration-100"
                style={ghostButtonStyle}
              >
                <Sparkles size={12} />
                Ask AI
              </button>
            </div>

            {recentFiles && recentFiles.length > 0 && (
              <div className="mt-6 text-left w-full">
                <p className="text-[10px] font-medium text-secondary/40 uppercase tracking-wider mb-1.5 text-center">
                  Recent
                </p>
                <div className="recent-files-scroll max-h-[200px] overflow-y-auto space-y-0.5 px-1">
                  {recentFiles.slice(0, 10).map((file, index) => {
                    const folderName = file.name || file.path.split(/[/\\]/).pop() || 'Untitled';
                    const parentDir = file.path.split(/[/\\]/).slice(0, -1).join('/') || file.path;

                    return (
                      <div
                        key={file.id || index}
                        className="group flex items-center gap-2 px-3 py-1.5 rounded-lg hover:bg-btn-hover/40 transition-all duration-100 cursor-pointer"
                        style={recentRowStyle}
                        onMouseEnter={(e) => {
                          e.currentTarget.style.borderColor =
                            'var(--vsc-side-bar-border, var(--ide-border, #2d2d2d))';
                        }}
                        onMouseLeave={(e) => {
                          e.currentTarget.style.borderColor = 'transparent';
                        }}
                        onClick={() => onOpenRecentFile?.(file.path)}
                      >
                        <Folder size={13} className="text-secondary/40 flex-shrink-0" />
                        <div className="flex-1 min-w-0 text-left">
                          <span className="text-[11px] text-primary truncate block leading-tight">
                            {folderName}
                          </span>
                          <span className="text-[9px] text-secondary/40 truncate block leading-tight">
                            {parentDir}
                          </span>
                        </div>
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            onRemoveRecentFile?.(file.path);
                          }}
                          className="p-0.5 rounded hover:bg-btn-hover text-secondary/30 hover:text-secondary/70 transition-all duration-100 opacity-0 group-hover:opacity-100 flex-shrink-0"
                          title="Remove from recent"
                        >
                          <X size={12} />
                        </button>
                      </div>
                    );
                  })}
                  {recentFiles.length > 10 && (
                    <button className="w-full text-center text-[10px] text-secondary/30 hover:text-secondary/60 transition-colors py-1">
                      More...
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      );
    }

    return (
      <div
        className="h-full flex flex-col"
        style={{ ...panelSurfaceStyle, overflow: 'hidden' }}
        onKeyDownCapture={handleKeyDown}
      >
        {/* Tab Bar */}
        <div
          className="flex items-center overflow-x-auto flex-shrink-0 scrollbar-thin px-2 py-1.5 gap-0.5"
          style={tabBarStyle}
          onDragOver={(event) => {
            if (event.dataTransfer.types.includes('application/x-c2x-terminal-id') ||
                event.dataTransfer.types.includes('application/x-c2x-editor-tab')) {
              event.preventDefault();
              event.dataTransfer.dropEffect = 'move';
            }
          }}
          onDrop={(event) => {
            const terminalId = event.dataTransfer.getData('application/x-c2x-terminal-id');
            if (terminalId) {
              event.preventDefault();
              window.dispatchEvent(new CustomEvent('terminal:move-to-editor', {
                detail: { terminalId },
              }));
              return;
            }
            const fromKey = event.dataTransfer.getData('application/x-c2x-editor-tab');
            if (fromKey) {
              event.preventDefault();
              onReorderEditorTabs?.(fromKey, '');
            }
          }}
        >
          {openFiles.map((file, index) => {
            const isActive = !terminalTabActive && file.id === activeFileId;
            const tabKey = `file:${file.id}`;
            const isDragging = dragTabKey === tabKey;
            const isDragOver = dragOverTabKey === tabKey && dragTabKey !== tabKey;
            const isDiff = file.language === 'diff';
            const isImage = file.language === 'image';
            const isWebView = file.language === 'webview';
            const pinned = isPinned(file);
            const hasUnsavedChanges = !isDiff && !isImage && !isWebView && file.isDirty;

            return (
              <div
                key={file.id}
                draggable
                role="tab"
                aria-selected={isActive}
                onDragStart={(event) => handleTabDragStart(event, tabKey)}
                onDragOver={(event) => handleTabDragOver(event, tabKey)}
                onDragLeave={() => handleTabDragLeave(tabKey)}
                onDrop={(event) => handleTabDrop(event, tabKey)}
                onDragEnd={handleTabDragEnd}
                onDoubleClick={() => {
                  if (!pinned) handleTogglePin(file.id);
                }}
                onMouseDown={(event) => {
                  if (event.button === 0) {
                    event.stopPropagation();
                    onSelectTab(file.id);
                  }
                }}
                onClick={(event) => {
                  event.stopPropagation();
                  onSelectTab(file.id);
                }}
                onContextMenu={(e) => handleTabContextMenu(e, file, index)}
                className={`group flex items-center gap-1.5 px-3 py-1 text-xs cursor-pointer select-none flex-shrink-0 transition-all duration-150 rounded-md ${
                  isActive
                    ? 'text-primary'
                    : 'text-secondary hover:bg-btn-hover/30 hover:text-primary'
                } ${isDragging ? 'opacity-40 scale-95' : ''} ${
                  isDragOver ? 'scale-105 bg-primary/5' : ''
                }`}
                style={{ ...activeTabStyle(isActive), order: tabOrder.indexOf(tabKey) < 0 ? 10000 + index : tabOrder.indexOf(tabKey) }}
                title={file.path}
              >
                {pinned && <Pin size={10} className="flex-shrink-0 opacity-60 rotate-45" />}
                <span className="flex-shrink-0">
                  {isDiff ? <FileCode2 size={13} /> : 
                   isImage ? <FileCode2 size={13} className="text-blue-400" /> :
                   isWebView ? <span className="text-green-400">🌐</span> :
                   getFileIcon(file.name, iconThemeId)}
                </span>
                <span className="truncate max-w-[220px]">{file.name}</span>
                
                {hasUnsavedChanges && (
                  <span title="Unsaved changes" className="flex-shrink-0">
                    <Circle 
                      size={8} 
                      className="fill-current text-secondary/60" 
                    />
                  </span>
                )}

                {!pinned ? (
                  <button
                    type="button"
                    onMouseDown={(event) => event.stopPropagation()}
                    onClick={(e) => handleCloseTabWithWarning(file, e)}
                    className={`p-0.5 rounded hover:bg-btn-hover flex-shrink-0 transition-all duration-150 ${
                      isActive || hasUnsavedChanges ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'
                    }`}
                    title={hasUnsavedChanges ? "Close (unsaved changes)" : "Close"}
                  >
                    <X 
                      size={10} 
                      className={hasUnsavedChanges ? "text-secondary/60 hover:text-red-400" : "text-secondary hover:text-primary"} 
                    />
                  </button>
                ) : null}
              </div>
            );
          })}

          {terminalTabOpen && terminalSessions.map((terminal) => {
            const isActive = terminalTabActive && terminal.id === activeEditorTerminalId;
            const tabKey = `terminal:${terminal.id}`;
            const isDragging = dragTabKey === tabKey;
            const isDragOver = dragOverTabKey === tabKey && dragTabKey !== tabKey;
            return (
              <div
                key={terminal.id}
                draggable
                role="tab"
                aria-selected={isActive}
                onDragStart={(event) => handleTabDragStart(event, tabKey)}
                onDragOver={(event) => handleTabDragOver(event, tabKey)}
                onDragLeave={() => handleTabDragLeave(tabKey)}
                onDrop={(event) => handleTabDrop(event, tabKey)}
                onDragEnd={handleTabDragEnd}
                onMouseDown={(event) => {
                  if (event.button === 0) {
                    event.stopPropagation();
                    onSelectTerminalTab?.(terminal.id);
                  }
                }}
                onClick={(event) => {
                  event.stopPropagation();
                  onSelectTerminalTab?.(terminal.id);
                }}
                onContextMenu={(event) => {
                  event.preventDefault();
                  event.stopPropagation();
                  onSelectTerminalTab?.(terminal.id);
                  window.dispatchEvent(new CustomEvent('terminal:tab-context-menu', {
                    detail: { terminalId: terminal.id, x: event.clientX, y: event.clientY },
                  }));
                }}
                className={`group flex shrink-0 cursor-pointer select-none items-center gap-1.5 rounded-md px-3 py-1 text-xs transition-all ${isDragging ? 'opacity-40' : ''} ${isDragOver ? 'bg-primary/10' : ''} ${
                  isActive ? 'text-primary' : 'text-secondary hover:bg-btn-hover/30 hover:text-primary'
                }`}
                style={{ ...activeTabStyle(isActive), order: tabOrder.indexOf(tabKey) < 0 ? 10000 + openFiles.length : tabOrder.indexOf(tabKey) }}
                title={terminal.title}
              >
                <TerminalIcon size={13} className="text-emerald-400" />
                <span>{terminal.title}</span>
                <button
                  type="button"
                  onMouseDown={(event) => event.stopPropagation()}
                  onClick={(event) => {
                    event.stopPropagation();
                    onCloseTerminalTab?.(terminal.id);
                  }}
                  className={`rounded p-0.5 transition-opacity hover:bg-btn-hover ${
                    isActive ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'
                  }`}
                  title="Move Terminal to Panel"
                  aria-label={`Move ${terminal.title} to Panel`}
                >
                  <X size={10} />
                </button>
              </div>
            );
          })}

          {(onCreateUntitledFile || onNewFile) && (
            <button
              type="button"
              onPointerDown={(event) => {
                event.stopPropagation();
              }}
              onClick={(event) => {
                event.stopPropagation();
                if (onCreateUntitledFile) {
                  onCreateUntitledFile();
                } else {
                  onNewFile?.();
                }
              }}
              className="flex items-center justify-center w-6 h-6 rounded hover:bg-btn-hover/30 text-secondary hover:text-primary transition-all duration-150 flex-shrink-0"
              style={{ order: 20000 }}
              title="New File"
              aria-label="New File"
            >
              <Plus size={14} />
            </button>
          )}
        </div>

        {contextMenu && (
          <TabContextMenu
            x={contextMenu.x}
            y={contextMenu.y}
            file={contextMenu.file}
            index={contextMenu.index}
            totalTabs={openFiles.length}
            onClose={closeContextMenu}
            onCloseTab={onCloseTab}
            onCloseOthers={handleCloseOthers}
            onCloseToRight={handleCloseToRight}
            onCloseSaved={handleCloseSaved}
            onCloseAll={handleCloseAll}
            onCopyPath={handleCopyPath}
            onCopyRelativePath={handleCopyRelativePath}
            onCopyBreadcrumbsPath={handleCopyBreadcrumbsPath}
            onRevealInFileExplorer={handleRevealInFileExplorer}
            onRevealInExplorerView={handleRevealInExplorerView}
            onTogglePin={handleTogglePin}
            isPinned={isPinned(contextMenu.file)}
            onSplitRight={handleSplitRight}
            onAddFileToChat={handleAddFileToChat}
            onFindFileReferences={handleFindFileReferences}
          />
        )}

        {editorContextMenu && activeFile && createPortal(
          <div
            className="fixed z-[100] w-[250px] max-w-[calc(100vw-16px)] max-h-[calc(100vh-16px)] overflow-y-auto py-0.5 rounded border shadow-xl text-[11px] [&>button]:py-1 [&>button]:px-2 [&>button]:whitespace-nowrap"
            style={{
              left: Math.min(editorContextMenu.x, window.innerWidth - 266),
              top: Math.max(8, Math.min(editorContextMenu.y, window.innerHeight - 700)),
              background: 'var(--vsc-menu-background, #252526)',
              borderColor: 'var(--vsc-menu-border, #454545)',
              color: 'var(--vsc-menu-foreground, #cccccc)',
            }}
            onMouseDown={(event) => event.stopPropagation()}
          >
            <button className="w-full px-3 py-1.5 text-left hover:bg-[var(--vsc-menu-selection-background)]" onClick={() => handleEditorMenuAction('run')}>Run Code <span className="float-right opacity-60">Ctrl+Alt+N</span></button>
            <button className="w-full px-3 py-1.5 text-left hover:bg-[var(--vsc-menu-selection-background)]" onClick={() => handleEditorMenuAction('definition')}>Go to Definition <span className="float-right opacity-60">F12</span></button>
            <button className="w-full px-3 py-1.5 text-left hover:bg-[var(--vsc-menu-selection-background)]" onClick={() => handleEditorMenuAction('references')}>Go to References <span className="float-right opacity-60">Shift+F12</span></button>
            <button className="w-full px-3 py-1.5 text-left hover:bg-[var(--vsc-menu-selection-background)]">Peek <span className="float-right">›</span></button>
            <div className="my-1 border-t border-[var(--vsc-menu-border)]" />
            <button className="w-full px-3 py-1.5 text-left hover:bg-[var(--vsc-menu-selection-background)]" onClick={() => handleEditorMenuAction('find-references')}>Find All References <span className="float-right opacity-60">Shift+Alt+F12</span></button>
            <button className="w-full px-3 py-1.5 text-left hover:bg-[var(--vsc-menu-selection-background)]" onClick={() => window.dispatchEvent(new CustomEvent('addActiveFileToChat'))}>Add File to Chat</button>
            <button className="w-full px-3 py-1.5 text-left hover:bg-[var(--vsc-menu-selection-background)]" onClick={() => window.dispatchEvent(new CustomEvent('openInlineChat'))}>Open Inline Chat <span className="float-right opacity-60">Ctrl+I</span></button>
            <button className="w-full px-3 py-1.5 text-left hover:bg-[var(--vsc-menu-selection-background)]" onClick={() => window.dispatchEvent(new CustomEvent('explainActiveFile'))}>Explain</button>
            <button className="w-full px-3 py-1.5 text-left hover:bg-[var(--vsc-menu-selection-background)]" onClick={() => window.dispatchEvent(new CustomEvent('reviewActiveFile'))}>Review</button>
            <div className="my-1 border-t border-[var(--vsc-menu-border)]" />
            <button className="w-full px-3 py-1.5 text-left hover:bg-[var(--vsc-menu-selection-background)]" onClick={() => handleEditorMenuAction('rename')}>Rename Symbol <span className="float-right opacity-60">F2</span></button>
            <button className="w-full px-3 py-1.5 text-left hover:bg-[var(--vsc-menu-selection-background)]">Change All Occurrences <span className="float-right opacity-60">Ctrl+F2</span></button>
            <button className="w-full px-3 py-1.5 text-left hover:bg-[var(--vsc-menu-selection-background)]" onClick={() => handleEditorMenuAction('format')}>Format Document <span className="float-right opacity-60">Shift+Alt+F</span></button>
            <button className="w-full px-3 py-1.5 text-left hover:bg-[var(--vsc-menu-selection-background)]" onClick={() => handleEditorMenuAction('format-with')}>Format Document With...</button>
            <button className="w-full px-3 py-1.5 text-left hover:bg-[var(--vsc-menu-selection-background)]" onClick={() => handleEditorMenuAction('refactor')}>Refactor... <span className="float-right opacity-60">Ctrl+Shift+R</span></button>
            <button className="w-full px-3 py-1.5 text-left hover:bg-[var(--vsc-menu-selection-background)]">Source Action...</button>
            <button className="w-full px-3 py-1.5 text-left hover:bg-[var(--vsc-menu-selection-background)]">Start Dictation in Editor <span className="float-right opacity-60">Ctrl+Alt+V</span></button>
            <div className="my-1 border-t border-[var(--vsc-menu-border)]" />
            <button className="w-full px-3 py-1.5 text-left hover:bg-[var(--vsc-menu-selection-background)]">Share <span className="float-right">›</span></button>
            <div className="my-1 border-t border-[var(--vsc-menu-border)]" />
            <button className="w-full px-3 py-1.5 text-left hover:bg-[var(--vsc-menu-selection-background)]" onClick={() => handleEditorMenuAction('cut')}>Cut</button>
            <button className="w-full px-3 py-1.5 text-left hover:bg-[var(--vsc-menu-selection-background)]" onClick={() => handleEditorMenuAction('copy')}>Copy</button>
            <button className="w-full px-3 py-1.5 text-left hover:bg-[var(--vsc-menu-selection-background)]" onClick={() => handleEditorMenuAction('paste')}>Paste</button>
            {activeFile.name.toLowerCase() === 'index.html' && (
              <>
                <div className="my-1 border-t border-[var(--vsc-menu-border)]" />
                <button className="w-full px-3 py-1.5 text-left hover:bg-[var(--vsc-menu-selection-background)]" onClick={() => handleEditorMenuAction('live-server')}>Open with Live Server <span className="float-right opacity-60">Alt+L Alt+O</span></button>
                <button className="w-full px-3 py-1.5 text-left hover:bg-[var(--vsc-menu-selection-background)]" onClick={() => handleEditorMenuAction('stop-live-server')}>Stop Live Server <span className="float-right opacity-60">Alt+L Alt+C</span></button>
              </>
            )}
            <div className="my-1 border-t border-[var(--vsc-menu-border)]" />
            <button className="w-full px-3 py-1.5 text-left hover:bg-[var(--vsc-menu-selection-background)]" onClick={() => handleEditorMenuAction('command-palette')}>Command Palette... <span className="float-right opacity-60">Ctrl+Shift+P</span></button>
          </div>,
          document.body
        )}

        {pendingCloseFile && (
          <ConfirmDialog
            isOpen={true}
            title="Unsaved Changes"
            message={`"${pendingCloseFile.name}" has unsaved changes.\n\nAre you sure you want to close it?`}
            confirmLabel="Close"
            cancelLabel="Cancel"
            destructive
            onConfirm={confirmPendingClose}
            onCancel={cancelPendingClose}
          />
        )}

        {activeFile && !terminalTabActive && !isDiffTab && !isWebViewTab && (
          <Breadcrumbs
            editor={editorRef.current}
            workspaceName={workspaceName}
            onFileNavigate={onFileNavigate}
            onFolderNavigate={onFolderNavigate}
            onSymbolNavigate={onSymbolNavigate}
            className="flex-shrink-0"
            fileTree={fileTree}
          />
        )}

        <div
          className="relative flex-1 overflow-hidden"
          style={{
            position: 'relative',
            pointerEvents: 'auto',
            zIndex: 1
          }}
        >
          {terminalTabOpen && terminalSessions.length > 0 && (
            <div
              className="absolute inset-0 overflow-hidden"
              style={{ display: terminalTabActive ? 'block' : 'none' }}
            >
              <TerminalManager placement="editor" hideTabs />
            </div>
          )}
          <div
            className="h-full min-h-0 overflow-hidden"
            style={{ display: terminalTabActive ? 'none' : 'block' }}
          >
          {minimapHoverData?.visible && (
            <div
              className="absolute right-[130px] z-50 pointer-events-none rounded-xl shadow-2xl p-4 font-mono text-xs border border-border bg-[#1e1e1e] text-foreground animate-fadeIn"
              style={{
                top: `${minimapHoverData.top}px`,
                width: '520px',
                maxHeight: '240px',
                overflow: 'hidden',
                boxShadow: '0 16px 48px rgba(0,0,0,0.7)',
                background: 'var(--ide-topbar, #252526)',
                borderColor: 'var(--vsc-side-bar-border, #3b3b3b)',
                transition: 'top 0.18s ease-out',
              }}
            >
              {/* Arrow pointing right towards minimap */}
              <div
                className="absolute right-0 w-3 h-3 rotate-45 border-r border-t border-border translate-x-[50%]"
                style={{
                  top: `${minimapHoverData.arrowTop}px`,
                  background: 'var(--ide-topbar, #252526)',
                  borderColor: 'var(--vsc-side-bar-border, #3b3b3b)',
                }}
              />

              <div className="flex flex-col space-y-1.5 relative z-10">
                {minimapHoverData.lines.map((l) => (
                  <div
                    key={l.lineNum}
                    className={`flex items-center px-3 py-1.5 rounded-md transition-all ${
                      l.isTarget
                        ? 'bg-white/10 border border-white/90 text-white font-bold shadow-md'
                        : 'text-secondary/90'
                    }`}
                  >
                    <span className="w-12 text-right pr-3 mr-3 border-r border-border/40 opacity-50 select-none text-xs font-mono">{l.lineNum}</span>
                    <span className="truncate flex-1 font-mono text-xs">{l.text}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
          {activeFile && (
            isDiffTab ? (
              <DiffTabContent payload={activeFile.diffPayload!} theme={monacoTheme} />
            ) : activeFile.language === "search" ? (
              <SearchEditor
                searchTerm={(window as any).__searchTerm || ''}
                replaceTerm={(window as any).__replaceTerm || ''}
                includeGlob={(window as any).__includeGlob || ''}
                excludeGlob={(window as any).__excludeGlob || ''}
                caseSensitive={(window as any).__caseSensitive || false}
                wholeWord={(window as any).__wholeWord || false}
                useRegex={(window as any).__useRegex || false}
                onClose={() => onCloseTab(activeFile.id)}
                onFileSelect={onFileNavigate}
                files={fileTree ? flattenFileTree(fileTree) : []}
                fileContent={allOpenFiles.reduce((acc, f) => ({ ...acc, [f.path]: f.content }), {})}
              />
            ) : activeFile.language === "settings" ? (
              <SettingsEditor onOpenJson={() => {
                const event = new CustomEvent('openSettingsJson', {
                  detail: {}
                });
                window.dispatchEvent(event);
              }} />
            ) : activeFile.language === "profiles" ? (
              <ProfilesEditor />
            ) : activeFile.language === "keyboard-shortcuts" ? (
              <KeyboardShortcutsEditor onOpenJson={() => {
                const event = new CustomEvent('editorTabRequest', {
                  detail: { pageId: 'keybindings.json' }
                });
                window.dispatchEvent(event);
              }} />
            ) : activeFile.language === "settings-json" ? (
              <SettingsJsonEditor />
            ) : activeFile.language === "image" && activeFile.isImage ? (
              <ImagePreview
                filePath={activeFile.path}
                fileName={activeFile.name}
                imageSrc={activeFile.imageSrc || activeFile.content}
                onClose={() => onCloseTab(activeFile.id)}
              />
            ) : activeFile.language === "webview" && activeFile.isWebview && activeFile.webviewUrl ? (
              <WebView
                url={activeFile.webviewUrl}
                onClose={() => onCloseTab(activeFile.id)}
                onOpenExternal={() => {
                  const api = (window as any).electronAPI;
                  if (api && api.openExternal) {
                    api.openExternal(activeFile.webviewUrl);
                  }
                }}
              />
            ) : (
              <Editor
                height="100%"
                path={activeFile.path}
                language={activeFile.language}
                defaultValue={activeFile.content}
                onChange={handleEditorChange}
                onMount={handleEditorMount}
                theme={monacoTheme}
                options={editorOptions}
              />
            )
          )}
          </div>
        </div>
      </div>
    );
  }
);

EditorPanel.displayName = 'EditorPanel';

export default EditorPanel;