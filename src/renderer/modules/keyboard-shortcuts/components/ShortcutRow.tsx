import React, { useState } from "react";
import { Pencil, AlertTriangle, GripVertical } from "lucide-react";
import { ResolvedShortcut } from "../services/ShortcutRegistry";
import { formatKeybinding } from "../services/ShortcutResolver";

interface ShortcutRowProps {
  shortcut: ResolvedShortcut;
  hasConflict: boolean;
  highlightQuery: string;
  onEdit: () => void;
  onContextMenu: (e: React.MouseEvent) => void;
}

function highlight(text: string, query: string): React.ReactNode {
  if (!query.trim()) return text;
  const idx = text.toLowerCase().indexOf(query.toLowerCase());
  if (idx === -1) return text;
  return (
    <>
      {text.slice(0, idx)}
      <span
        className="rounded-[2px] px-0.5"
        style={{ backgroundColor: "var(--vsc-accent-color)", color: "var(--vsc-button-foreground)" }}
      >
        {text.slice(idx, idx + query.length)}
      </span>
      {text.slice(idx + query.length)}
    </>
  );
}

// Source badge colors are fixed semantic accents (kept consistent across themes,
// same idea as syntax-highlight colors) rather than driven by the color theme.
const SOURCE_COLORS: Record<string, string> = {
  User: "#4ec9b0",
  Default: "#8c8c8c",
  System: "#d7ba7d",
  Extension: "#9cdcfe",
};

const ShortcutRow: React.FC<ShortcutRowProps> = ({
  shortcut,
  hasConflict,
  highlightQuery,
  onEdit,
  onContextMenu,
}) => {
  const [isHovered, setIsHovered] = useState(false);
  const display = shortcut.keybinding ? formatKeybinding(shortcut.keybinding) : "";
  const sourceColor = SOURCE_COLORS[shortcut.source] ?? SOURCE_COLORS.Default;

  return (
    <div
      onDoubleClick={onEdit}
      onContextMenu={onContextMenu}
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      className="grid grid-cols-[1.5fr_1.2fr_1.2fr_0.6fr] items-center border-b text-[13px] cursor-default select-none transition-colors duration-75 group"
      style={{ borderColor: "var(--vsc-side-bar-border)", backgroundColor: isHovered ? "var(--vsc-menu-selection-background)" : "transparent" }}
    >
      {/* Command */}
      <div className="px-4 py-2 truncate" style={{ color: "var(--vsc-foreground)" }} title={shortcut.command}>
        {highlight(shortcut.command, highlightQuery)}
      </div>

      {/* Keybinding */}
      <div className="px-4 py-2 flex items-center gap-2 min-w-0">
        {hasConflict && (
          <AlertTriangle
            size={12}
            className="flex-shrink-0"
            style={{ color: "var(--vsc-warning-foreground)" }}
            aria-label="Conflicting keybinding"
          />
        )}
        {display ? (
          <span className="flex-shrink-0 flex items-center gap-1 flex-wrap">
            {display.split(" ").map((chord, i) => (
              <kbd
                key={i}
                className="px-1.5 py-0.5 rounded border text-[11px] font-mono shadow-sm"
                style={{
                  backgroundColor: "var(--vsc-input-background)",
                  borderColor: "var(--vsc-input-border)",
                  color: "var(--vsc-foreground)",
                }}
              >
                {chord}
              </kbd>
            ))}
          </span>
        ) : (
          <span className="italic text-[12px]" style={{ color: "var(--vsc-description-foreground)" }}>
            Unassigned
          </span>
        )}

        {/* Edit button - VS Code style (appears on hover) */}
        <button
          onClick={onEdit}
          title="Change Keybinding"
          className={`p-0.5 rounded flex-shrink-0 transition-all duration-150 ${
            isHovered ? "opacity-100" : "opacity-0"
          }`}
          style={{ color: "var(--vsc-description-foreground)" }}
          onMouseEnter={(e) => {
            e.currentTarget.style.backgroundColor = "var(--vsc-input-background)";
            e.currentTarget.style.color = "var(--vsc-foreground)";
          }}
          onMouseLeave={(e) => {
            e.currentTarget.style.backgroundColor = "transparent";
            e.currentTarget.style.color = "var(--vsc-description-foreground)";
          }}
        >
          <Pencil size={12} />
        </button>

        {/* Drag handle - VS Code style */}
        <div
          className={`flex-shrink-0 transition-opacity duration-150 ${
            isHovered ? "opacity-100" : "opacity-0"
          }`}
          style={{ color: "var(--vsc-input-border)" }}
        >
          <GripVertical size={12} />
        </div>
      </div>

      {/* When clause */}
      <div
        className="px-4 py-2 truncate font-mono text-[11px]"
        style={{ color: "var(--vsc-description-foreground)" }}
      >
        {shortcut.when || ""}
      </div>

      {/* Source - with badge */}
      <div className="px-4 py-2">
        <span
          className="text-[11px] px-2 py-0.5 rounded"
          style={{ backgroundColor: `${sourceColor}33`, color: sourceColor }}
        >
          {shortcut.source}
        </span>
      </div>
    </div>
  );
};

export default ShortcutRow;