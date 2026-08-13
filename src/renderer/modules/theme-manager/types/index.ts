/**
 * Theme Manager - Type Definitions
 * ---------------------------------
 * Shared types for the VS Code style Theme Manager (Phase 6).
 */

export type ThemeKind = "dark" | "light" | "high-contrast";

/**
 * Full set of color tokens a theme must define. Every UI surface listed in
 * the Phase 6 spec (Activity Bar, Sidebar, Title Bar, Status Bar, Editor,
 * Tabs, Panel, Terminal, Scrollbars, Selection, Accent, Buttons, Inputs,
 * Context Menu, Command Palette) maps to one or more keys here.
 */
export interface ThemeColors {
  // Activity Bar
  activityBarBackground: string;
  activityBarForeground: string;
  activityBarInactiveForeground: string;
  activityBarBorder: string;
  activityBarActiveBorder: string;
  activityBarBadgeBackground: string;
  activityBarBadgeForeground: string;

  // Sidebar
  sideBarBackground: string;
  sideBarForeground: string;
  sideBarBorder: string;
  sideBarSectionHeaderBackground: string;
  sideBarSectionHeaderForeground: string;

  // Title Bar
  titleBarActiveBackground: string;
  titleBarActiveForeground: string;
  titleBarInactiveBackground: string;
  titleBarInactiveForeground: string;
  titleBarBorder: string;

  // Status Bar
  statusBarBackground: string;
  statusBarForeground: string;
  statusBarBorder: string;
  statusBarItemHoverBackground: string;

  // Editor
  editorBackground: string;
  editorForeground: string;
  editorLineHighlightBackground: string;
  editorLineNumberForeground: string;
  editorCursorForeground: string;
  editorIndentGuideBackground: string;
  editorWhitespaceForeground: string;

  // Tabs
  tabActiveBackground: string;
  tabInactiveBackground: string;
  tabActiveForeground: string;
  tabInactiveForeground: string;
  tabBorder: string;
  tabActiveBorderTop: string;

  // Panel
  panelBackground: string;
  panelBorder: string;
  panelActiveTitleForeground: string;
  panelInactiveTitleForeground: string;

  // Terminal
  terminalBackground: string;
  terminalForeground: string;
  terminalCursor: string;
  terminalGreen: string;
  terminalYellow: string;
  terminalRed: string;
  terminalBlue: string;

  // Scrollbars
  scrollbarShadow: string;
  scrollbarSliderBackground: string;
  scrollbarSliderHoverBackground: string;
  scrollbarSliderActiveBackground: string;

  // Selection
  selectionBackground: string;
  inactiveSelectionBackground: string;

  // Accent
  accentColor: string;
  focusBorder: string;

  // Buttons
  buttonBackground: string;
  buttonForeground: string;
  buttonHoverBackground: string;
  buttonSecondaryBackground: string;
  buttonSecondaryForeground: string;
  buttonSecondaryHoverBackground: string;

  // Input fields
  inputBackground: string;
  inputForeground: string;
  inputBorder: string;
  inputPlaceholderForeground: string;
  inputFocusBorder: string;

  // Context Menu
  menuBackground: string;
  menuForeground: string;
  menuBorder: string;
  menuSelectionBackground: string;
  menuSelectionForeground: string;
  menuSeparatorBackground: string;

  // Command Palette / Quick Input
  quickInputBackground: string;
  quickInputForeground: string;
  quickInputBorder: string;
  quickInputListFocusBackground: string;
  quickInputListFocusForeground: string;

  // Misc chrome shared across the shell
  foreground: string;
  descriptionForeground: string;
  errorForeground: string;
  warningForeground: string;
  linkForeground: string;
  badgeBackground: string;
  badgeForeground: string;
}

export interface ColorTheme {
  id: string;
  label: string;
  description?: string;
  kind: ThemeKind;
  /** True for themes shipped with the IDE (cannot be deleted, only Custom themes can). */
  builtIn: boolean;
  colors: ThemeColors;
}

export type IconThemeId = "vscode-icons" | "material-icons" | "minimal" | "seti" | "none";

export interface IconTheme {
  id: IconThemeId;
  label: string;
  description?: string;
}

export type ProductIconThemeId = "default";

export interface ProductIconTheme {
  id: ProductIconThemeId;
  label: string;
  description?: string;
}

/** User-authored theme created via the "Create Custom Theme" form. */
export interface CustomThemeInput {
  name: string;
  primaryColor: string;
  accentColor: string;
  background: string;
  foreground: string;
  sidebarColor: string;
  editorBackground: string;
  statusBarColor: string;
  activityBarColor: string;
  buttonColor: string;
}

export interface ThemeManagerState {
  colorThemeId: string;
  iconThemeId: IconThemeId;
  productIconThemeId: ProductIconThemeId;
  recentColorThemeIds: string[];
  recentIconThemeIds: IconThemeId[];
  customThemes: ColorTheme[];
}
