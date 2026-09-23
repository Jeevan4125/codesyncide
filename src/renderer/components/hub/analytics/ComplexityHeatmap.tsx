// src/renderer/components/hub/analytics/ComplexityHeatmap.tsx

import React, { useState } from 'react';
import { ComplexityMetrics } from '../../../types/analytics';

interface ComplexityHeatmapProps {
  complexity: ComplexityMetrics;
  isLive?: boolean;
  onSelectLevel?: (level: 'low' | 'medium' | 'high' | 'critical') => void;
}

const LEVEL_META = {
  low: { label: 'Low', bar: 'bg-green-500', chip: 'bg-green-500/20 text-green-400' },
  medium: { label: 'Medium', bar: 'bg-yellow-500', chip: 'bg-yellow-500/20 text-yellow-400' },
  high: { label: 'High', bar: 'bg-orange-500', chip: 'bg-orange-500/20 text-orange-400' },
  critical: { label: 'Critical', bar: 'bg-red-500', chip: 'bg-red-500/20 text-red-400' },
} as const;

const ComplexityHeatmap: React.FC<ComplexityHeatmapProps> = ({ complexity, isLive, onSelectLevel }) => {
  const { totalFiles, low, medium, high, critical, averageComplexity } = complexity;
  const [selected, setSelected] = useState<keyof typeof LEVEL_META | null>(null);

  const levels = (['low', 'medium', 'high', 'critical'] as const).map((key) => ({
    key,
    count: { low, medium, high, critical }[key],
    ...LEVEL_META[key],
  }));

  const maxCount = Math.max(low, medium, high, critical, 1);

  const handleClick = (level: keyof typeof LEVEL_META) => {
    setSelected((prev) => (prev === level ? null : level));
    onSelectLevel?.(level);
  };

  return (
    <div>
      <div className="flex items-center justify-between mb-2">
        <div className="text-[10px] font-semibold uppercase tracking-wider text-secondary/40">
          🧠 Complexity
        </div>
        {isLive && (
          <span className="flex items-center gap-1 text-[7px] text-green-400">
            <span className="relative flex h-1.5 w-1.5">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-green-400 opacity-75" />
              <span className="relative inline-flex rounded-full h-1.5 w-1.5 bg-green-500" />
            </span>
            live
          </span>
        )}
      </div>

      <div className="space-y-1.5">
        {levels.map((level) => (
          <button
            key={level.key}
            onClick={() => handleClick(level.key)}
            className={`w-full text-left rounded transition-opacity ${
              selected && selected !== level.key ? 'opacity-40' : 'opacity-100'
            }`}
          >
            <div className="flex items-center justify-between text-[9px]">
              <span className={`${level.chip} px-1.5 py-0.5 rounded`}>{level.label}</span>
              <span className="text-secondary/40">{level.count} files</span>
            </div>
            <div
              className="h-1.5 rounded-full mt-0.5 overflow-hidden"
              style={{ backgroundColor: 'var(--vsc-sideBar-background)' }}
            >
              <div
                className={`h-full rounded-full transition-all duration-500 ${level.bar}`}
                style={{ width: `${(level.count / maxCount) * 100}%` }}
              />
            </div>
          </button>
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