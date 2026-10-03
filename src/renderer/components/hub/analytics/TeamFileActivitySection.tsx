// src/renderer/components/hub/analytics/TeamFileActivitySection.tsx

import React, { useState, useEffect, useMemo, useCallback } from 'react';
import type { LucideIcon } from 'lucide-react';
import {
  FileCode2,
  FilePlus,
  FileEdit,
  FileMinus,
  FileCheck,
  GitCommit,
  FolderOpen,
  Search,
  Filter,
  Calendar,
  Clock,
  ChevronRight,
  ExternalLink,
  Users,
  RefreshCw,
  AlertCircle,
  X,
  Layers,
  ArrowUpDown,
  CheckCircle2,
  FileText,
  Eye,
  SlidersHorizontal,
  FolderGit2,
} from 'lucide-react';
import UserAvatar from './UserAvatar';
import {
  FileActivityItem,
  FileActivitySummary,
  FileSummaryItem,
  ContributorRanking,
  AnalyticsUser,
  fetchTeamFileActivity,
  fetchTeamFileActivitySummary,
  fetchTeamFileActivityFiles,
} from '../../../services/teamAnalyticsService';

interface TeamFileActivitySectionProps {
  members?: AnalyticsUser[];
  onOpenFile?: (filePath: string) => void;
  onRefresh?: () => void;
  initialDays?: number;
  refreshToken?: number;
}

const ACTION_CONFIG: Record<
  string,
  { label: string; color: string; bg: string; border: string; icon: LucideIcon }
> = {
  created: {
    label: 'Created',
    color: '#34d399',
    bg: 'rgba(52, 211, 153, 0.12)',
    border: 'rgba(52, 211, 153, 0.3)',
    icon: FilePlus,
  },
  modified: {
    label: 'Modified',
    color: '#38bdf8',
    bg: 'rgba(56, 189, 248, 0.12)',
    border: 'rgba(56, 189, 248, 0.3)',
    icon: FileEdit,
  },
  edited: {
    label: 'Edited',
    color: '#38bdf8',
    bg: 'rgba(56, 189, 248, 0.12)',
    border: 'rgba(56, 189, 248, 0.3)',
    icon: FileEdit,
  },
  saved: {
    label: 'Saved',
    color: '#22d3ee',
    bg: 'rgba(34, 211, 238, 0.12)',
    border: 'rgba(34, 211, 238, 0.3)',
    icon: FileCheck,
  },
  renamed: {
    label: 'Renamed',
    color: '#fbbf24',
    bg: 'rgba(251, 191, 36, 0.12)',
    border: 'rgba(251, 191, 36, 0.3)',
    icon: ArrowUpDown,
  },
  deleted: {
    label: 'Deleted',
    color: '#f87171',
    bg: 'rgba(248, 113, 113, 0.12)',
    border: 'rgba(248, 113, 113, 0.3)',
    icon: FileMinus,
  },
  moved: {
    label: 'Moved',
    color: '#818cf8',
    bg: 'rgba(129, 140, 248, 0.12)',
    border: 'rgba(129, 140, 248, 0.3)',
    icon: FolderOpen,
  },
  committed: {
    label: 'Committed',
    color: '#c084fc',
    bg: 'rgba(192, 132, 252, 0.12)',
    border: 'rgba(192, 132, 252, 0.3)',
    icon: GitCommit,
  },
};

const FILE_TYPE_COLORS: Record<string, { color: string; bg: string }> = {
  typescript: { color: '#38bdf8', bg: 'rgba(56, 189, 248, 0.12)' },
  javascript: { color: '#fbbf24', bg: 'rgba(251, 191, 36, 0.12)' },
  react: { color: '#22d3ee', bg: 'rgba(34, 211, 238, 0.12)' },
  html: { color: '#fb7185', bg: 'rgba(251, 113, 133, 0.12)' },
  css: { color: '#a855f7', bg: 'rgba(168, 85, 247, 0.12)' },
  java: { color: '#f97316', bg: 'rgba(249, 115, 22, 0.12)' },
  python: { color: '#34d399', bg: 'rgba(52, 211, 153, 0.12)' },
  json: { color: '#94a3b8', bg: 'rgba(148, 163, 184, 0.12)' },
  markdown: { color: '#e2e8f0', bg: 'rgba(226, 232, 240, 0.12)' },
  other: { color: '#94a3b8', bg: 'rgba(148, 163, 184, 0.12)' },
};

const formatRelativeTime = (timestamp: string | Date): string => {
  if (!timestamp) return '';
  const date = new Date(timestamp);
  if (isNaN(date.getTime())) return '';
  const now = Date.now();
  const diffSec = Math.floor((now - date.getTime()) / 1000);

  if (diffSec < 60) return 'Just now';
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)} min ago`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)} hr ago`;
  if (diffSec < 172800) return 'Yesterday';
  if (diffSec < 604800) return `${Math.floor(diffSec / 86400)} days ago`;

  return date.toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
  });
};

const formatExactTime = (timestamp: string | Date): string => {
  if (!timestamp) return '';
  const date = new Date(timestamp);
  if (isNaN(date.getTime())) return '';
  return date.toLocaleTimeString(undefined, {
    hour: '2-digit',
    minute: '2-digit',
  });
};

