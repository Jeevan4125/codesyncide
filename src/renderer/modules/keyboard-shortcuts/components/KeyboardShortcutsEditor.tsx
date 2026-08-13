import React, { useMemo, useState } from "react";
import ShortcutSearch, { ShortcutSortMode, ShortcutFilterMode } from "./ShortcutSearch";
import ShortcutTable from "./ShortcutTable";
import ShortcutRecorderModal from "./ShortcutRecorderModal";
import { useShortcuts } from "../store/useShortcuts";
import { ResolvedShortcut } from "../services/ShortcutRegistry";
import { ShortcutStorage } from "../services/ShortcutStorage";
import { formatKeybinding } from "../services/ShortcutResolver";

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
      const counts = new Map<string, number>();
      for (const s of shortcuts) {
        if (!s.keybinding) continue;
        counts.set(s.keybinding, (counts.get(s.keybinding) ?? 0) + 1);
      }
      list = list.filter((s) => s.keybinding && (counts.get(s.keybinding) ?? 0) > 1);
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
      ShortcutStorage.setKeybinding(editingTarget.id, chord, editingTarget.when);
    }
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
    </div>
  );
};

export default KeyboardShortcutsEditor;