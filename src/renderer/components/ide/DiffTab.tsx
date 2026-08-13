// src/renderer/components/ide/DiffTab.tsx
//
// Renders a VS Code-style split diff view (old content <-> current content)
// inside a tab, matching the screenshot:
//   "FileName.tsx (File Saved) ↔ FileName.tsx"
//
// This is intentionally self-contained — it doesn't assume your
// VirtualTabHost internals, so you can wire it in however your tab
// system expects (as a VirtualTab renderer, or a special OpenFile kind).

import React, { useRef, useCallback, useEffect, useState } from "react";
import { DiffEditor, type DiffOnMount } from "@monaco-editor/react";
import type * as monacoEditor from "monaco-editor";
import { getMonacoTheme } from "../../monacoSetup";
import { X, GitBranch, ChevronLeft, ChevronRight, Copy, Check } from "lucide-react";

export interface DiffTabProps {
  /** File name shown on both sides, e.g. "VirtualTabHost.tsx" */
  fileName: string;
  /** Label for the left/old side, e.g. "File Saved", "Undo / Redo" */
  label: string;
  /** Full old content (left pane) */
  oldContent: string;
  /** Full new/current content (right pane) */
  newContent: string;
  /** Monaco language id, e.g. "typescript" */
  language: string;
  /** Optional close handler */
  onClose?: () => void;
  /** Optional callback when diff is accepted (applies changes) */
  onAccept?: () => void;
  /** Optional callback when diff is rejected (discards changes) */
  onReject?: () => void;
}

