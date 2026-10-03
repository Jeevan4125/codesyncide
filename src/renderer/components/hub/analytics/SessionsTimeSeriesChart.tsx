// src/renderer/components/hub/analytics/SessionsTimeSeriesChart.tsx
import React, { useState, useId } from 'react';
import { Activity } from 'lucide-react';

export interface SessionTimePoint {
  date: string;
  sessions: number;
  engaged_sessions: number;
  average_duration?: number;
}

interface SessionsTimeSeriesChartProps {
  data: SessionTimePoint[];
  selectedDate: string | null;
  onSelectDate?: (date: string) => void;
}

const formatDuration = (seconds?: number) => {
  if (!seconds || seconds <= 0) return '00:00';
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
};

export const SessionsTimeSeriesChart: React.FC<SessionsTimeSeriesChartProps> = ({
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
    ...validData.map((d) => Math.max(d.sessions, d.engaged_sessions)),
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

  const sessionPoints = validData
    .map((d, i) => `${getX(i)},${getY(d.sessions)}`)
    .join(' ');
  const engagedPoints = validData
    .map((d, i) => `${getX(i)},${getY(d.engaged_sessions)}`)
    .join(' ');

  const sessionArea = validData.length
    ? `${padding.left},${height - padding.bottom} ${sessionPoints} ${
        padding.left + plotWidth
      },${height - padding.bottom}`
    : '';

  const engagedArea = validData.length
    ? `${padding.left},${height - padding.bottom} ${engagedPoints} ${
        padding.left + plotWidth
      },${height - padding.bottom}`
    : '';

  const activeItem = activeIndex !== null && activeIndex >= 0 ? validData[activeIndex] : null;

  return (
    <div className="relative flex flex-col w-full">
      {/* Legend & title */}
      <div className="flex items-center justify-between mb-2">
        <div className="flex items-center gap-2">
          <span className="p-1 rounded bg-amber-500/10 text-amber-400">
            <Activity size={14} />
          </span>
          <span className="text-xs font-medium text-primary">Session Dynamics & Engagement</span>
        </div>
        <div className="flex items-center gap-4 text-[11px]">
          <div className="flex items-center gap-1.5 text-secondary">
            <span
              className="w-2.5 h-2.5 rounded-sm"
              style={{
                backgroundColor: '#fbbf24',
                boxShadow: '0 0 8px #fbbf24',
              }}
            />
            <span>Total Sessions</span>
          </div>
          <div className="flex items-center gap-1.5 text-secondary">
            <span
              className="w-2.5 h-2.5 rounded-sm"
              style={{
                backgroundColor: '#fb7185',
                boxShadow: '0 0 8px #fb7185',
              }}
            />
            <span>Engaged Sessions</span>
          </div>
        </div>
      </div>

      {/* SVG Canvas */}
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
          aria-label="Sessions Time Series Chart"
        >
          <defs>
            <filter id={`glow-session-${glowId}`} x="-30%" y="-30%" width="160%" height="160%">
              <feGaussianBlur stdDeviation="3.5" result="blur" />
              <feMerge>
                <feMergeNode in="blur" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>

            <linearGradient id={`sessionGrad-${glowId}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#fbbf24" stopOpacity="0.22" />
              <stop offset="100%" stopColor="#fbbf24" stopOpacity="0.0" />
            </linearGradient>

            <linearGradient id={`engagedGrad-${glowId}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#fb7185" stopOpacity="0.22" />
              <stop offset="100%" stopColor="#fb7185" stopOpacity="0.0" />
            </linearGradient>
          </defs>

          {/* Horizontal Grid */}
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
              {/* Gradients */}
              <polygon points={sessionArea} fill={`url(#sessionGrad-${glowId})`} />
              <polygon points={engagedArea} fill={`url(#engagedGrad-${glowId})`} />

              {/* Polylines */}
              <polyline
                points={sessionPoints}
                fill="none"
                stroke="#fbbf24"
                strokeWidth="2.5"
                strokeLinecap="round"
                strokeLinejoin="round"
                filter={`url(#glow-session-${glowId})`}
              />
              <polyline
                points={engagedPoints}
                fill="none"
                stroke="#fb7185"
                strokeWidth="2.2"
                strokeLinecap="round"
                strokeLinejoin="round"
                filter={`url(#glow-session-${glowId})`}
              />

              {/* Cursor indicator line */}
              {activeIndex !== null && activeIndex >= 0 && (
                <line
                  x1={getX(activeIndex)}
                  x2={getX(activeIndex)}
                  y1={padding.top}
                  y2={height - padding.bottom}
                  stroke="#fbbf24"
                  strokeWidth="1.5"
                  strokeDasharray="4 2"
                  opacity="0.8"
                />
              )}

              {/* Data points */}
              {validData.map((d, i) => {
                const cx = getX(i);
                const cySession = getY(d.sessions);
                const cyEngaged = getY(d.engaged_sessions);
                const isHovered = activeIndex === i;

                return (
                  <g
                    key={d.date}
                    className="cursor-pointer transition-transform duration-150"
                    onMouseEnter={() => setHoveredIndex(i)}
                    onMouseLeave={() => setHoveredIndex(null)}
                    onClick={() => onSelectDate && onSelectDate(d.date)}
                  >
                    <rect
                      x={cx - (plotWidth / validData.length) / 2}
                      y={padding.top}
                      width={plotWidth / validData.length}
                      height={plotHeight}
                      fill="transparent"
                    />

                    <circle
                      cx={cx}
                      cy={cySession}
                      r={isHovered ? 6 : 3}
                      fill="#fbbf24"
                      stroke="var(--vsc-editor-background, #1e1e1e)"
                      strokeWidth="2"
                      style={{
                        filter: isHovered
                          ? 'drop-shadow(0 0 8px #fbbf24)'
                          : undefined,
                        transition: 'r 0.15s ease, filter 0.15s ease',
                      }}
                    />

                    <circle
                      cx={cx}
                      cy={cyEngaged}
                      r={isHovered ? 5.5 : 2.5}
                      fill="#fb7185"
                      stroke="var(--vsc-editor-background, #1e1e1e)"
                      strokeWidth="2"
                      style={{
                        filter: isHovered
                          ? 'drop-shadow(0 0 8px #fb7185)'
                          : undefined,
                        transition: 'r 0.15s ease, filter 0.15s ease',
                      }}
                    />
                  </g>
                );
              })}

              {/* Dates */}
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
              No session records found for this period.
            </text>
          )}
        </svg>

        {/* Floating Tooltip */}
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
              borderColor: 'rgba(251, 191, 36, 0.35)',
              boxShadow: '0 8px 24px rgba(0,0,0,0.5), 0 0 15px rgba(251, 191, 36, 0.2)',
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
              <span className="text-[9px] text-amber-400 uppercase tracking-wider font-mono">
                Click to inspect
              </span>
            </div>
            <div className="space-y-1 text-xs">
              <div className="flex items-center justify-between gap-4">
                <span className="flex items-center gap-1.5 text-secondary">
                  <span className="w-2 h-2 rounded-full bg-amber-400 shadow-[0_0_6px_#fbbf24]" />
                  Total Sessions
                </span>
                <span className="font-bold text-amber-400">{activeItem.sessions}</span>
              </div>
              <div className="flex items-center justify-between gap-4">
                <span className="flex items-center gap-1.5 text-secondary">
                  <span className="w-2 h-2 rounded-full bg-rose-400 shadow-[0_0_6px_#fb7185]" />
                  Engaged Sessions
                </span>
                <span className="font-bold text-rose-400">{activeItem.engaged_sessions}</span>
              </div>
              {activeItem.average_duration !== undefined && (
                <div className="flex items-center justify-between gap-4 pt-1 border-t border-white/5 text-[11px]">
                  <span className="text-secondary/80">Avg Duration</span>
                  <span className="text-primary font-mono">{formatDuration(activeItem.average_duration)}</span>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default SessionsTimeSeriesChart;
