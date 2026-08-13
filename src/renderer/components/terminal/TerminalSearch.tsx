import React, { useState, useRef, useEffect, useCallback } from 'react';
import { Search, ChevronUp, ChevronDown, X } from 'lucide-react';
import { Terminal } from '@xterm/xterm';
import { SearchAddon } from '@xterm/addon-search';

interface TerminalSearchProps {
  terminal: Terminal;
  searchAddon: SearchAddon;
  onClose: () => void;
}

const TerminalSearch: React.FC<TerminalSearchProps> = ({
  terminal,
  searchAddon,
  onClose,
}) => {
  const [query, setQuery] = useState('');
  const [caseSensitive, setCaseSensitive] = useState(false);
  const [wholeWord, setWholeWord] = useState(false);
  const [regex, setRegex] = useState(false);
  const [matchCount, setMatchCount] = useState(0);
  const [currentMatch, setCurrentMatch] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (inputRef.current) {
      inputRef.current.focus();
    }
  }, []);

  const performSearch = useCallback((direction: 'next' | 'previous') => {
    if (!query) return;
    
    const result = searchAddon.findNext(query, {
      caseSensitive,
      wholeWord,
      regex,
    });
    
    if (result) {
      setMatchCount((prev) => prev + 1);
      setCurrentMatch((prev) => direction === 'next' ? prev + 1 : prev - 1);
    }
  }, [query, caseSensitive, wholeWord, regex, searchAddon]);

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      performSearch(e.shiftKey ? 'previous' : 'next');
    }
    if (e.key === 'Escape') {
      onClose();
    }
  };

  const clearSearch = () => {
    setQuery('');
    setMatchCount(0);
    setCurrentMatch(0);
    searchAddon.clearDecorations();
  };

  return (
    <div 
      className="absolute top-0 right-0 z-20 flex items-center gap-1 px-2 py-1 rounded-bl-md"
      style={{
        backgroundColor: "var(--vsc-panel-background)",
        borderLeft: "1px solid var(--vsc-panel-border)",
        borderBottom: "1px solid var(--vsc-panel-border)",
      }}
    >
      <Search size={12} className="text-[var(--vsc-description-foreground)] flex-shrink-0" />
      <input
        ref={inputRef}
        type="text"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        onKeyDown={handleKeyDown}
        placeholder="Search terminal..."
        className="bg-transparent text-[11px] outline-none w-48"
        style={{
          color: "var(--vsc-foreground)",
        }}
      />
      
      {matchCount > 0 && (
        <span className="text-[10px] text-[var(--vsc-description-foreground)] flex-shrink-0">
          {currentMatch}/{matchCount}
        </span>
      )}
      
      <button
        onClick={() => performSearch('previous')}
        className="p-0.5 rounded hover:bg-[var(--vsc-menu-selection-background)] transition-colors duration-100"
        disabled={!query}
      >
        <ChevronUp size={12} className="text-[var(--vsc-description-foreground)]" />
      </button>
      
      <button
        onClick={() => performSearch('next')}
        className="p-0.5 rounded hover:bg-[var(--vsc-menu-selection-background)] transition-colors duration-100"
        disabled={!query}
      >
        <ChevronDown size={12} className="text-[var(--vsc-description-foreground)]" />
      </button>
      
      <div className="w-px h-4 bg-[var(--vsc-panel-border)]" />
      
      <button
        onClick={() => setCaseSensitive(!caseSensitive)}
        className={`p-0.5 rounded text-[9px] transition-colors duration-100 ${
          caseSensitive ? 'text-[var(--vsc-accent-color)]' : 'text-[var(--vsc-description-foreground)]'
        }`}
        title="Case Sensitive"
      >
        Aa
      </button>
      
      <button
        onClick={() => setWholeWord(!wholeWord)}
        className={`p-0.5 rounded transition-colors duration-100 ${
          wholeWord ? 'text-[var(--vsc-accent-color)]' : 'text-[var(--vsc-description-foreground)]'
        }`}
        title="Whole Word"
      >
        <span className="text-[10px] font-bold">W</span>
      </button>
      
      <button
        onClick={() => setRegex(!regex)}
        className={`p-0.5 rounded text-[9px] transition-colors duration-100 ${
          regex ? 'text-[var(--vsc-accent-color)]' : 'text-[var(--vsc-description-foreground)]'
        }`}
        title="Regular Expression"
      >
        .*
      </button>
      
      <div className="w-px h-4 bg-[var(--vsc-panel-border)]" />
      
      <button
        onClick={clearSearch}
        className="p-0.5 rounded hover:bg-[var(--vsc-menu-selection-background)] transition-colors duration-100"
      >
        <X size={12} className="text-[var(--vsc-description-foreground)]" />
      </button>
      
      <button
        onClick={onClose}
        className="p-0.5 rounded hover:bg-[var(--vsc-menu-selection-background)] transition-colors duration-100"
      >
        <X size={14} className="text-[var(--vsc-description-foreground)]" />
      </button>
    </div>
  );
};

export default TerminalSearch;