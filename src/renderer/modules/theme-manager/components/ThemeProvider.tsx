import React, { useEffect } from "react";
import { ThemeService } from "../services/ThemeService";

interface ThemeProviderProps {
  children: React.ReactNode;
}

/**
 * ThemeProvider
 * --------------
 * Mounted once near the root of the app (App.tsx). Its only job is to kick
 * off ThemeService.initialize() as early as possible so the previously
 * selected theme (restored from Electron Store / localStorage) is applied
 * to the DOM before the rest of the IDE paints, avoiding a flash of the
 * default Dark+ theme on startup.
 *
 * Theme application itself works by setting CSS custom properties on
 * `document.documentElement` (see ThemeService.applyToDom), which
 * tailwind.config.js's color tokens read from - so this provider does not
 * need to wrap children in any context to make theming work; it's a plain
 * bootstrapper.
 */
export const ThemeProvider: React.FC<ThemeProviderProps> = ({ children }) => {
  useEffect(() => {
    void ThemeService.initialize();
  }, []);

  return <>{children}</>;
};

export default ThemeProvider;
