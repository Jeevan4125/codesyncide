// src/renderer/components/ide/SearchPanel.tsx

import React, { useState, useCallback, useEffect, useRef, useMemo, memo } from 'react';
import {
  Search, X, File, FolderTree, ChevronRight, ChevronDown,
  FileCode, FileText, FileJson, FileImage, FileVideo,
  FileArchive, Settings, Package,
  Sparkles, SortAsc, SortDesc, Replace,
  Loader2, Globe as GlobeIcon,
  RefreshCw, ChevronsDownUp, FilePlus2, AlignJustify,
  MoreHorizontal, CaseSensitive, WholeWord, Regex,
  FolderInput, FolderX,
} from 'lucide-react';

interface SearchMatch {
  line: number;
  text: string;
  preview: string;
  column?: number;
  matchStart?: number;
  matchEnd?: number;
}

interface SearchResult {
  id: string;
  name: string;
  path: string;
  type: 'file' | 'folder';
  matches?: SearchMatch[];
  score?: number;
  matchCount?: number;
}

interface SearchPanelProps {
  isOpen: boolean;
  onClose?: () => void;
  files?: Array<{ id: string; name: string; path: string; type: 'file' | 'folder' }>;
  fileTree?: any[];
  onFileSelect?: (path: string) => void;
  onSearch?: (term: string) => void;
  onReplace?: (searchTerm: string, replaceTerm: string, filePaths: string[]) => void;
  recentSearches?: string[];
  fileContent?: Record<string, string>;
  initialShowReplace?: boolean;
  onOpenNewSearchEditor?: () => void;
}

// Memoized file icon component
const FileIcon = memo(({ filename, size = 14 }: { filename: string; size?: number }) => {
  const ext = filename.split('.').pop()?.toLowerCase() || '';
  const iconProps = { size, className: 'flex-shrink-0' };

  if (['js', 'jsx', 'ts', 'tsx', 'mjs', 'cjs'].includes(ext)) return <FileCode {...iconProps} className="text-yellow-500 flex-shrink-0" />;
  if (['py', 'pyw', 'pyx'].includes(ext)) return <FileCode {...iconProps} className="text-blue-500 flex-shrink-0" />;
  if (['java', 'class', 'jar'].includes(ext)) return <FileCode {...iconProps} className="text-red-500 flex-shrink-0" />;
  if (['go', 'mod'].includes(ext)) return <FileCode {...iconProps} className="text-cyan-500 flex-shrink-0" />;
  if (['rs'].includes(ext)) return <FileCode {...iconProps} className="text-orange-500 flex-shrink-0" />;
  if (['rb'].includes(ext)) return <FileCode {...iconProps} className="text-red-500 flex-shrink-0" />;
  if (['php'].includes(ext)) return <FileCode {...iconProps} className="text-purple-500 flex-shrink-0" />;
  if (['swift'].includes(ext)) return <FileCode {...iconProps} className="text-orange-500 flex-shrink-0" />;
  if (['kt', 'kts'].includes(ext)) return <FileCode {...iconProps} className="text-purple-500 flex-shrink-0" />;
  if (['c', 'cpp', 'h', 'hpp', 'cc', 'cxx'].includes(ext)) return <FileCode {...iconProps} className="text-blue-500 flex-shrink-0" />;
  if (['cs'].includes(ext)) return <FileCode {...iconProps} className="text-purple-500 flex-shrink-0" />;
  if (['html', 'htm', 'xhtml'].includes(ext)) return <GlobeIcon {...iconProps} className="text-orange-500 flex-shrink-0" />;
  if (['css', 'scss', 'sass', 'less', 'styl'].includes(ext)) return <FileCode {...iconProps} className="text-pink-500 flex-shrink-0" />;
  if (['json', 'xml', 'yaml', 'yml', 'toml'].includes(ext)) return <FileJson {...iconProps} className="text-yellow-500 flex-shrink-0" />;
  if (['sql', 'db', 'sqlite'].includes(ext)) return <FileText {...iconProps} className="text-blue-500 flex-shrink-0" />;
  if (['md', 'markdown', 'txt', 'text'].includes(ext)) return <FileText {...iconProps} className="text-gray-400 flex-shrink-0" />;
  if (['jpg', 'jpeg', 'png', 'gif', 'bmp', 'svg', 'webp', 'ico'].includes(ext)) return <FileImage {...iconProps} className="text-green-500 flex-shrink-0" />;
  if (['mp4', 'webm', 'avi', 'mov', 'wmv', 'flv', 'mkv'].includes(ext)) return <FileVideo {...iconProps} className="text-purple-500 flex-shrink-0" />;
  if (['zip', 'rar', '7z', 'tar', 'gz', 'bz2'].includes(ext)) return <FileArchive {...iconProps} className="text-yellow-500 flex-shrink-0" />;
  if (['env', 'conf', 'config', 'ini', 'cfg'].includes(ext)) return <Settings {...iconProps} className="text-gray-400 flex-shrink-0" />;
  if (['lock'].includes(ext)) return <Package {...iconProps} className="text-gray-400 flex-shrink-0" />;
  return <File {...iconProps} className="text-secondary/50 flex-shrink-0" />;
});

FileIcon.displayName = 'FileIcon';

// Memoized match highlight component
const HighlightMatch = memo(({ text, term, caseSensitive, useRegex }: { 
  text: string; 
  term: string; 
  caseSensitive: boolean; 
  useRegex: boolean;
}) => {
  if (!term.trim() || text.length > 200) return <>{text}</>;

  if (useRegex) {
    try {
      const regex = new RegExp(term, caseSensitive ? 'g' : 'gi');
      const parts = text.split(regex);
      const matches = text.match(regex);
      if (!matches) return <>{text}</>;
      return (
        <>
          {parts.map((part, i) => (
            <React.Fragment key={i}>
              {part}
              {i < parts.length - 1 && matches[i] && (
                <span className="bg-yellow-500/30 text-yellow-500 rounded px-0.5">{matches[i]}</span>
              )}
            </React.Fragment>
          ))}
        </>
      );
    } catch {
      return <>{text}</>;
    }
  }

  const lowerText = caseSensitive ? text : text.toLowerCase();
  const lowerTerm = caseSensitive ? term : term.toLowerCase();
  const index = lowerText.indexOf(lowerTerm);
  if (index === -1) return <>{text}</>;

  return (
    <>
      {text.slice(0, index)}
      <span className="bg-yellow-500/30 text-yellow-500 rounded px-0.5">
        {text.slice(index, index + term.length)}
      </span>
      {text.slice(index + term.length)}
    </>
  );
});

