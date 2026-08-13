// src/renderer/components/ide/SearchEditor.tsx

import React, { useState, useCallback, useEffect, useRef } from 'react';
import {
  Search,
  X,
  File,
  CaseSensitive,
  WholeWord,
  Regex,
  Replace,
  Loader2,
  ChevronDown,
  ChevronRight,
} from 'lucide-react';

interface SearchMatch {
  line: number;
  text: string;
  preview: string;
  column?: number;
  matchStart?: number;
  matchEnd?: number;
  lineMatchStart?: number;
  lineMatchEnd?: number;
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

interface SearchEditorProps {
  searchTerm?: string;
  replaceTerm?: string;
  includeGlob?: string;
  excludeGlob?: string;
  caseSensitive?: boolean;
  wholeWord?: boolean;
  useRegex?: boolean;
  onClose?: () => void;
  onSearch?: (term: string) => void;
  onFileSelect?: (path: string, line?: number) => void;
  files?: Array<{ id: string; name: string; path: string; type: 'file' | 'folder' }>;
  fileContent?: Record<string, string>;
  onContentLoaded?: (path: string, content: string) => void;
  onSave?: (content: string) => void;
}

const MAX_MATCHES_PER_FILE = 20;
const MAX_CHARS_SCANNED = 20000;
const FETCH_BATCH_SIZE = 20;

// Memoized file icon component
const FileIcon = React.memo(({ filename, size = 14 }: { filename: string; size?: number }) => {
  const ext = filename.split('.').pop()?.toLowerCase() || '';
  const iconProps = { size, className: 'flex-shrink-0' };

  if (['js', 'jsx', 'ts', 'tsx', 'mjs', 'cjs'].includes(ext)) return <File {...iconProps} className="text-yellow-500 flex-shrink-0" />;
  if (['py', 'pyw', 'pyx'].includes(ext)) return <File {...iconProps} className="text-blue-500 flex-shrink-0" />;
  if (['java', 'class', 'jar'].includes(ext)) return <File {...iconProps} className="text-red-500 flex-shrink-0" />;
  if (['go', 'mod'].includes(ext)) return <File {...iconProps} className="text-cyan-500 flex-shrink-0" />;
  if (['rs'].includes(ext)) return <File {...iconProps} className="text-orange-500 flex-shrink-0" />;
  if (['rb'].includes(ext)) return <File {...iconProps} className="text-red-500 flex-shrink-0" />;
  if (['php'].includes(ext)) return <File {...iconProps} className="text-purple-500 flex-shrink-0" />;
  if (['swift'].includes(ext)) return <File {...iconProps} className="text-orange-500 flex-shrink-0" />;
  if (['kt', 'kts'].includes(ext)) return <File {...iconProps} className="text-purple-500 flex-shrink-0" />;
  if (['c', 'cpp', 'h', 'hpp', 'cc', 'cxx'].includes(ext)) return <File {...iconProps} className="text-blue-500 flex-shrink-0" />;
  if (['cs'].includes(ext)) return <File {...iconProps} className="text-purple-500 flex-shrink-0" />;
  if (['html', 'htm', 'xhtml'].includes(ext)) return <File {...iconProps} className="text-orange-500 flex-shrink-0" />;
  if (['css', 'scss', 'sass', 'less', 'styl'].includes(ext)) return <File {...iconProps} className="text-pink-500 flex-shrink-0" />;
  if (['json', 'xml', 'yaml', 'yml', 'toml'].includes(ext)) return <File {...iconProps} className="text-yellow-500 flex-shrink-0" />;
  if (['sql', 'db', 'sqlite'].includes(ext)) return <File {...iconProps} className="text-blue-500 flex-shrink-0" />;
  if (['md', 'markdown', 'txt', 'text'].includes(ext)) return <File {...iconProps} className="text-gray-400 flex-shrink-0" />;
  if (['jpg', 'jpeg', 'png', 'gif', 'bmp', 'svg', 'webp', 'ico'].includes(ext)) return <File {...iconProps} className="text-green-500 flex-shrink-0" />;
  if (['mp4', 'webm', 'avi', 'mov', 'wmv', 'flv', 'mkv'].includes(ext)) return <File {...iconProps} className="text-purple-500 flex-shrink-0" />;
  if (['zip', 'rar', '7z', 'tar', 'gz', 'bz2'].includes(ext)) return <File {...iconProps} className="text-yellow-500 flex-shrink-0" />;
  if (['env', 'conf', 'config', 'ini', 'cfg'].includes(ext)) return <File {...iconProps} className="text-gray-400 flex-shrink-0" />;
  if (['lock'].includes(ext)) return <File {...iconProps} className="text-gray-400 flex-shrink-0" />;
  return <File {...iconProps} className="text-secondary/50 flex-shrink-0" />;
});

FileIcon.displayName = 'FileIcon';

/**
 * All colors below are pulled from CSS custom properties set by ThemeService
 * (see src/renderer/modules/theme-manager/services/ThemeService.ts), so this
 * component re-themes fully and instantly — including for CRT-style themes
 * that rely on --vsc-* values for glow/scanline tinting — without needing any
 * component-level theme awareness or re-render.
 */
const panelStyle: React.CSSProperties = {
  background: 'var(--vsc-side-bar-background)',
  backdropFilter: 'blur(8px)',
  borderRadius: '12px',
  margin: '4px',
  border: '1px solid var(--vsc-side-bar-border)',
  boxShadow: '0 4px 24px rgba(0, 0, 0, 0.08), 0 1px 4px rgba(0, 0, 0, 0.04)',
  overflow: 'hidden',
  color: 'var(--vsc-foreground)',
};

const headerStyle: React.CSSProperties = {
  backdropFilter: 'blur(4px)',
  background: 'var(--vsc-side-bar-section-header-background)',
  borderBottom: '1px solid var(--vsc-side-bar-border)',
};

const inputWrapperStyle: React.CSSProperties = {
  background: 'var(--vsc-quick-input-background)',
  backdropFilter: 'blur(4px)',
  border: '1px solid var(--vsc-input-border)',
};

const globWrapperStyle: React.CSSProperties = {
  background: 'var(--vsc-quick-input-background)',
  backdropFilter: 'blur(4px)',
  border: '1px solid var(--vsc-input-border)',
  opacity: 0.85,
};

const resultCardStyle: React.CSSProperties = {
  border: '1px solid var(--vsc-side-bar-border)',
  background: 'var(--vsc-editor-background)',
};

const toggleActiveStyle: React.CSSProperties = {
  background: 'color-mix(in srgb, var(--vsc-focus-border) 20%, transparent)',
  color: 'var(--vsc-focus-border)',
};

const toggleInactiveStyle: React.CSSProperties = {
  color: 'var(--vsc-description-foreground)',
};

const highlightStyle: React.CSSProperties = {
  background: 'color-mix(in srgb, var(--vsc-terminal-green, var(--vsc-focus-border)) 25%, transparent)',
  color: 'var(--vsc-focus-border)',
  outline: '1px solid color-mix(in srgb, var(--vsc-focus-border) 40%, transparent)',
};

const SearchEditor: React.FC<SearchEditorProps> = ({
  searchTerm: initialSearchTerm = '',
  replaceTerm: initialReplaceTerm = '',
  includeGlob: initialIncludeGlob = '',
  excludeGlob: initialExcludeGlob = '',
  caseSensitive: initialCaseSensitive = false,
  wholeWord: initialWholeWord = false,
  useRegex: initialUseRegex = false,
  onClose,
  onSearch,
  onFileSelect,
  files = [],
  fileContent = {},
  onContentLoaded,
  onSave,
}) => {
  const [searchTerm, setSearchTerm] = useState(initialSearchTerm);
  const [replaceTerm, setReplaceTerm] = useState(initialReplaceTerm);
  const [isSearching, setIsSearching] = useState(false);
  const [searchResults, setSearchResults] = useState<SearchResult[]>([]);
  const [showReplace, setShowReplace] = useState(false);
  const [caseSensitive, setCaseSensitive] = useState(initialCaseSensitive);
  const [wholeWord, setWholeWord] = useState(initialWholeWord);
  const [useRegex, setUseRegex] = useState(initialUseRegex);
  const [includeGlob, setIncludeGlob] = useState(initialIncludeGlob);
  const [excludeGlob, setExcludeGlob] = useState(initialExcludeGlob);
  const [totalMatches, setTotalMatches] = useState(0);
  const [totalFiles, setTotalFiles] = useState(0);
  const [scannedCount, setScannedCount] = useState(0);
  const [scanTotal, setScanTotal] = useState(0);
  const [expandedFiles, setExpandedFiles] = useState<Set<string>>(new Set());

  const searchTimeoutRef = useRef<ReturnType<typeof setTimeout>>();
  const resultsRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const diskCacheRef = useRef<Record<string, string>>({});
  const searchRunIdRef = useRef(0);
  const allResultsRef = useRef<SearchResult[]>([]);

  useEffect(() => {
    setTimeout(() => searchInputRef.current?.focus(), 100);
  }, []);

  const getFileContent = useCallback(
    async (path: string): Promise<string> => {
      if (fileContent[path] !== undefined) return fileContent[path];
      if (diskCacheRef.current[path] !== undefined) return diskCacheRef.current[path];

      const api = (window as any).electronAPI;
      if (!api?.readFile) return '';

      try {
        const result = await api.readFile(path);
        const text = result?.success ? result.content ?? '' : '';
        diskCacheRef.current[path] = text;
        onContentLoaded?.(path, text);
        return text;
      } catch {
        diskCacheRef.current[path] = '';
        return '';
      }
    },
    [fileContent, onContentLoaded]
  );

  const buildLineIndex = (content: string) => {
    const lineStarts: number[] = [0];
    for (let i = 0; i < content.length; i++) {
      if (content.charCodeAt(i) === 10) lineStarts.push(i + 1);
    }
    return lineStarts;
  };

  const lineNumberForOffset = (lineStarts: number[], offset: number): number => {
    let lo = 0;
    let hi = lineStarts.length - 1;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (lineStarts[mid] <= offset) lo = mid;
      else hi = mid - 1;
    }
    return lo;
  };

