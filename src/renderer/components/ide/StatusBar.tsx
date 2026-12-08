// src/renderer/components/ide/StatusBar.tsx

import React, { useState, useEffect, useRef, useCallback } from 'react';
import { createPortal } from 'react-dom';
import {
  GitBranch,
  RefreshCw,
  XCircle,
  AlertTriangle,
  Bell,
  Wifi,
  WifiOff,
  Sparkles,
  Code,
  Bug,
  CircleDot,
  Circle,
  ChevronDown,
  Trash2,
  List,
  Lock,
  Unlock,
} from 'lucide-react';
import BreakpointManager from './BreakpointManager';
import LanguageModal from './LanguageModal';
import { useNotificationStore } from '../../store/notificationStore';
import NotificationDropdown from '../hub/NotificationDropdown';
import { useAuth } from '../AuthContext';
import { getNotificationRecipientKey } from '../../types/notification';

export interface StatusBarProps {
  branchName?: string;
  isSyncing?: boolean;
  incomingCount?: number;
  outgoingCount?: number;
  changesCount?: number;
  errors: number;
  warnings: number;
  position: { lineNumber: number; column: number } | null;
  indentSize: number;
  encoding: string;
  eol: 'LF' | 'CRLF';
  language: string;
  isInRoom: boolean;
  isConnected: boolean;
  onGoLiveClick: () => void;
  onProblemsClick: () => void;
  onBranchClick?: () => void;
  onLanguageClick?: () => void;
  onIndentClick?: () => void;
  onEolClick?: () => void;
  onPositionClick?: () => void;
  onNotificationsClick?: () => void;
  isColumnSelection?: boolean;
  onColumnSelectionClick?: () => void;
  isPrettierEnabled?: boolean;
  onPrettierClick?: () => void;
  goLiveText?: string;
  onEncodingClick?: () => void;
  onIndentSizeChange?: (size: number) => void;
  onLanguageChange?: (lang: string) => void;
  onEolChange?: (eol: 'LF' | 'CRLF') => void;
  onEncodingChange?: (encoding: string) => void;
  // ===== BREAKPOINT PROPS =====
  breakpointCount?: number;
  onToggleBreakpoint?: () => void;
  onClearBreakpoints?: () => void;
  onViewBreakpoints?: () => void;
  onBreakpointClick?: (filePath: string, line: number) => void;
  // ===== READ-ONLY TOGGLE PROPS (NEW) =====
  // Controlled from outside (IDEWorkspace) if provided; otherwise this
  // component manages its own local state and talks to Monaco directly,
  // same fallback pattern used by every other status bar control here.
  isReadOnly?: boolean;
  onReadOnlyToggle?: (next: boolean) => void;
}

