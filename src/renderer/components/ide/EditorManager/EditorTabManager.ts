/**
 * EditorTabManager (Phase 1 abstraction)
 * ----------------------------------------
 * Phase 2 will replace the internals of this file with a real virtual-editor
 * tab system (EditorTabManager / EditorPage / VirtualEditor, tabs rendered
 * beside code files, closable/pinnable, etc).
 *
 * For Phase 1, commands like "Open Settings" need *something* to call so
 * they are fully wired end-to-end rather than left as TODOs. This module
 * exposes a single `openEditor(pageId)` function and a subscribable "last
 * requested page" signal. IDEWorkspace (or, in Phase 2, the real tab strip)
 * subscribes to it and reacts.
 *
 * This keeps Phase 1 commands real and functional today, while giving
 * Phase 2 a single integration point to replace without touching the
 * Command Registry, Command Palette, or Manage Menu code at all.
 */

export type EditorPageId =
  | "settings"
  | "settings.json"
  | "profiles"
  | "keyboardShortcuts"
  | "keybindings.json"
  | "extensions"
  | "snippets"
  | "tasks"
  | "themes"
  | "search"
  | "apiTraffic"
  | "terminal";

export interface EditorPageRequest {
  pageId: EditorPageId;
  /** Increments on every request so identical consecutive requests still notify subscribers. */
  requestToken: number;
}

type Listener = (request: EditorPageRequest) => void;
type ActivePageListener = (pageId: EditorPageId | null) => void;

class EditorTabManagerImpl {
  private listeners: Set<Listener> = new Set();
  private activePageListeners: Set<ActivePageListener> = new Set();
  private requestCounter = 0;
  private pendingRequest: EditorPageRequest | null = null;
  private activePageId: EditorPageId | null = null;

  /**
   * Request that a given "page" (Settings, Profiles, Keyboard Shortcuts,
   * etc.) be opened. In Phase 1 this just notifies subscribers; Phase 2
   * will make this actually open/focus a real editor tab.
   */
  openEditor(pageId: EditorPageId): void {
    this.requestCounter += 1;
    const request = { pageId, requestToken: this.requestCounter };
    this.pendingRequest = this.listeners.size === 0 ? request : null;
    this.setActiveEditor(pageId);
    this.listeners.forEach((listener) => listener(request));
  }

  setActiveEditor(pageId: EditorPageId | null): void {
    if (this.activePageId === pageId) return;
    this.activePageId = pageId;
    this.activePageListeners.forEach((listener) => listener(pageId));
  }

  isEditorActive(pageId: EditorPageId): boolean {
    return this.activePageId === pageId;
  }

  consumePendingRequest(): EditorPageRequest | null {
    const request = this.pendingRequest;
    this.pendingRequest = null;
    return request;
  }

  subscribe(listener: Listener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  subscribeActive(listener: ActivePageListener): () => void {
    this.activePageListeners.add(listener);
    return () => this.activePageListeners.delete(listener);
  }
}

export const EditorTabManager = new EditorTabManagerImpl();

/** Convenience free function mirroring the requested `openEditor(...)` API. */
export function openEditor(pageId: EditorPageId): void {
  EditorTabManager.openEditor(pageId);
}

export function openExtensionsView(): void {
  openEditor("extensions");
}