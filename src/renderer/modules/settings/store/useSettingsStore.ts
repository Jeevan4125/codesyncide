import { useCallback, useSyncExternalStore } from "react";
import { SettingsStore, SettingsMap } from "./SettingsStore";

export function useSettingsVersion(): number {
  return useSyncExternalStore(
    useCallback((onStoreChange) => SettingsStore.subscribe(onStoreChange), []),
    useCallback(() => JSON.stringify(SettingsStore.getAllUser()), []),
    useCallback(() => JSON.stringify(SettingsStore.getAllUser()), []),
  ) as unknown as number;
}

export function useSettingValue(id: string) {
  useSettingsVersion();
  return SettingsStore.get(id);
}

export function useAllUserSettings(): SettingsMap {
  useSettingsVersion();
  return SettingsStore.getAllUser();
}

export function useModifiedSettingIds(): string[] {
  useSettingsVersion();
  return SettingsStore.getModifiedIds();
}