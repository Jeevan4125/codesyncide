import type {
  ColorTheme,
  CustomThemeInput,
  IconTheme,
  IconThemeId,
  ProductIconTheme,
  ProductIconThemeId,
  ThemeColors,
  ThemeManagerState,
} from "../types";
import { ThemeRegistry } from "./ThemeRegistry";
import { ThemeStorage } from "./ThemeStorage";
import { getDefaultColorTheme } from "../themes/colorThemes";
import { getDefaultIconTheme, getDefaultProductIconTheme } from "../themes/iconThemes";
// ✅ Import the Monaco theme updater
// ✅ Correct path - going up from modules/theme-manager/services/ to src/renderer/
import { updateMonacoTheme } from "../../../monacoSetup";

type Listener = () => void;

const MAX_RECENT = 6;

/** Maps ThemeColors keys (camelCase) -> CSS custom property names, kebab-cased. */
function toCssVarName(key: string): string {
  return `--vsc-${key.replace(/([a-z0-9])([A-Z])/g, "$1-$2").toLowerCase()}`;
}

/**
 * Legacy bridge: the app's existing Tailwind semantic tokens (bg-background,
 * bg-sidebar, bg-topbar, bg-card, border-border, text-primary, text-secondary,
 * bg-btn, bg-btn-hover, text-accent/bg-accent, text-success) are wired in
 * tailwind.config.js to read from these exact CSS variables. Setting them
 * here instantly re-themes every existing component that already uses those
 * classes, with zero changes needed to the components themselves.
 */
function toLegacyTailwindVars(colors: ThemeColors): Record<string, string> {
  return {
    "--ide-background": colors.editorBackground,
    "--ide-sidebar": colors.sideBarBackground,
    "--ide-topbar": colors.titleBarActiveBackground,
    "--ide-card": colors.sideBarSectionHeaderBackground,
    "--ide-border": colors.sideBarBorder,
    "--ide-primary": colors.foreground,
    "--ide-secondary": colors.descriptionForeground,
    "--ide-btn": colors.buttonSecondaryBackground,
    "--ide-btn-hover": colors.buttonSecondaryHoverBackground,
    "--ide-accent": colors.accentColor,
    "--ide-success": colors.terminalGreen,
  };
}

class ThemeServiceImpl {
  private colorThemeId: string = getDefaultColorTheme().id;
  private iconThemeId: IconThemeId = getDefaultIconTheme().id;
  private productIconThemeId: ProductIconThemeId = getDefaultProductIconTheme().id;
  private recentColorThemeIds: string[] = [getDefaultColorTheme().id];
  private recentIconThemeIds: IconThemeId[] = [getDefaultIconTheme().id];

  /** The theme actually applied to the DOM right now (may be a live preview). */
  private previewColorThemeId: string | null = null;
  private previewIconThemeId: IconThemeId | null = null;

  private listeners: Set<Listener> = new Set();
  private initialized = false;
  private initPromise: Promise<void> | null = null;

  /** Loads persisted state (if any) and applies the initial theme to the DOM. */
  async initialize(): Promise<void> {
    if (this.initPromise) return this.initPromise;
    this.initPromise = (async () => {
      const saved = await ThemeStorage.load();
      if (saved) {
        if (saved.customThemes?.length) {
          ThemeRegistry.hydrateCustomThemes(saved.customThemes);
        }
        if (saved.colorThemeId && ThemeRegistry.getColorTheme(saved.colorThemeId)) {
          this.colorThemeId = saved.colorThemeId;
        }
        if (saved.iconThemeId && ThemeRegistry.getIconTheme(saved.iconThemeId)) {
          this.iconThemeId = saved.iconThemeId;
        }
        if (
          saved.productIconThemeId &&
          ThemeRegistry.getProductIconTheme(saved.productIconThemeId)
        ) {
          this.productIconThemeId = saved.productIconThemeId;
        }
        if (saved.recentColorThemeIds?.length) {
          this.recentColorThemeIds = saved.recentColorThemeIds.filter((id) =>
            ThemeRegistry.getColorTheme(id),
          );
        }
        if (saved.recentIconThemeIds?.length) {
          this.recentIconThemeIds = saved.recentIconThemeIds.filter((id) =>
            ThemeRegistry.getIconTheme(id),
          );
        }
      }
      this.initialized = true;
      this.applyToDom(this.colorThemeId);
      this.emitChange();
    })();
    return this.initPromise;
  }

