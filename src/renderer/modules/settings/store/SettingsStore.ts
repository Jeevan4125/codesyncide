/**
 * SettingsStore
 * -------------
 * Persists user settings to localStorage under a namespaced key, exposes a
 * subscribable get/set API, and keeps settings.json in sync with the UI.
 */

import { SETTINGS_SCHEMA, SettingDefinition, supportsWorkspaceScope } from "../schema/settingsSchema";

const STORAGE_KEY = "codesync.settings.user";
const WORKSPACE_STORAGE_KEY_PREFIX = "codesync.settings.workspace:";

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

function isSettingsMap(value: unknown): value is SettingsMap {
  return (
    value !== null &&
    typeof value === "object" &&
    !Array.isArray(value) &&
    Object.values(value).every(
      (setting) =>
        typeof setting === "boolean" ||
        typeof setting === "string" ||
        (typeof setting === "number" && Number.isFinite(setting)),
    )
  );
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

function getElectronStore() {
  return typeof window !== "undefined" ? window.electronAPI : undefined;
}

function workspaceKey(workspacePath: string): string {
  return `${WORKSPACE_STORAGE_KEY_PREFIX}${encodeURIComponent(workspacePath)}`;
}

class SettingsStoreImpl {
  private userValues: SettingsMap;
  private workspaceValues: SettingsMap;
  private workspacePath: string | null = null;
  private workspaceLoadVersion = 0;
  private listeners: Set<Listener> = new Set();
  private userValuesVersion = 0;
  private settingsSyncChannel: BroadcastChannel | null = null;

  constructor() {
    const defaults = buildDefaults();
    this.userValues = { ...defaults, ...loadFromStorage(STORAGE_KEY) };
    this.workspaceValues = {};
    const electronAPI = getElectronStore();
    if (electronAPI?.onSettingsSync) {
      electronAPI.onSettingsSync((values) => this.applySyncedUserValues(values));
    } else if (typeof BroadcastChannel !== "undefined") {
      this.settingsSyncChannel = new BroadcastChannel("codesync.settings.sync");
      this.settingsSyncChannel.onmessage = (event: MessageEvent<unknown>) => {
        this.applySyncedUserValues(event.data);
      };
    }
    void this.hydrateUserValues();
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

  isModified(id: string, scope: "user" | "workspace" = "user"): boolean {
    const def = SETTINGS_SCHEMA.find((s) => s.id === id);
    if (!def) return false;
    return scope === "workspace"
      ? id in this.workspaceValues
      : this.get(id) !== def.default;
  }

  set(id: string, value: SettingValue, scope: "user" | "workspace" = "user"): void {
    const definition = SETTINGS_SCHEMA.find((item) => item.id === id);
    if (!definition) {
      console.error(`[Settings] Cannot set unknown setting: ${id}`);
      return;
    }
    if (scope === "workspace" && !supportsWorkspaceScope(definition)) {
      console.error(`[Settings] Setting does not support workspace scope: ${id}`);
      return;
    }
    if (!this.isValidValue(definition, value)) {
      console.error(`[Settings] Invalid value for ${id}:`, value);
      return;
    }

    if (scope === "workspace") {
      this.workspaceValues = { ...this.workspaceValues, [id]: value };
      this.persistWorkspaceValues();
    } else {
      this.userValues = { ...this.userValues, [id]: value };
      this.userValuesVersion++;
      void this.persistValues(STORAGE_KEY, this.userValues);
      this.broadcastUserValues();
    }
    this.notify();
  }

  reset(id: string, scope: "user" | "workspace" = "user"): void {
    const values = scope === "workspace" ? this.workspaceValues : this.userValues;
    const next = { ...values };
    delete next[id];
    if (scope === "workspace") {
      this.workspaceValues = next;
      this.persistWorkspaceValues();
    } else {
      this.userValues = next;
      this.userValuesVersion++;
      void this.persistValues(STORAGE_KEY, this.userValues);
      this.broadcastUserValues();
    }
    this.notify();
  }

  getAllUser(): SettingsMap {
    return { ...this.userValues };
  }

  syncToOpenWindows(): boolean {
    const electronAPI = getElectronStore();
    if (electronAPI?.broadcastSettings) {
      electronAPI.broadcastSettings(this.userValues);
      return true;
    }
    if (this.settingsSyncChannel) {
      this.settingsSyncChannel.postMessage(this.userValues);
      return true;
    }
    return false;
  }

  getAllWorkspace(): SettingsMap {
    return { ...this.workspaceValues };
  }

  setAllUser(next: SettingsMap): void {
    this.userValues = this.sanitize(next, "user");
    this.userValuesVersion++;
    void this.persistValues(STORAGE_KEY, this.userValues);
    this.notify();
    this.broadcastUserValues();
  }

  async setWorkspacePath(workspacePath: string | null): Promise<void> {
    const loadVersion = ++this.workspaceLoadVersion;
    this.workspacePath = workspacePath;
    const values = workspacePath
      ? await this.readValues(workspaceKey(workspacePath))
      : {};
    if (loadVersion !== this.workspaceLoadVersion || this.workspacePath !== workspacePath) return;
    this.workspaceValues = values;
    this.notify();
  }

  getWorkspacePath(): string | null {
    return this.workspacePath;
  }

  async exportSettings(scope: "user" | "workspace" = "user"): Promise<SettingsMap> {
    return scope === "workspace" ? this.getAllWorkspace() : this.getAllUser();
  }

  async importSettings(next: SettingsMap, scope: "user" | "workspace" = "user"): Promise<void> {
    const values = this.sanitize(next, scope);
    if (scope === "workspace") {
      this.workspaceValues = values;
      await this.persistWorkspaceValues();
    } else {
      this.userValues = { ...buildDefaults(), ...values };
      this.userValuesVersion++;
      await this.persistValues(STORAGE_KEY, this.userValues);
    }
    this.notify();
    if (scope === "user") this.broadcastUserValues();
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

  private async hydrateUserValues(): Promise<void> {
    const version = this.userValuesVersion;
    const persisted = await this.readValues(STORAGE_KEY);
    if (version !== this.userValuesVersion) return;
    this.userValues = { ...buildDefaults(), ...this.sanitize(persisted, "user") };
    this.notify();
  }

  private applySyncedUserValues(values: unknown): void {
    if (!isSettingsMap(values)) {
      console.warn("[Settings Sync] Ignoring an invalid settings update.");
      return;
    }

    const next = { ...buildDefaults(), ...this.sanitize(values, "user") };
    if (JSON.stringify(next) === JSON.stringify(this.userValues)) return;

    this.userValuesVersion++;
    this.userValues = next;
    void this.persistValues(STORAGE_KEY, next);
    this.notify();
  }

  private broadcastUserValues(): void {
    this.syncToOpenWindows();
  }

  private async readValues(key: string): Promise<SettingsMap> {
    const api = getElectronStore();
    if (api) {
      try {
        const stored = await api.getStore(key);
        return stored && typeof stored === "object" && !Array.isArray(stored)
          ? stored as SettingsMap
          : {};
      } catch (error) {
        console.error(`[Settings] Failed to load ${key}:`, error);
      }
    }
    return loadFromStorage(key);
  }

  private async persistValues(key: string, values: SettingsMap): Promise<void> {
    const api = getElectronStore();
    try {
      if (api) {
        await api.setStore(key, values);
      } else {
        persistToStorage(key, values);
      }
    } catch (error) {
      console.error(`[Settings] Failed to save ${key}:`, error);
    }
  }

  private async persistWorkspaceValues(): Promise<void> {
    if (!this.workspacePath) {
      console.error("[Settings] Cannot save workspace settings without a workspace path");
      return;
    }
    await this.persistValues(workspaceKey(this.workspacePath), this.workspaceValues);
  }

  private sanitize(values: SettingsMap, scope: "user" | "workspace"): SettingsMap {
    const sanitized: SettingsMap = {};
    for (const [id, value] of Object.entries(values)) {
      const definition = SETTINGS_SCHEMA.find((item) => item.id === id);
      if (definition && (scope === "user" || supportsWorkspaceScope(definition)) && this.isValidValue(definition, value)) {
        sanitized[id] = value;
      }
    }
    return sanitized;
  }

  private isValidValue(
    definition: SettingDefinition,
    value: SettingValue,
  ): boolean {
    if (definition.type === "boolean" && typeof value !== "boolean") return false;
    if (definition.type === "string") {
      if (typeof value !== "string") return false;
      if (definition.id === "extensions.registryUrl") {
        try {
          const registryUrl = new URL(value);
          if (
            registryUrl.protocol !== "https:" ||
            registryUrl.username ||
            registryUrl.password ||
            registryUrl.search ||
            registryUrl.hash
          ) {
            return false;
          }
        } catch {
          return false;
        }
      }
    }
    if (definition.type === "number") {
      if (typeof value !== "number" || !Number.isFinite(value)) return false;
      if (definition.min !== undefined && value < definition.min) return false;
      if (definition.max !== undefined && value > definition.max) return false;
    }
    if (definition.type === "enum" && (
      typeof value !== "string" ||
      !definition.options?.some((option) => option.value === value)
    )) return false;
    return true;
  }
}

export const SettingsStore = new SettingsStoreImpl();