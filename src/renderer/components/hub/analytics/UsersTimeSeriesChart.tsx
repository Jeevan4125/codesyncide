// src/renderer/components/hub/analytics/UsersTimeSeriesChart.tsx
import React, { useState, useId } from 'react';
import { Users as UsersIcon } from 'lucide-react';

export interface UserTimePoint {
  date: string;
  newUsers: number;
  activeUsers: number;
}

interface UsersTimeSeriesChartProps {
  data: UserTimePoint[];
  selectedDate: string | null;
  onSelectDate?: (date: string) => void;
}

export const UsersTimeSeriesChart: React.FC<UsersTimeSeriesChartProps> = ({
  data,
  selectedDate,
  onSelectDate,
}) => {
  const [hoveredIndex, setHoveredIndex] = useState<number | null>(null);
  const glowId = useId();

  const width = 640;
  const height = 240;
  const padding = { top: 25, right: 20, bottom: 35, left: 40 };
  const plotWidth = width - padding.left - padding.right;
  const plotHeight = height - padding.top - padding.bottom;

  const validData = data && data.length > 0 ? data : [];
  const maxVal = Math.max(
    ...validData.map((d) => Math.max(d.newUsers, d.activeUsers)),
    5
  );

  const activeIndex =
    hoveredIndex !== null
      ? hoveredIndex
      : selectedDate
      ? validData.findIndex((d) => d.date === selectedDate)
      : null;

  const getX = (index: number) => {
    if (validData.length <= 1) return padding.left + plotWidth / 2;
    return padding.left + (index / (validData.length - 1)) * plotWidth;
  };

  const getY = (val: number) => {
    return padding.top + plotHeight - (val / maxVal) * plotHeight;
  };

  // Build SVG polyline points
  const activeUserPoints = validData
    .map((d, i) => `${getX(i)},${getY(d.activeUsers)}`)
    .join(' ');
  const newUserPoints = validData
    .map((d, i) => `${getX(i)},${getY(d.newUsers)}`)
    .join(' ');

  const activeArea = validData.length
    ? `${padding.left},${height - padding.bottom} ${activeUserPoints} ${
        padding.left + plotWidth
      },${height - padding.bottom}`
    : '';

  const newArea = validData.length
    ? `${padding.left},${height - padding.bottom} ${newUserPoints} ${
        padding.left + plotWidth
      },${height - padding.bottom}`
    : '';

  const activeItem = activeIndex !== null && activeIndex >= 0 ? validData[activeIndex] : null;

  return (
    <div className="relative flex flex-col w-full">
      {/* Chart controls & legend */}
      <div className="flex items-center justify-between mb-2">
        <div className="flex items-center gap-2">
          <span className="p-1 rounded bg-sky-500/10 text-sky-400">
            <UsersIcon size={14} />
          </span>
          <span className="text-xs font-medium text-primary">Users Growth & Activity</span>
        </div>
        <div className="flex items-center gap-4 text-[11px]">
          <div className="flex items-center gap-1.5 text-secondary">
            <span
              className="w-2.5 h-2.5 rounded-sm"
              style={{
                backgroundColor: '#38bdf8',
                boxShadow: '0 0 8px #38bdf8',
              }}
            />
            <span>Active Users</span>
          </div>
          <div className="flex items-center gap-1.5 text-secondary">
            <span
              className="w-2.5 h-2.5 rounded-sm"
              style={{
                backgroundColor: '#4ade80',
                boxShadow: '0 0 8px #4ade80',
              }}
            />
            <span>New Users</span>
          </div>
        </div>
      </div>

      {/* SVG Interactive Area */}
      <div
        className="relative overflow-hidden rounded-lg p-2 border transition-all duration-300 group"
        style={{
          backgroundColor: 'var(--vsc-editor-background, #1e1e1e)',
          borderColor: 'var(--vsc-side-bar-border, #3c3c3c)',
        }}
      >
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="w-full h-56 select-none"
          role="img"
          aria-label="Users Time Series Chart"
        >
          <defs>
            {/* Glowing filter for neon effect */}
            <filter id={`glow-${glowId}`} x="-30%" y="-30%" width="160%" height="160%">
              <feGaussianBlur stdDeviation="3.5" result="blur" />
              <feMerge>
                <feMergeNode in="blur" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>

            {/* Gradient fills */}
            <linearGradient id={`activeGrad-${glowId}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#38bdf8" stopOpacity="0.25" />
              <stop offset="100%" stopColor="#38bdf8" stopOpacity="0.0" />
            </linearGradient>

            <linearGradient id={`newGrad-${glowId}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#4ade80" stopOpacity="0.25" />
              <stop offset="100%" stopColor="#4ade80" stopOpacity="0.0" />
            </linearGradient>
          </defs>

          {/* Grid lines */}
          {[0, 0.25, 0.5, 0.75, 1].map((f) => {
            const yPos = getY(maxVal * f);
            return (
              <g key={f}>
                <line
                  x1={padding.left}
                  x2={width - padding.right}
                  y1={yPos}
                  y2={yPos}
                  stroke="rgba(255, 255, 255, 0.07)"
                  strokeDasharray="3 3"
                />
                <text
                  x={padding.left - 8}
                  y={yPos + 3}
                  textAnchor="end"
                  fill="var(--vsc-side-bar-foreground, #858585)"
                  fontSize="9"
                  opacity="0.6"
                >
                  {Math.round(maxVal * f)}
                </text>
              </g>
            );
          })}

          {validData.length > 0 && (
            <>
              {/* Shaded Areas */}
              <polygon points={activeArea} fill={`url(#activeGrad-${glowId})`} />
              <polygon points={newArea} fill={`url(#newGrad-${glowId})`} />

              {/* Connected Lines with Glow Filter */}
              <polyline
                points={activeUserPoints}
                fill="none"
                stroke="#38bdf8"
                strokeWidth="2.5"
                strokeLinecap="round"
                strokeLinejoin="round"
                filter={`url(#glow-${glowId})`}
              />
              <polyline
                points={newUserPoints}
                fill="none"
                stroke="#4ade80"
                strokeWidth="2.2"
                strokeLinecap="round"
                strokeLinejoin="round"
                filter={`url(#glow-${glowId})`}
              />

              {/* Active vertical cursor line on hover/touch */}
              {activeIndex !== null && activeIndex >= 0 && (
                <line
                  x1={getX(activeIndex)}
                  x2={getX(activeIndex)}
                  y1={padding.top}
                  y2={height - padding.bottom}
                  stroke="#38bdf8"
                  strokeWidth="1.5"
                  strokeDasharray="4 2"
                  opacity="0.8"
                />
              )}

              {/* Data points & touch triggers */}
              {validData.map((d, i) => {
                const cx = getX(i);
                const cyActive = getY(d.activeUsers);
                const cyNew = getY(d.newUsers);
                const isHovered = activeIndex === i;

                return (
                  <g
                    key={d.date}
                    className="cursor-pointer transition-transform duration-150"
                    onMouseEnter={() => setHoveredIndex(i)}
                    onMouseLeave={() => setHoveredIndex(null)}
                    onClick={() => onSelectDate && onSelectDate(d.date)}
                  >
                    {/* Invisible expanded touch/hover target */}
                    <rect
                      x={cx - (plotWidth / validData.length) / 2}
                      y={padding.top}
                      width={plotWidth / validData.length}
                      height={plotHeight}
                      fill="transparent"
                    />

                    {/* Active User Circle */}
                    <circle
                      cx={cx}
                      cy={cyActive}
                      r={isHovered ? 6 : 3}
                      fill="#38bdf8"
                      stroke="var(--vsc-editor-background, #1e1e1e)"
                      strokeWidth="2"
                      style={{
                        filter: isHovered
                          ? 'drop-shadow(0 0 8px #38bdf8)'
                          : undefined,
                        transition: 'r 0.15s ease, filter 0.15s ease',
                      }}
                    />

                    {/* New User Circle */}
                    <circle
                      cx={cx}
                      cy={cyNew}
                      r={isHovered ? 5.5 : 2.5}
                      fill="#4ade80"
                      stroke="var(--vsc-editor-background, #1e1e1e)"
                      strokeWidth="2"
                      style={{
                        filter: isHovered
                          ? 'drop-shadow(0 0 8px #4ade80)'
                          : undefined,
                        transition: 'r 0.15s ease, filter 0.15s ease',
                      }}
                    />
                  </g>
                );
              })}

              {/* Date axis labels */}
              {validData.map((d, i) => {
                const shouldShow =
                  i === 0 ||
                  i === validData.length - 1 ||
                  i === Math.floor(validData.length / 2) ||
                  i === Math.floor(validData.length / 4) ||
                  i === Math.floor((validData.length * 3) / 4);

                if (!shouldShow) return null;

                const dateObj = new Date(d.date);
                const formattedDate = dateObj.toLocaleDateString(undefined, {
                  month: 'short',
                  day: 'numeric',
                });

                return (
                  <text
                    key={`label-${d.date}`}
                    x={getX(i)}
                    y={height - 12}
                    textAnchor="middle"
                    fill="var(--vsc-side-bar-foreground, #858585)"
                    fontSize="9.5"
                    opacity="0.75"
                  >
                    {formattedDate}
                  </text>
                );
              })}
            </>
          )}

          {validData.length === 0 && (
            <text
              x={width / 2}
              y={height / 2}
              textAnchor="middle"
              fill="var(--vsc-side-bar-foreground, #858585)"
              fontSize="12"
              opacity="0.5"
            >
              No user activity data recorded in this period.
            </text>
          )}
        </svg>

        {/* Rich Floating Tooltip (matching reference image style) */}
        {activeItem && (
          <div
            className="pointer-events-none absolute z-20 rounded-lg p-2.5 shadow-xl border backdrop-blur-md transition-all duration-150"
            style={{
              left: `${Math.min(
                Math.max(10, (getX(activeIndex!) / width) * 100),
                70
              )}%`,
              top: '14px',
              backgroundColor: 'rgba(25, 25, 28, 0.92)',
              borderColor: 'rgba(56, 189, 248, 0.35)',
              boxShadow: '0 8px 24px rgba(0,0,0,0.5), 0 0 15px rgba(56, 189, 248, 0.2)',
            }}
          >
            <div className="text-[11px] font-semibold text-primary border-b border-white/10 pb-1 mb-1.5 flex items-center justify-between gap-4">
              <span>
                {new Date(activeItem.date).toLocaleDateString(undefined, {
                  weekday: 'short',
                  month: 'short',
                  day: 'numeric',
                  year: 'numeric',
                })}
              </span>
              <span className="text-[9px] text-sky-400 uppercase tracking-wider font-mono">
                Click to inspect
              </span>
            </div>
            <div className="space-y-1 text-xs">
              <div className="flex items-center justify-between gap-4">
                <span className="flex items-center gap-1.5 text-secondary">
                  <span className="w-2 h-2 rounded-full bg-sky-400 shadow-[0_0_6px_#38bdf8]" />
                  Active Users
                </span>
                <span className="font-bold text-sky-400">{activeItem.activeUsers}</span>
              </div>
              <div className="flex items-center justify-between gap-4">
                <span className="flex items-center gap-1.5 text-secondary">
                  <span className="w-2 h-2 rounded-full bg-emerald-400 shadow-[0_0_6px_#4ade80]" />
                  New Users
                </span>
                <span className="font-bold text-emerald-400">{activeItem.newUsers}</span>
              </div>
              <div className="flex items-center justify-between gap-4 pt-1 border-t border-white/5 font-semibold text-[11px]">
                <span className="text-secondary/80">Total Activity</span>
                <span className="text-primary">{activeItem.activeUsers + activeItem.newUsers}</span>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default UsersTimeSeriesChart;