  isInitialized(): boolean {
    return this.initialized;
  }

  // ---- Getters --------------------------------------------------------------

  getCurrentColorTheme(): ColorTheme {
    return ThemeRegistry.getColorTheme(this.colorThemeId) ?? getDefaultColorTheme();
  }

  getCurrentIconTheme(): IconTheme {
    return ThemeRegistry.getIconTheme(this.iconThemeId) ?? getDefaultIconTheme();
  }

  getEffectiveIconThemeId(): IconThemeId {
    return this.previewIconThemeId ?? this.iconThemeId;
  }

  getCurrentProductIconTheme(): ProductIconTheme {
    return (
      ThemeRegistry.getProductIconTheme(this.productIconThemeId) ??
      getDefaultProductIconTheme()
    );
  }

  getRecentColorThemes(): ColorTheme[] {
    return this.recentColorThemeIds
      .map((id) => ThemeRegistry.getColorTheme(id))
      .filter((t): t is ColorTheme => !!t);
  }

  getRecentIconThemes(): IconTheme[] {
    return this.recentIconThemeIds
      .map((id) => ThemeRegistry.getIconTheme(id))
      .filter((t): t is IconTheme => !!t);
  }

  // ---- Live preview (arrow-key navigation in the Quick Pick) ----------------

  /** Applies a theme to the DOM immediately without persisting or updating "current". */
  previewColorTheme(id: string): void {
    const theme = ThemeRegistry.getColorTheme(id);
    if (!theme) return;
    this.previewColorThemeId = id;
    this.applyToDom(id);
  }

  previewIconTheme(id: IconThemeId): void {
    const theme = ThemeRegistry.getIconTheme(id);
    if (!theme || this.getEffectiveIconThemeId() === id) return;
    this.previewIconThemeId = id;
    this.emitChange();
  }

  /** Escape was pressed - restore whatever was actually applied before previewing. */
  cancelPreview(): void {
    if (this.previewColorThemeId !== null) {
      this.previewColorThemeId = null;
      this.applyToDom(this.colorThemeId);
    }
    if (this.previewIconThemeId !== null) {
      this.previewIconThemeId = null;
      this.emitChange();
    }
  }

  // ---- Persisting a selection -----------------------------------------------

  async setColorTheme(id: string): Promise<void> {
    const theme = ThemeRegistry.getColorTheme(id);
    if (!theme) return;
    this.colorThemeId = id;
    this.previewColorThemeId = null;
    this.pushRecentColorTheme(id);
    this.applyToDom(id);
    await this.persist();
  }

  async setIconTheme(id: IconThemeId): Promise<void> {
    const theme = ThemeRegistry.getIconTheme(id);
    if (!theme) return;
    if (this.iconThemeId === id && this.previewIconThemeId === null) return;
    this.iconThemeId = id;
    this.previewIconThemeId = null;
    this.pushRecentIconTheme(id);
    this.emitChange();
    await this.persist();
  }

  async setProductIconTheme(id: ProductIconThemeId): Promise<void> {
    const theme = ThemeRegistry.getProductIconTheme(id);
    if (!theme) return;
    this.productIconThemeId = id;
    this.emitChange();
    await this.persist();
  }

  // ---- Custom themes ---------------------------------------------------------