const formatFullDate = (timestamp: string | Date): string => {
  if (!timestamp) return '';
  const date = new Date(timestamp);
  if (isNaN(date.getTime())) return '';
  return date.toLocaleString(undefined, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
};

export const TeamFileActivitySection: React.FC<TeamFileActivitySectionProps> = ({
  members = [],
  onOpenFile,
  onRefresh,
  initialDays = 30,
  refreshToken = 0,
}) => {
  // Data states
  const [activities, setActivities] = useState<FileActivityItem[]>([]);
  const [summary, setSummary] = useState<FileActivitySummary | null>(null);
  const [filesList, setFilesList] = useState<FileSummaryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Active view tab: 'timeline' | 'files' | 'contributors'
  const [activeTab, setActiveTab] = useState<'timeline' | 'files' | 'contributors'>('timeline');

  // Filter states
  const [selectedMember, setSelectedMember] = useState<string>('all');
  const [selectedFileType, setSelectedFileType] = useState<string>('all');
  const [selectedAction, setSelectedAction] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [dateRangeFilter, setDateRangeFilter] = useState<string>('all');

  // Modal states
  const [selectedActivity, setSelectedActivity] = useState<FileActivityItem | null>(null);
  const [selectedFileForHistory, setSelectedFileForHistory] = useState<FileSummaryItem | null>(null);
  const [isViewAllOpen, setIsViewAllOpen] = useState(false);
  const [viewAllPage, setViewAllPage] = useState(0);
  const [viewAllTotalPages, setViewAllTotalPages] = useState(1);
  const [viewAllTotal, setViewAllTotal] = useState(0);
  const [viewAllActivities, setViewAllActivities] = useState<FileActivityItem[]>([]);
  const [viewAllLoading, setViewAllLoading] = useState(false);

  // File open notification feedback
  const [fileOpenFeedback, setFileOpenFeedback] = useState<string | null>(null);

  // Load primary summary and default recent 9 activities
  const loadRecentActivities = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      // Calculate date filters
      let daysParam = initialDays;
      let fromParam: string | undefined = undefined;
      let toParam: string | undefined = undefined;

      if (dateRangeFilter === 'today') {
        const today = new Date();
        today.setHours(0, 0, 0, 0);
        fromParam = today.toISOString();
      } else if (dateRangeFilter === 'yesterday') {
        const yesterday = new Date();
        yesterday.setDate(yesterday.getDate() - 1);
        yesterday.setHours(0, 0, 0, 0);
        const endYesterday = new Date(yesterday);
        endYesterday.setHours(23, 59, 59, 999);
        fromParam = yesterday.toISOString();
        toParam = endYesterday.toISOString();
      } else if (dateRangeFilter === '7d') {
        daysParam = 7;
      } else if (dateRangeFilter === '30d') {
        daysParam = 30;
      }

      const [activityRes, summaryRes, filesRes] = await Promise.all([
        fetchTeamFileActivity({
          limit: 9,
          page: 0,
          days: daysParam,
          from: fromParam,
          to: toParam,
          userId: selectedMember !== 'all' ? selectedMember : undefined,
          fileType: selectedFileType !== 'all' ? selectedFileType : undefined,
          action: selectedAction !== 'all' ? selectedAction : undefined,
          search: searchQuery.trim() || undefined,
        }),
        fetchTeamFileActivitySummary({
          days: daysParam,
          from: fromParam,
          to: toParam,
        }),
        fetchTeamFileActivityFiles({
          days: daysParam,
          from: fromParam,
          to: toParam,
        }),
      ]);

      setActivities(activityRes.activities || []);
      setSummary(summaryRes);
      setFilesList(filesRes || []);
    } catch (err) {
      console.error('Failed to load team file activity:', err);
      setError(err instanceof Error ? err.message : 'Unable to load team file activity');
    } finally {
      setLoading(false);
    }
  }, [initialDays, dateRangeFilter, selectedMember, selectedFileType, selectedAction, searchQuery]);

  useEffect(() => {
    loadRecentActivities();
  }, [loadRecentActivities, refreshToken]);

  // View All pagination loader
  const loadViewAllActivities = useCallback(
    async (page: number) => {
      setViewAllLoading(true);
      try {
        let daysParam = initialDays;
        let fromParam: string | undefined = undefined;
        let toParam: string | undefined = undefined;

        if (dateRangeFilter === 'today') {
          const today = new Date();
          today.setHours(0, 0, 0, 0);
          fromParam = today.toISOString();
        } else if (dateRangeFilter === 'yesterday') {
          const yesterday = new Date();
          yesterday.setDate(yesterday.getDate() - 1);
          yesterday.setHours(0, 0, 0, 0);
          const endYesterday = new Date(yesterday);
          endYesterday.setHours(23, 59, 59, 999);
          fromParam = yesterday.toISOString();
          toParam = endYesterday.toISOString();
        } else if (dateRangeFilter === '7d') {
          daysParam = 7;
        } else if (dateRangeFilter === '30d') {
          daysParam = 30;
        }

        const res = await fetchTeamFileActivity({
          limit: 15,
          page,
          days: daysParam,
          from: fromParam,
          to: toParam,
          userId: selectedMember !== 'all' ? selectedMember : undefined,
          fileType: selectedFileType !== 'all' ? selectedFileType : undefined,
          action: selectedAction !== 'all' ? selectedAction : undefined,
          search: searchQuery.trim() || undefined,
        });

        setViewAllActivities(res.activities || []);
        setViewAllPage(res.page || 0);
        setViewAllTotalPages(res.totalPages || 1);
        setViewAllTotal(res.total || 0);
      } catch (err) {
        console.error('Failed to fetch full activity history:', err);
      } finally {
        setViewAllLoading(false);
      }
    },
    [initialDays, dateRangeFilter, selectedMember, selectedFileType, selectedAction, searchQuery]
  );

  const handleOpenViewAllModal = () => {
    setIsViewAllOpen(true);
    loadViewAllActivities(0);
  };

  // Group activities chronologically
  const groupedTimeline = useMemo(() => {
    const groups: { [key: string]: FileActivityItem[] } = {
      Today: [],
      Yesterday: [],
      'Earlier This Week': [],
      Older: [],
    };

    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const yesterday = new Date(today);
    yesterday.setDate(yesterday.getDate() - 1);
    const sevenDaysAgo = new Date(today);
    sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);

    activities.forEach((item) => {
      const itemDate = new Date(item.timestamp);
      if (isNaN(itemDate.getTime())) {
        groups.Older.push(item);
        return;
      }

      if (itemDate >= today) {
        groups.Today.push(item);
      } else if (itemDate >= yesterday) {
        groups.Yesterday.push(item);
      } else if (itemDate >= sevenDaysAgo) {
        groups['Earlier This Week'].push(item);
      } else {
        groups.Older.push(item);
      }
    });

    // Remove empty groups
    return Object.entries(groups).filter(([_, list]) => list.length > 0);
  }, [activities]);

  // Handle open file interaction
  const handleOpenFileClick = (activity: FileActivityItem) => {
    if (activity.action === 'deleted') {
      setFileOpenFeedback(`File "${activity.fileName}" is no longer available (it was deleted).`);
      setTimeout(() => setFileOpenFeedback(null), 4500);
      return;
    }

    if (onOpenFile && activity.filePath) {
      onOpenFile(activity.filePath);
    } else {
      // Dispatches global IDE event to open file in workspace
      window.dispatchEvent(
        new CustomEvent('codesync:open-file', {
          detail: { filePath: activity.filePath, fileName: activity.fileName },
        })
      );
      setFileOpenFeedback(`Opening ${activity.fileName} in C2X Editor...`);
      setTimeout(() => setFileOpenFeedback(null), 3000);
    }
  };

  return (
    <div
      className="rounded-xl border transition-all duration-200 overflow-hidden"
      style={{
        backgroundColor: 'var(--vsc-sideBar-background, #252526)',
        borderColor: 'var(--vsc-side-bar-border, #3c3c3c)',
      }}
    >
      {/* 1. Header with Title & Action Controls */}
      <div
        className="px-5 py-4 border-b flex flex-col md:flex-row md:items-center justify-between gap-3"
        style={{ borderColor: 'var(--vsc-side-bar-border, #3c3c3c)' }}
      >
        <div className="flex items-center gap-2.5">
          <span className="p-2 rounded-lg bg-sky-500/10 text-sky-400 border border-sky-500/20">
            <FileCode2 size={18} />
          </span>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-sm font-bold text-primary tracking-tight">
                Team File Activity & Collaboration
              </h2>
              <span className="text-[10px] px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-400 font-mono font-medium border border-emerald-500/20">
                REAL EDITOR AUDIT
              </span>
            </div>
            <p className="text-[11px] text-secondary/70 mt-0.5">
              Live chronological stream of real file operations performed by authenticated team members
            </p>
          </div>
        </div>

        {/* View mode toggle & Refresh */}
        <div className="flex items-center gap-2 flex-wrap">
          <div className="flex items-center bg-white/5 border border-white/10 rounded-lg p-0.5">
            <button
              onClick={() => setActiveTab('timeline')}
              className={`px-3 py-1 text-xs rounded-md font-medium transition-all flex items-center gap-1.5 ${
                activeTab === 'timeline'
                  ? 'bg-sky-500 text-white shadow-[0_0_10px_rgba(56,189,248,0.4)]'
                  : 'text-secondary hover:text-primary'
              }`}
            >
              <Clock size={12} />
              Recent Timeline ({activities.length})
            </button>
            <button
              onClick={() => setActiveTab('files')}
              className={`px-3 py-1 text-xs rounded-md font-medium transition-all flex items-center gap-1.5 ${
                activeTab === 'files'
                  ? 'bg-sky-500 text-white shadow-[0_0_10px_rgba(56,189,248,0.4)]'
                  : 'text-secondary hover:text-primary'
              }`}
            >
              <Layers size={12} />
              Files Changed ({summary?.filesChangedCount || filesList.length})
            </button>
            <button
              onClick={() => setActiveTab('contributors')}
              className={`px-3 py-1 text-xs rounded-md font-medium transition-all flex items-center gap-1.5 ${
                activeTab === 'contributors'
                  ? 'bg-sky-500 text-white shadow-[0_0_10px_rgba(56,189,248,0.4)]'
                  : 'text-secondary hover:text-primary'
              }`}
            >
              <Users size={12} />
              Contributors ({summary?.activeContributorsCount || 0})
            </button>
          </div>

          <button
            title="Refresh team activity"
            onClick={() => {
              loadRecentActivities();
              if (onRefresh) onRefresh();
            }}
            className="p-1.5 rounded-lg border border-white/10 text-secondary hover:text-primary hover:bg-white/5 transition-colors"
          >
            <RefreshCw size={14} className={loading ? 'animate-spin text-sky-400' : ''} />
          </button>
        </div>
      </div>

      {/* 2. Team Activity Summary KPI Cards */}
      <div className="px-5 py-4 grid grid-cols-2 sm:grid-cols-4 gap-3 bg-white/[0.02] border-b border-white/5">
        <div className="p-3 rounded-lg bg-white/5 border border-white/10">
          <div className="text-[11px] text-secondary font-medium flex items-center gap-1.5">
            <FileCode2 size={13} className="text-sky-400" />
            Files Changed
          </div>
          <div className="text-lg font-bold text-primary mt-1 font-mono">
            {summary?.filesChangedCount ?? '—'}
          </div>
          <div className="text-[10px] text-secondary/60 mt-0.5">Distinct codebase files</div>
        </div>

        <div className="p-3 rounded-lg bg-white/5 border border-white/10">
          <div className="text-[11px] text-secondary font-medium flex items-center gap-1.5">
            <Users size={13} className="text-emerald-400" />
            Active Contributors
          </div>
          <div className="text-lg font-bold text-primary mt-1 font-mono">
            {summary?.activeContributorsCount ?? '—'}
          </div>
          <div className="text-[10px] text-secondary/60 mt-0.5">Authenticated developers</div>
        </div>

        <div className="p-3 rounded-lg bg-white/5 border border-white/10">
          <div className="text-[11px] text-secondary font-medium flex items-center gap-1.5">
            <FileCheck size={13} className="text-amber-400" />
            Changes Today
          </div>
          <div className="text-lg font-bold text-primary mt-1 font-mono">
            {summary?.changesToday ?? '—'}
          </div>
          <div className="text-[10px] text-secondary/60 mt-0.5">Recorded operations today</div>
        </div>

        <div className="p-3 rounded-lg bg-white/5 border border-white/10">
          <div className="text-[11px] text-secondary font-medium flex items-center gap-1.5">
            <FolderGit2 size={13} className="text-purple-400" />
            Changes This Week
          </div>
          <div className="text-lg font-bold text-primary mt-1 font-mono">
            {summary?.changesThisWeek ?? '—'}
          </div>
          <div className="text-[10px] text-secondary/60 mt-0.5">Rolling 7-day operations</div>
        </div>
      </div>

      {/* 3. Interactive Filter Bar */}
      <div
        className="px-5 py-3 border-b flex flex-wrap items-center justify-between gap-3 text-xs"
        style={{ borderColor: 'var(--vsc-side-bar-border, #3c3c3c)' }}
      >
        <div className="flex flex-wrap items-center gap-2 flex-1">
          {/* Search Box */}
          <div className="relative min-w-[180px] flex-1 max-w-xs">
            <Search
              size={13}
              className="absolute left-2.5 top-1/2 -translate-y-1/2 text-secondary pointer-events-none"
            />
            <input
              type="text"
              placeholder="Search file, member, path..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-8 pr-7 py-1.5 bg-white/5 border border-white/10 rounded-lg text-xs text-primary placeholder-secondary/50 focus:outline-none focus:border-sky-500 transition-colors"
            />
            {searchQuery && (
              <button
                onClick={() => setSearchQuery('')}
                className="absolute right-2 top-1/2 -translate-y-1/2 text-secondary hover:text-primary"
              >
                <X size={12} />
              </button>
            )}
          </div>

          {/* Member Filter Dropdown */}
          <div className="flex items-center gap-1 bg-white/5 border border-white/10 rounded-lg px-2 py-1">
            <Users size={12} className="text-sky-400 flex-shrink-0" />
            <select
              value={selectedMember}
              onChange={(e) => setSelectedMember(e.target.value)}
              className="bg-transparent text-primary text-xs focus:outline-none cursor-pointer"
            >
              <option value="all" className="bg-[#1e1e1e] text-white">
                All Members
              </option>
              {members.map((m) => (
                <option key={m.id} value={String(m.id)} className="bg-[#1e1e1e] text-white">
                  {m.full_name || m.username || m.email}
                </option>
              ))}
            </select>
          </div>

          {/* File Type Filter */}
          <div className="flex items-center gap-1 bg-white/5 border border-white/10 rounded-lg px-2 py-1">
            <FileCode2 size={12} className="text-emerald-400 flex-shrink-0" />
            <select
              value={selectedFileType}
              onChange={(e) => setSelectedFileType(e.target.value)}
              className="bg-transparent text-primary text-xs focus:outline-none cursor-pointer"
            >
              <option value="all" className="bg-[#1e1e1e] text-white">
                All File Types
              </option>
              <option value="typescript" className="bg-[#1e1e1e] text-white">
                TypeScript (.ts, .tsx)
              </option>
              <option value="javascript" className="bg-[#1e1e1e] text-white">
                JavaScript (.js, .jsx)
              </option>
              <option value="html" className="bg-[#1e1e1e] text-white">
                HTML
              </option>
              <option value="css" className="bg-[#1e1e1e] text-white">
                CSS / SCSS
              </option>
              <option value="java" className="bg-[#1e1e1e] text-white">
                Java
              </option>
              <option value="python" className="bg-[#1e1e1e] text-white">
                Python
              </option>
              <option value="json" className="bg-[#1e1e1e] text-white">
                JSON
              </option>
              <option value="markdown" className="bg-[#1e1e1e] text-white">
                Markdown
              </option>
            </select>
          </div>

          {/* Action Filter */}
          <div className="flex items-center gap-1 bg-white/5 border border-white/10 rounded-lg px-2 py-1">
            <SlidersHorizontal size={12} className="text-amber-400 flex-shrink-0" />
            <select
              value={selectedAction}
              onChange={(e) => setSelectedAction(e.target.value)}
              className="bg-transparent text-primary text-xs focus:outline-none cursor-pointer"
            >
              <option value="all" className="bg-[#1e1e1e] text-white">
                All Actions
              </option>
              <option value="modified" className="bg-[#1e1e1e] text-white">
                Modified
              </option>
              <option value="created" className="bg-[#1e1e1e] text-white">
                Created
              </option>
              <option value="saved" className="bg-[#1e1e1e] text-white">
                Saved
              </option>
              <option value="renamed" className="bg-[#1e1e1e] text-white">
                Renamed
              </option>
              <option value="deleted" className="bg-[#1e1e1e] text-white">
                Deleted
              </option>
              <option value="committed" className="bg-[#1e1e1e] text-white">
                Committed
              </option>
            </select>
          </div>

          {/* Date Filter */}
          <div className="flex items-center gap-1 bg-white/5 border border-white/10 rounded-lg px-2 py-1">
            <Calendar size={12} className="text-purple-400 flex-shrink-0" />
            <select
              value={dateRangeFilter}
              onChange={(e) => setDateRangeFilter(e.target.value)}
              className="bg-transparent text-primary text-xs focus:outline-none cursor-pointer"
            >
              <option value="all" className="bg-[#1e1e1e] text-white">
                All Time
              </option>
              <option value="today" className="bg-[#1e1e1e] text-white">
                Today
              </option>
              <option value="yesterday" className="bg-[#1e1e1e] text-white">
                Yesterday
              </option>
              <option value="7d" className="bg-[#1e1e1e] text-white">
                Last 7 Days
              </option>
              <option value="30d" className="bg-[#1e1e1e] text-white">
                Last 30 Days
              </option>
            </select>
          </div>
        </div>

        {/* Clear filters button if active */}
        {(selectedMember !== 'all' ||
          selectedFileType !== 'all' ||
          selectedAction !== 'all' ||
          dateRangeFilter !== 'all' ||
          searchQuery) && (
          <button
            onClick={() => {
              setSelectedMember('all');
              setSelectedFileType('all');
              setSelectedAction('all');
              setDateRangeFilter('all');
              setSearchQuery('');
            }}
            className="text-[11px] text-sky-400 hover:text-sky-300 underline cursor-pointer"
          >
            Clear Filters
          </button>
        )}
      </div>

      {/* File Open Feedback Banner */}
      {fileOpenFeedback && (
        <div className="px-5 py-2 bg-sky-500/10 border-b border-sky-500/20 text-xs text-sky-300 flex items-center justify-between animate-in fade-in duration-150">
          <div className="flex items-center gap-2">
            <CheckCircle2 size={14} className="text-sky-400 flex-shrink-0" />
            <span>{fileOpenFeedback}</span>
          </div>
          <button onClick={() => setFileOpenFeedback(null)} className="text-sky-400 hover:text-sky-200">
            <X size={12} />
          </button>
        </div>
      )}

      {/* 4. Content Area */}
      <div className="p-5">
        {/* Loading State */}
        {loading && (
          <div className="space-y-3">
            {[...Array(6)].map((_, i) => (
              <div
                key={i}
                className="h-16 rounded-xl bg-white/5 border border-white/5 animate-pulse flex items-center px-4 gap-3"
              >
                <div className="w-8 h-8 rounded-full bg-white/10" />
                <div className="space-y-2 flex-1">
                  <div className="h-3 w-1/3 bg-white/10 rounded" />
                  <div className="h-2.5 w-1/2 bg-white/5 rounded" />
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Error State */}
        {!loading && error && (
          <div className="py-8 text-center space-y-3">
            <AlertCircle size={28} className="mx-auto text-rose-400" />
            <div className="text-sm font-semibold text-rose-200">Unable to load team activity.</div>
            <p className="text-xs text-secondary max-w-sm mx-auto">{error}</p>
            <button
              onClick={loadRecentActivities}
              className="px-4 py-1.5 rounded-lg bg-rose-500/20 hover:bg-rose-500/30 text-rose-200 text-xs font-semibold border border-rose-500/40 transition-colors"
            >
              Try Again
            </button>
          </div>
        )}

        {/* Empty State */}
        {!loading && !error && activities.length === 0 && (
          <div className="py-12 text-center space-y-3">
            <div className="w-12 h-12 rounded-2xl bg-white/5 border border-white/10 flex items-center justify-center mx-auto text-secondary">
              <FileCode2 size={24} />
            </div>
            <div className="text-sm font-semibold text-primary">No file activity yet</div>
            <p className="text-xs text-secondary/70 max-w-md mx-auto leading-relaxed">
              Team file changes will appear here when authenticated members create, modify, rename, or delete files in the C2X Code Editor.
            </p>
          </div>
        )}

        {/* TAB 1: Chronological Timeline Feed */}
        {!loading && !error && activities.length > 0 && activeTab === 'timeline' && (
          <div className="space-y-6">
            {groupedTimeline.map(([groupTitle, groupItems]) => (
              <div key={groupTitle} className="space-y-2.5">
                <div className="flex items-center gap-2">
                  <span className="w-2 h-2 rounded-full bg-sky-400 shadow-[0_0_8px_rgba(56,189,248,0.8)]" />
                  <span className="text-[11px] font-bold text-secondary tracking-wider uppercase">
                    {groupTitle}
                  </span>
                  <div className="flex-1 h-px bg-white/10" />
                </div>

                <div className="space-y-2">
                  {groupItems.map((item) => {
                    const actionCfg = ACTION_CONFIG[item.action] || ACTION_CONFIG.modified;
                    const ActionIcon = actionCfg.icon;
                    const typeColor = FILE_TYPE_COLORS[item.fileType] || FILE_TYPE_COLORS.other;

                    return (
                      <div
                        key={item.id}
                        onClick={() => setSelectedActivity(item)}
                        className="group relative rounded-xl p-3.5 border transition-all duration-200 cursor-pointer flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:border-sky-500/40 hover:bg-white/[0.04]"
                        style={{
                          backgroundColor: 'rgba(255, 255, 255, 0.02)',
                          borderColor: 'var(--vsc-side-bar-border, #3c3c3c)',
                        }}
                      >
                        {/* Left user identity & action */}
                        <div className="flex items-center gap-3 min-w-0">
                          <UserAvatar
                            name={item.displayName}
                            avatarUrl={item.avatarUrl}
                            size={34}
                            className="flex-shrink-0"
                          />

                          <div className="min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="text-xs font-semibold text-primary group-hover:text-sky-300 transition-colors">
                                {item.displayName}
                              </span>

                              {/* Action pill */}
                              <span
                                className="text-[10px] font-semibold px-2 py-0.5 rounded-md flex items-center gap-1"
                                style={{
                                  color: actionCfg.color,
                                  backgroundColor: actionCfg.bg,
                                  border: `1px solid ${actionCfg.border}`,
                                }}
                              >
                                <ActionIcon size={10} />
                                {actionCfg.label}
                              </span>

                              {/* File extension type pill */}
                              {item.fileExtension && (
                                <span
                                  className="text-[9px] font-mono px-1.5 py-0.5 rounded uppercase font-semibold"
                                  style={{
                                    color: typeColor.color,
                                    backgroundColor: typeColor.bg,
                                  }}
                                >
                                  {item.fileExtension}
                                </span>
                              )}
                            </div>

                            {/* File Name & Folder Path */}
                            <div className="flex items-center gap-1.5 mt-1 text-xs font-mono text-primary/90 min-w-0">
                              <span className="font-bold text-sky-400 truncate">{item.fileName}</span>
                              {item.folderPath && (
                                <span className="text-secondary/60 text-[11px] truncate">
                                  in {item.folderPath}
                                </span>
                              )}
                            </div>

                            {/* Project / Workspace */}
                            <div className="text-[10px] text-secondary/60 mt-0.5 flex items-center gap-2">
                              <span>{item.projectName}</span>
                              {item.linesChanged && (
                                <span className="text-emerald-400 font-mono">
                                  {item.linesChanged} lines
                                </span>
                              )}
                              {item.linesAdded && (
                                <span className="text-emerald-400 font-mono">
                                  +{item.linesAdded}
                                </span>
                              )}
                              {item.linesRemoved && (
                                <span className="text-rose-400 font-mono">
                                  -{item.linesRemoved}
                                </span>
                              )}
                            </div>
                          </div>
                        </div>

                        {/* Right timestamp & open button */}
                        <div className="flex items-center gap-3 sm:flex-col sm:items-end flex-shrink-0">
                          <div className="text-right">
                            <div className="text-xs font-medium text-secondary/90 flex items-center gap-1">
                              <Clock size={11} className="text-secondary/60" />
                              {formatRelativeTime(item.timestamp)}
                            </div>
                            <div className="text-[10px] text-secondary/50 font-mono mt-0.5">
                              {formatExactTime(item.timestamp)}
                            </div>
                          </div>

                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              handleOpenFileClick(item);
                            }}
                            title={item.action === 'deleted' ? 'File deleted' : `Open ${item.fileName} in editor`}
                            className={`px-2.5 py-1 rounded-md text-[11px] font-medium transition-all flex items-center gap-1 ${
                              item.action === 'deleted'
                                ? 'bg-rose-500/10 text-rose-300 border border-rose-500/20 opacity-70 cursor-not-allowed'
                                : 'bg-white/5 hover:bg-sky-500/20 text-secondary hover:text-sky-300 border border-white/10 hover:border-sky-500/30'
                            }`}
                          >
                            <Eye size={11} />
                            {item.action === 'deleted' ? 'Unavailable' : 'Inspect'}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}

            {/* Bottom "View all activity" Button */}
            <div className="pt-2 flex items-center justify-between border-t border-white/10">
              <div className="text-xs text-secondary/70">
                Displaying latest <span className="font-mono text-primary font-bold">{activities.length}</span> real activities
              </div>

              <button
                onClick={handleOpenViewAllModal}
                className="px-4 py-2 rounded-lg bg-sky-500/10 hover:bg-sky-500/20 text-sky-400 hover:text-sky-300 font-semibold text-xs border border-sky-500/30 transition-all flex items-center gap-1.5 shadow-[0_0_12px_rgba(56,189,248,0.2)]"
              >
                <span>View all activity</span>
                <ChevronRight size={14} />
              </button>
            </div>
          </div>
        )}

        {/* TAB 2: Files Changed Breakdown View */}
        {!loading && !error && activeTab === 'files' && (
          <div className="space-y-3">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {filesList.map((file) => {
                const typeColor = FILE_TYPE_COLORS[file.fileType] || FILE_TYPE_COLORS.other;

                return (
                  <div
                    key={file.filePath || file.fileName}
                    onClick={() => setSelectedFileForHistory(file)}
                    className="p-3.5 rounded-xl border border-white/10 bg-white/[0.02] hover:bg-white/[0.05] hover:border-sky-500/40 cursor-pointer transition-all duration-200 flex flex-col justify-between"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <span
                            className="p-1 rounded uppercase font-mono text-[9px] font-bold"
                            style={{
                              color: typeColor.color,
                              backgroundColor: typeColor.bg,
                            }}
                          >
                            {file.fileExtension || 'FILE'}
                          </span>
                          <span className="text-xs font-bold text-primary truncate hover:text-sky-300 font-mono">
                            {file.fileName}
                          </span>
                        </div>

                        <span className="px-2 py-0.5 rounded-full bg-sky-500/10 text-sky-400 font-mono text-xs font-bold border border-sky-500/20">
                          {file.changeCount} changes
                        </span>
                      </div>

                      {file.folderPath && (
                        <div className="text-[11px] text-secondary/60 mt-1 truncate">
                          {file.folderPath}
                        </div>
                      )}
                    </div>

                    <div className="mt-3 pt-2.5 border-t border-white/5 flex items-center justify-between text-[11px] text-secondary">
                      <div className="flex items-center gap-1.5">
                        <UserAvatar
                          name={file.lastModifiedBy.displayName}
                          avatarUrl={file.lastModifiedBy.avatarUrl}
                          size={18}
                        />
                        <span>{file.lastModifiedBy.displayName}</span>
                      </div>
                      <span>{formatRelativeTime(file.lastModifiedAt)}</span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* TAB 3: Team Member Contribution Ranking */}
        {!loading && !error && activeTab === 'contributors' && (
          <div className="space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {(summary?.contributorRankings || []).map((c) => (
                <div
                  key={c.userId}
                  className="p-3.5 rounded-xl border border-white/10 bg-white/[0.02] flex items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="relative">
                      <UserAvatar
                        name={c.displayName}
                        avatarUrl={c.avatarUrl}
                        size={36}
                      />
                      <span className="absolute -top-1.5 -left-1.5 w-5 h-5 rounded-full bg-sky-500 text-white font-mono text-[10px] font-bold flex items-center justify-center border border-black shadow">
                        #{c.rank}
                      </span>
                    </div>

                    <div className="min-w-0">
                      <div className="text-xs font-bold text-primary truncate">{c.displayName}</div>
                      <div className="text-[11px] text-secondary/60 truncate">{c.email}</div>
                      {c.city && (
                        <div className="text-[10px] text-secondary/50 mt-0.5">
                          {c.city}, {c.country}
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="text-right flex-shrink-0">
                    <div className="text-base font-bold text-sky-400 font-mono">
                      {c.changeCount}
                    </div>
                    <div className="text-[10px] text-secondary/60">changes</div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* 5. SINGLE ACTIVITY DETAIL MODAL */}
      {selectedActivity && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm animate-in fade-in duration-150">
          <div
            className="w-full max-w-lg rounded-2xl border shadow-2xl overflow-hidden animate-in zoom-in-95 duration-150"
            style={{
              backgroundColor: 'var(--vsc-sideBar-background, #252526)',
              borderColor: 'var(--vsc-side-bar-border, #3c3c3c)',
            }}
          >
            {/* Modal Header */}
            <div className="px-5 py-4 border-b flex items-center justify-between border-white/10">
              <div className="flex items-center gap-2">
                <span className="p-1.5 rounded-lg bg-sky-500/10 text-sky-400">
                  <FileCode2 size={16} />
                </span>
                <div>
                  <h3 className="text-sm font-bold text-primary">File Activity Details</h3>
                  <div className="text-[11px] text-secondary">Verified editor audit record</div>
                </div>
              </div>
              <button
                onClick={() => setSelectedActivity(null)}
                className="p-1.5 rounded-lg text-secondary hover:text-primary hover:bg-white/10 transition-colors"
              >
                <X size={16} />
              </button>
            </div>

            {/* Modal Body */}
            <div className="p-5 space-y-4 text-xs">
              {/* Contributor Card */}
              <div className="p-3.5 rounded-xl bg-white/5 border border-white/10 flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <UserAvatar
                    name={selectedActivity.displayName}
                    avatarUrl={selectedActivity.avatarUrl}
                    size={40}
                  />
                  <div>
                    <div className="font-bold text-primary text-sm">{selectedActivity.displayName}</div>
                    <div className="text-[11px] text-secondary">{selectedActivity.email || selectedActivity.username}</div>
                    {selectedActivity.city && (
                      <div className="text-[10px] text-secondary/60 mt-0.5">
                        {selectedActivity.city}, {selectedActivity.country}
                      </div>
                    )}
                  </div>
                </div>

                <div className="text-right">
                  <span
                    className="text-[11px] font-semibold px-2.5 py-1 rounded-md"
                    style={{
                      color: ACTION_CONFIG[selectedActivity.action]?.color || '#38bdf8',
                      backgroundColor: ACTION_CONFIG[selectedActivity.action]?.bg || 'rgba(56, 189, 248, 0.12)',
                      border: `1px solid ${ACTION_CONFIG[selectedActivity.action]?.border || 'rgba(56, 189, 248, 0.3)'}`,
                    }}
                  >
                    {ACTION_CONFIG[selectedActivity.action]?.label || selectedActivity.action}
                  </span>
                </div>
              </div>

              {/* File details list */}
              <div className="space-y-2.5 bg-white/[0.02] p-4 rounded-xl border border-white/5">
                <div className="flex items-center justify-between py-1 border-b border-white/5">
                  <span className="text-secondary">File Name</span>
                  <span className="font-mono font-bold text-sky-400">{selectedActivity.fileName}</span>
                </div>

                <div className="flex items-center justify-between py-1 border-b border-white/5">
                  <span className="text-secondary">Full Path</span>
                  <span className="font-mono text-primary/90 text-[11px] break-all max-w-[280px] text-right">
                    {selectedActivity.filePath}
                  </span>
                </div>

                <div className="flex items-center justify-between py-1 border-b border-white/5">
                  <span className="text-secondary">Project / Workspace</span>
                  <span className="font-semibold text-primary">{selectedActivity.projectName}</span>
                </div>

                <div className="flex items-center justify-between py-1 border-b border-white/5">
                  <span className="text-secondary">Timestamp</span>
                  <span className="font-mono text-secondary/90">{formatFullDate(selectedActivity.timestamp)}</span>
                </div>

                {selectedActivity.linesChanged && (
                  <div className="flex items-center justify-between py-1 border-b border-white/5">
                    <span className="text-secondary">Lines Changed</span>
                    <span className="font-mono text-emerald-400 font-bold">{selectedActivity.linesChanged}</span>
                  </div>
                )}

                {selectedActivity.branch && (
                  <div className="flex items-center justify-between py-1">
                    <span className="text-secondary">Git Branch</span>
                    <span className="font-mono text-purple-400">{selectedActivity.branch}</span>
                  </div>
                )}
              </div>

              {/* Deleted notice if applicable */}
              {selectedActivity.action === 'deleted' && (
                <div className="p-3 rounded-lg bg-rose-500/10 border border-rose-500/20 text-rose-300 text-xs flex items-center gap-2">
                  <AlertCircle size={16} className="text-rose-400 flex-shrink-0" />
                  <span>This file was deleted. The current file content is no longer available.</span>
                </div>
              )}
            </div>

            {/* Modal Footer */}
            <div className="px-5 py-3.5 border-t border-white/10 flex items-center justify-between bg-white/[0.02]">
              <button
                onClick={() => setSelectedActivity(null)}
                className="px-4 py-1.5 rounded-lg bg-white/10 hover:bg-white/15 text-primary text-xs font-medium transition-colors"
              >
                Close
              </button>

              <button
                onClick={() => {
                  handleOpenFileClick(selectedActivity);
                  setSelectedActivity(null);
                }}
                disabled={selectedActivity.action === 'deleted'}
                className="px-4 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-500 disabled:opacity-40 text-white text-xs font-semibold shadow-[0_0_12px_rgba(56,189,248,0.4)] transition-all flex items-center gap-1.5"
              >
                <ExternalLink size={13} />
                Open File in Editor
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 6. FILE HISTORY DRAWER / MODAL */}
      {selectedFileForHistory && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm animate-in fade-in duration-150">
          <div
            className="w-full max-w-xl rounded-2xl border shadow-2xl overflow-hidden animate-in zoom-in-95 duration-150 flex flex-col max-h-[85vh]"
            style={{
              backgroundColor: 'var(--vsc-sideBar-background, #252526)',
              borderColor: 'var(--vsc-side-bar-border, #3c3c3c)',
            }}
          >
            {/* Modal Header */}
            <div className="px-5 py-4 border-b flex items-center justify-between border-white/10 flex-shrink-0">
              <div className="flex items-center gap-2">
                <span className="p-1.5 rounded-lg bg-sky-500/10 text-sky-400">
                  <FileText size={16} />
                </span>
                <div>
                  <h3 className="text-sm font-bold text-primary font-mono">{selectedFileForHistory.fileName}</h3>
                  <div className="text-[11px] text-secondary">
                    {selectedFileForHistory.changeCount} recorded change events
                  </div>
                </div>
              </div>
              <button
                onClick={() => setSelectedFileForHistory(null)}
                className="p-1.5 rounded-lg text-secondary hover:text-primary hover:bg-white/10 transition-colors"
              >
                <X size={16} />
              </button>
            </div>

            {/* Modal Content */}
            <div className="p-5 overflow-y-auto space-y-3 flex-1">
              <div className="text-xs text-secondary mb-2">Chronological Change History:</div>

              {(selectedFileForHistory.history || []).map((h, i) => {
                const actionCfg = ACTION_CONFIG[h.action] || ACTION_CONFIG.modified;
                return (
                  <div
                    key={h.id || i}
                    className="p-3 rounded-xl bg-white/5 border border-white/10 flex items-center justify-between gap-3 text-xs"
                  >
                    <div className="flex items-center gap-2.5">
                      <UserAvatar
                        name={h.displayName}
                        avatarUrl={h.avatarUrl}
                        size={26}
                      />
                      <div>
                        <div className="font-semibold text-primary">{h.displayName}</div>
                        <div className="text-[10px] text-secondary/60">
                          {formatFullDate(h.timestamp)}
                        </div>
                      </div>
                    </div>

                    <div className="text-right">
                      <span
                        className="text-[10px] font-semibold px-2 py-0.5 rounded"
                        style={{
                          color: actionCfg.color,
                          backgroundColor: actionCfg.bg,
                          border: `1px solid ${actionCfg.border}`,
                        }}
                      >
                        {actionCfg.label}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Modal Footer */}
            <div className="px-5 py-3 border-t border-white/10 flex items-center justify-end bg-white/[0.02] flex-shrink-0">
              <button
                onClick={() => setSelectedFileForHistory(null)}
                className="px-4 py-1.5 rounded-lg bg-white/10 hover:bg-white/15 text-primary text-xs font-medium transition-colors"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 7. FULL "VIEW ALL ACTIVITY" PAGINATED MODAL */}
      {isViewAllOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-md animate-in fade-in duration-150">
          <div
            className="w-full max-w-4xl rounded-2xl border shadow-2xl overflow-hidden animate-in zoom-in-95 duration-150 flex flex-col max-h-[90vh]"
            style={{
              backgroundColor: 'var(--vsc-sideBar-background, #252526)',
              borderColor: 'var(--vsc-side-bar-border, #3c3c3c)',
            }}
          >
            {/* Modal Header */}
            <div className="px-6 py-4 border-b flex items-center justify-between border-white/10 flex-shrink-0">
              <div className="flex items-center gap-3">
                <span className="p-2 rounded-xl bg-sky-500/10 text-sky-400 border border-sky-500/20">
                  <FileCode2 size={20} />
                </span>
                <div>
                  <h3 className="text-base font-bold text-primary">Complete Team File Activity Audit</h3>
                  <div className="text-xs text-secondary">
                    Total {viewAllTotal} verified real activities recorded in database
                  </div>
                </div>
              </div>

              <button
                onClick={() => setIsViewAllOpen(false)}
                className="p-2 rounded-lg text-secondary hover:text-primary hover:bg-white/10 transition-colors"
              >
                <X size={18} />
              </button>
            </div>

            {/* Modal Body: Activity Table */}
            <div className="p-6 overflow-y-auto flex-1 space-y-3">
              {viewAllLoading && (
                <div className="py-12 flex items-center justify-center gap-2 text-sky-400 text-sm font-mono animate-pulse">
                  <RefreshCw size={16} className="animate-spin" />
                  <span>Loading full activity history...</span>
                </div>
              )}

              {!viewAllLoading && viewAllActivities.length === 0 && (
                <div className="py-12 text-center text-secondary text-sm">
                  No activities match your current search/filters.
                </div>
              )}

              {!viewAllLoading && viewAllActivities.length > 0 && (
                <div className="space-y-2">
                  {viewAllActivities.map((act) => {
                    const actionCfg = ACTION_CONFIG[act.action] || ACTION_CONFIG.modified;
                    const ActionIcon = actionCfg.icon;

                    return (
                      <div
                        key={act.id}
                        onClick={() => setSelectedActivity(act)}
                        className="p-3 rounded-xl border border-white/10 bg-white/[0.02] hover:bg-white/[0.05] hover:border-sky-500/40 cursor-pointer transition-all flex items-center justify-between gap-3 text-xs"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <UserAvatar
                            name={act.displayName}
                            avatarUrl={act.avatarUrl}
                            size={32}
                          />

                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <span className="font-semibold text-primary">{act.displayName}</span>
                              <span
                                className="text-[10px] font-semibold px-2 py-0.5 rounded flex items-center gap-1"
                                style={{
                                  color: actionCfg.color,
                                  backgroundColor: actionCfg.bg,
                                  border: `1px solid ${actionCfg.border}`,
                                }}
                              >
                                <ActionIcon size={10} />
                                {actionCfg.label}
                              </span>
                            </div>

                            <div className="font-mono text-sky-400 text-[11px] truncate mt-0.5">
                              {act.filePath}
                            </div>
                          </div>
                        </div>

                        <div className="text-right flex-shrink-0">
                          <div className="text-secondary/80 font-mono text-[11px]">
                            {formatFullDate(act.timestamp)}
                          </div>
                          <div className="text-[10px] text-secondary/50 mt-0.5">
                            {act.projectName}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Modal Pagination Footer */}
            <div className="px-6 py-4 border-t border-white/10 flex items-center justify-between bg-white/[0.02] flex-shrink-0">
              <div className="text-xs text-secondary">
                Page <span className="font-mono font-bold text-primary">{viewAllPage + 1}</span> of{' '}
                <span className="font-mono font-bold text-primary">{viewAllTotalPages}</span> (
                {viewAllTotal} items)
              </div>

              <div className="flex items-center gap-2">
                <button
                  onClick={() => loadViewAllActivities(Math.max(0, viewAllPage - 1))}
                  disabled={viewAllPage === 0 || viewAllLoading}
                  className="px-3 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 disabled:opacity-30 text-primary text-xs font-semibold border border-white/10 transition-colors"
                >
                  Previous
                </button>
                <button
                  onClick={() => loadViewAllActivities(viewAllPage + 1)}
                  disabled={viewAllPage + 1 >= viewAllTotalPages || viewAllLoading}
                  className="px-3 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 disabled:opacity-30 text-primary text-xs font-semibold border border-white/10 transition-colors"
                >
                  Next
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default TeamFileActivitySection;
