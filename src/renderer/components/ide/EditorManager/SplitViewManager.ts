/**
 * SplitViewManager
 * ----------------------------------------
 * Enhanced pub/sub singleton that tracks editor split layout with full VS Code-like behavior
 */

export type SplitDirection = "none" | "right" | "down";

export interface SplitViewState {
  direction: SplitDirection;
  splitRatio: number; // 0-1, default 0.5
}

type Listener = (state: SplitViewState) => void;

class SplitViewManagerImpl {
  private state: SplitViewState = { direction: "none", splitRatio: 0.5 };
  private listeners: Set<Listener> = new Set();

  getState(): SplitViewState {
    return this.state;
  }

  private setState(next: SplitViewState): void {
    this.state = next;
    this.listeners.forEach((listener) => listener(this.state));
  }

  /** Split the editor group to the right (vertical split, side by side). */
  splitRight(): void {
    this.setState({
      direction: this.state.direction === "right" ? "none" : "right",
      splitRatio: this.state.splitRatio,
    });
  }

  /** Split the editor group downward (horizontal split, stacked). */
  splitDown(): void {
    this.setState({
      direction: this.state.direction === "down" ? "none" : "down",
      splitRatio: this.state.splitRatio,
    });
  }

  /** Update the split ratio */
  setSplitRatio(ratio: number): void {
    const clamped = Math.max(0.1, Math.min(0.9, ratio));
    this.setState({
      direction: this.state.direction,
      splitRatio: clamped,
    });
  }

  /** Collapse back to a single editor group. */
  unsplit(): void {
    this.setState({ direction: "none", splitRatio: 0.5 });
  }

  subscribe(listener: Listener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }
}

export const SplitViewManager = new SplitViewManagerImpl();

/** Convenience free functions mirroring the EditorTabManager API style. */
export function splitEditorRight(): void {
  SplitViewManager.splitRight();
}

export function splitEditorDown(): void {
  SplitViewManager.splitDown();
}

export function unsplitEditor(): void {
  SplitViewManager.unsplit();
}

export function setSplitRatio(ratio: number): void {
  SplitViewManager.setSplitRatio(ratio);
}