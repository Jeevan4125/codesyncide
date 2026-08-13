import React from "react";
import { useThemePickers } from "../hooks/useThemePickers";
import ColorThemeQuickPick from "./ColorThemeQuickPick";
import IconThemeQuickPick from "./IconThemeQuickPick";
import ProductIconThemeQuickPick from "./ProductIconThemeQuickPick";
import CustomThemeModal from "./CustomThemeModal";

/**
 * ThemePickers
 * -------------
 * Single mount point for every Theme Manager overlay. Drop this once into
 * IDEWorkspace (alongside <CommandPalette /> and <ManageMenu />) and every
 * entry point - the gear menu's Themes submenu, the Command Palette's
 * "Preferences: Color Theme" / "Preferences: File Icon Theme" / "Preferences:
 * Product Icon Theme" commands, and the Ctrl+K Ctrl+T keybinding - all drive
 * it through the shared ThemePickerController singleton, so there is exactly
 * one source of truth for which picker is open (same pattern as
 * useCommandPalette/<CommandPalette />).
 */
const ThemePickers: React.FC = () => {
  const { current, openCreateCustom, close } = useThemePickers();

  return (
    <>
      <ColorThemeQuickPick
        isOpen={current === "color"}
        onClose={close}
        onCreateCustomTheme={openCreateCustom}
      />
      <IconThemeQuickPick isOpen={current === "icon"} onClose={close} />
      <ProductIconThemeQuickPick isOpen={current === "productIcon"} onClose={close} />
      <CustomThemeModal isOpen={current === "createCustom"} onClose={close} />
    </>
  );
};

export default ThemePickers;
