// src/renderer/components/hub/analytics/HotspotList.tsx

import React, { useCallback } from 'react';
import { CodeHotspot } from '../../../types/analytics';

interface HotspotListProps {
  hotspots: CodeHotspot[];
  onOpenFile?: (path: string) => void;
}

const HotspotList: React.FC<HotspotListProps> = ({ hotspots, onOpenFile }) => {
  const handleOpenFile = useCallback((path: string) => {
    if (onOpenFile) {
      onOpenFile(path);
    } else {
      const event = new CustomEvent('openFileByPath', {
        detail: { path }
      });
      window.dispatchEvent(event);
    }
  }, [onOpenFile]);

  if (hotspots.length === 0) {
    return (
      <div>
        <div className="text-[10px] font-semibold uppercase tracking-wider text-secondary/40 mb-2">
          🔥 Code Hotspots
        </div>
        <div className="text-[9px] text-green-400">✓ No hotspots detected</div>
        <div className="text-[7px] text-secondary/30 mt-1">All files are within normal complexity bounds</div>
      </div>
    );
  }

  return (
    <div>
      <div className="text-[10px] font-semibold uppercase tracking-wider text-secondary/40 mb-2">
        🔥 Code Hotspots
      </div>

      <div className="space-y-1.5">
        {hotspots.map((hotspot) => (
          <div
            key={hotspot.filePath}
            className="rounded p-1.5 cursor-pointer hover:bg-btn-hover/20 transition-colors"
            style={{ backgroundColor: 'var(--vsc-sideBar-background)' }}
            onClick={() => handleOpenFile(hotspot.filePath)}
          >
            <div className="flex items-center justify-between">
              <span className="text-[9px] text-primary truncate">
                {hotspot.fileName.replace(/^[^\s]+\s/, '')}
              </span>
              <span className={`text-[8px] font-medium px-1.5 py-0.5 rounded ${
                hotspot.score >= 70 ? 'bg-red-500/20 text-red-400' :
                hotspot.score >= 50 ? 'bg-orange-500/20 text-orange-400' :
                'bg-yellow-500/20 text-yellow-400'
              }`}>
                {hotspot.score}
              </span>
            </div>
            <div className="flex items-center gap-2 text-[7px] text-secondary/40 mt-0.5">
              <span>📄 {hotspot.metrics.lines} lines</span>
              <span>🔗 {hotspot.metrics.imports} imports</span>
              <span>📥 {hotspot.metrics.dependents} dependents</span>
            </div>
            <div className="text-[6px] text-secondary/30 mt-0.5 truncate">
              {hotspot.reason}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};

export default HotspotList;