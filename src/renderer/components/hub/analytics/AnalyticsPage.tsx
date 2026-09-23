// src/renderer/components/hub/analytics/AnalyticsPage.tsx

import React, { useState, useCallback, useEffect } from 'react';
import { useAnalyticsStore } from '../../../store/analyticsStore';
import { analyticsService } from '../../../services/analyticsService';
import KPICard from './KPICard';
import LanguageChart from './LanguageChart';
import DependencyHealth from './DependencyHealth';
import ComplexityHeatmap from './ComplexityHeatmap';
import TechnicalDebtList from './TechnicalDebtList';
import HotspotList from './HotspotList';
import HealthScore from './HealthScore';
import RecommendationsList from './RecommendationsList';
import { RefreshCw, Zap, Filter, Wifi, WifiOff } from 'lucide-react';

const AnalyticsPage: React.FC = () => {
  const {
    analytics, isLoading, isDeepAnalyzing, error, lastUpdated, progress, connectionStatus,
  } = useAnalyticsStore();
  const [showFilters, setShowFilters] = useState(false);

  useEffect(() => {
    if (!analytics && !isLoading) {
      analyticsService.analyzeProject(false);
    }
    return () => analyticsService.disconnect();
  }, []);

  const handleRefresh = useCallback(() => analyticsService.refresh(), []);
  const handleDeepAnalyze = useCallback(() => analyticsService.deepAnalyze(), []);

  const handleViewCircular = useCallback(() => {
    window.dispatchEvent(new CustomEvent('codesync-hub-navigate', { detail: { tab: 'project-map' } }));
  }, []);

  const handleOpenFile = useCallback((path: string, line?: number) => {
    window.dispatchEvent(new CustomEvent('openFileByPath', { detail: { path, line } }));
  }, []);

  const formatTime = (timestamp: number) => {
    const diff = Date.now() - timestamp;
    const minutes = Math.floor(diff / 60000);
    if (minutes < 1) return 'Just now';
    if (minutes < 60) return `${minutes}m ago`;
    const hours = Math.floor(minutes / 60);
    if (hours < 24) return `${hours}h ago`;
    return new Date(timestamp).toLocaleString();
  };

  const isLive = connectionStatus === 'live';

  if ((isLoading || isDeepAnalyzing) && !analytics) {
    return (
      <div className="flex items-center justify-center h-full text-secondary/40">
        <div className="text-center w-64">
          <div className="text-sm">Analyzing project...</div>
          <div className="text-xs mt-1 text-secondary/30">{progress?.message || 'Building codebase intelligence'}</div>
          <div className="h-1 rounded-full mt-3 overflow-hidden" style={{ backgroundColor: 'var(--vsc-sideBar-background)' }}>
            <div
              className="h-full bg-blue-500 rounded-full transition-all duration-300"
              style={{ width: `${progress?.pct ?? 5}%` }}
            />
          </div>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex items-center justify-center h-full">
        <div className="text-center text-red-500">
          <div className="text-lg mb-2">❌</div>
          <div className="text-sm font-medium">{error}</div>
          <button
            onClick={handleRefresh}
            className="mt-2 px-3 py-1 rounded text-xs font-medium bg-blue-600 hover:bg-blue-500 text-white transition-colors"
          >
            Retry
          </button>
        </div>
      </div>
    );
  }

  if (!analytics) {
    return (
      <div className="flex items-center justify-center h-full text-secondary/40">
        <div className="text-center">
          <div className="text-2xl mb-2">📊</div>
          <div className="text-sm font-medium text-secondary/60">No Analytics Data</div>
          <div className="text-xs mt-1 text-secondary/40 max-w-sm">
            Open a project or click "Analyze Project" to generate codebase intelligence.
          </div>
          <button
            onClick={handleDeepAnalyze}
            className="mt-3 px-4 py-1.5 rounded text-xs font-medium bg-blue-600 hover:bg-blue-500 text-white transition-colors"
          >
            Analyze Project
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="h-full flex flex-col overflow-hidden">
      {/* Header */}
      <div
        className="flex items-center justify-between px-4 py-2 flex-shrink-0"
        style={{ borderBottom: '1px solid var(--vsc-side-bar-border)', backgroundColor: 'var(--vsc-sideBar-background)' }}
      >
        <div className="flex items-center gap-4">
          <span className="text-sm font-semibold text-primary">📊 Codebase Analytics</span>
          <span className="text-[10px] text-secondary/40">{analytics.projectName}</span>
          <span className="text-[9px] text-secondary/30">Last analyzed: {formatTime(analytics.lastAnalyzed)}</span>
          <span
            className={`flex items-center gap-1 text-[9px] px-1.5 py-0.5 rounded ${
              isLive ? 'text-green-400 bg-green-500/10' : 'text-secondary/40 bg-secondary/10'
            }`}
            title={isLive ? 'Connected — auto-updates as files change' : 'Not connected to live updates'}
          >
            {isLive ? <Wifi size={10} /> : <WifiOff size={10} />}
            {isLive ? 'Live' : connectionStatus === 'connecting' ? 'Connecting…' : 'Offline'}
          </span>
        </div>

        <div className="flex items-center gap-1">
          <button
            onClick={handleRefresh}
            className="p-1.5 rounded text-secondary hover:bg-btn-hover/30 hover:text-primary transition-colors"
            title="Refresh"
          >
            <RefreshCw size={14} className={isLoading ? 'animate-spin' : ''} />
          </button>
          <button
            onClick={handleDeepAnalyze}
            className="p-1.5 rounded text-secondary hover:bg-btn-hover/30 hover:text-primary transition-colors"
            title="Deep Analyze"
          >
            <Zap size={14} className={isDeepAnalyzing ? 'animate-pulse text-yellow-400' : ''} />
          </button>
          <div className="w-px h-4 bg-[var(--vsc-side-bar-border)]" />
          <button
            onClick={() => setShowFilters(!showFilters)}
            className={`p-1.5 rounded transition-colors ${showFilters ? 'bg-btn-hover/30 text-primary' : 'text-secondary hover:bg-btn-hover/30 hover:text-primary'}`}
            title="Filters"
          >
            <Filter size={14} />
          </button>
        </div>
      </div>

      {/* Content */}
      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        <div className="grid grid-cols-6 gap-3">
          <KPICard icon="📁" label="Files" value={analytics.files} subtitle={analytics.files > 0 ? `${analytics.folders} folders` : undefined} />
          <KPICard icon="📝" label="Lines" value={analytics.lines.toLocaleString()} subtitle={`${analytics.codeLines.toLocaleString()} code, ${analytics.commentLines.toLocaleString()} comments`} />
          <KPICard icon="⚛" label="Components" value={analytics.components} />
          <KPICard icon="⚙" label="Services" value={analytics.services} />
          <KPICard icon="🔗" label="Dependencies" value={analytics.dependencies.total} subtitle={`${analytics.dependencies.resolved} resolved`} />
          <KPICard icon="❤️" label="Health" value={`${analytics.health.score}%`} subtitle={analytics.health.score >= 70 ? '✅ Good' : '⚠️ Needs attention'} />
        </div>

        <div className="grid grid-cols-2 gap-4">
          <div className="rounded-lg p-3" style={{ backgroundColor: 'var(--vsc-toolbar-hoverBackground)', border: '1px solid var(--vsc-side-bar-border)' }}>
            <LanguageChart languages={analytics.languages} />
          </div>
          <div className="rounded-lg p-3" style={{ backgroundColor: 'var(--vsc-toolbar-hoverBackground)', border: '1px solid var(--vsc-side-bar-border)' }}>
            <HealthScore health={analytics.health} />
          </div>
        </div>

        <div className="rounded-lg p-3" style={{ backgroundColor: 'var(--vsc-toolbar-hoverBackground)', border: '1px solid var(--vsc-side-bar-border)' }}>
          <DependencyHealth dependencies={analytics.dependencies} onViewCircular={handleViewCircular} />
        </div>

        <div className="grid grid-cols-3 gap-4">
          <div className="rounded-lg p-3" style={{ backgroundColor: 'var(--vsc-toolbar-hoverBackground)', border: '1px solid var(--vsc-side-bar-border)' }}>
            <HotspotList hotspots={analytics.hotspots} onOpenFile={handleOpenFile} />
          </div>
          <div className="rounded-lg p-3" style={{ backgroundColor: 'var(--vsc-toolbar-hoverBackground)', border: '1px solid var(--vsc-side-bar-border)' }}>
            <ComplexityHeatmap complexity={analytics.complexity} isLive={isLive} />
          </div>
          <div className="rounded-lg p-3" style={{ backgroundColor: 'var(--vsc-toolbar-hoverBackground)', border: '1px solid var(--vsc-side-bar-border)' }}>
            <TechnicalDebtList technicalDebt={analytics.technicalDebt} todos={analytics.todos} onOpenFile={handleOpenFile} />
          </div>
        </div>

        {analytics.recommendations.length > 0 && (
          <div className="rounded-lg p-3" style={{ backgroundColor: 'var(--vsc-toolbar-hoverBackground)', border: '1px solid var(--vsc-side-bar-border)' }}>
            <RecommendationsList recommendations={analytics.recommendations} />
          </div>
        )}

        {analytics.mostConnected.length > 0 && (
          <div className="rounded-lg p-3" style={{ backgroundColor: 'var(--vsc-toolbar-hoverBackground)', border: '1px solid var(--vsc-side-bar-border)' }}>
            <div className="text-[10px] font-semibold uppercase tracking-wider text-secondary/40 mb-2">🔗 Most Connected Files</div>
            <div className="grid grid-cols-5 gap-1">
              {analytics.mostConnected.slice(0, 5).map((file) => (
                <div key={file.filePath} className="rounded p-1.5 cursor-pointer hover:bg-btn-hover/20 transition-colors" style={{ backgroundColor: 'var(--vsc-sideBar-background)' }} onClick={() => handleOpenFile(file.filePath)}>
                  <div className="text-[8px] text-primary truncate">{file.fileName.replace(/^[^\s]+\s/, '')}</div>
                  <div className="text-[7px] text-secondary/40">{file.connections} connections</div>
                </div>
              ))}
            </div>
          </div>
        )}

        {analytics.largestFiles.length > 0 && (
          <div className="rounded-lg p-3" style={{ backgroundColor: 'var(--vsc-toolbar-hoverBackground)', border: '1px solid var(--vsc-side-bar-border)' }}>
            <div className="text-[10px] font-semibold uppercase tracking-wider text-secondary/40 mb-2">📏 Largest Files</div>
            <div className="grid grid-cols-5 gap-1">
              {analytics.largestFiles.slice(0, 5).map((file) => (
                <div key={file.filePath} className="rounded p-1.5 cursor-pointer hover:bg-btn-hover/20 transition-colors" style={{ backgroundColor: 'var(--vsc-sideBar-background)' }} onClick={() => handleOpenFile(file.filePath)}>
                  <div className="text-[8px] text-primary truncate">{file.fileName.replace(/^[^\s]+\s/, '')}</div>
                  <div className="text-[7px] text-secondary/40">{file.lines.toLocaleString()} lines</div>
                </div>
              ))}
            </div>
          </div>
        )}

        <div className="text-[8px] text-secondary/30 text-center py-2">
          Analytics powered by CodeSync Intelligence Engine {isLive && '· live'}
        </div>
      </div>
    </div>
  );
};

export default AnalyticsPage;