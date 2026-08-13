import type { ColorTheme, ThemeColors, ThemeKind } from "../types";

interface BasePalette {
  kind: ThemeKind;
  background: string;
  foreground: string;
  sidebar: string;
  sidebarAlt: string;
  activityBar: string;
  activityBarInactive: string;
  titleBar: string;
  statusBar: string;
  statusBarForeground: string;
  panel: string;
  terminal: string;
  border: string;
  accent: string;
  selection: string;
  lineHighlight: string;
  comment: string;
  red: string;
  green: string;
  yellow: string;
  blue: string;
}

function mix(hex: string, amount: number): string {
  const n = hex.replace("#", "");
  const num = parseInt(n.length === 3 ? n.split("").map((c) => c + c).join("") : n, 16);
  let r = (num >> 16) & 0xff;
  let g = (num >> 8) & 0xff;
  let b = num & 0xff;
  const target = amount > 0 ? 255 : 0;
  const t = Math.abs(amount);
  r = Math.round(r + (target - r) * t);
  g = Math.round(g + (target - g) * t);
  b = Math.round(b + (target - b) * t);
  return `#${[r, g, b].map((v) => v.toString(16).padStart(2, "0")).join("")}`;
}

function withAlpha(hex: string, alpha: number): string {
  const n = hex.replace("#", "");
  const a = Math.round(alpha * 255).toString(16).padStart(2, "0");
  return `#${n}${a}`;
}

function buildThemeColors(p: BasePalette): ThemeColors {
  const isDark = p.kind !== "light";
  const fgSubtle = isDark ? mix(p.foreground, -0.35) : mix(p.foreground, 0.35);

  // Neutral gray hover/focus, matching real VS Code's list.hoverBackground /
  // list.focusBackground — NOT tied to the theme's accent color.
  const neutralFocusBg = isDark ? withAlpha("#ffffff", 0.1) : withAlpha("#000000", 0.06);
  const neutralHoverBg = isDark ? withAlpha("#ffffff", 0.06) : withAlpha("#000000", 0.04);

  return {
    activityBarBackground: p.activityBar,
    activityBarForeground: "#ffffff",
    activityBarInactiveForeground: p.activityBarInactive,
    activityBarBorder: p.border,
    activityBarActiveBorder: p.accent,
    activityBarBadgeBackground: p.accent,
    activityBarBadgeForeground: "#ffffff",

    sideBarBackground: p.sidebar,
    sideBarForeground: p.foreground,
    sideBarBorder: p.border,
    sideBarSectionHeaderBackground: p.sidebarAlt,
    sideBarSectionHeaderForeground: p.foreground,

    titleBarActiveBackground: p.titleBar,
    titleBarActiveForeground: p.foreground,
    titleBarInactiveBackground: p.titleBar,
    titleBarInactiveForeground: fgSubtle,
    titleBarBorder: p.border,

    statusBarBackground: p.statusBar,
    statusBarForeground: p.statusBarForeground,
    statusBarBorder: p.border,
    statusBarItemHoverBackground: withAlpha("#ffffff", 0.12),

    editorBackground: p.background,
    editorForeground: p.foreground,
    editorLineHighlightBackground: p.lineHighlight,
    editorLineNumberForeground: p.comment,
    editorCursorForeground: p.accent,
    editorIndentGuideBackground: withAlpha(p.foreground, 0.08),
    editorWhitespaceForeground: withAlpha(p.foreground, 0.2),

    tabActiveBackground: p.background,
    tabInactiveBackground: p.sidebar,
    tabActiveForeground: p.foreground,
    tabInactiveForeground: fgSubtle,
    tabBorder: p.border,
    tabActiveBorderTop: p.accent,

    panelBackground: p.panel,
    panelBorder: p.border,
    panelActiveTitleForeground: p.foreground,
    panelInactiveTitleForeground: fgSubtle,

    terminalBackground: p.terminal,
    terminalForeground: p.foreground,
    terminalCursor: p.accent,
    terminalGreen: p.green,
    terminalYellow: p.yellow,
    terminalRed: p.red,
    terminalBlue: p.blue,

    scrollbarShadow: "#000000",
    scrollbarSliderBackground: withAlpha(p.foreground, 0.16),
    scrollbarSliderHoverBackground: withAlpha(p.foreground, 0.28),
    scrollbarSliderActiveBackground: withAlpha(p.foreground, 0.36),

    selectionBackground: p.selection,
    inactiveSelectionBackground: withAlpha(p.selection, 0.5),

    accentColor: p.accent,
    focusBorder: p.accent,

    buttonBackground: p.accent,
    buttonForeground: "#ffffff",
    buttonHoverBackground: mix(p.accent, isDark ? 0.12 : -0.12),
    buttonSecondaryBackground: p.sidebarAlt,
    buttonSecondaryForeground: p.foreground,
    buttonSecondaryHoverBackground: mix(p.sidebarAlt, isDark ? 0.08 : -0.08),

    inputBackground: isDark ? mix(p.background, -0.1) : "#ffffff",
    inputForeground: p.foreground,
    inputBorder: p.border,
    inputPlaceholderForeground: fgSubtle,
    inputFocusBorder: p.accent,

    menuBackground: p.sidebarAlt,
    menuForeground: p.foreground,
    menuBorder: p.border,
    menuSelectionBackground: neutralFocusBg,
    menuSelectionForeground: p.foreground,
    menuSeparatorBackground: p.border,

    quickInputBackground: p.sidebarAlt,
    quickInputForeground: p.foreground,
    quickInputBorder: p.border,
    quickInputListFocusBackground: neutralFocusBg,
    quickInputListFocusForeground: p.foreground,

    foreground: p.foreground,
    descriptionForeground: fgSubtle,
    errorForeground: p.red,
    warningForeground: p.yellow,
    linkForeground: p.blue,
    badgeBackground: p.accent,
    badgeForeground: "#ffffff",
  };
}

