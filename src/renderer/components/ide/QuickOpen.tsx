// src/renderer/components/ide/QuickOpen.tsx

import React, { useState, useRef, useEffect, useCallback, useMemo } from 'react';
import {
  Search,
  X,
  File,
  Folder,
  Code,
  GitBranch,
  Clock,
  Command,
  ArrowUp,
  ArrowDown,
} from 'lucide-react';

interface QuickOpenResult {
  id: string;
  label: string;
  description?: string;
  detail?: string;
  icon?: React.ReactNode;
  type?: 'file' | 'folder' | 'symbol' | 'command' | 'recent' | 'line';
  action?: () => void;
  score?: number;
}

interface QuickOpenProps {
  isOpen: boolean;
  onClose: () => void;
  onOpenFile?: (filePath: string) => void;
  onGoToSymbol?: (symbol: string) => void;
  onGoToLine?: (line: number) => void;
  onRunCommand?: (command: string) => void;
  onOpenSearch?: () => void; // Add this for search functionality
  files?: Array<{ id: string; name: string; path: string; type: 'file' | 'folder' }>;
  recentFiles?: Array<{ id: string; name: string; path: string }>;
  symbols?: Array<{ name: string; type: string; file: string }>;
  commands?: Array<{ label: string; shortcut?: string; action?: () => void }>;
}

