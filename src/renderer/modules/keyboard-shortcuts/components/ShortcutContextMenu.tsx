import React from "react";
import { ResolvedShortcut } from "../services/ShortcutRegistry";

interface ShortcutContextMenuProps {
  shortcut: ResolvedShortcut;
  position: { x: number; y: number };
  onEdit: () => void;
  onRemove: () => void;
  onReset: () => void;
  onClose: () => void;
}

const ShortcutContextMenu: React.FC<ShortcutContextMenuProps> = ({
  shortcut,
  position,
  onEdit,
  onRemove,
  onReset,
  onClose,
}) => {
  return (
    <>
      <div
        className="fixed inset-0 z-40"
        onClick={onClose}
        onContextMenu={(e) => {
          e.preventDefault();
          onClose();
        }}
      />
      <div
        className="fixed z-50 min-w-[180px] border rounded-sm shadow-2xl py-1"
        style={{
          backgroundColor: "var(--vsc-menu-background)",
          borderColor: "var(--vsc-menu-border)",
          top: Math.min(position.y, window.innerHeight - 200),
          left: Math.min(position.x, window.innerWidth - 180),
        }}
      >
        <button
          onClick={() => {
            onEdit();
            onClose();
          }}
          className="w-full text-left px-3 py-1.5 text-[13px] transition-colors"
          style={{ color: "var(--vsc-menu-foreground)" }}
          onMouseEnter={(e) => {
            e.currentTarget.style.backgroundColor = "var(--vsc-menu-selection-background)";
            e.currentTarget.style.color = "var(--vsc-menu-selection-foreground)";
          }}
          onMouseLeave={(e) => {
            e.currentTarget.style.backgroundColor = "transparent";
            e.currentTarget.style.color = "var(--vsc-menu-foreground)";
          }}
        >
          Change Keybinding
        </button>

        {shortcut.source === "User" && (
          <button
            onClick={() => {
              onRemove();
              onClose();
            }}
            className="w-full text-left px-3 py-1.5 text-[13px] transition-colors"
            style={{ color: "var(--vsc-menu-foreground)" }}
            onMouseEnter={(e) => {
              e.currentTarget.style.backgroundColor = "var(--vsc-menu-selection-background)";
              e.currentTarget.style.color = "var(--vsc-menu-selection-foreground)";
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.backgroundColor = "transparent";
              e.currentTarget.style.color = "var(--vsc-menu-foreground)";
            }}
          >
            Remove Keybinding
          </button>
        )}

        {shortcut.source !== "Default" && (
          <button
            onClick={() => {
              onReset();
              onClose();
            }}
            className="w-full text-left px-3 py-1.5 text-[13px] transition-colors border-t"
            style={{
              color: "var(--vsc-menu-foreground)",
              borderColor: "var(--vsc-menu-border)",
            }}
            onMouseEnter={(e) => {
              e.currentTarget.style.backgroundColor = "var(--vsc-menu-selection-background)";
              e.currentTarget.style.color = "var(--vsc-menu-selection-foreground)";
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.backgroundColor = "transparent";
              e.currentTarget.style.color = "var(--vsc-menu-foreground)";
            }}
          >
            Reset to Default
          </button>
        )}
      </div>
    </>
  );
};

export default ShortcutContextMenu;