function theme(
  id: string,
  label: string,
  description: string,
  palette: BasePalette,
): ColorTheme {
  return {
    id,
    label,
    description,
    kind: palette.kind,
    builtIn: true,
    colors: buildThemeColors(palette),
  };
}

export const BUILT_IN_COLOR_THEMES: ColorTheme[] = [
  theme("dark-plus", "Dark+ (Default Dark)", "dark themes", {
    kind: "dark",
    background: "#1e1e1e",
    foreground: "#d4d4d4",
    sidebar: "#252526",
    sidebarAlt: "#2d2d2d",
    activityBar: "#333333",
    activityBarInactive: "#858585",
    titleBar: "#3c3c3c",
    statusBar: "#007acc",
    statusBarForeground: "#ffffff",
    panel: "#1e1e1e",
    terminal: "#1e1e1e",
    border: "#454545",
    accent: "#007acc",
    selection: "#264f78",
    lineHighlight: "#2a2d2e",
    comment: "#6a9955",
    red: "#f14c4c",
    green: "#89d185",
    yellow: "#cca700",
    blue: "#3794ff",
  }),

  theme("light-plus", "Light+ (Default Light)", "light themes", {
    kind: "light",
    background: "#ffffff",
    foreground: "#3b3b3b",
    sidebar: "#f3f3f3",
    sidebarAlt: "#e8e8e8",
    activityBar: "#2c2c2c",
    activityBarInactive: "#c9c9c9",
    titleBar: "#dddddd",
    statusBar: "#007acc",
    statusBarForeground: "#ffffff",
    panel: "#ffffff",
    terminal: "#ffffff",
    border: "#e5e5e5",
    accent: "#007acc",
    selection: "#add6ff",
    lineHighlight: "#f2f2f2",
    comment: "#008000",
    red: "#cd3131",
    green: "#00bc00",
    yellow: "#949800",
    blue: "#0451a5",
  }),

  theme("high-contrast-dark", "High Contrast Dark", "dark themes", {
    kind: "high-contrast",
    background: "#000000",
    foreground: "#ffffff",
    sidebar: "#000000",
    sidebarAlt: "#0a0a0a",
    activityBar: "#000000",
    activityBarInactive: "#a7a7a7",
    titleBar: "#000000",
    statusBar: "#000000",
    statusBarForeground: "#ffffff",
    panel: "#000000",
    terminal: "#000000",
    border: "#6fc3df",
    accent: "#3ffb6c",
    selection: "#ffffff40",
    lineHighlight: "#0a0a0a",
    comment: "#7ca668",
    red: "#f74949",
    green: "#3ffb6c",
    yellow: "#f9f925",
    blue: "#6fc3df",
  }),

  theme("monokai", "Monokai", "dark themes", {
    kind: "dark",
    background: "#272822",
    foreground: "#f8f8f2",
    sidebar: "#21221c",
    sidebarAlt: "#2e2f28",
    activityBar: "#1e1f1c",
    activityBarInactive: "#75715e",
    titleBar: "#1e1f1c",
    statusBar: "#414339",
    statusBarForeground: "#f8f8f2",
    panel: "#272822",
    terminal: "#272822",
    border: "#3e3d32",
    accent: "#a6e22e",
    selection: "#49483e",
    lineHighlight: "#3e3d32",
    comment: "#75715e",
    red: "#f92672",
    green: "#a6e22e",
    yellow: "#e6db74",
    blue: "#66d9ef",
  }),

  theme("dracula", "Dracula", "dark themes", {
    kind: "dark",
    background: "#282a36",
    foreground: "#f8f8f2",
    sidebar: "#21222c",
    sidebarAlt: "#343746",
    activityBar: "#21222c",
    activityBarInactive: "#6272a4",
    titleBar: "#21222c",
    statusBar: "#bd93f9",
    statusBarForeground: "#282a36",
    panel: "#282a36",
    terminal: "#282a36",
    border: "#191a21",
    accent: "#bd93f9",
    selection: "#44475a",
    lineHighlight: "#44475a",
    comment: "#6272a4",
    red: "#ff5555",
    green: "#50fa7b",
    yellow: "#f1fa8c",
    blue: "#8be9fd",
  }),

  theme("one-dark-pro", "One Dark Pro", "dark themes", {
    kind: "dark",
    background: "#282c34",
    foreground: "#abb2bf",
    sidebar: "#21252b",
    sidebarAlt: "#2c313a",
    activityBar: "#21252b",
    activityBarInactive: "#4b5263",
    titleBar: "#21252b",
    statusBar: "#21252b",
    statusBarForeground: "#9da5b4",
    panel: "#282c34",
    terminal: "#282c34",
    border: "#181a1f",
    accent: "#61afef",
    selection: "#3e4451",
    lineHighlight: "#2c313c",
    comment: "#5c6370",
    red: "#e06c75",
    green: "#98c379",
    yellow: "#e5c07b",
    blue: "#61afef",
  }),

  theme("github-dark", "GitHub Dark", "dark themes", {
    kind: "dark",
    background: "#0d1117",
    foreground: "#c9d1d9",
    sidebar: "#010409",
    sidebarAlt: "#161b22",
    activityBar: "#010409",
    activityBarInactive: "#6e7681",
    titleBar: "#010409",
    statusBar: "#0d1117",
    statusBarForeground: "#c9d1d9",
    panel: "#0d1117",
    terminal: "#0d1117",
    border: "#30363d",
    accent: "#58a6ff",
    selection: "#3fb95040",
    lineHighlight: "#161b22",
    comment: "#8b949e",
    red: "#f85149",
    green: "#3fb950",
    yellow: "#d29922",
    blue: "#58a6ff",
  }),

  theme("solarized-dark", "Solarized Dark", "dark themes", {
    kind: "dark",
    background: "#002b36",
    foreground: "#839496",
    sidebar: "#073642",
    sidebarAlt: "#0a4353",
    activityBar: "#00252e",
    activityBarInactive: "#586e75",
    titleBar: "#00252e",
    statusBar: "#073642",
    statusBarForeground: "#93a1a1",
    panel: "#002b36",
    terminal: "#002b36",
    border: "#0a4353",
    accent: "#268bd2",
    selection: "#274642",
    lineHighlight: "#073642",
    comment: "#586e75",
    red: "#dc322f",
    green: "#859900",
    yellow: "#b58900",
    blue: "#268bd2",
  }),

  theme("solarized-light", "Solarized Light", "light themes", {
    kind: "light",
    background: "#fdf6e3",
    foreground: "#657b83",
    sidebar: "#eee8d5",
    sidebarAlt: "#e4ddc4",
    activityBar: "#eee8d5",
    activityBarInactive: "#93a1a1",
    titleBar: "#eee8d5",
    statusBar: "#eee8d5",
    statusBarForeground: "#657b83",
    panel: "#fdf6e3",
    terminal: "#fdf6e3",
    border: "#d3cbb7",
    accent: "#268bd2",
    selection: "#eee8d580",
    lineHighlight: "#eee8d5",
    comment: "#93a1a1",
    red: "#dc322f",
    green: "#859900",
    yellow: "#b58900",
    blue: "#268bd2",
  }),
];

export function getDefaultColorTheme(): ColorTheme {
  return BUILT_IN_COLOR_THEMES[0];
}

export { buildThemeColors, mix, withAlpha };
export type { BasePalette };