  const findMatchesInContent = useCallback(
    (content: string, rawTerm: string, regex: RegExp | null, searchTerms: string[]): SearchMatch[] => {
      const matches: SearchMatch[] = [];
      const searchContent = content.length > MAX_CHARS_SCANNED ? content.substring(0, MAX_CHARS_SCANNED) : content;
      const lineStarts = buildLineIndex(searchContent);

      const pushMatch = (foundIndex: number, matchLen: number) => {
        const lineIdx = lineNumberForOffset(lineStarts, foundIndex);
        const lineStartIdx = lineStarts[lineIdx];
        const lineEndIdx = lineIdx + 1 < lineStarts.length ? lineStarts[lineIdx + 1] - 1 : searchContent.length;
        const lineContent = searchContent.slice(lineStartIdx, lineEndIdx);
        const trimmedLine = lineContent.length > 500 ? lineContent.slice(0, 500) : lineContent.trim();
        const leadingTrim = lineContent.length - lineContent.trimStart().length;
        const colInLine = foundIndex - lineStartIdx;
        const matchStartInTrimmed = Math.max(0, colInLine - leadingTrim);

        matches.push({
          line: lineIdx + 1,
          text: trimmedLine,
          preview: '',
          column: colInLine + 1,
          matchStart: foundIndex,
          matchEnd: foundIndex + matchLen,
          lineMatchStart: matchStartInTrimmed,
          lineMatchEnd: matchStartInTrimmed + matchLen,
        });
      };

      if (regex) {
        const re = new RegExp(regex.source, regex.flags.includes('g') ? regex.flags : regex.flags + 'g');
        re.lastIndex = 0;
        let match: RegExpExecArray | null;
        let iterations = 0;
        const MAX_ITER = MAX_MATCHES_PER_FILE * 50;
        while (
          (match = re.exec(searchContent)) !== null &&
          matches.length < MAX_MATCHES_PER_FILE &&
          iterations++ < MAX_ITER
        ) {
          pushMatch(match.index, match[0].length);
          if (match[0].length === 0) re.lastIndex++;
        }
        return matches;
      }

      const contentCmp = caseSensitive ? searchContent : searchContent.toLowerCase();

      for (const t of searchTerms) {
        if (!t) continue;
        let foundIndex = contentCmp.indexOf(t);
        while (foundIndex !== -1 && matches.length < MAX_MATCHES_PER_FILE) {
          pushMatch(foundIndex, t.length);
          foundIndex = contentCmp.indexOf(t, foundIndex + 1);
        }
      }
      return matches;
    },
    [caseSensitive]
  );

