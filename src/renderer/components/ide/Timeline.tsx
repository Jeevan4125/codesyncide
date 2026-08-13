// src/renderer/components/ide/Timeline.tsx
//
// VS Code-style Timeline panel. Tracks "checkpoint" events (Save, Undo, Redo)
// per file with a FULL content snapshot attached to each entry, so clicking
// an entry can open a real diff (old snapshot <-> current/next snapshot)
// instead of just a text description.
//
// Save entries open a diff tab. Undo/Redo entries open the file as a
// normal editable tab via onOpenFile.

import React, { useCallback, useEffect, useMemo, useState, useRef } from "react";
import type * as monacoEditor from "monaco-editor";
import {
  ChevronDown,
  ChevronRight,
  History,
  RotateCcw,
  RotateCw,
  Save,
  Trash2,
  Clock,
} from "lucide-react";

export type TimelineEntryType = "save" | "undo" | "redo";

export interface FileHistoryEntry {
  id: string;
  type: TimelineEntryType;
  timestamp: number;
  filePath: string;
  /** Full file content AFTER this event happened. Used for diffing. */
  snapshot: string;
  /** Full file content BEFORE this event happened (for one-click diff vs previous state). */
  previousSnapshot: string;
}

interface TimelineFileInfo {
  path: string;
  name: string;
}

interface TimelineProps {
  activeFile: TimelineFileInfo | null;
  editor?: monacoEditor.editor.IStandaloneCodeEditor | null;
  defaultCollapsed?: boolean;
  maxEntries?: number;
  /**
   * Called when the user clicks a "save" entry.
   * `oldContent` / `newContent` are FULL file text — render these with
   * Monaco's DiffEditor in a tab titled e.g.
   * "`${fileName} (File Saved)` ↔ `${fileName}`".
   */
  onOpenDiff?: (filePath: string, fileName: string, oldContent: string, newContent: string, label: string) => void;
  /**
   * Called when the user clicks an "undo" or "redo" entry.
   * Opens (or focuses, if already open) the file as a normal editable tab.
   */
  onOpenFile?: (filePath: string) => void;
  registerSaveRecorder?: (recordSave: (filePath: string, newContent: string) => void) => void;
}

function formatTime(timestamp: number): string {
  const now = Date.now();
  const diff = now - timestamp;
  if (diff < 5000) return "now";
  if (diff < 60000) return `${Math.floor(diff / 1000)}s`;
  if (diff < 3600000) return `${Math.floor(diff / 60000)}m`;
  if (diff < 86400000) return `${Math.floor(diff / 3600000)}h`;
  if (diff < 172800000) return "1 day";
  if (diff < 604800000) return `${Math.floor(diff / 86400000)} days`;
  const date = new Date(timestamp);
  return date.toLocaleDateString();
}

function getTypeIcon(type: TimelineEntryType, size = 12) {
  const props = { size, className: "flex-shrink-0" };
  switch (type) {
    case "save":
      return <Save {...props} />;
    case "undo":
      return <RotateCcw {...props} />;
    case "redo":
      return <RotateCw {...props} />;
  }
}

function getTypeColor(type: TimelineEntryType): string {
  switch (type) {
    case "save":
      return "#50b050";
    case "undo":
      return "#f0a030";
    case "redo":
      return "#30a0f0";
  }
}

function getTypeLabel(type: TimelineEntryType): string {
  switch (type) {
    case "save":
      return "File Saved";
    case "undo":
      return "Undo";
    case "redo":
      return "Redo";
  }
}

