import type { ComponentType } from 'react';
import type { LucideProps } from 'lucide-react';

/** A single registered command, reusable anywhere in the IDE. */
export interface Command {
  /** Unique, stable id. e.g. "workbench.action.openSettings" */
  id: string;
  /** Text shown in the Command Palette. e.g. "Preferences: Open Settings" */
  title: string;
  /** Optional category shown greyed before the title, VS Code style. e.g. "Preferences" */
  category?: string;
  /** Icon component (lucide-react) shown to the left of the title. */
  icon?: ComponentType<LucideProps>;
  /** Human-readable keybinding label. e.g. "Ctrl+Shift+P" */
  shortcut?: string;
  /** The actual keybinding, normalized, e.g. "ctrl+shift+p". Used by the shortcut manager. */
  keybinding?: string;
  /** Optional focus context, e.g. "editorTextFocus" or "terminalFocus". */
  when?: string;
  /** Executed when the command runs. */
  run: () => void | Promise<void>;
  /** Hide from the Command Palette  list (still invokable programmatically). */
  hidden?: boolean;
}

export type CommandId = string;
