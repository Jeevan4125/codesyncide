import React from 'react';
import { ProjectMapStats } from '../../../types/projectMap';
import { AlertCircle } from 'lucide-react';

interface DependencyStatsProps {
  stats: ProjectMapStats;
}

const DependencyStats: React.FC<DependencyStatsProps> = ({ stats }) => {
  return (
    <div
      className="rounded-lg p-3"
      style={{
        backgroundColor: 'var(--vsc-toolbar-hoverBackground)',
        border: '1px solid var(--vsc-side-bar-border)',
      }}
    >
      <div className="text-[8px] font-semibold uppercase tracking-wider text-secondary/40 mb-1.5">
        Project Stats
      </div>

      <div className="grid grid-cols-3 gap-1">
        <div className="text-center">
          <div className="text-xs font-medium text-primary">{stats.totalFiles}</div>
          <div className="text-[6px] text-secondary/40">Files</div>
        </div>
        <div className="text-center">
          <div className="text-xs font-medium text-primary">{stats.totalFolders}</div>
          <div className="text-[6px] text-secondary/40">Folders</div>
        </div>
        <div className="text-center">
          <div className="text-xs font-medium text-primary">{stats.totalDependencies}</div>
          <div className="text-[6px] text-secondary/40">Connections</div>
        </div>
      </div>

      <div className="grid grid-cols-4 gap-1 mt-1">
        <div className="text-center">
          <div className="text-[9px] font-medium text-green-400">{stats.components}</div>
          <div className="text-[6px] text-secondary/40">Components</div>
        </div>
        <div className="text-center">
          <div className="text-[9px] font-medium text-blue-400">{stats.services}</div>
          <div className="text-[6px] text-secondary/40">Services</div>
        </div>
        <div className="text-center">
          <div className="text-[9px] font-medium text-purple-400">{stats.apis}</div>
          <div className="text-[6px] text-secondary/40">APIs</div>
        </div>
        <div className="text-center">
          <div className="text-[9px] font-medium text-orange-400">{stats.stores}</div>
          <div className="text-[6px] text-secondary/40">Stores</div>
        </div>
      </div>

      {stats.circularDependencies > 0 && (
        <div className="flex items-center gap-1 mt-1.5 px-1.5 py-0.5 rounded bg-red-500/10 text-red-400">
          <AlertCircle size={10} />
          <span className="text-[7px] font-medium">
            {stats.circularDependencies} circular {stats.circularDependencies === 1 ? 'dependency' : 'dependencies'}
          </span>
        </div>
      )}
    </div>
  );
};

export default DependencyStats;