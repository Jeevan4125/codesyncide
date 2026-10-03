// src/renderer/components/hub/analytics/SourceBreakdownChart.tsx
import React, { useState } from 'react';
import { Layers, Zap } from 'lucide-react';

interface SourceItem {
  source: string;
  count: number;
}

interface SourceBreakdownChartProps {
  activeUsersBySource: SourceItem[];
  keyEventsBySource: SourceItem[];
  onSelectSource?: (source: string) => void;
}

const formatSource = (src: string) => {
  const map: Record<string, string> = {
    editor: 'Monaco Editor',
    collaboration: 'Team Rooms',
    tasks: 'Task Board',
    chat: 'Team Chat',
    web: 'Web / Auth Client',
    auth: 'Authentication',
  };
  return map[src.toLowerCase()] || src.replace(/_/g, ' ').replace(/\b\w/g, (l) => l.toUpperCase());
};

const SOURCE_COLORS: Record<string, string> = {
  editor: '#38bdf8',
  collaboration: '#a855f7',
  tasks: '#4ade80',
  chat: '#fbbf24',
  web: '#f43f5e',
  auth: '#06b6d4',
};

export const SourceBreakdownChart: React.FC<SourceBreakdownChartProps> = ({
  activeUsersBySource,
  keyEventsBySource,
  onSelectSource,
}) => {
  const [hoveredSource, setHoveredSource] = useState<string | null>(null);

  const totalUsers = activeUsersBySource.reduce((s, i) => s + i.count, 0) || 1;
  const totalEvents = keyEventsBySource.reduce((s, i) => s + i.count, 0) || 1;

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
      {/* Active Users by Source */}
      <div
        className="rounded-xl p-4 border transition-all duration-300"
        style={{
          backgroundColor: 'var(--vsc-sideBar-background, #252526)',
          borderColor: 'var(--vsc-side-bar-border, #3c3c3c)',
        }}
      >
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2">
            <span className="p-1 rounded bg-sky-500/10 text-sky-400">
              <Layers size={14} />
            </span>
            <span className="text-xs font-semibold text-primary">Active Users by Channel</span>
          </div>
          <span className="text-[10px] text-secondary font-mono">
            {totalUsers} Total
          </span>
        </div>

        {activeUsersBySource.length === 0 ? (
          <div className="py-6 text-center text-xs text-secondary/50">
            No source activity recorded in this period.
          </div>
        ) : (
          <div className="space-y-2.5">
            {activeUsersBySource.map((item) => {
              const color = SOURCE_COLORS[item.source.toLowerCase()] || '#38bdf8';
              const pct = Math.round((item.count / totalUsers) * 1000) / 10;
              const isHovered = hoveredSource === `users-${item.source}`;

              return (
                <div
                  key={item.source}
                  className="group cursor-pointer"
                  onMouseEnter={() => setHoveredSource(`users-${item.source}`)}
                  onMouseLeave={() => setHoveredSource(null)}
                  onClick={() => onSelectSource && onSelectSource(item.source)}
                >
                  <div className="flex items-center justify-between text-xs mb-1">
                    <span className="flex items-center gap-2 text-secondary group-hover:text-primary transition-colors">
                      <span
                        className="w-2 h-2 rounded-full transition-transform group-hover:scale-125"
                        style={{
                          backgroundColor: color,
                          boxShadow: isHovered ? `0 0 10px ${color}` : undefined,
                        }}
                      />
                      {formatSource(item.source)}
                    </span>
                    <div className="flex items-center gap-2 font-mono text-[11px]">
                      <span className="text-primary font-medium">{item.count}</span>
                      <span className="text-secondary/60">({pct}%)</span>
                    </div>
                  </div>
                  <div className="h-1.5 w-full bg-white/5 rounded-full overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all duration-500"
                      style={{
                        width: `${pct}%`,
                        backgroundColor: color,
                        boxShadow: isHovered ? `0 0 12px ${color}` : undefined,
                      }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Key Events by Source */}
      <div
        className="rounded-xl p-4 border transition-all duration-300"
        style={{
          backgroundColor: 'var(--vsc-sideBar-background, #252526)',
          borderColor: 'var(--vsc-side-bar-border, #3c3c3c)',
        }}
      >
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2">
            <span className="p-1 rounded bg-purple-500/10 text-purple-400">
              <Zap size={14} />
            </span>
            <span className="text-xs font-semibold text-primary">Key Events by Channel</span>
          </div>
          <span className="text-[10px] text-secondary font-mono">
            {totalEvents} Events
          </span>
        </div>

        {keyEventsBySource.length === 0 ? (
          <div className="py-6 text-center text-xs text-secondary/50">
            No channel events recorded in this period.
          </div>
        ) : (
          <div className="space-y-2.5">
            {keyEventsBySource.map((item) => {
              const color = SOURCE_COLORS[item.source.toLowerCase()] || '#a855f7';
              const pct = Math.round((item.count / totalEvents) * 1000) / 10;
              const isHovered = hoveredSource === `events-${item.source}`;

              return (
                <div
                  key={item.source}
                  className="group cursor-pointer"
                  onMouseEnter={() => setHoveredSource(`events-${item.source}`)}
                  onMouseLeave={() => setHoveredSource(null)}
                  onClick={() => onSelectSource && onSelectSource(item.source)}
                >
                  <div className="flex items-center justify-between text-xs mb-1">
                    <span className="flex items-center gap-2 text-secondary group-hover:text-primary transition-colors">
                      <span
                        className="w-2 h-2 rounded-full transition-transform group-hover:scale-125"
                        style={{
                          backgroundColor: color,
                          boxShadow: isHovered ? `0 0 10px ${color}` : undefined,
                        }}
                      />
                      {formatSource(item.source)}
                    </span>
                    <div className="flex items-center gap-2 font-mono text-[11px]">
                      <span className="text-primary font-medium">{item.count}</span>
                      <span className="text-secondary/60">({pct}%)</span>
                    </div>
                  </div>
                  <div className="h-1.5 w-full bg-white/5 rounded-full overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all duration-500"
                      style={{
                        width: `${pct}%`,
                        backgroundColor: color,
                        boxShadow: isHovered ? `0 0 12px ${color}` : undefined,
                      }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};

export default SourceBreakdownChart;
