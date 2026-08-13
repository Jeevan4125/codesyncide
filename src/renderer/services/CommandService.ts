import { CommandRegistry } from "./CommandRegistry";
import type { Command, CommandId } from "../types/command";

const RECENT_KEY = "codesync.recentCommands";
const MAX_RECENT = 8;

type Listener = () => void;

/**
 * CommandService
 * ----------------
 * Sits on top of CommandRegistry and adds behavior:
 *  - executing a command by id
 *  - tracking "recently used" commands (persisted to localStorage, VS Code style)
 *  - fuzzy searching/filtering/sorting commands for the Command Palette
 */
class CommandServiceImpl {
  private recentIds: CommandId[] = [];
  private listeners: Set<Listener> = new Set();

  constructor() {
    this.recentIds = this.loadRecent();
  }

  private loadRecent(): CommandId[] {
    try {
      const raw = localStorage.getItem(RECENT_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed.filter((x) => typeof x === "string") : [];
    } catch {
      return [];
    }
  }

  private saveRecent(): void {
    try {
      localStorage.setItem(RECENT_KEY, JSON.stringify(this.recentIds));
    } catch {
      // localStorage may be unavailable (private mode, quota, etc.) - non-fatal.
    }
  }

  async execute(id: CommandId): Promise<boolean> {
    const command = CommandRegistry.get(id);
    if (!command) {
      console.warn(`CommandService: no command registered with id "${id}"`);
      return false;
    }
    this.pushRecent(id);
    await command.run();
    return true;
  }

  private pushRecent(id: CommandId): void {
    this.recentIds = [id, ...this.recentIds.filter((x) => x !== id)].slice(
      0,
      MAX_RECENT,
    );
    this.saveRecent();
    this.emitChange();
  }

  getRecentCommands(): Command[] {
    return this.recentIds
      .map((id) => CommandRegistry.get(id))
      .filter((c): c is Command => !!c && !c.hidden);
  }

  /**
   * Fuzzy match: every character of `query` must appear in order somewhere
   * in `target` (case-insensitive). Returns a score (lower = better match,
   * tighter/earlier matches score better) or null if no match.
   */
  private fuzzyScore(query: string, target: string): number | null {
    if (query.length === 0) return 0;
    const q = query.toLowerCase();
    const t = target.toLowerCase();

    let qi = 0;
    let score = 0;
    let lastMatchIndex = -1;

    for (let ti = 0; ti < t.length && qi < q.length; ti++) {
      if (t[ti] === q[qi]) {
        // Reward consecutive matches, penalize gaps.
        const gap = lastMatchIndex === -1 ? 0 : ti - lastMatchIndex - 1;
        score += gap;
        lastMatchIndex = ti;
        qi++;
      }
    }

    if (qi < q.length) return null; // not all query chars matched
    // Earlier overall match start is better.
    score += t.indexOf(q[0]);
    return score;
  }

  /**
   * Search commands by title/category. Empty query returns recents first,
   * then everything else in registration order (VS Code palette behavior).
   */
  search(query: string): Command[] {
    const all = CommandRegistry.getAll();
    const trimmed = query.trim();

    if (trimmed.length === 0) {
      const recents = this.getRecentCommands();
      const recentIdSet = new Set(recents.map((c) => c.id));
      const rest = all.filter((c) => !recentIdSet.has(c.id));
      return [...recents, ...rest];
    }

    const scored: { command: Command; score: number }[] = [];
    for (const command of all) {
      const haystack = command.category
        ? `${command.category}: ${command.title}`
        : command.title;
      const score = this.fuzzyScore(trimmed, haystack);
      if (score !== null) {
        scored.push({ command, score });
      }
    }

    scored.sort((a, b) => a.score - b.score);
    return scored.map((s) => s.command);
  }

  subscribe(listener: Listener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private emitChange(): void {
    this.listeners.forEach((l) => l());
  }
}

export const CommandService = new CommandServiceImpl();