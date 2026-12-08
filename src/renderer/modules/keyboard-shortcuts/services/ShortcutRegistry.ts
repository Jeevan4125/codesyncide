/**
 * ShortcutRegistry
 * ------------------
 * Resolves the merged, effective list of keybindings shown in the Keyboard
 * Shortcuts table: schema defaults + user overrides from ShortcutStorage,
 * enriched with live CommandRegistry data (icon/run availability) when
 * present. This is the single read model both the table and the JSON mode
 * are derived from.
 */

import { SHORTCUT_SCHEMA, ShortcutDefinition, ShortcutSource } from "../schema/shortcutSchema";
import { ShortcutStorage } from "./ShortcutStorage";
import { CommandRegistry } from "../../../services/CommandRegistry";
import { areShortcutContextsCompatible } from "./ShortcutContextResolver";

export interface ResolvedShortcut {
  id: string;
  command: string;
  category?: string;
  /** Normalized chord string, e.g. "ctrl+k ctrl+s", or null if unbound. */
  keybinding: string | null;
  when?: string;
  source: ShortcutSource;
  /** True if a live, runnable command exists in CommandRegistry for this id. */
  isLive: boolean;
}

class ShortcutRegistryImpl {
  /** Returns the fully resolved, deduplicated shortcut list (schema ∪ live commands). */
  getAll(): ResolvedShortcut[] {
    const byId = new Map<string, ResolvedShortcut>();

    for (const def of SHORTCUT_SCHEMA) {
      byId.set(def.id, this.resolveOne(def));
    }

    // Any command registered live (e.g. by useRegisterCoreCommands) that
    // isn't in the static schema still needs to show up, exactly like VS
    // Code lists every contributed keybinding including extension-provided
    // ones not in its own core table.
    for (const cmd of CommandRegistry.getAll()) {
      if (byId.has(cmd.id)) continue;
      const override = ShortcutStorage.getOverride(cmd.id);
      const effectiveKey = override
        ? override.key
        : cmd.keybinding ?? null;
      byId.set(cmd.id, {
        id: cmd.id,
        command: cmd.category ? `${cmd.category}: ${cmd.title}` : cmd.title,
        category: cmd.category,
        keybinding: effectiveKey,
        when: override?.when,
        source: override ? "User" : "Default",
        isLive: true,
      });
    }

    return Array.from(byId.values());
  }

  getById(id: string): ResolvedShortcut | undefined {
    return this.getAll().find((s) => s.id === id);
  }

  private resolveOne(def: ShortcutDefinition): ResolvedShortcut {
    const override = ShortcutStorage.getOverride(def.id);
    const liveCommand = CommandRegistry.get(def.id);
    const effectiveKey = override
      ? override.key
      : liveCommand?.keybinding ?? def.defaultKeybinding;

    return {
      id: def.id,
      command: def.category ? `${def.category}: ${def.title}` : def.title,
      category: def.category,
      keybinding: effectiveKey,
      when: override?.when ?? def.when,
      source: override ? "User" : def.source,
      isLive: !!liveCommand,
    };
  }

  /** All commands currently bound to a given normalized chord string (for conflict detection). */
  findByKeybinding(chord: string, excludeId?: string): ResolvedShortcut[] {
    return this.getAll().filter(
      (s) =>
        s.keybinding === chord &&
        s.id !== excludeId &&
        areShortcutContextsCompatible(
          this.getById(excludeId ?? "")?.when,
          s.when,
        ),
    );
  }
}

export const ShortcutRegistry = new ShortcutRegistryImpl();