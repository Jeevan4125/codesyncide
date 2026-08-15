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
  // ============================================================
  // FIX: onDropdownClick now receives the anchor DOMRect directly
  // (the bounding box of whichever element was actually clicked),
  // instead of the parent having to go re-find the element later via
  // document.querySelector('[data-item-id=...]'). That query was
  // unreliable (same data-item-id exists on two nested elements, and
  // it silently fell back to screen-center when it didn't match),
  // which is why the dropdown/picker was opening in the middle of the
  // screen instead of right where you clicked.
  // ============================================================
  onDropdownClick?: (item: BreadcrumbItemType, anchorRect: DOMRect, clickPoint: { x: number; y: number }) => void;
  hasDropdown?: boolean;
  onPathSegmentClick?: (item: BreadcrumbItemType, anchorEl: HTMLElement, clickPoint: { x: number; y: number }) => void;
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

  // ============================================================
  // FIX: clicking a breadcrumb segment that has sibling/child entries
  // to pick from now opens the dropdown right there (anchored to this
  // item's own rect) — matching real VS Code, where clicking ANY
  // breadcrumb segment (not just a hidden hover-only caret) opens its
  // picker. Path segments (workspace/folder/file) keep going through
  // onPathSegmentClick, which already opens BreadcrumbPathPicker
  // anchored correctly. Only when there's genuinely nothing to pick
  // from do we fall back to the plain "navigate" click.
  // ============================================================
  const handleClick = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();

    // ============================================================
    // FIX: also capture the raw click coordinates (clientX/clientY)
    // and pass them along as `clickPoint`. This survives even if
    // getBoundingClientRect() on the element ends up disagreeing with
    // where the user actually clicked (e.g. due to a custom title bar,
    // a scaled/transformed ancestor, or virtualization) — the click
    // event's own coordinates are always exactly where the cursor was.
    // ============================================================
    const clickPoint = { x: e.clientX, y: e.clientY };

    if (isPathSegment && onPathSegmentClick && itemRef.current) {
      onPathSegmentClick(item, itemRef.current, clickPoint);
      return;
    }

    if (!isPathSegment && hasDropdown && onDropdownClick && itemRef.current) {
      onDropdownClick(item, itemRef.current.getBoundingClientRect(), clickPoint);
      return;
    }

    onClick(item);
  };

  const handleDropdownClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    e.preventDefault();
    // Anchor to the caret button itself if present, otherwise the item.
    const anchorEl = (e.currentTarget as HTMLElement) || itemRef.current;
    const clickPoint = { x: e.clientX, y: e.clientY };
    if (anchorEl) {
      onDropdownClick?.(item, anchorEl.getBoundingClientRect(), clickPoint);
    }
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