const QuickOpen: React.FC<QuickOpenProps> = ({
  isOpen,
  onClose,
  onOpenFile,
  onGoToSymbol,
  onGoToLine,
  onRunCommand,
  onOpenSearch,
  files = [],
  recentFiles = [],
  symbols = [],
  commands = [],
}) => {
  const [query, setQuery] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(-1);
  const [results, setResults] = useState<QuickOpenResult[]>([]);
  const [mode, setMode] = useState<'file' | 'symbol' | 'command' | 'line' | 'recent'>('file');
  const [showRecent, setShowRecent] = useState(true);

  const inputRef = useRef<HTMLInputElement>(null);
  const resultsRef = useRef<HTMLDivElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  // Focus input when opened
  useEffect(() => {
    if (isOpen) {
      setTimeout(() => inputRef.current?.focus(), 50);
      setQuery('');
      setSelectedIndex(-1);
      setShowRecent(true);
    }
  }, [isOpen]);

  // Close on Escape
  useEffect(() => {
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isOpen) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleEscape);
    return () => window.removeEventListener('keydown', handleEscape);
  }, [isOpen, onClose]);

  // Handle click outside
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        onClose();
      }
    };
    if (isOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [isOpen, onClose]);

  // Parse query to determine mode
  const parseQuery = useCallback((value: string) => {
    const trimmed = value.trim();

    if (trimmed.startsWith('>')) {
      return { mode: 'command' as const, query: trimmed.substring(1).trim() };
    }

    if (trimmed.startsWith('@')) {
      return { mode: 'symbol' as const, query: trimmed.substring(1).trim() };
    }

    if (trimmed.startsWith(':')) {
      const num = parseInt(trimmed.substring(1), 10);
      if (!isNaN(num)) {
        return { mode: 'line' as const, query: trimmed.substring(1), line: num };
      }
    }

    return { mode: 'file' as const, query: trimmed };
  }, []);

  // Search files
  const searchFiles = useCallback(
    (searchQuery: string): QuickOpenResult[] => {
      if (!searchQuery || searchQuery.length < 1) return [];

      const lowerQuery = searchQuery.toLowerCase();
      const results: QuickOpenResult[] = [];

      files.forEach((file) => {
        const nameMatch = file.name.toLowerCase().includes(lowerQuery);
        const pathMatch = file.path.toLowerCase().includes(lowerQuery);

        if (nameMatch || pathMatch) {
          let score = 0;
          if (file.name.toLowerCase() === lowerQuery) score = 100;
          else if (file.name.toLowerCase().startsWith(lowerQuery)) score = 80;
          else if (nameMatch) score = 60;
          else if (pathMatch) score = 40;

          const ext = file.name.split('.').pop()?.toLowerCase() || '';
          let icon = <File size={14} className="text-blue-400" />;

          if (file.type === 'folder') {
            icon = <Folder size={14} className="text-yellow-400" />;
          } else if (['ts', 'tsx', 'js', 'jsx'].includes(ext)) {
            icon = <File size={14} className="text-yellow-400" />;
          } else if (['json'].includes(ext)) {
            icon = <File size={14} className="text-green-400" />;
          } else if (['css', 'scss', 'less'].includes(ext)) {
            icon = <File size={14} className="text-blue-400" />;
          } else if (['html', 'htm'].includes(ext)) {
            icon = <File size={14} className="text-orange-400" />;
          } else if (['md'].includes(ext)) {
            icon = <File size={14} className="text-purple-400" />;
          }

          results.push({
            id: `file-${file.id}`,
            label: file.name,
            description: file.path,
            icon: icon,
            type: file.type === 'folder' ? 'folder' : 'file',
            score,
            action: () => onOpenFile?.(file.path),
          });
        }
      });

      return results.sort((a, b) => (b.score || 0) - (a.score || 0)).slice(0, 30);
    },
    [files, onOpenFile]
  );

  // Search symbols
  const searchSymbols = useCallback(
    (searchQuery: string): QuickOpenResult[] => {
      if (!searchQuery || searchQuery.length < 1) return [];

      const lowerQuery = searchQuery.toLowerCase();
      const results: QuickOpenResult[] = [];

      const allSymbols =
        symbols.length > 0
          ? symbols
          : [
              { name: 'IDEWorkspace', type: 'component', file: 'ide/IDEWorkspace.tsx' },
              { name: 'MenuBar', type: 'component', file: 'ide/MenuBar.tsx' },
              { name: 'EditorPanel', type: 'component', file: 'ide/EditorPanel.tsx' },
              { name: 'Sidebar', type: 'component', file: 'ide/Sidebar.tsx' },
              { name: 'FileExplorer', type: 'component', file: 'ide/FileExplorer.tsx' },
              { name: 'handleSaveFile', type: 'function', file: 'ide/IDEWorkspace.tsx' },
              { name: 'handleContentChange', type: 'function', file: 'ide/IDEWorkspace.tsx' },
              { name: 'handleFileSelect', type: 'function', file: 'ide/IDEWorkspace.tsx' },
              { name: 'renderFileTree', type: 'function', file: 'ide/FileExplorer.tsx' },
              { name: 'toggleFolder', type: 'function', file: 'ide/FileExplorer.tsx' },
            ];

      allSymbols.forEach((sym) => {
        if (
          sym.name.toLowerCase().includes(lowerQuery) ||
          sym.file.toLowerCase().includes(lowerQuery)
        ) {
          results.push({
            id: `sym-${sym.name}-${sym.file}`,
            label: sym.name,
            description: sym.file,
            detail: sym.type,
            icon: <Code size={14} className="text-purple-400" />,
            type: 'symbol',
            action: () => onGoToSymbol?.(sym.name),
          });
        }
      });

      return results.slice(0, 30);
    },
    [symbols, onGoToSymbol]
  );

  // Search commands
  const searchCommands = useCallback(
    (searchQuery: string): QuickOpenResult[] => {
      if (!searchQuery || searchQuery.length < 1) return [];

      const lowerQuery = searchQuery.toLowerCase();
      const results: QuickOpenResult[] = [];

      const allCommands =
        commands.length > 0
          ? commands
          : [
              { label: 'Save File', shortcut: 'Ctrl+S' },
              { label: 'Save All', shortcut: 'Ctrl+K S' },
              { label: 'Toggle Sidebar', shortcut: 'Ctrl+B' },
              { label: 'Toggle Terminal', shortcut: 'Ctrl+`' },
              { label: 'Toggle AI Assistant', shortcut: 'Ctrl+Shift+A' },
              { label: 'Go to File', shortcut: 'Ctrl+P' },
              { label: 'Go to Symbol', shortcut: 'Ctrl+Shift+O' },
              { label: 'Go to Line', shortcut: 'Ctrl+G' },
              { label: 'Run Code', shortcut: 'F5' },
              { label: 'Format Document', shortcut: 'Shift+Alt+F' },
              { label: 'Format Selection', shortcut: 'Ctrl+K Ctrl+F' },
              { label: 'Toggle Breakpoint', shortcut: 'F9' },
              { label: 'Step Over', shortcut: 'F10' },
              { label: 'Step Into', shortcut: 'F11' },
              { label: 'Step Out', shortcut: 'Shift+F11' },
              { label: 'Search', shortcut: 'Ctrl+Shift+F', action: () => onOpenSearch?.() }, // Add Search command
            ];

      allCommands.forEach((cmd) => {
        if (
          cmd.label.toLowerCase().includes(lowerQuery) ||
          cmd.shortcut?.toLowerCase().includes(lowerQuery)
        ) {
          results.push({
            id: `cmd-${cmd.label}-${cmd.shortcut || ''}`,
            label: cmd.label,
            description: cmd.shortcut || 'Command',
            icon: <Command size={14} className="text-green-400" />,
            type: 'command',
            action: () => {
              if (cmd.label === 'Search') {
                onOpenSearch?.();
              } else {
                onRunCommand?.(cmd.label);
              }
            },
          });
        }
      });

      return results.slice(0, 30);
    },
    [commands, onRunCommand, onOpenSearch]
  );

  // Get recent files
  const getRecentFiles = useCallback((): QuickOpenResult[] => {
    const recent =
      recentFiles.length > 0
        ? recentFiles
        : files.slice(0, 5).map((f) => ({
            id: f.id,
            name: f.name,
            path: f.path,
          }));

    return recent.map((file, index) => ({
      id: `recent-${file.id || file.path || index}`,
      label: file.name || file.path.split('/').pop() || 'Untitled',
      description: file.path || '',
      icon: <Clock size={14} className="text-gray-400" />,
      type: 'recent',
      action: () => onOpenFile?.(file.path),
    }));
  }, [recentFiles, files, onOpenFile]);

  // Update results when query changes
  useEffect(() => {
    if (!isOpen) return;

    const parsed = parseQuery(query);
    setMode(parsed.mode);

    let searchResults: QuickOpenResult[] = [];
    let hasResults = false;

    if (!query.trim()) {
      const recent = getRecentFiles();
      if (recent.length > 0) {
        searchResults = [
          {
            id: 'recent-header',
            label: 'Recent Files',
            icon: <Clock size={12} className="text-gray-500" />,
            type: 'recent',
            description: 'Recently opened files',
          } as QuickOpenResult,
          ...recent,
        ];
        hasResults = true;
      }
      setResults(searchResults);
      setSelectedIndex(searchResults.length > 0 ? 0 : -1);
      setShowRecent(true);
      return;
    }

    setShowRecent(false);

    switch (parsed.mode) {
      case 'line': {
        const lineNum = parseInt(parsed.query, 10);
        if (!isNaN(lineNum)) {
          searchResults = [
            {
              id: 'line-go',
              label: `Go to line ${lineNum}`,
              description: 'Press Enter to navigate',
              detail: 'Line Navigation',
              icon: <ArrowDown size={14} className="text-blue-400" />,
              type: 'line',
              action: () => onGoToLine?.(lineNum),
            },
          ];
          hasResults = true;
        }
        break;
      }
      case 'symbol': {
        const symbolResults = searchSymbols(parsed.query);
        if (symbolResults.length > 0) {
          searchResults = [
            {
              id: 'symbol-header',
              label: 'Symbols',
              icon: <Code size={12} className="text-purple-500" />,
              type: 'symbol',
              description: 'Searching symbols...',
            } as QuickOpenResult,
            ...symbolResults,
          ];
          hasResults = true;
        }
        break;
      }
      case 'command': {
        const commandResults = searchCommands(parsed.query);
        if (commandResults.length > 0) {
          searchResults = [
            {
              id: 'command-header',
              label: 'Commands',
              icon: <Command size={12} className="text-green-500" />,
              type: 'command',
              description: 'Running commands...',
            } as QuickOpenResult,
            ...commandResults,
          ];
          hasResults = true;
        }
        break;
      }
      default: {
        const fileResults = searchFiles(query);
        if (fileResults.length > 0) {
          searchResults = [
            {
              id: 'file-header',
              label: 'Files',
              icon: <File size={12} className="text-blue-500" />,
              type: 'file',
              description: 'Searching files...',
            } as QuickOpenResult,
            ...fileResults,
          ];
          hasResults = true;
        }
        break;
      }
    }

    if (!hasResults) {
      searchResults = [
        {
          id: 'no-results',
          label: 'No results found',
          description: 'Try a different search term',
          icon: <Search size={14} className="text-gray-500" />,
          type: 'file',
        },
      ];
    }

    setResults(searchResults);
    setSelectedIndex(searchResults.length > 0 ? 0 : -1);
  }, [
    query,
    isOpen,
    parseQuery,
    searchFiles,
    searchSymbols,
    searchCommands,
    getRecentFiles,
    onGoToLine,
  ]);

  // Scroll selected item into view
  useEffect(() => {
    if (selectedIndex >= 0 && resultsRef.current) {
      const items = resultsRef.current.querySelectorAll('.quick-open-item');
      if (items[selectedIndex]) {
        items[selectedIndex].scrollIntoView({ block: 'nearest' });
      }
    }
  }, [selectedIndex]);

  // Handle keyboard navigation
  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setSelectedIndex((prev) => {
        const max = results.length - 1;
        return prev < max ? prev + 1 : prev;
      });
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setSelectedIndex((prev) => (prev > 0 ? prev - 1 : 0));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (selectedIndex >= 0 && selectedIndex < results.length) {
        const result = results[selectedIndex];
        if (
          result.action &&
          result.id !== 'recent-header' &&
          result.id !== 'file-header' &&
          result.id !== 'symbol-header' &&
          result.id !== 'command-header' &&
          result.id !== 'no-results'
        ) {
          result.action();
          onClose();
        }
      }
    } else if (e.key === 'Tab') {
      e.preventDefault();
      setSelectedIndex((prev) => {
        const max = results.length - 1;
        return prev < max ? prev + 1 : 0;
      });
    }
  };

  // Get placeholder text
  const getPlaceholder = () => {
    if (mode === 'line') return 'Enter line number...';
    if (mode === 'symbol') return 'Search symbols...';
    if (mode === 'command') return 'Search commands...';
    return 'Search files by name (append : for line, @ for symbol, > for command)';
  };

  // Get mode indicator
  const getModeIndicator = () => {
    if (mode === 'line') return 'Go to line';
    if (mode === 'symbol') return 'Symbols';
    if (mode === 'command') return 'Commands';
    return 'Files';
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center pt-[12vh] bg-black/40 backdrop-blur-sm">
      <div
        ref={containerRef}
        className="w-full max-w-2xl mx-4 bg-sidebar border border-border rounded-lg shadow-2xl overflow-hidden animate-in slide-in-from-top-4 duration-200"
      >
        {/* Header with search input - smaller padding */}
        <div className="flex items-center gap-2 px-3 py-2 border-b border-border">
          <Search size={15} className="text-secondary flex-shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder={getPlaceholder()}
            className="flex-1 bg-transparent text-sm text-primary outline-none placeholder:text-secondary"
            autoFocus
            spellCheck={false}
          />
          <div className="flex items-center gap-1.5 flex-shrink-0">
            <span className="text-[9px] text-secondary bg-card px-1.5 py-0.5 rounded">
              {getModeIndicator()}
            </span>
            <button
              onClick={onClose}
              className="p-0.5 rounded hover:bg-card transition-colors duration-150"
            >
              <X size={14} className="text-secondary hover:text-primary" />
            </button>
          </div>
        </div>

        {/* Results - smaller padding and font */}
        <div ref={resultsRef} className="max-h-[50vh] overflow-y-auto">
          {results.length > 0 ? (
            <div className="py-1">
              {results.map((result, index) => {
                const isHeader =
                  result.id === 'recent-header' ||
                  result.id === 'file-header' ||
                  result.id === 'symbol-header' ||
                  result.id === 'command-header';
                const isNoResults = result.id === 'no-results';

                if (isHeader) {
                  return (
                    <div
                      key={result.id}
                      className="px-3 py-1 text-[9px] text-secondary font-medium uppercase tracking-wider border-b border-border"
                    >
                      {result.label}
                    </div>
                  );
                }

                if (isNoResults) {
                  return (
                    <div key={result.id} className="px-3 py-6 text-center">
                      <Search size={24} className="text-secondary mx-auto mb-1" />
                      <p className="text-xs text-secondary">No results found</p>
                      <p className="text-[10px] text-secondary mt-0.5">
                        Try a different search term
                      </p>
                    </div>
                  );
                }

                const isSelected = index === selectedIndex;

                return (
                  <div
                    key={result.id}
                    className={`quick-open-item flex items-center gap-2.5 px-3 py-1.5 cursor-pointer transition-colors duration-100 ${
                      isSelected ? 'bg-accent' : 'hover:bg-card'
                    }`}
                    onClick={() => {
                      if (result.action) {
                        result.action();
                        onClose();
                      }
                    }}
                    onMouseEnter={() => setSelectedIndex(index)}
                  >
                    <span
                      className={`flex-shrink-0 ${isSelected ? 'text-white' : 'text-secondary'}`}
                    >
                      {result.icon || <File size={14} className="text-blue-400" />}
                    </span>
                    <div className="flex-1 min-w-0">
                      <div
                        className={`text-xs truncate font-medium ${isSelected ? 'text-white' : 'text-primary'}`}
                      >
                        {result.label}
                      </div>
                      {result.description && (
                        <div
                          className={`text-[10px] truncate ${isSelected ? 'text-accent' : 'text-secondary'}`}
                        >
                          {result.description}
                        </div>
                      )}
                    </div>
                    {result.detail && (
                      <span
                        className={`text-[9px] px-1.5 py-0.5 rounded flex-shrink-0 ${
                          isSelected ? 'bg-accent/30 text-accent' : 'bg-card text-secondary'
                        }`}
                      >
                        {result.detail}
                      </span>
                    )}
                    {result.type && result.type !== 'file' && result.type !== 'recent' && (
                      <span
                        className={`text-[9px] px-1.5 py-0.5 rounded flex-shrink-0 ${
                          isSelected ? 'bg-accent/30 text-accent' : 'bg-card text-secondary'
                        }`}
                      >
                        {result.type}
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="px-3 py-6 text-center">
              <Search size={24} className="text-secondary mx-auto mb-1" />
              <p className="text-xs text-secondary">Type to search</p>
              <p className="text-[10px] text-secondary mt-0.5">
                {query ? 'No results found' : 'Search files, symbols, commands, and more'}
              </p>
            </div>
          )}
        </div>

        {/* Footer with shortcuts - smaller */}
        <div className="border-t border-border px-3 py-1.5 flex items-center justify-between text-[9px] text-secondary">
          <div className="flex items-center gap-3">
            <span>
              ↑↓ <span className="text-secondary">Navigate</span>
            </span>
            <span>
              ↵ <span className="text-secondary">Select</span>
            </span>
            <span>
              Esc <span className="text-secondary">Close</span>
            </span>
          </div>
          <div className="flex items-center gap-2">
            <span className="flex items-center gap-0.5">
              <span className="text-accent">:</span>
              <span className="text-secondary">Line</span>
            </span>
            <span className="flex items-center gap-0.5">
              <span className="text-accent">@</span>
              <span className="text-secondary">Symbol</span>
            </span>
            <span className="flex items-center gap-0.5">
              <span className="text-accent">&gt;</span>
              <span className="text-secondary">Command</span>
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};

export default QuickOpen;
