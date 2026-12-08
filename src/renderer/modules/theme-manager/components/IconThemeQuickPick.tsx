import React, { useEffect, useMemo, useRef, useState } from "react";
import { Search, FileCode, Clock } from "lucide-react";
import { ThemeService } from "../services/ThemeService";
import { ThemeRegistry } from "../services/ThemeRegistry";
import type { IconTheme } from "../types";
import { useThemeServiceState } from "../hooks/useThemeServiceState";

interface IconThemeQuickPickProps {
  isOpen: boolean;
  onClose: () => void;
}

type Row =
  | { type: "separator"; id: string; label: string }
  | { type: "theme"; id: string; theme: IconTheme };

const IconThemeQuickPick: React.FC<IconThemeQuickPickProps> = ({ isOpen, onClose }) => {
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const itemRefs = useRef<Record<number, HTMLButtonElement | null>>({});
  const { recentIconThemes } = useThemeServiceState();
  const originalIdRef = useRef(ThemeService.getCurrentIconTheme().id);

  useEffect(() => {
    if (isOpen) {
      originalIdRef.current = ThemeService.getCurrentIconTheme().id;
      setQuery("");
      setActiveIndex(0);
      const t = setTimeout(() => inputRef.current?.focus(), 0);
      return () => clearTimeout(t);
    }
  }, [isOpen]);

  const rows: Row[] = useMemo(() => {
    const all = ThemeRegistry.getAllIconThemes();
    const trimmed = query.trim().toLowerCase();
    const filtered = all.filter(
      (t) => !trimmed || t.label.toLowerCase().includes(trimmed),
    );
    const result: Row[] = [];

    if (!trimmed) {
      const recents = recentIconThemes.filter((t) => filtered.includes(t));
      if (recents.length) {
        result.push({ type: "separator", id: "sep-recent", label: "recently used" });
        recents.forEach((t) => result.push({ type: "theme", id: `recent-${t.id}`, theme: t }));
        result.push({ type: "separator", id: "sep-all", label: "file icon themes" });
      }
    }

    filtered.forEach((t) => result.push({ type: "theme", id: `all-${t.id}`, theme: t }));
    return result;
  }, [query, recentIconThemes]);

  const selectableIndices = useMemo(
    () => rows.map((r, i) => (r.type === "separator" ? -1 : i)).filter((i) => i !== -1),
    [rows],
  );

  const firstSelectableIndex = selectableIndices[0] ?? 0;

  useEffect(() => {
    if (isOpen) setActiveIndex(firstSelectableIndex);
  }, [firstSelectableIndex, isOpen, query]);

  useEffect(() => {
    const el = itemRefs.current[activeIndex];
    if (el) el.scrollIntoView({ block: "nearest" });
  }, [activeIndex]);

  const activeThemeId =
    rows[activeIndex]?.type === "theme" ? rows[activeIndex].theme.id : null;

  useEffect(() => {
    if (isOpen && activeThemeId) {
      ThemeService.previewIconTheme(activeThemeId);
    }
  }, [activeThemeId, isOpen]);

  const moveActive = (direction: 1 | -1) => {
    if (!selectableIndices.length) return;
    const pos = selectableIndices.indexOf(activeIndex);
    const nextPos =
      pos === -1
        ? 0
        : (pos + direction + selectableIndices.length) % selectableIndices.length;
    setActiveIndex(selectableIndices[nextPos]);
  };

  const commitClose = () => {
    ThemeService.cancelPreview();
    onClose();
  };

  const selectRow = (row: Row) => {
    if (row.type === "theme") {
      void ThemeService.setIconTheme(row.theme.id);
      onClose();
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      moveActive(1);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      moveActive(-1);
    } else if (e.key === "Enter") {
      e.preventDefault();
      const row = rows[activeIndex];
      if (row) selectRow(row);
    } else if (e.key === "Escape") {
      e.preventDefault();
      commitClose();
    }
  };

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-[2000] flex items-start justify-center pt-[100px] bg-black/50"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) commitClose();
      }}
    >
      <div
        className="w-[600px] max-w-[92vw] rounded-md shadow-2xl overflow-hidden flex flex-col border"
        style={{
          background: "var(--vsc-quick-input-background)",
          borderColor: "var(--vsc-quick-input-border)",
          color: "var(--vsc-quick-input-foreground)",
        }}
        onMouseDown={(e) => e.stopPropagation()}
      >
        <div
          className="flex items-center gap-2 px-3 py-2.5 border-b"
          style={{ borderColor: "var(--vsc-quick-input-border)" }}
        >
          <Search size={16} className="opacity-70 flex-shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Select File Icon Theme"
            spellCheck={false}
            className="flex-1 bg-transparent outline-none text-[13px] placeholder:opacity-50"
          />
        </div>

        <div className="max-h-[420px] overflow-y-auto py-1">
          {rows.length === 0 ? (
            <div className="px-3 py-6 text-center text-[12px] opacity-60">
              No file icon themes found
            </div>
          ) : rows.map((row, index) => {
            if (row.type === "separator") {
              return (
                <div
                  key={row.id}
                  className="flex items-center justify-between px-3 pt-2.5 pb-1 text-[11px] opacity-60"
                >
                  <span className="flex items-center gap-1.5">
                    {row.label === "recently used" && <Clock size={11} />}
                  </span>
                  <span className="uppercase tracking-wide">{row.label}</span>
                </div>
              );
            }

            const { theme } = row;
            const isActive = index === activeIndex;
            const isCurrent = theme.id === originalIdRef.current;
            return (
              <button
                key={row.id}
                ref={(el) => {
                  itemRefs.current[index] = el;
                }}
                onClick={() => selectRow(row)}
                onMouseEnter={() => setActiveIndex(index)}
                className="w-full flex items-center gap-2.5 px-3 py-[6px] text-left text-[13px] transition-colors duration-75"
                style={
                  isActive
                    ? {
                        background: "var(--vsc-quick-input-list-focus-background)",
                        color: "var(--vsc-quick-input-list-focus-foreground)",
                      }
                    : undefined
                }
              >
                <FileCode size={14} className="flex-shrink-0 opacity-80" />
                <span className="flex-1 truncate">{theme.label}</span>
                {theme.description && (
                  <span className={`text-[11px] truncate max-w-[220px] ${isActive ? "opacity-80" : "opacity-50"}`}>
                    {theme.description}
                  </span>
                )}
                {isCurrent && (
                  <span className={`text-[11px] flex-shrink-0 ${isActive ? "opacity-90" : "opacity-50"}`}>
                    Current
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};

export default IconThemeQuickPick;
