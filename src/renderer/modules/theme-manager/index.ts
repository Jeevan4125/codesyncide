export { ThemeService } from "./services/ThemeService";
export { ThemeRegistry } from "./services/ThemeRegistry";
export { ThemeStorage } from "./services/ThemeStorage";
export { ThemePickerController } from "./services/ThemePickerController";
export type { ThemePickerId } from "./services/ThemePickerController";

export { default as ThemeProvider } from "./components/ThemeProvider";
export { default as ThemePickers } from "./components/ThemePickers";
export { default as ColorThemeQuickPick } from "./components/ColorThemeQuickPick";
export { default as IconThemeQuickPick } from "./components/IconThemeQuickPick";
export { default as ProductIconThemeQuickPick } from "./components/ProductIconThemeQuickPick";
export { default as CustomThemeModal } from "./components/CustomThemeModal";

export { useThemePickers } from "./hooks/useThemePickers";
export { useThemeServiceState } from "./hooks/useThemeServiceState";
export { useIconThemeId } from "./hooks/useIconThemeId";

export { BUILT_IN_COLOR_THEMES, getDefaultColorTheme } from "./themes/colorThemes";
export {
  BUILT_IN_ICON_THEMES,
  BUILT_IN_PRODUCT_ICON_THEMES,
  getDefaultIconTheme,
  getDefaultProductIconTheme,
} from "./themes/iconThemes";

export type {
  ColorTheme,
  ThemeColors,
  ThemeKind,
  IconTheme,
  IconThemeId,
  ProductIconTheme,
  ProductIconThemeId,
  CustomThemeInput,
  ThemeManagerState,
} from "./types";
