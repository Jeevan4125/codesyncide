import React, { useCallback } from 'react';
import { RefreshCw, ZoomIn, ZoomOut, Maximize2, Minimize2, Filter, BarChart3 } from 'lucide-react';
import { useProjectMapStore } from '../../../store/projectMapStore';

interface ProjectMapToolbarProps {
  onRefresh: () => void;
  onZoomIn: () => void;
  onZoomOut: () => void;
  onFit: () => void;
  onToggleFilters: () => void;
  onToggleStats: () => void;
  filterCount: number;
  isRefreshing: boolean;
  isFullscreen?: boolean;
  onToggleFullscreen?: () => void;
}

const ProjectMapToolbar: React.FC<ProjectMapToolbarProps> = ({
  onRefresh,
  onZoomIn,
  onZoomOut,
  onFit,
  onToggleFilters,
  onToggleStats,
  filterCount,
  isRefreshing,
  isFullscreen = false,
  onToggleFullscreen,
}) => {
  const { layout, viewMode, setLayout, setViewMode, nodes } = useProjectMapStore();

  const getNodeCount = () => {
    const projectNodes = nodes.filter(n => n.type === 'project').length;
    const folderNodes = nodes.filter(n => n.type === 'folder').length;
    const fileNodes = nodes.filter(n => n.type === 'file').length;
    const componentNodes = nodes.filter(n => n.type === 'component').length;
    const serviceNodes = nodes.filter(n => n.type === 'service').length;
    const apiNodes = nodes.filter(n => n.type === 'api').length;

    return { projectNodes, folderNodes, fileNodes, componentNodes, serviceNodes, apiNodes };
  };

  const counts = getNodeCount();

  const handleLayoutChange = useCallback((e: React.ChangeEvent<HTMLSelectElement>) => {
    const value = e.target.value as 'hierarchy' | 'force' | 'mindmap';
    setLayout(value);
  }, [setLayout]);

  const handleViewModeChange = useCallback((mode: 'overview' | 'files' | 'dependencies') => {
    setViewMode(mode);
  }, [setViewMode]);

  return (
    <div
      className="flex items-center justify-between px-4 py-2 flex-shrink-0"
      style={{
        borderBottom: '1px solid var(--vsc-side-bar-border)',
        backgroundColor: 'var(--vsc-sideBar-background)',
      }}
    >
      <div className="flex items-center gap-4">
        <span className="text-[10px] font-semibold uppercase tracking-wider text-secondary/40">
          🗺 Project Map
        </span>
        <div className="flex items-center gap-1 text-[8px] text-secondary/30">
          <span>{counts.componentNodes + counts.serviceNodes + counts.apiNodes} modules</span>
          <span>•</span>
          <span>{counts.fileNodes} files</span>
        </div>
      </div>

      <div className="flex items-center gap-1">
        <div className="flex rounded overflow-hidden border border-[var(--vsc-side-bar-border)]">
          <button
            onClick={() => handleViewModeChange('overview')}
            className={`px-2 py-0.5 text-[8px] transition-colors ${
              viewMode === 'overview'
                ? 'bg-blue-600/20 text-blue-400'
                : 'text-secondary/40 hover:text-secondary/70'
            }`}
          >
            Overview
          </button>
          <button
            onClick={() => handleViewModeChange('files')}
            className={`px-2 py-0.5 text-[8px] transition-colors ${
              viewMode === 'files'
                ? 'bg-blue-600/20 text-blue-400'
                : 'text-secondary/40 hover:text-secondary/70'
            }`}
          >
            Files
          </button>
          <button
            onClick={() => handleViewModeChange('dependencies')}
            className={`px-2 py-0.5 text-[8px] transition-colors ${
              viewMode === 'dependencies'
                ? 'bg-blue-600/20 text-blue-400'
                : 'text-secondary/40 hover:text-secondary/70'
            }`}
          >
            Dependencies
          </button>
        </div>

        <select
          value={layout}
          onChange={handleLayoutChange}
          className="px-2 py-0.5 rounded text-[8px] outline-none"
          style={{
            backgroundColor: 'var(--vsc-input-background)',
            color: 'var(--vsc-input-foreground)',
            border: '1px solid var(--vsc-input-border)',
          }}
        >
          <option value="hierarchy">Hierarchy</option>
          <option value="force">Force</option>
          <option value="mindmap">Mind Map</option>
        </select>

        <div className="w-px h-4 bg-[var(--vsc-side-bar-border)]" />

        <button
          onClick={onZoomIn}
          className="p-1 rounded hover:bg-btn-hover/30 text-secondary hover:text-primary transition-colors"
          title="Zoom In"
        >
          <ZoomIn size={14} />
        </button>
        <button
          onClick={onZoomOut}
          className="p-1 rounded hover:bg-btn-hover/30 text-secondary hover:text-primary transition-colors"
          title="Zoom Out"
        >
          <ZoomOut size={14} />
        </button>
        <button
          onClick={onFit}
          className="p-1 rounded hover:bg-btn-hover/30 text-secondary hover:text-primary transition-colors"
          title="Fit to Screen"
        >
          <Maximize2 size={14} />
        </button>

        <div className="w-px h-4 bg-[var(--vsc-side-bar-border)]" />

        <button
          onClick={onToggleFilters}
          className={`p-1 rounded transition-colors relative ${
            filterCount > 0
              ? 'bg-btn-hover/30 text-primary'
              : 'text-secondary hover:bg-btn-hover/30 hover:text-primary'
          }`}
          title="Filters"
        >
          <Filter size={14} />
          {filterCount > 0 && (
            <span className="absolute -top-0.5 -right-0.5 min-w-[12px] h-[12px] px-0.5 text-[7px] font-bold bg-blue-500 text-white rounded-full flex items-center justify-center">
              {filterCount}
            </span>
          )}
        </button>

        <button
          onClick={onToggleStats}
          className="p-1 rounded text-secondary hover:bg-btn-hover/30 hover:text-primary transition-colors"
          title="Statistics"
        >
          <BarChart3 size={14} />
        </button>

        <button
          onClick={onRefresh}
          className="p-1 rounded text-secondary hover:bg-btn-hover/30 hover:text-primary transition-colors"
          title="Refresh Map"
        >
          <RefreshCw size={14} className={isRefreshing ? 'animate-spin' : ''} />
        </button>

        {onToggleFullscreen && (
          <>
            <div className="w-px h-4 bg-[var(--vsc-side-bar-border)]" />
            <button
              onClick={onToggleFullscreen}
              className={`p-1 rounded transition-colors ${
                isFullscreen
                  ? 'bg-btn-hover/30 text-primary'
                  : 'text-secondary hover:bg-btn-hover/30 hover:text-primary'
              }`}
              title={isFullscreen ? 'Exit Fullscreen (Esc)' : 'Fullscreen'}
            >
              {isFullscreen ? <Minimize2 size={14} /> : <Maximize2 size={14} />}
            </button>
          </>
        )}
      </div>
    </div>
  );
};

export default ProjectMapToolbar;