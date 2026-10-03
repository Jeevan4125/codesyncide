// src/renderer/components/hub/analytics/ProjectCompletionSection.tsx
import React, { useState } from 'react';
import { CheckCircle2, Clock, Zap, TrendingUp, FolderGit2 } from 'lucide-react';
import { ProjectAnalyticsItem } from '../../../services/teamAnalyticsService';

interface ProjectCompletionSectionProps {
  metrics: {
    averageDurationHours: number;
    averageDurationDays: number;
    fastestDurationHours: number;
    longestDurationHours: number;
    completedCount: number;
    totalCount: number;
    completionRate: string;
  };
  projects: ProjectAnalyticsItem[];
  onSelectProject?: (project: ProjectAnalyticsItem) => void;
}

export const ProjectCompletionSection: React.FC<ProjectCompletionSectionProps> = ({
  metrics,
  projects,
  onSelectProject,
}) => {
  const [hoveredProject, setHoveredProject] = useState<ProjectAnalyticsItem | null>(null);

  const completedProjects = projects.filter((p) => p.status === 'completed');
  const displayProjects = completedProjects.length > 0 ? completedProjects : projects;
  const maxDuration = Math.max(...displayProjects.map((p) => p.durationHours), 24);

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2">
        <span className="p-1 rounded bg-sky-500/10 text-sky-400">
          <FolderGit2 size={16} />
        </span>
        <h2 className="text-sm font-semibold text-primary">Project Completion Duration</h2>
      </div>

      {/* KPI Cards Row */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        {/* 1. Average Completion Duration */}
        <div
          className="rounded-xl p-3.5 border transition-all duration-300"
          style={{
            backgroundColor: 'var(--vsc-sideBar-background, #252526)',
            borderColor: 'var(--vsc-side-bar-border, #3c3c3c)',
          }}
        >
          <div className="flex items-center justify-between">
            <span className="text-[10px] uppercase font-semibold text-secondary/70">
              Avg Duration
            </span>
            <Clock size={14} className="text-sky-400" />
          </div>
          <div className="text-xl font-bold text-primary mt-1.5 font-mono">
            {metrics.averageDurationDays > 0 ? `${metrics.averageDurationDays}d` : `${metrics.averageDurationHours}h`}
          </div>
          <div className="text-[10px] text-secondary/50 mt-1">
            Across {metrics.completedCount} completed rooms
          </div>
        </div>

        {/* 2. Fastest Completion */}
        <div
          className="rounded-xl p-3.5 border transition-all duration-300"
          style={{
            backgroundColor: 'var(--vsc-sideBar-background, #252526)',
            borderColor: 'var(--vsc-side-bar-border, #3c3c3c)',
          }}
        >
          <div className="flex items-center justify-between">
            <span className="text-[10px] uppercase font-semibold text-secondary/70">
              Fastest
            </span>
            <Zap size={14} className="text-emerald-400" />
          </div>
          <div className="text-xl font-bold text-emerald-400 mt-1.5 font-mono">
            {metrics.fastestDurationHours > 24
              ? `${Math.round(metrics.fastestDurationHours / 24)}d`
              : `${metrics.fastestDurationHours}h`}
          </div>
          <div className="text-[10px] text-secondary/50 mt-1">
            Shortest project delivery
          </div>
        </div>

        {/* 3. Longest Completion */}
        <div
          className="rounded-xl p-3.5 border transition-all duration-300"
          style={{
            backgroundColor: 'var(--vsc-sideBar-background, #252526)',
            borderColor: 'var(--vsc-side-bar-border, #3c3c3c)',
          }}
        >
          <div className="flex items-center justify-between">
            <span className="text-[10px] uppercase font-semibold text-secondary/70">
              Longest
            </span>
            <TrendingUp size={14} className="text-amber-400" />
          </div>
          <div className="text-xl font-bold text-amber-400 mt-1.5 font-mono">
            {metrics.longestDurationHours > 24
              ? `${Math.round(metrics.longestDurationHours / 24)}d`
              : `${metrics.longestDurationHours}h`}
          </div>
          <div className="text-[10px] text-secondary/50 mt-1">
            Deep collaboration scope
          </div>
        </div>

        {/* 4. Completed Projects */}
        <div
          className="rounded-xl p-3.5 border transition-all duration-300"
          style={{
            backgroundColor: 'var(--vsc-sideBar-background, #252526)',
            borderColor: 'var(--vsc-side-bar-border, #3c3c3c)',
          }}
        >
          <div className="flex items-center justify-between">
            <span className="text-[10px] uppercase font-semibold text-secondary/70">
              Completed
            </span>
            <CheckCircle2 size={14} className="text-purple-400" />
          </div>
          <div className="text-xl font-bold text-purple-400 mt-1.5 font-mono">
            {metrics.completedCount} / {metrics.totalCount}
          </div>
          <div className="text-[10px] text-secondary/50 mt-1">
            {metrics.completionRate} Completion Rate
          </div>
        </div>
      </div>

      {/* Interactive Project Completion Chart */}
      <div
        className="rounded-xl p-4 border transition-all duration-300 relative"
        style={{
          backgroundColor: 'var(--vsc-sideBar-background, #252526)',
          borderColor: 'var(--vsc-side-bar-border, #3c3c3c)',
        }}
      >
        <div className="flex items-center justify-between mb-3">
          <div className="text-xs font-semibold text-primary">
            Project Completion Timeline & Duration (Days)
          </div>
          <div className="text-[10px] text-secondary">
            Hover to view project timestamps · Click to open
          </div>
        </div>

        {displayProjects.length === 0 ? (
          <div className="py-8 text-center text-xs text-secondary/50">
            No projects found in database.
          </div>
        ) : (
          <div className="space-y-2.5">
            {displayProjects.slice(0, 8).map((p) => {
              const widthPct = Math.max(8, (p.durationHours / maxDuration) * 100);
              const isHovered = hoveredProject?.id === p.id;
              const isCompleted = p.status === 'completed';

              return (
                <div
                  key={p.id}
                  className="group cursor-pointer"
                  onMouseEnter={() => setHoveredProject(p)}
                  onMouseLeave={() => setHoveredProject(null)}
                  onClick={() => onSelectProject && onSelectProject(p)}
                >
                  <div className="flex items-center justify-between text-xs mb-1">
                    <div className="flex items-center gap-2 truncate">
                      <span className="font-medium text-primary group-hover:text-sky-300 transition-colors truncate">
                        {p.name}
                      </span>
                      <span className="text-[9px] px-1.5 py-0.5 rounded bg-white/5 text-secondary font-mono">
                        {p.language}
                      </span>
                      {isCompleted ? (
                        <span className="text-[9px] px-1.5 py-0.2 rounded bg-emerald-500/10 text-emerald-400">
                          Completed
                        </span>
                      ) : (
                        <span className="text-[9px] px-1.5 py-0.2 rounded bg-amber-500/10 text-amber-400">
                          In Progress
                        </span>
                      )}
                    </div>
                    <span className="font-mono text-xs font-semibold text-sky-400">
                      {p.durationDays > 0 ? `${p.durationDays} days` : `${p.durationHours} hrs`}
                    </span>
                  </div>

                  {/* Glowing progress bar */}
                  <div className="h-2 w-full bg-white/5 rounded-full overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all duration-500"
                      style={{
                        width: `${widthPct}%`,
                        backgroundColor: isCompleted ? '#38bdf8' : '#fbbf24',
                        boxShadow: isHovered
                          ? isCompleted
                            ? '0 0 12px #38bdf8'
                            : '0 0 12px #fbbf24'
                          : undefined,
                      }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Hover Floating Details Card */}
        {hoveredProject && (
          <div
            className="absolute z-20 bottom-4 right-4 rounded-lg p-3 shadow-2xl border backdrop-blur-md pointer-events-none transition-all duration-150"
            style={{
              backgroundColor: 'rgba(25, 25, 28, 0.95)',
              borderColor: 'rgba(56, 189, 248, 0.4)',
              boxShadow: '0 8px 24px rgba(0,0,0,0.6)',
              minWidth: '220px',
            }}
          >
            <div className="font-semibold text-xs text-primary border-b border-white/10 pb-1.5 mb-1.5 flex items-center justify-between">
              <span>{hoveredProject.name}</span>
              <span className="text-[9px] text-sky-400 font-mono">Click to open</span>
            </div>
            <div className="space-y-1 text-xs text-secondary">
              <div className="flex justify-between">
                <span>Owner:</span>
                <span className="text-primary font-medium">{hoveredProject.owner_name}</span>
              </div>
              <div className="flex justify-between">
                <span>Started:</span>
                <span className="text-primary">
                  {new Date(hoveredProject.created_at).toLocaleDateString()}
                </span>
              </div>
              {hoveredProject.completed_at && (
                <div className="flex justify-between">
                  <span>Completed:</span>
                  <span className="text-emerald-400">
                    {new Date(hoveredProject.completed_at).toLocaleDateString()}
                  </span>
                </div>
              )}
              <div className="flex justify-between pt-1 border-t border-white/5">
                <span>Total Duration:</span>
                <span className="font-bold text-sky-400 font-mono">
                  {hoveredProject.durationDays}d ({hoveredProject.durationHours}h)
                </span>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default ProjectCompletionSection;