  async createCustomTheme(input: CustomThemeInput): Promise<ColorTheme> {
    const base = this.getCurrentColorTheme();
    const id = `custom-${input.name.trim().toLowerCase().replace(/[^a-z0-9]+/g, "-")}-${Date.now()
      .toString(36)}`;

    const colors: ThemeColors = {
      ...base.colors,
      editorBackground: input.editorBackground,
      editorForeground: input.foreground,
      sideBarBackground: input.sidebarColor,
      sideBarForeground: input.foreground,
      activityBarBackground: input.activityBarColor,
      statusBarBackground: input.statusBarColor,
      statusBarForeground: input.foreground,
      titleBarActiveBackground: input.background,
      titleBarActiveForeground: input.foreground,
      accentColor: input.accentColor,
      focusBorder: input.accentColor,
      buttonBackground: input.buttonColor,
      buttonHoverBackground: input.buttonColor,
      tabActiveBorderTop: input.accentColor,
      activityBarActiveBorder: input.accentColor,
      quickInputBackground: input.sidebarColor,
      menuBackground: input.sidebarColor,
      foreground: input.foreground,
    };

    const theme: ColorTheme = {
      id,
      label: input.name.trim() || "Custom Theme",
      description: "custom themes",
      kind: this.isDark(input.background) ? "dark" : "light",
      builtIn: false,
      colors,
    };

    ThemeRegistry.registerColorTheme(theme);
    await this.setColorTheme(id);
    await this.persist();
    return theme;
  }

  private isDark(hex: string): boolean {
    const n = hex.replace("#", "");
    const num = parseInt(n.length === 3 ? n.split("").map((c) => c + c).join("") : n, 16);
    const r = (num >> 16) & 0xff;
    const g = (num >> 8) & 0xff;
    const b = num & 0xff;
    // Perceived luminance
    return 0.299 * r + 0.587 * g + 0.114 * b < 140;
  }

  // ---- DOM application --------------------------------------------------------

  private applyToDom(colorThemeId: string): void {
    const theme = ThemeRegistry.getColorTheme(colorThemeId);
    if (!theme) return;
    const root = document.documentElement;

    (Object.keys(theme.colors) as (keyof ThemeColors)[]).forEach((key) => {
      root.style.setProperty(toCssVarName(key), theme.colors[key]);
    });

    const legacy = toLegacyTailwindVars(theme.colors);
    Object.entries(legacy).forEach(([varName, value]) => {
      root.style.setProperty(varName, value);
    });

    root.dataset.themeId = theme.id;
    root.dataset.themeKind = theme.kind;
    
    // ✅ Update Monaco editor theme when the app theme changes
    try {
      updateMonacoTheme();
    } catch (error) {
      // Monaco might not be loaded yet, that's fine
      console.debug('Monaco not ready for theme update');
    }

    // Keep the native Electron window background in sync with the theme,
    // so the title bar / frame area (drawn outside the React tree, set once
    // via BrowserWindow's `backgroundColor` at window creation) doesn't stay
    // stuck on the old hardcoded dark color when switching themes.
    try {
      (window as any).electronAPI?.setWindowBackgroundColor?.(theme.colors.editorBackground);
    } catch (error) {
      // electronAPI might not be available (e.g. running in a browser tab)
    }
    
    this.emitChange();
  }

  private pushRecentColorTheme(id: string): void {
    this.recentColorThemeIds = [
      id,
      ...this.recentColorThemeIds.filter((x) => x !== id),
    ].slice(0, MAX_RECENT);
  }

  private pushRecentIconTheme(id: IconThemeId): void {
    this.recentIconThemeIds = [
      id,
      ...this.recentIconThemeIds.filter((x) => x !== id),
    ].slice(0, MAX_RECENT);
  }

  private async persist(): Promise<void> {
    const state: ThemeManagerState = {
      colorThemeId: this.colorThemeId,
      iconThemeId: this.iconThemeId,
      productIconThemeId: this.productIconThemeId,
      recentColorThemeIds: this.recentColorThemeIds,
      recentIconThemeIds: this.recentIconThemeIds,
      customThemes: ThemeRegistry.getCustomColorThemes(),
    };
    await ThemeStorage.save(state);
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

export const ThemeService = new ThemeServiceImpl();