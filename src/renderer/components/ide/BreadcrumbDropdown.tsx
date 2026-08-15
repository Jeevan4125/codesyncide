import React, { useState, useRef, useEffect } from "react";
import {
  ChevronRight,
  Folder,
  File,
  Code,
  Braces,
  Hash,
  FunctionSquare,
  Variable,
  Package,
  Layers,
  Component,
  Star,
  Tag,
  Box,
  Type,
} from "lucide-react";
import { BreadcrumbItem as BreadcrumbItemType } from "../../modules/breadcrumb/types";

interface BreadcrumbDropdownProps {
  items: BreadcrumbItemType[];
  onSelect: (item: BreadcrumbItemType) => void;
  onClose: () => void;
  position: { x: number; y: number };
}

const BreadcrumbDropdown: React.FC<BreadcrumbDropdownProps> = ({
  items,
  onSelect,
  onClose,
  position,
}) => {
  const [selectedIndex, setSelectedIndex] = useState(-1);
  const dropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    // Focus the dropdown on mount
    dropdownRef.current?.focus();

    // Handle click outside
    const handleClickOutside = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        onClose();
      }
    };

    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [onClose]);

  // Handle keyboard navigation
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "ArrowDown") {
        e.preventDefault();
        setSelectedIndex((prev) => Math.min(prev + 1, items.length - 1));
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        setSelectedIndex((prev) => Math.max(prev - 1, -1));
      } else if (e.key === "Enter" && selectedIndex >= 0) {
        e.preventDefault();
        const item = items[selectedIndex];
        if (item) {
          console.log("Dropdown: Selected via Enter", item);
          onSelect(item);
          onClose();
        }
      } else if (e.key === "Escape") {
        e.preventDefault();
        onClose();
      }
    };

    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [items, selectedIndex, onSelect, onClose]);

  const getIcon = (item: BreadcrumbItemType) => {
    const iconProps = { size: 14, className: "flex-shrink-0 text-secondary/70" };

    switch (item.type) {
      case "class": return <Braces {...iconProps} />;
      case "interface": return <Layers {...iconProps} />;
      case "enum": return <Hash {...iconProps} />;
      case "function": return <FunctionSquare {...iconProps} />;
      case "method": return <FunctionSquare {...iconProps} />;
      case "constructor": return <Star {...iconProps} />;
      case "variable": return <Variable {...iconProps} />;
      case "constant": return <Tag {...iconProps} />;
      case "property": return <Box {...iconProps} />;
      case "field": return <Box {...iconProps} />;
      case "module": return <Package {...iconProps} />;
      case "namespace": return <Layers {...iconProps} />;
      case "package": return <Package {...iconProps} />;
      case "struct": return <Braces {...iconProps} />;
      case "trait": return <Layers {...iconProps} />;
      case "object": return <Box {...iconProps} />;
      case "type": return <Type {...iconProps} />;
      case "component": return <Component {...iconProps} />;
      default: return <File {...iconProps} />;
    }
  };

  if (items.length === 0) return null;

  return (
    <div
      ref={dropdownRef}
      className="fixed min-w-[200px] max-w-[300px] max-h-[300px] bg-[#1e1e1e] border border-[#3a3d3e] rounded-md shadow-lg z-50 py-1 overflow-y-auto"
      style={{
        // ============================================================
        // FIX: clamp on BOTH ends (min 8px, max viewport-320). Before,
        // this only clamped the max side, so a `position` that came in
        // slightly negative (or a dropdown opened very close to the
        // top/left edge) could render partially off-screen. Same
        // clamping style as BreadcrumbPathPicker for consistency.
        // ============================================================
        left: Math.max(8, Math.min(position.x, window.innerWidth - 320)),
        top: Math.max(8, Math.min(position.y, window.innerHeight - 320)),
      }}
      tabIndex={0}
    >
      <div className="px-3 py-1 text-[10px] text-secondary/50 border-b border-[#2a2d2e]">
        Select symbol to navigate
      </div>
      {items.map((item, index) => (
        <button
          key={item.id}
          className={`flex items-center gap-2 w-full px-3 py-1.5 text-xs text-secondary hover:bg-[#2a2d2e] hover:text-primary transition-colors duration-150 ${
            index === selectedIndex ? "bg-[#094771] text-white" : ""
          }`}
          onClick={() => {
            console.log("Dropdown: Selected", item);
            onSelect(item);
            onClose();
          }}
          onMouseEnter={() => setSelectedIndex(index)}
        >
          {getIcon(item)}
          <span className="truncate flex-1 text-left">{item.label}</span>
          <span className="text-[9px] text-secondary/40 flex-shrink-0">
            {item.type}
          </span>
        </button>
      ))}
    </div>
  );
};

export default BreadcrumbDropdown;