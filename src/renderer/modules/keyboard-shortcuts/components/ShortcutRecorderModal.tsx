import React, { useState, useEffect } from "react";
import { X, AlertCircle } from "lucide-react";
import { ResolvedShortcut } from "../services/ShortcutRegistry";
import { formatKeybinding } from "../services/ShortcutResolver";

interface ShortcutRecorderModalProps {
  target: ResolvedShortcut;
  onCancel: () => void;
  onSave: (chord: string) => void;
}

const ShortcutRecorderModal: React.FC<ShortcutRecorderModalProps> = ({
  target,
  onCancel,
  onSave,
}) => {
  const [recording, setRecording] = useState(false);
  const [chord, setChord] = useState<string>("");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      e.preventDefault();
      e.stopPropagation();

      if (e.key === "Escape") {
        onCancel();
        return;
      }

      if (!recording) {
        setRecording(true);
        setChord("");
        return;
      }

      const parts: string[] = [];
      if (e.ctrlKey || e.metaKey) parts.push("ctrl");
      if (e.shiftKey) parts.push("shift");
      if (e.altKey) parts.push("alt");

      const key = e.key.toLowerCase();
      if (!["control", "shift", "alt", "meta"].includes(key)) {
        parts.push(key);
        const newChord = parts.join("+");
        setChord(newChord);

        // Check for conflicts
        // (Conflict checking would be handled by the parent component)
        onSave(newChord);
      }
    };

    window.addEventListener("keydown", handleKeyDown, true);
    return () => window.removeEventListener("keydown", handleKeyDown, true);
  }, [recording, onCancel, onSave]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm"
      onClick={onCancel}
    >
      <div
        className="w-[450px] border rounded-md shadow-2xl overflow-hidden"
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
          <h3
            className="text-[14px] font-semibold"
            style={{ color: "var(--vsc-foreground)" }}
          >
            Change Keybinding
          </h3>
          <button
            onClick={onCancel}
            className="p-1 rounded hover:opacity-70"
            style={{ color: "var(--vsc-description-foreground)" }}
          >
            <X size={16} />
          </button>
        </div>

        <div className="p-4">
          <p className="text-[13px] mb-2" style={{ color: "var(--vsc-foreground)" }}>
            {target.command}
          </p>
          <p className="text-[12px] mb-4" style={{ color: "var(--vsc-description-foreground)" }}>
            Press the desired key combination, or press <kbd className="px-1.5 py-0.5 rounded border text-[11px] font-mono" style={{ backgroundColor: "var(--vsc-input-background)", borderColor: "var(--vsc-input-border)", color: "var(--vsc-foreground)" }}>Escape</kbd> to cancel.
          </p>

          <div
            className="flex items-center justify-center h-20 border rounded mb-4"
            style={{
              backgroundColor: "var(--vsc-input-background)",
              borderColor: "var(--vsc-input-border)",
            }}
          >
            {chord ? (
              <div className="flex items-center gap-1 flex-wrap">
                {chord.split("+").map((key, i) => (
                  <kbd
                    key={i}
                    className="px-2 py-1 rounded border text-[13px] font-mono shadow-sm"
                    style={{
                      backgroundColor: "var(--vsc-input-background)",
                      borderColor: "var(--vsc-input-border)",
                      color: "var(--vsc-foreground)",
                    }}
                  >
                    {key}
                  </kbd>
                ))}
              </div>
            ) : (
              <span
                className="text-[13px]"
                style={{ color: "var(--vsc-description-foreground)" }}
              >
                {recording ? "Press keys..." : "Press any key to start recording"}
              </span>
            )}
          </div>

          {error && (
            <div className="flex items-center gap-2 text-[12px] mb-3" style={{ color: "var(--vsc-error-foreground)" }}>
              <AlertCircle size={14} />
              <span>{error}</span>
            </div>
          )}

          <div className="flex justify-end gap-2">
            <button
              onClick={onCancel}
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
              onClick={() => chord && onSave(chord)}
              disabled={!chord}
              className="px-4 py-1.5 rounded text-[13px] border transition-colors"
              style={{
                backgroundColor: chord ? "var(--vsc-accent-color)" : "var(--vsc-button-background)",
                borderColor: chord ? "var(--vsc-accent-color)" : "var(--vsc-button-border)",
                color: chord ? "var(--vsc-button-foreground)" : "var(--vsc-description-foreground)",
                opacity: chord ? 1 : 0.5,
                cursor: chord ? "pointer" : "not-allowed",
              }}
              onMouseEnter={(e) => {
                if (chord) {
                  e.currentTarget.style.backgroundColor = "var(--vsc-accent-color)";
                  e.currentTarget.style.opacity = "0.85";
                }
              }}
              onMouseLeave={(e) => {
                if (chord) {
                  e.currentTarget.style.backgroundColor = "var(--vsc-accent-color)";
                  e.currentTarget.style.opacity = "1";
                }
              }}
            >
              Save
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default ShortcutRecorderModal;