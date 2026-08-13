// src/renderer/components/ide/BreakpointUI.tsx

import React, { useState, useEffect, useCallback } from 'react';
import { Bug, CircleDot, Circle, Trash2, Edit2, Check, X, ChevronDown, ChevronRight } from 'lucide-react';
import BreakpointManager, { Breakpoint, BreakpointChangeEvent } from './BreakpointManager';

interface BreakpointUIProps {
  onBreakpointSelect?: (filePath: string, line: number) => void;
  onClose?: () => void;
  className?: string;
}

const BreakpointUI: React.FC<BreakpointUIProps> = ({
  onBreakpointSelect,
  onClose,
  className = '',
}) => {
  const [breakpoints, setBreakpoints] = useState<Breakpoint[]>([]);
  const [expandedFiles, setExpandedFiles] = useState<Set<string>>(new Set());
  const [editingBreakpoint, setEditingBreakpoint] = useState<string | null>(null);
  const [editCondition, setEditCondition] = useState('');
  const [editLogMessage, setEditLogMessage] = useState('');
  const [totalCount, setTotalCount] = useState(0);
  const [selectedBreakpoint, setSelectedBreakpoint] = useState<string | null>(null);
  const [hoveredBreakpoint, setHoveredBreakpoint] = useState<string | null>(null);

  const manager = BreakpointManager.getInstance();

  // Load breakpoints
  const loadBreakpoints = useCallback(() => {
    const all = manager.getBreakpoints();
    setBreakpoints(all);
    setTotalCount(all.filter(bp => bp.enabled).length);
  }, []);

  // Subscribe to breakpoint changes
  useEffect(() => {
    loadBreakpoints();

    const unsubscribe = manager.addListener((event: BreakpointChangeEvent) => {
      loadBreakpoints();
    });

    return () => {
      unsubscribe();
    };
  }, [loadBreakpoints]);

  // Group breakpoints by file
  const groupedBreakpoints = React.useMemo(() => {
    const groups: Record<string, Breakpoint[]> = {};
    for (const bp of breakpoints) {
      if (!groups[bp.filePath]) {
        groups[bp.filePath] = [];
      }
      groups[bp.filePath].push(bp);
    }
    // Sort each group by line number
    for (const [key] of Object.entries(groups)) {
      groups[key].sort((a, b) => a.line - b.line);
    }
    return groups;
  }, [breakpoints]);

  const filePaths = Object.keys(groupedBreakpoints).sort();

  // Toggle file expansion
  const toggleFile = (filePath: string) => {
    setExpandedFiles(prev => {
      const next = new Set(prev);
      if (next.has(filePath)) {
        next.delete(filePath);
      } else {
        next.add(filePath);
      }
      return next;
    });
  };

  // Toggle breakpoint enabled - NO NAVIGATION, JUST TOGGLE
  const toggleEnabled = (e: React.MouseEvent, filePath: string, line: number) => {
    e.stopPropagation(); // Prevent any parent click handlers
    manager.toggleBreakpointEnabled(filePath, line);
  };

  // Remove breakpoint
  const removeBreakpoint = (e: React.MouseEvent, filePath: string, line: number) => {
    e.stopPropagation();
    manager.removeBreakpoint(filePath, line);
  };

  // Clear all breakpoints
  const clearAll = () => {
    if (window.confirm('Clear all breakpoints?')) {
      manager.clearBreakpoints();
    }
  };

  // Start editing breakpoint
  const startEditing = (e: React.MouseEvent, breakpoint: Breakpoint) => {
    e.stopPropagation();
    setEditingBreakpoint(breakpoint.id);
    setEditCondition(breakpoint.condition || '');
    setEditLogMessage(breakpoint.logMessage || '');
  };

  // Save editing
  const saveEditing = (e: React.MouseEvent, breakpoint: Breakpoint) => {
    e.stopPropagation();
    if (editCondition !== breakpoint.condition) {
      manager.updateBreakpointCondition(breakpoint.filePath, breakpoint.line, editCondition);
    }
    if (editLogMessage !== breakpoint.logMessage) {
      manager.updateBreakpointLogMessage(breakpoint.filePath, breakpoint.line, editLogMessage);
    }
    setEditingBreakpoint(null);
  };

  // Cancel editing
  const cancelEditing = (e: React.MouseEvent) => {
    e.stopPropagation();
    setEditingBreakpoint(null);
  };

  // Handle breakpoint click - NAVIGATE to file and line WITHOUT zoom
  const handleBreakpointClick = (filePath: string, line: number) => {
    const key = `${filePath}:${line}`;
    setSelectedBreakpoint(prev => prev === key ? null : key);
    
    if (onBreakpointSelect) {
      // Just navigate to the file and line - no zoom
      onBreakpointSelect(filePath, line);
    }
  };

  // Get file name from path
  const getFileName = (filePath: string) => {
    const parts = filePath.split(/[/\\]/);
    return parts[parts.length - 1] || filePath;
  };

  // Get directory from path
  const getDirectory = (filePath: string) => {
    const parts = filePath.split(/[/\\]/);
    parts.pop();
    return parts.join('/') || '';
  };

  if (breakpoints.length === 0) {
    return (
      <div className={`p-4 text-center ${className}`}>
        <div className="flex flex-col items-center gap-2 text-secondary/50">
          <Bug size={32} className="opacity-30" />
          <p className="text-xs">No breakpoints set</p>
          <p className="text-[10px]">Click in the gutter to add breakpoints</p>
        </div>
      </div>
    );
  }

  return (
    <div className={`flex flex-col h-full ${className}`}>
      {/* Header */}
      <div className="flex items-center justify-between px-3 py-1.5 border-b border-border flex-shrink-0">
        <div className="flex items-center gap-1.5">
          <Bug size={13} className="text-red-400" />
          <span className="text-[11px] font-medium">Breakpoints</span>
          <span className="text-[9px] text-secondary/50 bg-btn-hover px-1.5 py-0.5 rounded-full">
            {totalCount}
          </span>
        </div>
        <button
          onClick={clearAll}
          className="p-1 rounded hover:bg-btn-hover transition-colors text-secondary/40 hover:text-red-400"
          title="Clear all breakpoints"
        >
          <Trash2 size={12} />
        </button>
      </div>

      {/* Breakpoint List - VS Code style */}
      <div className="flex-1 overflow-y-auto py-0.5">
        {filePaths.map((filePath) => {
          const bps = groupedBreakpoints[filePath];
          const isExpanded = expandedFiles.has(filePath);
          const fileName = getFileName(filePath);
          const directory = getDirectory(filePath);

          return (
            <div key={filePath} className="border-b border-border/20 last:border-0">
              {/* File header */}
              <button
                onClick={() => toggleFile(filePath)}
                className="w-full flex items-center gap-1.5 px-2 py-1 hover:bg-btn-hover/20 transition-colors text-left group"
              >
                {isExpanded ? (
                  <ChevronDown size={10} className="text-secondary/40" />
                ) : (
                  <ChevronRight size={10} className="text-secondary/40" />
                )}
                <span className="text-[10px] font-medium truncate">{fileName}</span>
                <span className="text-[8px] text-secondary/30 truncate flex-1">
                  {directory}
                </span>
                <span className="text-[8px] text-secondary/30 bg-btn-hover px-1.5 py-0.5 rounded-full">
                  {bps.length}
                </span>
              </button>

              {/* Breakpoints for this file */}
              {isExpanded && (
                <div className="ml-6 pl-2 border-l border-border/20">
                  {bps.map((bp) => {
                    const isEditing = editingBreakpoint === bp.id;
                    const isSelected = selectedBreakpoint === `${bp.filePath}:${bp.line}`;
                    const isHovered = hoveredBreakpoint === `${bp.filePath}:${bp.line}`;

                    return (
                      <div
                        key={bp.id}
                        className={`flex items-center gap-1.5 px-2 py-0.5 rounded transition-all duration-150 ${
                          isSelected 
                            ? 'bg-blue-500/10 border-l-2 border-blue-400' 
                            : isHovered 
                              ? 'bg-btn-hover/20' 
                              : 'hover:bg-btn-hover/10'
                        }`}
                        onMouseEnter={() => setHoveredBreakpoint(`${bp.filePath}:${bp.line}`)}
                        onMouseLeave={() => setHoveredBreakpoint(null)}
                      >
                        {/* Toggle enabled - NO NAVIGATION, JUST TOGGLE */}
                        <button
                          onClick={(e) => toggleEnabled(e, bp.filePath, bp.line)}
                          className="flex-shrink-0 p-0.5 rounded hover:bg-btn-hover/50 transition-colors"
                          title={bp.enabled ? 'Disable breakpoint' : 'Enable breakpoint'}
                        >
                          {bp.enabled ? (
                            <CircleDot size={12} className="text-red-400" />
                          ) : (
                            <Circle size={12} className="text-secondary/30" />
                          )}
                        </button>

                        {/* Breakpoint info - Click to navigate (NO ZOOM) */}
                        <button
                          onClick={() => handleBreakpointClick(bp.filePath, bp.line)}
                          className="flex-1 text-left min-w-0 py-0.5 cursor-pointer"
                        >
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className={`text-[10px] font-mono transition-colors duration-150 ${
                              isSelected ? 'text-blue-400 font-semibold' : 'text-primary/80'
                            }`}>
                              {bp.enabled ? (
                                <span className="flex items-center gap-1">
                                  <span className="text-red-400">●</span>
                                  Line {bp.line}
                                </span>
                              ) : (
                                <span className="flex items-center gap-1 text-secondary/40">
                                  <span className="text-secondary/20">○</span>
                                  Line {bp.line}
                                </span>
                              )}
                            </span>
                            {bp.condition && (
                              <span className="text-[8px] text-secondary/40 bg-btn-hover/30 px-1 py-0.5 rounded">
                                {bp.condition.length > 15 ? bp.condition.slice(0, 15) + '…' : bp.condition}
                              </span>
                            )}
                            {bp.logMessage && (
                              <span className="text-[8px] text-secondary/30 bg-btn-hover/20 px-1 py-0.5 rounded">
                                📝 {bp.logMessage.length > 10 ? bp.logMessage.slice(0, 10) + '…' : bp.logMessage}
                              </span>
                            )}
                            {bp.hitCount && bp.hitCount > 0 && (
                              <span className="text-[8px] text-secondary/30">
                                • hit {bp.hitCount}
                              </span>
                            )}
                          </div>
                          {/* Show full path on hover */}
                          {isHovered && (
                            <div className="text-[7px] text-secondary/20 truncate mt-0.5">
                              {filePath}
                            </div>
                          )}
                        </button>

                        {/* Actions - show on hover/select */}
                        {(isHovered || isSelected || isEditing) && (
                          <div className="flex items-center gap-0.5 flex-shrink-0">
                            {isEditing ? (
                              <>
                                <button
                                  onClick={(e) => saveEditing(e, bp)}
                                  className="p-0.5 rounded hover:bg-btn-hover text-green-400 transition-colors"
                                  title="Save"
                                >
                                  <Check size={10} />
                                </button>
                                <button
                                  onClick={(e) => cancelEditing(e)}
                                  className="p-0.5 rounded hover:bg-btn-hover text-red-400 transition-colors"
                                  title="Cancel"
                                >
                                  <X size={10} />
                                </button>
                              </>
                            ) : (
                              <>
                                <button
                                  onClick={(e) => startEditing(e, bp)}
                                  className="p-0.5 rounded hover:bg-btn-hover text-secondary/30 hover:text-secondary transition-colors"
                                  title="Edit breakpoint"
                                >
                                  <Edit2 size={10} />
                                </button>
                                <button
                                  onClick={(e) => removeBreakpoint(e, bp.filePath, bp.line)}
                                  className="p-0.5 rounded hover:bg-btn-hover text-secondary/30 hover:text-red-400 transition-colors"
                                  title="Remove breakpoint"
                                >
                                  <X size={10} />
                                </button>
                              </>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Footer */}
      <div className="flex items-center justify-between px-3 py-1 border-t border-border flex-shrink-0 text-[8px] text-secondary/30">
        <span>
          {breakpoints.length} breakpoint{breakpoints.length !== 1 ? 's' : ''}
        </span>
        <span>
          {filePaths.length} file{filePaths.length !== 1 ? 's' : ''}
        </span>
      </div>
    </div>
  );
};

export default BreakpointUI;