import { useCallback, useSyncExternalStore } from "react";
import { SettingsStore, SettingsMap } from "./SettingsStore";

export function useSettingsVersion(): number {
  return useSyncExternalStore(
    useCallback((onStoreChange) => SettingsStore.subscribe(onStoreChange), []),
    useCallback(() => JSON.stringify([SettingsStore.getAllUser(), SettingsStore.getAllWorkspace()]), []),
    useCallback(() => JSON.stringify([SettingsStore.getAllUser(), SettingsStore.getAllWorkspace()]), []),
  ) as unknown as number;
}

export function useSettingValue(id: string, scope: "user" | "workspace" = "user") {
  useSettingsVersion();
  return scope === "workspace" && SettingsStore.getScope(id) === "workspace"
    ? SettingsStore.get(id)
    : scope === "workspace"
      ? SettingsStore.getAllWorkspace()[id] ?? SettingsStore.get(id)
      : SettingsStore.get(id);
}

export function useAllUserSettings(): SettingsMap {
  useSettingsVersion();
  return SettingsStore.getAllUser();
}

export function useModifiedSettingIds(): string[] {
  useSettingsVersion();
  return SettingsStore.getModifiedIds();
}