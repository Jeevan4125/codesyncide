import { useCallback, useEffect, useState } from "react";

/**
 * useCommandPalette
 * -------------------
 * Owns the open/closed state of the Command Palette. Keyboard shortcuts are
 * handled by the shared keyboard shortcut manager.
 *
 * Any component can call this hook to get `{ isOpen, open, close, toggle }`.
 * IDEWorkspace mounts a single <CommandPalette /> driven by one instance of
 * this hook; the ManageMenu's "Command Palette..." item calls the same
 * `open()` obtained from that single instance (passed down as a prop), so
 * there is exactly one source of truth for whether the palette is open.
 */
export function useCommandPalette() {
  const [isOpen, setIsOpen] = useState(false);

  const open = useCallback(() => setIsOpen(true), []);
  const close = useCallback(() => setIsOpen(false), []);
  const toggle = useCallback(() => setIsOpen((prev) => !prev), []);

  useEffect(() => {
    const openFromCommand = () => setIsOpen(true);
    const toggleFromCommand = () => setIsOpen((prev) => !prev);
    window.addEventListener('openCommandPalette', openFromCommand);
    window.addEventListener('toggleCommandPalette', toggleFromCommand);
    return () => {
      window.removeEventListener('openCommandPalette', openFromCommand);
      window.removeEventListener('toggleCommandPalette', toggleFromCommand);
    };
  }, []);

  return { isOpen, open, close, toggle };
}