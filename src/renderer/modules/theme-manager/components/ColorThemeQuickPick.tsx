import React, { useEffect, useMemo, useRef, useState } from "react";
import { Search, Clock, Settings as GearIcon, Plus } from "lucide-react";
import { ThemeService } from "../services/ThemeService";
import { ThemeRegistry } from "../services/ThemeRegistry";
import type { ColorTheme } from "../types";
import { useThemeServiceState } from "../hooks/useThemeServiceState";

interface ColorThemeQuickPickProps {
  isOpen: boolean;
  onClose: () => void;
  onCreateCustomTheme: () => void;
}

type Row =
  | { type: "action"; id: string }
  | { type: "separator"; id: string; label: string }
  | { type: "theme"; id: string; theme: ColorTheme };

function HighlightedLabel({ text, query }: { text: string; query: string }) {
  if (!query.trim()) return <>{text}</>;
  const q = query.toLowerCase();
  const t = text.toLowerCase();
  const parts: { char: string; matched: boolean }[] = [];
  let qi = 0;
  for (let i = 0; i < text.length; i++) {
    const matched = qi < q.length && t[i] === q[qi];
    if (matched) qi++;
    parts.push({ char: text[i], matched });
  }
  return (
    <>
      {parts.map((p, i) =>
        p.matched ? (
          <span key={i} className="text-[var(--vsc-link-foreground,#4fc1ff)] font-semibold">
            {p.char}
          </span>
        ) : (
          <span key={i}>{p.char}</span>
        ),
      )}
    </>
  );
}

function ThemeSwatch({ theme }: { theme: ColorTheme }) {
  return (
    <span
      className="w-4 h-4 rounded-sm flex-shrink-0 border border-black/30 overflow-hidden grid grid-cols-2 grid-rows-2"
      title={theme.label}
    >
      <span style={{ background: theme.colors.editorBackground }} />
      <span style={{ background: theme.colors.activityBarBackground }} />
      <span style={{ background: theme.colors.accentColor }} />
      <span style={{ background: theme.colors.sideBarBackground }} />
    </span>
  );
}

const KIND_LABEL: Record<string, string> = {
  dark: "dark themes",
  light: "light themes",
  "high-contrast": "high contrast themes",
};

