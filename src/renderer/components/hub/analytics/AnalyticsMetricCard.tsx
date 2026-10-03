// src/renderer/components/hub/analytics/AnalyticsMetricCard.tsx
import React from 'react';
import { ArrowUpRight, ArrowDownRight, Minus, LucideIcon } from 'lucide-react';

interface AnalyticsMetricCardProps {
  title: string;
  value: string | number;
  trend?: number;
  subtitle?: string;
  icon?: LucideIcon;
  color?: string;
  glowColor?: string;
  onClick?: () => void;
}

export const AnalyticsMetricCard: React.FC<AnalyticsMetricCardProps> = ({
  title,
  value,
  trend,
  subtitle,
  icon: Icon,
  color = '#38bdf8',
  glowColor = 'rgba(56, 189, 248, 0.25)',
  onClick,
}) => {
  const isPositive = trend !== undefined && trend > 0;
  const isNegative = trend !== undefined && trend < 0;
  const isNeutral = trend !== undefined && trend === 0;

  return (
    <div
      onClick={onClick}
      className={`group relative overflow-hidden rounded-xl p-4 transition-all duration-300 border ${
        onClick ? 'cursor-pointer hover:-translate-y-0.5' : ''
      }`}
      style={{
        backgroundColor: 'var(--vsc-sideBar-background, #252526)',
        borderColor: 'var(--vsc-side-bar-border, #3c3c3c)',
      }}
    >
      {/* Top accent line with glowing aura */}
      <div
        className="absolute top-0 left-0 right-0 h-1 transition-opacity duration-300 opacity-80 group-hover:opacity-100"
        style={{
          background: `linear-gradient(90deg, ${color}, transparent)`,
          boxShadow: `0 0 12px ${color}`,
        }}
      />

      {/* Hover glow backdrop */}
      <div
        className="pointer-events-none absolute -right-8 -top-8 w-28 h-28 rounded-full blur-2xl transition-opacity duration-500 opacity-0 group-hover:opacity-100"
        style={{ background: glowColor }}
      />

      <div className="flex items-center justify-between">
        <span className="text-[11px] font-medium uppercase tracking-wider text-secondary/70">
          {title}
        </span>
        {Icon && (
          <div
            className="p-1.5 rounded-lg text-primary transition-all duration-300 group-hover:scale-110"
            style={{
              backgroundColor: 'rgba(255, 255, 255, 0.05)',
              color: color,
              boxShadow: `0 0 10px ${glowColor}`,
            }}
          >
            <Icon size={16} />
          </div>
        )}
      </div>

      <div className="mt-2 flex items-baseline gap-2">
        <div
          className="text-2xl font-bold tracking-tight text-primary transition-colors duration-300"
          style={{ textShadow: `0 0 20px ${glowColor}` }}
        >
          {value}
        </div>

        {trend !== undefined && (
          <div
            className={`flex items-center text-[11px] font-semibold px-1.5 py-0.5 rounded-full ${
              isPositive
                ? 'text-emerald-400 bg-emerald-500/10'
                : isNegative
                ? 'text-rose-400 bg-rose-500/10'
                : 'text-secondary/70 bg-white/5'
            }`}
          >
            {isPositive && <ArrowUpRight size={12} className="mr-0.5" />}
            {isNegative && <ArrowDownRight size={12} className="mr-0.5" />}
            {isNeutral && <Minus size={12} className="mr-0.5" />}
            <span>
              {isPositive ? '+' : ''}
              {trend}%
            </span>
          </div>
        )}
      </div>

      {subtitle && (
        <div className="mt-1.5 text-[10px] text-secondary/50 font-normal truncate">
          {subtitle}
        </div>
      )}
    </div>
  );
};

export default AnalyticsMetricCard;
