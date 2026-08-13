// src/renderer/ide/Help/KeyboardShortcutsModal.tsx

import React, { useState } from 'react';
import { X, Keyboard, Search } from 'lucide-react';

interface KeyboardShortcutsModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const KeyboardShortcutsModal: React.FC<KeyboardShortcutsModalProps> = ({ isOpen, onClose }) => {
  const [searchTerm, setSearchTerm] = useState('');

  if (!isOpen) return null;

  const shortcuts = [
    { category: "General", key: "Ctrl+Shift+P", description: "Show All Commands" },
    { category: "General", key: "Ctrl+P", description: "Go to File" },
    { category: "General", key: "Ctrl+Shift+N", description: "New Window" },
    { category: "General", key: "Ctrl+Shift+W", description: "Close Window" },
    { category: "General", key: "Ctrl+,", description: "Open Settings" },
    
    { category: "Editor", key: "Ctrl+S", description: "Save" },
    { category: "Editor", key: "Ctrl+Z", description: "Undo" },
    { category: "Editor", key: "Ctrl+Y", description: "Redo" },
    { category: "Editor", key: "Ctrl+X", description: "Cut" },
    { category: "Editor", key: "Ctrl+C", description: "Copy" },
    { category: "Editor", key: "Ctrl+V", description: "Paste" },
    { category: "Editor", key: "Ctrl+F", description: "Find" },
    { category: "Editor", key: "Ctrl+H", description: "Replace" },
    { category: "Editor", key: "Ctrl+G", description: "Go to Line" },
    { category: "Editor", key: "Ctrl+/", description: "Toggle Line Comment" },
    { category: "Editor", key: "Shift+Alt+A", description: "Toggle Block Comment" },
    { category: "Editor", key: "Alt+Up", description: "Move Line Up" },
    { category: "Editor", key: "Alt+Down", description: "Move Line Down" },
    { category: "Editor", key: "Ctrl+D", description: "Add Next Occurrence" },
    
    { category: "Navigation", key: "Ctrl+B", description: "Toggle Sidebar" },
    { category: "Navigation", key: "Ctrl+Shift+B", description: "Toggle Right Sidebar" },
    { category: "Navigation", key: "Ctrl+`", description: "Toggle Terminal" },
    { category: "Navigation", key: "Ctrl+Shift+A", description: "Toggle AI Assistant" },
    { category: "Navigation", key: "F11", description: "Toggle Full Screen" },
    { category: "Navigation", key: "Alt+Left", description: "Go Back" },
    { category: "Navigation", key: "Alt+Right", description: "Go Forward" },
    
    { category: "Debug", key: "F5", description: "Start Debugging" },
    { category: "Debug", key: "Shift+F5", description: "Stop Debugging" },
    { category: "Debug", key: "F10", description: "Step Over" },
    { category: "Debug", key: "F11", description: "Step Into" },
    { category: "Debug", key: "Shift+F11", description: "Step Out" },
    { category: "Debug", key: "F9", description: "Toggle Breakpoint" },
  ];

  const filteredShortcuts = shortcuts.filter(
    (s) =>
      s.description.toLowerCase().includes(searchTerm.toLowerCase()) ||
      s.key.toLowerCase().includes(searchTerm.toLowerCase()) ||
      s.category.toLowerCase().includes(searchTerm.toLowerCase())
  );

  const categories = [...new Set(shortcuts.map(s => s.category))];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50">
      <div className="bg-card border border-border rounded-lg shadow-2xl max-w-3xl w-full max-h-[85vh] overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-border">
          <div className="flex items-center gap-3">
            <Keyboard className="text-primary" size={24} />
            <h2 className="text-lg font-semibold text-primary">Keyboard Shortcuts</h2>
          </div>
          <button
            onClick={onClose}
            className="p-1 rounded hover:bg-btn-hover transition-colors"
          >
            <X size={18} className="text-secondary" />
          </button>
        </div>

        {/* Search */}
        <div className="px-6 py-3 border-b border-border">
          <div className="relative">
            <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-secondary" />
            <input
              type="text"
              placeholder="Search shortcuts..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-9 pr-4 py-2 bg-btn border border-border rounded-md text-sm text-primary placeholder-secondary focus:outline-none focus:border-primary/50"
            />
          </div>
        </div>

        {/* Content */}
        <div className="p-6 overflow-y-auto max-h-[55vh]">
          {filteredShortcuts.length > 0 ? (
            <div className="space-y-4">
              {categories.map((category) => {
                const categoryShortcuts = filteredShortcuts.filter(s => s.category === category);
                if (categoryShortcuts.length === 0) return null;
                return (
                  <div key={category}>
                    <h3 className="text-xs font-semibold text-primary mb-2 uppercase tracking-wider">
                      {category}
                    </h3>
                    <div className="space-y-1">
                      {categoryShortcuts.map((shortcut, index) => (
                        <div
                          key={index}
                          className="flex items-center justify-between px-3 py-2 rounded hover:bg-btn-hover transition-colors"
                        >
                          <span className="text-sm text-secondary">{shortcut.description}</span>
                          <kbd className="px-2 py-1 bg-btn border border-border rounded text-xs font-mono text-primary">
                            {shortcut.key}
                          </kbd>
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="text-center text-secondary py-8">
              No shortcuts found matching "{searchTerm}"
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-3 border-t border-border flex justify-end">
          <button
            onClick={onClose}
            className="px-4 py-2 rounded bg-primary text-white text-sm hover:bg-primary/90 transition-colors"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};

export default KeyboardShortcutsModal;