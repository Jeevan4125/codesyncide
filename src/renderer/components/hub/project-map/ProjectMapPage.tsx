// src/renderer/components/hub/project-map/ProjectMapPage.tsx

import React, { useState, useCallback, useEffect } from 'react';
import { useProjectMapStore } from '../../../store/projectMapStore';
import { projectMapService } from '../../../services/projectMapService';
import { ProjectMapFilter } from '../../../types/projectMap';
import ProjectMindMap from './ProjectMindMap';
import ProjectMapToolbar from './ProjectMapToolbar';
import NodeDetailsPanel from './NodeDetailsPanel';
import DependencyStats from './DependencyStats';
import { RefreshCw, FolderOpen, AlertCircle, Info, X, Clock } from 'lucide-react';

const ProjectMapPage: React.FC = () => {
  const {
    nodes,
    edges,
    stats,
    selectedNodeId,
    isLoading,
    isRefreshing,
    error,
    setSelectedNode,
    setError,
  } = useProjectMapStore();

  const [filter, setFilter] = useState<ProjectMapFilter>({});
  const [showStats, setShowStats] = useState(true);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [loadAttempts, setLoadAttempts] = useState(0);
  const [loadStartTime, setLoadStartTime] = useState<number | null>(null);

  useEffect(() => {
    loadProjectMap();
  }, []);

  useEffect(() => {
    if (!isFullscreen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsFullscreen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isFullscreen]);

  const loadProjectMap = useCallback(async (refresh = false) => {
    if (isLoading && !refresh) return;
    
    if (!loadStartTime) {
      setLoadStartTime(Date.now());
    }
    setLoadAttempts(prev => prev + 1);
    
    const result = await projectMapService.scanProject(refresh);
    if (!result.success && result.error) {
      setError(result.error);
    } else {
      setLoadStartTime(null);
    }
  }, [isLoading, loadStartTime, setError]);

  const handleRefresh = useCallback(() => {
    setLoadStartTime(Date.now());
    setLoadAttempts(prev => prev + 1);
    loadProjectMap(true);
  }, [loadProjectMap]);

  const handleCancelLoad = useCallback(() => {
    // Reset loading state
    setLoadStartTime(null);
    setLoadAttempts(0);
    setError('Loading cancelled');
    // Reset the scan flag
    const service = projectMapService as any;
    if (service.scanInProgress) {
      service.scanInProgress = false;
    }
  }, [setError]);

  const handleNodeSelect = useCallback((nodeId: string | null) => {
    setSelectedNode(nodeId);
  }, [setSelectedNode]);

  const handleToggleFullscreen = useCallback(() => {
    setIsFullscreen((v) => !v);
  }, []);

  const selectedNode = selectedNodeId ? nodes.find(n => n.id === selectedNodeId) : null;

  const activeFilterCount = Object.keys(filter).filter(key => {
    const value = filter[key as keyof ProjectMapFilter];
    if (Array.isArray(value)) return value.length > 0;
    return value !== undefined && value !== '';
  }).length;

  const rootClasses = isFullscreen
    ? 'fixed inset-0 z-[9999] flex flex-col'
    : 'h-full flex flex-col';

  const rootStyle = isFullscreen
    ? { backgroundColor: 'var(--vsc-editor-background, #1e1e1e)' }
    : undefined;

  // Calculate elapsed time
  const elapsedTime = loadStartTime ? Math.floor((Date.now() - loadStartTime) / 1000) : 0;
  const isTakingLong = elapsedTime > 10;

  // ===== LOADING STATE WITH OPTIONS =====
  if (isLoading && nodes.length === 0) {
    return (
      <div className="h-full flex flex-col">
        <ProjectMapToolbar
          onRefresh={() => {}}
          onZoomIn={() => {}}
          onZoomOut={() => {}}
          onFit={() => {}}
          onToggleFilters={() => {}}
          onToggleStats={() => {}}
          filterCount={0}
          isRefreshing={false}
        />
        <div className="flex-1 flex items-center justify-center p-8">
          <div className="text-center max-w-sm">
            {isTakingLong ? (
              // Long loading state with options
              <>
                <div className="text-4xl mb-3">⏳</div>
                <div className="text-sm font-medium text-yellow-400">Taking longer than usual...</div>
                <div className="text-xs text-secondary/40 mt-2">
                  The project scan is taking longer than expected ({elapsedTime}s).
                  <br />
                  This can happen with large projects.
                </div>
                <div className="mt-4 flex flex-col gap-2">
                  <button
                    onClick={handleRefresh}
                    className="px-4 py-2 rounded text-xs font-medium bg-blue-600 hover:bg-blue-500 text-white transition-colors inline-flex items-center justify-center gap-2"
                  >
                    <RefreshCw size={14} />
                    Try Again
                  </button>
                  <button
                    onClick={handleCancelLoad}
                    className="px-4 py-2 rounded text-xs font-medium bg-btn-hover/30 text-secondary hover:bg-btn-hover/50 hover:text-primary transition-colors inline-flex items-center justify-center gap-2"
                  >
                    <X size={14} />
                    Cancel Loading
                  </button>
                  <div className="text-[8px] text-secondary/20 mt-1">
                    Attempt {loadAttempts} • {elapsedTime}s elapsed
                  </div>
                </div>
              </>
            ) : (
              // Normal loading state
              <>
                <RefreshCw size={32} className="animate-spin text-blue-400 mx-auto mb-3" />
                <div className="text-sm text-secondary/60">Analyzing project...</div>
                <div className="text-xs text-secondary/30 mt-1">Building project map</div>
                {elapsedTime > 3 && (
                  <div className="text-[10px] text-secondary/20 mt-2">
                    {elapsedTime}s elapsed
                  </div>
                )}
                <button
                  onClick={handleCancelLoad}
                  className="mt-4 px-3 py-1.5 rounded text-[10px] font-medium text-secondary/40 hover:text-secondary/70 hover:bg-btn-hover/20 transition-colors inline-flex items-center gap-1"
                >
                  <X size={12} />
                  Cancel
                </button>
              </>
            )}
          </div>
        </div>
      </div>
    );
  }

  // ===== ERROR STATE =====
  if (error) {
    const isScanError = error === 'Scan already in progress';
    const isNoProject = error === 'No project open';
    const isCancelled = error === 'Loading cancelled';

    return (
      <div className="h-full flex flex-col">
        <ProjectMapToolbar
          onRefresh={handleRefresh}
          onZoomIn={() => {}}
          onZoomOut={() => {}}
          onFit={() => {}}
          onToggleFilters={() => {}}
          onToggleStats={() => {}}
          filterCount={0}
          isRefreshing={false}
        />
        <div className="flex-1 flex items-center justify-center p-8">
          <div className="text-center max-w-md">
            {isNoProject ? (
              // No project open
              <>
                <div className="text-5xl mb-4">🗺</div>
                <div className="text-sm font-medium text-secondary/60">No Project Open</div>
                <div className="text-xs text-secondary/40 mt-2">
                  Open a project to visualize its architecture and file relationships.
                </div>
                <button
                  onClick={() => {
                    const event = new CustomEvent('openFolderDialog');
                    window.dispatchEvent(event);
                  }}
                  className="mt-4 px-4 py-2 rounded text-xs font-medium bg-blue-600 hover:bg-blue-500 text-white transition-colors inline-flex items-center gap-2"
                >
                  <FolderOpen size={14} />
                  Open Folder
                </button>
              </>
            ) : isCancelled ? (
              // User cancelled
              <>
                <div className="text-4xl mb-3">⏹</div>
                <div className="text-sm font-medium text-secondary/60">Loading Cancelled</div>
                <div className="text-xs text-secondary/40 mt-2">
                  The project scan was cancelled.
                </div>
                <button
                  onClick={handleRefresh}
                  className="mt-4 px-4 py-2 rounded text-xs font-medium bg-blue-600 hover:bg-blue-500 text-white transition-colors inline-flex items-center gap-2"
                >
                  <RefreshCw size={14} />
                  Start Over
                </button>
              </>
            ) : isScanError ? (
              // Scan in progress
              <>
                <div className="text-4xl mb-3"></div>
                <div className="text-sm font-medium text-yellow-400">Project Map</div>
                <div className="text-xs text-secondary/40 mt-2">
                  Click the below button to show the results.
                </div>
                
                <button
                  onClick={handleRefresh}
                  className="mt-4 px-4 py-2 rounded text-xs font-medium bg-btn-hover/30 text-secondary hover:bg-btn-hover/50 hover:text-primary transition-colors inline-flex items-center gap-2"
                >
                  <RefreshCw size={14} />
                  Open
                </button>
              </>
            ) : (
              // Other errors
              <>
                <div className="text-4xl mb-3">❌</div>
                <div className="text-sm font-medium text-red-400">{error}</div>
                <div className="text-xs text-secondary/40 mt-2">
                  Something went wrong while analyzing your project.
                </div>
                <div className="mt-4 flex flex-col gap-2">
                  <button
                    onClick={() => loadProjectMap(true)}
                    className="px-4 py-2 rounded text-xs font-medium bg-blue-600 hover:bg-blue-500 text-white transition-colors inline-flex items-center justify-center gap-2"
                  >
                    <RefreshCw size={14} />
                    Try Again
                  </button>
                  <button
                    onClick={() => setError(null)}
                    className="px-4 py-2 rounded text-xs font-medium bg-btn-hover/30 text-secondary hover:bg-btn-hover/50 hover:text-primary transition-colors inline-flex items-center justify-center gap-2"
                  >
                    <X size={14} />
                    Dismiss
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      </div>
    );
  }

  // ===== EMPTY STATE (No nodes) =====
  if (nodes.length === 0) {
    return (
      <div className="h-full flex flex-col">
        <ProjectMapToolbar
          onRefresh={handleRefresh}
          onZoomIn={() => {}}
          onZoomOut={() => {}}
          onFit={() => {}}
          onToggleFilters={() => {}}
          onToggleStats={() => {}}
          filterCount={0}
          isRefreshing={false}
        />
        <div className="flex-1 flex items-center justify-center p-8">
          <div className="text-center">
            <div className="text-5xl mb-4">🗺</div>
            <div className="text-sm font-medium text-secondary/60">No Files Found</div>
            <div className="text-xs text-secondary/40 mt-2 max-w-sm">
              No supported source files were found in your project.
              <br />
              Supported: TypeScript, TSX, JavaScript, JSX
            </div>
            <button
              onClick={handleRefresh}
              className="mt-4 px-4 py-2 rounded text-xs font-medium bg-blue-600 hover:bg-blue-500 text-white transition-colors inline-flex items-center gap-2"
            >
              <RefreshCw size={14} />
              Refresh
            </button>
          </div>
        </div>
      </div>
    );
  }

  // ===== MAIN VIEW =====
  return (
    <div className={rootClasses} style={rootStyle}>
      <ProjectMapToolbar
        onRefresh={handleRefresh}
        onZoomIn={() => {}}
        onZoomOut={() => {}}
        onFit={() => {}}
        onToggleFilters={() => {}}
        onToggleStats={() => setShowStats(!showStats)}
        filterCount={activeFilterCount}
        isRefreshing={isRefreshing}
        isFullscreen={isFullscreen}
        onToggleFullscreen={handleToggleFullscreen}
      />

      <div className="flex-1 flex overflow-hidden min-h-0">
        <div className="flex-1 relative min-w-0 min-h-0">
          <ProjectMindMap
            nodes={nodes}
            edges={edges}
            selectedNodeId={selectedNodeId}
            filter={filter}
            onNodeSelect={handleNodeSelect}
            fitSignal={isFullscreen}
          />
        </div>

        <div
          className="w-[320px] flex-shrink-0 overflow-y-auto p-2 space-y-2"
          style={{ borderLeft: '1px solid var(--vsc-side-bar-border)' }}
        >
          {showStats && stats && (
            <DependencyStats stats={stats} />
          )}

          {selectedNode && (
            <NodeDetailsPanel
              node={selectedNode}
              onClose={() => setSelectedNode(null)}
            />
          )}

          {!selectedNode && nodes.length > 0 && (
            <div
              className="rounded-lg p-3 text-center"
              style={{
                backgroundColor: 'var(--vsc-toolbar-hoverBackground)',
                border: '1px solid var(--vsc-side-bar-border)',
              }}
            >
              <div className="text-xs text-secondary/40">
                Select a node to view details
              </div>
              <div className="text-[9px] text-secondary/30 mt-1">
                Click any file or folder in the graph
              </div>
            </div>
          )}
        </div>
      </div>

      {isRefreshing && (
        <div
          className="absolute inset-0 flex items-center justify-center pointer-events-none"
          style={{ backgroundColor: 'rgba(0,0,0,0.3)' }}
        >
          <div className="bg-sideBar-background rounded-lg p-4 shadow-lg pointer-events-auto">
            <div className="flex items-center gap-3">
              <RefreshCw size={16} className="animate-spin text-blue-400" />
              <span className="text-sm text-primary">Refreshing project map...</span>
            </div>
            <button
              onClick={handleCancelLoad}
              className="mt-2 text-[9px] text-secondary/40 hover:text-secondary/70 transition-colors"
            >
              Cancel
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

export default ProjectMapPage;