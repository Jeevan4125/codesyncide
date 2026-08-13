// src/renderer/ide/GoTo/GoToFileModal.tsx

import React, { useState, useEffect, useRef } from 'react';
import { X, Search, File, Folder, ChevronRight } from 'lucide-react';

interface FileItem {
  id: string;
  name: string;
  path: string;
  type: 'file' | 'folder';
}

interface GoToFileModalProps {
  isOpen: boolean;
  onClose: () => void;
  files: FileItem[];
  onFileSelect: (fileId: string) => void;
}

const GoToFileModal: React.FC<GoToFileModalProps> = ({ isOpen, onClose, files, onFileSelect }) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [filteredFiles, setFilteredFiles] = useState<FileItem[]>([]);
  const [selectedIndex, setSelectedIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (isOpen) {
      setTimeout(() => {
        inputRef.current?.focus();
        inputRef.current?.select();
      }, 100);
      setSearchQuery('');
      setSelectedIndex(0);
    }
  }, [isOpen]);

  useEffect(() => {
    if (!searchQuery.trim()) {
      // Show all files when no search query
      setFilteredFiles(files.filter((f) => f.type === 'file'));
    } else {
      const query = searchQuery.toLowerCase();
      const filtered = files.filter((file) => {
        const nameMatch = file.name.toLowerCase().includes(query);
        const pathMatch = file.path.toLowerCase().includes(query);
        return nameMatch || pathMatch;
      });
      // Sort: exact matches first, then by name
      filtered.sort((a, b) => {
        const aExact = a.name.toLowerCase() === query;
        const bExact = b.name.toLowerCase() === query;
        if (aExact && !bExact) return -1;
        if (!aExact && bExact) return 1;
        return a.name.localeCompare(b.name);
      });
      setFilteredFiles(filtered);
    }
    setSelectedIndex(0);
  }, [searchQuery, files]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (!isOpen) return;

      switch (e.key) {
        case 'ArrowDown':
          e.preventDefault();
          setSelectedIndex((prev) => (prev < filteredFiles.length - 1 ? prev + 1 : prev));
          break;
        case 'ArrowUp':
          e.preventDefault();
          setSelectedIndex((prev) => (prev > 0 ? prev - 1 : 0));
          break;
        case 'Enter':
          e.preventDefault();
          if (filteredFiles[selectedIndex]) {
            onFileSelect(filteredFiles[selectedIndex].id);
            onClose();
          }
          break;
        case 'Escape':
          e.preventDefault();
          onClose();
          break;
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, filteredFiles, selectedIndex, onFileSelect, onClose]);

  // Scroll selected item into view
  useEffect(() => {
    if (listRef.current && selectedIndex >= 0) {
      const selectedElement = listRef.current.children[selectedIndex] as HTMLElement;
      if (selectedElement) {
        selectedElement.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      }
    }
  }, [selectedIndex]);

  if (!isOpen) return null;

  const getFileIcon = (file: FileItem) => {
    if (file.type === 'folder') return <Folder size={16} className="text-yellow-500" />;
    // Get file extension
    const ext = file.name.split('.').pop()?.toLowerCase();
    switch (ext) {
      case 'ts':
      case 'tsx':
        return <File size={16} className="text-blue-400" />;
      case 'js':
      case 'jsx':
        return <File size={16} className="text-yellow-400" />;
      case 'css':
        return <File size={16} className="text-purple-400" />;
      case 'html':
        return <File size={16} className="text-orange-400" />;
      case 'json':
        return <File size={16} className="text-green-400" />;
      case 'md':
        return <File size={16} className="text-gray-400" />;
      case 'py':
        return <File size={16} className="text-blue-500" />;
      case 'go':
        return <File size={16} className="text-cyan-400" />;
      case 'rs':
        return <File size={16} className="text-orange-500" />;
      default:
        return <File size={16} className="text-secondary" />;
    }
  };

  const getFileTypeLabel = (file: FileItem) => {
    if (file.type === 'folder') return 'Folder';
    const ext = file.name.split('.').pop()?.toUpperCase();
    return ext || 'File';
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center pt-[15vh] bg-black/50 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="bg-card border border-border rounded-lg shadow-2xl w-[600px] max-h-[60vh] overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center gap-2 px-4 py-3 border-b border-border bg-topbar">
          <Search size={18} className="text-secondary flex-shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search files by name..."
            className="flex-1 bg-transparent text-sm text-primary outline-none placeholder-secondary/50"
            spellCheck={false}
            autoComplete="off"
          />
          <div className="flex items-center gap-2">
            <span className="text-[10px] text-secondary/50 px-2 py-1 bg-btn rounded font-mono">
              ESC
            </span>
            <button onClick={onClose} className="p-1 rounded hover:bg-btn-hover transition-colors">
              <X size={16} className="text-secondary" />
            </button>
          </div>
        </div>

        {/* File List */}
        <div ref={listRef} className="overflow-y-auto max-h-[40vh] p-1">
          {filteredFiles.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-8 text-secondary/50">
              <Search size={32} className="mb-2 opacity-30" />
              <p className="text-sm">No files found</p>
              {searchQuery && <p className="text-xs mt-1">Try adjusting your search</p>}
            </div>
          ) : (
            filteredFiles.map((file, index) => (
              <button
                key={file.id}
                onClick={() => {
                  onFileSelect(file.id);
                  onClose();
                }}
                className={`w-full flex items-center gap-3 px-3 py-2 rounded-lg transition-colors ${
                  index === selectedIndex
                    ? 'bg-primary/20 text-primary'
                    : 'hover:bg-btn-hover text-secondary hover:text-primary'
                }`}
              >
                <span className="flex-shrink-0">{getFileIcon(file)}</span>
                <div className="flex-1 text-left min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="text-sm truncate">{file.name}</span>
                    <span className="text-[10px] text-secondary/50 flex-shrink-0 px-1.5 py-0.5 bg-btn rounded">
                      {getFileTypeLabel(file)}
                    </span>
                  </div>
                  <div className="text-[10px] text-secondary/40 truncate">{file.path}</div>
                </div>
                {file.type === 'folder' && (
                  <ChevronRight size={14} className="text-secondary/30 flex-shrink-0" />
                )}
                {index === selectedIndex && (
                  <span className="text-[10px] text-primary/60 flex-shrink-0 font-medium">
                    ↵ Open
                  </span>
                )}
              </button>
            ))
          )}
        </div>

        {/* Footer */}
        <div className="px-4 py-2 border-t border-border flex items-center justify-between text-[10px] text-secondary/50 bg-topbar/50">
          <div className="flex items-center gap-3">
            <span>↑↓ Navigate</span>
            <span>↵ Open</span>
            <span>Esc Close</span>
          </div>
          <div className="flex items-center gap-3">
            {searchQuery && filteredFiles.length > 0 && (
              <span>
                {filteredFiles.length} result{filteredFiles.length !== 1 ? 's' : ''}
              </span>
            )}
            {!searchQuery && (
              <span>
                {filteredFiles.length} file{filteredFiles.length !== 1 ? 's' : ''}
              </span>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default GoToFileModal;
