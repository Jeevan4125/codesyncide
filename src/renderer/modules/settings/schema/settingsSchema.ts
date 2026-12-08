/**
 * settingsSchema.ts
 * ------------------
 * Single source of truth describing every setting CodeSync exposes: its
 * id (dot path, matches settings.json key), type, default value, category,
 * scope, and description.
 */

export type SettingType = "boolean" | "string" | "number" | "enum";
export type SettingScope = "user" | "workspace";

export interface SettingOption {
  value: string;
  label: string;
}

export interface SettingDefinition {
  id: string;
  label: string;
  description: string;
  type: SettingType;
  default: boolean | string | number;
  category: SettingCategoryId;
  scope: SettingScope;
  options?: SettingOption[];
  min?: number;
  max?: number;
  step?: number;
}

export function supportsWorkspaceScope(definition: SettingDefinition): boolean {
  return definition.scope === "workspace" ||
    definition.id.startsWith("editor.") ||
    definition.id.startsWith("files.") ||
    definition.id.startsWith("breadcrumbs.");
}

export type SettingCategoryId =
  | "commonlyUsed"
  | "textEditor"
  | "workbench"
  | "window"
  | "features"
  | "application"
  | "security"
  | "extensions"
  | "notifications"
  | "chat";

export interface SettingCategoryDefinition {
  id: SettingCategoryId;
  label: string;
}

export const SETTING_CATEGORIES: SettingCategoryDefinition[] = [
  { id: "commonlyUsed", label: "Commonly Used" },
  { id: "textEditor", label: "Text Editor" },
  { id: "workbench", label: "Workbench" },
  { id: "window", label: "Window" },
  { id: "features", label: "Features" },
  { id: "application", label: "Application" },
  { id: "security", label: "Security" },
  { id: "extensions", label: "Extensions" },
  { id: "notifications", label: "Notifications" },
  { id: "chat", label: "Chat" },
];

const CURSOR_STYLE_OPTIONS: SettingOption[] = [
  { value: "line", label: "Line" },
  { value: "block", label: "Block" },
  { value: "underline", label: "Underline" },
  { value: "line-thin", label: "Line Thin" },
  { value: "block-outline", label: "Block Outline" },
  { value: "underline-thin", label: "Underline Thin" },
];

const CURSOR_BLINKING_OPTIONS: SettingOption[] = [
  { value: "blink", label: "Blink" },
  { value: "smooth", label: "Smooth" },
  { value: "phase", label: "Phase" },
  { value: "expand", label: "Expand" },
  { value: "solid", label: "Solid" },
];

const WORD_WRAP_OPTIONS: SettingOption[] = [
  { value: "off", label: "Off" },
  { value: "on", label: "On" },
  { value: "wordWrapColumn", label: "Word Wrap Column" },
  { value: "bounded", label: "Bounded" },
];

const RENDER_WHITESPACE_OPTIONS: SettingOption[] = [
  { value: "none", label: "None" },
  { value: "boundary", label: "Boundary" },
  { value: "selection", label: "Selection" },
  { value: "trailing", label: "Trailing" },
  { value: "all", label: "All" },
];

const LINE_NUMBERS_OPTIONS: SettingOption[] = [
  { value: "on", label: "On" },
  { value: "off", label: "Off" },
  { value: "relative", label: "Relative" },
  { value: "interval", label: "Interval" },
];

const AUTO_SAVE_OPTIONS: SettingOption[] = [
  { value: "off", label: "off" },
  { value: "afterDelay", label: "afterDelay" },
  { value: "onFocusChange", label: "onFocusChange" },
  { value: "onWindowChange", label: "onWindowChange" },
];

const COLOR_THEME_OPTIONS: SettingOption[] = [
  { value: "codesync-dark", label: "CodeSync Dark" },
  { value: "monokai", label: "Monokai" },
  { value: "solarized-dark", label: "Solarized Dark" },
  { value: "high-contrast", label: "High Contrast" },
];

const ICON_THEME_OPTIONS: SettingOption[] = [
  { value: "codesync-icons", label: "CodeSync Icons" },
  { value: "minimal", label: "Minimal" },
  { value: "none", label: "None" },
];

