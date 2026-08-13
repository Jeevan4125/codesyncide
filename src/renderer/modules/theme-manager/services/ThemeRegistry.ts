import type { ColorTheme, IconTheme, ProductIconTheme } from "../types";
import { BUILT_IN_COLOR_THEMES } from "../themes/colorThemes";
import { BUILT_IN_ICON_THEMES, BUILT_IN_PRODUCT_ICON_THEMES } from "../themes/iconThemes";

type Listener = () => void;

/**
 * ThemeRegistry
 * --------------
 * Pure in-memory store of every known theme (built-in color themes, custom
 * color themes the user created, icon themes, product icon themes). Has no
 * UI or persistence concerns of its own - ThemeStorage handles persistence
 * and ThemeService/ThemeManager own the "currently selected" state.
 */
class ThemeRegistryImpl {
  private colorThemes: Map<string, ColorTheme> = new Map(
    BUILT_IN_COLOR_THEMES.map((t) => [t.id, t]),
  );
  private iconThemes: Map<string, IconTheme> = new Map(
    BUILT_IN_ICON_THEMES.map((t) => [t.id, t]),
  );
  private productIconThemes: Map<string, ProductIconTheme> = new Map(
    BUILT_IN_PRODUCT_ICON_THEMES.map((t) => [t.id, t]),
  );
  private listeners: Set<Listener> = new Set();

  // ---- Color themes -----------------------------------------------------

  getColorTheme(id: string): ColorTheme | undefined {
    return this.colorThemes.get(id);
  }

  getAllColorThemes(): ColorTheme[] {
    return Array.from(this.colorThemes.values());
  }

  getCustomColorThemes(): ColorTheme[] {
    return this.getAllColorThemes().filter((t) => !t.builtIn);
  }

  registerColorTheme(theme: ColorTheme): void {
    this.colorThemes.set(theme.id, theme);
    this.emitChange();
  }

  removeColorTheme(id: string): void {
    const existing = this.colorThemes.get(id);
    if (existing && !existing.builtIn) {
      this.colorThemes.delete(id);
      this.emitChange();
    }
  }

  /** Restore custom themes persisted from a previous session. */
  hydrateCustomThemes(themes: ColorTheme[]): void {
    themes.forEach((t) => this.colorThemes.set(t.id, { ...t, builtIn: false }));
    this.emitChange();
  }

  // ---- Icon themes --------------------------------------------------------

  getIconTheme(id: string): IconTheme | undefined {
    return this.iconThemes.get(id);
  }

  getAllIconThemes(): IconTheme[] {
    return Array.from(this.iconThemes.values());
  }

  // ---- Product icon themes -------------------------------------------------

  getProductIconTheme(id: string): ProductIconTheme | undefined {
    return this.productIconThemes.get(id);
  }

  getAllProductIconThemes(): ProductIconTheme[] {
    return Array.from(this.productIconThemes.values());
  }

  // ---- Subscriptions --------------------------------------------------------

  subscribe(listener: Listener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private emitChange(): void {
    this.listeners.forEach((l) => l());
  }
}

export const ThemeRegistry = new ThemeRegistryImpl();
