import React, { useState, useEffect, useRef } from "react";
import { X } from "lucide-react";
import { ResolvedShortcut } from "../services/ShortcutRegistry";
import { formatKeybinding, normalizeKeyEvent } from "../services/ShortcutResolver";

const CHORD_STEP_TIMEOUT_MS = 1000;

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
  const [chord, setChord] = useState<string>("");
  const chordStepsRef = useRef<string[]>([]);
  const waitingForChordStepRef = useRef(false);
  const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      e.preventDefault();
      e.stopPropagation();

      if (e.key === "Escape") {
        onCancel();
        return;
      }

      if (["control", "shift", "alt", "meta"].includes(e.key.toLowerCase())) return;

      const step = normalizeKeyEvent(e);
      if (!step) return;
      if (timeoutRef.current) clearTimeout(timeoutRef.current);

      if (waitingForChordStepRef.current) {
        chordStepsRef.current.push(step);
        waitingForChordStepRef.current = false;
        timeoutRef.current = null;
      } else {
        chordStepsRef.current = [step];
        waitingForChordStepRef.current = true;
        timeoutRef.current = setTimeout(() => {
          waitingForChordStepRef.current = false;
          timeoutRef.current = null;
        }, CHORD_STEP_TIMEOUT_MS);
      }

      setChord(chordStepsRef.current.join(" "));
    };

    window.addEventListener("keydown", handleKeyDown, true);
    return () => {
      window.removeEventListener("keydown", handleKeyDown, true);
      if (timeoutRef.current) clearTimeout(timeoutRef.current);
    };
  }, [onCancel]);

  return (
    <div
      data-keybinding-recorder="true"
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
            Press the desired key combination. Press a second chord within one second to record a sequence; press <kbd className="px-1.5 py-0.5 rounded border text-[11px] font-mono" style={{ backgroundColor: "var(--vsc-input-background)", borderColor: "var(--vsc-input-border)", color: "var(--vsc-foreground)" }}>Escape</kbd> to cancel.
          </p>

          <div
            className="flex items-center justify-center h-20 border rounded mb-4"
            style={{
              backgroundColor: "var(--vsc-input-background)",
              borderColor: "var(--vsc-input-border)",
            }}
          >
            {chord ? (
              <kbd
                className="px-2 py-1 rounded border text-[13px] font-mono shadow-sm"
                style={{
                  backgroundColor: "var(--vsc-input-background)",
                  borderColor: "var(--vsc-input-border)",
                  color: "var(--vsc-foreground)",
                }}
              >
                {formatKeybinding(chord)}
              </kbd>
            ) : (
              <span
                className="text-[13px]"
                style={{ color: "var(--vsc-description-foreground)" }}
              >
                Press keys...
              </span>
            )}
          </div>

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