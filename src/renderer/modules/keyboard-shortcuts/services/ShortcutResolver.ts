/**
 * ShortcutResolver
 * ------------------
 * Pure utility functions for normalizing/formatting keybinding chords.
 * A "chord string" is our internal normalized form, e.g. "ctrl+k ctrl+s"
 * (space-separated chords, "+"-joined modifiers+key, all lowercase).
 * This is the same normalization useKeyboardShortcutManager already uses
 * for single-key combos; this module extends it to multi-chord sequences
 * and adds a human-readable display formatter for the table/recorder UI.
 */

const MODIFIER_KEYS = new Set(["control", "shift", "alt", "meta"]);

const KEY_DISPLAY_OVERRIDES: Record<string, string> = {
  ctrl: "Ctrl",
  shift: "Shift",
  alt: "Alt",
  meta: "Cmd",
  " ": "Space",
  arrowup: "Up",
  arrowdown: "Down",
  arrowleft: "Left",
  arrowright: "Right",
  escape: "Esc",
  delete: "Delete",
  backspace: "Backspace",
  enter: "Enter",
  tab: "Tab",
  ",": ",",
  ".": ".",
  "`": "`",
  "\\": "\\",
};

/** Normalizes a single KeyboardEvent into one chord segment, e.g. "ctrl+shift+p". */
export function normalizeKeyEvent(e: KeyboardEvent): string {
  const parts: string[] = [];
  if (e.ctrlKey || e.metaKey) parts.push("ctrl");
  if (e.shiftKey) parts.push("shift");
  if (e.altKey) parts.push("alt");

  const key = e.key.toLowerCase();
  if (!MODIFIER_KEYS.has(key)) {
    parts.push(key);
  }

  return parts.join("+");
}

/** True once the event contains at least one non-modifier key (i.e. a complete, capturable chord). */
export function isCompleteChord(e: KeyboardEvent): boolean {
  return !MODIFIER_KEYS.has(e.key.toLowerCase());
}

/** Joins two chord segments into a multi-step sequence string, e.g. "ctrl+k" + "ctrl+s" -> "ctrl+k ctrl+s". */
export function joinChords(chords: string[]): string {
  return chords.filter(Boolean).join(" ");
}

/** Splits a normalized chord string into its individual chord segments. */
export function splitChords(chordString: string): string[] {
  return chordString.trim().split(/\s+/).filter(Boolean);
}

/** Formats a single normalized chord segment ("ctrl+shift+p") into display form ("Ctrl+Shift+P"). */
export function formatChordSegment(segment: string): string {
  return segment
    .split("+")
    .map((part) => {
      if (KEY_DISPLAY_OVERRIDES[part]) return KEY_DISPLAY_OVERRIDES[part];
      if (part.length === 1) return part.toUpperCase();
      if (/^f\d{1,2}$/.test(part)) return part.toUpperCase();
      return part.charAt(0).toUpperCase() + part.slice(1);
    })
    .join("+");
}

/** Formats a full (possibly multi-chord) normalized string for display, VS Code style: "Ctrl+K Ctrl+S". */
export function formatKeybinding(chordString: string | null): string {
  if (!chordString) return "";
  return splitChords(chordString).map(formatChordSegment).join(" ");
}