export const SETTINGS_SCHEMA: SettingDefinition[] = [
  {
    id: "editor.inlineDiagnostics",
    label: "Editor: Inline Diagnostics",
    description:
      "Show diagnostic messages inline at their source ranges without changing document text.",
    type: "boolean",
    default: true,
    category: "textEditor",
    scope: "user",
  },
  {
    id: "editor.fontSize",
    label: "Font Size",
    description: "Controls the font size in pixels.",
    type: "number",
    default: 13,
    min: 6,
    max: 100,
    step: 1,
    category: "textEditor",
    scope: "user",
  },
  {
    id: "editor.fontFamily",
    label: "Font Family",
    description: "Controls the font family.",
    type: "string",
    default: 'Consolas, "Courier New", monospace',
    category: "textEditor",
    scope: "user",
  },
  {
    id: "editor.fontLigatures",
    label: "Font Ligatures",
    description:
      "Enables/disables font ligatures ('calt' and 'liga' font features).",
    type: "boolean",
    default: true,
    category: "textEditor",
    scope: "user",
  },
  {
    id: "editor.tabSize",
    label: "Tab Size",
    description:
      "The number of spaces a tab is equal to. This setting is overridden based on file contents when detectIndentation is on.",
    type: "number",
    default: 2,
    min: 1,
    max: 24,
    step: 1,
    category: "textEditor",
    scope: "user",
  },
  {
    id: "editor.insertSpaces",
    label: "Insert Spaces",
    description:
      "Insert spaces when pressing Tab. This setting is overridden based on file contents when detectIndentation is on.",
    type: "boolean",
    default: true,
    category: "textEditor",
    scope: "user",
  },
  {
    id: "editor.wordWrap",
    label: "Word Wrap",
    description: "Controls how lines should wrap.",
    type: "enum",
    default: "off",
    options: WORD_WRAP_OPTIONS,
    category: "textEditor",
    scope: "user",
  },
  {
    id: "editor.cursorStyle",
    label: "Cursor Style",
    description: "Controls the cursor style.",
    type: "enum",
    default: "line",
    options: CURSOR_STYLE_OPTIONS,
    category: "textEditor",
    scope: "user",
  },
  {
    id: "editor.cursorBlinking",
    label: "Cursor Blinking",
    description: "Controls the cursor animation style.",
    type: "enum",
    default: "solid",
    options: CURSOR_BLINKING_OPTIONS,
    category: "textEditor",
    scope: "user",
  },
  {
    id: "editor.minimap.enabled",
    label: "Minimap: Enabled",
    description: "Controls whether the minimap is shown.",
    type: "boolean",
    default: true,
    category: "textEditor",
    scope: "user",
  },
  {
    id: "editor.stickyScroll.enabled",
    label: "Sticky Scroll: Enabled",
    description:
      "Shows the nested current scopes during the scroll at the top of the editor.",
    type: "boolean",
    default: true,
    category: "textEditor",
    scope: "user",
  },
  {
    id: "editor.renderWhitespace",
    label: "Render Whitespace",
    description:
      "Controls how the editor should render whitespace characters.",
    type: "enum",
    default: "selection",
    options: RENDER_WHITESPACE_OPTIONS,
    category: "textEditor",
    scope: "user",
  },
  {
    id: "editor.renderIndentGuides",
    label: "Render Indent Guides",
    description: "Controls whether the editor should render indent guides.",
    type: "boolean",
    default: true,
    category: "textEditor",
    scope: "user",
  },
  {
    id: "editor.lineNumbers",
    label: "Line Numbers",
    description: "Controls the display of line numbers.",
    type: "enum",
    default: "on",
    options: LINE_NUMBERS_OPTIONS,
    category: "textEditor",
    scope: "user",
  },
  {
    id: "editor.mouseWheelZoom",
    label: "Mouse Wheel Zoom",
    description:
      "Zoom the font of the editor when using mouse wheel and holding Ctrl.",
    type: "boolean",
    default: false,
    category: "textEditor",
    scope: "user",
  },
  {
    id: "editor.smoothScrolling",
    label: "Smooth Scrolling",
    description: "Controls whether the editor will scroll using an animation.",
    type: "boolean",
    default: true,
    category: "textEditor",
    scope: "user",
  },
  {
    id: "editor.formatOnSave",
    label: "Format On Save",
    description: "Format a file on save. A formatter must be available.",
    type: "boolean",
    default: false,
    category: "textEditor",
    scope: "user",
  },
  {
    id: "files.autoSave",
    label: "Auto Save",
    description:
      "Controls if the editor should automatically save after a delay, when focus changes, or never.",
    type: "enum",
    default: "off",
    options: AUTO_SAVE_OPTIONS,
    category: "workbench",
    scope: "user",
  },
  {
    id: "breadcrumbs.enabled",
    label: "Breadcrumbs: Enabled",
    description: "Enable/disable navigation breadcrumbs.",
    type: "boolean",
    default: true,
    category: "workbench",
    scope: "user",
  },
  {
    id: "workbench.colorTheme",
    label: "Color Theme",
    description: "Specifies the color theme used in the workbench.",
    type: "enum",
    default: "codesync-dark",
    options: COLOR_THEME_OPTIONS,
    category: "workbench",
    scope: "user",
  },
  {
    id: "workbench.iconTheme",
    label: "File Icon Theme",
    description: "Specifies the file icon theme used in the workbench.",
    type: "enum",
    default: "codesync-icons",
    options: ICON_THEME_OPTIONS,
    category: "workbench",
    scope: "user",
  },
  {
    id: "window.zoomLevel",
    label: "Zoom Level",
    description:
      "Adjust the zoom level of the window. The original size is 0 and each increment above/below represents zooming 20% larger/smaller.",
    type: "number",
    default: 0,
    min: -8,
    max: 8,
    step: 1,
    category: "window",
    scope: "user",
  },
  {
    id: "window.confirmBeforeClose",
    label: "Confirm Before Close",
    description:
      "Controls whether to show a confirmation dialog before closing the window when there are dirty files.",
    type: "boolean",
    default: true,
    category: "window",
    scope: "user",
  },
  {
    id: "terminal.integrated.fontSize",
    label: "Terminal > Font Size",
    description: "Controls the font size in pixels of the terminal.",
    type: "number",
    default: 13,
    min: 6,
    max: 100,
    step: 1,
    category: "features",
    scope: "user",
  },
  {
    id: "terminal.integrated.cursorStyle",
    label: "Terminal > Cursor Style",
    description: "Controls the style of terminal cursor.",
    type: "enum",
    default: "block",
    options: CURSOR_STYLE_OPTIONS.filter((o) =>
      ["line", "block", "underline"].includes(o.value),
    ),
    category: "features",
    scope: "user",
  },
  {
    id: "explorer.compactFolders",
    label: "Explorer > Compact Folders",
    description:
      "Controls whether the explorer should render folders in a compact form, combining a single child folder into a combined tree row.",
    type: "boolean",
    default: true,
    category: "features",
    scope: "user",
  },
  {
    id: "explorer.confirmDelete",
    label: "Explorer > Confirm Delete",
    description:
      "Controls whether the explorer should ask for confirmation when deleting a file via the trash icon.",
    type: "boolean",
    default: true,
    category: "features",
    scope: "user",
  },
  {
    id: "git.autofetch",
    label: "Git > Autofetch",
    description:
      "Controls whether the git repository is automatically fetched from the remote.",
    type: "boolean",
    default: true,
    category: "features",
    scope: "user",
  },
  {
    id: "files.exclude",
    label: "Files: Exclude",
    description:
      "Configure glob patterns for excluding files and folders. Comma-separated list of patterns.",
    type: "string",
    default: "**/.git, **/node_modules, **/dist",
    category: "application",
    scope: "user",
  },
  {
    id: "search.exclude",
    label: "Search: Exclude",
    description:
      "Configure glob patterns for excluding files and folders in fulltext searches and quick open. Comma-separated list of patterns.",
    type: "string",
    default: "**/node_modules, **/dist, **/*.lock",
    category: "application",
    scope: "user",
  },
  {
    id: "security.workspace.trust.enabled",
    label: "Workspace Trust: Enabled",
    description:
      "Controls whether or not workspace trust is enabled within the application.",
    type: "boolean",
    default: true,
    category: "security",
    scope: "user",
  },
  {
    id: "security.promptForSecrets",
    label: "Prompt For Secrets",
    description:
      "Prompt before allowing extensions or tasks to read environment secrets.",
    type: "boolean",
    default: true,
    category: "security",
    scope: "user",
  },
  {
    id: "extensions.registryUrl",
    label: "Marketplace Registry URL",
    description:
      "HTTPS URL of an Open VSX-compatible extension registry. The default uses Open VSX.",
    type: "string",
    default: "https://open-vsx.org/api",
    category: "extensions",
    scope: "user",
  },
  {
    id: "extensions.maxPackageSizeMB",
    label: "Maximum Extension Package Size (MB)",
    description:
      "Maximum compressed package size accepted from the extension registry. Downloads are streamed to disk; extraction remains separately limited for safety.",
    type: "number",
    default: 500,
    min: 1,
    max: 2048,
    step: 50,
    category: "extensions",
    scope: "user",
  },
  {
    id: "extensions.autoUpdate",
    label: "Auto Update",
    description:
      "Automatically installs available updates for native extensions with an already trusted registry key. Update packages are still signature-verified and failed runtime activations are rolled back.",
    type: "boolean",
    default: false,
    category: "extensions",
    scope: "user",
  },
  {
    id: "extensions.ignoreRecommendations",
    label: "Ignore Recommendations",
    description:
      "When enabled, the notifications for extension recommendations will not be shown.",
    type: "boolean",
    default: false,
    category: "extensions",
    scope: "user",
  },
  {
    id: "notifications.soundEnabled",
    label: "Notification Sound",
    description: "Play a sound when a notification arrives.",
    type: "boolean",
    default: true,
    category: "notifications",
    scope: "user",
  },
  {
    id: "notifications.soundTone",
    label: "Bell Tone",
    description: "Choose the sound used for notification alerts.",
    type: "enum",
    default: "uploaded",
    options: [
      { value: "uploaded", label: "Default" },
      { value: "notification-sound", label: "Bell Tone" },
      { value: "soft-chime", label: "Soft Chime" },
      { value: "double-beep", label: "Double Beep" },
    ],
    category: "notifications",
    scope: "user",
  },
  {
    id: "notifications.soundVolume",
    label: "Notification Volume",
    description: "Set notification sound volume from 0% to 100%.",
    type: "number",
    default: 40,
    min: 0,
    max: 100,
    step: 5,
    category: "notifications",
    scope: "user",
  },
  {
    id: "chat.editor.fontSize",
    label: "Chat > Font Size",
    description:
      "Controls the font size in pixels used in the chat/AI assistant panel.",
    type: "number",
    default: 13,
    min: 10,
    max: 24,
    step: 1,
    category: "chat",
    scope: "user",
  },
  {
    id: "chat.autoScroll",
    label: "Auto Scroll",
    description:
      "Automatically scroll the chat panel to the latest message as new responses stream in.",
    type: "boolean",
    default: true,
    category: "chat",
    scope: "user",
  },
];

const COMMONLY_USED_IDS = [
  "editor.fontSize",
  "editor.fontFamily",
  "editor.tabSize",
  "editor.wordWrap",
  "files.autoSave",
  "editor.formatOnSave",
  "workbench.colorTheme",
  "editor.minimap.enabled",
];

export function getSettingsForCategory(
  category: SettingCategoryId,
): SettingDefinition[] {
  if (category === "commonlyUsed") {
    return COMMONLY_USED_IDS.map((id) =>
      SETTINGS_SCHEMA.find((s) => s.id === id),
    ).filter((s): s is SettingDefinition => Boolean(s));
  }
  return SETTINGS_SCHEMA.filter((s) => s.category === category);
}

export function searchSettings(query: string): SettingDefinition[] {
  const q = query.trim().toLowerCase();
  if (!q) return SETTINGS_SCHEMA;
  return SETTINGS_SCHEMA.filter(
    (s) =>
      s.id.toLowerCase().includes(q) ||
      s.label.toLowerCase().includes(q) ||
      s.description.toLowerCase().includes(q),
  );
}