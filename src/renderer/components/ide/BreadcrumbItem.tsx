// src/renderer/components/ide/BreadcrumbItem.tsx

import React, { useRef, useState } from "react";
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
  Image as ImageIcon,
  FileImage,
} from "lucide-react";
import { BreadcrumbItem as BreadcrumbItemType } from "../../modules/breadcrumb/types";

interface BreadcrumbItemProps {
  item: BreadcrumbItemType;
  isActive: boolean;
  isLast: boolean;
  onClick: (item: BreadcrumbItemType) => void;
  onDropdownClick?: (item: BreadcrumbItemType) => void;
  hasDropdown?: boolean;
  onPathSegmentClick?: (item: BreadcrumbItemType, anchorEl: HTMLElement) => void;
}

const BreadcrumbItem: React.FC<BreadcrumbItemProps> = ({
  item,
  isActive,
  isLast,
  onClick,
  onDropdownClick,
  hasDropdown = false,
  onPathSegmentClick,
}) => {
  const [isHovered, setIsHovered] = useState(false);
  const itemRef = useRef<HTMLDivElement>(null);

  const isPathSegment = item.type === "workspace" || item.type === "folder" || item.type === "file";

  // Check if it's an image file
  const isImageFile = (name: string) => {
    const imageExtensions = ['.png', '.jpg', '.jpeg', '.gif', '.webp', '.svg', '.bmp', '.ico', '.avif'];
    const ext = name.toLowerCase().substring(name.lastIndexOf('.'));
    return imageExtensions.includes(ext);
  };

  const getIcon = () => {
    const iconProps = {
      size: 14,
      className: `flex-shrink-0 ${isActive ? "text-primary" : "text-secondary/70"}`,
    };

    switch (item.type) {
      case "workspace":
        return <Package {...iconProps} />;
      case "folder":
        return <Folder {...iconProps} />;
      case "file":
        // Check if it's an image file
        if (isImageFile(item.label)) {
          return <FileImage {...iconProps} className={`flex-shrink-0 ${isActive ? "text-blue-400" : "text-blue-400/70"}`} />;
        }
        return <File {...iconProps} />;
      case "class":
        return <Braces {...iconProps} />;
      case "interface":
        return <Layers {...iconProps} />;
      case "enum":
        return <Hash {...iconProps} />;
      case "function":
        return <FunctionSquare {...iconProps} />;
      case "method":
        return <FunctionSquare {...iconProps} />;
      case "constructor":
        return <Star {...iconProps} />;
      case "variable":
        return <Variable {...iconProps} />;
      case "constant":
        return <Tag {...iconProps} />;
      case "property":
        return <Box {...iconProps} />;
      case "field":
        return <Box {...iconProps} />;
      case "module":
        return <Package {...iconProps} />;
      case "namespace":
        return <Layers {...iconProps} />;
      case "package":
        return <Package {...iconProps} />;
      case "struct":
        return <Braces {...iconProps} />;
      case "trait":
        return <Layers {...iconProps} />;
      case "object":
        return <Box {...iconProps} />;
      case "type":
        return <Type {...iconProps} />;
      case "component":
        return <Component {...iconProps} />;
      default:
        return <File {...iconProps} />;
    }
  };

  const handleClick = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    console.log("BreadcrumbItem: Clicked", item);

    if (isPathSegment && onPathSegmentClick && itemRef.current) {
      onPathSegmentClick(item, itemRef.current);
      return;
    }

    onClick(item);
  };

  const handleDropdownClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    e.preventDefault();
    console.log("BreadcrumbItem: Dropdown clicked", item);
    onDropdownClick?.(item);
  };

  const handleMouseEnter = () => {
    setIsHovered(true);
  };

  const handleMouseLeave = () => {
    setIsHovered(false);
  };

  const displayLabel = item.label.length > 30
    ? item.label.substring(0, 27) + "..."
    : item.label;

  return (
    <div
      ref={itemRef}
      data-item-id={item.id}
      className={`flex items-center gap-1 px-1.5 py-0.5 rounded cursor-pointer transition-all duration-150 group ${
        isActive
          ? "bg-primary/20 text-primary"
          : isHovered
          ? "bg-btn-hover text-primary"
          : "text-secondary hover:text-primary"
      }`}
      onMouseEnter={handleMouseEnter}
      onMouseLeave={handleMouseLeave}
      onClick={handleClick}
      title={item.label}
      role="button"
      tabIndex={0}
    >
      {getIcon()}
      <span className={`text-xs truncate max-w-[150px] ${isActive ? "font-medium" : ""}`}>
        {displayLabel}
      </span>

      {!isLast && (
        <ChevronRight
          size={12}
          className="text-secondary/30 group-hover:text-secondary/50 transition-colors ml-0.5"
        />
      )}

      {hasDropdown && item.children && item.children.length > 0 && (
        <button
          onClick={handleDropdownClick}
          className="ml-0.5 p-0.5 rounded hover:bg-btn-hover transition-colors opacity-0 group-hover:opacity-100"
          title="Show members"
        >
          <ChevronRight size={10} className="text-secondary/50 rotate-90" />
        </button>
      )}
    </div>
  );
};

export default BreadcrumbItem;