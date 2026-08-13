/**
 * ShortcutStorage
 * -----------------
 * Persists user-customized keybindings to localStorage, VS Code
 * `keybindings.json` style. Mirrors the SettingsStore persistence pattern
 * used elsewhere in the app (namespaced localStorage key, safe JSON
 * parse/serialize, subscribable).
 *
 * Shape persisted (this *is* effectively keybindings.json):
 *   [{ "id": "workbench.action.files.save", "key": "ctrl+shift+s", "when"?: "editorFocus" }, ...]
 *
 * A row only appears here once the user has changed it away from default,
 * or explicitly removed it (key: null), exactly like VS Code only writes
 * deltas from defaults into keybindings.json.
 */

const STORAGE_KEY = "codesync.keybindings.user";

export interface UserKeybindingEntry {
  id: string;
  /** Normalized chord string, e.g. "ctrl+k ctrl+s". Null = explicitly unbound. */
  key: string | null;
  when?: string;
}

type Listener = () => void;

function safeParse(raw: string | null): UserKeybindingEntry[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (x): x is UserKeybindingEntry =>
        x && typeof x === "object" && typeof x.id === "string",
    );
  } catch {
    return [];
  }
}

class ShortcutStorageImpl {
  private entries: UserKeybindingEntry[];
  private listeners: Set<Listener> = new Set();

  constructor() {
    this.entries = this.load();
  }

  private load(): UserKeybindingEntry[] {
    if (typeof window === "undefined" || !window.localStorage) return [];
    return safeParse(window.localStorage.getItem(STORAGE_KEY));
  }

  private persist(): void {
    if (typeof window === "undefined" || !window.localStorage) return;
    try {
      window.localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify(this.entries, null, 2),
      );
    } catch {
      // Storage full/unavailable - fail silently, in-memory state still works.
    }
  }

  getAll(): UserKeybindingEntry[] {
    return this.entries;
  }

  /** Raw JSON text, exactly what the keybindings.json editor tab shows. */
  getRawJson(): string {
    return JSON.stringify(this.entries, null, 2);
  }

  getOverride(id: string): UserKeybindingEntry | undefined {
    return this.entries.find((e) => e.id === id);
  }

  /** Set/replace a custom keybinding for a command (rebind). */
  setKeybinding(id: string, key: string, when?: string): void {
    const next = this.entries.filter((e) => e.id !== id);
    next.push({ id, key, ...(when ? { when } : {}) });
    this.entries = next;
    this.persist();
    this.emitChange();
  }

  /** Explicitly unbind a command (VS Code "Remove Keybinding"). */
  removeKeybinding(id: string): void {
    const next = this.entries.filter((e) => e.id !== id);
    next.push({ id, key: null });
    this.entries = next;
    this.persist();
    this.emitChange();
  }

  /** Restore a command to its schema default (delete the override entirely). */
  resetKeybinding(id: string): void {
    this.entries = this.entries.filter((e) => e.id !== id);
    this.persist();
    this.emitChange();
  }

  /** Replace the entire store, e.g. from the JSON editor or an import. Returns false if invalid. */
  setAll(entries: unknown): boolean {
    if (!Array.isArray(entries)) return false;
    const valid = entries.every(
      (e) =>
        e &&
        typeof e === "object" &&
        typeof (e as UserKeybindingEntry).id === "string" &&
        (((e as UserKeybindingEntry).key === null) ||
          typeof (e as UserKeybindingEntry).key === "string"),
    );
    if (!valid) return false;
    this.entries = entries as UserKeybindingEntry[];
    this.persist();
    this.emitChange();
    return true;
  }

  subscribe(listener: Listener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private emitChange(): void {
    this.listeners.forEach((l) => l());
  }
}

export const ShortcutStorage = new ShortcutStorageImpl();