export type ThemePickerId = "color" | "icon" | "productIcon" | "createCustom";

type Listener = (open: ThemePickerId | null) => void;

/**
 * ThemePickerController
 * -----------------------
 * Owns which theme picker overlay (if any) is currently open. Mirrors the
 * EditorTabManager singleton pattern already used in this codebase: any
 * command (Command Palette, Manage Menu, keybinding) can call `.open(...)`
 * without needing a reference to the React component tree, and the single
 * <ThemePickers /> mount point (in IDEWorkspace) subscribes to render the
 * right overlay.
 */
class ThemePickerControllerImpl {
  private current: ThemePickerId | null = null;
  private listeners: Set<Listener> = new Set();

  open(id: ThemePickerId): void {
    this.current = id;
    this.emit();
  }

  close(): void {
    this.current = null;
    this.emit();
  }

  getCurrent(): ThemePickerId | null {
    return this.current;
  }

  subscribe(listener: Listener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private emit(): void {
    this.listeners.forEach((l) => l(this.current));
  }
}

export const ThemePickerController = new ThemePickerControllerImpl();
