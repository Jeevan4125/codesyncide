import React from "react";
import {
  Command as CommandIcon,
  UserCircle,
  Settings as SettingsIcon,
  Blocks,
  Keyboard,
  FileCode2,
  ListChecks,
  Palette,
  RefreshCw,
  DownloadCloud,
  Bell,
} from "lucide-react";
import ContextMenu, { ContextMenuItem } from "../ContextMenu";
import { CommandService } from "../../../services/CommandService";
import { openEditor } from "../EditorManager/EditorTabManager";
import { SettingsStore } from "../../../modules/settings";

async function checkForUpdates(): Promise<void> {
  try {
    const result = await window.electronAPI?.checkForUpdates();
    const message = result?.success
      ? result.updateAvailable
        ? `C2X update ${result.version ?? ""} is available.`
        : `You are running C2X ${result.version ?? "unknown"}.`
      : result?.error ?? "Update checking is only available in the desktop app.";

    window.dispatchEvent(
      new CustomEvent("showToast", {
        detail: { message, type: result?.success ? "success" : "error" },
      }),
    );
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Could not check for updates.";
    window.dispatchEvent(
      new CustomEvent("showToast", {
        detail: { message, type: "error" },
      }),
    );
  }
}

interface ManageMenuProps {
  /** Screen-space anchor point (usually the gear button's bounding rect). */
  x: number;
  y: number;
  onClose: () => void;
  onOpenCommandPalette: () => void;
}

/**
 * ManageMenu
 * -----------
 * The dropdown that appears when clicking the gear icon at the bottom of
 * the Activity Bar - identical in content/order to VS Code's "Manage" menu.
 * Built on top of the existing ContextMenu component so it automatically
 * matches VS Code's exact hover/spacing/keyboard/typography behavior that's
 * already used for the file-explorer right-click menu.
 */
const ManageMenu: React.FC<ManageMenuProps> = ({
  x,
  y,
  onClose,
  onOpenCommandPalette,
}) => {
  const items: ContextMenuItem[] = [
    {
      id: "command-palette",
      label: "Command Palette...",
      icon: <CommandIcon size={14} />,
      shortcut: "Ctrl+Shift+P",
      onClick: () => onOpenCommandPalette(),
    },
    {
      id: "profiles",
      label: "Profiles",
      icon: <UserCircle size={14} />,
      onClick: () => CommandService.execute("workbench.action.openProfiles"),
    },
    {
      id: "settings",
      label: "Settings",
      icon: <SettingsIcon size={14} />,
      shortcut: "Ctrl+,",
      onClick: () => CommandService.execute("workbench.action.openSettings"),
    },
    {
      id: "notification-settings",
      label: "Notification Settings",
      icon: <Bell size={14} />,
      onClick: async () => {
        const opened = await CommandService.execute("workbench.action.openSettings");
        if (opened) {
          window.requestAnimationFrame(() => {
            window.dispatchEvent(new Event("openNotificationSettings"));
          });
        }
      },
    },
    {
      id: "extensions",
      label: "Extensions",
      icon: <Blocks size={14} />,
      shortcut: "Ctrl+Shift+X",
      onClick: () => CommandService.execute("workbench.action.openExtensions"),
    },
    {
      id: "keyboard-shortcuts",
      label: "Keyboard Shortcuts",
      icon: <Keyboard size={14} />,
      shortcut: "Ctrl+K Ctrl+S",
      onClick: () =>
        CommandService.execute("workbench.action.openKeyboardShortcuts"),
    },
    {
      id: "snippets",
      label: "Snippets",
      icon: <FileCode2 size={14} />,
      onClick: () => CommandService.execute("workbench.action.openSnippets"),
    },
    {
      id: "tasks",
      label: "Tasks",
      icon: <ListChecks size={14} />,
      onClick: () => CommandService.execute("workbench.action.openTasks"),
    },
    {
      id: "themes",
      label: "Themes",
      icon: <Palette size={14} />,
      submenu: [
        {
          id: "theme-color",
          label: "Color Theme",
          shortcut: "Ctrl+K Ctrl+T",
          onClick: () => CommandService.execute("workbench.action.openThemes"),
        },
        {
          id: "theme-file-icon",
          label: "File Icon Theme",
          onClick: () => CommandService.execute("workbench.action.selectIconTheme"),
        },
        {
          id: "theme-product-icon",
          label: "Product Icon Theme",
          onClick: () =>
            CommandService.execute("workbench.action.selectProductIconTheme"),
        },
      ],
    },
    { id: "sep-1", separator: true },
    {
      id: "settings-sync",
      label: "Settings Sync",
      icon: <RefreshCw size={14} />,
      onClick: () => {
        const synced = SettingsStore.syncToOpenWindows();
        window.dispatchEvent(
          new CustomEvent("showToast", {
            detail: {
              message: synced
                ? "Settings synced with open C2X windows"
                : "Settings sync is unavailable",
              type: synced ? "success" : "error",
            },
          }),
        );
      },
    },
    {
      id: "check-updates",
      label: "Check for Updates",
      icon: <DownloadCloud size={14} />,
      onClick: () => {
        void checkForUpdates();
      },
    },
  ];

  return <ContextMenu x={x} y={y} items={items} onClose={onClose} />;
};

export default ManageMenu;