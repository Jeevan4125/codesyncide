import React, { useState } from "react";
import { Search, X, FileJson, ArrowUpDown, Filter, Keyboard } from "lucide-react";

export type ShortcutSortMode = "command-asc" | "command-desc" | "source";
export type ShortcutFilterMode = "all" | "user" | "default" | "unbound" | "conflicts";

interface ShortcutSearchProps {
  query: string;
  onQueryChange: (q: string) => void;
  onOpenJson: () => void;
  onRecordKeysSearch: (chord: string | null) => void;
  recordedFilterChord: string | null;
  sortMode: ShortcutSortMode;
  onSortModeChange: (mode: ShortcutSortMode) => void;
  filterMode: ShortcutFilterMode;
  onFilterModeChange: (mode: ShortcutFilterMode) => void;
}

const SORT_LABELS: Record<ShortcutSortMode, string> = {
  "command-asc": "Command (A-Z)",
  "command-desc": "Command (Z-A)",
  source: "Source",
};

const FILTER_LABELS: Record<ShortcutFilterMode, string> = {
  all: "All Commands",
  user: "User",
  default: "Default",
  unbound: "Unassigned Keybindings",
  conflicts: "Conflicts",
};

const ShortcutSearch: React.FC<ShortcutSearchProps> = ({
  query,
  onQueryChange,
  onOpenJson,
  onRecordKeysSearch,
  recordedFilterChord,
  sortMode,
  onSortModeChange,
  filterMode,
  onFilterModeChange,
}) => {
  const [showSortMenu, setShowSortMenu] = useState(false);
  const [showFilterMenu, setShowFilterMenu] = useState(false);
  const [isRecordingFilter, setIsRecordingFilter] = useState(false);

  const startRecordKeysSearch = () => {
    setIsRecordingFilter(true);
    const handleKeyDown = (e: KeyboardEvent) => {
      e.preventDefault();
      e.stopPropagation();
      if (e.key === "Escape") {
        cleanup();
        onRecordKeysSearch(null);
        return;
      }
      const parts: string[] = [];
      if (e.ctrlKey || e.metaKey) parts.push("ctrl");
      if (e.shiftKey) parts.push("shift");
      if (e.altKey) parts.push("alt");
      const key = e.key.toLowerCase();
      if (!["control", "shift", "alt", "meta"].includes(key)) {
        parts.push(key);
        onRecordKeysSearch(parts.join("+"));
        cleanup();
      }
    };
    const cleanup = () => {
      setIsRecordingFilter(false);
      window.removeEventListener("keydown", handleKeyDown, true);
    };
    window.addEventListener("keydown", handleKeyDown, true);
  };

  return (
    <div className="flex items-center gap-2 px-3 py-2 border-b border-border bg-background flex-shrink-0">
      <div className="flex-1 flex items-center gap-2 bg-btn rounded-sm px-2 py-1.5 min-w-0 focus-within:ring-1 focus-within:ring-primary/40">
        <Search size={13} className="text-secondary flex-shrink-0" />
        <input
          value={query}
          onChange={(e) => onQueryChange(e.target.value)}
          placeholder="Type to search in keybindings"
          className="flex-1 bg-transparent outline-none text-[13px] text-primary placeholder:text-secondary/60 min-w-0"
        />
        {recordedFilterChord && (
          <span
            className="flex items-center gap-1 px-1.5 py-0.5 rounded text-[11px] text-primary flex-shrink-0"
            style={{ backgroundColor: "var(--vsc-accent-color)", opacity: 0.85 }}
          >
            {recordedFilterChord}
            <button
              onClick={() => onRecordKeysSearch(null)}
              className="hover:opacity-70"
              title="Clear recorded filter"
            >
              <X size={10} />
            </button>
          </span>
        )}
        {query && (
          <button
            onClick={() => onQueryChange("")}
            className="text-secondary hover:text-primary flex-shrink-0"
            title="Clear search"
          >
            <X size={13} />
          </button>
        )}
      </div>

      <button
        onClick={startRecordKeysSearch}
        title="Record Keys"
        className={`flex items-center gap-1.5 px-2 py-1.5 rounded-sm text-[12px] border transition-colors ${
          isRecordingFilter
            ? "text-primary"
            : "border-border text-secondary hover:text-primary hover:bg-btn-hover"
        }`}
        style={
          isRecordingFilter
            ? { backgroundColor: "var(--vsc-accent-color)", borderColor: "var(--vsc-accent-color)", opacity: 0.9 }
            : undefined
        }
      >
        <Keyboard size={13} />
        {isRecordingFilter ? "Press keys..." : "Record Keys"}
      </button>

      <div className="relative">
        <button
          onClick={() => {
            setShowSortMenu((s) => !s);
            setShowFilterMenu(false);
          }}
          title="Sort"
          className="flex items-center gap-1 p-1.5 rounded-sm text-secondary hover:text-primary hover:bg-btn-hover"
        >
          <ArrowUpDown size={14} />
        </button>
        {showSortMenu && (
          <>
            <div className="fixed inset-0 z-10" onClick={() => setShowSortMenu(false)} />
            <div className="absolute right-0 top-full mt-1 z-20 w-44 bg-card border border-border rounded-sm shadow-lg py-1">
              {(Object.keys(SORT_LABELS) as ShortcutSortMode[]).map((mode) => (
                <button
                  key={mode}
                  onClick={() => {
                    onSortModeChange(mode);
                    setShowSortMenu(false);
                  }}
                  className={`w-full text-left px-3 py-1.5 text-[12px] hover:bg-btn-hover ${
                    sortMode === mode ? "text-primary" : "text-secondary"
                  }`}
                >
                  {SORT_LABELS[mode]}
                </button>
              ))}
            </div>
          </>
        )}
      </div>

      <div className="relative">
        <button
          onClick={() => {
            setShowFilterMenu((s) => !s);
            setShowSortMenu(false);
          }}
          title="Filter"
          className={`flex items-center gap-1 p-1.5 rounded-sm hover:bg-btn-hover ${
            filterMode !== "all" ? "text-primary" : "text-secondary hover:text-primary"
          }`}
        >
          <Filter size={14} />
        </button>
        {showFilterMenu && (
          <>
            <div className="fixed inset-0 z-10" onClick={() => setShowFilterMenu(false)} />
            <div className="absolute right-0 top-full mt-1 z-20 w-52 bg-card border border-border rounded-sm shadow-lg py-1">
              {(Object.keys(FILTER_LABELS) as ShortcutFilterMode[]).map((mode) => (
                <button
                  key={mode}
                  onClick={() => {
                    onFilterModeChange(mode);
                    setShowFilterMenu(false);
                  }}
                  className={`w-full text-left px-3 py-1.5 text-[12px] hover:bg-btn-hover ${
                    filterMode === mode ? "text-primary" : "text-secondary"
                  }`}
                >
                  {FILTER_LABELS[mode]}
                </button>
              ))}
            </div>
          </>
        )}
      </div>

      <div className="w-px h-5 bg-border flex-shrink-0" />

      <button
        onClick={onOpenJson}
        title="Open Keyboard Shortcuts (JSON)"
        className="flex items-center gap-1.5 px-2 py-1.5 rounded-sm text-[12px] text-secondary hover:text-primary hover:bg-btn-hover flex-shrink-0"
      >
        <FileJson size={13} />
        Open Keyboard Shortcuts (JSON)
      </button>
    </div>
  );
};

export default ShortcutSearch;