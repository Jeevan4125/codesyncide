import React, { useMemo, useState } from "react";
import ShortcutSearch, { ShortcutSortMode, ShortcutFilterMode } from "./ShortcutSearch";
import ShortcutTable from "./ShortcutTable";
import ShortcutRecorderModal from "./ShortcutRecorderModal";
import { useShortcuts } from "../store/useShortcuts";
import { ResolvedShortcut, ShortcutRegistry } from "../services/ShortcutRegistry";
import { ShortcutStorage } from "../services/ShortcutStorage";
import { formatKeybinding } from "../services/ShortcutResolver";
import ShortcutConflictDialog from "./ShortcutConflictDialog";

interface KeyboardShortcutsEditorProps {
  onOpenJson: () => void;
}

/**
 * KeyboardShortcutsEditor
 * -------------------------
 * Top-level page component for the "Keyboard Shortcuts" editor tab.
 * Composes the toolbar (search/record/sort/filter/JSON) and the shortcut
 * table, and owns the recorder modal + remove/reset actions that mutate
 * ShortcutStorage.
 */
const KeyboardShortcutsEditor: React.FC<KeyboardShortcutsEditorProps> = ({
  onOpenJson,
}) => {
  const shortcuts = useShortcuts();
  const [query, setQuery] = useState("");
  const [recordedFilterChord, setRecordedFilterChord] = useState<string | null>(null);
  const [sortMode, setSortMode] = useState<ShortcutSortMode>("command-asc");
  const [filterMode, setFilterMode] = useState<ShortcutFilterMode>("all");
  const [editingTarget, setEditingTarget] = useState<ResolvedShortcut | null>(null);
  const [pendingConflict, setPendingConflict] = useState<{
    chord: string;
    conflicts: ResolvedShortcut[];
  } | null>(null);

  const filtered = useMemo(() => {
    let list = shortcuts;

    if (query.trim()) {
      const q = query.trim().toLowerCase();
      list = list.filter(
        (s) =>
          s.command.toLowerCase().includes(q) ||
          s.id.toLowerCase().includes(q) ||
          formatKeybinding(s.keybinding).toLowerCase().includes(q) ||
          (s.when ?? "").toLowerCase().includes(q),
      );
    }

    if (recordedFilterChord) {
      list = list.filter((s) => s.keybinding === recordedFilterChord);
    }

    if (filterMode === "user") {
      list = list.filter((s) => s.source === "User");
    } else if (filterMode === "default") {
      list = list.filter((s) => s.source === "Default");
    } else if (filterMode === "unbound") {
      list = list.filter((s) => !s.keybinding);
    } else if (filterMode === "conflicts") {
      list = list.filter(
        (shortcut) =>
          shortcut.keybinding !== null &&
          ShortcutRegistry.findByKeybinding(shortcut.keybinding, shortcut.id).length > 0,
      );
    }

    const sorted = [...list];
    if (sortMode === "command-asc") {
      sorted.sort((a, b) => a.command.localeCompare(b.command));
    } else if (sortMode === "command-desc") {
      sorted.sort((a, b) => b.command.localeCompare(a.command));
    } else if (sortMode === "source") {
      sorted.sort((a, b) => a.source.localeCompare(b.source) || a.command.localeCompare(b.command));
    }

    return sorted;
  }, [shortcuts, query, recordedFilterChord, filterMode, sortMode]);

  const handleRemove = (shortcut: ResolvedShortcut) => {
    ShortcutStorage.removeKeybinding(shortcut.id);
  };

  const handleReset = (shortcut: ResolvedShortcut) => {
    ShortcutStorage.resetKeybinding(shortcut.id);
  };

  const handleSave = (chord: string) => {
    if (editingTarget) {
      const conflicts = ShortcutRegistry.findByKeybinding(chord, editingTarget.id);
      if (conflicts.length > 0) {
        setPendingConflict({ chord, conflicts });
        return;
      }
      ShortcutStorage.setKeybinding(editingTarget.id, chord, editingTarget.when);
    }
    setEditingTarget(null);
  };

  const handleReplaceConflicts = () => {
    if (!pendingConflict || !editingTarget) return;
    pendingConflict.conflicts.forEach((conflict) =>
      ShortcutStorage.removeKeybinding(conflict.id),
    );
    ShortcutStorage.setKeybinding(editingTarget.id, pendingConflict.chord, editingTarget.when);
    setPendingConflict(null);
    setEditingTarget(null);
  };

  return (
    <div
      className="h-full flex flex-col"
      style={{
        backgroundColor: "var(--vsc-editor-background)",
        color: "var(--vsc-foreground)",
      }}
    >
      <ShortcutSearch
        query={query}
        onQueryChange={setQuery}
        onOpenJson={onOpenJson}
        onRecordKeysSearch={setRecordedFilterChord}
        recordedFilterChord={
          recordedFilterChord ? formatKeybinding(recordedFilterChord) : null
        }
        sortMode={sortMode}
        onSortModeChange={setSortMode}
        filterMode={filterMode}
        onFilterModeChange={setFilterMode}
      />

      <ShortcutTable
        shortcuts={filtered}
        highlightQuery={query}
        onEdit={setEditingTarget}
        onRemove={handleRemove}
        onReset={handleReset}
      />

      {editingTarget && (
        <ShortcutRecorderModal
          target={editingTarget}
          onCancel={() => setEditingTarget(null)}
          onSave={handleSave}
        />
      )}
      {pendingConflict && (
        <ShortcutConflictDialog
          conflicts={pendingConflict.conflicts}
          onClose={() => setPendingConflict(null)}
          onReplace={handleReplaceConflicts}
        />
      )}
    </div>
  );
};

export default KeyboardShortcutsEditor;