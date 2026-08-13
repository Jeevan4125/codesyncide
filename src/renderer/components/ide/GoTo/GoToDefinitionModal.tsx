// src/renderer/ide/GoTo/GoToDefinitionModal.tsx

import React, { useState, useEffect, useRef } from 'react';
import { X, Code, File, ChevronRight, MapPin, Hash, Type } from 'lucide-react';

interface Definition {
  name: string;
  file: string;
  line: number;
  type: string;
  column?: number;
  preview?: string;
}

interface GoToDefinitionModalProps {
  isOpen: boolean;
  onClose: () => void;
  definitions: Definition[];
  onSelect: (definition: Definition) => void;
  currentSymbol?: string;
}

const GoToDefinitionModal: React.FC<GoToDefinitionModalProps> = ({
  isOpen,
  onClose,
  definitions,
  onSelect,
  currentSymbol,
}) => {
  const [selectedIndex, setSelectedIndex] = useState(0);
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (isOpen) {
      setSelectedIndex(0);
    }
  }, [isOpen]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (!isOpen) return;

      switch (e.key) {
        case 'ArrowDown':
          e.preventDefault();
          setSelectedIndex(prev => 
            prev < (definitions.length - 1) ? prev + 1 : prev
          );
          break;
        case 'ArrowUp':
          e.preventDefault();
          setSelectedIndex(prev => prev > 0 ? prev - 1 : 0);
          break;
        case 'Enter':
          e.preventDefault();
          if (definitions[selectedIndex]) {
            onSelect(definitions[selectedIndex]);
            onClose();
          }
          break;
        case 'Escape':
          onClose();
          break;
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, definitions, selectedIndex, onSelect, onClose]);

  useEffect(() => {
    if (listRef.current && selectedIndex >= 0) {
      const items = listRef.current.children;
      if (items[selectedIndex]) {
        items[selectedIndex].scrollIntoView({ block: 'nearest' });
      }
    }
  }, [selectedIndex]);

  if (!isOpen) return null;

  const getDefinitionIcon = (type: string) => {
    const t = type.toLowerCase();
    if (t === 'function' || t === 'method') return <Code size={16} className="text-yellow-400" />;
    if (t === 'class' || t === 'component') return <Type size={16} className="text-purple-400" />;
    return <Hash size={16} className="text-secondary" />;
  };

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center pt-[15vh] bg-black/50 backdrop-blur-sm">
      <div className="bg-card border border-border rounded-lg shadow-2xl max-w-lg w-full mx-4 overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-4 py-3 border-b border-border bg-topbar">
          <div className="flex items-center gap-2">
            <Code size={18} className="text-primary" />
            <span className="text-sm font-medium text-primary">
              {currentSymbol ? `Definitions for: ${currentSymbol}` : 'Go to Definition'}
            </span>
            <span className="text-[10px] text-secondary/50 px-1.5 py-0.5 bg-btn rounded">
              {definitions.length} found
            </span>
          </div>
          <button
            onClick={onClose}
            className="p-1 rounded hover:bg-btn-hover transition-colors"
          >
            <X size={16} className="text-secondary" />
          </button>
        </div>

        {/* Results */}
        <div ref={listRef} className="max-h-[40vh] overflow-y-auto py-2">
          {definitions.length === 0 ? (
            <div className="px-4 py-8 text-center text-secondary text-sm">
              {currentSymbol ? (
                <span>No definitions found for "<span className="text-primary">{currentSymbol}</span>"</span>
              ) : (
                <span>No definitions found</span>
              )}
            </div>
          ) : (
            definitions.map((def, index) => (
              <button
                key={`${def.file}-${def.line}`}
                onClick={() => {
                  onSelect(def);
                  onClose();
                }}
                className={`w-full flex items-center gap-3 px-4 py-2.5 text-left transition-colors ${
                  index === selectedIndex ? 'bg-btn-hover border-l-2 border-primary' : 'hover:bg-btn-hover'
                }`}
              >
                {getDefinitionIcon(def.type)}
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="text-sm text-primary truncate font-medium">
                      {def.name}
                    </span>
                    <span className="text-[10px] text-secondary/50 px-1.5 py-0.5 bg-btn rounded">
                      {def.type}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 text-xs text-secondary/70 mt-0.5">
                    <File size={12} className="flex-shrink-0" />
                    <span className="truncate">{def.file}</span>
                    <ChevronRight size={10} className="flex-shrink-0" />
                    <MapPin size={10} className="flex-shrink-0" />
                    <span>Line {def.line}</span>
                    {def.column && <span>Col {def.column}</span>}
                  </div>
                  {def.preview && (
                    <div className="mt-1 text-[10px] text-secondary/50 truncate bg-btn/30 px-2 py-0.5 rounded">
                      {def.preview}
                    </div>
                  )}
                </div>
                <span className="text-[10px] text-secondary/30 flex-shrink-0">
                  {index + 1}/{definitions.length}
                </span>
              </button>
            ))
          )}
        </div>

        {/* Footer */}
        <div className="px-4 py-2 border-t border-border flex justify-between text-[10px] text-secondary/50 bg-topbar">
          <span>↑↓ to navigate • Enter to select • ESC to cancel</span>
          <span>{definitions.length} definition{definitions.length !== 1 ? 's' : ''}</span>
        </div>
      </div>
    </div>
  );
};

export default GoToDefinitionModal;