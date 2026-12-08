import { useEffect, useRef, useState } from "react";
import { CommandRegistry } from "./CommandRegistry";
import { CommandService } from "./CommandService";
import { ShortcutStorage } from "../modules/keyboard-shortcuts/services/ShortcutStorage";
import {
  formatKeybinding,
  normalizeKeyEvent,
} from "../modules/keyboard-shortcuts/services/ShortcutResolver";
import {
  getShortcutFocusContext,
  matchesShortcutContext,
} from "../modules/keyboard-shortcuts/services/ShortcutContextResolver";

const CHORD_TIMEOUT_MS = 3000;
const MODIFIER_KEYS = new Set(["control", "shift", "alt", "meta"]);
const NATIVE_EDITING_SHORTCUTS = new Set([
  "ctrl+x",
  "ctrl+c",
  "ctrl+v",
  "ctrl+z",
  "ctrl+y",
  "ctrl+a",
  "delete",
  "backspace",
]);

function effectiveKeybinding(id: string, registeredDefault?: string): string | null {
  const override = ShortcutStorage.getOverride(id);
  return override ? override.key : registeredDefault ?? null;
}

/**
 * Installs one capture-phase keydown listener for the IDE. Monaco and native
 * inputs retain their standard editing shortcuts; registered commands handle
 * the remaining workbench bindings.
 */
export function useKeyboardShortcutManager(sidebarVisible = false): string | null {
  const pendingChordRef = useRef<string | null>(null);
  const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const reportedConflictsRef = useRef(new Set<string>());
  const [pendingLabel, setPendingLabel] = useState<string | null>(null);

  useEffect(() => {
    const clearPending = () => {
      pendingChordRef.current = null;
      setPendingLabel(null);
      if (timeoutRef.current) {
        clearTimeout(timeoutRef.current);
        timeoutRef.current = null;
      }
    };

    const getMatches = (binding: string, target: EventTarget | null) =>
      CommandRegistry.getAll().filter((command) => {
        const effective = effectiveKeybinding(command.id, command.keybinding);
        const when = ShortcutStorage.getOverride(command.id)?.when ?? command.when;
        return effective === binding && matchesShortcutContext(when, target, sidebarVisible);
      });

    const hasPrefixMatch = (prefix: string, target: EventTarget | null) =>
      CommandRegistry.getAll().some((command) => {
        const effective = effectiveKeybinding(command.id, command.keybinding);
        const when = ShortcutStorage.getOverride(command.id)?.when ?? command.when;
        return (
          Boolean(effective?.startsWith(`${prefix} `)) &&
          matchesShortcutContext(when, target, sidebarVisible)
        );
      });

    const executeMatch = (binding: string, matches: ReturnType<typeof getMatches>) => {
      if (matches.length > 1 && !reportedConflictsRef.current.has(binding)) {
        reportedConflictsRef.current.add(binding);
        console.warn(
          `Conflicting keybinding "${formatKeybinding(binding)}":`,
          matches.map((command) => command.id),
        );
      }
      const command = matches[0];
      if (!command) return;
      void CommandService.execute(command.id).catch((error) => {
        console.error(`Shortcut command "${command.id}" failed:`, error);
      });
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (document.querySelector("[data-keybinding-recorder='true']")) return;
      if (event.repeat || MODIFIER_KEYS.has(event.key.toLowerCase())) return;
      if (event.key === "Escape" && pendingChordRef.current) {
        event.preventDefault();
        clearPending();
        return;
      }

      const chord = normalizeKeyEvent(event);
      if (!chord) return;

      if (pendingChordRef.current) {
        const sequence = `${pendingChordRef.current} ${chord}`;
        const sequenceMatches = getMatches(sequence, event.target);
        clearPending();
        if (sequenceMatches.length > 0) {
          event.preventDefault();
          event.stopPropagation();
          executeMatch(sequence, sequenceMatches);
          return;
        }
      }

      if (hasPrefixMatch(chord, event.target)) {
        event.preventDefault();
        event.stopPropagation();
        pendingChordRef.current = chord;
        setPendingLabel(formatKeybinding(chord));
        timeoutRef.current = setTimeout(clearPending, CHORD_TIMEOUT_MS);
        return;
      }

      const matches = getMatches(chord, event.target);
      if (matches.length === 0) return;
      const focus = getShortcutFocusContext(event.target, sidebarVisible);
      if (
        NATIVE_EDITING_SHORTCUTS.has(chord) &&
        (focus.textInputFocus || focus.terminalFocus || focus.editorTextFocus)
      ) {
        return;
      }

      event.preventDefault();
      event.stopPropagation();
      executeMatch(chord, matches);
    };

    const cancelChord = () => clearPending();
    window.addEventListener("keydown", handleKeyDown, true);
    window.addEventListener("blur", cancelChord);
    return () => {
      window.removeEventListener("keydown", handleKeyDown, true);
      window.removeEventListener("blur", cancelChord);
      clearPending();
    };
  }, [sidebarVisible]);

  return pendingLabel;
}
