import { useCallback, useSyncExternalStore } from "react";
import { ThemeService } from "../services/ThemeService";

const subscribe = (listener: () => void) => ThemeService.subscribe(listener);
const getSnapshot = () => ThemeService.getEffectiveIconThemeId();

export function useIconThemeId() {
  const subscribeToTheme = useCallback(subscribe, []);
  const getThemeSnapshot = useCallback(getSnapshot, []);
  return useSyncExternalStore(subscribeToTheme, getThemeSnapshot, getThemeSnapshot);
}
