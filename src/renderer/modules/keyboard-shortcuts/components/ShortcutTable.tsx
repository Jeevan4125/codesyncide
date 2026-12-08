import React from "react";
import ShortcutRow from "./ShortcutRow";
import { ResolvedShortcut, ShortcutRegistry } from "../services/ShortcutRegistry";

interface ShortcutTableProps {
  shortcuts: ResolvedShortcut[];
  highlightQuery: string;
  onEdit: (shortcut: ResolvedShortcut) => void;
  onRemove: (shortcut: ResolvedShortcut) => void;
  onReset: (shortcut: ResolvedShortcut) => void;
}

const ShortcutTable: React.FC<ShortcutTableProps> = ({
  shortcuts,
  highlightQuery,
  onEdit,
  onRemove,
  onReset,
}) => {
  if (shortcuts.length === 0) {
    return (
      <div
        className="flex-1 flex flex-col items-center justify-center text-center px-6"
        style={{ color: "var(--vsc-description-foreground)" }}
      >
        <p className="text-[13px]">No matching keyboard shortcuts found.</p>
      </div>
    );
  }

  return (
    <div className="flex-1 overflow-y-auto scrollbar-thin">
      <div
        className="grid grid-cols-[1.5fr_1.2fr_1.2fr_0.6fr] text-[12px] sticky top-0 z-10 border-b px-4 py-1.5"
        style={{
          backgroundColor: "var(--vsc-editor-background)",
          borderColor: "var(--vsc-side-bar-border)",
          color: "var(--vsc-description-foreground)",
        }}
      >
        <span>Command</span>
        <span>Keybinding</span>
        <span>When</span>
        <span>Source</span>
      </div>

      {shortcuts.map((shortcut) => {
        const hasConflict =
          shortcut.keybinding !== null &&
          ShortcutRegistry.findByKeybinding(shortcut.keybinding, shortcut.id).length > 0;
        return (
          <ShortcutRow
            key={shortcut.id}
            shortcut={shortcut}
            hasConflict={hasConflict}
            highlightQuery={highlightQuery}
            onEdit={() => onEdit(shortcut)}
            onContextMenu={(e) => {
              e.preventDefault();
              // Context menu handling can be added here if needed
            }}
          />
        );
      })}
    </div>
  );
};

export default ShortcutTable;