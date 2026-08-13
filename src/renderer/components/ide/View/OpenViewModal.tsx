// src/renderer/ide/View/OpenViewModal.tsx

import React, { useState, useEffect, useRef } from 'react';
import {
  X,
  Search,
  File,
  GitBranch,
  Bug,
  Puzzle,
  MessageSquare,
  Terminal,
  Link,
  PanelLeft,
  PanelRight,
  AlertCircle,
  Monitor,
  Code,
  Layout,
  BookOpen,
  Globe,
  Package,
  Database,
  TestTube,
  Settings,
  Cloud,
} from 'lucide-react';

interface ViewItem {
  id: string;
  label: string;
  icon: React.ReactNode;
  category: 'sidebar' | 'panel' | 'secondary' | 'other';
  action: () => void;
}

interface OpenViewModalProps {
  isOpen: boolean;
  onClose: () => void;
  onToggleSidebar?: () => void;
  onToggleTerminal?: () => void;
  onToggleAI?: () => void;
  onToggleRightSidebar?: () => void;
  onOpenSearch?: () => void;
  onOpenSourceControl?: () => void;
  onOpenDebug?: () => void;
  onOpenExtensions?: () => void;
  onOpenProblems?: () => void;
  onOpenOutput?: () => void;
  onOpenDebugConsole?: () => void;
  onOpenChat?: () => void;
  onOpenBrowser?: () => void;
}

