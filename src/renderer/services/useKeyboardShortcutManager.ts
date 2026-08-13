import { useEffect, useRef } from "react";
import { CommandRegistry } from "./CommandRegistry";
import { CommandService } from "./CommandService";
import { ShortcutStorage } from "../modules/keyboard-shortcuts/services/ShortcutStorage";

const CHORD_TIMEOUT_MS = 3000;

function normalizeEvent(e: KeyboardEvent): string {
  const parts: string[] = [];
  if (e.ctrlKey || e.metaKey) parts.push("ctrl");
  if (e.shiftKey) parts.push("shift");
  if (e.altKey) parts.push("alt");

  const key = e.key.toLowerCase();
  if (!["control", "shift", "alt", "meta"].includes(key)) {
    parts.push(key === "," ? "," : key === "`" ? "`" : key);
  }

  return parts.join("+");
}

function isModifierOnly(e: KeyboardEvent): boolean {
  return ["control", "shift", "alt", "meta"].includes(e.key.toLowerCase());
}

/** Effective keybinding for a command id: user override (if any) wins over the registered default. */
function effectiveKeybinding(id: string, registeredDefault?: string): string | null {
  const override = ShortcutStorage.getOverride(id);
  if (override) return override.key; // may be null (explicitly unbound)
  return registeredDefault ?? null;
}

/**
 * useKeyboardShortcutManager
 * -----------------------------
 * Global keydown listener that looks up every registered command's
 * effective keybinding (schema default, or user override from
 * ShortcutStorage) and executes the matching command via CommandService.
 *
 * Supports both single-key combos ("ctrl+s") and VS Code style two-step
 * chord sequences ("ctrl+k ctrl+s"): pressing a leader chord that is a
 * *prefix* of one or more registered multi-chord bindings arms a short
 * window during which the next keydown is matched as the second chord
 * instead of independently.
 *
 * Mounted once, high up in the tree (IDEWorkspace), independent of the
 * Command Palette's own Ctrl+Shift+P handling in useCommandPalette.
 */
export function useKeyboardShortcutManager() {
  const pendingChordRef = useRef<string | null>(null);
  const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const clearPending = () => {
      pendingChordRef.current = null;
      if (timeoutRef.current) {
        clearTimeout(timeoutRef.current);
        timeoutRef.current = null;
      }
    };

    const findMatch = (combo: string) => {
      return CommandRegistry.getAll().find((c) => {
        const effective = effectiveKeybinding(c.id, c.keybinding);
        return effective === combo;
      });
    };

    const hasPrefixMatch = (prefix: string) => {
      return CommandRegistry.getAll().some((c) => {
        const effective = effectiveKeybinding(c.id, c.keybinding);
        return !!effective && effective.startsWith(prefix + " ");
      });
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (isModifierOnly(e)) return;
      const combo = normalizeEvent(e);
      if (!combo) return;

      if (pendingChordRef.current) {
        const fullChord = `${pendingChordRef.current} ${combo}`;
        const match = findMatch(fullChord);
        clearPending();
        if (match) {
          e.preventDefault();
          e.stopPropagation();
          CommandService.execute(match.id);
          return;
        }
        // Second chord didn't match anything - fall through and treat this
        // keydown as a fresh, independent lookup below.
      }

      const exact = findMatch(combo);
      if (exact) {
        e.preventDefault();
        e.stopPropagation();
        CommandService.execute(exact.id);
        return;
      }

      if (hasPrefixMatch(combo)) {
        e.preventDefault();
        e.stopPropagation();
        pendingChordRef.current = combo;
        timeoutRef.current = setTimeout(clearPending, CHORD_TIMEOUT_MS);
      }
    };

    window.addEventListener("keydown", handleKeyDown, true);
    return () => {
      window.removeEventListener("keydown", handleKeyDown, true);
      clearPending();
    };
  }, []);
}