// Helper function to get Monaco editor instance
// ===== FIXED: check window.__activeEditor FIRST. This is the reliable
// source set by EditorPanel's handleEditorMount and IDEWorkspace's
// handleEditorMount (and cleared on unmount/tab-close) — the same
// pattern IDEWorkspace.tsx's own getMonacoEditor() uses. Falling back
// to `.monaco-editor` DOM node lookup for older/edge cases only. =====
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
      (editorElement as any).editor;
    if (editor && typeof editor.getModel === 'function') {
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

// Helper function to get line count
const getLineCount = (): number => {
  const editor = getMonacoEditor();
  if (editor) {
    try {
      const model = editor.getModel();
      if (model && typeof model.getLineCount === 'function') {
        return model.getLineCount();
      }
    } catch (e) {
      console.warn('Error getting line count:', e);
    }
  }
  return 1000;
};

// Helper function to update indentation
const updateIndentation = (size: number): boolean => {
  const editor = getMonacoEditor();
  if (editor && typeof editor.updateOptions === 'function') {
    try {
      editor.updateOptions({
        tabSize: size,
        insertSpaces: true,
        detectIndentation: false,
      });
      return true;
    } catch (e) {
      console.warn('Failed to update indentation:', e);
      return false;
    }
  }
  return false;
};

// Helper function to update language
const updateLanguage = (lang: string): boolean => {
  const editor = getMonacoEditor();
  if (editor && typeof editor.getModel === 'function') {
    try {
      const model = editor.getModel();
      if (model && typeof model.setLanguage === 'function') {
        model.setLanguage(lang);
        return true;
      }
    } catch (e) {
      console.warn('Failed to update language:', e);
    }
  }
  return false;
};

// Helper function to update EOL
const updateEol = (eol: 'LF' | 'CRLF'): boolean => {
  const editor = getMonacoEditor();
  if (editor && typeof editor.getModel === 'function') {
    try {
      const model = editor.getModel();
      if (model && typeof model.setEOL === 'function') {
        model.setEOL(eol === 'LF' ? 0 : 1);
        return true;
      }
    } catch (e) {
      console.warn('Failed to update EOL:', e);
    }
  }
  return false;
};

// ===== NEW: helper to toggle Monaco's readOnly option directly =====
// Used only as the fallback path (no onReadOnlyToggle prop supplied),
// mirroring how updateIndentation/updateLanguage/updateEol behave above.
const updateReadOnly = (readOnly: boolean): boolean => {
  const editor = getMonacoEditor();
  if (editor && typeof editor.updateOptions === 'function') {
    try {
      editor.updateOptions({ readOnly });
      return true;
    } catch (e) {
      console.warn('Failed to update read-only state:', e);
      return false;
    }
  }
  return false;
};

// ===== file-extension -> Monaco language id fallback map =====
const EXTENSION_LANGUAGE_MAP: Record<string, string> = {
  js: 'javascript',
  mjs: 'javascript',
  cjs: 'javascript',
  jsx: 'jsx',
  ts: 'typescript',
  tsx: 'tsx',
  json: 'json',
  css: 'css',
  scss: 'scss',
  less: 'less',
  html: 'html',
  htm: 'html',
  md: 'markdown',
  markdown: 'markdown',
  py: 'python',
  yml: 'yaml',
  yaml: 'yaml',
  xml: 'xml',
  sql: 'sql',
  java: 'java',
  cs: 'csharp',
  cpp: 'cpp',
  cc: 'cpp',
  cxx: 'cpp',
  h: 'cpp',
  hpp: 'cpp',
  go: 'go',
  rs: 'rust',
  php: 'php',
  rb: 'ruby',
  swift: 'swift',
  kt: 'kotlin',
  kts: 'kotlin',
  dart: 'dart',
  sh: 'shell',
  bash: 'shell',
  ps1: 'powershell',
  graphql: 'graphql',
  gql: 'graphql',
};

const detectDockerfileLanguage = (fileName: string | null | undefined): string | null => {
  if (!fileName) return null;
  const base = fileName.split(/[/\\]/).pop() || '';
  return /^dockerfile(\..+)?$/i.test(base) ? 'dockerfile' : null;
};

const detectLanguageFromFileName = (fileName: string | null | undefined): string | null => {
  if (!fileName) return null;
  const ext = fileName.split('.').pop()?.toLowerCase();
  if (!ext) return null;
  return EXTENSION_LANGUAGE_MAP[ext] || null;
};

// ===== FIXED: read the *actual* language with better debugging =====
const detectCurrentEditorLanguage = (editor: any): string | null => {
  try {
    if (!editor || typeof editor.getModel !== 'function') return null;
    const model = editor.getModel();
    if (!model) return null;

    let detected: string | null = null;
    if (typeof model.getLanguageId === 'function') {
      detected = model.getLanguageId();
      console.log('[StatusBar] Monaco language ID:', detected);
    }

    // Log the URI path for debugging
    if (model.uri && model.uri.path) {
      console.log('[StatusBar] File path:', model.uri.path);
    }

    // Fallback: if Monaco couldn't identify anything specific, try to infer
    // it from the file name/extension on the model's URI.
    if ((!detected || detected === 'plaintext') && model.uri && model.uri.path) {
      const path = model.uri.path;
      const fileName = path.split('/').pop() || '';
      console.log('[StatusBar] File name:', fileName);
      
      const fromDockerfile = detectDockerfileLanguage(fileName);
      const fromExtension = fromDockerfile || detectLanguageFromFileName(fileName);
      console.log('[StatusBar] Detected from extension:', fromExtension);
      
      if (fromExtension) {
        detected = fromExtension;
      }
    }

    console.log('[StatusBar] Final detected language:', detected);
    return detected || null;
  } catch (e) {
    console.warn('Error detecting current editor language:', e);
    return null;
  }
};

const StatusBarButton: React.FC<{
  onClick?: () => void;
  title: string;
  className?: string;
  children: React.ReactNode;
  active?: boolean;
  disabled?: boolean;
}> = ({ onClick, title, className = '', children, active = false, disabled = false }) => (
  <button
    onClick={onClick}
    title={title}
    disabled={disabled || !onClick}
    className={`flex items-center gap-1 h-full px-2 text-[11px] leading-none transition-colors duration-100 ${
      onClick && !disabled ? 'hover:bg-white/10 cursor-pointer' : 'cursor-default'
    } ${active ? 'bg-white/10' : ''} ${className}`}
  >
    {children}
  </button>
);

const StatusBarSeparator: React.FC = () => (
  <span className="text-white/20 mx-0.5 select-none">|</span>
);

const StatusBar: React.FC<StatusBarProps> = ({
  branchName,
  isSyncing = false,
  incomingCount = 0,
  outgoingCount = 0,
  changesCount = 0,
  errors,
  warnings,
  position,
  indentSize: initialIndentSize,
  encoding: initialEncoding,
  eol: initialEol,
  language: initialLanguage,
  isInRoom,
  isConnected,
  onGoLiveClick,
  onProblemsClick,
  onBranchClick,
  onLanguageClick,
  onIndentClick,
  onEolClick,
  onPositionClick,
  onNotificationsClick,
  isColumnSelection = false,
  onColumnSelectionClick,
  isPrettierEnabled = true,
  onPrettierClick,
  goLiveText = 'Go Live',
  onEncodingClick,
  onIndentSizeChange,
  onLanguageChange,
  onEolChange,
  onEncodingChange,
  // ===== BREAKPOINT PROPS =====
  breakpointCount = 0,
  onToggleBreakpoint,
  onClearBreakpoints,
  onViewBreakpoints,
  onBreakpointClick,
  // ===== READ-ONLY TOGGLE PROPS (NEW) =====
  isReadOnly,
  onReadOnlyToggle,
}) => {
  // State for tracking values
  const [currentIndentSize, setCurrentIndentSize] = useState(initialIndentSize || 2);
  const [currentEncoding, setCurrentEncoding] = useState(initialEncoding || 'UTF-8');
  const [currentEol, setCurrentEol] = useState<'LF' | 'CRLF'>(initialEol || 'LF');
  const [currentLanguage, setCurrentLanguage] = useState(initialLanguage || 'plaintext');
  const [columnSelection, setColumnSelection] = useState(isColumnSelection);
  const [showBreakpointMenu, setShowBreakpointMenu] = useState(false);
  const [showLanguageModal, setShowLanguageModal] = useState(false);
  const [localBreakpointCount, setLocalBreakpointCount] = useState(breakpointCount);
  const [breakpointSummary, setBreakpointSummary] = useState<{ filePath: string; count: number; lines: number[] }[]>([]);
  // ===== NEW: local fallback state for read-only, mirrors columnSelection pattern =====
  const [localReadOnly, setLocalReadOnly] = useState<boolean>(isReadOnly ?? false);
  const menuRef = useRef<HTMLDivElement>(null);
  const manager = BreakpointManager.getInstance();

  // ===== NEW: live notification state, shared with NotificationBell.tsx =====
  const { user, guestId } = useAuth();
  const recipientKey = getNotificationRecipientKey(
    user && 'id' in user ? user : null,
    guestId,
  );
  const unreadNotificationCount = useNotificationStore((s) =>
    s.getUnreadCount(recipientKey),
  );
  const [showNotifications, setShowNotifications] = useState(false);
  const [isClosingNotifications, setIsClosingNotifications] = useState(false);
  const notificationCloseTimerRef = useRef<number | null>(null);
  const notifRef = useRef<HTMLDivElement>(null);
  const notificationDropdownRef = useRef<HTMLDivElement>(null);
  const [notificationPulse, setNotificationPulse] = useState(false);
  const notificationPulseTimerRef = useRef<number | null>(null);
  const closeNotifications = useCallback(() => {
    if (!showNotifications || isClosingNotifications) return;
    setIsClosingNotifications(true);
    notificationCloseTimerRef.current = window.setTimeout(() => {
      setShowNotifications(false);
      setIsClosingNotifications(false);
      notificationCloseTimerRef.current = null;
    }, 160);
  }, [isClosingNotifications, showNotifications]);

  const toggleNotifications = useCallback(() => {
    if (showNotifications) {
      if (isClosingNotifications) {
        if (notificationCloseTimerRef.current !== null) {
          window.clearTimeout(notificationCloseTimerRef.current);
          notificationCloseTimerRef.current = null;
        }
        setIsClosingNotifications(false);
        return;
      }
      closeNotifications();
      return;
    }
    if (notificationCloseTimerRef.current !== null) {
      window.clearTimeout(notificationCloseTimerRef.current);
      notificationCloseTimerRef.current = null;
    }
    setIsClosingNotifications(false);
    setShowNotifications(true);
  }, [closeNotifications, isClosingNotifications, showNotifications]);

  // ===== LOAD BREAKPOINTS =====
  const loadBreakpoints = useCallback(() => {
    const count = manager.getTotalBreakpointCount();
    setLocalBreakpointCount(count);
    const summary = manager.getBreakpointSummary();
    setBreakpointSummary(summary);
  }, []);

  // ===== SUBSCRIBE TO BREAKPOINT CHANGES =====
  useEffect(() => {
    loadBreakpoints();
    const unsubscribe = manager.addListener(() => {
      loadBreakpoints();
    });
    return () => unsubscribe();
  }, [loadBreakpoints]);

  // Sync breakpoint count from props (if provided from parent)
  useEffect(() => {
    if (breakpointCount !== undefined) {
      setLocalBreakpointCount(breakpointCount);
    }
  }, [breakpointCount]);

  // Sync with props
  useEffect(() => {
    setCurrentIndentSize(initialIndentSize);
  }, [initialIndentSize]);

  useEffect(() => {
    setCurrentEncoding(initialEncoding);
  }, [initialEncoding]);

  useEffect(() => {
    setCurrentEol(initialEol);
  }, [initialEol]);

  // ===== FIXED: Better sync with initial language prop =====
  useEffect(() => {
    if (initialLanguage && initialLanguage !== 'plaintext') {
      console.log('[StatusBar] Setting language from prop:', initialLanguage);
      setCurrentLanguage(initialLanguage);
    }
  }, [initialLanguage]);

  useEffect(() => {
    setColumnSelection(isColumnSelection);
  }, [isColumnSelection]);

  // ===== NEW: sync local read-only state whenever the controlled prop changes =====
  useEffect(() => {
    if (isReadOnly !== undefined) {
      setLocalReadOnly(isReadOnly);
    }
  }, [isReadOnly]);

  // Close menu when clicking outside
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setShowBreakpointMenu(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // ===== NEW: close notification dropdown when clicking outside =====
  useEffect(() => {
    const handleClickOutsideNotif = (event: MouseEvent) => {
      const target = event.target as Node;
      if (
        notifRef.current &&
        !notifRef.current.contains(target) &&
        !notificationDropdownRef.current?.contains(target)
      ) {
        closeNotifications();
      }
    };
    if (showNotifications) {
      document.addEventListener('mousedown', handleClickOutsideNotif);
      return () => document.removeEventListener('mousedown', handleClickOutsideNotif);
    }
  }, [closeNotifications, showNotifications]);

  useEffect(
    () => () => {
      if (notificationCloseTimerRef.current !== null) {
        window.clearTimeout(notificationCloseTimerRef.current);
      }
    },
    [],
  );

  useEffect(() => {
    const knownIds = new Set(
      useNotificationStore.getState().notifications.map((notification) => notification.id),
    );
    let hasHydrated = useNotificationStore.persist.hasHydrated();
    const unsubscribe = useNotificationStore.subscribe((state) => {
      if (!hasHydrated) {
        state.notifications.forEach((notification) => knownIds.add(notification.id));
        return;
      }
      const newest = state.notifications[0];
      if (!newest || knownIds.has(newest.id)) return;
      knownIds.add(newest.id);
      setNotificationPulse(true);
      if (notificationPulseTimerRef.current !== null) {
        window.clearTimeout(notificationPulseTimerRef.current);
      }
      notificationPulseTimerRef.current = window.setTimeout(
        () => setNotificationPulse(false),
        700,
      );
    });
    const unsubscribeHydration = useNotificationStore.persist.onFinishHydration(
      (state) => {
        hasHydrated = true;
        state.notifications.forEach((notification) => knownIds.add(notification.id));
      },
    );
    return () => {
      unsubscribe();
      unsubscribeHydration();
      if (notificationPulseTimerRef.current !== null) {
        window.clearTimeout(notificationPulseTimerRef.current);
      }
    };
  }, []);

  // Listen for editor changes (indent + column selection, on mount)
  useEffect(() => {
    const editor = getMonacoEditor();
    if (editor) {
      try {
        const tabSize = editor.getOption('tabSize');
        if (tabSize) {
          setCurrentIndentSize(tabSize);
        }
        const colSel = editor.getOption('columnSelection') || false;
        setColumnSelection(colSel);

        // ===== NEW: pick up the editor's actual readOnly state on mount,
        // only when this component isn't being externally controlled =====
        if (isReadOnly === undefined && typeof editor.getOption === 'function') {
          try {
            const ro = editor.getOption('readOnly');
            if (typeof ro === 'boolean') {
              setLocalReadOnly(ro);
            }
          } catch (e) {
            // Ignore — different Monaco versions expose this differently
          }
        }
      } catch (e) {
        // Ignore
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ===== FIXED: keep the displayed language correctly in sync with Monaco =====
  useEffect(() => {
    let modelLanguageDisposable: any = null;
    let modelChangeDisposable: any = null;
    let retryTimer: ReturnType<typeof setTimeout> | null = null;
    let cancelled = false;

    const syncFromEditor = (editor: any) => {
      const detected = detectCurrentEditorLanguage(editor);
      if (detected) {
        console.log('[StatusBar] Syncing language to:', detected);
        setCurrentLanguage((prev) => {
          if (prev !== detected) {
            // Also notify parent if needed
            if (onLanguageChange && detected !== prev) {
              onLanguageChange(detected);
            }
            return detected;
          }
          return prev;
        });
      } else {
        // If no language detected, try to use the initial language prop
        if (initialLanguage && initialLanguage !== 'plaintext') {
          console.log('[StatusBar] Using initial language prop:', initialLanguage);
          setCurrentLanguage(initialLanguage);
        }
      }
    };

    const attachToModel = (editor: any, model: any) => {
      if (modelLanguageDisposable && typeof modelLanguageDisposable.dispose === 'function') {
        modelLanguageDisposable.dispose();
        modelLanguageDisposable = null;
      }
      syncFromEditor(editor);
      if (model && typeof model.onDidChangeLanguage === 'function') {
        modelLanguageDisposable = model.onDidChangeLanguage(() => syncFromEditor(editor));
      }
    };

    const attachToEditor = (editor: any) => {
      attachToModel(editor, editor.getModel ? editor.getModel() : null);
      if (typeof editor.onDidChangeModel === 'function') {
        modelChangeDisposable = editor.onDidChangeModel(() => {
          attachToModel(editor, editor.getModel ? editor.getModel() : null);
        });
      }
    };

    const tryAttach = (attemptsLeft: number) => {
      if (cancelled) return;
      const editor = getMonacoEditor();
      if (editor) {
        console.log('[StatusBar] Editor found, attaching language sync');
        attachToEditor(editor);
        return;
      }
      if (attemptsLeft > 0) {
        retryTimer = setTimeout(() => tryAttach(attemptsLeft - 1), 300);
      } else {
        console.log('[StatusBar] No editor found after retries, using initial language:', initialLanguage);
        if (initialLanguage && initialLanguage !== 'plaintext') {
          setCurrentLanguage(initialLanguage);
        }
      }
    };

    tryAttach(20); // retry for up to ~6s while the editor mounts

    return () => {
      cancelled = true;
      if (retryTimer) clearTimeout(retryTimer);
      if (modelLanguageDisposable && typeof modelLanguageDisposable.dispose === 'function') {
        modelLanguageDisposable.dispose();
      }
      if (modelChangeDisposable && typeof modelChangeDisposable.dispose === 'function') {
        modelChangeDisposable.dispose();
      }
    };
  }, [initialLanguage, onLanguageChange]);

  // Handle click on position
  const handlePositionClick = () => {
    if (onPositionClick) {
      onPositionClick();
    } else {
      const currentLine = position?.lineNumber || 1;
      const totalLines = getLineCount();
      const input = prompt(`Go to line (1-${totalLines}):`, String(currentLine));
      if (input) {
        const lineNum = parseInt(input, 10);
        if (!isNaN(lineNum) && lineNum > 0 && lineNum <= totalLines) {
          const editor = getMonacoEditor();
          if (editor && typeof editor.setPosition === 'function') {
            editor.setPosition({ lineNumber: lineNum, column: 1 });
            editor.revealLine(lineNum, 1);
            editor.focus();
          }
        } else if (lineNum > totalLines) {
          alert(`Line ${lineNum} exceeds document length (${totalLines} lines)`);
        }
      }
    }
  };

  // Handle click on language — opens the LanguageModal picker.
  const handleLanguageClick = () => {
    if (onLanguageClick) {
      onLanguageClick();
    } else {
      setShowLanguageModal(true);
    }
  };

  // Called when the user picks a language in the modal.
  const handleLanguageConfirm = (lang: string) => {
    if (updateLanguage(lang)) {
      setCurrentLanguage(lang);
      if (onLanguageChange) {
        onLanguageChange(lang);
      }
      console.log(`✅ Language changed to: ${lang}`);
    } else {
      console.warn(`⚠️ Could not apply language "${lang}" — no active editor/model found`);
    }
    setShowLanguageModal(false);
  };

  // Handle click on indentation
  const handleIndentClick = () => {
    if (onIndentClick) {
      onIndentClick();
    } else {
      const sizes = [2, 4, 8];
      const currentSize = currentIndentSize || 2;
      const input = prompt(
        `Change indentation size (current: ${currentSize} spaces):\n${sizes.join(', ')}`,
        String(currentSize)
      );
      if (input) {
        const size = parseInt(input, 10);
        if (sizes.includes(size)) {
          if (updateIndentation(size)) {
            setCurrentIndentSize(size);
            if (onIndentSizeChange) {
              onIndentSizeChange(size);
            }
            console.log(`✅ Indentation changed to: ${size} spaces`);
          }
        } else {
          alert(`Invalid size. Available: ${sizes.join(', ')}`);
        }
      }
    }
  };

  // Handle click on EOL
  const handleEolClick = () => {
    if (onEolClick) {
      onEolClick();
    } else {
      const newEol = currentEol === 'LF' ? 'CRLF' : 'LF';
      const confirmMsg = `Change line endings from ${currentEol} to ${newEol}?`;
      if (window.confirm(confirmMsg)) {
        if (updateEol(newEol)) {
          setCurrentEol(newEol);
          if (onEolChange) {
            onEolChange(newEol);
          }
          console.log(`✅ EOL changed to: ${newEol}`);
        }
      }
    }
  };

  // Handle click on Encoding
  const handleEncodingClick = () => {
    if (onEncodingClick) {
      onEncodingClick();
    } else {
      const encodings = ['UTF-8', 'UTF-16', 'ASCII', 'ISO-8859-1'];
      const currentEnc = currentEncoding || 'UTF-8';
      const input = prompt(
        `Change encoding (current: ${currentEnc}):\n${encodings.join(', ')}`,
        currentEnc
      );
      if (input) {
        const newEncoding = input.toUpperCase().trim();
        if (encodings.includes(newEncoding)) {
          setCurrentEncoding(newEncoding);
          if (onEncodingChange) {
            onEncodingChange(newEncoding);
          }
          console.log(`✅ Encoding changed to: ${newEncoding}`);
          alert(
            `Encoding changed to ${newEncoding}. Please save and reopen the file for changes to take effect.`
          );
        } else {
          alert(`Invalid encoding. Available: ${encodings.join(', ')}`);
        }
      }
    }
  };

  // Handle click on Column Selection
  const handleColumnSelectionClick = () => {
    if (onColumnSelectionClick) {
      onColumnSelectionClick();
    } else {
      const editor = getMonacoEditor();
      if (editor && typeof editor.updateOptions === 'function') {
        try {
          const current = editor.getOption('columnSelection') || false;
          const newValue = !current;
          editor.updateOptions({ columnSelection: newValue });
          setColumnSelection(newValue);
          console.log(`✅ Column Selection Mode: ${newValue}`);
        } catch (e) {
          console.warn('Failed to toggle column selection:', e);
          alert('Column Selection Mode: Press Alt+Shift+Click to toggle');
        }
      } else {
        alert('Column Selection Mode: Press Alt+Shift+Click to toggle');
      }
    }
  };

  // Handle click on Prettier
  const handlePrettierClick = () => {
    if (onPrettierClick) {
      onPrettierClick();
    } else {
      const editor = getMonacoEditor();
      if (editor && typeof editor.trigger === 'function') {
        try {
          editor.trigger('keyboard', 'editor.action.formatDocument', null);
          console.log('✅ Prettier: Formatting document');
        } catch (e) {
          console.warn('Prettier format failed:', e);
          alert('Prettier: Could not format document');
        }
      } else {
        alert('Prettier: No editor found');
      }
    }
  };

  // ===== NEW: Handle click on Read-Only toggle =====
  // Same controlled/uncontrolled fallback pattern as every other button:
  // if the parent passed onReadOnlyToggle, defer to it (parent owns the
  // source of truth, e.g. IDEWorkspace threading it into <Editor readOnly>).
  // Otherwise, flip Monaco's readOnly option directly and track locally.
  const handleReadOnlyClick = () => {
    const next = !localReadOnly;
    if (onReadOnlyToggle) {
      onReadOnlyToggle(next);
      setLocalReadOnly(next);
    } else {
      if (updateReadOnly(next)) {
        setLocalReadOnly(next);
        console.log(`✅ Read-Only mode: ${next ? 'ON' : 'OFF'}`);
      } else {
        console.warn('⚠️ Could not toggle read-only — no active editor found');
      }
    }
  };

  // ===== BREAKPOINT HANDLERS =====
  const handleToggleBreakpoint = () => {
    if (onToggleBreakpoint) {
      onToggleBreakpoint();
    } else {
      const editor = getMonacoEditor();
      if (editor && typeof editor.getPosition === 'function') {
        const pos = editor.getPosition();
        if (pos) {
          manager.toggleBreakpoint(pos.lineNumber);
        }
      }
    }
    setShowBreakpointMenu(false);
  };

  const handleClearBreakpoints = () => {
    if (onClearBreakpoints) {
      onClearBreakpoints();
    } else {
      if (window.confirm('Clear all breakpoints?')) {
        manager.clearBreakpoints();
      }
    }
    setShowBreakpointMenu(false);
  };

  const handleViewBreakpoints = () => {
    if (onViewBreakpoints) {
      onViewBreakpoints();
    }
    setShowBreakpointMenu(false);
  };

  const handleBreakpointClick = (filePath: string, line: number) => {
    if (onBreakpointClick) {
      onBreakpointClick(filePath, line);
    }
    setShowBreakpointMenu(false);
  };

  // Get file name from path
  const getFileName = (filePath: string) => {
    const parts = filePath.split(/[/\\]/);
    return parts[parts.length - 1] || filePath;
  };

  // Use localBreakpointCount for display
  const displayCount = localBreakpointCount;

  return (
    <div
      className="flex items-center justify-between h-[22px] flex-shrink-0 text-[12px] select-none w-full"
      style={{ 
        backgroundColor: 'var(--statusbar-bg, #007acc)',
        color: 'var(--statusbar-foreground, #ffffff)',
        minHeight: '22px',
        maxHeight: '22px',
        padding: '0 8px',
        borderTop: '1px solid rgba(0, 0, 0, 0.15)',
      }}
    >
      {/* Left cluster */}
      <div className="flex items-center h-full overflow-x-auto flex-1 min-w-0 gap-0">
        {branchName && (
          <>
            <StatusBarButton onClick={onBranchClick} title={`Branch: ${branchName}`}>
              <GitBranch size={12} />
              <span className="max-w-[100px] truncate">{branchName}</span>
              {(incomingCount > 0 || outgoingCount > 0) && <span className="ml-1 text-[10px]">↑{outgoingCount} ↓{incomingCount}</span>}
              {changesCount > 0 && <span className="ml-1 text-[10px]">{changesCount} changes</span>}
              {isSyncing && <RefreshCw size={10} className="animate-spin ml-0.5" />}
            </StatusBarButton>
            <StatusBarSeparator />
          </>
        )}

        <StatusBarButton onClick={onProblemsClick} title="Problems (errors, warnings)">
          <span className="flex items-center gap-0.5">
            <XCircle size={12} />
            {errors}
          </span>
          <span className="flex items-center gap-0.5 ml-1">
            <AlertTriangle size={12} />
            {warnings}
          </span>
        </StatusBarButton>

        <StatusBarSeparator />

        {/* ===== BREAKPOINT BUTTON WITH DROPDOWN ===== */}
        <div className="relative h-full" ref={menuRef}>
          <StatusBarButton
            onClick={() => setShowBreakpointMenu(!showBreakpointMenu)}
            title={`Breakpoints: ${displayCount} breakpoint${displayCount !== 1 ? 's' : ''} (click to manage)`}
            className={displayCount > 0 ? 'text-red-300' : ''}
          >
            <Bug size={12} />
            <span className="flex items-center gap-0.5">
              {displayCount > 0 && <CircleDot size={10} className="text-red-400" />}
              <span>{displayCount}</span>
            </span>
            <ChevronDown size={10} className="opacity-50" />
          </StatusBarButton>

          {/* Breakpoint Dropdown Menu */}
          {showBreakpointMenu && (
            <div
              className="absolute bottom-full left-0 mb-1 rounded shadow-lg border min-w-[260px] max-h-[400px] overflow-y-auto py-1 z-50"
              style={{
                background: 'var(--vsc-menu-background, #252526)',
                borderColor: 'var(--vsc-menu-border, #3c3c3c)',
                color: 'var(--vsc-menu-foreground, #cccccc)',
              }}
            >
              {/* Menu Header */}
              <div
                className="px-3 py-1.5 text-[10px] text-secondary/50 border-b flex items-center justify-between sticky top-0"
                style={{ 
                  borderColor: 'var(--vsc-menu-border, #3c3c3c)',
                  background: 'var(--vsc-menu-background, #252526)',
                }}
              >
                <span className="flex items-center gap-1.5">
                  <Bug size={12} />
                  Breakpoints
                </span>
                <span className="text-red-400 text-[9px]">
                  {displayCount > 0 ? `${displayCount} active` : 'none'}
                </span>
              </div>

              {/* Breakpoint List */}
              {breakpointSummary.length > 0 ? (
                <div className="py-1">
                  {breakpointSummary.map((item) => (
                    <div key={item.filePath} className="px-1">
                      <div className="text-[9px] text-secondary/40 px-2 py-0.5 truncate">
                        {getFileName(item.filePath)}
                      </div>
                      {item.lines.map((line) => (
                        <button
                          key={line}
                          onClick={() => handleBreakpointClick(item.filePath, line)}
                          className="w-full text-left px-3 py-0.5 text-[11px] hover:bg-[var(--vsc-menu-selection-background,rgba(255,255,255,0.1))] transition-colors flex items-center gap-2"
                        >
                          <span className="text-red-400">●</span>
                          <span>Line {line}</span>
                          <span className="text-secondary/30 text-[9px] ml-auto">
                            {item.filePath.split(/[/\\]/).slice(0, -1).join('/')}
                          </span>
                        </button>
                      ))}
                    </div>
                  ))}
                </div>
              ) : (
                <div className="px-3 py-2 text-[10px] text-secondary/30 text-center">
                  No breakpoints set
                </div>
              )}

              {/* Menu Actions */}
              <div
                className="border-t mt-1 pt-1"
                style={{ borderColor: 'var(--vsc-menu-border, #3c3c3c)' }}
              >
                <button
                  onClick={handleToggleBreakpoint}
                  className="w-full text-left px-3 py-1.5 text-[11px] hover:bg-[var(--vsc-menu-selection-background,rgba(255,255,255,0.1))] transition-colors flex items-center gap-2"
                >
                  <span className="text-red-400">●</span>
                  <span>Toggle Breakpoint</span>
                  <span className="text-secondary/40 text-[9px] ml-auto">F9</span>
                </button>

                <button
                  onClick={handleViewBreakpoints}
                  className="w-full text-left px-3 py-1.5 text-[11px] hover:bg-[var(--vsc-menu-selection-background,rgba(255,255,255,0.1))] transition-colors flex items-center gap-2"
                >
                  <List size={12} />
                  <span>View All Breakpoints</span>
                  {displayCount > 0 && (
                    <span className="text-secondary/40 text-[9px] ml-auto">
                      {breakpointSummary.length} file{breakpointSummary.length !== 1 ? 's' : ''}
                    </span>
                  )}
                </button>

                <button
                  onClick={handleClearBreakpoints}
                  className={`w-full text-left px-3 py-1.5 text-[11px] hover:bg-[var(--vsc-menu-selection-background,rgba(255,255,255,0.1))] transition-colors flex items-center gap-2 ${
                    displayCount > 0 ? 'text-red-400' : 'text-secondary/30 cursor-not-allowed'
                  }`}
                  disabled={displayCount === 0}
                >
                  <Trash2 size={12} />
                  <span>Clear All Breakpoints</span>
                  <span className="text-secondary/30 text-[9px] ml-auto">
                    {displayCount > 0 ? `(${displayCount})` : ''}
                  </span>
                </button>
              </div>
            </div>
          )}
        </div>

        <StatusBarSeparator />

        <StatusBarButton
          onClick={handleColumnSelectionClick}
          title="Toggle Column Selection Mode"
          active={columnSelection}
          className={columnSelection ? 'text-yellow-300' : ''}
        >
          <Code size={11} />
          <span>Column Selection</span>
        </StatusBarButton>
      </div>

      {/* Right cluster */}
      <div className="flex items-center h-full overflow-x-auto flex-shrink-0 gap-0">
        {position && (
          <StatusBarButton onClick={handlePositionClick} title="Go to Line/Column (Ctrl+G)">
            {`Ln ${position.lineNumber}, Col ${position.column}`}
          </StatusBarButton>
        )}

        <StatusBarSeparator />

        <StatusBarButton onClick={handleIndentClick} title="Select Indentation (click to change)">
          {`Spaces: ${currentIndentSize}`}
        </StatusBarButton>

        <StatusBarSeparator />

        <StatusBarButton onClick={handleEncodingClick} title="Select Encoding">
          {currentEncoding}
        </StatusBarButton>

        <StatusBarSeparator />

        <StatusBarButton onClick={handleEolClick} title="Select End of Line Sequence">
          {currentEol}
        </StatusBarButton>

        <StatusBarSeparator />

        <StatusBarButton onClick={handleLanguageClick} title="Select Language Mode">
          {currentLanguage}
        </StatusBarButton>

        <StatusBarSeparator />

        <StatusBarButton
          onClick={handlePrettierClick}
          title={
            isPrettierEnabled ? 'Prettier is enabled - Click to format' : 'Prettier is disabled'
          }
          className={isPrettierEnabled ? 'text-blue-300' : 'text-gray-400'}
        >
          <Sparkles size={11} />
          <span>Prettier</span>
        </StatusBarButton>

        <StatusBarSeparator />

        {/* ===== NEW: Read-Only toggle — Android Studio / VS Code style lock icon ===== */}
        <StatusBarButton
          onClick={handleReadOnlyClick}
          title={localReadOnly ? 'File is Read-Only — click to enable editing' : 'File is editable — click to make Read-Only'}
          active={localReadOnly}
          className={localReadOnly ? 'text-yellow-300' : ''}
        >
          {localReadOnly ? <Lock size={12} /> : <Unlock size={12} />}
          <span>{localReadOnly ? '' : ''}</span>
        </StatusBarButton>

        <StatusBarSeparator />

        <StatusBarButton
          onClick={onGoLiveClick}
          title={
            isInRoom
              ? isConnected
                ? 'Live Share: Connected — click to manage'
                : 'Live Share: Reconnecting...'
              : 'Go Live — start a collaboration session'
          }
          className={isInRoom && isConnected ? 'text-green-300' : ''}
        >
          {isInRoom ? (
            isConnected ? (
              <Wifi size={12} className="text-green-300" />
            ) : (
              <WifiOff size={12} className="text-yellow-300" />
            )
          ) : (
            <Wifi size={12} />
          )}
          <span>{isInRoom ? 'Live Share' : goLiveText}</span>
        </StatusBarButton>

        <StatusBarSeparator />

        <div className="relative h-full" ref={notifRef}>
          <StatusBarButton
            onClick={() => {
              onNotificationsClick?.();
              toggleNotifications();
            }}
            title={
              unreadNotificationCount > 0
                ? `${unreadNotificationCount} unread notification${unreadNotificationCount === 1 ? '' : 's'} — open notifications`
                : 'Notifications'
            }
            className="relative overflow-visible"
          >
            <span className="relative inline-flex items-center justify-center w-4 h-4">
              <Bell size={12} />
              {unreadNotificationCount > 0 && (
                <span
                  role="status"
                  aria-label={`${unreadNotificationCount} unread notification${unreadNotificationCount === 1 ? '' : 's'}`}
                  className={`absolute top-0 -right-1 h-1.5 w-1.5 rounded-full bg-red-400 ring-1 ring-[var(--statusbar-bg,#007acc)] transition-transform duration-200 ${
                    notificationPulse ? 'scale-110' : 'scale-100'
                  }`}
                />
              )}
            </span>
          </StatusBarButton>
        </div>
        {showNotifications &&
          createPortal(
            <>
              <div
                className="fixed inset-0 z-[999] bg-black/20"
                style={{ backdropFilter: 'blur(4px)', WebkitBackdropFilter: 'blur(4px)' }}
                aria-hidden="true"
              />
              <div
                ref={notificationDropdownRef}
                className="fixed bottom-[28px] right-2 z-[1000]"
              >
                <NotificationDropdown
                  onClose={closeNotifications}
                  isClosing={isClosingNotifications}
                />
              </div>
            </>,
            document.body,
          )}
      </div>

      <LanguageModal
        isOpen={showLanguageModal}
        currentLanguage={currentLanguage}
        onClose={() => setShowLanguageModal(false)}
        onConfirm={handleLanguageConfirm}
      />
    </div>
  );
};

export default StatusBar;