// src/renderer/ide/GoTo/GoToSymbolModal.tsx

import React, { useState, useEffect, useRef, useMemo } from 'react';
import { X, Search, Hash, Code, FunctionSquare, Variable, Type, Tag } from 'lucide-react';

interface Symbol {
  name: string;
  type: string;
  file: string;
  line?: number;
}

interface GoToSymbolModalProps {
  isOpen: boolean;
  onClose: () => void;
  symbols: Symbol[];
  onSymbolSelect: (symbol: Symbol) => void;
  currentFile?: string;
  mode?: 'workspace' | 'editor';
}

const GoToSymbolModal: React.FC<GoToSymbolModalProps> = ({
  isOpen,
  onClose,
  symbols,
  onSymbolSelect,
  currentFile,
  mode = 'workspace',
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  const filteredSymbols = useMemo(() => {
    const list = symbols || [];
    if (!searchTerm) {
      return list.slice(0, 20);
    }

    const query = searchTerm.toLowerCase();
    return list.filter(symbol =>
      symbol.name.toLowerCase().includes(query) ||
      symbol.type.toLowerCase().includes(query) ||
      symbol.file.toLowerCase().includes(query)
    );
  }, [searchTerm, symbols]);

  useEffect(() => {
    setSelectedIndex(0);
  }, [searchTerm]);

  useEffect(() => {
    if (isOpen) {
      setTimeout(() => inputRef.current?.focus(), 100);
    }
  }, [isOpen]);

  const onCloseRef = useRef(onClose);
  const onSymbolSelectRef = useRef(onSymbolSelect);
  const filteredSymbolsRef = useRef(filteredSymbols);

  useEffect(() => {
    onCloseRef.current = onClose;
    onSymbolSelectRef.current = onSymbolSelect;
    filteredSymbolsRef.current = filteredSymbols;
  });

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (!isOpen) return;

      switch (e.key) {
        case 'ArrowDown':
          e.preventDefault();
          setSelectedIndex(prev => 
            prev < (filteredSymbolsRef.current.length - 1) ? prev + 1 : prev
          );
          break;
        case 'ArrowUp':
          e.preventDefault();
          setSelectedIndex(prev => prev > 0 ? prev - 1 : 0);
          break;
        case 'Enter':
          e.preventDefault();
          if (filteredSymbolsRef.current[selectedIndex]) {
            onSymbolSelectRef.current(filteredSymbolsRef.current[selectedIndex]);
            onCloseRef.current();
          }
          break;
        case 'Escape':
          onCloseRef.current();
          break;
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, selectedIndex]);

  useEffect(() => {
    if (listRef.current && selectedIndex >= 0) {
      const items = listRef.current.children;
      if (items[selectedIndex]) {
        items[selectedIndex].scrollIntoView({ block: 'nearest' });
      }
    }
  }, [selectedIndex]);

  if (!isOpen) return null;

  const getSymbolIcon = (type: string) => {
    const t = type.toLowerCase();
    switch (t) {
      case 'function':
      case 'method':
      case 'arrowfunction':
        return <FunctionSquare size={16} className="text-yellow-400" />;
      case 'variable':
      case 'const':
      case 'let':
        return <Variable size={16} className="text-blue-400" />;
      case 'class':
      case 'component':
      case 'reactcomponent':
        return <Type size={16} className="text-purple-400" />;
      case 'interface':
        return <Type size={16} className="text-green-400" />;
      case 'enum':
        return <Tag size={16} className="text-orange-400" />;
      case 'type':
      case 'typealias':
        return <Type size={16} className="text-cyan-400" />;
      default:
        return <Hash size={16} className="text-secondary" />;
    }
  };

  const getTypeColor = (type: string) => {
    const t = type.toLowerCase();
    switch (t) {
      case 'function':
      case 'method':
        return 'text-yellow-400';
      case 'variable':
        return 'text-blue-400';
      case 'class':
      case 'component':
        return 'text-purple-400';
      case 'interface':
        return 'text-green-400';
      case 'enum':
        return 'text-orange-400';
      default:
        return 'text-secondary/50';
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center pt-[15vh] bg-black/50 backdrop-blur-sm">
      <div className="bg-card border border-border rounded-lg shadow-2xl max-w-2xl w-full mx-4 overflow-hidden">
        {/* Header */}
        <div className="flex items-center gap-3 px-4 py-3 border-b border-border bg-topbar">
          <Search size={18} className="text-secondary" />
          <input
            ref={inputRef}
            type="text"
            value={searchTerm}
            onChange={(e) => {
              setSearchTerm(e.target.value);
              setSelectedIndex(0);
            }}
            placeholder={`Search symbols in ${mode === 'workspace' ? 'workspace' : 'editor'}...`}
            className="flex-1 bg-transparent outline-none text-sm text-primary placeholder-secondary"
            autoComplete="off"
          />
          <span className="text-[10px] text-secondary/50 px-2 py-1 bg-btn rounded font-mono">
            ESC
          </span>
          <button
            onClick={onClose}
            className="p-1 rounded hover:bg-btn-hover transition-colors"
          >
            <X size={16} className="text-secondary" />
          </button>
        </div>

        {/* Mode indicator */}
        <div className="px-4 py-1.5 bg-btn/30 border-b border-border flex items-center gap-2">
          <span className="text-[10px] text-secondary/70">
            {mode === 'workspace' ? '🌐' : '📝'} {mode === 'workspace' ? 'Workspace Symbols' : 'Editor Symbols'}
          </span>
          {currentFile && (
            <span className="text-[10px] text-secondary/50">• {currentFile}</span>
          )}
        </div>

        {/* Results */}
        <div ref={listRef} className="max-h-[40vh] overflow-y-auto py-2">
          {filteredSymbols.length === 0 ? (
            <div className="px-4 py-8 text-center text-secondary text-sm">
              {searchTerm ? (
                <span>No symbols found matching "<span className="text-primary">{searchTerm}</span>"</span>
              ) : (
                <span>No symbols available</span>
              )}
            </div>
          ) : (
            filteredSymbols.map((symbol, index) => (
              <button
                key={`${symbol.name}-${index}`}
                onClick={() => {
                  onSymbolSelect(symbol);
                  onClose();
                }}
                className={`w-full flex items-center gap-3 px-4 py-2 text-left transition-colors ${
                  index === selectedIndex ? 'bg-btn-hover' : 'hover:bg-btn-hover'
                }`}
              >
                {getSymbolIcon(symbol.type)}
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="text-sm text-primary truncate font-medium">
                      {symbol.name}
                    </span>
                    <span className={`text-[10px] ${getTypeColor(symbol.type)} px-1.5 py-0.5 bg-btn rounded`}>
                      {symbol.type}
                    </span>
                  </div>
                  <div className="text-xs text-secondary/70 truncate">{symbol.file}</div>
                </div>
                {symbol.line && (
                  <span className="text-[10px] text-secondary/40 flex-shrink-0">
                    Ln {symbol.line}
                  </span>
                )}
              </button>
            ))
          )}
        </div>

        {/* Footer */}
        <div className="px-4 py-2 border-t border-border flex justify-between text-[10px] text-secondary/50 bg-topbar">
          <span>↑↓ to navigate • Enter to select • ESC to cancel</span>
          <span>{filteredSymbols.length} symbols</span>
        </div>
      </div>
    </div>
  );
};

export default GoToSymbolModal;