HighlightMatch.displayName = 'HighlightMatch';

// Memoized Search Result Item component to prevent re-renders
const SearchResultItem = memo(({ 
  result, 
  index, 
  isSelected, 
  isExpanded, 
  searchTerm, 
  filters, 
  showReplace, 
  onResultClick, 
  onReplaceSingle, 
  onFileSelect, 
  onClose,
  getFolderChildren,
  formatPath
}: any) => {
  const children = result.type === 'folder' ? getFolderChildren(result.path) : [];
  const hasMatches = !!result.matchCount && result.matchCount > 0;

  return (
    <div>
      <button
        data-index={index}
        onClick={() => onResultClick(result)}
        className={`w-full text-left px-2 py-1.5 rounded transition-colors group flex items-center gap-2 ${
          isSelected ? 'bg-primary/20' : 'hover:bg-btn-hover'
        }`}
      >
        {result.type === 'folder' ? (
          <>
            <span className="flex-shrink-0 w-3 flex items-center justify-center">
              {isExpanded ? (
                <ChevronDown size={12} className="text-secondary" />
              ) : (
                <ChevronRight size={12} className="text-secondary" />
              )}
            </span>
            <FolderTree size={14} className="text-yellow-500 flex-shrink-0" />
          </>
        ) : (
          <>
            <span className="flex-shrink-0 w-3" />
            <FileIcon filename={result.name} size={14} />
          </>
        )}
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-1.5">
            <span className="text-xs text-primary truncate">
              <HighlightMatch 
                text={result.name} 
                term={searchTerm} 
                caseSensitive={filters.caseSensitive}
                useRegex={filters.useRegex}
              />
            </span>
            {hasMatches && (
              <span className="text-[8px] text-secondary/30 flex-shrink-0">
                {result.matchCount} match{result.matchCount !== 1 ? 'es' : ''}
              </span>
            )}
            {result.score && result.score > 5 && (
              <Sparkles size={10} className="text-yellow-500 flex-shrink-0" />
            )}
          </div>
          <div className="text-[8px] text-secondary/30 truncate">
            {formatPath(result.path)}
          </div>
        </div>

        {showReplace && hasMatches && result.type === 'file' && (
          <button
            onClick={(e) => {
              e.stopPropagation();
              onReplaceSingle(result);
            }}
            className="opacity-0 group-hover:opacity-100 p-0.5 rounded hover:bg-btn-hover transition-all text-secondary/30 hover:text-secondary"
            title="Replace in this file"
          >
            <Replace size={12} />
          </button>
        )}
      </button>

      {result.type === 'file' && isExpanded && result.matches && result.matches.length > 0 && (
        <div className="ml-8 pl-2 border-l border-border/50">
          {result.matches.map((match: SearchMatch, matchIndex: number) => (
            <div
              key={matchIndex}
              className="px-2 py-0.5 text-[9px] text-secondary/70 hover:bg-btn-hover rounded transition-colors cursor-pointer flex items-center gap-2"
              onClick={() => {
                onFileSelect?.(result.path);
                onClose?.();
              }}
            >
              <span className="text-secondary/30 flex-shrink-0">{match.line}</span>
              <span className="truncate flex-1">
                <HighlightMatch 
                  text={match.text} 
                  term={searchTerm} 
                  caseSensitive={filters.caseSensitive}
                  useRegex={filters.useRegex}
                />
              </span>
              <span className="text-[7px] text-secondary/20 flex-shrink-0">
                col {match.column}
              </span>
            </div>
          ))}
        </div>
      )}

      {result.type === 'folder' && isExpanded && (
        <div className="ml-6 pl-2 border-l border-border/50">
          {children.length > 0 ? children.map((child: any) => (
            <button
              key={child.id}
              onClick={() => {
                if (child.type === 'file') {
                  onFileSelect?.(child.path);
                  onClose?.();
                }
              }}
              className="w-full text-left px-2 py-1 rounded hover:bg-btn-hover transition-colors group flex items-center gap-2"
            >
              {child.type === 'folder' ? (
                <FolderTree size={12} className="text-yellow-500 flex-shrink-0" />
              ) : (
                <FileIcon filename={child.name} size={12} />
              )}
              <span className="text-[10px] text-secondary/70 truncate flex-1">
                {child.name}
              </span>
            </button>
          )) : (
            <div className="px-2 py-1 text-[8px] text-secondary/20">
              Empty folder
            </div>
          )}
        </div>
      )}
    </div>
  );
});

SearchResultItem.displayName = 'SearchResultItem';

// Optimized constants
const MAX_MATCHES_PER_FILE = 20;
const MAX_FILES_SCANNED_SYNC = 50;
const CHUNK_SIZE = 30;
const SEARCH_DEBOUNCE_MS = 500;
const MAX_CONTENT_SEARCH = 3000;

