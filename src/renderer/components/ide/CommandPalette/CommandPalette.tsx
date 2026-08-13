import React, { useEffect, useMemo, useRef, useState } from "react";
import { Search, Clock, CornerDownLeft } from "lucide-react";
import { CommandService } from "../../../services/CommandService";
import type { Command } from "../../../types/command";

interface CommandPaletteProps {
  isOpen: boolean;
  onClose: () => void;
}

/**
 * Renders the title text with the fuzzy-matched characters highlighted,
 * VS Code style (bold + accent color on matched letters).
 */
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

const CommandPalette: React.FC<CommandPaletteProps> = ({ isOpen, onClose }) => {
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const itemRefs = useRef<Record<number, HTMLButtonElement | null>>({});

  const results = useMemo(() => CommandService.search(query), [query, isOpen]);
  const isShowingRecents = query.trim().length === 0;

  // Reset state every time the palette opens, and auto-focus the input.
  useEffect(() => {
    if (isOpen) {
      setQuery("");
      setActiveIndex(0);
      const t = setTimeout(() => inputRef.current?.focus(), 0);
      return () => clearTimeout(t);
    }
  }, [isOpen]);

  // Query changes reset the highlighted row back to the top.
  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  // Keep the active row scrolled into view as the user navigates.
  useEffect(() => {
    const el = itemRefs.current[activeIndex];
    if (el) {
      el.scrollIntoView({ block: "nearest" });
    }
  }, [activeIndex]);

  const runCommand = (command: Command) => {
    CommandService.execute(command.id);
    onClose();
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActiveIndex((prev) => (prev + 1 >= results.length ? 0 : prev + 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActiveIndex((prev) => (prev - 1 < 0 ? results.length - 1 : prev - 1));
    } else if (e.key === "Enter") {
      e.preventDefault();
      const command = results[activeIndex];
      if (command) runCommand(command);
    } else if (e.key === "Escape") {
      e.preventDefault();
      onClose();
    }
  };

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-[2000] flex items-start justify-center pt-[100px] bg-black/50"
      onMouseDown={(e) => {
        // Click on the backdrop (not the palette itself) closes it.
        if (e.target === e.currentTarget) onClose();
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
        {/* Search input row */}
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
            placeholder="Type a command..."
            spellCheck={false}
            className="flex-1 bg-transparent outline-none text-[13px] placeholder:opacity-50"
          />
        </div>

        {/* Results list */}
        <div ref={listRef} className="max-h-[400px] overflow-y-auto py-1">
          {isShowingRecents && results.length > 0 && (
            <div className="px-3 pt-2 pb-1 text-[11px] uppercase tracking-wide opacity-60 flex items-center gap-1.5">
              <Clock size={11} />
              recently used
            </div>
          )}

          {results.length === 0 ? (
            <div className="px-3 py-6 text-center text-[13px] opacity-50">
              No matching commands
            </div>
          ) : (
            results.map((command, index) => {
              const Icon = command.icon;
              const isActive = index === activeIndex;
              return (
                <button
                  key={command.id}
                  ref={(el) => {
                    itemRefs.current[index] = el;
                  }}
                  onClick={() => runCommand(command)}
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
                  <span className="w-4 h-4 flex items-center justify-center flex-shrink-0 opacity-90">
                    {Icon ? <Icon size={14} /> : null}
                  </span>
                  <span className="flex-1 truncate">
                    {command.category && (
                      <span className={isActive ? "opacity-80" : "opacity-60"}>
                        {command.category}:{" "}
                      </span>
                    )}
                    <HighlightedLabel text={command.title} query={query} />
                  </span>
                  {command.shortcut && (
                    <span
                      className={`text-[11px] flex-shrink-0 ${
                        isActive ? "opacity-80" : "opacity-50"
                      }`}
                    >
                      {command.shortcut}
                    </span>
                  )}
                  {isActive && (
                    <CornerDownLeft
                      size={12}
                      className="flex-shrink-0 opacity-80"
                    />
                  )}
                </button>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};

export default CommandPalette;