const ColorThemeQuickPick: React.FC<ColorThemeQuickPickProps> = ({
  isOpen,
  onClose,
  onCreateCustomTheme,
}) => {
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const itemRefs = useRef<Record<number, HTMLButtonElement | null>>({});
  const { currentColorTheme, recentColorThemes } = useThemeServiceState();
  const originalThemeIdRef = useRef<string>(currentColorTheme.id);
  
  // ✅ FIX: Track the last previewed theme
  const lastPreviewedThemeRef = useRef<string | null>(null);
  const isPreviewingRef = useRef<boolean>(false);

  useEffect(() => {
    if (isOpen) {
      originalThemeIdRef.current = ThemeService.getCurrentColorTheme().id;
      setQuery("");
      setActiveIndex(0);
      // ✅ Reset preview tracking when opening
      lastPreviewedThemeRef.current = null;
      isPreviewingRef.current = false;
      const t = setTimeout(() => inputRef.current?.focus(), 0);
      return () => clearTimeout(t);
    }
  }, [isOpen]);

  const rows: Row[] = useMemo(() => {
    const all = ThemeRegistry.getAllColorThemes();
    const trimmed = query.trim().toLowerCase();

    const matches = (t: ColorTheme) =>
      !trimmed ||
      t.label.toLowerCase().includes(trimmed) ||
      t.kind.replace("-", " ").includes(trimmed) ||
      (KIND_LABEL[t.kind] ?? "").includes(trimmed);

    const filtered = all.filter(matches);
    const result: Row[] = [{ type: "action", id: "create-custom" }];

    if (!trimmed) {
      const recents = recentColorThemes.filter((t) => filtered.includes(t));
      if (recents.length) {
        result.push({ type: "separator", id: "sep-recent", label: "recently used" });
        recents.forEach((t) => result.push({ type: "theme", id: `recent-${t.id}`, theme: t }));
      }
    }

    const groups: ColorTheme["kind"][] = ["dark", "light", "high-contrast"];
    groups.forEach((kind) => {
      const themesInGroup = filtered.filter((t) => t.kind === kind);
      if (!themesInGroup.length) return;
      result.push({ type: "separator", id: `sep-${kind}`, label: KIND_LABEL[kind] });
      themesInGroup.forEach((t) => result.push({ type: "theme", id: `all-${t.id}`, theme: t }));
    });

    return result;
  }, [query, recentColorThemes]);

  const selectableIndices = useMemo(
    () => rows.map((r, i) => (r.type === "separator" ? -1 : i)).filter((i) => i !== -1),
    [rows],
  );

  useEffect(() => {
    setActiveIndex(selectableIndices[0] ?? 0);
  }, [query]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const el = itemRefs.current[activeIndex];
    if (el) el.scrollIntoView({ block: "nearest" });
  }, [activeIndex]);

  // ✅ FIXED: Live preview with guard against infinite loops
  useEffect(() => {
    if (!isOpen) return;
    
    const row = rows[activeIndex];
    if (row?.type === "theme") {
      // Only preview if it's a different theme and we're not already previewing
      if (lastPreviewedThemeRef.current !== row.theme.id && !isPreviewingRef.current) {
        isPreviewingRef.current = true;
        lastPreviewedThemeRef.current = row.theme.id;
        ThemeService.previewColorTheme(row.theme.id);
        // Reset the flag after a short delay
        setTimeout(() => {
          isPreviewingRef.current = false;
        }, 100);
      }
    } else {
      lastPreviewedThemeRef.current = null;
    }
  }, [activeIndex, isOpen, rows]);

  const moveActive = (direction: 1 | -1) => {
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
    if (row.type === "action") {
      ThemeService.cancelPreview();
      onCreateCustomTheme();
      return;
    }
    if (row.type === "theme") {
      void ThemeService.setColorTheme(row.theme.id);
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
            placeholder="Select Color Theme (Up/Down Keys to Preview)"
            spellCheck={false}
            className="flex-1 bg-transparent outline-none text-[13px] placeholder:opacity-50"
          />
        </div>

        <div className="max-h-[420px] overflow-y-auto py-1">
          {rows.map((row, index) => {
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

            if (row.type === "action") {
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
                    activeIndex === index
                      ? {
                          background: "var(--vsc-quick-input-list-focus-background)",
                          color: "var(--vsc-quick-input-list-focus-foreground)",
                        }
                      : undefined
                  }
                >
                  <Plus size={14} className="flex-shrink-0" />
                  <span>Create Custom Theme...</span>
                </button>
              );
            }

            const { theme } = row;
            const isActive = index === activeIndex;
            const isCurrent = theme.id === originalThemeIdRef.current;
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
                <ThemeSwatch theme={theme} />
                <span className="flex-1 truncate">
                  <HighlightedLabel text={theme.label} query={query} />
                  {theme.description && !["dark themes", "light themes", "high contrast themes"].includes(theme.description) && (
                    <span className={isActive ? "opacity-80" : "opacity-50"}> — {theme.description}</span>
                  )}
                </span>
                {isCurrent && (
                  <span
                    className={`text-[11px] flex-shrink-0 mr-1 ${isActive ? "opacity-90" : "opacity-50"}`}
                  >
                    Current
                  </span>
                )}
                {isActive && (
                  <GearIcon
                    size={13}
                    className="flex-shrink-0 opacity-80 hover:opacity-100"
                    onClick={(e) => {
                      e.stopPropagation();
                      ThemeService.cancelPreview();
                      onCreateCustomTheme();
                    }}
                  />
                )}
              </button>
            );
          })}

          {rows.length <= 1 && (
            <div className="px-3 py-6 text-center text-[13px] opacity-50">
              No matching themes
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default ColorThemeQuickPick;