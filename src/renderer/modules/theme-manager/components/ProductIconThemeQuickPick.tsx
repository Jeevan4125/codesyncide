import React, { useEffect, useRef, useState } from "react";
import { Search } from "lucide-react";
import { ThemeService } from "../services/ThemeService";
import { ThemeRegistry } from "../services/ThemeRegistry";
import { useThemeServiceState } from "../hooks/useThemeServiceState";

interface ProductIconThemeQuickPickProps {
  isOpen: boolean;
  onClose: () => void;
}

const ProductIconThemeQuickPick: React.FC<ProductIconThemeQuickPickProps> = ({
  isOpen,
  onClose,
}) => {
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const { currentProductIconTheme } = useThemeServiceState();
  const themes = ThemeRegistry.getAllProductIconThemes();

  useEffect(() => {
    if (isOpen) {
      setActiveIndex(0);
      const t = setTimeout(() => inputRef.current?.focus(), 0);
      return () => clearTimeout(t);
    }
  }, [isOpen]);

  const select = (id: string) => {
    void ThemeService.setProductIconTheme(id as any);
    onClose();
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActiveIndex((i) => (i + 1) % themes.length);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActiveIndex((i) => (i - 1 + themes.length) % themes.length);
    } else if (e.key === "Enter") {
      e.preventDefault();
      select(themes[activeIndex].id);
    } else if (e.key === "Escape") {
      e.preventDefault();
      onClose();
    }
  };

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-[2000] flex items-start justify-center pt-[100px] bg-black/50"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="w-[600px] max-w-[92vw] rounded-md shadow-2xl overflow-hidden flex flex-col border"
        style={{
          background: "var(--vsc-quick-input-background)",
          borderColor: "var(--vsc-quick-input-border)",
          color: "var(--vsc-quick-input-foreground)",
        }}
        onMouseDown={(e) => e.stopPropagation()}
      >
        <div
          className="flex items-center gap-2 px-3 py-2.5 border-b"
          style={{ borderColor: "var(--vsc-quick-input-border)" }}
        >
          <Search size={16} className="opacity-70 flex-shrink-0" />
          <input
            ref={inputRef}
            type="text"
            readOnly
            value=""
            onKeyDown={handleKeyDown}
            placeholder="Select Product Icon Theme"
            className="flex-1 bg-transparent outline-none text-[13px] placeholder:opacity-50"
          />
        </div>
        <div className="py-1">
          {themes.map((theme, index) => (
            <button
              key={theme.id}
              onClick={() => select(theme.id)}
              onMouseEnter={() => setActiveIndex(index)}
              className="w-full flex items-center gap-2.5 px-3 py-[6px] text-left text-[13px]"
              style={
                index === activeIndex
                  ? {
                      background: "var(--vsc-quick-input-list-focus-background)",
                      color: "var(--vsc-quick-input-list-focus-foreground)",
                    }
                  : undefined
              }
            >
              <span className="flex-1 truncate">{theme.label}</span>
              {theme.id === currentProductIconTheme.id && (
                <span className="text-[11px] opacity-60">Current</span>
              )}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
};

export default ProductIconThemeQuickPick;