const OpenViewModal: React.FC<OpenViewModalProps> = ({
  isOpen,
  onClose,
  onToggleSidebar,
  onToggleTerminal,
  onToggleAI,
  onToggleRightSidebar,
  onOpenSearch,
  onOpenSourceControl,
  onOpenDebug,
  onOpenExtensions,
  onOpenProblems,
  onOpenOutput,
  onOpenDebugConsole,
  onOpenChat,
  onOpenBrowser,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [filteredViews, setFilteredViews] = useState<ViewItem[]>([]);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  const allViews: ViewItem[] = [
    // Side Bar
    {
      id: 'explorer',
      label: 'Explorer',
      icon: <File size={16} />,
      category: 'sidebar',
      action: () => onToggleSidebar?.(),
    },
    {
      id: 'search',
      label: 'Search',
      icon: <Search size={16} />,
      category: 'sidebar',
      action: () => onOpenSearch?.(),
    },
    {
      id: 'source-control',
      label: 'Source Control',
      icon: <GitBranch size={16} />,
      category: 'sidebar',
      action: () => onOpenSourceControl?.(),
    },
    {
      id: 'run-debug',
      label: 'Run and Debug',
      icon: <Bug size={16} />,
      category: 'sidebar',
      action: () => onOpenDebug?.(),
    },
    {
      id: 'extensions',
      label: 'Extensions',
      icon: <Puzzle size={16} />,
      category: 'sidebar',
      action: () => onOpenExtensions?.(),
    },
    {
      id: 'references',
      label: 'References',
      icon: <BookOpen size={16} />,
      category: 'sidebar',
      action: () => console.log('References'),
    },
    {
      id: 'python',
      label: 'Python',
      icon: <Code size={16} />,
      category: 'sidebar',
      action: () => console.log('Python'),
    },
    {
      id: 'containers',
      label: 'Containers',
      icon: <Package size={16} />,
      category: 'sidebar',
      action: () => console.log('Containers'),
    },
    // Panel
    {
      id: 'problems',
      label: 'Problems',
      icon: <AlertCircle size={16} />,
      category: 'panel',
      action: () => onOpenProblems?.(),
    },
    {
      id: 'output',
      label: 'Output',
      icon: <Monitor size={16} />,
      category: 'panel',
      action: () => onOpenOutput?.(),
    },
    {
      id: 'debug-console',
      label: 'Debug Console',
      icon: <Terminal size={16} />,
      category: 'panel',
      action: () => onOpenDebugConsole?.(),
    },
    {
      id: 'terminal',
      label: 'Terminal',
      icon: <Terminal size={16} />,
      category: 'panel',
      action: () => onToggleTerminal?.(),
    },
    {
      id: 'ports',
      label: 'Ports',
      icon: <Link size={16} />,
      category: 'panel',
      action: () => console.log('Ports'),
    },
    // Secondary Side Bar
    {
      id: 'chat',
      label: 'Chat',
      icon: <MessageSquare size={16} />,
      category: 'secondary',
      action: () => onOpenChat?.(),
    },
    {
      id: 'browser',
      label: 'Browser',
      icon: <Globe size={16} />,
      category: 'secondary',
      action: () => onOpenBrowser?.(),
    },
    // Other
    {
      id: 'settings',
      label: 'Settings',
      icon: <Settings size={16} />,
      category: 'other',
      action: () => console.log('Settings'),
    },
    {
      id: 'testing',
      label: 'Testing',
      icon: <TestTube size={16} />,
      category: 'other',
      action: () => console.log('Testing'),
    },
    {
      id: 'database',
      label: 'Database',
      icon: <Database size={16} />,
      category: 'other',
      action: () => console.log('Database'),
    },
    {
      id: 'remote-explorer',
      label: 'Remote Explorer',
      icon: <Cloud size={16} />,
      category: 'other',
      action: () => console.log('Remote Explorer'),
    },
  ];

  useEffect(() => {
    if (!searchQuery.trim()) {
      setFilteredViews(allViews);
    } else {
      const query = searchQuery.toLowerCase();
      const filtered = allViews.filter(
        (view) =>
          view.label.toLowerCase().includes(query) || view.category.toLowerCase().includes(query)
      );
      setFilteredViews(filtered);
    }
    setSelectedIndex(0);
  }, [searchQuery]);

  useEffect(() => {
    if (isOpen) {
      setTimeout(() => {
        inputRef.current?.focus();
        inputRef.current?.select();
      }, 100);
      setSearchQuery('');
    }
  }, [isOpen]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (!isOpen) return;

      switch (e.key) {
        case 'ArrowDown':
          e.preventDefault();
          setSelectedIndex((prev) => Math.min(prev + 1, filteredViews.length - 1));
          break;
        case 'ArrowUp':
          e.preventDefault();
          setSelectedIndex((prev) => Math.max(prev - 1, 0));
          break;
        case 'Enter':
          e.preventDefault();
          if (filteredViews[selectedIndex]) {
            filteredViews[selectedIndex].action();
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
  }, [isOpen, filteredViews, selectedIndex, onClose]);

  useEffect(() => {
    if (listRef.current && selectedIndex >= 0) {
      const items = listRef.current.querySelectorAll('.view-item');
      if (items[selectedIndex]) {
        items[selectedIndex].scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      }
    }
  }, [selectedIndex]);

  const groupedViews = filteredViews.reduce(
    (acc, view) => {
      if (!acc[view.category]) {
        acc[view.category] = [];
      }
      acc[view.category].push(view);
      return acc;
    },
    {} as Record<string, ViewItem[]>
  );

  const categoryLabels: Record<string, string> = {
    sidebar: 'Side Bar',
    panel: 'Panel',
    secondary: 'Secondary Side Bar',
    other: 'Other',
  };

  const getCategoryIcon = (category: string) => {
    switch (category) {
      case 'sidebar':
        return <PanelLeft size={12} />;
      case 'panel':
        return <Layout size={12} />;
      case 'secondary':
        return <PanelRight size={12} />;
      default:
        return <Code size={12} />;
    }
  };

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center pt-[15vh] bg-black/50 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="bg-card border border-border rounded-lg shadow-2xl w-[450px] max-h-[70vh] overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center gap-2 px-4 py-3 border-b border-border bg-topbar/80">
          <Search size={16} className="text-secondary flex-shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search for views to open..."
            className="flex-1 bg-transparent text-sm text-primary outline-none placeholder-secondary/50"
            spellCheck={false}
            autoComplete="off"
          />
          <div className="flex items-center gap-1.5">
            <span className="text-[10px] text-secondary/50 px-2 py-0.5 bg-btn rounded font-mono">
              ESC
            </span>
            <button onClick={onClose} className="p-1 rounded hover:bg-btn-hover transition-colors">
              <X size={16} className="text-secondary" />
            </button>
          </div>
        </div>

        {/* Results */}
        <div ref={listRef} className="overflow-y-auto max-h-[55vh] p-1">
          {filteredViews.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-8 text-secondary/50">
              <Search size={28} className="mb-2 opacity-30" />
              <p className="text-sm">No views found</p>
              <p className="text-xs mt-1">Try adjusting your search</p>
            </div>
          ) : (
            <div className="space-y-1">
              {Object.entries(groupedViews).map(([category, views]) => (
                <div key={category}>
                  <div className="flex items-center gap-1.5 px-2 py-1 text-[10px] text-secondary/50 font-medium uppercase tracking-wider border-b border-border/30">
                    <span className="text-secondary/30">{getCategoryIcon(category)}</span>
                    <span>{categoryLabels[category] || category}</span>
                  </div>
                  {views.map((view, index) => {
                    const globalIndex = filteredViews.indexOf(view);
                    const isSelected = globalIndex === selectedIndex;
                    return (
                      <button
                        key={view.id}
                        className={`view-item w-full flex items-center gap-3 px-3 py-2 rounded-lg transition-colors ${
                          isSelected
                            ? 'bg-primary/20 text-primary'
                            : 'hover:bg-btn-hover text-secondary hover:text-primary'
                        }`}
                        onClick={() => {
                          view.action();
                          onClose();
                        }}
                        onMouseEnter={() => setSelectedIndex(globalIndex)}
                      >
                        <span
                          className={`flex-shrink-0 ${isSelected ? 'text-primary' : 'text-secondary/60'}`}
                        >
                          {view.icon}
                        </span>
                        <span className="text-sm flex-1 text-left">{view.label}</span>
                        <span className="text-[9px] text-secondary/30 font-mono">
                          {view.category === 'sidebar' && '⌘+Shift+E'}
                          {view.category === 'panel' && '⌘+Shift+M'}
                          {view.category === 'secondary' && '⌘+Alt+I'}
                        </span>
                        {isSelected && (
                          <span className="text-[10px] text-primary/60 flex-shrink-0 font-medium">
                            ↵ Open
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-4 py-2 border-t border-border flex items-center justify-between text-[10px] text-secondary/50 bg-topbar/50">
          <div className="flex items-center gap-3">
            <span>↑↓ Navigate</span>
            <span>↵ Open</span>
            <span>Esc Close</span>
          </div>
          <span>
            {filteredViews.length} view{filteredViews.length !== 1 ? 's' : ''}
          </span>
        </div>
      </div>
    </div>
  );
};

export default OpenViewModal;
