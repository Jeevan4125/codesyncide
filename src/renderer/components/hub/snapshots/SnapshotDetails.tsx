// src/renderer/components/hub/snapshots/SnapshotDetails.tsx

import React, { useState, useCallback, useEffect, useMemo } from 'react';
import { CodeSyncSnapshot } from '../../../types/snapshot';
import { CodeSyncTask } from '../../../types/task';
import { useTaskStore } from '../../../store/taskStore';
import { 
  X, Star, GitBranch, File, Clock, Calendar, Tag, 
  Shield, ChevronDown, ChevronRight, FilePlus, 
  FileMinus, FileDiff, FileCode, FolderOpen,
  AlertCircle, CheckCircle, Info, Eye, RefreshCw,
  Download, Upload, GitCompare
} from 'lucide-react';
import { snapshotService } from '../../../services/snapshotService';

interface SnapshotDetailsProps {
  snapshot: CodeSyncSnapshot;
  onClose: () => void;
  onRestore: (id: string, files?: string[]) => void;
  onDelete: (id: string) => void;
  onRename: (id: string, newName: string) => void;
  onStar: (id: string) => void;
  onUnstar: (id: string) => void;
}

interface FileChangeDetail {
  path: string;
  name: string;
  status: 'added' | 'modified' | 'deleted' | 'unchanged';
  oldContent?: string;
  newContent?: string;
  size?: number;
  oldSize?: number;
  newSize?: number;
  isBinary?: boolean;
}

