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

  const codeKey = e.code.match(/^(?:Key|Digit)(.+)$/)?.[1]?.toLowerCase();
  const codeAliases: Record<string, string> = {
    backquote: "`",
    slash: "/",
    backslash: "\\",
    comma: ",",
    period: ".",
    equal: "=",
    minus: "-",
    bracketleft: "[",
    bracketright: "]",
    semicolon: ";",
    quote: "'",
    space: "space",
  };
  const key = codeKey ?? codeAliases[e.code.toLowerCase()] ?? e.key.toLowerCase();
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

/** Converts a displayed shortcut into the normalized form used by the registry. */
export function normalizeKeybinding(keybinding: string): string | null {
  const keyAliases: Record<string, string> = {
    control: "ctrl",
    cmd: "ctrl",
    command: "ctrl",
    meta: "ctrl",
    del: "delete",
    esc: "escape",
    "→": "arrowright",
    "←": "arrowleft",
    "↑": "arrowup",
    "↓": "arrowdown",
    "`": "`",
  };
  const chords = splitChords(keybinding);
  if (chords.length === 0) return null;

  const normalized = chords.map((chord) => {
    const parts = chord.split("+").map((part) => {
      const lower = part.toLowerCase();
      return keyAliases[lower] ?? lower;
    });
    if (parts.some((part) => !part)) return null;
    const modifiers = new Set(parts.filter((part) => ["ctrl", "shift", "alt"].includes(part)));
    const keys = parts.filter((part) => !["ctrl", "shift", "alt"].includes(part));
    if (keys.length !== 1) return null;
    return [...["ctrl", "shift", "alt"].filter((modifier) => modifiers.has(modifier)), keys[0]].join("+");
  });

  return normalized.every((chord): chord is string => chord !== null)
    ? normalized.join(" ")
    : null;
}

/** Formats a single normalized chord segment ("ctrl+shift+p") into display form ("Ctrl+Shift+P"). */
export function formatChordSegment(segment: string): string {
  const isApplePlatform =
    typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.platform);
  return segment
    .split("+")
    .map((part) => {
      if (part === "ctrl") return isApplePlatform ? "Cmd" : "Ctrl";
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