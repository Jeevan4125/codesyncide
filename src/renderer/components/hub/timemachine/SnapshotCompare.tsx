// src/renderer/components/hub/timemachine/SnapshotCompare.tsx

import React, { useState, useCallback, useEffect } from 'react';
import { useSnapshotStore } from '../../../store/snapshotStore';
import { snapshotService } from '../../../services/snapshotService';
import { SnapshotCompareResult } from '../../../types/snapshot';
import { X, ChevronRight, ChevronDown } from 'lucide-react';

interface SnapshotCompareProps {
  snapshotAId: string;
  snapshotBId: string;
  onClose: () => void;
  onRestore: (id: string) => void;
}

const SnapshotCompare: React.FC<SnapshotCompareProps> = ({
  snapshotAId,
  snapshotBId,
  onClose,
  onRestore,
}) => {
  const { getSnapshot } = useSnapshotStore();
  const [compareResult, setCompareResult] = useState<SnapshotCompareResult | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [expandedFiles, setExpandedFiles] = useState<Set<string>>(new Set());
  const [selectedFile, setSelectedFile] = useState<string | null>(null);

  const snapshotA = getSnapshot(snapshotAId);
  const snapshotB = getSnapshot(snapshotBId);

  useEffect(() => {
    const loadCompare = async () => {
      setIsLoading(true);
      const result = await snapshotService.compareSnapshots(snapshotAId, snapshotBId);
      if (result) {
        setCompareResult(result);
        const allPaths = new Set(result.changedFiles.map((f) => f.path));
        setExpandedFiles(allPaths);
      }
      setIsLoading(false);
    };
    loadCompare();
  }, [snapshotAId, snapshotBId]);

  const formatDate = (timestamp: number) => {
    const date = new Date(timestamp);
    return date.toLocaleDateString(undefined, {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });
  };

  const formatTime = (timestamp: number) => {
    const date = new Date(timestamp);
    return date.toLocaleTimeString(undefined, {
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  const toggleFile = useCallback((path: string) => {
    setExpandedFiles((prev) => {
      const newSet = new Set(prev);
      if (newSet.has(path)) {
        newSet.delete(path);
      } else {
        newSet.add(path);
      }
      return newSet;
    });
  }, []);

  const getStatusIcon = (status: string) => {
    switch (status) {
      case 'added':
        return '➕';
      case 'modified':
        return '📝';
      case 'deleted':
        return '➖';
      default:
        return '●';
    }
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'added':
        return 'text-green-500';
      case 'modified':
        return 'text-yellow-500';
      case 'deleted':
        return 'text-red-500';
      default:
        return 'text-secondary/40';
    }
  };

  if (isLoading) {
    return (
      <div
        className="rounded-lg p-4"
        style={{
          backgroundColor: 'var(--vsc-toolbar-hoverBackground)',
          border: '1px solid var(--vsc-side-bar-border)',
        }}
      >
        <div className="text-center text-secondary/40 text-xs">Loading comparison...</div>
      </div>
    );
  }

  if (!compareResult || !snapshotA || !snapshotB) {
    return (
      <div
        className="rounded-lg p-4"
        style={{
          backgroundColor: 'var(--vsc-toolbar-hoverBackground)',
          border: '1px solid var(--vsc-side-bar-border)',
        }}
      >
        <div className="text-center text-secondary/40 text-xs">Failed to load comparison</div>
      </div>
    );
  }

  const { changedFiles, addedFiles, deletedFiles, modifiedFiles } = compareResult;

  return (
    <div
      className="rounded-lg p-4"
      style={{
        backgroundColor: 'var(--vsc-toolbar-hoverBackground)',
        border: '1px solid var(--vsc-side-bar-border)',
      }}
    >
      <div className="flex items-center justify-between mb-3">
        <div className="text-[10px] font-semibold uppercase tracking-wider text-secondary/40">
          Compare
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close comparison"
          className="p-0.5 rounded hover:bg-btn-hover/30 text-secondary/40 hover:text-secondary transition-colors"
        >
          <X size={14} />
        </button>
      </div>

      {/* Summary */}
      <div className="space-y-1 mb-3">
        <div className="flex items-center justify-between text-xs">
          <span className="text-secondary/60 truncate" title={snapshotA.name}>{snapshotA.name}</span>
          <span className="text-secondary/40 flex-shrink-0 px-1">vs</span>
          <span className="text-secondary/60 truncate" title={snapshotB.name}>{snapshotB.name}</span>
        </div>
        <div className="flex items-center justify-between text-[9px] text-secondary/40">
          <span>{formatDate(snapshotA.createdAt)} {formatTime(snapshotA.createdAt)}</span>
          <span></span>
          <span>{formatDate(snapshotB.createdAt)} {formatTime(snapshotB.createdAt)}</span>
        </div>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-3 gap-1 mb-3">
        <div className="rounded px-2 py-1 text-center" style={{ backgroundColor: 'var(--vsc-sideBar-background)' }}>
          <div className="text-[10px] font-medium text-green-500">+{addedFiles.length}</div>
          <div className="text-[7px] text-secondary/40">Added</div>
        </div>
        <div className="rounded px-2 py-1 text-center" style={{ backgroundColor: 'var(--vsc-sideBar-background)' }}>
          <div className="text-[10px] font-medium text-yellow-500">~{modifiedFiles.length}</div>
          <div className="text-[7px] text-secondary/40">Modified</div>
        </div>
        <div className="rounded px-2 py-1 text-center" style={{ backgroundColor: 'var(--vsc-sideBar-background)' }}>
          <div className="text-[10px] font-medium text-red-500">-{deletedFiles.length}</div>
          <div className="text-[7px] text-secondary/40">Deleted</div>
        </div>
      </div>

      {/* File list */}
      <div className="space-y-0.5 max-h-[250px] overflow-y-auto">
        {changedFiles.map((file) => {
          const isExpanded = expandedFiles.has(file.path);
          const diff = compareResult.fileDiffs.find((d) => d.path === file.path);
          const isSelected = selectedFile === file.path;

          return (
            <div key={file.path}>
              <div
                role="button"
                tabIndex={0}
                aria-expanded={isExpanded}
                aria-label={`${file.name}, ${file.status}`}
                className={`flex items-center justify-between px-2 py-1 rounded text-[9px] cursor-pointer transition-colors ${
                  isSelected ? 'bg-btn-hover/30' : 'hover:bg-btn-hover/20'
                }`}
                onClick={() => {
                  setSelectedFile(file.path);
                  toggleFile(file.path);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    setSelectedFile(file.path);
                    toggleFile(file.path);
                  }
                }}
              >
                <div className="flex items-center gap-1.5 flex-1 min-w-0">
                  <span className="flex-shrink-0">
                    {isExpanded ? <ChevronDown size={10} /> : <ChevronRight size={10} />}
                  </span>
                  <span className={`${getStatusColor(file.status)}`}>
                    {getStatusIcon(file.status)}
                  </span>
                  <span className="truncate text-secondary/80" title={file.name}>{file.name}</span>
                  {file.status === 'added' && (
                    <span className="text-[7px] text-green-500/60 ml-auto">+</span>
                  )}
                  {file.status === 'deleted' && (
                    <span className="text-[7px] text-red-500/60 ml-auto">-</span>
                  )}
                </div>
              </div>

              {isExpanded && diff && (
                <div
                  className="mt-0.5 ml-6 p-1.5 rounded text-[8px] font-mono overflow-x-auto"
                  style={{
                    backgroundColor: 'var(--vsc-sideBar-background)',
                    border: '1px solid var(--vsc-side-bar-border)',
                  }}
                >
                  <div className="flex items-start gap-2">
                    <div className="text-red-400 flex-1">
                      <div className="text-[7px] text-secondary/40 mb-0.5">BEFORE</div>
                      <pre className="whitespace-pre-wrap break-all">{diff.oldContent || '(empty)'}</pre>
                    </div>
                    <div className="w-px h-full bg-side-bar-border" />
                    <div className="text-green-400 flex-1">
                      <div className="text-[7px] text-secondary/40 mb-0.5">CURRENT</div>
                      <pre className="whitespace-pre-wrap break-all">{diff.newContent || '(empty)'}</pre>
                    </div>
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Actions */}
      <div className="flex gap-2 mt-3 pt-3 border-t border-[var(--vsc-side-bar-border)]">
        <button
          type="button"
          onClick={() => onRestore(snapshotBId)}
          className="flex-1 py-1 rounded text-[9px] font-medium bg-blue-600 hover:bg-blue-500 text-white transition-colors truncate"
        >
          Restore {snapshotB.name}
        </button>
        <button
          type="button"
          onClick={onClose}
          className="px-3 py-1 rounded text-[9px] font-medium text-secondary hover:bg-btn-hover/30 hover:text-primary transition-colors"
        >
          Close
        </button>
      </div>
    </div>
  );
};


export default SnapshotCompare;