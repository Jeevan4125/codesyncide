import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import { ChevronRight } from "lucide-react";

export interface ContextMenuItem {
  id: string;
  label?: string;
  icon?: React.ReactNode;
  shortcut?: string;
  onClick?: () => void;
  disabled?: boolean;
  danger?: boolean;
  /** Renders a thin divider instead of a clickable row */
  separator?: boolean;
  /** Nested flyout items (e.g. "Share" -> sub options) */
  submenu?: ContextMenuItem[];
}

interface ContextMenuProps {
  /** Screen-space point the menu should open at (usually e.clientX/Y from onContextMenu) */
  x: number;
  y: number;
  items: ContextMenuItem[];
  onClose: () => void;
  backgroundColor?: string;
}

const MENU_WIDTH = 240;

// A single level of the menu (recursively reused for submenus).
const MenuList: React.FC<{
  items: ContextMenuItem[];
  onClose: () => void;
  style?: React.CSSProperties;
  menuRef?: React.Ref<HTMLDivElement>;
}> = ({ items, onClose, style, menuRef }) => {
  const [openSubmenuId, setOpenSubmenuId] = useState<string | null>(null);
  const [submenuAlign, setSubmenuAlign] = useState<"right" | "left">("right");
  const rowRefs = useRef<Record<string, HTMLButtonElement | null>>({});

  const handleSubmenuOpen = (item: ContextMenuItem) => {
    if (!item.submenu) return;
    const rowEl = rowRefs.current[item.id];
    if (rowEl) {
      const rect = rowEl.getBoundingClientRect();
      const wouldOverflow = rect.right + MENU_WIDTH > window.innerWidth;
      setSubmenuAlign(wouldOverflow ? "left" : "right");
    }
    setOpenSubmenuId(item.id);
  };

  return (
    <div
      ref={menuRef}
      style={{
        width: MENU_WIDTH,
        background: "var(--vsc-menu-background)",
        borderColor: "var(--vsc-menu-border)",
        color: "var(--vsc-menu-foreground)",
        ...style,
      }}
      className="fixed z-[1000] border rounded-md shadow-2xl py-1 text-[13px] select-none"
      onContextMenu={(e) => e.preventDefault()}
    >
      {items.map((item) => {
        if (item.separator) {
          return (
            <div
              key={item.id}
              className="my-1 mx-2 border-t"
              style={{ borderColor: "var(--vsc-menu-separator-background, var(--vsc-menu-border))" }}
            />
          );
        }

        const isSubmenuOpen = openSubmenuId === item.id;

        return (
          <div
            key={item.id}
            className="relative"
            onMouseEnter={() => handleSubmenuOpen(item)}
            onMouseLeave={() => {
              if (item.submenu) {
                setOpenSubmenuId((cur) => (cur === item.id ? null : cur));
              }
            }}
          >
            <button
              ref={(el) => {
                rowRefs.current[item.id] = el;
              }}
              disabled={item.disabled}
              onClick={() => {
                if (item.disabled) return;
                if (item.submenu) return; // handled via hover
                item.onClick?.();
                onClose();
              }}
              className={`w-full flex items-center gap-2.5 px-3 py-[5px] text-left transition-colors duration-75 ${
                item.disabled
                  ? "opacity-50 cursor-default"
                  : item.danger
                    ? "text-[var(--vsc-error-foreground,#f14c4c)] hover:bg-[var(--vsc-error-foreground,#f14c4c)] hover:text-white"
                    : "hover:bg-[var(--vsc-menu-selection-background)] hover:text-[var(--vsc-menu-selection-foreground)]"
              }`}
            >
              <span className="w-4 h-4 flex items-center justify-center flex-shrink-0 opacity-90">
                {item.icon}
              </span>
              <span className="flex-1 truncate">{item.label}</span>
              {item.shortcut && !item.submenu && (
                <span className="text-[11px] opacity-60 flex-shrink-0">
                  {item.shortcut}
                </span>
              )}
              {item.submenu && (
                <ChevronRight size={13} className="flex-shrink-0 opacity-70" />
              )}
            </button>

            {item.submenu && isSubmenuOpen && (
              <div
                className={`absolute top-0 ${
                  submenuAlign === "right" ? "left-full" : "right-full"
                }`}
              >
                <MenuList items={item.submenu} onClose={onClose} />
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
};

const ContextMenu: React.FC<ContextMenuProps> = ({
  x,
  y,
  items,
  onClose,
  backgroundColor,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const [position, setPosition] = useState<{ top: number; left: number }>({
    top: y,
    left: x,
  });
  const [ready, setReady] = useState(false);

  useLayoutEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    let left = x;
    let top = y;

    if (left + rect.width > window.innerWidth) {
      left = Math.max(4, window.innerWidth - rect.width - 4);
    }
    if (top + rect.height > window.innerHeight) {
      top = Math.max(4, window.innerHeight - rect.height - 4);
    }

    setPosition({ top, left });
    setReady(true);
  }, [x, y]);

  useEffect(() => {
    const handleOutsideInteraction = (e: Event) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        onClose();
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    const handleScroll = () => onClose();

    const t = setTimeout(() => {
      document.addEventListener("pointerdown", handleOutsideInteraction, true);
      document.addEventListener("mousedown", handleOutsideInteraction, true);
      document.addEventListener("touchstart", handleOutsideInteraction, true);
      document.addEventListener("click", handleOutsideInteraction, true);
      document.addEventListener("keydown", handleKey, true);
      window.addEventListener("scroll", handleScroll, true);
      window.addEventListener("blur", onClose);
    }, 0);

    return () => {
      clearTimeout(t);
      document.removeEventListener("pointerdown", handleOutsideInteraction, true);
      document.removeEventListener("mousedown", handleOutsideInteraction, true);
      document.removeEventListener("touchstart", handleOutsideInteraction, true);
      document.removeEventListener("click", handleOutsideInteraction, true);
      document.removeEventListener("keydown", handleKey, true);
      window.removeEventListener("scroll", handleScroll, true);
      window.removeEventListener("blur", onClose);
    };
  }, [onClose]);

  return (
    <>
      <button
        type="button"
        aria-label="Close context menu"
        className="fixed inset-0 z-[999] cursor-default"
        onPointerDown={onClose}
      />
      <MenuList
        items={items}
        onClose={onClose}
        menuRef={containerRef}
        style={{
          top: position.top,
          left: position.left,
          visibility: ready ? "visible" : "hidden",
          ...(backgroundColor
            ? {
                background: backgroundColor,
                backgroundColor,
                backgroundImage: "none",
                opacity: 1,
              }
            : {}),
        }}
      />
    </>
  );
};

export default ContextMenu;