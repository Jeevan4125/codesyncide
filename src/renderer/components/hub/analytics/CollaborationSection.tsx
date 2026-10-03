// src/renderer/components/hub/analytics/CollaborationSection.tsx
import React, { useState, useId } from 'react';
import { Share2, BarChart2, PieChart } from 'lucide-react';

interface CollaborationTypeCount {
  type: string;
  count: number;
}

interface ActivityDayCount {
  date: string;
  type: string;
  count: number;
}

interface EngagementTier {
  category: string;
  label: string;
  count: number;
  percentage: number;
}

interface CollaborationSectionProps {
  collaboration: CollaborationTypeCount[];
  activity: ActivityDayCount[];
  engagement: EngagementTier[];
  onSelectType?: (type: string) => void;
  onSelectDate?: (date: string) => void;
  onSelectEngagement?: (tier: string) => void;
}

const COLLAB_COLORS = ['#38bdf8', '#a855f7', '#4ade80', '#fbbf24', '#fb7185', '#06b6d4', '#ec4899'];
const TIER_COLORS: Record<string, string> = {
  highly_active: '#38bdf8',
  active: '#4ade80',
  moderate: '#fbbf24',
  low_activity: '#64748b',
};

const formatTypeName = (type: string) => {
  const map: Record<string, string> = {
    code_contribution: 'Code Contribution',
    file_edit: 'File Edits',
    task_created: 'Task Created',
    task_updated: 'Task Updated',
    task_completed: 'Task Completed',
    message_sent: 'Discussions / Chat',
    review_submitted: 'Code Review',
    join: 'Room Join',
    leave: 'Room Leave',
  };
  return map[type] || type.replace(/_/g, ' ').replace(/\b\w/g, (l) => l.toUpperCase());
};

