// src/renderer/components/hub/analytics/ComplexityHeatmap.tsx

import React from 'react';
import { ComplexityMetrics } from '../../../types/analytics';

interface ComplexityHeatmapProps {
  complexity: ComplexityMetrics;
}

const ComplexityHeatmap: React.FC<ComplexityHeatmapProps> = ({ complexity }) => {
  const { totalFiles, low, medium, high, critical, averageComplexity } = complexity;

  const getLevelColor = (level: string) => {
    switch (level) {
      case 'low': return 'bg-green-500/20 text-green-400';
      case 'medium': return 'bg-yellow-500/20 text-yellow-400';
      case 'high': return 'bg-orange-500/20 text-orange-400';
      case 'critical': return 'bg-red-500/20 text-red-400';
      default: return 'bg-secondary/10 text-secondary/40';
    }
  };

  const getLevelLabel = (level: string) => {
    switch (level) {
      case 'low': return 'Low';
      case 'medium': return 'Medium';
      case 'high': return 'High';
      case 'critical': return 'Critical';
      default: return '';
    }
  };

  const levels = [
    { key: 'low', count: low, color: 'bg-green-500' },
    { key: 'medium', count: medium, color: 'bg-yellow-500' },
    { key: 'high', count: high, color: 'bg-orange-500' },
    { key: 'critical', count: critical, color: 'bg-red-500' },
  ];

  const maxCount = Math.max(low, medium, high, critical, 1);

  return (
    <div>
      <div className="text-[10px] font-semibold uppercase tracking-wider text-secondary/40 mb-2">
        🧠 Complexity
      </div>

      <div className="space-y-1.5">
        {levels.map((level) => (
          <div key={level.key}>
            <div className="flex items-center justify-between text-[9px]">
              <span className={`${getLevelColor(level.key)} px-1.5 py-0.5 rounded`}>
                {getLevelLabel(level.key)}
              </span>
              <span className="text-secondary/40">{level.count} files</span>
            </div>
            <div
              className="h-1.5 rounded-full mt-0.5 overflow-hidden"
              style={{ backgroundColor: 'var(--vsc-sideBar-background)' }}
            >
              <div
                className={`h-full rounded-full transition-all duration-500 ${level.color}`}
                style={{
                  width: `${(level.count / maxCount) * 100}%`,
                }}
              />
            </div>
          </div>
        ))}
      </div>

      <div className="flex justify-between text-[8px] text-secondary/30 mt-2 pt-2 border-t border-[var(--vsc-side-bar-border)]">
        <span>{totalFiles} files analyzed</span>
        <span>Avg: {averageComplexity.toFixed(1)}</span>
      </div>

      {critical > 0 && (
        <div className="mt-1.5 text-[8px] text-red-400 bg-red-500/10 px-2 py-0.5 rounded">
          ⚠ {critical} critical complexity {critical === 1 ? 'file' : 'files'} need attention
        </div>
      )}
    </div>
  );
};

export default ComplexityHeatmap;