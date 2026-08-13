/**
 * SettingsStore
 * -------------
 * Persists user settings to localStorage under a namespaced key, exposes a
 * subscribable get/set API, and keeps settings.json in sync with the UI.
 */

import { SETTINGS_SCHEMA, SettingDefinition } from "../schema/settingsSchema";

const STORAGE_KEY = "codesync.settings.user";
const WORKSPACE_STORAGE_KEY = "codesync.settings.workspace";

export type SettingValue = boolean | string | number;
export type SettingsMap = Record<string, SettingValue>;

type Listener = () => void;

function buildDefaults(): SettingsMap {
  const defaults: SettingsMap = {};
  for (const def of SETTINGS_SCHEMA) {
    defaults[def.id] = def.default;
  }
  return defaults;
}

function safeParse(raw: string | null): SettingsMap {
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      return parsed as SettingsMap;
    }
    return {};
  } catch {
    return {};
  }
}

function loadFromStorage(key: string): SettingsMap {
  if (typeof window === "undefined" || !window.localStorage) return {};
  return safeParse(window.localStorage.getItem(key));
}

function persistToStorage(key: string, values: SettingsMap): void {
  if (typeof window === "undefined" || !window.localStorage) return;
  try {
    window.localStorage.setItem(key, JSON.stringify(values, null, 2));
  } catch {
    // Storage full or unavailable - fail silently, in-memory state still works
  }
}

class SettingsStoreImpl {
  private userValues: SettingsMap;
  private workspaceValues: SettingsMap;
  private listeners: Set<Listener> = new Set();

  constructor() {
    const defaults = buildDefaults();
    this.userValues = { ...defaults, ...loadFromStorage(STORAGE_KEY) };
    this.workspaceValues = loadFromStorage(WORKSPACE_STORAGE_KEY);
  }

  get(id: string): SettingValue {
    if (id in this.workspaceValues) return this.workspaceValues[id];
    if (id in this.userValues) return this.userValues[id];
    const def = SETTINGS_SCHEMA.find((s) => s.id === id);
    return def ? def.default : "";
  }

  getScope(id: string): "user" | "workspace" | "default" {
    if (id in this.workspaceValues) return "workspace";
    if (id in this.userValues) return "user";
    return "default";
  }

  isModified(id: string): boolean {
    const def = SETTINGS_SCHEMA.find((s) => s.id === id);
    if (!def) return false;
    return this.get(id) !== def.default;
  }

  set(id: string, value: SettingValue, scope: "user" | "workspace" = "user"): void {
    if (scope === "workspace") {
      this.workspaceValues = { ...this.workspaceValues, [id]: value };
      persistToStorage(WORKSPACE_STORAGE_KEY, this.workspaceValues);
    } else {
      this.userValues = { ...this.userValues, [id]: value };
      persistToStorage(STORAGE_KEY, this.userValues);
    }
    this.notify();
  }

  reset(id: string): void {
    const next = { ...this.userValues };
    delete next[id];
    this.userValues = next;
    persistToStorage(STORAGE_KEY, this.userValues);
    this.notify();
  }

  getAllUser(): SettingsMap {
    return { ...this.userValues };
  }

  getAllWorkspace(): SettingsMap {
    return { ...this.workspaceValues };
  }

  setAllUser(next: SettingsMap): void {
    this.userValues = { ...next };
    persistToStorage(STORAGE_KEY, this.userValues);
    this.notify();
  }

  getModifiedIds(): string[] {
    return SETTINGS_SCHEMA.filter((def) => this.isModified(def.id)).map(
      (def) => def.id,
    );
  }

  getDefinition(id: string): SettingDefinition | undefined {
    return SETTINGS_SCHEMA.find((s) => s.id === id);
  }

  subscribe(listener: Listener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private notify(): void {
    this.listeners.forEach((l) => l());
  }
}

export const SettingsStore = new SettingsStoreImpl();