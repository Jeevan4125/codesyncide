import { useCallback, useEffect, useState } from "react";

/**
 * useCommandPalette
 * -------------------
 * Owns the open/closed state of the Command Palette and registers the
 * global Ctrl+Shift+P (Cmd+Shift+P on macOS) keyboard shortcut to toggle it.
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
    window.addEventListener('openCommandPalette', openFromCommand);

    const handleKeyDown = (e: KeyboardEvent) => {
      const isCtrlOrCmd = e.ctrlKey || e.metaKey;
      if (isCtrlOrCmd && e.shiftKey && (e.key === "P" || e.key === "p")) {
        e.preventDefault();
        e.stopPropagation();
        setIsOpen((prev) => !prev);
      }
    };

    window.addEventListener("keydown", handleKeyDown, true);
    return () => {
      window.removeEventListener('openCommandPalette', openFromCommand);
      window.removeEventListener("keydown", handleKeyDown, true);
    };
  }, []);

  return { isOpen, open, close, toggle };
}