export const CollaborationSection: React.FC<CollaborationSectionProps> = ({
  collaboration,
  activity,
  engagement,
  onSelectType,
  onSelectDate,
  onSelectEngagement,
}) => {
  const [hoveredSlice, setHoveredSlice] = useState<number | null>(null);
  const [hoveredBarDate, setHoveredBarDate] = useState<string | null>(null);
  const [hoveredTier, setHoveredTier] = useState<string | null>(null);
  const glowId = useId();

  const totalCollaboration = collaboration.reduce((s, i) => s + i.count, 0) || 1;

  // Aggregate daily activity
  const dailyMap = new Map<string, number>();
  activity.forEach((a) => {
    dailyMap.set(a.date, (dailyMap.get(a.date) || 0) + a.count);
  });
  const dailyList = Array.from(dailyMap.entries())
    .map(([date, count]) => ({ date, count }))
    .sort((a, b) => a.date.localeCompare(b.date));
  const maxDaily = Math.max(...dailyList.map((d) => d.count), 5);

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2">
        <span className="p-1 rounded bg-purple-500/10 text-purple-400">
          <Share2 size={16} />
        </span>
        <h2 className="text-sm font-semibold text-primary">Team Collaboration</h2>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* A. Collaboration Donut Chart */}
        <div
          className="rounded-xl p-4 border flex flex-col justify-between transition-all duration-300"
          style={{
            backgroundColor: 'var(--vsc-sideBar-background, #252526)',
            borderColor: 'var(--vsc-side-bar-border, #3c3c3c)',
          }}
        >
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-1.5">
              <PieChart size={14} className="text-sky-400" />
              <span className="text-xs font-semibold text-primary">Collaboration Distribution</span>
            </div>
            <span className="text-[10px] text-secondary font-mono">{totalCollaboration} Total</span>
          </div>

          {collaboration.length === 0 ? (
            <div className="py-10 text-center text-xs text-secondary/50">
              No collaboration events in this period.
            </div>
          ) : (
            <div className="flex flex-col sm:flex-row items-center gap-5 my-auto py-2">
              {/* SVG Donut */}
              <div className="relative w-32 h-32 flex-shrink-0 flex items-center justify-center">
                <svg viewBox="0 0 100 100" className="w-full h-full transform -rotate-90">
                  <defs>
                    <filter id={`collab-glow-${glowId}`}>
                      <feGaussianBlur stdDeviation="3" result="blur" />
                      <feMerge>
                        <feMergeNode in="blur" />
                        <feMergeNode in="SourceGraphic" />
                      </feMerge>
                    </filter>
                  </defs>
                  {(() => {
                    let cumulative = 0;
                    const radius = 38;
                    const circumference = 2 * Math.PI * radius;

                    return collaboration.map((item, idx) => {
                      const pct = item.count / totalCollaboration;
                      const strokeDasharray = `${pct * circumference} ${circumference}`;
                      const strokeDashoffset = -cumulative * circumference;
                      cumulative += pct;
                      const color = COLLAB_COLORS[idx % COLLAB_COLORS.length];
                      const isHovered = hoveredSlice === idx;

                      return (
                        <circle
                          key={item.type}
                          cx="50"
                          cy="50"
                          r={radius}
                          fill="transparent"
                          stroke={color}
                          strokeWidth={isHovered ? '14' : '10'}
                          strokeDasharray={strokeDasharray}
                          strokeDashoffset={strokeDashoffset}
                          className="cursor-pointer transition-all duration-200"
                          style={{
                            filter: isHovered ? `url(#collab-glow-${glowId})` : undefined,
                          }}
                          onMouseEnter={() => setHoveredSlice(idx)}
                          onMouseLeave={() => setHoveredSlice(null)}
                          onClick={() => onSelectType && onSelectType(item.type)}
                        />
                      );
                    });
                  })()}
                </svg>
                {/* Center count overlay */}
                <div className="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none">
                  <span className="text-sm font-bold text-primary">
                    {hoveredSlice !== null ? collaboration[hoveredSlice]?.count : totalCollaboration}
                  </span>
                  <span className="text-[9px] text-secondary/70 uppercase">
                    {hoveredSlice !== null ? formatTypeName(collaboration[hoveredSlice]?.type) : 'Events'}
                  </span>
                </div>
              </div>

              {/* Legend with click triggers */}
              <div className="space-y-1.5 flex-1 text-[11px] w-full">
                {collaboration.map((item, idx) => {
                  const color = COLLAB_COLORS[idx % COLLAB_COLORS.length];
                  const pct = Math.round((item.count / totalCollaboration) * 1000) / 10;
                  const isHovered = hoveredSlice === idx;

                  return (
                    <button
                      key={item.type}
                      className={`flex items-center justify-between w-full p-1 rounded transition-colors text-left ${
                        isHovered ? 'bg-white/10 text-primary' : 'text-secondary hover:text-primary hover:bg-white/5'
                      }`}
                      onMouseEnter={() => setHoveredSlice(idx)}
                      onMouseLeave={() => setHoveredSlice(null)}
                      onClick={() => onSelectType && onSelectType(item.type)}
                    >
                      <span className="flex items-center gap-1.5 truncate">
                        <span
                          className="w-2 h-2 rounded-full flex-shrink-0"
                          style={{
                            backgroundColor: color,
                            boxShadow: isHovered ? `0 0 8px ${color}` : undefined,
                          }}
                        />
                        <span className="truncate">{formatTypeName(item.type)}</span>
                      </span>
                      <span className="font-mono text-[10px] text-secondary ml-2 flex-shrink-0">
                        {item.count} ({pct}%)
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* B. Team Activity Bar Chart */}
        <div
          className="rounded-xl p-4 border flex flex-col justify-between transition-all duration-300"
          style={{
            backgroundColor: 'var(--vsc-sideBar-background, #252526)',
            borderColor: 'var(--vsc-side-bar-border, #3c3c3c)',
          }}
        >
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-1.5">
              <BarChart2 size={14} className="text-emerald-400" />
              <span className="text-xs font-semibold text-primary">Team Activity Timeline</span>
            </div>
            <span className="text-[10px] text-secondary">
              {dailyList.length} Active Days
            </span>
          </div>

          {dailyList.length === 0 ? (
            <div className="py-10 text-center text-xs text-secondary/50">
              No activity recorded in this period.
            </div>
          ) : (
            <div className="my-auto py-2">
              <div className="h-32 flex items-end gap-1.5 px-1 pb-1 border-b border-white/10 relative group">
                {dailyList.map((entry) => {
                  const heightPct = Math.max(8, (entry.count / maxDaily) * 100);
                  const isHovered = hoveredBarDate === entry.date;

                  return (
                    <div
                      key={entry.date}
                      className="flex-1 flex flex-col items-center justify-end h-full relative cursor-pointer"
                      onMouseEnter={() => setHoveredBarDate(entry.date)}
                      onMouseLeave={() => setHoveredBarDate(null)}
                      onClick={() => onSelectDate && onSelectDate(entry.date)}
                    >
                      {/* Bar with neon glow */}
                      <div
                        className="w-full rounded-t transition-all duration-200"
                        style={{
                          height: `${heightPct}%`,
                          backgroundColor: isHovered ? '#4ade80' : 'rgba(74, 222, 128, 0.65)',
                          boxShadow: isHovered
                            ? '0 0 12px rgba(74, 222, 128, 0.9), 0 -2px 6px #4ade80'
                            : '0 0 4px rgba(74, 222, 128, 0.2)',
                          transform: isHovered ? 'scaleY(1.04)' : undefined,
                        }}
                      />

                      {/* Tooltip on bar hover */}
                      {isHovered && (
                        <div
                          className="absolute -top-10 z-20 rounded px-2 py-1 text-[10px] font-mono shadow-lg border backdrop-blur-md pointer-events-none whitespace-nowrap"
                          style={{
                            backgroundColor: 'rgba(20, 20, 22, 0.95)',
                            borderColor: 'rgba(74, 222, 128, 0.5)',
                            color: '#4ade80',
                            boxShadow: '0 4px 12px rgba(0,0,0,0.5)',
                          }}
                        >
                          {new Date(entry.date).toLocaleDateString(undefined, {
                            month: 'short',
                            day: 'numeric',
                          })}
                          : <span className="font-bold text-primary">{entry.count} events</span>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
              <div className="flex justify-between text-[9px] text-secondary/60 mt-1 px-1">
                <span>
                  {new Date(dailyList[0].date).toLocaleDateString(undefined, {
                    month: 'short',
                    day: 'numeric',
                  })}
                </span>
                <span>
                  {new Date(dailyList[dailyList.length - 1].date).toLocaleDateString(undefined, {
                    month: 'short',
                    day: 'numeric',
                  })}
                </span>
              </div>
            </div>
          )}
        </div>

        {/* C. Team Engagement Donut / Distribution */}
        <div
          className="rounded-xl p-4 border flex flex-col justify-between transition-all duration-300"
          style={{
            backgroundColor: 'var(--vsc-sideBar-background, #252526)',
            borderColor: 'var(--vsc-side-bar-border, #3c3c3c)',
          }}
        >
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-1.5">
              <Share2 size={14} className="text-amber-400" />
              <span className="text-xs font-semibold text-primary">Member Engagement Tiers</span>
            </div>
            <span className="text-[10px] text-secondary">Click tier to filter</span>
          </div>

          <div className="space-y-2.5 my-auto py-2">
            {engagement.map((item) => {
              const color = TIER_COLORS[item.category] || '#38bdf8';
              const isHovered = hoveredTier === item.category;

              return (
                <div
                  key={item.category}
                  className={`group cursor-pointer p-2 rounded-lg transition-all border ${
                    isHovered ? 'bg-white/10 border-white/20' : 'bg-transparent border-transparent hover:bg-white/5'
                  }`}
                  onMouseEnter={() => setHoveredTier(item.category)}
                  onMouseLeave={() => setHoveredTier(null)}
                  onClick={() => onSelectEngagement && onSelectEngagement(item.category)}
                >
                  <div className="flex items-center justify-between text-xs mb-1">
                    <span className="flex items-center gap-2 font-medium text-primary">
                      <span
                        className="w-2.5 h-2.5 rounded-full"
                        style={{
                          backgroundColor: color,
                          boxShadow: isHovered ? `0 0 10px ${color}` : undefined,
                        }}
                      />
                      {item.label}
                    </span>
                    <div className="flex items-center gap-2 font-mono text-[11px]">
                      <span className="text-primary font-semibold">{item.count} users</span>
                      <span className="text-secondary/70">({item.percentage}%)</span>
                    </div>
                  </div>
                  <div className="h-1.5 w-full bg-white/5 rounded-full overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all duration-500"
                      style={{
                        width: `${Math.max(item.percentage, 3)}%`,
                        backgroundColor: color,
                        boxShadow: isHovered ? `0 0 12px ${color}` : undefined,
                      }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};

export default CollaborationSection;