  const performSearch = useCallback(
    async (term: string) => {
      const runId = ++searchRunIdRef.current;
      allResultsRef.current = [];

      if (!term || term.length < 2) {
        setSearchResults([]);
        setTotalMatches(0);
        setTotalFiles(0);
        setScannedCount(0);
        setScanTotal(0);
        return;
      }

      const rawTerm = term.trim();
      const lowerTerm = caseSensitive ? rawTerm : rawTerm.toLowerCase();
      const searchTerms = lowerTerm.split(/\s+/).filter((t) => t.length > 0);

      let regex: RegExp | null = null;
      if (useRegex) {
        try {
          regex = new RegExp(rawTerm, caseSensitive ? 'g' : 'gi');
        } catch {
          regex = null;
        }
      } else if (wholeWord) {
        const escaped = rawTerm.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        regex = new RegExp(`\\b${escaped}\\b`, caseSensitive ? 'g' : 'gi');
      }

      let filteredFiles = files.filter((f) => f.type === 'file');

      if (includeGlob) {
        const includePatterns = includeGlob.split(',').map((g) => g.trim()).filter(Boolean);
        if (includePatterns.length > 0) {
          filteredFiles = filteredFiles.filter((f) =>
            includePatterns.some((p) => f.path.toLowerCase().includes(p.toLowerCase()))
          );
        }
      }

      if (excludeGlob) {
        const excludePatterns = excludeGlob.split(',').map((g) => g.trim()).filter(Boolean);
        if (excludePatterns.length > 0) {
          filteredFiles = filteredFiles.filter(
            (f) => !excludePatterns.some((p) => f.path.toLowerCase().includes(p.toLowerCase()))
          );
        }
      }

      setIsSearching(true);
      setScanTotal(filteredFiles.length);
      setScannedCount(0);

      const results: SearchResult[] = [];

      for (let i = 0; i < filteredFiles.length; i += FETCH_BATCH_SIZE) {
        if (searchRunIdRef.current !== runId) return;

        const batch = filteredFiles.slice(i, i + FETCH_BATCH_SIZE);
        const batchContents = await Promise.all(batch.map((f) => getFileContent(f.path)));

        if (searchRunIdRef.current !== runId) return;

        batch.forEach((file, idx) => {
          const content = batchContents[idx];
          if (!content) return;

          const matches = findMatchesInContent(content, rawTerm, regex, searchTerms);
          if (matches.length > 0) {
            const existingIndex = results.findIndex((r) => r.id === file.id);
            if (existingIndex !== -1) {
              results[existingIndex].matches = [
                ...(results[existingIndex].matches || []),
                ...matches,
              ];
              results[existingIndex].matchCount = results[existingIndex].matches?.length || 0;
            } else {
              results.push({
                id: file.id,
                name: file.name,
                path: file.path,
                type: file.type,
                matches,
                matchCount: matches.length,
              });
            }
          }
        });

        const sorted = [...results].sort((a, b) => a.path.localeCompare(b.path));
        allResultsRef.current = sorted;
        setSearchResults(sorted);
        setTotalMatches(sorted.reduce((sum, r) => sum + (r.matchCount || 0), 0));
        setTotalFiles(sorted.length);
        setScannedCount(Math.min(i + FETCH_BATCH_SIZE, filteredFiles.length));
      }

      if (searchRunIdRef.current !== runId) return;
      setIsSearching(false);
      if (onSearch) onSearch(term);
    },
    [files, includeGlob, excludeGlob, caseSensitive, wholeWord, useRegex, getFileContent, findMatchesInContent, onSearch]
  );

