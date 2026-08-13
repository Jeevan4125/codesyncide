import React, { useEffect, useRef, useState } from "react";
import { Search, SlidersHorizontal, FileJson, CheckCircle2, X } from "lucide-react";

export type SettingsFilterMode = "all" | "modified" | "user" | "workspace";

interface SettingsSearchProps {
  query: string;
  onQueryChange: (q: string) => void;
  filterMode: SettingsFilterMode;
  onFilterModeChange: (mode: SettingsFilterMode) => void;
  onOpenJson: () => void;
  syncing?: boolean;
}

const FILTER_LABELS: Record<SettingsFilterMode, string> = {
  all: "All Settings",
  modified: "Modified Settings",
  user: "User",
  workspace: "Workspace",
};

const SettingsSearch: React.FC<SettingsSearchProps> = ({
  query,
  onQueryChange,
  filterMode,
  onFilterModeChange,
  onOpenJson,
  syncing = false,
}) => {
  const [filterOpen, setFilterOpen] = useState(false);
  const filterRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!filterOpen) return;
    const handler = (e: MouseEvent) => {
      if (filterRef.current && !filterRef.current.contains(e.target as Node)) {
        setFilterOpen(false);
      }
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, [filterOpen]);

  return (
    <div
      className="flex items-center gap-2 px-4 py-3 border-b flex-shrink-0"
      style={{
        borderColor: "var(--vsc-side-bar-border)",
        backgroundColor: "var(--vsc-side-bar-background)",
      }}
    >
      <div className="relative flex-1 max-w-xl">
        <Search
          size={14}
          className="absolute left-2.5 top-1/2 -translate-y-1/2"
          style={{ color: "var(--vsc-description-foreground)" }}
        />
        <input
          autoFocus
          value={query}
          onChange={(e) => onQueryChange(e.target.value)}
          placeholder="Search settings"
          className="w-full pl-8 pr-8 py-1.5 border rounded-[2px] text-[13px] outline-none transition-colors duration-100"
          style={{
            backgroundColor: "var(--vsc-input-background)",
            borderColor: "var(--vsc-input-border)",
            color: "var(--vsc-input-foreground)",
          }}
          onFocus={(e) => (e.currentTarget.style.borderColor = "var(--vsc-input-focus-border)")}
          onBlur={(e) => (e.currentTarget.style.borderColor = "var(--vsc-input-border)")}
        />
        {query && (
          <button
            onClick={() => onQueryChange("")}
            className="absolute right-2 top-1/2 -translate-y-1/2 hover:opacity-80"
            style={{ color: "var(--vsc-description-foreground)" }}
            title="Clear search"
          >
            <X size={13} />
          </button>
        )}
      </div>

      <div className="relative" ref={filterRef}>
        <button
          onClick={() => setFilterOpen((o) => !o)}
          className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-[2px] text-[12.5px] border transition-colors duration-100"
          style={
            filterMode !== "all"
              ? {
                  borderColor: "var(--vsc-accent-color)",
                  color: "var(--vsc-menu-selection-foreground)",
                  backgroundColor: "var(--vsc-menu-selection-background)",
                }
              : {
                  borderColor: "var(--vsc-input-border)",
                  color: "var(--vsc-foreground)",
                }
          }
          title="Filter Settings"
        >
          <SlidersHorizontal size={13} />
          {FILTER_LABELS[filterMode]}
        </button>

        {filterOpen && (
          <div
            className="absolute right-0 mt-1 w-44 border rounded-[2px] shadow-2xl z-50"
            style={{
              backgroundColor: "var(--vsc-menu-background)",
              borderColor: "var(--vsc-menu-border)",
            }}
          >
            {(Object.keys(FILTER_LABELS) as SettingsFilterMode[]).map((mode) => (
              <button
                key={mode}
                onClick={() => {
                  onFilterModeChange(mode);
                  setFilterOpen(false);
                }}
                className="w-full text-left px-3 py-1.5 text-[12.5px] transition-colors duration-75"
                style={{
                  color: mode === filterMode ? "var(--vsc-menu-selection-foreground)" : "var(--vsc-menu-foreground)",
                  backgroundColor: mode === filterMode ? "var(--vsc-menu-selection-background)" : "transparent",
                }}
                onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = "var(--vsc-menu-selection-background)")}
                onMouseLeave={(e) => {
                  if (mode !== filterMode) e.currentTarget.style.backgroundColor = "transparent";
                }}
              >
                {FILTER_LABELS[mode]}
              </button>
            ))}
          </div>
        )}
      </div>

      <button
        onClick={onOpenJson}
        className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-[2px] text-[12.5px] border transition-colors duration-100"
        style={{ borderColor: "var(--vsc-input-border)", color: "var(--vsc-foreground)" }}
        title="Open Settings (JSON)"
      >
        <FileJson size={13} />
        Open Settings (JSON)
      </button>

      <div
        className="flex items-center gap-1.5 px-2 py-1.5 text-[12px]"
        style={{ color: "var(--vsc-description-foreground)" }}
        title={syncing ? "Saving..." : "All changes saved"}
      >
        <CheckCircle2
          size={13}
          style={{ color: syncing ? "var(--vsc-description-foreground)" : "var(--vsc-terminal-green)" }}
        />
        {syncing ? "Saving..." : "Synced"}
      </div>
    </div>
  );
};

export default SettingsSearch;