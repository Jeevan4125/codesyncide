import type { ThemeManagerState } from "../types";

const STORAGE_KEY = "codesync.themeManager.state";

function getElectronAPI(): any {
  return (window as any).electronAPI ?? null;
}

/**
 * ThemeStorage
 * -------------
 * Persists the Theme Manager's state (selected color/icon/product icon
 * theme, recently used lists, custom themes) so it survives IDE restarts.
 *
 * Uses the same Electron Store IPC bridge (`window.electronAPI.getStore` /
 * `setStore`) the rest of the app already uses for things like the auth
 * token, falling back to localStorage when running outside Electron (e.g.
 * `npm run dev` in a plain browser tab) so the picker still works there.
 */
class ThemeStorageImpl {
  async load(): Promise<ThemeManagerState | null> {
    const electronAPI = getElectronAPI();
    try {
      if (electronAPI?.getStore) {
        const value = await electronAPI.getStore(STORAGE_KEY);
        if (value) return this.parse(value);
      }
    } catch {
      // fall through to localStorage
    }

    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) return this.parse(raw);
    } catch {
      // localStorage unavailable - non-fatal, just start from defaults.
    }

    return null;
  }

  async save(state: ThemeManagerState): Promise<void> {
    const serialized = JSON.stringify(state);
    const electronAPI = getElectronAPI();

    try {
      if (electronAPI?.setStore) {
        await electronAPI.setStore(STORAGE_KEY, serialized);
      }
    } catch {
      // ignore, still try localStorage below so at least the browser tab persists
    }

    try {
      localStorage.setItem(STORAGE_KEY, serialized);
    } catch {
      // non-fatal
    }
  }

  private parse(value: unknown): ThemeManagerState | null {
    try {
      const asString = typeof value === "string" ? value : JSON.stringify(value);
      const parsed = JSON.parse(asString);
      if (parsed && typeof parsed === "object") {
        return parsed as ThemeManagerState;
      }
    } catch {
      // corrupted value - ignore and fall back to defaults
    }
    return null;
  }
}

export const ThemeStorage = new ThemeStorageImpl();