  useEffect(() => {
    if (searchTimeoutRef.current) clearTimeout(searchTimeoutRef.current);
    searchTimeoutRef.current = setTimeout(() => {
      void performSearch(searchTerm);
    }, 300);
    return () => {
      if (searchTimeoutRef.current) clearTimeout(searchTimeoutRef.current);
    };
  }, [searchTerm, caseSensitive, wholeWord, useRegex, includeGlob, excludeGlob]);

  const handleLineClick = (path: string, line: number) => {
    if (onFileSelect) {
      onFileSelect(path, line);
    }
  };

  const handleReplaceAll = () => {
    const filePaths = searchResults.map((r) => r.path);
    if (onSave) {
      onSave(
        JSON.stringify({
          type: 'replace',
          searchTerm,
          replaceTerm,
          filePaths,
          count: totalMatches,
        })
      );
    }
  };

  const toggleFileExpand = (fileId: string) => {
    setExpandedFiles((prev) => {
      const newSet = new Set(prev);
      if (newSet.has(fileId)) {
        newSet.delete(fileId);
      } else {
        newSet.add(fileId);
      }
      return newSet;
    });
  };

  const renderLineWithHighlight = (match: SearchMatch) => {
    const { text, lineMatchStart, lineMatchEnd } = match;
    if (
      lineMatchStart === undefined ||
      lineMatchEnd === undefined ||
      lineMatchStart < 0 ||
      lineMatchEnd > text.length ||
      lineMatchStart >= lineMatchEnd
    ) {
      return <span>{text}</span>;
    }
    return (
      <>
        {text.slice(0, lineMatchStart)}
        <span className="rounded-sm px-[1px]" style={highlightStyle}>
          {text.slice(lineMatchStart, lineMatchEnd)}
        </span>
        {text.slice(lineMatchEnd)}
      </>
    );
  };