const Timeline: React.FC<TimelineProps> = ({
  activeFile,
  editor,
  defaultCollapsed = true,
  maxEntries = 100,
  onOpenDiff,
  onOpenFile,
  registerSaveRecorder,
}) => {
  const [collapsed, setCollapsed] = useState(defaultCollapsed);
  const [entries, setEntries] = useState<FileHistoryEntry[]>([]);

  const editorRef = useRef<monacoEditor.editor.IStandaloneCodeEditor | null>(null);
  const entriesByFileRef = useRef<Map<string, FileHistoryEntry[]>>(new Map());
  const lastContentRef = useRef<Map<string, string>>(new Map());
  const disposablesRef = useRef<monacoEditor.IDisposable[]>([]);
  const saveTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  useEffect(() => {
    editorRef.current = editor || null;
  }, [editor]);

  const currentContent = useCallback(() => {
    const model = editorRef.current?.getModel();
    return model ? model.getValue() : "";
  }, []);

  const pushEntry = useCallback(
    (filePath: string, type: TimelineEntryType, newContent: string, previousContent?: string) => {
      // Get the previous content - either passed in or from our cache
      const prev = previousContent ?? lastContentRef.current.get(filePath) ?? newContent;
      
      // Skip no-op saves (content hasn't changed)
      if (prev === newContent && type === "save") return;

      // Check if we already have an identical entry to avoid duplicates
      const existing = entriesByFileRef.current.get(filePath) ?? [];
      if (existing.length > 0) {
        const latest = existing[0];
        // Skip if the latest entry is the same type and has the same snapshot
        if (latest.snapshot === newContent && latest.type === type) {
          return;
        }
      }

      const entry: FileHistoryEntry = {
        id: `${type}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        type,
        timestamp: Date.now(),
        filePath,
        snapshot: newContent,
        previousSnapshot: prev,
      };

      const list = [entry, ...existing].slice(0, maxEntries);
      entriesByFileRef.current.set(filePath, list);
      lastContentRef.current.set(filePath, newContent);

      // Update UI if this is the active file
      if (activeFile?.path === filePath) {
        setEntries([...list]);
        console.log(`[Timeline] Added ${type} entry for ${filePath}, total: ${list.length}`);
      }
    },
    [activeFile, maxEntries]
  );

  // ===== Register the imperative save recorder with IDEWorkspace =====
  useEffect(() => {
    if (registerSaveRecorder) {
      registerSaveRecorder((filePath: string, newContent: string) => {
        console.log(`[Timeline] External save recorded for ${filePath}`);
        pushEntry(filePath, "save", newContent);
      });
    }
  }, [registerSaveRecorder, pushEntry]);

  // Load / reset entries when active file changes
  useEffect(() => {
    if (!activeFile) {
      setEntries([]);
      return;
    }
    const fileEntries = entriesByFileRef.current.get(activeFile.path) ?? [];
    setEntries([...fileEntries]);
    lastContentRef.current.set(activeFile.path, currentContent());
    console.log(`[Timeline] Loaded ${fileEntries.length} entries for ${activeFile.path}`);
  }, [activeFile, currentContent]);

  // ===== ATTACH EDITOR LISTENERS =====
  useEffect(() => {
    // Clean up previous listeners
    disposablesRef.current.forEach((d) => d.dispose());
    disposablesRef.current = [];

    const ed = editorRef.current;
    if (!ed || !activeFile) return;

    const model = ed.getModel();
    if (!model) return;

    // Initialize last content
    if (!lastContentRef.current.has(activeFile.path)) {
      lastContentRef.current.set(activeFile.path, model.getValue());
    }

    // ===== LISTENER 1: Monaco content changes (undo/redo detection) =====
    const changeDisposable = model.onDidChangeContent((e: any) => {
      if (e.isFlush) return;
      
      const currentValue = model.getValue();
      
      if (e.isUndoing) {
        // On undo, capture the state before undo as previous
        const beforeUndo = lastContentRef.current.get(activeFile.path) ?? currentValue;
        pushEntry(activeFile.path, "undo", currentValue, beforeUndo);
      } else if (e.isRedoing) {
        // On redo, capture the state before redo as previous
        const beforeRedo = lastContentRef.current.get(activeFile.path) ?? currentValue;
        pushEntry(activeFile.path, "redo", currentValue, beforeRedo);
      } else {
        // Plain typing: update last content silently
        lastContentRef.current.set(activeFile.path, currentValue);
      }
    });
    disposablesRef.current.push(changeDisposable);

    // ===== LISTENER 2: Keyboard shortcut for Ctrl/Cmd+S =====
    const keyListener = (ev: KeyboardEvent) => {
      // Check for Ctrl+S or Cmd+S
      if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === "s") {
        ev.preventDefault(); // Prevent browser save dialog
        
        // Debounce saves to avoid multiple rapid entries
        if (saveTimeoutRef.current) {
          clearTimeout(saveTimeoutRef.current);
        }
        
        saveTimeoutRef.current = setTimeout(() => {
          const content = currentContent();
          if (content) {
            console.log(`[Timeline] Manual save recorded for ${activeFile.path}`);
            pushEntry(activeFile.path, "save", content);
          }
          saveTimeoutRef.current = null;
        }, 100);
      }
    };

    const domNode = ed.getDomNode();
    if (domNode) {
      domNode.addEventListener("keydown", keyListener);
    }

    // ===== LISTENER 3: Command palette save command (if available) =====
    // Some editors trigger save via commands, listen for that too
    const commandListener = (commandId: string) => {
      if (commandId === 'editor.action.save') {
        setTimeout(() => {
          const content = currentContent();
          if (content) {
            console.log(`[Timeline] Command save recorded for ${activeFile.path}`);
            pushEntry(activeFile.path, "save", content);
          }
        }, 50);
      }
    };

    // Try to register command listener if editor supports it
    try {
      const commandDisposable = ed.onDidAttemptReadOnlyEdit?.((e: any) => {
        // This is a fallback for command-based saves
        if (e?.commandId === 'editor.action.save') {
          setTimeout(() => {
            const content = currentContent();
            if (content) {
              pushEntry(activeFile.path, "save", content);
            }
          }, 50);
        }
      });
      if (commandDisposable) {
        disposablesRef.current.push(commandDisposable);
      }
    } catch (e) {
      // Ignore if not supported
    }

    // ===== CLEANUP =====
    return () => {
      if (domNode) {
        domNode.removeEventListener("keydown", keyListener);
      }
      if (saveTimeoutRef.current) {
        clearTimeout(saveTimeoutRef.current);
        saveTimeoutRef.current = null;
      }
      disposablesRef.current.forEach((d) => d.dispose());
      disposablesRef.current = [];
    };
  }, [activeFile, editor, pushEntry, currentContent]);

  // ===== CLEAR HISTORY =====
  const clearHistory = useCallback(() => {
    if (!activeFile) return;
    entriesByFileRef.current.delete(activeFile.path);
    lastContentRef.current.delete(activeFile.path);
    setEntries([]);
    console.log(`[Timeline] Cleared history for ${activeFile.path}`);
  }, [activeFile]);

  // ===== HANDLE ENTRY CLICK =====
  const handleEntryClick = useCallback(
    (entry: FileHistoryEntry) => {
      if (!activeFile) return;

      // All entries now open a diff view (old ↔ new snapshot)
      onOpenDiff?.(
        entry.filePath,
        activeFile.name,
        entry.previousSnapshot,
        entry.snapshot,
        getTypeLabel(entry.type)
      );
    },
    [onOpenDiff, activeFile]
  );

  const grouped = useMemo(() => entries, [entries]);

  return (
    <div
      className="flex flex-col flex-shrink-0"
      style={{
        borderTop: "1px solid var(--vsc-side-bar-border)",
        backgroundColor: "var(--vsc-side-bar-background)",
        color: "var(--vsc-foreground)",
      }}
    >
      {/* Header */}
      <div
        className="flex items-center justify-between px-3 py-1 cursor-pointer select-none"
        onClick={() => setCollapsed((c) => !c)}
      >
        <div className="flex items-center gap-1 min-w-0">
          {collapsed ? (
            <ChevronRight size={12} style={{ color: "var(--vsc-description-foreground)" }} />
          ) : (
            <ChevronDown size={12} style={{ color: "var(--vsc-description-foreground)" }} />
          )}
          <History size={13} style={{ color: "var(--vsc-description-foreground)" }} />
          <span
            className="text-[10px] font-semibold uppercase tracking-wider truncate"
            style={{ color: "var(--vsc-description-foreground)" }}
          >
            Timeline
          </span>
          {!collapsed && entries.length > 0 && (
            <span
              className="text-[9px] px-1.5 py-0.5 rounded"
              style={{
                background: "var(--vsc-badge-background)",
                color: "var(--vsc-badge-foreground)",
              }}
            >
              {entries.length}
            </span>
          )}
        </div>

        {activeFile && !collapsed && entries.length > 0 && (
          <button
            className="p-0.5 rounded hover:bg-[var(--vsc-toolbar-hoverBackground)] transition-colors"
            style={{ color: "var(--vsc-description-foreground)" }}
            onClick={(e) => {
              e.stopPropagation();
              clearHistory();
            }}
            title="Clear history"
          >
            <Trash2 size={12} />
          </button>
        )}
      </div>

      {/* Content */}
      {!collapsed && (
        <div className="max-h-[240px] overflow-y-auto pb-1">
          {!activeFile ? (
            <div className="px-3 py-1.5 text-[11px]" style={{ color: "var(--vsc-description-foreground)" }}>
              No file open.
            </div>
          ) : grouped.length === 0 ? (
            <div className="px-3 py-1.5 text-[11px]" style={{ color: "var(--vsc-description-foreground)" }}>
              Save, undo, or redo to see history here.
            </div>
          ) : (
            grouped.map((entry) => {
              const color = getTypeColor(entry.type);
              return (
                <div
                  key={entry.id}
                  className="flex items-center gap-2 px-3 py-1 cursor-pointer text-[12px] hover:bg-[var(--vsc-menu-background)] transition-colors"
                  onClick={() => handleEntryClick(entry)}
                  title={`Click to view diff (${getTypeLabel(entry.type)})`}
                >
                  <span style={{ color }}>{getTypeIcon(entry.type)}</span>
                  <span className="flex-1 truncate" style={{ color: "var(--vsc-foreground)" }}>
                    {getTypeLabel(entry.type)}
                  </span>
                  <span
                    className="flex items-center gap-1 text-[10px] flex-shrink-0"
                    style={{ color: "var(--vsc-description-foreground)" }}
                  >
                    <Clock size={9} className="opacity-60" />
                    {formatTime(entry.timestamp)}
                  </span>
                </div>
              );
            })
          )}
        </div>
      )}
    </div>
  );
};

export default React.memo(Timeline);