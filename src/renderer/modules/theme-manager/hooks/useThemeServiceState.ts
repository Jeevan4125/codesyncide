import { useEffect, useState } from "react";
import { ThemeService } from "../services/ThemeService";

/**
 * Subscribes the calling component to ThemeService so it re-renders whenever
 * the current/preview theme, icon theme, or recents list changes. Also
 * kicks off ThemeService.initialize() (idempotent - safe to call from
 * multiple components) so the persisted theme loads and applies as early
 * as possible.
 */
export function useThemeServiceState() {
  const [, setTick] = useState(0);

  useEffect(() => {
    const unsubscribe = ThemeService.subscribe(() => setTick((t) => t + 1));
    if (!ThemeService.isInitialized()) {
      void ThemeService.initialize();
    }
    return unsubscribe;
  }, []);

  return {
    currentColorTheme: ThemeService.getCurrentColorTheme(),
    currentIconTheme: ThemeService.getCurrentIconTheme(),
    currentProductIconTheme: ThemeService.getCurrentProductIconTheme(),
    recentColorThemes: ThemeService.getRecentColorThemes(),
    recentIconThemes: ThemeService.getRecentIconThemes(),
  };
}