  return (
    <div className="h-full w-full flex flex-col" style={panelStyle}>
      {/* Search Header */}
      <div className="flex-shrink-0 px-4 py-3" style={headerStyle}>
        {/* Search Input Row */}
        <div className="flex items-center gap-2">
          <div className="flex-1 flex items-center gap-2 px-3 py-2 rounded-lg transition-all duration-100" style={inputWrapperStyle}>
            <Search size={16} style={{ color: 'var(--vsc-description-foreground)' }} className="flex-shrink-0" />
            <input
              ref={searchInputRef}
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search"
              className="bg-transparent text-sm outline-none w-full"
              style={{ color: 'var(--vsc-foreground)' }}
            />
            <div className="flex items-center gap-1">
              <button
                onClick={() => setCaseSensitive(!caseSensitive)}
                className="p-1 rounded transition-colors"
                style={caseSensitive ? toggleActiveStyle : toggleInactiveStyle}
                title="Match Case (Aa)"
              >
                <CaseSensitive size={15} />
              </button>
              <button
                onClick={() => setWholeWord(!wholeWord)}
                className="p-1 rounded transition-colors"
                style={wholeWord ? toggleActiveStyle : toggleInactiveStyle}
                title="Match Whole Word (ab)"
              >
                <WholeWord size={15} />
              </button>
              <button
                onClick={() => setUseRegex(!useRegex)}
                className="p-1 rounded transition-colors"
                style={useRegex ? toggleActiveStyle : toggleInactiveStyle}
                title="Use Regular Expression (.*)"
              >
                <Regex size={15} />
              </button>
              {searchTerm && (
                <button
                  onClick={() => {
                    setSearchTerm('');
                    setSearchResults([]);
                    setTotalMatches(0);
                    setTotalFiles(0);
                    searchInputRef.current?.focus();
                  }}
                  className="p-1 rounded transition-colors"
                  style={toggleInactiveStyle}
                >
                  <X size={15} />
                </button>
              )}
            </div>
          </div>

          <button
            onClick={() => setShowReplace(!showReplace)}
            className="p-2 rounded-lg transition-colors"
            style={showReplace ? toggleActiveStyle : toggleInactiveStyle}
            title="Toggle Replace"
          >
            <Replace size={16} />
          </button>

          {onClose && (
            <button
              onClick={onClose}
              className="p-2 rounded-lg transition-colors"
              style={toggleInactiveStyle}
              title="Close Search Editor"
            >
              <X size={18} />
            </button>
          )}
        </div>

        {/* Replace Row */}
        {showReplace && (
          <div className="flex items-center gap-2 mt-2">
            <div className="flex-1 flex items-center gap-2 px-3 py-2 rounded-lg transition-all duration-100" style={inputWrapperStyle}>
              <input
                type="text"
                value={replaceTerm}
                onChange={(e) => setReplaceTerm(e.target.value)}
                placeholder="Replace with..."
                className="bg-transparent text-sm outline-none w-full"
                style={{ color: 'var(--vsc-foreground)' }}
              />
            </div>
            <button
              className="px-4 py-2 rounded-lg text-xs font-medium transition-colors"
              style={{
                background: 'var(--vsc-focus-border)',
                color: 'var(--vsc-button-foreground)',
              }}
              onClick={handleReplaceAll}
              onMouseEnter={(e) => {
                e.currentTarget.style.opacity = '0.8';
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.opacity = '1';
              }}
            >
              Replace All
            </button>
          </div>
        )}

        {/* Glob filters */}
        <div className="flex items-center gap-2 mt-2.5">
          <div className="flex-1 flex items-center gap-1.5 px-3 py-1.5 rounded-lg transition-all duration-100" style={globWrapperStyle}>
            <span className="text-[10px] font-medium" style={{ color: 'var(--vsc-description-foreground)' }}>files to include:</span>
            <input
              type="text"
              value={includeGlob}
              onChange={(e) => setIncludeGlob(e.target.value)}
              placeholder="*.ts, src/**"
              className="bg-transparent text-xs outline-none w-full"
              style={{ color: 'var(--vsc-foreground)' }}
            />
          </div>
          <div className="flex-1 flex items-center gap-1.5 px-3 py-1.5 rounded-lg transition-all duration-100" style={globWrapperStyle}>
            <span className="text-[10px] font-medium" style={{ color: 'var(--vsc-description-foreground)' }}>files to exclude:</span>
            <input
              type="text"
              value={excludeGlob}
              onChange={(e) => setExcludeGlob(e.target.value)}
              placeholder="node_modules, *.test.ts"
              className="bg-transparent text-xs outline-none w-full"
              style={{ color: 'var(--vsc-foreground)' }}
            />
          </div>
          <button
            onClick={() => {
              setIncludeGlob('');
              setExcludeGlob('');
            }}
            className="text-xs transition-colors px-2 py-1 rounded"
            style={{ color: 'var(--vsc-description-foreground)' }}
          >
            Clear
          </button>
        </div>
      </div>

      {/* Results - VS Code style with file headers and expandable sections */}
      <div ref={resultsRef} className="flex-1 overflow-y-auto px-4 py-3">
        {searchTerm.length < 2 ? (
          <div className="flex flex-col items-center justify-center h-full" style={{ color: 'var(--vsc-description-foreground)', opacity: 0.5 }}>
            <Search size={32} className="opacity-20 mb-2" />
            <p className="text-xs">Type at least 2 characters to search</p>
          </div>
        ) : searchResults.length === 0 && !isSearching ? (
          <div className="flex flex-col items-center justify-center h-full" style={{ color: 'var(--vsc-description-foreground)', opacity: 0.5 }}>
            <Search size={32} className="opacity-20 mb-2" />
            <p className="text-xs">No results found</p>
            <p className="text-[10px] mt-1 opacity-70">Try adjusting your search terms or filters</p>
          </div>
        ) : (
          <>
            {/* Summary line */}
            <div className="text-xs mb-3 flex items-center gap-2 px-1" style={{ color: 'var(--vsc-description-foreground)' }}>
              {isSearching ? (
                <>
                  <Loader2 size={12} className="animate-spin" style={{ color: 'var(--vsc-focus-border)' }} />
                  <span>
                    Searching{scanTotal > 0 ? ` (${scannedCount}/${scanTotal} files)` : '...'}
                  </span>
                </>
              ) : (
                <span>
                  {totalMatches} result{totalMatches !== 1 ? 's' : ''} — {totalFiles} file
                  {totalFiles !== 1 ? 's' : ''}
                </span>
              )}
            </div>

            {/* Results as file cards - VS Code style */}
            <div className="space-y-3">
              {searchResults.map((result) => {
                const isExpanded = expandedFiles.has(result.id);
                const displayMatches = isExpanded ? result.matches || [] : (result.matches || []).slice(0, 3);
                const hasMore = (result.matches || []).length > 3;

                return (
                  <div key={result.id} className="rounded-lg overflow-hidden" style={resultCardStyle}>
                    {/* File Header - clickable to expand/collapse */}
                    <div
                      className="flex items-center gap-2 px-3 py-2 cursor-pointer transition-colors"
                      onClick={() => toggleFileExpand(result.id)}
                    >
                      <button className="transition-colors" style={{ color: 'var(--vsc-description-foreground)' }}>
                        {isExpanded ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
                      </button>
                      <FileIcon filename={result.name} size={14} />
                      <span className="text-sm font-medium" style={{ color: 'var(--vsc-foreground)' }}>
                        {result.path}
                      </span>
                      <span className="text-xs ml-auto" style={{ color: 'var(--vsc-description-foreground)' }}>
                        {result.matches?.length || 0} match{(result.matches?.length || 0) !== 1 ? 'es' : ''}
                      </span>
                    </div>

                    {/* Matches - VS Code style with line numbers */}
                    <div className="font-mono">
                      {displayMatches.map((match, idx) => {
                        const prevMatch = displayMatches[idx - 1];
                        const showGap = prevMatch && match.line - prevMatch.line > 1;
                        return (
                          <React.Fragment key={idx}>
                            {showGap && (
                              <div
                                className="select-none text-xs leading-6 pl-[3.25rem]"
                                style={{ color: 'var(--vsc-description-foreground)', opacity: 0.3 }}
                              >
                                &hellip;
                              </div>
                            )}
                            <div
                              className="flex items-start gap-3 text-xs leading-6 cursor-pointer px-3 py-0.5 transition-colors group"
                              onClick={() => handleLineClick(result.path, match.line)}
                            >
                              <span
                                className="w-8 flex-shrink-0 text-right select-none text-[10px]"
                                style={{ color: 'var(--vsc-description-foreground)', opacity: 0.6 }}
                              >
                                {match.line}
                              </span>
                              <span className="whitespace-pre flex-1 min-w-0" style={{ color: 'var(--vsc-foreground)', opacity: 0.9 }}>
                                {renderLineWithHighlight(match)}
                              </span>
                            </div>
                          </React.Fragment>
                        );
                      })}

                      {/* Show "more" button if collapsed */}
                      {!isExpanded && hasMore && (
                        <div
                          className="text-xs px-3 py-1 cursor-pointer transition-colors"
                          style={{ color: 'var(--vsc-description-foreground)' }}
                          onClick={() => toggleFileExpand(result.id)}
                        >
                          + {(result.matches?.length || 0) - 3} more matches...
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        )}
      </div>
    </div>
  );
};

export default SearchEditor;