const DiffTab: React.FC<DiffTabProps> = ({ 
  fileName, 
  label, 
  oldContent, 
  newContent, 
  language,
  onClose,
  onAccept,
  onReject,
}) => {
  const diffEditorRef = useRef<monacoEditor.editor.IStandaloneDiffEditor | null>(null);
  const [theme, setTheme] = useState<string>(() => getMonacoTheme());
  const [isCopied, setIsCopied] = useState(false);
  const [showInlineDiff, setShowInlineDiff] = useState(false);
  const [modifiedContent, setModifiedContent] = useState<string>(newContent);

  // ===== THEME SYNC =====
  useEffect(() => {
    const observer = new MutationObserver(() => {
      const newTheme = getMonacoTheme();
      setTheme(newTheme);
      if (diffEditorRef.current) {
        try {
          const monaco = (window as any).monaco;
          if (monaco) {
            monaco.editor.setTheme(newTheme);
          }
        } catch (error) {
          // Ignore
        }
      }
    });

    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['data-theme-kind', 'data-theme-id', 'data-theme'],
    });

    // Also listen for custom theme change event
    const handleThemeChanged = (event: CustomEvent) => {
      const { isDark } = event.detail || {};
      if (isDark !== undefined) {
        const newTheme = isDark ? 'vs-dark' : 'vs-light';
        setTheme(newTheme);
        if (diffEditorRef.current) {
          try {
            const monaco = (window as any).monaco;
            if (monaco) {
              monaco.editor.setTheme(newTheme);
            }
          } catch (error) {
            // Ignore
          }
        }
      }
    };

    window.addEventListener('themeChanged', handleThemeChanged as EventListener);

    return () => {
      observer.disconnect();
      window.removeEventListener('themeChanged', handleThemeChanged as EventListener);
    };
  }, []);

  const handleMount: DiffOnMount = useCallback((editor) => {
    diffEditorRef.current = editor;
    editor.updateOptions({
      renderSideBySide: true,
      readOnly: true,
      renderOverviewRuler: true,
      diffWordWrap: "off",
      ignoreTrimWhitespace: false,
      renderIndicators: true,
      originalEditable: false,
      minimap: { enabled: false },
      fontFamily: "Consolas, 'Courier New', monospace",
      fontSize: 13,
      lineHeight: 1.5,
      scrollBeyondLastLine: false,
      renderWhitespace: "selection",
      renderControlCharacters: false,
      renderLineHighlight: "all",
      renderFinalNewline: "on",
      smoothScrolling: true,
      cursorSmoothCaretAnimation: "off",
      cursorBlinking: "solid",
      codeLens: false,
      inlayHints: { enabled: "off" },
    });
  }, []);

  const handleCopyDiff = useCallback(async () => {
    const diffText = `--- ${fileName} (${label})\n+++ ${fileName}\n\n` +
      `// OLD:\n${oldContent}\n\n// NEW:\n${newContent}`;
    
    try {
      await navigator.clipboard.writeText(diffText);
      setIsCopied(true);
      setTimeout(() => setIsCopied(false), 2000);
    } catch (error) {
      console.error('Failed to copy diff:', error);
    }
  }, [oldContent, newContent, fileName, label]);

  const handleToggleView = useCallback(() => {
    setShowInlineDiff(!showInlineDiff);
    if (diffEditorRef.current) {
      diffEditorRef.current.updateOptions({
        renderSideBySide: !showInlineDiff,
      });
    }
  }, [showInlineDiff]);

  const handleAccept = useCallback(() => {
    if (onAccept) {
      onAccept();
    }
  }, [onAccept]);

  const handleReject = useCallback(() => {
    if (onReject) {
      onReject();
    }
  }, [onReject]);

  // Get language display name
  const getLanguageDisplay = (lang: string) => {
    const map: Record<string, string> = {
      'typescript': 'TS',
      'javascript': 'JS',
      'json': 'JSON',
      'css': 'CSS',
      'scss': 'SCSS',
      'html': 'HTML',
      'markdown': 'MD',
      'python': 'PY',
      'yaml': 'YAML',
      'xml': 'XML',
      'sql': 'SQL',
      'plaintext': 'TXT',
    };
    return map[lang] || lang.toUpperCase();
  };

  // Calculate diff stats
  const diffStats = React.useMemo(() => {
    const oldLines = oldContent.split('\n');
    const newLines = newContent.split('\n');
    const added = newLines.filter(line => !oldLines.includes(line)).length;
    const removed = oldLines.filter(line => !newLines.includes(line)).length;
    const changed = Math.min(added, removed);
    return { added, removed, changed, total: oldLines.length + newLines.length };
  }, [oldContent, newContent]);

  const isDarkTheme = theme === 'vs-dark' || theme.includes('dark');

  return (
    <div 
      className="h-full flex flex-col"
      style={{ 
        background: isDarkTheme ? "rgba(30, 30, 30, 0.95)" : "rgba(245, 245, 245, 0.95)",
        backdropFilter: "blur(8px)",
        borderRadius: "12px",
        margin: "4px",
        border: `1px solid ${isDarkTheme ? 'var(--vsc-side-bar-border, #2d2d2d)' : 'rgba(200, 200, 200, 0.5)'}`,
        boxShadow: isDarkTheme 
          ? "0 4px 24px rgba(0, 0, 0, 0.08), 0 1px 4px rgba(0, 0, 0, 0.04)"
          : "0 4px 24px rgba(0, 0, 0, 0.04), 0 1px 4px rgba(0, 0, 0, 0.02)",
        overflow: "hidden",
      }}
    >
      {/* Diff header bar */}
      <div
        className="flex items-center justify-between px-3 py-1.5 text-[12px] flex-shrink-0"
        style={{
          borderBottom: `1px solid ${isDarkTheme ? 'var(--vsc-side-bar-border, #2d2d2d)' : 'rgba(200, 200, 200, 0.3)'}`,
          color: isDarkTheme ? "var(--vsc-foreground)" : "#333333",
          background: isDarkTheme ? "rgba(30, 30, 30, 0.6)" : "rgba(245, 245, 245, 0.6)",
          backdropFilter: "blur(4px)",
          borderTopLeftRadius: "12px",
          borderTopRightRadius: "12px",
        }}
      >
        <div className="flex items-center gap-2 min-w-0">
          {onClose && (
            <button
              onClick={onClose}
              className="p-0.5 rounded hover:bg-btn-hover transition-colors flex-shrink-0"
              style={{ color: isDarkTheme ? "var(--vsc-description-foreground)" : "rgba(0,0,0,0.5)" }}
              title="Close diff"
            >
              <X size={14} />
            </button>
          )}
          <span className="opacity-90 truncate font-medium">{fileName}</span>
          <span className="opacity-50 text-[10px]">({label})</span>
          <span className="opacity-50 mx-1">↔</span>
          <span className="opacity-90 truncate">{fileName}</span>
          
          {/* Language badge */}
          <span 
            className="text-[9px] px-1.5 py-0.5 rounded opacity-60"
            style={{
              background: isDarkTheme ? "rgba(255,255,255,0.08)" : "rgba(0,0,0,0.06)",
            }}
          >
            {getLanguageDisplay(language)}
          </span>
        </div>

        <div className="flex items-center gap-0.5 flex-shrink-0">
          {/* Diff stats */}
          <div className="flex items-center gap-1 mr-1 text-[9px]">
            {diffStats.added > 0 && (
              <span className="text-green-500">+{diffStats.added}</span>
            )}
            {diffStats.removed > 0 && (
              <span className="text-red-500">-{diffStats.removed}</span>
            )}
            {diffStats.changed > 0 && (
              <span className="text-yellow-500">~{diffStats.changed}</span>
            )}
          </div>

          {/* Toggle view button */}
          <button
            onClick={handleToggleView}
            className="p-0.5 rounded hover:bg-btn-hover transition-colors"
            style={{ color: isDarkTheme ? "var(--vsc-description-foreground)" : "rgba(0,0,0,0.5)" }}
            title={showInlineDiff ? "Switch to side-by-side view" : "Switch to inline view"}
          >
            {showInlineDiff ? <ChevronLeft size={14} /> : <ChevronRight size={14} />}
          </button>

          {/* Copy diff button */}
          <button
            onClick={handleCopyDiff}
            className="p-0.5 rounded hover:bg-btn-hover transition-colors"
            style={{ color: isCopied ? "#50b050" : (isDarkTheme ? "var(--vsc-description-foreground)" : "rgba(0,0,0,0.5)") }}
            title="Copy diff"
          >
            {isCopied ? <Check size={14} /> : <Copy size={14} />}
          </button>

          {/* Action buttons */}
          {onAccept && (
            <button
              onClick={handleAccept}
              className="px-2 py-0.5 rounded text-[10px] font-medium transition-colors hover:opacity-80"
              style={{
                background: "#50b050",
                color: "#ffffff",
              }}
              title="Apply changes"
            >
              Accept
            </button>
          )}
          {onReject && (
            <button
              onClick={handleReject}
              className="px-2 py-0.5 rounded text-[10px] font-medium transition-colors hover:opacity-80"
              style={{
                background: "#e51400",
                color: "#ffffff",
              }}
              title="Discard changes"
            >
              Reject
            </button>
          )}
        </div>
      </div>

      {/* Diff editor */}
      <div className="flex-1 overflow-hidden" style={{ borderRadius: "0 0 12px 12px" }}>
        <DiffEditor
          height="100%"
          language={language}
          original={oldContent}
          modified={modifiedContent}
          theme={theme}
          onMount={handleMount}
          options={{
            readOnly: true,
            renderSideBySide: !showInlineDiff,
            automaticLayout: true,
            renderOverviewRuler: true,
            diffWordWrap: "off",
            ignoreTrimWhitespace: false,
            renderIndicators: true,
            originalEditable: false,
            scrollbar: {
              vertical: "auto",
              horizontal: "auto",
              verticalScrollbarSize: 6,
              horizontalScrollbarSize: 6,
              useShadows: false,
              verticalHasArrows: false,
              horizontalHasArrows: false,
              alwaysConsumeMouseWheel: false,
            },
            minimap: { enabled: false },
            fontFamily: "Consolas, 'Courier New', monospace",
            fontSize: 13,
            lineHeight: 1.5,
            scrollBeyondLastLine: false,
            renderWhitespace: "selection",
            renderControlCharacters: false,
            renderLineHighlight: "all",
            renderFinalNewline: "on",
            smoothScrolling: true,
            cursorSmoothCaretAnimation: "off",
            cursorBlinking: "solid",
            codeLens: false,
            inlayHints: { enabled: "off" },
          }}
        />
      </div>

      {/* Footer with info */}
      <div
        className="flex items-center justify-between px-3 py-1 text-[9px] flex-shrink-0"
        style={{
          borderTop: `1px solid ${isDarkTheme ? 'var(--vsc-side-bar-border, #2d2d2d)' : 'rgba(200, 200, 200, 0.3)'}`,
          color: isDarkTheme ? "var(--vsc-description-foreground)" : "rgba(0,0,0,0.4)",
          background: isDarkTheme ? "rgba(30, 30, 30, 0.4)" : "rgba(245, 245, 245, 0.4)",
          borderBottomLeftRadius: "12px",
          borderBottomRightRadius: "12px",
        }}
      >
        <span>
          {diffStats.total} lines • {diffStats.added} added • {diffStats.removed} removed
        </span>
        <span>
          {showInlineDiff ? "Inline view" : "Side-by-side view"}
        </span>
      </div>
    </div>
  );
};

export default React.memo(DiffTab);