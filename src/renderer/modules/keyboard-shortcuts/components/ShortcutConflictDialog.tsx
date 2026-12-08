import React from "react";
import { AlertTriangle, X } from "lucide-react";
import { ResolvedShortcut } from "../services/ShortcutRegistry";
import { formatKeybinding } from "../services/ShortcutResolver";

interface ShortcutConflictDialogProps {
  conflicts: ResolvedShortcut[];
  onClose: () => void;
  onReplace: () => void;
}

const ShortcutConflictDialog: React.FC<ShortcutConflictDialogProps> = ({
  conflicts,
  onClose,
  onReplace,
}) => {
  if (conflicts.length === 0) return null;

  const keybinding = conflicts[0]?.keybinding
    ? formatKeybinding(conflicts[0].keybinding)
    : "Unknown";

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="w-[500px] max-h-[80vh] border rounded-md shadow-2xl overflow-hidden"
        style={{
          backgroundColor: "var(--vsc-editor-background)",
          borderColor: "var(--vsc-side-bar-border)",
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div
          className="flex items-center justify-between px-4 py-3 border-b"
          style={{ borderColor: "var(--vsc-side-bar-border)" }}
        >
          <div className="flex items-center gap-2">
            <AlertTriangle
              size={16}
              style={{ color: "var(--vsc-warning-foreground)" }}
            />
            <h3
              className="text-[14px] font-semibold"
              style={{ color: "var(--vsc-foreground)" }}
            >
              Keybinding Conflict
            </h3>
          </div>
          <button
            onClick={onClose}
            className="p-1 rounded hover:opacity-70"
            style={{ color: "var(--vsc-description-foreground)" }}
          >
            <X size={16} />
          </button>
        </div>

        <div className="p-4">
          <p className="text-[13px] mb-3" style={{ color: "var(--vsc-foreground)" }}>
            The keybinding <kbd className="px-2 py-0.5 rounded border text-[12px] font-mono" style={{ backgroundColor: "var(--vsc-input-background)", borderColor: "var(--vsc-input-border)", color: "var(--vsc-foreground)" }}>{keybinding}</kbd> is already assigned to:
          </p>

          <div
            className="border rounded max-h-[300px] overflow-y-auto scrollbar-thin"
            style={{ borderColor: "var(--vsc-side-bar-border)" }}
          >
            {conflicts.map((shortcut) => (
              <div
                key={shortcut.id}
                className="flex items-center justify-between px-3 py-2 border-b last:border-b-0 text-[13px]"
                style={{ borderColor: "var(--vsc-side-bar-border)" }}
              >
                <span style={{ color: "var(--vsc-foreground)" }}>
                  {shortcut.command}
                </span>
                <span
                  className="text-[12px]"
                  style={{ color: "var(--vsc-description-foreground)" }}
                >
                  {shortcut.source}
                </span>
              </div>
            ))}
          </div>

          <div className="flex justify-end gap-2 mt-4">
            <button
              onClick={onClose}
              className="px-4 py-1.5 rounded text-[13px] border transition-colors"
              style={{
                backgroundColor: "var(--vsc-button-background)",
                borderColor: "var(--vsc-button-border)",
                color: "var(--vsc-button-foreground)",
              }}
              onMouseEnter={(e) => {
                e.currentTarget.style.backgroundColor = "var(--vsc-button-hover-background)";
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.backgroundColor = "var(--vsc-button-background)";
              }}
            >
              Cancel
            </button>
            <button
              onClick={onReplace}
              className="px-4 py-1.5 rounded text-[13px] border transition-colors"
              style={{
                backgroundColor: "var(--vsc-button-background)",
                borderColor: "var(--vsc-button-border)",
                color: "var(--vsc-button-foreground)",
              }}
            >
              Replace Conflicting Bindings
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default ShortcutConflictDialog;