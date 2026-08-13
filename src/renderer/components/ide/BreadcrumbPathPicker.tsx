// src/renderer/components/ide/EditorManager/BreadcrumbPathPicker.tsx

import React, { useState, useRef, useEffect, useCallback } from "react";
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
    return <Folder size={15} className="flex-shrink-0 text-[#c09553]" />;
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
    return <FileText size={15} className="flex-shrink-0 text-secondary/60" />;
  }
  return <FileIcon size={15} className="flex-shrink-0 text-secondary/60" />;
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

  // Check if an entry is a folder
  const isFolder = (entry: PathPickerEntry) => entry.type === "folder";

  return (
    <div
      ref={pickerRef}
      className="fixed bg-[#1e1e1e] border border-[#3a3d3e] rounded-md shadow-2xl z-50 overflow-hidden"
      style={{
        left: clampedLeft,
        top: clampedTop,
        width: 300,
        maxHeight: 400,
        minHeight: 100,
      }}
    >
      {/* Breadcrumb header - shows current folder path */}
      {breadcrumbPath.length > 0 && (
        <div className="flex items-center gap-1 px-3 py-1.5 border-b border-[#2a2d2e] bg-[#252526]">
          <button
            onClick={handleGoUp}
            className="p-1 rounded hover:bg-[#2a2d2e] text-secondary/60 hover:text-primary transition-colors"
            title="Go up"
          >
            <ChevronRight size={14} className="rotate-180" />
          </button>
          <span className="text-[11px] text-secondary/70 truncate flex-1">
            {breadcrumbPath.join(" / ")}
          </span>
          <span className="text-[10px] text-secondary/40">
            {currentEntries.length} items
          </span>
        </div>
      )}

      {/* Loading state */}
      {isLoading && (
        <div className="flex items-center justify-center py-8">
          <div className="w-4 h-4 border-2 border-primary/30 border-t-primary rounded-full animate-spin" />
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
            <div className="px-3 py-4 text-xs text-secondary/40 text-center">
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
                    className={`flex items-center gap-2 w-full px-3 py-1.5 text-[13px] text-left transition-colors duration-100 ${
                      isSelected
                        ? "bg-[#04395e] text-white"
                        : isHighlighted
                        ? "bg-[#2a2d2e] text-primary"
                        : "text-secondary hover:bg-[#2a2d2e] hover:text-primary"
                    }`}
                    onClick={() => handleItemClick(entry)}
                    onMouseEnter={() => setSelectedIndex(index)}
                    title={entry.path}
                  >
                    {getEntryIcon(entry)}
                    <span className="truncate flex-1">{entry.name}</span>
                    {entry.hasGitChange && (
                      <span className="w-1.5 h-1.5 rounded-full bg-secondary/50 flex-shrink-0" />
                    )}
                    {entry.type === "folder" && (
                      <ChevronRight size={13} className="text-secondary/40 flex-shrink-0" />
                    )}
                  </button>
                );
              })
          )}
        </div>
      )}

      {/* Footer with item count */}
      {!isLoading && currentEntries.length > 0 && (
        <div className="px-3 py-1 border-t border-[#2a2d2e] text-[10px] text-secondary/40 flex justify-between">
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
};

export default BreadcrumbPathPicker;