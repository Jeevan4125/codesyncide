import { useEffect, useState, useCallback, useRef } from "react";
import { ThemePickerController, type ThemePickerId } from "../services/ThemePickerController";

const CHORD_TIMEOUT_MS = 1500;

/**
 * useThemePickers
 * -----------------
 * Single source of truth for "which theme picker overlay is open", mounted
 * once from IDEWorkspace (same pattern as useCommandPalette). Also owns the
 * global Ctrl+K Ctrl+T chord keybinding (VS Code's "Preferences: Color
 * Theme" shortcut) - a two-step chord: Ctrl+K must be pressed, then Ctrl+T
 * within CHORD_TIMEOUT_MS, mirroring how VS Code itself resolves chorded
 * keybindings (e.g. Ctrl+K Ctrl+S for Keyboard Shortcuts elsewhere in this
 * app).
 */
export function useThemePickers() {
  const [current, setCurrent] = useState<ThemePickerId | null>(
    ThemePickerController.getCurrent(),
  );
  const chordActiveRef = useRef(false);
  const chordTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => ThemePickerController.subscribe(setCurrent), []);

  const clearChord = useCallback(() => {
    chordActiveRef.current = false;
    if (chordTimerRef.current) {
      clearTimeout(chordTimerRef.current);
      chordTimerRef.current = null;
    }
  }, []);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const isCtrlOrCmd = e.ctrlKey || e.metaKey;

      if (isCtrlOrCmd && (e.key === "k" || e.key === "K") && !e.shiftKey && !e.altKey) {
        e.preventDefault();
        chordActiveRef.current = true;
        if (chordTimerRef.current) clearTimeout(chordTimerRef.current);
        chordTimerRef.current = setTimeout(clearChord, CHORD_TIMEOUT_MS);
        return;
      }

      if (
        chordActiveRef.current &&
        isCtrlOrCmd &&
        (e.key === "t" || e.key === "T") &&
        !e.shiftKey &&
        !e.altKey
      ) {
        e.preventDefault();
        clearChord();
        ThemePickerController.open("color");
        return;
      }

      if (chordActiveRef.current && e.key !== "Control" && e.key !== "Meta") {
        // Any other key breaks the chord, VS Code style.
        clearChord();
      }
    };

    window.addEventListener("keydown", handleKeyDown, true);
    return () => {
      window.removeEventListener("keydown", handleKeyDown, true);
      clearChord();
    };
  }, [clearChord]);

  const openColor = useCallback(() => ThemePickerController.open("color"), []);
  const openIcon = useCallback(() => ThemePickerController.open("icon"), []);
  const openProductIcon = useCallback(
    () => ThemePickerController.open("productIcon"),
    [],
  );
  const openCreateCustom = useCallback(
    () => ThemePickerController.open("createCustom"),
    [],
  );
  const close = useCallback(() => ThemePickerController.close(), []);

  return { current, openColor, openIcon, openProductIcon, openCreateCustom, close };
}