const SnapshotDetails: React.FC<SnapshotDetailsProps> = ({
  snapshot,
  onClose,
  onRestore,
  onDelete,
  onRename,
  onStar,
  onUnstar,
}) => {
  const [isRenaming, setIsRenaming] = useState(false);
  const [renameValue, setRenameValue] = useState(snapshot.name);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [expandedFiles, setExpandedFiles] = useState<Set<string>>(new Set());
  const [selectedFile, setSelectedFile] = useState<string | null>(null);
  const [fileChanges, setFileChanges] = useState<FileChangeDetail[]>([]);
  const [isLoadingChanges, setIsLoadingChanges] = useState(true);
  const [viewMode, setViewMode] = useState<'list' | 'tree'>('list');
  const [filterStatus, setFilterStatus] = useState<'all' | 'added' | 'modified' | 'deleted'>('all');
  const { getTask } = useTaskStore();

  // ============================================================
  // LOAD FILE CHANGES
  // ============================================================
  useEffect(() => {
    const loadFileChanges = async () => {
      setIsLoadingChanges(true);
      try {
        const files = await snapshotService.getSnapshotFiles(snapshot.id);
        
        const api = window.electronAPI;
        let currentFiles: string[] = [];
        let currentContents: Record<string, string> = {};
        
        if (api && snapshot.workspacePath) {
          try {
            const treeResult = await api.readTree(snapshot.workspacePath);
            if (treeResult.success && treeResult.tree) {
              const extractFiles = (node: any): string[] => {
                let paths: string[] = [];
                if (node.type === 'file') {
                  paths.push(node.path);
                }
                if (node.children) {
                  for (const child of node.children) {
                    paths = paths.concat(extractFiles(child));
                  }
                }
                return paths;
              };
              currentFiles = extractFiles(treeResult.tree);
              
              for (const filePath of currentFiles) {
                try {
                  const result = await api.readFile(filePath);
                  if (result.success && result.content !== undefined) {
                    currentContents[filePath] = result.content;
                  }
                } catch {
                  // Ignore
                }
              }
            }
          } catch {
            // Ignore
          }
        }

        const snapshotFilesMap: Record<string, any> = {};
        for (const file of files) {
          snapshotFilesMap[file.path] = file;
        }

        const changes: FileChangeDetail[] = [];
        const allPaths = new Set([...Object.keys(snapshotFilesMap), ...currentFiles]);

        for (const path of allPaths) {
          const snapshotFile = snapshotFilesMap[path];
          const currentContent = currentContents[path];
          const existsInWorkspace = currentFiles.includes(path);

          if (snapshotFile && !existsInWorkspace) {
            changes.push({
              path: path,
              name: path.split(/[/\\]/).pop() || path,
              status: 'deleted',
              oldContent: snapshotFile.content || undefined,
              newContent: undefined,
              size: snapshotFile.size,
              oldSize: snapshotFile.size,
              newSize: 0,
              isBinary: snapshotFile.isBinary,
            });
          } else if (!snapshotFile && existsInWorkspace) {
            changes.push({
              path: path,
              name: path.split(/[/\\]/).pop() || path,
              status: 'added',
              oldContent: undefined,
              newContent: currentContent || undefined,
              size: currentContent?.length || 0,
              oldSize: 0,
              newSize: currentContent?.length || 0,
              isBinary: false,
            });
          } else if (snapshotFile && existsInWorkspace) {
            const snapshotContent = snapshotFile.content || '';
            if (snapshotContent !== currentContent) {
              changes.push({
                path: path,
                name: path.split(/[/\\]/).pop() || path,
                status: 'modified',
                oldContent: snapshotContent || undefined,
                newContent: currentContent || undefined,
                size: currentContent?.length || 0,
                oldSize: snapshotFile.size,
                newSize: currentContent?.length || 0,
                isBinary: snapshotFile.isBinary,
              });
            } else {
              changes.push({
                path: path,
                name: path.split(/[/\\]/).pop() || path,
                status: 'unchanged',
                size: snapshotFile.size,
                isBinary: snapshotFile.isBinary,
              });
            }
          }
        }

        const statusOrder = { added: 0, modified: 1, deleted: 2, unchanged: 3 };
        changes.sort((a, b) => statusOrder[a.status] - statusOrder[b.status]);

        setFileChanges(changes);
      } catch (error) {
        console.error('[SnapshotDetails] Failed to load file changes:', error);
      } finally {
        setIsLoadingChanges(false);
      }
    };

    loadFileChanges();
  }, [snapshot.id, snapshot.workspacePath]);

  // ============================================================
  // FORMAT HELPERS
  // ============================================================
  const formatDate = (timestamp: number) => {
    const date = new Date(timestamp);
    return date.toLocaleDateString(undefined, {
      weekday: 'short',
      month: 'long',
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

  const formatFileSize = (bytes: number) => {
    if (bytes === 0) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + ' ' + sizes[i];
  };

  // ============================================================
  // HANDLERS
  // ============================================================
  const handleRenameSubmit = useCallback(async () => {
    if (renameValue.trim() && renameValue !== snapshot.name) {
      onRename(snapshot.id, renameValue.trim());
    }
    setIsRenaming(false);
  }, [renameValue, snapshot.name, snapshot.id, onRename]);

  const handleRenameCancel = useCallback(() => {
    setRenameValue(snapshot.name);
    setIsRenaming(false);
  }, [snapshot.name]);

  const handleKeyDown = useCallback((e: React.KeyboardEvent) => {
    if (e.key === 'Enter') {
      handleRenameSubmit();
    } else if (e.key === 'Escape') {
      handleRenameCancel();
    }
  }, [handleRenameSubmit, handleRenameCancel]);

  const handleRestoreClick = useCallback(() => {
    onRestore(snapshot.id);
    onClose();
  }, [snapshot.id, onRestore, onClose]);

  const handleDeleteClick = useCallback(() => {
    setShowDeleteConfirm(true);
  }, []);

  const handleConfirmDelete = useCallback(() => {
    onDelete(snapshot.id);
    onClose();
  }, [snapshot.id, onDelete, onClose]);

  const handleStarToggle = useCallback(() => {
    if (snapshot.isStarred) {
      onUnstar(snapshot.id);
    } else {
      onStar(snapshot.id);
    }
  }, [snapshot.isStarred, snapshot.id, onStar, onUnstar]);

  const toggleFileExpand = useCallback((path: string) => {
    setExpandedFiles(prev => {
      const newSet = new Set(prev);
      if (newSet.has(path)) {
        newSet.delete(path);
      } else {
        newSet.add(path);
      }
      return newSet;
    });
  }, []);

  const selectFile = useCallback((path: string) => {
    setSelectedFile(prev => prev === path ? null : path);
    if (selectedFile !== path) {
      setExpandedFiles(prev => {
        const newSet = new Set(prev);
        newSet.add(path);
        return newSet;
      });
    }
  }, [selectedFile]);

  const isSafetySnapshot = snapshot.tags?.includes('safety') || snapshot.tags?.includes('auto');

  const getRelatedTasks = () => {
    return snapshot.taskIds
      ?.map(id => getTask(id))
      .filter((task): task is CodeSyncTask => task !== undefined) || [];
  };

  // ============================================================
  // STATISTICS
  // ============================================================
  const stats = useMemo(() => {
    const added = fileChanges.filter(f => f.status === 'added').length;
    const modified = fileChanges.filter(f => f.status === 'modified').length;
    const deleted = fileChanges.filter(f => f.status === 'deleted').length;
    const unchanged = fileChanges.filter(f => f.status === 'unchanged').length;
    return { added, modified, deleted, unchanged, total: fileChanges.length };
  }, [fileChanges]);

  const filteredChanges = useMemo(() => {
    if (filterStatus === 'all') return fileChanges;
    return fileChanges.filter(f => f.status === filterStatus);
  }, [fileChanges, filterStatus]);

  const relatedTasks = getRelatedTasks();

  // ============================================================
  // RENDER
  // ============================================================
  return (
    <div
      className="fixed inset-0 flex items-center justify-center z-50"
      style={{
        backgroundColor: 'rgba(0, 0, 0, 0.7)',
        backdropFilter: 'blur(12px)',
        WebkitBackdropFilter: 'blur(12px)',
      }}
      onClick={onClose}
    >
      <div
        className="relative w-[650px] max-h-[90vh] overflow-y-auto rounded-xl shadow-2xl"
        style={{
          backgroundColor: 'var(--vsc-sideBar-background, #1e1e1e)',
          border: '1px solid var(--vsc-side-bar-border, #2d2d2d)',
          boxShadow: '0 24px 80px rgba(0, 0, 0, 0.6)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b sticky top-0 z-10" style={{ 
          borderColor: 'var(--vsc-side-bar-border, #2d2d2d)',
          backgroundColor: 'var(--vsc-sideBar-background, #1e1e1e)',
        }}>
          <div className="flex items-center gap-2 min-w-0">
            {isRenaming ? (
              <input
                type="text"
                value={renameValue}
                onChange={(e) => setRenameValue(e.target.value)}
                onKeyDown={handleKeyDown}
                onBlur={handleRenameSubmit}
                className="text-sm font-semibold bg-transparent outline-none border-b border-blue-400"
                style={{ color: 'var(--vsc-foreground, #cccccc)' }}
                autoFocus
              />
            ) : (
              <>
                {snapshot.isStarred && <Star size={16} className="fill-yellow-400 text-yellow-400 flex-shrink-0" />}
                <h3 className="text-sm font-semibold text-primary truncate">
                  {snapshot.name}
                </h3>
                {isSafetySnapshot && (
                  <span 
                    className="text-[8px] px-1.5 py-0.5 rounded flex-shrink-0"
                    style={{
                      backgroundColor: 'rgba(255, 200, 0, 0.15)',
                      color: 'rgb(255, 200, 0)',
                      border: '1px solid rgba(255, 200, 0, 0.2)',
                    }}
                  >
                    🔒 Safety
                  </span>
                )}
                {snapshot.status === 'creating' && (
                  <span className="text-[8px] text-yellow-500 bg-yellow-500/10 px-1.5 py-0.5 rounded flex-shrink-0">
                    creating...
                  </span>
                )}
              </>
            )}
          </div>
          <button
            onClick={onClose}
            className="p-1 rounded hover:bg-btn-hover/30 text-secondary hover:text-primary transition-colors flex-shrink-0"
          >
            <X size={18} />
          </button>
        </div>

        {/* Content */}
        <div className="p-6 space-y-4">
          {/* Actions Row */}
          <div className="flex flex-wrap gap-2">
            <button
              onClick={handleStarToggle}
              className={`px-3 py-1 rounded text-xs font-medium transition-colors ${
                snapshot.isStarred
                  ? 'bg-yellow-500/20 text-yellow-400 hover:bg-yellow-500/30'
                  : 'bg-btn-hover/30 text-secondary hover:bg-btn-hover/50 hover:text-primary'
              }`}
            >
              {snapshot.isStarred ? '⭐ Starred' : '☆ Star'}
            </button>
            <button
              onClick={() => setIsRenaming(true)}
              className="px-3 py-1 rounded text-xs font-medium bg-btn-hover/30 text-secondary hover:bg-btn-hover/50 hover:text-primary transition-colors"
            >
              ✏️ Rename
            </button>
            <button
              onClick={handleDeleteClick}
              className="px-3 py-1 rounded text-xs font-medium text-red-500 hover:bg-red-500/10 transition-colors"
            >
              🗑 Delete
            </button>
            <button
              onClick={handleRestoreClick}
              className="px-3 py-1 rounded text-xs font-medium bg-blue-600 hover:bg-blue-500 text-white transition-colors ml-auto"
            >
              ⏪ Restore
            </button>
          </div>

          {/* Metadata Grid */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <div className="text-[9px] font-semibold uppercase tracking-wider text-secondary/40">Created</div>
              <div className="text-xs text-primary flex items-center gap-2 mt-0.5">
                <Calendar size={12} className="text-secondary/40 flex-shrink-0" />
                <span>{formatDate(snapshot.createdAt)}</span>
              </div>
              <div className="text-xs text-secondary/60 ml-6">{formatTime(snapshot.createdAt)}</div>
            </div>
            <div>
              <div className="text-[9px] font-semibold uppercase tracking-wider text-secondary/40">Workspace</div>
              <div className="text-xs text-primary truncate mt-0.5" title={snapshot.workspacePath}>
                {snapshot.workspaceName || snapshot.workspacePath?.split(/[/\\]/).pop() || 'Unknown'}
              </div>
            </div>
          </div>

          {/* Description */}
          {snapshot.description && (
            <div>
              <div className="text-[9px] font-semibold uppercase tracking-wider text-secondary/40">Description</div>
              <div className="text-xs text-secondary/70 mt-0.5 p-2 rounded" style={{ backgroundColor: 'var(--vsc-input-background, #2d2d2d)' }}>
                {snapshot.description}
              </div>
            </div>
          )}

          {/* Stats */}
          <div>
            <div className="text-[9px] font-semibold uppercase tracking-wider text-secondary/40 mb-1">Statistics</div>
            <div className="grid grid-cols-4 gap-2">
              <div className="rounded p-2 text-center" style={{ backgroundColor: 'var(--vsc-toolbar-hoverBackground, #2d2d2d)' }}>
                <div className="text-[8px] font-semibold uppercase tracking-wider text-secondary/40">Total</div>
                <div className="text-sm font-medium text-primary">{stats.total}</div>
              </div>
              <div className="rounded p-2 text-center" style={{ backgroundColor: 'var(--vsc-toolbar-hoverBackground, #2d2d2d)' }}>
                <div className="text-[8px] font-semibold uppercase tracking-wider text-secondary/40">Added</div>
                <div className="text-sm font-medium text-green-500">+{stats.added}</div>
              </div>
              <div className="rounded p-2 text-center" style={{ backgroundColor: 'var(--vsc-toolbar-hoverBackground, #2d2d2d)' }}>
                <div className="text-[8px] font-semibold uppercase tracking-wider text-secondary/40">Modified</div>
                <div className="text-sm font-medium text-yellow-500">~{stats.modified}</div>
              </div>
              <div className="rounded p-2 text-center" style={{ backgroundColor: 'var(--vsc-toolbar-hoverBackground, #2d2d2d)' }}>
                <div className="text-[8px] font-semibold uppercase tracking-wider text-secondary/40">Deleted</div>
                <div className="text-sm font-medium text-red-500">-{stats.deleted}</div>
              </div>
            </div>
          </div>

          {/* File Changes */}
          <div>
            <div className="flex items-center justify-between mb-1">
              <div className="text-[9px] font-semibold uppercase tracking-wider text-secondary/40">File Changes</div>
              <div className="flex items-center gap-1">
                <button
                  onClick={() => setFilterStatus('all')}
                  className={`px-1.5 py-0.5 rounded text-[8px] transition-colors ${
                    filterStatus === 'all' ? 'bg-blue-600/20 text-blue-400' : 'text-secondary/40 hover:text-secondary/60'
                  }`}
                >
                  All ({stats.total})
                </button>
                <button
                  onClick={() => setFilterStatus('added')}
                  className={`px-1.5 py-0.5 rounded text-[8px] transition-colors ${
                    filterStatus === 'added' ? 'bg-green-600/20 text-green-400' : 'text-secondary/40 hover:text-secondary/60'
                  }`}
                >
                  +{stats.added}
                </button>
                <button
                  onClick={() => setFilterStatus('modified')}
                  className={`px-1.5 py-0.5 rounded text-[8px] transition-colors ${
                    filterStatus === 'modified' ? 'bg-yellow-600/20 text-yellow-400' : 'text-secondary/40 hover:text-secondary/60'
                  }`}
                >
                  ~{stats.modified}
                </button>
                <button
                  onClick={() => setFilterStatus('deleted')}
                  className={`px-1.5 py-0.5 rounded text-[8px] transition-colors ${
                    filterStatus === 'deleted' ? 'bg-red-600/20 text-red-400' : 'text-secondary/40 hover:text-secondary/60'
                  }`}
                >
                  -{stats.deleted}
                </button>
              </div>
            </div>
            
            {isLoadingChanges ? (
              <div className="flex items-center justify-center py-4 text-secondary/40">
                <RefreshCw size={14} className="animate-spin mr-2" />
                <span className="text-xs">Loading changes...</span>
              </div>
            ) : filteredChanges.length === 0 ? (
              <div className="flex items-center justify-center py-4 text-secondary/40">
                <CheckCircle size={14} className="mr-2 text-green-500" />
                <span className="text-xs">No changes detected</span>
              </div>
            ) : (
              <div className="mt-1 max-h-[200px] overflow-y-auto space-y-0.5 custom-scrollbar">
                {filteredChanges.map((change) => (
                  <div key={change.path}>
                    <div
                      className="flex items-center gap-1 px-2 py-1 rounded cursor-pointer hover:bg-btn-hover/20 transition-colors"
                      style={{
                        backgroundColor: selectedFile === change.path 
                          ? 'var(--vsc-toolbar-hoverBackground, #2d2d2d)' 
                          : 'transparent',
                      }}
                      onClick={() => selectFile(change.path)}
                    >
                      {change.status === 'added' && <FilePlus size={12} className="text-green-500 flex-shrink-0" />}
                      {change.status === 'modified' && <FileDiff size={12} className="text-yellow-500 flex-shrink-0" />}
                      {change.status === 'deleted' && <FileMinus size={12} className="text-red-500 flex-shrink-0" />}
                      {change.status === 'unchanged' && <FileCode size={12} className="text-secondary/40 flex-shrink-0" />}
                      
                      <span className="text-xs truncate flex-1" style={{ color: 'var(--vsc-foreground, #cccccc)' }}>
                        {change.name}
                      </span>
                      
                      <span className={`text-[8px] px-1.5 py-0.5 rounded flex-shrink-0 ${
                        change.status === 'added' ? 'text-green-500 bg-green-500/10' :
                        change.status === 'modified' ? 'text-yellow-500 bg-yellow-500/10' :
                        change.status === 'deleted' ? 'text-red-500 bg-red-500/10' :
                        'text-secondary/40 bg-secondary/10'
                      }`}>
                        {change.status}
                      </span>
                      
                      {expandedFiles.has(change.path) ? (
                        <ChevronDown size={12} className="text-secondary/40 flex-shrink-0" />
                      ) : (
                        <ChevronRight size={12} className="text-secondary/40 flex-shrink-0" />
                      )}
                    </div>

                    {/* Expanded content - Diff View */}
                    {expandedFiles.has(change.path) && (
                      <div className="ml-5 mt-0.5 p-2 rounded" style={{ backgroundColor: 'var(--vsc-input-background, #2d2d2d)' }}>
                        {/* Status Header */}
                        <div className="flex items-center gap-2 mb-1">
                          {change.status === 'added' && (
                            <>
                              <FilePlus size={12} className="text-green-500" />
                              <span className="text-[8px] font-medium text-green-500">Added</span>
                            </>
                          )}
                          {change.status === 'deleted' && (
                            <>
                              <FileMinus size={12} className="text-red-500" />
                              <span className="text-[8px] font-medium text-red-500">Deleted</span>
                            </>
                          )}
                          {change.status === 'modified' && (
                            <>
                              <FileDiff size={12} className="text-yellow-500" />
                              <span className="text-[8px] font-medium text-yellow-500">Modified</span>
                            </>
                          )}
                          {change.status === 'unchanged' && (
                            <>
                              <FileCode size={12} className="text-secondary/40" />
                              <span className="text-[8px] font-medium text-secondary/40">Unchanged</span>
                            </>
                          )}
                          <span className="text-[8px] text-secondary/40 ml-auto">
                            {formatFileSize(change.size || 0)}
                          </span>
                        </div>

                        {/* Content diff */}
                        {change.status === 'added' && (
                          <div className="border-l-2 border-green-500 pl-2">
                            <div className="text-[8px] text-green-500 mb-0.5">New content:</div>
                            <pre className="text-[9px] whitespace-pre-wrap break-all max-h-[80px] overflow-y-auto" 
                                 style={{ color: 'var(--vsc-foreground, #cccccc)' }}>
                              {change.newContent?.substring(0, 500) || '(empty file)'}
                              {change.newContent && change.newContent.length > 500 && '...'}
                            </pre>
                          </div>
                        )}

                        {change.status === 'deleted' && (
                          <div className="border-l-2 border-red-500 pl-2">
                            <div className="text-[8px] text-red-500 mb-0.5">Deleted content:</div>
                            <pre className="text-[9px] whitespace-pre-wrap break-all max-h-[80px] overflow-y-auto" 
                                 style={{ color: 'var(--vsc-foreground, #cccccc)' }}>
                              {change.oldContent?.substring(0, 500) || '(empty file)'}
                              {change.oldContent && change.oldContent.length > 500 && '...'}
                            </pre>
                          </div>
                        )}

                        {change.status === 'modified' && (
                          <div className="space-y-1">
                            <div className="border-l-2 border-red-500 pl-2">
                              <div className="text-[8px] text-red-500 mb-0.5">Old:</div>
                              <pre className="text-[9px] whitespace-pre-wrap break-all max-h-[60px] overflow-y-auto" 
                                   style={{ color: 'var(--vsc-foreground, #cccccc)' }}>
                                {change.oldContent?.substring(0, 300) || '(empty)'}
                                {change.oldContent && change.oldContent.length > 300 && '...'}
                              </pre>
                            </div>
                            <div className="border-l-2 border-green-500 pl-2">
                              <div className="text-[8px] text-green-500 mb-0.5">New:</div>
                              <pre className="text-[9px] whitespace-pre-wrap break-all max-h-[60px] overflow-y-auto" 
                                   style={{ color: 'var(--vsc-foreground, #cccccc)' }}>
                                {change.newContent?.substring(0, 300) || '(empty)'}
                                {change.newContent && change.newContent.length > 300 && '...'}
                              </pre>
                            </div>
                            <div className="text-[8px] text-secondary/40 mt-1">
                              Size: {formatFileSize(change.oldSize || 0)} → {formatFileSize(change.newSize || 0)}
                            </div>
                          </div>
                        )}

                        {change.status === 'unchanged' && (
                          <div className="text-[8px] text-secondary/40">
                            File is unchanged between snapshot and current workspace
                          </div>
                        )}

                        {/* File path */}
                        <div className="text-[8px] text-secondary/40 mt-1 truncate" title={change.path}>
                          📁 {change.path}
                        </div>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Tags */}
          {snapshot.tags && snapshot.tags.length > 0 && (
            <div>
              <div className="text-[9px] font-semibold uppercase tracking-wider text-secondary/40">Tags</div>
              <div className="flex flex-wrap gap-1 mt-0.5">
                {snapshot.tags.map((tag) => (
                  <span
                    key={tag}
                    className="text-[8px] px-1.5 py-0.5 rounded bg-secondary/10 text-secondary/60"
                  >
                    #{tag}
                  </span>
                ))}
              </div>
            </div>
          )}

          {/* Related Tasks */}
          {relatedTasks.length > 0 && (
            <div>
              <div className="text-[9px] font-semibold uppercase tracking-wider text-secondary/40">Related Tasks</div>
              <div className="space-y-1 mt-0.5">
                {relatedTasks.map((task) => (
                  <div
                    key={task.id}
                    className="flex items-center gap-1.5 px-2 py-1 rounded text-xs"
                    style={{
                      backgroundColor: 'var(--vsc-toolbar-hoverBackground, #2d2d2d)',
                      color: 'var(--vsc-foreground, #cccccc)',
                    }}
                  >
                    <span>
                      {task.priority === 'critical' ? '🚨' :
                       task.priority === 'high' ? '🔴' :
                       task.priority === 'medium' ? '🟡' :
                       task.priority === 'low' ? '🟢' : '●'}
                    </span>
                    <span className="truncate">{task.title}</span>
                    <span className="text-[8px] text-secondary/40 ml-auto">
                      {task.status === 'todo' ? 'TODO' : task.status === 'in-progress' ? 'IN PROGRESS' : 'DONE'}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Bottom Actions */}
          <div className="flex gap-2 pt-4 border-t" style={{ borderColor: 'var(--vsc-side-bar-border, #2d2d2d)' }}>
            <button
              onClick={handleRestoreClick}
              className="flex-1 py-1.5 rounded text-xs font-medium bg-blue-600 hover:bg-blue-500 text-white transition-colors"
            >
              ⏪ Restore Snapshot
            </button>
            <button
              onClick={onClose}
              className="px-4 py-1.5 rounded text-xs font-medium text-secondary hover:bg-btn-hover/30 hover:text-primary transition-colors"
            >
              Close
            </button>
          </div>
        </div>

        {/* Delete Confirmation */}
        {showDeleteConfirm && (
          <div
            className="absolute inset-0 flex items-center justify-center rounded-xl"
            style={{
              backgroundColor: 'rgba(0, 0, 0, 0.6)',
              backdropFilter: 'blur(8px)',
              WebkitBackdropFilter: 'blur(8px)',
            }}
          >
            <div
              className="p-6 rounded-lg max-w-sm w-[90%]"
              style={{
                backgroundColor: 'var(--vsc-sideBar-background, #1e1e1e)',
                border: '1px solid var(--vsc-side-bar-border, #2d2d2d)',
                boxShadow: '0 16px 48px rgba(0, 0, 0, 0.5)',
              }}
            >
              <h4 className="text-sm font-semibold text-primary mb-2">Delete Snapshot?</h4>
              <p className="text-xs text-secondary/70 mb-4">
                "{snapshot.name}" will be permanently removed.
              </p>
              <div className="flex gap-2 justify-end">
                <button
                  onClick={() => setShowDeleteConfirm(false)}
                  className="px-3 py-1 rounded text-xs text-secondary hover:bg-btn-hover/30 hover:text-primary transition-colors"
                >
                  Cancel
                </button>
                <button
                  onClick={handleConfirmDelete}
                  className="px-3 py-1 rounded text-xs font-medium bg-red-600 hover:bg-red-500 text-white transition-colors"
                >
                  Delete
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default SnapshotDetails;