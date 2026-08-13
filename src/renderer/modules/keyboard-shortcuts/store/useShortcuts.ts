import { useSyncExternalStore, useCallback } from "react";
import { ShortcutStorage } from "../services/ShortcutStorage";
import { ShortcutRegistry, ResolvedShortcut } from "../services/ShortcutRegistry";
import { CommandRegistry } from "../../../services/CommandRegistry";

// Create stable snapshot functions outside the component
// These will always return the same reference if data hasn't changed
let cachedShortcuts: ResolvedShortcut[] | null = null;
let cachedJson: string | null = null;

function getShortcutsSnapshot(): ResolvedShortcut[] {
  // Return cached value if available, otherwise compute
  if (cachedShortcuts === null) {
    cachedShortcuts = ShortcutRegistry.getAll();
  }
  return cachedShortcuts;
}

function getJsonSnapshot(): string {
  if (cachedJson === null) {
    cachedJson = ShortcutStorage.getRawJson();
  }
  return cachedJson;
}

// Clear cache when data changes
function clearCache() {
  cachedShortcuts = null;
  cachedJson = null;
}

// Subscribe function that clears cache on changes
function subscribe(onStoreChange: () => void): () => void {
  const wrappedCallback = () => {
    clearCache();
    onStoreChange();
  };
  
  const unsubStorage = ShortcutStorage.subscribe(wrappedCallback);
  const unsubCommands = CommandRegistry.subscribe(wrappedCallback);
  
  return () => {
    unsubStorage();
    unsubCommands();
  };
}

export function useShortcuts(): ResolvedShortcut[] {
  return useSyncExternalStore(
    useCallback((cb) => subscribe(cb), []),
    useCallback(() => getShortcutsSnapshot(), []),
    useCallback(() => getShortcutsSnapshot(), [])
  );
}

export function useShortcutsJson(): string {
  return useSyncExternalStore(
    useCallback((cb) => ShortcutStorage.subscribe(cb), []),
    useCallback(() => getJsonSnapshot(), []),
    useCallback(() => getJsonSnapshot(), [])
  );
}