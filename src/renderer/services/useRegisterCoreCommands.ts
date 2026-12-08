import { useEffect } from "react";
import {
  Settings as SettingsIcon,
  UserCircle,
  Keyboard,
  Blocks,
  FileCode2,
  ListChecks,
  Palette,
  RotateCw,
  PanelLeft,
  TerminalSquare,
} from "lucide-react";
import { CommandRegistry } from "./CommandRegistry";
import {
  openEditor,
  openExtensionsView,
} from "../components/ide/EditorManager/EditorTabManager";
import { ThemePickerController } from "../modules/theme-manager";
import { SettingsStore } from "../modules/settings";

interface CoreCommandCallbacks {
  toggleSidebar: () => void;
  toggleTerminal: () => void;
  newTerminal: () => void;
  /**
   * Called before requesting any Settings/Profiles/etc. editor page.
   * IDEWorkspace uses this to switch away from the Collaboration page
   * (which unmounts VirtualTabHost, the thing that actually renders these
   * pages) so the request has somewhere to land instead of only showing
   * the transitional toast.
   */
  exitCollaborationView?: () => void;
}

/**
 * useRegisterCoreCommands
 * -------------------------
 * Registers every Phase-1 command into the shared CommandRegistry exactly
 * once per mount, and cleans up (unregisters) on unmount. Mounted once from
 * IDEWorkspace so these commands are available everywhere: the Command
 * Palette, the ManageMenu gear menu, and (in the future) any other UI that
 * wants to list/run them.
 */
export function useRegisterCoreCommands({
  toggleSidebar,
  toggleTerminal,
  newTerminal,
  exitCollaborationView,
}: CoreCommandCallbacks) {
  useEffect(() => {
    const openEditorPage = (pageId: Parameters<typeof openEditor>[0]) => {
      exitCollaborationView?.();
      openEditor(pageId);
    };

    const unregister = CommandRegistry.registerMany([
      {
        id: "workbench.action.showCommands",
        title: "Command Palette",
        category: "General",
        shortcut: "Ctrl+Shift+P",
        keybinding: "ctrl+shift+p",
        run: () => {
          window.dispatchEvent(new CustomEvent('toggleCommandPalette'));
        },
      },
      {
        id: "workbench.action.quickOpen",
        title: "Quick Open",
        category: "General",
        shortcut: "Ctrl+P",
        keybinding: "ctrl+p",
        run: () => {
          window.dispatchEvent(new CustomEvent('openQuickOpen'));
        },
      },
      {
        id: "workbench.action.openSettings",
        title: "Open Settings",
        category: "Preferences",
        icon: SettingsIcon,
        shortcut: "Ctrl+,",
        keybinding: "ctrl+,",
        run: () => openEditorPage("settings"),
      },
      {
        id: "workbench.action.openProfiles",
        title: "Open Profiles",
        category: "Preferences",
        icon: UserCircle,
        run: () => openEditorPage("profiles"),
      },
      {
        id: "workbench.action.openKeyboardShortcuts",
        title: "Open Keyboard Shortcuts",
        category: "Preferences",
        icon: Keyboard,
        shortcut: "Ctrl+K Ctrl+S",
        keybinding: "ctrl+k ctrl+s",
        run: () => openEditorPage("keyboardShortcuts"),
      },
      {
        id: "workbench.action.openExtensions",
        title: "Open Extensions",
        category: "View",
        icon: Blocks,
        shortcut: "Ctrl+Shift+X",
        keybinding: "ctrl+shift+x",
        run: () => {
          exitCollaborationView?.();
          openExtensionsView();
        },
      },
      {
        id: "workbench.action.openSnippets",
        title: "Open Snippets",
        category: "Preferences",
        icon: FileCode2,
        run: () => openEditorPage("snippets"),
      },
      {
        id: "workbench.action.openTasks",
        title: "Open Tasks",
        category: "Tasks",
        icon: ListChecks,
        run: () => openEditorPage("tasks"),
      },
      {
        id: "workbench.action.openThemes",
        title: "Color Theme",
        category: "Preferences",
        icon: Palette,
        shortcut: "Ctrl+K Ctrl+T",
        run: () => ThemePickerController.open("color"),
      },
      {
        id: "workbench.action.selectIconTheme",
        title: "File Icon Theme",
        category: "Preferences",
        icon: Palette,
        run: () => ThemePickerController.open("icon"),
      },
      {
        id: "workbench.action.selectProductIconTheme",
        title: "Product Icon Theme",
        category: "Preferences",
        icon: Palette,
        run: () => ThemePickerController.open("productIcon"),
      },
      {
        id: "workbench.action.reloadWindow",
        title: "Reload Window",
        category: "Developer",
        icon: RotateCw,
        run: () => window.location.reload(),
      },
      {
        id: "workbench.action.toggleSidebarVisibility",
        title: "Toggle Sidebar",
        category: "View",
        icon: PanelLeft,
        shortcut: "Ctrl+B",
        keybinding: "ctrl+b",
        run: () => toggleSidebar(),
      },
      {
        id: "workbench.action.toggleTerminal",
        title: "Toggle Terminal",
        category: "View",
        icon: TerminalSquare,
        shortcut: "Ctrl+`",
        keybinding: "ctrl+`",
        run: () => toggleTerminal(),
      },
      {
        id: "workbench.action.terminal.new",
        title: "Create New Terminal",
        category: "Terminal",
        shortcut: "Ctrl+Shift+`",
        keybinding: "ctrl+shift+`",
        run: () => newTerminal(),
      },
      {
        id: "workbench.action.toggleMinimap",
        title: "View: Toggle Minimap",
        category: "View",
        run: () => {
          const current = Boolean(SettingsStore.get("editor.minimap.enabled"));
          SettingsStore.set("editor.minimap.enabled", !current);
        },
      },
      {
        id: "workbench.action.hideMinimap",
        title: "View: Hide Minimap",
        category: "View",
        run: () => {
          SettingsStore.set("editor.minimap.enabled", false);
        },
      },
      {
        id: "workbench.action.showMinimap",
        title: "View: Show Minimap",
        category: "View",
        run: () => {
          SettingsStore.set("editor.minimap.enabled", true);
        },
      },
    ]);

    return unregister;
    // Re-register if the callback identities change so commands always call
    // the latest closures (toggleSidebar/toggleTerminal/exitCollaborationView
    // come from state in IDEWorkspace and are wrapped in useCallback there).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [toggleSidebar, toggleTerminal, newTerminal, exitCollaborationView]);
}