import type { Command, CommandId } from '../types/command';

type Listener = () => void;

/**
 * CommandRegistry
 * ----------------
 * Pure in-memory store of every command known to the IDE. Any component can
 * register(), unregister(), or list commands. It has zero UI concerns -
 * CommandPalette and ManageMenu are just consumers.
 *
 * A single module-level instance is exported so the whole app shares one
 * registry, exactly like VS Code's internal command registry.
 */
class CommandRegistryImpl {
  private commands: Map<CommandId, Command> = new Map();
  private listeners: Set<Listener> = new Set();

  register(command: Command): () => void {
    this.commands.set(command.id, command);
    this.emitChange();
    // Returns an unregister function so callers (e.g. a component's
    // useEffect) can clean up on unmount.
    return () => this.unregister(command.id);
  }

  registerMany(commands: Command[]): () => void {
    commands.forEach((c) => this.commands.set(c.id, c));
    this.emitChange();
    return () => commands.forEach((c) => this.unregister(c.id));
  }

  unregister(id: CommandId): void {
    if (this.commands.delete(id)) {
      this.emitChange();
    }
  }

  get(id: CommandId): Command | undefined {
    return this.commands.get(id);
  }

  getAll(): Command[] {
    return Array.from(this.commands.values()).filter((c) => !c.hidden);
  }

  has(id: CommandId): boolean {
    return this.commands.has(id);
  }

  subscribe(listener: Listener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private emitChange(): void {
    this.listeners.forEach((l) => l());
  }
}

// Singleton instance shared across the entire renderer process.
export const CommandRegistry = new CommandRegistryImpl();