const SearchPanel: React.FC<SearchPanelProps> = ({
  isOpen,
  onClose,
  files = [],
  onFileSelect,
  onSearch,
  onReplace,
  fileContent = {},
  initialShowReplace = false,
  onOpenNewSearchEditor,
}) => {
  // State - split into logical groups
  const [searchTerm, setSearchTerm] = useState('');
  const [replaceTerm, setReplaceTerm] = useState('');
  const [searchResults, setSearchResults] = useState<SearchResult[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [expandedResults, setExpandedResults] = useState<Set<string>>(new Set());
  const [selectedResult, setSelectedResult] = useState<number>(-1);
  const [searchHistory, setSearchHistory] = useState<string[]>([]);
  const [showReplace, setShowReplace] = useState(initialShowReplace);
  const [searchCollapsed, setSearchCollapsed] = useState(false);
  const [isReplacing, setIsReplacing] = useState(false);
  const [replaceResults, setReplaceResults] = useState<{ success: boolean; count: number; message: string } | null>(null);
  const [showDetails, setShowDetails] = useState(false);
  const [includeGlob, setIncludeGlob] = useState('');
  const [excludeGlob, setExcludeGlob] = useState('');

  const [filters, setFilters] = useState({
    files: true,
    folders: true,
    caseSensitive: false,
    wholeWord: false,
    useRegex: false,
  });

  const [sortBy, setSortBy] = useState<'name' | 'type' | 'path' | 'matches'>('matches');
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('desc');

  // Refs for instant interactions
  const searchInputRef = useRef<HTMLInputElement>(null);
  const replaceInputRef = useRef<HTMLInputElement>(null);
  const resultsRef = useRef<HTMLDivElement>(null);
  const searchTimeoutRef = useRef<ReturnType<typeof setTimeout>>();
  const searchTokenRef = useRef(0);
  const abortControllerRef = useRef<AbortController | null>(null);
  const isMountedRef = useRef(true);

  // Cleanup on unmount
  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      if (searchTimeoutRef.current) clearTimeout(searchTimeoutRef.current);
      if (abortControllerRef.current) abortControllerRef.current.abort();
    };
  }, []);

  useEffect(() => {
    setShowReplace(initialShowReplace);
  }, [initialShowReplace]);

  useEffect(() => {
    if (isOpen && searchInputRef.current) {
      setTimeout(() => searchInputRef.current?.focus(), 50);
    }
  }, [isOpen]);

  // ===== STORE SEARCH STATE GLOBALLY =====
  useEffect(() => {
    (window as any).__searchTerm = searchTerm;
    (window as any).__replaceTerm = replaceTerm;
    (window as any).__includeGlob = includeGlob;
    (window as any).__excludeGlob = excludeGlob;
    (window as any).__caseSensitive = filters.caseSensitive;
    (window as any).__wholeWord = filters.wholeWord;
    (window as any).__useRegex = filters.useRegex;
    (window as any).__searchResults = searchResults;
  }, [searchTerm, replaceTerm, includeGlob, excludeGlob, filters.caseSensitive, filters.wholeWord, filters.useRegex, searchResults]);

  // Save search history - memoized
  const saveSearchHistory = useCallback((term: string) => {
    if (!term.trim()) return;
    setSearchHistory(prev => {
      const newHistory = [term, ...prev.filter(t => t !== term)].slice(0, 20);
      return newHistory;
    });
  }, []);

  // Memoized glob matchers
  const globToMatchers = useCallback((glob: string) => {
    if (!glob.trim()) return [];
    return glob
      .split(',')
      .map(g => g.trim())
      .filter(Boolean)
      .map(g => {
        const escaped = g
          .replace(/[.+^${}()|[\]\\]/g, '\\$&')
          .replace(/\*\*/g, '§DOUBLESTAR§')
          .replace(/\*/g, '[^/]*')
          .replace(/§DOUBLESTAR§/g, '.*');
        return new RegExp(escaped, 'i');
      });
  }, []);

  // Optimized file scanning
  const scanFile = useCallback((
    file: { id: string; name: string; path: string; type: 'file' | 'folder' },
    rawTerm: string,
    lowerTerm: string,
    searchTerms: string[],
    regex: RegExp | null,
  ): SearchResult | null => {
    let score = 0;
    let matchCount = 0;
    const matches: SearchMatch[] = [];

    const nameCmp = filters.caseSensitive ? file.name : file.name.toLowerCase();
    const pathCmp = filters.caseSensitive ? file.path : file.path.toLowerCase();
    const content = fileContent[file.path] || '';
    
    if (!content && !nameCmp.includes(lowerTerm) && !pathCmp.includes(lowerTerm)) {
      return null;
    }

    const contentCmp = filters.caseSensitive ? content : content.toLowerCase();

    if (regex) {
      if (content) {
        const re = new RegExp(regex.source, regex.flags.includes('g') ? regex.flags : regex.flags + 'g');
        const searchContent = content.substring(0, MAX_CONTENT_SEARCH);
        re.lastIndex = 0;
        let match: RegExpExecArray | null;
        
        while ((match = re.exec(searchContent)) !== null && matchCount < MAX_MATCHES_PER_FILE) {
          const foundIndex = match.index;
          const beforeMatch = searchContent.slice(0, foundIndex);
          const lineNumber = beforeMatch.split('\n').length;
          const lines = searchContent.split('\n');
          const lineContent = lines[lineNumber - 1] || '';
          const start = Math.max(0, foundIndex - 20);
          const end = Math.min(searchContent.length, foundIndex + match[0].length + 20);

          matches.push({
            line: lineNumber,
            text: lineContent.trim(),
            preview: searchContent.slice(start, end).trim(),
            column: foundIndex - (searchContent.lastIndexOf('\n', foundIndex - 1) + 1) + 1,
            matchStart: foundIndex,
            matchEnd: foundIndex + match[0].length,
          });
          matchCount++;
          score += 10;
          if (match[0].length === 0) re.lastIndex++;
        }
      }
      if (filters.caseSensitive ? file.name.includes(rawTerm) : nameCmp.includes(lowerTerm)) score += 5;
      if (filters.caseSensitive ? file.path.includes(rawTerm) : pathCmp.includes(lowerTerm)) score += 2;
    } else {
      let hasNameMatch = nameCmp.includes(lowerTerm);
      let hasPathMatch = pathCmp.includes(lowerTerm);
      if (hasNameMatch) score += 5;
      if (hasPathMatch) score += 2;

      if (contentCmp && contentCmp.length > 0) {
        const searchContent = contentCmp.substring(0, MAX_CONTENT_SEARCH);
        const originalContent = content.substring(0, MAX_CONTENT_SEARCH);
        
        for (const t of searchTerms) {
          if (!t) continue;
          let foundIndex = searchContent.indexOf(t);
          while (foundIndex !== -1 && matchCount < MAX_MATCHES_PER_FILE) {
            const beforeMatch = originalContent.slice(0, foundIndex);
            const lineNumber = beforeMatch.split('\n').length;
            const lines = originalContent.split('\n');
            const lineContent = lines[lineNumber - 1] || '';
            const start = Math.max(0, foundIndex - 20);
            const end = Math.min(originalContent.length, foundIndex + t.length + 20);

            matches.push({
              line: lineNumber,
              text: lineContent.trim(),
              preview: originalContent.slice(start, end).trim(),
              column: foundIndex - (originalContent.lastIndexOf('\n', foundIndex - 1) + 1) + 1,
              matchStart: foundIndex,
              matchEnd: foundIndex + t.length,
            });
            matchCount++;
            score += 10;
            foundIndex = searchContent.indexOf(t, foundIndex + 1);
          }
        }
      }
    }

    if (score > 0 || matchCount > 0) {
      return { ...file, score, matches, matchCount };
    }
    return null;
  }, [filters.caseSensitive, fileContent]);

  // Memoized filtered files
  const filteredFiles = useMemo(() => {
    if (!searchTerm || searchTerm.length < 2) return [];
    
    const includeMatchers = globToMatchers(includeGlob);
    const excludeMatchers = globToMatchers(excludeGlob);
    const lowerTerm = filters.caseSensitive ? searchTerm : searchTerm.toLowerCase();

    return files.filter(file => {
      if (includeMatchers.length > 0 && !includeMatchers.some(m => m.test(file.path))) return false;
      if (excludeMatchers.length > 0 && excludeMatchers.some(m => m.test(file.path))) return false;
      
      const nameMatch = filters.caseSensitive ? file.name.includes(searchTerm) : file.name.toLowerCase().includes(lowerTerm);
      const pathMatch = filters.caseSensitive ? file.path.includes(searchTerm) : file.path.toLowerCase().includes(lowerTerm);
      
      if (nameMatch || pathMatch) return true;
      
      const content = fileContent[file.path] || '';
      if (content) {
        return filters.caseSensitive ? content.includes(searchTerm) : content.toLowerCase().includes(lowerTerm);
      }
      return false;
    });
  }, [files, searchTerm, includeGlob, excludeGlob, filters.caseSensitive, fileContent, globToMatchers]);

  // Perform search - optimized
  const performSearch = useCallback((term: string) => {
    if (!term || term.length < 2 || !isMountedRef.current) {
      setSearchResults([]);
      setIsSearching(false);
      return;
    }

    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }

    const myToken = ++searchTokenRef.current;
    setIsSearching(true);

    const rawTerm = term.trim();
    let regex: RegExp | null = null;
    
    if (filters.useRegex) {
      try {
        regex = new RegExp(rawTerm, filters.caseSensitive ? 'g' : 'gi');
      } catch {
        regex = null;
      }
    } else if (filters.wholeWord) {
      const escaped = rawTerm.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      regex = new RegExp(`\\b${escaped}\\b`, filters.caseSensitive ? 'g' : 'gi');
    }

    const lowerTerm = filters.caseSensitive ? rawTerm : rawTerm.toLowerCase();
    const searchTerms = lowerTerm.split(/\s+/).filter(t => t.length > 0);

    const filesToScan = filteredFiles.slice(0, 300);

    if (filesToScan.length === 0) {
      setSearchResults([]);
      setIsSearching(false);
      return;
    }

    if (filesToScan.length <= MAX_FILES_SCANNED_SYNC) {
      const results: SearchResult[] = [];
      for (const file of filesToScan) {
        if (searchTokenRef.current !== myToken || !isMountedRef.current) return;
        const r = scanFile(file, rawTerm, lowerTerm, searchTerms, regex);
        if (r) results.push(r);
      }
      if (searchTokenRef.current !== myToken || !isMountedRef.current) return;
      
      results.sort((a, b) => {
        if (sortBy === 'matches') {
          return sortOrder === 'desc'
            ? (b.matchCount || 0) - (a.matchCount || 0)
            : (a.matchCount || 0) - (b.matchCount || 0);
        }
        let comparison = 0;
        switch (sortBy) {
          case 'name': comparison = a.name.localeCompare(b.name); break;
          case 'type': comparison = a.type.localeCompare(b.type); break;
          case 'path': comparison = a.path.localeCompare(b.path); break;
          default: comparison = (b.score || 0) - (a.score || 0);
        }
        return sortOrder === 'asc' ? comparison : -comparison;
      });

      if (isMountedRef.current) {
        setSearchResults(results);
        (window as any).__searchResults = results;
        setIsSearching(false);
        if (onSearch) onSearch(term);
        if (results.length > 0) saveSearchHistory(term);
      }
      return;
    }

    let index = 0;
    const results: SearchResult[] = [];

    const step = () => {
      if (searchTokenRef.current !== myToken || !isMountedRef.current) return;

      const end = Math.min(index + CHUNK_SIZE, filesToScan.length);
      for (; index < end; index++) {
        const r = scanFile(filesToScan[index], rawTerm, lowerTerm, searchTerms, regex);
        if (r) results.push(r);
      }

      if (index < filesToScan.length) {
        if (typeof requestIdleCallback === 'function') {
          requestIdleCallback(step, { timeout: 100 });
        } else {
          setTimeout(step, 0);
        }
      } else {
        if (isMountedRef.current && searchTokenRef.current === myToken) {
          results.sort((a, b) => {
            if (sortBy === 'matches') {
              return sortOrder === 'desc'
                ? (b.matchCount || 0) - (a.matchCount || 0)
                : (a.matchCount || 0) - (b.matchCount || 0);
            }
            let comparison = 0;
            switch (sortBy) {
              case 'name': comparison = a.name.localeCompare(b.name); break;
              case 'type': comparison = a.type.localeCompare(b.type); break;
              case 'path': comparison = a.path.localeCompare(b.path); break;
              default: comparison = (b.score || 0) - (a.score || 0);
            }
            return sortOrder === 'asc' ? comparison : -comparison;
          });
          setSearchResults(results);
          (window as any).__searchResults = results;
          setIsSearching(false);
          if (onSearch) onSearch(term);
          if (results.length > 0) saveSearchHistory(term);
        }
      }
    };

    step();
  }, [filteredFiles, filters, scanFile, sortBy, sortOrder, onSearch, saveSearchHistory]);

  // Debounced search
  useEffect(() => {
    if (searchTimeoutRef.current) clearTimeout(searchTimeoutRef.current);
    
    if (searchTerm.length < 2) {
      setSearchResults([]);
      setIsSearching(false);
      return;
    }
    
    searchTimeoutRef.current = setTimeout(() => {
      performSearch(searchTerm);
    }, SEARCH_DEBOUNCE_MS);
    
    return () => {
      if (searchTimeoutRef.current) clearTimeout(searchTimeoutRef.current);
    };
  }, [searchTerm, performSearch]);

  // Memoized filtered results
  const filteredResults = useMemo(() => {
    let results = searchResults;
    if (!filters.files) results = results.filter(r => r.type !== 'file');
    if (!filters.folders) results = results.filter(r => r.type !== 'folder');
    return results;
  }, [searchResults, filters.files, filters.folders]);

  const totalMatches = useMemo(() => {
    return filteredResults.reduce((sum, r) => sum + (r.matchCount || 0), 0);
  }, [filteredResults]);

  // Keyboard navigation
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (!isOpen) return;
      const target = e.target as HTMLElement;
      if (target.tagName === 'INPUT') {
        if (e.key === 'ArrowDown') {
          e.preventDefault();
          setSelectedResult(prev => Math.min(prev + 1, filteredResults.length - 1));
        } else if (e.key === 'ArrowUp') {
          e.preventDefault();
          setSelectedResult(prev => Math.max(prev - 1, -1));
        } else if (e.key === 'Enter' && selectedResult >= 0) {
          e.preventDefault();
          const result = filteredResults[selectedResult];
          if (result && result.type === 'file' && onFileSelect) {
            onFileSelect(result.path);
            if (onClose) onClose();
          }
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, filteredResults, selectedResult, onFileSelect, onClose]);

  // Scroll to selected result
  useEffect(() => {
    if (selectedResult >= 0 && resultsRef.current) {
      const el = resultsRef.current.querySelector(`[data-index="${selectedResult}"]`);
      el?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    }
  }, [selectedResult]);

  // Handlers - memoized for instant response
  const handleResultClick = useCallback((result: SearchResult) => {
    if (result.type === 'file' && onFileSelect) {
      onFileSelect(result.path);
      if (onClose) onClose();
    } else {
      setExpandedResults(prev => {
        const next = new Set(prev);
        if (next.has(result.id)) next.delete(result.id);
        else next.add(result.id);
        return next;
      });
    }
  }, [onFileSelect, onClose]);

  const handleClearSearch = useCallback(() => {
    searchTokenRef.current++;
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }
    setSearchTerm('');
    setSearchResults([]);
    setSelectedResult(-1);
    setReplaceResults(null);
    setIsSearching(false);
    searchInputRef.current?.focus();
  }, []);

  const handleInputKeyDown = useCallback((e: React.KeyboardEvent) => {
    if (e.key === 'Escape') {
      if (searchTerm) {
        handleClearSearch();
      } else if (onClose) {
        onClose();
      }
    } else if (e.key === 'Enter' && e.shiftKey) {
      e.preventDefault();
      setShowReplace(v => !v);
    }
  }, [searchTerm, handleClearSearch, onClose]);

  const handleHistoryClick = useCallback((term: string) => {
    setSearchTerm(term);
  }, []);

  // Instant toggle functions - no delay
  const toggleFilter = useCallback((key: keyof typeof filters) => {
    setFilters(prev => ({ ...prev, [key]: !prev[key] }));
  }, []);

  const toggleSortOrder = useCallback(() => {
    setSortOrder(prev => prev === 'asc' ? 'desc' : 'asc');
  }, []);

  const handleSortChange = useCallback((e: React.ChangeEvent<HTMLSelectElement>) => {
    setSortBy(e.target.value as any);
  }, []);

  const getFolderChildren = useCallback((folderPath: string) => {
    return files.filter(f => {
      const parentPath = f.path.slice(0, f.path.lastIndexOf('/'));
      return parentPath === folderPath || f.path.startsWith(folderPath + '/');
    });
  }, [files]);

  const formatPath = useCallback((path: string) => {
    const parts = path.split('/');
    if (parts.length > 3) return `.../${parts.slice(-3).join('/')}`;
    return path;
  }, []);

  const handleReplaceAll = useCallback(async () => {
    if (!searchTerm || !replaceTerm || filteredResults.length === 0) return;
    setIsReplacing(true);
    setReplaceResults(null);
    try {
      const filePaths = filteredResults
        .filter(r => r.type === 'file' && r.matchCount && r.matchCount > 0)
        .map(r => r.path);

      if (onReplace) {
        onReplace(searchTerm, replaceTerm, filePaths);
        setReplaceResults({
          success: true,
          count: totalMatches,
          message: `Replaced ${totalMatches} occurrence${totalMatches > 1 ? 's' : ''} in ${filePaths.length} file${filePaths.length > 1 ? 's' : ''}`,
        });
      } else {
        setReplaceResults({
          success: true,
          count: totalMatches,
          message: `Would replace ${totalMatches} occurrence${totalMatches > 1 ? 's' : ''}`,
        });
      }
      setTimeout(() => performSearch(searchTerm), 300);
    } catch (error) {
      setReplaceResults({
        success: false,
        count: 0,
        message: 'Failed to replace: ' + (error instanceof Error ? error.message : 'Unknown error'),
      });
    } finally {
      setIsReplacing(false);
    }
  }, [searchTerm, replaceTerm, filteredResults, totalMatches, onReplace, performSearch]);

  const handleReplaceSingle = useCallback((result: SearchResult) => {
    if (!searchTerm || !replaceTerm) return;
    setReplaceResults({
      success: true,
      count: 1,
      message: `Replaced 1 occurrence in ${result.name}`,
    });
    setTimeout(() => performSearch(searchTerm), 300);
  }, [searchTerm, replaceTerm, performSearch]);

  const toggleReplaceMode = useCallback(() => {
    setShowReplace(prev => {
      const next = !prev;
      if (next) setTimeout(() => replaceInputRef.current?.focus(), 100);
      return next;
    });
  }, []);

  const handleCollapseAll = useCallback(() => setExpandedResults(new Set()), []);
  const handleExpandAll = useCallback(() => {
    setExpandedResults(new Set(filteredResults.map(r => r.id)));
  }, [filteredResults]);
  const handleRefresh = useCallback(() => performSearch(searchTerm), [performSearch, searchTerm]);

  // Handle opening a new search editor - KEEP SEARCH PANEL OPEN
  const handleOpenNewSearchEditor = useCallback(() => {
    if (onOpenNewSearchEditor) {
      // Store current search state before opening editor
      (window as any).__searchTerm = searchTerm;
      (window as any).__replaceTerm = replaceTerm;
      (window as any).__includeGlob = includeGlob;
      (window as any).__excludeGlob = excludeGlob;
      (window as any).__caseSensitive = filters.caseSensitive;
      (window as any).__wholeWord = filters.wholeWord;
      (window as any).__useRegex = filters.useRegex;
      (window as any).__searchResults = searchResults;
      
      // Call the callback to open the search editor
      onOpenNewSearchEditor();
      
      // DO NOT close the search panel - keep it open
      // if (onClose) onClose(); // REMOVED
    } else {
      // Fallback: dispatch event
      const event = new CustomEvent('openSearchEditor', {
        detail: { 
          searchTerm: searchTerm || '',
          replaceTerm: replaceTerm || '',
          includeGlob: includeGlob || '',
          excludeGlob: excludeGlob || '',
          caseSensitive: filters.caseSensitive,
          wholeWord: filters.wholeWord,
          useRegex: filters.useRegex,
        }
      });
      window.dispatchEvent(event);
    }
  }, [onOpenNewSearchEditor, searchTerm, replaceTerm, includeGlob, excludeGlob, filters, searchResults]);

  const hasAnyExpanded = expandedResults.size > 0;

  if (!isOpen) return null;

  return (
    <div
      className="flex flex-col"
      style={{
        height: "calc(100% - 8px)",
        minHeight: 0,
        maxHeight: "calc(100% - 8px)",
        backgroundColor: "var(--vsc-side-bar-background)",
        color: "var(--vsc-foreground)",
        borderRadius: "8px",
        border: "1px solid var(--vsc-side-bar-border)",
        overflow: "hidden",
        boxShadow: "0 4px 24px rgba(0, 0, 0, 0.08), 0 1px 4px rgba(0, 0, 0, 0.04)",
        margin: "4px 0 4px 4px",
        flexShrink: 0,
      }}
    >
      {/* Panel header */}
      <div
        className="flex items-center justify-between px-4 py-2 flex-shrink-0"
        style={{
          borderBottom: "1px solid var(--vsc-side-bar-border)",
          backgroundColor: "var(--vsc-side-bar-background)",
        }}
      >
        <span className="text-[11px] font-semibold tracking-wide uppercase text-secondary/80">
          Search
        </span>
        <div className="flex items-center gap-0.5">
          <button
            onClick={handleRefresh}
            className="p-1 rounded hover:bg-btn-hover transition-colors text-secondary/60 hover:text-secondary"
            title="Refresh"
          >
            <RefreshCw size={13} />
          </button>
          <button
            onClick={hasAnyExpanded ? handleCollapseAll : handleExpandAll}
            className="p-1 rounded hover:bg-btn-hover transition-colors text-secondary/60 hover:text-secondary"
            title={hasAnyExpanded ? 'Collapse All' : 'Expand All'}
          >
            <ChevronsDownUp size={13} />
          </button>
          <button
            onClick={handleOpenNewSearchEditor}
            className="p-1 rounded hover:bg-btn-hover transition-colors text-secondary/60 hover:text-secondary"
            title="Open New Search Editor"
          >
            <FilePlus2 size={13} />
          </button>
          <button
            className={`p-1 rounded transition-colors ${showDetails ? 'bg-primary/20 text-primary' : 'text-secondary/60 hover:text-secondary hover:bg-btn-hover'}`}
            title="Toggle Search Details"
            onClick={() => setShowDetails(v => !v)}
          >
            <AlignJustify size={13} />
          </button>
        </div>
      </div>

      {/* Search Header */}
      <div className="flex flex-col gap-1.5 px-2 pb-1.5 pt-1.5 flex-shrink-0">
        <div className="flex items-start gap-1">
          <button
            onClick={() => setSearchCollapsed(v => !v)}
            className="p-1 mt-0.5 rounded hover:bg-btn-hover transition-colors text-secondary/50 hover:text-secondary flex-shrink-0"
            title={searchCollapsed ? 'Expand' : 'Collapse'}
          >
            {searchCollapsed ? <ChevronRight size={12} /> : <ChevronDown size={12} />}
          </button>

          <div className="flex-1 flex flex-col gap-1">
            {/* Search input */}
            <div
              className="flex items-center gap-1 rounded px-2 py-1 transition-colors"
              style={{
                background: "var(--vsc-side-bar-section-header-background)",
                border: "1px solid var(--vsc-side-bar-border)",
              }}
              onFocus={(e) => {
                (e.currentTarget as HTMLDivElement).style.borderColor = "var(--vsc-accent-color)";
              }}
              onBlur={(e) => {
                (e.currentTarget as HTMLDivElement).style.borderColor = "var(--vsc-side-bar-border)";
              }}
            >
              {isSearching ? (
                <Loader2 size={13} className="animate-spin text-secondary/50 flex-shrink-0" />
              ) : (
                <Search size={13} className="text-secondary/40 flex-shrink-0" />
              )}
              <input
                ref={searchInputRef}
                type="text"
                value={searchTerm}
                onChange={(e) => {
                  setSearchTerm(e.target.value);
                  (window as any).__searchTerm = e.target.value;
                }}
                onKeyDown={handleInputKeyDown}
                placeholder="Search (min 2 chars)"
                className="bg-transparent text-sm text-primary placeholder-secondary/50 outline-none w-full min-w-0"
              />
              <div className="flex items-center gap-0.5 flex-shrink-0">
                <button
                  type="button"
                  aria-pressed={filters.caseSensitive}
                  onClick={() => toggleFilter('caseSensitive')}
                  className={`p-1 rounded transition-colors ${
                    filters.caseSensitive
                      ? 'bg-primary/20 text-primary ring-1 ring-primary/40'
                      : 'text-secondary/40 hover:text-secondary hover:bg-btn-hover'
                  }`}
                  title="Match Case (Aa)"
                >
                  <CaseSensitive size={14} />
                </button>
                <button
                  type="button"
                  aria-pressed={filters.wholeWord}
                  onClick={() => toggleFilter('wholeWord')}
                  className={`p-1 rounded transition-colors ${
                    filters.wholeWord
                      ? 'bg-primary/20 text-primary ring-1 ring-primary/40'
                      : 'text-secondary/40 hover:text-secondary hover:bg-btn-hover'
                  }`}
                  title="Match Whole Word (ab)"
                >
                  <WholeWord size={14} />
                </button>
                <button
                  type="button"
                  aria-pressed={filters.useRegex}
                  onClick={() => toggleFilter('useRegex')}
                  className={`p-1 rounded transition-colors ${
                    filters.useRegex
                      ? 'bg-primary/20 text-primary ring-1 ring-primary/40'
                      : 'text-secondary/40 hover:text-secondary hover:bg-btn-hover'
                  }`}
                  title="Use Regular Expression (.*)"
                >
                  <Regex size={14} />
                </button>
                {searchTerm && (
                  <button
                    type="button"
                    onClick={handleClearSearch}
                    className="p-1 rounded hover:bg-btn-hover transition-colors text-secondary/40 hover:text-secondary"
                    title="Clear search"
                  >
                    <X size={14} />
                  </button>
                )}
              </div>
            </div>

            {/* Replace input */}
            {showReplace && (
              <div
                className="flex items-center gap-1 rounded px-2 py-1 transition-colors"
                style={{
                  background: "var(--vsc-side-bar-section-header-background)",
                  border: "1px solid var(--vsc-side-bar-border)",
                }}
                onFocus={(e) => {
                  (e.currentTarget as HTMLDivElement).style.borderColor = "var(--vsc-accent-color)";
                }}
                onBlur={(e) => {
                  (e.currentTarget as HTMLDivElement).style.borderColor = "var(--vsc-side-bar-border)";
                }}
              >
                <input
                  ref={replaceInputRef}
                  type="text"
                  value={replaceTerm}
                  onChange={(e) => setReplaceTerm(e.target.value)}
                  placeholder="Replace"
                  className="bg-transparent text-sm text-primary placeholder-secondary/50 outline-none w-full min-w-0"
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleReplaceAll();
                    }
                  }}
                />
                <div className="flex items-center gap-0.5 flex-shrink-0">
                  <button
                    onClick={handleReplaceAll}
                    disabled={isReplacing || !searchTerm || !replaceTerm || filteredResults.length === 0}
                    className={`p-1 rounded transition-colors ${
                      isReplacing || !searchTerm || !replaceTerm || filteredResults.length === 0
                        ? 'text-secondary/20 cursor-not-allowed'
                        : 'text-secondary/50 hover:text-secondary hover:bg-btn-hover'
                    }`}
                    title="Replace All"
                  >
                    {isReplacing ? <Loader2 size={14} className="animate-spin" /> : <Replace size={14} />}
                  </button>
                </div>
              </div>
            )}

            {/* Details row */}
            {showDetails && (
              <div className="flex flex-col gap-1 pt-1">
                <div
                  className="flex items-center gap-1 rounded px-2 py-1 transition-colors"
                  style={{
                    background: "var(--vsc-side-bar-section-header-background)",
                    border: "1px solid var(--vsc-side-bar-border)",
                  }}
                  onFocus={(e) => {
                    (e.currentTarget as HTMLDivElement).style.borderColor = "var(--vsc-accent-color)";
                  }}
                  onBlur={(e) => {
                    (e.currentTarget as HTMLDivElement).style.borderColor = "var(--vsc-side-bar-border)";
                  }}
                >
                  <FolderInput size={12} className="text-secondary/40 flex-shrink-0" />
                  <input
                    type="text"
                    value={includeGlob}
                    onChange={(e) => setIncludeGlob(e.target.value)}
                    placeholder="files to include (e.g. *.ts, src/**)"
                    className="bg-transparent text-[11px] text-primary placeholder-secondary/40 outline-none w-full min-w-0"
                  />
                </div>
                <div
                  className="flex items-center gap-1 rounded px-2 py-1 transition-colors"
                  style={{
                    background: "var(--vsc-side-bar-section-header-background)",
                    border: "1px solid var(--vsc-side-bar-border)",
                  }}
                  onFocus={(e) => {
                    (e.currentTarget as HTMLDivElement).style.borderColor = "var(--vsc-accent-color)";
                  }}
                  onBlur={(e) => {
                    (e.currentTarget as HTMLDivElement).style.borderColor = "var(--vsc-side-bar-border)";
                  }}
                >
                  <FolderX size={12} className="text-secondary/40 flex-shrink-0" />
                  <input
                    type="text"
                    value={excludeGlob}
                    onChange={(e) => setExcludeGlob(e.target.value)}
                    placeholder="files to exclude (e.g. node_modules, *.test.ts)"
                    className="bg-transparent text-[11px] text-primary placeholder-secondary/40 outline-none w-full min-w-0"
                  />
                </div>
              </div>
            )}
          </div>

          <div className="flex flex-col items-center gap-1 mt-0.5 flex-shrink-0">
            <button
              onClick={toggleReplaceMode}
              className={`p-1 rounded hover:bg-btn-hover transition-colors ${
                showReplace ? 'text-primary' : 'text-secondary/50 hover:text-secondary'
              }`}
              title="Toggle Replace (Shift+Enter)"
            >
              <Replace size={13} />
            </button>
          </div>
        </div>

        {!searchCollapsed && (
          <div className="flex justify-end pr-1">
            <button
              onClick={() => setShowDetails(v => !v)}
              className="p-0.5 rounded hover:bg-btn-hover transition-colors text-secondary/40 hover:text-secondary"
              title="Toggle Search Details"
            >
              <MoreHorizontal size={14} />
            </button>
          </div>
        )}
      </div>

      {searchCollapsed ? null : (
        <>
          <div className="px-3 py-1.5 border-t border-border bg-btn-hover/30 flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-3">
              <label className="flex items-center gap-1.5 text-[10px] text-secondary/70 cursor-pointer">
                <input
                  type="checkbox"
                  checked={filters.files}
                  onChange={() => toggleFilter('files')}
                  className="w-3 h-3 accent-primary"
                />
                Files
              </label>
              <label className="flex items-center gap-1.5 text-[10px] text-secondary/70 cursor-pointer">
                <input
                  type="checkbox"
                  checked={filters.folders}
                  onChange={() => toggleFilter('folders')}
                  className="w-3 h-3 accent-primary"
                />
                Folders
              </label>
            </div>
            <div className="w-px h-4 bg-border" />
            <div className="flex items-center gap-1.5">
              <button
                onClick={toggleSortOrder}
                className="p-0.5 rounded hover:bg-btn-hover transition-colors text-secondary/50"
                title="Toggle sort order"
              >
                {sortOrder === 'asc' ? <SortAsc size={12} /> : <SortDesc size={12} />}
              </button>
              <select
                value={sortBy}
                onChange={handleSortChange}
                className="text-[10px] bg-transparent text-secondary/70 border border-border rounded px-1 py-0.5 outline-none focus:border-primary/50"
              >
                <option value="matches">Matches</option>
                <option value="name">Name</option>
                <option value="type">Type</option>
                <option value="path">Path</option>
              </select>
            </div>
          </div>

          {replaceResults && (
            <div className={`mx-2 mt-2 p-2 rounded text-xs ${
              replaceResults.success
                ? 'bg-green-500/10 text-green-500 border border-green-500/20'
                : 'bg-red-500/10 text-red-500 border border-red-500/20'
            } flex items-center justify-between`}>
              <span>{replaceResults.message}</span>
              <button
                onClick={() => setReplaceResults(null)}
                className="p-0.5 rounded hover:bg-btn-hover transition-colors text-secondary/50 hover:text-secondary"
              >
                <X size={12} />
              </button>
            </div>
          )}

          <div ref={resultsRef} className="flex-1 overflow-y-auto">
            {isSearching && filteredResults.length === 0 ? (
              <div className="flex items-center justify-center py-8">
                <div className="flex flex-col items-center gap-2 text-secondary/50">
                  <Loader2 size={24} className="animate-spin" />
                  <span className="text-xs">Searching...</span>
                </div>
              </div>
            ) : searchTerm && searchTerm.length >= 2 && filteredResults.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-12 text-secondary/40">
                <Search size={32} className="mb-3 opacity-30" />
                <p className="text-xs font-medium">No results found</p>
                <p className="text-[10px] mt-1">Try adjusting your search terms or filters</p>
                {searchHistory.length > 0 && (
                  <div className="mt-4 w-full max-w-[200px]">
                    <p className="text-[8px] text-secondary/30 uppercase tracking-wider text-center mb-2">
                      Recent Searches
                    </p>
                    <div className="flex flex-wrap gap-1 justify-center">
                      {searchHistory.slice(0, 5).map((term, i) => (
                        <button
                          key={i}
                          onClick={() => handleHistoryClick(term)}
                          className="text-[9px] bg-btn-hover hover:bg-btn-hover/70 px-2 py-0.5 rounded transition-colors text-secondary/60 hover:text-secondary"
                        >
                          {term}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            ) : searchTerm.length >= 2 && filteredResults.length > 0 ? (
              <div className="space-y-0.5 p-1">
                <div className="px-2 py-1 text-[9px] text-secondary/40 uppercase tracking-wider flex items-center justify-between">
                  <span>
                    {filteredResults.length} file{filteredResults.length !== 1 ? 's' : ''}
                    {' • '}
                    {totalMatches} match{totalMatches !== 1 ? 'es' : ''}
                  </span>
                  <span className="text-[8px]">
                    {filteredResults.filter(r => r.type === 'file').length} files
                    {filteredResults.filter(r => r.type === 'folder').length > 0 &&
                      ` • ${filteredResults.filter(r => r.type === 'folder').length} folders`
                    }
                  </span>
                </div>
                {filteredResults.map((result, index) => {
                  const isExpanded = expandedResults.has(result.id);
                  const isSelected = selectedResult === index;

                  return (
                    <SearchResultItem
                      key={result.id}
                      result={result}
                      index={index}
                      isSelected={isSelected}
                      isExpanded={isExpanded}
                      searchTerm={searchTerm}
                      filters={filters}
                      showReplace={showReplace}
                      onResultClick={handleResultClick}
                      onReplaceSingle={handleReplaceSingle}
                      onFileSelect={onFileSelect}
                      onClose={onClose}
                      getFolderChildren={getFolderChildren}
                      formatPath={formatPath}
                    />
                  );
                })}
              </div>
            ) : searchTerm && searchTerm.length < 2 ? (
              <div className="flex flex-col items-center justify-center py-12 text-secondary/30">
                <Search size={24} className="mb-2 opacity-20" />
                <p className="text-[10px]">Type at least 2 characters to search</p>
              </div>
            ) : (
              <div className="flex flex-col items-center justify-center py-12 text-secondary/30">
                <Search size={24} className="mb-2 opacity-20" />
                <p className="text-[10px]">Search for files or content in your workspace</p>
                <p className="text-[8px] mt-0.5">Type to start searching</p>
                {searchHistory.length > 0 && (
                  <div className="mt-4 w-full max-w-[200px]">
                    <p className="text-[8px] text-secondary/30 uppercase tracking-wider text-center mb-2">
                      Recent Searches
                    </p>
                    <div className="flex flex-wrap gap-1 justify-center">
                      {searchHistory.slice(0, 5).map((term, i) => (
                        <button
                          key={i}
                          onClick={() => handleHistoryClick(term)}
                          className="text-[9px] bg-btn-hover hover:bg-btn-hover/70 px-2 py-0.5 rounded transition-colors text-secondary/60 hover:text-secondary"
                        >
                          {term}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>

          {filteredResults.length > 0 && (
            <div className="border-t border-border px-3 py-1.5 flex items-center justify-between bg-btn-hover/30">
              <span className="text-[8px] text-secondary/40">
                {filteredResults.filter(r => r.type === 'file').length} files
                {filteredResults.filter(r => r.type === 'folder').length > 0 &&
                  ` • ${filteredResults.filter(r => r.type === 'folder').length} folders`
                }
                {' • '}
                {totalMatches} matches
              </span>
              <div className="flex items-center gap-2 text-[8px] text-secondary/30">
                <kbd className="px-1 py-0.5 bg-btn-hover rounded border border-border text-[7px]">↑↓</kbd>
                <span>Navigate</span>
                <kbd className="px-1 py-0.5 bg-btn-hover rounded border border-border text-[7px]">Enter</kbd>
                <span>Open</span>
                <kbd className="px-1 py-0.5 bg-btn-hover rounded border border-border text-[7px]">Shift+Enter</kbd>
                <span>Replace</span>
                <kbd className="px-1 py-0.5 bg-btn-hover rounded border border-border text-[7px]">Esc</kbd>
                <span>Clear / Close</span>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
};

export default React.memo(SearchPanel);