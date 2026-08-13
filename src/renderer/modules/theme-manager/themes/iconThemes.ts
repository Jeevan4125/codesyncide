import type { IconTheme, ProductIconTheme } from "../types";

export const BUILT_IN_ICON_THEMES: IconTheme[] = [
  {
    id: "vscode-icons",
    label: "VS Code Icons",
    description: "The default file icon theme, matching VS Code's own icon set.",
  },
  {
    id: "material-icons",
    label: "Material Icons",
    description: "Material Design inspired file and folder icons.",
  },
  {
    id: "minimal",
    label: "Minimal",
    description: "A reduced, monochrome icon set with subtle detail.",
  },
  {
    id: "seti",
    label: "Seti",
    description: "The classic Seti UI inspired icon theme.",
  },
  {
    id: "none",
    label: "None",
    description: "Disable file icons entirely.",
  },
];

export const BUILT_IN_PRODUCT_ICON_THEMES: ProductIconTheme[] = [
  {
    id: "default",
    label: "Default",
    description: "The default product icon theme.",
  },
];

export function getDefaultIconTheme(): IconTheme {
  return BUILT_IN_ICON_THEMES[0];
}

export function getDefaultProductIconTheme(): ProductIconTheme {
  return BUILT_IN_PRODUCT_ICON_THEMES[0];
}
