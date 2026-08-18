// src/renderer/components/hub/analytics/KPICard.tsx

import React from 'react';

interface KPICardProps {
  icon: string;
  label: string;
  value: string | number;
  subtitle?: string;
  onClick?: () => void;
}

const KPICard: React.FC<KPICardProps> = ({ icon, label, value, subtitle, onClick }) => {
  return (
    <div
      className="rounded-lg p-3 transition-all duration-150 cursor-pointer hover:scale-[1.02]"
      style={{
        backgroundColor: 'var(--vsc-toolbar-hoverBackground)',
        border: '1px solid var(--vsc-side-bar-border)',
      }}
      onClick={onClick}
    >
      <div className="flex items-center gap-2">
        <span className="text-base">{icon}</span>
        <span className="text-[9px] font-medium text-secondary/60 uppercase tracking-wider">
          {label}
        </span>
      </div>
      <div className="text-xl font-bold text-primary mt-0.5">{value}</div>
      {subtitle && (
        <div className="text-[8px] text-secondary/40 mt-0.5 truncate">{subtitle}</div>
      )}
    </div>
  );
};

export default KPICard;