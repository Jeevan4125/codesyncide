import React, { useState, useRef, useEffect, useCallback } from "react";
import { createPortal } from "react-dom";
import { ChevronRight, Folder, File as FileIcon, FileJson, FileCode, FileText, FileImage } from "lucide-react";

// A single filesystem entry shown in the picker (folder or file)
export interface PathPickerEntry {
  id: string;
  name: string;
  path: string;
  type: "file" | "folder";
  hasGitChange?: boolean;
}

interface BreadcrumbPathPickerProps {
  entries: PathPickerEntry[];
  currentPath: string;
  position: { x: number; y: number };
  onSelectFile: (entry: PathPickerEntry) => void;
  onSelectFolder: (entry: PathPickerEntry) => void;
  onClose: () => void;
  getChildren: (folderPath: string) => Promise<PathPickerEntry[]> | PathPickerEntry[];
}

const getEntryIcon = (entry: PathPickerEntry) => {
  if (entry.type === "folder") {
    return (
      <Folder
        size={15}
        className="flex-shrink-0"
        style={{ color: "var(--vsc-folder-closed, #c09553)" }}
      />
    );
  }

  const ext = entry.name.split(".").pop()?.toLowerCase() || "";
  const imageExtensions = ['png', 'jpg', 'jpeg', 'gif', 'webp', 'svg', 'bmp', 'ico', 'avif'];

  // Check if it's an image file
  if (imageExtensions.includes(ext)) {
    return <FileImage size={15} className="flex-shrink-0 text-blue-400" />;
  }

  if (["json"].includes(ext)) {
    return <FileJson size={15} className="flex-shrink-0 text-yellow-500" />;
  }
  if (["ts", "tsx", "js", "jsx"].includes(ext)) {
    return <FileCode size={15} className="flex-shrink-0 text-blue-400" />;
  }
  if (["md", "txt"].includes(ext)) {
    return (
      <FileText
        size={15}
        className="flex-shrink-0"
        style={{ color: "var(--vsc-description-foreground)" }}
      />
    );
  }
  return (
    <FileIcon
      size={15}
      className="flex-shrink-0"
      style={{ color: "var(--vsc-description-foreground)" }}
    />
  );
};

const BreadcrumbPathPicker: React.FC<BreadcrumbPathPickerProps> = ({
  entries,
  currentPath,
  position,
  onSelectFile,
  onSelectFolder,
  onClose,
  getChildren,
}) => {
  const [currentEntries, setCurrentEntries] = useState<PathPickerEntry[]>(entries);
  const [selectedIndex, setSelectedIndex] = useState<number>(-1);
  const [isLoading, setIsLoading] = useState(false);
  const [breadcrumbPath, setBreadcrumbPath] = useState<string[]>([]);
  const pickerRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  // Update entries when props change
  useEffect(() => {
    setCurrentEntries(entries);
    setSelectedIndex(-1);
  }, [entries]);

  // Set initial breadcrumb path from currentPath
  useEffect(() => {
    if (currentPath) {
      const parts = currentPath.split("/").filter(Boolean);
      setBreadcrumbPath(parts);
    } else {
      setBreadcrumbPath([]);
    }
  }, [currentPath]);

  // Click outside to close
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (pickerRef.current && !pickerRef.current.contains(e.target as Node)) {
        onClose();
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [onClose]);

  // Keyboard navigation
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
        return;
      }

      if (e.key === "ArrowDown") {
        e.preventDefault();
        setSelectedIndex((prev) => Math.min(prev + 1, currentEntries.length - 1));
        scrollToSelected();
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        setSelectedIndex((prev) => Math.max(prev - 1, 0));
        scrollToSelected();
      } else if (e.key === "Enter" || e.key === "ArrowRight") {
        e.preventDefault();
        const entry = currentEntries[selectedIndex];
        if (entry) {
          if (entry.type === "folder") {
            handleFolderClick(entry);
          } else {
            onSelectFile(entry);
          }
        }
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        // Go back to parent
        if (breadcrumbPath.length > 0) {
          const parentPath = breadcrumbPath.slice(0, -1).join("/");
          const parentEntries = getChildren(parentPath);
          if (Array.isArray(parentEntries)) {
            setCurrentEntries(parentEntries);
            setBreadcrumbPath(breadcrumbPath.slice(0, -1));
            setSelectedIndex(-1);
          }
        }
      }
    };

    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [currentEntries, selectedIndex, breadcrumbPath, onClose, onSelectFile]);

  const scrollToSelected = () => {
    if (listRef.current && selectedIndex >= 0) {
      const items = listRef.current.querySelectorAll("button");
      if (items[selectedIndex]) {
        items[selectedIndex].scrollIntoView({ block: "nearest" });
      }
    }
  };

  const handleFolderClick = useCallback(
    async (entry: PathPickerEntry) => {
      if (isLoading) return;
      setIsLoading(true);
      try {
        const children = await getChildren(entry.path);
        setCurrentEntries(children);
        setBreadcrumbPath([...breadcrumbPath, entry.name]);
        setSelectedIndex(-1);
      } catch (error) {
        console.error("Failed to load folder contents:", error);
      } finally {
        setIsLoading(false);
      }
    },
    [getChildren, breadcrumbPath, isLoading]
  );

  const handleItemClick = useCallback(
    (entry: PathPickerEntry) => {
      if (entry.type === "folder") {
        handleFolderClick(entry);
      } else {
        onSelectFile(entry);
      }
    },
    [handleFolderClick, onSelectFile]
  );

  // Go up one level
  const handleGoUp = useCallback(() => {
    if (breadcrumbPath.length > 0) {
      const parentPath = breadcrumbPath.slice(0, -1).join("/");
      const parentEntries = getChildren(parentPath);
      if (Array.isArray(parentEntries)) {
        setCurrentEntries(parentEntries);
        setBreadcrumbPath(breadcrumbPath.slice(0, -1));
        setSelectedIndex(-1);
      }
    }
  }, [breadcrumbPath, getChildren]);

  // Clamp position to viewport
  const clampedLeft = Math.max(8, Math.min(position.x, window.innerWidth - 320));
  const clampedTop = Math.max(8, Math.min(position.y, window.innerHeight - 400));

  const content = (
    <div
      ref={pickerRef}
      className="fixed rounded-md shadow-2xl z-50 overflow-hidden"
      style={{
        left: clampedLeft,
        top: clampedTop,
        width: 300,
        maxHeight: 400,
        minHeight: 100,
        backgroundColor: "var(--vsc-menu-background, var(--vsc-side-bar-background))",
        border: "1px solid var(--vsc-side-bar-border)",
        color: "var(--vsc-foreground)",
      }}
    >
      {/* Breadcrumb header - shows current folder path */}
      {breadcrumbPath.length > 0 && (
        <div
          className="flex items-center gap-1 px-3 py-1.5"
          style={{
            borderBottom: "1px solid var(--vsc-side-bar-border)",
            backgroundColor: "var(--vsc-side-bar-section-header-background)",
          }}
        >
          <button
            onClick={handleGoUp}
            className="p-1 rounded transition-colors"
            style={{ color: "var(--vsc-description-foreground)" }}
            onMouseEnter={(e) => {
              e.currentTarget.style.backgroundColor = "var(--vsc-quick-input-list-focus-background)";
              e.currentTarget.style.color = "var(--vsc-foreground)";
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.backgroundColor = "transparent";
              e.currentTarget.style.color = "var(--vsc-description-foreground)";
            }}
            title="Go up"
          >
            <ChevronRight size={14} className="rotate-180" />
          </button>
          <span
            className="text-[11px] truncate flex-1"
            style={{ color: "var(--vsc-description-foreground)" }}
          >
            {breadcrumbPath.join(" / ")}
          </span>
          <span
            className="text-[10px]"
            style={{ color: "var(--vsc-description-foreground)", opacity: 0.6 }}
          >
            {currentEntries.length} items
          </span>
        </div>
      )}

      {/* Loading state */}
      {isLoading && (
        <div className="flex items-center justify-center py-8">
          <div
            className="w-4 h-4 rounded-full animate-spin"
            style={{
              border: "2px solid var(--vsc-accent-color)",
              borderTopColor: "transparent",
              opacity: 0.6,
            }}
          />
        </div>
      )}

      {/* File/Folder list - single column like VS Code file explorer */}
      {!isLoading && (
        <div
          ref={listRef}
          className="overflow-y-auto max-h-[340px]"
          style={{ scrollbarWidth: "thin" }}
        >
          {currentEntries.length === 0 ? (
            <div
              className="px-3 py-4 text-xs text-center"
              style={{ color: "var(--vsc-description-foreground)", opacity: 0.6 }}
            >
              Empty folder
            </div>
          ) : (
            // Sort: folders first, then files, alphabetically
            [...currentEntries]
              .sort((a, b) => {
                if (a.type === "folder" && b.type !== "folder") return -1;
                if (a.type !== "folder" && b.type === "folder") return 1;
                return a.name.localeCompare(b.name);
              })
              .map((entry, index) => {
                const isSelected = index === selectedIndex;
                const isHighlighted = entry.path === currentPath && entry.type === "file";

                return (
                  <button
                    key={entry.id}
                    className="flex items-center gap-2 w-full px-3 py-1.5 text-[13px] text-left transition-colors duration-100"
                    style={{
                      backgroundColor: isSelected
                        ? "var(--vsc-menu-selection-background)"
                        : isHighlighted
                        ? "var(--vsc-quick-input-list-focus-background)"
                        : "transparent",
                      color: isSelected
                        ? "var(--vsc-menu-selection-foreground)"
                        : isHighlighted
                        ? "var(--vsc-foreground)"
                        : "var(--vsc-description-foreground)",
                    }}
                    onClick={() => handleItemClick(entry)}
                    onMouseEnter={(e) => {
                      setSelectedIndex(index);
                      if (!isSelected) {
                        e.currentTarget.style.backgroundColor = "var(--vsc-quick-input-list-focus-background)";
                        e.currentTarget.style.color = "var(--vsc-foreground)";
                      }
                    }}
                    onMouseLeave={(e) => {
                      if (index !== selectedIndex) {
                        e.currentTarget.style.backgroundColor = isHighlighted
                          ? "var(--vsc-quick-input-list-focus-background)"
                          : "transparent";
                        e.currentTarget.style.color = isHighlighted
                          ? "var(--vsc-foreground)"
                          : "var(--vsc-description-foreground)";
                      }
                    }}
                    title={entry.path}
                  >
                    {getEntryIcon(entry)}
                    <span className="truncate flex-1">{entry.name}</span>
                    {entry.hasGitChange && (
                      <span
                        className="w-1.5 h-1.5 rounded-full flex-shrink-0"
                        style={{ backgroundColor: "var(--vsc-description-foreground)", opacity: 0.6 }}
                      />
                    )}
                    {entry.type === "folder" && (
                      <ChevronRight
                        size={13}
                        className="flex-shrink-0"
                        style={{ color: "var(--vsc-description-foreground)", opacity: 0.5 }}
                      />
                    )}
                  </button>
                );
              })
          )}
        </div>
      )}

      {/* Footer with item count */}
      {!isLoading && currentEntries.length > 0 && (
        <div
          className="px-3 py-1 text-[10px] flex justify-between"
          style={{
            borderTop: "1px solid var(--vsc-side-bar-border)",
            color: "var(--vsc-description-foreground)",
            opacity: 0.6,
          }}
        >
          <span>
            {currentEntries.filter((e) => e.type === "folder").length} folders
          </span>
          <span>
            {currentEntries.filter((e) => e.type === "file").length} files
          </span>
        </div>
      )}
    </div>
  );

  // ============================================================
  // FIX: portal straight into document.body. If any ancestor in the
  // app's component tree has a CSS `transform` on it (very common in
  // Electron shells with a custom title bar or GPU-accelerated
  // panels), that ancestor becomes the containing block for
  // `position: fixed` descendants per the CSS spec — so even correct
  // clientX/clientY-based coordinates render in the wrong spot,
  // offset by wherever that transformed ancestor sits. Rendering into
  // document.body via a portal escapes that entirely: this element is
  // now a direct child of <body>, so `position: fixed` is guaranteed
  // to be relative to the real viewport, matching where the user
  // actually clicked.
  // ============================================================
  return createPortal(content, document.body);
};

export default BreadcrumbPathPicker;