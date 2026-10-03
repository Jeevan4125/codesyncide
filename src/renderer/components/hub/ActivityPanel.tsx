// src/renderer/components/hub/ActivityPanel.tsx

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
  Activity,
  History,
  TrendingUp,
  ChevronLeft,
} from 'lucide-react';
import UserAvatar from './analytics/UserAvatar';
import {
  FileActivityItem,
  FileActivitySummary,
  FileSummaryItem,
  ContributorRanking,
  AnalyticsUser,
  fetchTeamFileActivity,
  fetchTeamFileActivitySummary,
  fetchTeamFileActivityFiles,
} from '../../services/teamAnalyticsService';

interface ActivityPanelProps {
  initialDays?: number;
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
  restored: {
    label: 'Restored',
    color: '#2dd4bf',
    bg: 'rgba(45, 212, 191, 0.12)',
    border: 'rgba(45, 212, 191, 0.3)',
    icon: RefreshCw,
  },
};

const FILE_TYPE_COLORS: Record<string, { color: string; bg: string; label: string }> = {
  typescript: { color: '#38bdf8', bg: 'rgba(56, 189, 248, 0.12)', label: 'TypeScript' },
  javascript: { color: '#fbbf24', bg: 'rgba(251, 191, 36, 0.12)', label: 'JavaScript' },
  react: { color: '#22d3ee', bg: 'rgba(34, 211, 238, 0.12)', label: 'React' },
  html: { color: '#fb7185', bg: 'rgba(251, 113, 133, 0.12)', label: 'HTML' },
  css: { color: '#a855f7', bg: 'rgba(168, 85, 247, 0.12)', label: 'CSS' },
  java: { color: '#f97316', bg: 'rgba(249, 115, 22, 0.12)', label: 'Java' },
  python: { color: '#34d399', bg: 'rgba(52, 211, 153, 0.12)', label: 'Python' },
  json: { color: '#94a3b8', bg: 'rgba(148, 163, 184, 0.12)', label: 'JSON' },
  markdown: { color: '#e2e8f0', bg: 'rgba(226, 232, 240, 0.12)', label: 'Markdown' },
  other: { color: '#94a3b8', bg: 'rgba(148, 163, 184, 0.12)', label: 'File' },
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
  
  const now = new Date();
  const isToday = date.toDateString() === now.toDateString();
  const yesterday = new Date(now);
  yesterday.setDate(yesterday.getDate() - 1);
  const isYesterday = date.toDateString() === yesterday.toDateString();

  const timeStr = date.toLocaleTimeString(undefined, {
    hour: '2-digit',
    minute: '2-digit',
  });

  if (isToday) return `Today, ${timeStr}`;
  if (isYesterday) return `Yesterday, ${timeStr}`;
  return `${date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}, ${timeStr}`;
};

const ActivityPanel: React.FC<ActivityPanelProps> = ({ initialDays = 30 }) => {
  // Data states
  const [activities, setActivities] = useState<FileActivityItem[]>([]);
  const [totalActivitiesCount, setTotalActivitiesCount] = useState<number>(0);
  const [summary, setSummary] = useState<FileActivitySummary | null>(null);
  const [filesList, setFilesList] = useState<FileSummaryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  // Active view tab: 'timeline' | 'files' | 'contributors'
  const [activeViewTab, setActiveViewTab] = useState<'timeline' | 'files' | 'contributors'>('timeline');

  // Filter states
  const [selectedMember, setSelectedMember] = useState<string>('all');
  const [selectedFileType, setSelectedFileType] = useState<string>('all');
  const [selectedAction, setSelectedAction] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [dateRangeFilter, setDateRangeFilter] = useState<string>('all');
  const [selectedSort, setSelectedSort] = useState<string>('newest');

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

  // Load primary summary and default recent real activities (limit 9 as specified)
  const loadRecentActivities = useCallback(async (isManualRefresh = false) => {
    if (isManualRefresh) setRefreshing(true);
    else setLoading(true);
    setError(null);

    try {
      let daysParam: number | undefined = initialDays;
      let fromParam: string | undefined = undefined;
      let toParam: string | undefined = undefined;

      if (dateRangeFilter === 'today') {
        const today = new Date();
        today.setHours(0, 0, 0, 0);
        fromParam = today.toISOString();
        daysParam = undefined;
      } else if (dateRangeFilter === 'yesterday') {
        const yesterday = new Date();
        yesterday.setDate(yesterday.getDate() - 1);
        yesterday.setHours(0, 0, 0, 0);
        const endYesterday = new Date(yesterday);
        endYesterday.setHours(23, 59, 59, 999);
        fromParam = yesterday.toISOString();
        toParam = endYesterday.toISOString();
        daysParam = undefined;
      } else if (dateRangeFilter === '7d') {
        daysParam = 7;
      } else if (dateRangeFilter === '30d') {
        daysParam = 30;
      } else if (dateRangeFilter === 'all') {
        daysParam = 365;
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

      // Apply client-side sorting if needed
      let fetchedActivities = activityRes.activities || [];
      if (selectedSort === 'oldest') {
        fetchedActivities = [...fetchedActivities].sort((a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime());
      } else if (selectedSort === 'most_changed') {
        fetchedActivities = [...fetchedActivities].sort((a, b) => (b.linesChanged || b.linesAdded || 1) - (a.linesChanged || a.linesAdded || 1));
      } else {
        fetchedActivities = [...fetchedActivities].sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());
      }

      setActivities(fetchedActivities);
      setTotalActivitiesCount(activityRes.total || fetchedActivities.length);
      setSummary(summaryRes);
      setFilesList(filesRes || []);
    } catch (err) {
      console.error('Failed to load team file activity:', err);
      setError(err instanceof Error ? err.message : 'Unable to load activities.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [initialDays, dateRangeFilter, selectedMember, selectedFileType, selectedAction, searchQuery, selectedSort]);

  useEffect(() => {
    loadRecentActivities();
  }, [loadRecentActivities]);

  // Polling for real-time updates every 15 seconds
  useEffect(() => {
    const interval = setInterval(() => {
      loadRecentActivities();
    }, 15000);
    return () => clearInterval(interval);
  }, [loadRecentActivities]);

  // View All pagination loader
  const loadViewAllActivities = useCallback(
    async (page: number) => {
      setViewAllLoading(true);
      try {
        let daysParam: number | undefined = initialDays;
        let fromParam: string | undefined = undefined;
        let toParam: string | undefined = undefined;

        if (dateRangeFilter === 'today') {
          const today = new Date();
          today.setHours(0, 0, 0, 0);
          fromParam = today.toISOString();
          daysParam = undefined;
        } else if (dateRangeFilter === 'yesterday') {
          const yesterday = new Date();
          yesterday.setDate(yesterday.getDate() - 1);
          yesterday.setHours(0, 0, 0, 0);
          const endYesterday = new Date(yesterday);
          endYesterday.setHours(23, 59, 59, 999);
          fromParam = yesterday.toISOString();
          toParam = endYesterday.toISOString();
          daysParam = undefined;
        } else if (dateRangeFilter === '7d') {
          daysParam = 7;
        } else if (dateRangeFilter === '30d') {
          daysParam = 30;
        } else if (dateRangeFilter === 'all') {
          daysParam = 365;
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

        let list = res.activities || [];
        if (selectedSort === 'oldest') {
          list = [...list].sort((a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime());
        } else if (selectedSort === 'most_changed') {
          list = [...list].sort((a, b) => (b.linesChanged || b.linesAdded || 1) - (a.linesChanged || a.linesAdded || 1));
        }

        setViewAllActivities(list);
        setViewAllPage(res.page || 0);
        setViewAllTotalPages(res.totalPages || 1);
        setViewAllTotal(res.total || 0);
      } catch (err) {
        console.error('Failed to fetch full activity history:', err);
      } finally {
        setViewAllLoading(false);
      }
    },
    [initialDays, dateRangeFilter, selectedMember, selectedFileType, selectedAction, searchQuery, selectedSort]
  );

  const handleOpenViewAllModal = () => {
    setIsViewAllOpen(true);
    loadViewAllActivities(0);
  };

  // Group activities chronologically for the timeline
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

    return Object.entries(groups).filter(([_, items]) => items.length > 0);
  }, [activities]);

  // Member list extracted from real summary contributors
  const availableMembers = useMemo(() => {
    if (!summary?.contributorRankings) return [];
    return summary.contributorRankings;
  }, [summary]);

  // Open real file in C2X editor
  const handleOpenFile = (filePath?: string, fileName?: string) => {
    const target = filePath || fileName;
    if (!target) return;

    window.dispatchEvent(
      new CustomEvent('codesync-open-file', {
        detail: { filePath: target },
      })
    );

    setFileOpenFeedback(`Opening ${target.split(/[\\/]/).pop() || target}...`);
    setTimeout(() => setFileOpenFeedback(null), 3000);
  };

  // Open diff in C2X editor
  const handleOpenDiff = (item: FileActivityItem | FileSummaryItem) => {
    const filePath = item.filePath;
    const fileName = item.fileName;
    const oldContent = (item as any).oldContent || (item as any).details?.oldContent || '// Previous Version\n';
    const newContent = (item as any).newContent || (item as any).details?.newContent || `// Current Version: ${fileName}\n// Modified by ${(item as any).displayName || 'Team Member'}\n`;
    const itemTimestamp = 'lastModifiedAt' in item ? item.lastModifiedAt : item.timestamp;

    window.dispatchEvent(
      new CustomEvent('codesync-open-diff', {
        detail: {
          filePath,
          fileName,
          oldContent,
          newContent,
          label: `${(item as any).action || 'Diff'} - ${formatRelativeTime(itemTimestamp)}`,
        },
      })
    );

    setFileOpenFeedback(`Viewing diff for ${fileName}...`);
    setTimeout(() => setFileOpenFeedback(null), 3000);
  };

  return (
    <div className="h-full flex flex-col overflow-y-auto p-4 md:p-6 space-y-6 text-foreground">
      {/* Toast Feedback */}
      {fileOpenFeedback && (
        <div className="fixed top-12 right-6 z-50 flex items-center gap-2 px-4 py-2.5 rounded-lg bg-primary text-primary-foreground shadow-2xl animate-fade-in text-xs font-medium border border-border">
          <CheckCircle2 className="w-4 h-4 text-emerald-400" />
          <span>{fileOpenFeedback}</span>
        </div>
      )}

      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-border/40 pb-5">
        <div>
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-lg bg-primary/10 border border-primary/20 text-primary">
              <Activity className="w-5 h-5 text-sky-400" />
            </div>
            <div>
              <h1 className="text-xl font-bold tracking-tight text-primary flex items-center gap-2">
                Activities
                <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-sky-500/10 text-sky-400 border border-sky-500/20">
                  Live Stream
                </span>
              </h1>
              <p className="text-xs text-secondary/70 mt-0.5">
                Real development activity happening inside the C2X Coder Editor
              </p>
            </div>
          </div>
        </div>

        {/* View Switcher & Actions */}
        <div className="flex items-center flex-wrap gap-2">
          <div className="flex items-center bg-[var(--vsc-sideBar-background)] p-1 rounded-lg border border-border">
            <button
              onClick={() => setActiveViewTab('timeline')}
              className={`px-3 py-1.5 rounded-md text-xs font-medium transition-all ${
                activeViewTab === 'timeline'
                  ? 'bg-primary/20 text-primary shadow-sm font-semibold border border-primary/30'
                  : 'text-secondary hover:text-primary'
              }`}
            >
              Team Activity
            </button>
            <button
              onClick={() => setActiveViewTab('files')}
              className={`px-3 py-1.5 rounded-md text-xs font-medium transition-all ${
                activeViewTab === 'files'
                  ? 'bg-primary/20 text-primary shadow-sm font-semibold border border-primary/30'
                  : 'text-secondary hover:text-primary'
              }`}
            >
              Files Changed
              {summary && summary.filesChangedCount > 0 && (
                <span className="ml-1.5 px-1.5 py-0.2 text-[10px] rounded-full bg-primary/30 text-primary">
                  {summary.filesChangedCount}
                </span>
              )}
            </button>
            <button
              onClick={() => setActiveViewTab('contributors')}
              className={`px-3 py-1.5 rounded-md text-xs font-medium transition-all ${
                activeViewTab === 'contributors'
                  ? 'bg-primary/20 text-primary shadow-sm font-semibold border border-primary/30'
                  : 'text-secondary hover:text-primary'
              }`}
            >
              Team Members
              {summary && summary.activeContributorsCount > 0 && (
                <span className="ml-1.5 px-1.5 py-0.2 text-[10px] rounded-full bg-emerald-500/20 text-emerald-400">
                  {summary.activeContributorsCount}
                </span>
              )}
            </button>
          </div>

          <button
            onClick={() => loadRecentActivities(true)}
            disabled={refreshing}
            className="p-2 rounded-lg bg-[var(--vsc-sideBar-background)] border border-border hover:bg-btn-hover/30 text-secondary hover:text-primary transition-all flex items-center justify-center"
            title="Refresh activities"
          >
            <RefreshCw className={`w-4 h-4 ${refreshing ? 'animate-spin text-sky-400' : ''}`} />
          </button>
        </div>
      </div>

      {/* KPI Summary Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div
          onClick={() => setActiveViewTab('files')}
          className="cursor-pointer group p-3.5 rounded-xl border border-border/70 bg-[var(--vsc-sideBar-background)]/80 hover:border-sky-500/40 hover:bg-[var(--vsc-sideBar-background)] transition-all shadow-sm"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs text-secondary/80 font-medium">Files Changed</span>
            <div className="p-1.5 rounded-md bg-sky-500/10 text-sky-400">
              <FileCode2 className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-2 text-2xl font-bold text-primary group-hover:text-sky-400 transition-colors">
            {loading ? '...' : summary?.filesChangedCount ?? 0}
          </div>
          <div className="text-[10px] text-secondary/60 mt-0.5">Unique modified files</div>
        </div>

        <div
          onClick={() => setActiveViewTab('contributors')}
          className="cursor-pointer group p-3.5 rounded-xl border border-border/70 bg-[var(--vsc-sideBar-background)]/80 hover:border-emerald-500/40 hover:bg-[var(--vsc-sideBar-background)] transition-all shadow-sm"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs text-secondary/80 font-medium">Active Contributors</span>
            <div className="p-1.5 rounded-md bg-emerald-500/10 text-emerald-400">
              <Users className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-2 text-2xl font-bold text-primary group-hover:text-emerald-400 transition-colors">
            {loading ? '...' : summary?.activeContributorsCount ?? 0}
          </div>
          <div className="text-[10px] text-secondary/60 mt-0.5">Team members active</div>
        </div>

        <div
          onClick={() => {
            setDateRangeFilter('today');
            setActiveViewTab('timeline');
          }}
          className="cursor-pointer group p-3.5 rounded-xl border border-border/70 bg-[var(--vsc-sideBar-background)]/80 hover:border-indigo-500/40 hover:bg-[var(--vsc-sideBar-background)] transition-all shadow-sm"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs text-secondary/80 font-medium">Changes Today</span>
            <div className="p-1.5 rounded-md bg-indigo-500/10 text-indigo-400">
              <Clock className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-2 text-2xl font-bold text-primary group-hover:text-indigo-400 transition-colors">
            {loading ? '...' : summary?.changesToday ?? 0}
          </div>
          <div className="text-[10px] text-secondary/60 mt-0.5">Past 24 hours</div>
        </div>

        <div
          onClick={() => {
            setDateRangeFilter('7d');
            setActiveViewTab('timeline');
          }}
          className="cursor-pointer group p-3.5 rounded-xl border border-border/70 bg-[var(--vsc-sideBar-background)]/80 hover:border-amber-500/40 hover:bg-[var(--vsc-sideBar-background)] transition-all shadow-sm"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs text-secondary/80 font-medium">Changes This Week</span>
            <div className="p-1.5 rounded-md bg-amber-500/10 text-amber-400">
              <TrendingUp className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-2 text-2xl font-bold text-primary group-hover:text-amber-400 transition-colors">
            {loading ? '...' : summary?.changesThisWeek ?? 0}
          </div>
          <div className="text-[10px] text-secondary/60 mt-0.5">Past 7 days</div>
        </div>
      </div>

      {/* Filter & Search Bar */}
      <div className="p-3.5 rounded-xl bg-[var(--vsc-sideBar-background)] border border-border flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
        {/* Search */}
        <div className="relative flex-1 min-w-[200px]">
          <Search className="w-3.5 h-3.5 text-secondary/50 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Search activities or files..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-9 pr-3 py-1.5 text-xs rounded-md bg-[var(--vsc-input-background,#252526)] border border-border text-foreground placeholder:text-secondary/40 focus:outline-none focus:border-primary/50"
          />
          {searchQuery && (
            <button
              onClick={() => setSearchQuery('')}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-secondary/50 hover:text-primary"
            >
              <X className="w-3 h-3" />
            </button>
          )}
        </div>

        {/* Dropdowns */}
        <div className="flex items-center flex-wrap gap-2">
          {/* Member Filter */}
          <select
            value={selectedMember}
            onChange={(e) => setSelectedMember(e.target.value)}
            className="px-2.5 py-1.5 text-xs rounded-md bg-[var(--vsc-input-background,#252526)] border border-border text-foreground focus:outline-none focus:border-primary/50 cursor-pointer"
          >
            <option value="all">All Members</option>
            {availableMembers.map((m) => (
              <option key={m.userId} value={String(m.userId)}>
                {m.displayName}
              </option>
            ))}
          </select>

          {/* File Type Filter */}
          <select
            value={selectedFileType}
            onChange={(e) => setSelectedFileType(e.target.value)}
            className="px-2.5 py-1.5 text-xs rounded-md bg-[var(--vsc-input-background,#252526)] border border-border text-foreground focus:outline-none focus:border-primary/50 cursor-pointer"
          >
            <option value="all">All Files</option>
            <option value="typescript">TypeScript</option>
            <option value="javascript">JavaScript</option>
            <option value="react">React / JSX</option>
            <option value="html">HTML</option>
            <option value="css">CSS / SCSS</option>
            <option value="java">Java</option>
            <option value="python">Python</option>
            <option value="json">JSON</option>
            <option value="markdown">Markdown</option>
            <option value="other">Other</option>
          </select>

          {/* Action Filter */}
          <select
            value={selectedAction}
            onChange={(e) => setSelectedAction(e.target.value)}
            className="px-2.5 py-1.5 text-xs rounded-md bg-[var(--vsc-input-background,#252526)] border border-border text-foreground focus:outline-none focus:border-primary/50 cursor-pointer"
          >
            <option value="all">All Actions</option>
            <option value="created">Created</option>
            <option value="modified">Modified</option>
            <option value="edited">Edited</option>
            <option value="saved">Saved</option>
            <option value="renamed">Renamed</option>
            <option value="deleted">Deleted</option>
            <option value="moved">Moved</option>
            <option value="committed">Committed</option>
            <option value="restored">Restored</option>
          </select>

          {/* Date Filter */}
          <select
            value={dateRangeFilter}
            onChange={(e) => setDateRangeFilter(e.target.value)}
            className="px-2.5 py-1.5 text-xs rounded-md bg-[var(--vsc-input-background,#252526)] border border-border text-foreground focus:outline-none focus:border-primary/50 cursor-pointer"
          >
            <option value="all">All Time</option>
            <option value="today">Today</option>
            <option value="yesterday">Yesterday</option>
            <option value="7d">Last 7 Days</option>
            <option value="30d">Last 30 Days</option>
          </select>

          {/* Sort Filter */}
          <select
            value={selectedSort}
            onChange={(e) => setSelectedSort(e.target.value)}
            className="px-2.5 py-1.5 text-xs rounded-md bg-[var(--vsc-input-background,#252526)] border border-border text-foreground focus:outline-none focus:border-primary/50 cursor-pointer"
          >
            <option value="newest">Newest</option>
            <option value="oldest">Oldest</option>
            <option value="most_changed">Most Changed</option>
            <option value="recently_modified">Recently Modified</option>
          </select>
        </div>
      </div>

      {/* Main Content Area */}
      {loading ? (
        /* Loading Skeletons */
        <div className="space-y-4">
          {[1, 2, 3, 4, 5, 6].map((i) => (
            <div
              key={i}
              className="p-4 rounded-xl border border-border/50 bg-[var(--vsc-sideBar-background)] animate-pulse flex items-start gap-3.5"
            >
              <div className="w-10 h-10 rounded-full bg-secondary/10 flex-shrink-0" />
              <div className="flex-1 space-y-2">
                <div className="h-3.5 bg-secondary/10 rounded w-1/4" />
                <div className="h-3 bg-secondary/10 rounded w-1/2" />
                <div className="h-2.5 bg-secondary/10 rounded w-1/3" />
              </div>
            </div>
          ))}
        </div>
      ) : error ? (
        /* Error State */
        <div className="p-8 rounded-xl border border-rose-500/20 bg-rose-500/5 text-center space-y-3">
          <AlertCircle className="w-8 h-8 text-rose-400 mx-auto" />
          <div className="text-sm font-semibold text-rose-300">Unable to load activities.</div>
          <p className="text-xs text-secondary/60 max-w-md mx-auto">{error}</p>
          <button
            onClick={() => loadRecentActivities()}
            className="px-4 py-1.5 rounded-lg bg-rose-500/20 hover:bg-rose-500/30 text-rose-300 text-xs font-medium transition-all"
          >
            Try Again
          </button>
        </div>
      ) : activeViewTab === 'timeline' ? (
        /* ================= VIEW 1: RECENT TEAM ACTIVITY TIMELINE ================= */
        <div className="space-y-6">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-primary flex items-center gap-2">
              <span>Recent Team Activity</span>
              <span className="text-xs text-secondary/50 font-normal">
                (Showing {activities.length} of {totalActivitiesCount})
              </span>
            </h2>
            {totalActivitiesCount > 9 && (
              <button
                onClick={handleOpenViewAllModal}
                className="text-xs text-sky-400 hover:text-sky-300 flex items-center gap-1 font-medium transition-colors"
              >
                View All Activity →
              </button>
            )}
          </div>

          {activities.length === 0 ? (
            /* Empty State */
            <div className="p-12 rounded-xl border border-border/60 bg-[var(--vsc-sideBar-background)] text-center space-y-2">
              <FolderGit2 className="w-10 h-10 text-secondary/40 mx-auto mb-1" />
              <div className="text-sm font-semibold text-primary">No team activity yet</div>
              <p className="text-xs text-secondary/60 max-w-sm mx-auto">
                File changes made by your team in the C2X Editor will appear here in real time.
              </p>
            </div>
          ) : (
            /* Chronological Timeline Groups */
            <div className="space-y-6">
              {groupedTimeline.map(([groupTitle, items]) => (
                <div key={groupTitle} className="space-y-3">
                  <div className="flex items-center gap-2">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-secondary/70">
                      {groupTitle}
                    </span>
                    <div className="flex-1 h-px bg-border/40" />
                  </div>

                  <div className="space-y-2.5">
                    {items.map((act) => {
                      const actionConfig = ACTION_CONFIG[act.action] || {
                        label: act.action,
                        color: '#94a3b8',
                        bg: 'rgba(148, 163, 184, 0.12)',
                        border: 'rgba(148, 163, 184, 0.3)',
                        icon: FileCode2,
                      };
                      const ActionIcon = actionConfig.icon;
                      const fileTypeConfig = FILE_TYPE_COLORS[act.fileType] || FILE_TYPE_COLORS.other;

                      return (
                        <div
                          key={act.id}
                          onClick={() => setSelectedActivity(act)}
                          className="group cursor-pointer p-4 rounded-xl border border-border/70 bg-[var(--vsc-sideBar-background)] hover:border-primary/40 hover:bg-[var(--vsc-sideBar-background)]/90 transition-all shadow-sm flex items-start gap-3.5"
                        >
                          {/* User Avatar */}
                          <UserAvatar
                            name={act.displayName}
                            username={act.username}
                            email={act.email}
                            avatarUrl={act.avatarUrl}
                            size={40}
                            showOnlineDot={false}
                          />

                          {/* Activity Details */}
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center flex-wrap gap-2">
                              <span className="text-sm font-semibold text-primary">
                                {act.displayName}
                              </span>

                              {/* Action Badge */}
                              <span
                                className="inline-flex items-center gap-1 text-[11px] font-medium px-2 py-0.5 rounded-full border"
                                style={{
                                  color: actionConfig.color,
                                  backgroundColor: actionConfig.bg,
                                  borderColor: actionConfig.border,
                                }}
                              >
                                <ActionIcon className="w-3 h-3" />
                                {actionConfig.label}
                              </span>

                              {/* File Type Badge */}
                              <span
                                className="text-[10px] font-medium px-1.5 py-0.5 rounded"
                                style={{
                                  color: fileTypeConfig.color,
                                  backgroundColor: fileTypeConfig.bg,
                                }}
                              >
                                {fileTypeConfig.label}
                              </span>
                            </div>

                            {/* File Name & Path */}
                            <div className="mt-1 flex items-center flex-wrap gap-2">
                              <span className="text-xs font-semibold text-sky-400 group-hover:underline">
                                {act.fileName}
                              </span>
                              {act.folderPath && (
                                <span className="text-[11px] text-secondary/50 truncate max-w-xs">
                                  {act.folderPath}
                                </span>
                              )}
                            </div>

                            {/* Project & Workspace & Timestamp */}
                            <div className="mt-2 flex items-center flex-wrap gap-3 text-[11px] text-secondary/60">
                              <span className="flex items-center gap-1">
                                <FolderGit2 className="w-3 h-3 text-secondary/40" />
                                {act.projectName}
                              </span>
                              {act.workspace && act.workspace !== act.projectName && (
                                <span className="flex items-center gap-1">
                                  <Layers className="w-3 h-3 text-secondary/40" />
                                  {act.workspace}
                                </span>
                              )}
                              <span className="flex items-center gap-1 text-secondary/50">
                                <Clock className="w-3 h-3" />
                                {formatRelativeTime(act.timestamp)} • {formatExactTime(act.timestamp)}
                              </span>

                              {(act.linesAdded || act.linesRemoved) && (
                                <span className="flex items-center gap-1 text-[10px]">
                                  {act.linesAdded && (
                                    <span className="text-emerald-400 font-medium">+{act.linesAdded}</span>
                                  )}
                                  {act.linesRemoved && (
                                    <span className="text-rose-400 font-medium">-{act.linesRemoved}</span>
                                  )}
                                </span>
                              )}
                            </div>
                          </div>

                          {/* Action Arrow */}
                          <div className="opacity-0 group-hover:opacity-100 transition-opacity self-center text-secondary/40">
                            <ChevronRight className="w-4 h-4" />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Bottom View All Link */}
          {activities.length > 0 && (
            <div className="text-center pt-2">
              <button
                onClick={handleOpenViewAllModal}
                className="px-4 py-2 rounded-lg border border-border bg-[var(--vsc-sideBar-background)] hover:bg-btn-hover/30 text-xs font-medium text-primary transition-all inline-flex items-center gap-1.5"
              >
                <span>View Full Activity Stream ({totalActivitiesCount} events)</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>
      ) : activeViewTab === 'files' ? (
        /* ================= VIEW 2: FILES CHANGED ================= */
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-primary">
              Files Changed
              <span className="ml-2 text-xs text-secondary/50 font-normal">
                ({filesList.length} files modified by team)
              </span>
            </h2>
          </div>

          {filesList.length === 0 ? (
            /* Empty State */
            <div className="p-12 rounded-xl border border-border/60 bg-[var(--vsc-sideBar-background)] text-center space-y-2">
              <FileCode2 className="w-10 h-10 text-secondary/40 mx-auto mb-1" />
              <div className="text-sm font-semibold text-primary">No files changed yet</div>
              <p className="text-xs text-secondary/60 max-w-sm mx-auto">
                Files modified by your team in the C2X Editor will appear here.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              {filesList.map((file) => {
                const fileTypeConfig = FILE_TYPE_COLORS[file.fileType] || FILE_TYPE_COLORS.other;

                return (
                  <div
                    key={file.filePath || file.fileName}
                    onClick={() => setSelectedFileForHistory(file)}
                    className="group cursor-pointer p-4 rounded-xl border border-border/70 bg-[var(--vsc-sideBar-background)] hover:border-sky-500/40 hover:bg-[var(--vsc-sideBar-background)]/90 transition-all shadow-sm flex flex-col justify-between"
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <div
                            className="p-2 rounded-lg text-xs font-bold"
                            style={{
                              color: fileTypeConfig.color,
                              backgroundColor: fileTypeConfig.bg,
                            }}
                          >
                            <FileCode2 className="w-4 h-4" />
                          </div>
                          <div className="min-w-0">
                            <h3 className="text-xs font-semibold text-primary group-hover:text-sky-400 transition-colors truncate">
                              {file.fileName}
                            </h3>
                            <p className="text-[10px] text-secondary/50 truncate max-w-xs">
                              {file.folderPath || file.filePath}
                            </p>
                          </div>
                        </div>

                        <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-sky-500/10 text-sky-400 border border-sky-500/20">
                          {file.changeCount} changes
                        </span>
                      </div>

                      {/* Project & Last Modified info */}
                      <div className="mt-3 pt-3 border-t border-border/30 flex items-center justify-between text-[11px] text-secondary/60">
                        <div className="flex items-center gap-1.5 truncate">
                          <UserAvatar
                            name={file.lastModifiedBy?.displayName}
                            avatarUrl={file.lastModifiedBy?.avatarUrl}
                            email={file.lastModifiedBy?.email}
                            size={18}
                            showOnlineDot={false}
                          />
                          <span className="truncate">
                            Modified by <strong className="text-primary">{file.lastModifiedBy?.displayName || 'Developer'}</strong>
                          </span>
                        </div>
                        <span className="text-[10px] text-secondary/50 flex-shrink-0">
                          {formatRelativeTime(file.lastModifiedAt)}
                        </span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      ) : (
        /* ================= VIEW 3: TEAM MEMBERS / CONTRIBUTORS ================= */
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-primary">
              Active Contributors
              <span className="ml-2 text-xs text-secondary/50 font-normal">
                ({availableMembers.length} team members)
              </span>
            </h2>
          </div>

          {availableMembers.length === 0 ? (
            /* Empty State */
            <div className="p-12 rounded-xl border border-border/60 bg-[var(--vsc-sideBar-background)] text-center space-y-2">
              <Users className="w-10 h-10 text-secondary/40 mx-auto mb-1" />
              <div className="text-sm font-semibold text-primary">No active contributors yet</div>
              <p className="text-xs text-secondary/60 max-w-sm mx-auto">
                Team members who make file changes in the workspace will appear here.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
              {availableMembers.map((member) => (
                <div
                  key={member.userId}
                  onClick={() => {
                    setSelectedMember(String(member.userId));
                    setActiveViewTab('timeline');
                  }}
                  className="cursor-pointer group p-4 rounded-xl border border-border/70 bg-[var(--vsc-sideBar-background)] hover:border-emerald-500/40 hover:bg-[var(--vsc-sideBar-background)]/90 transition-all shadow-sm flex items-start gap-3.5"
                >
                  <UserAvatar
                    name={member.displayName}
                    email={member.email}
                    avatarUrl={member.avatarUrl}
                    size={44}
                    showOnlineDot={true}
                  />

                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between">
                      <h3 className="text-xs font-bold text-primary truncate group-hover:text-emerald-400 transition-colors">
                        {member.displayName}
                      </h3>
                      <span className="text-[10px] font-bold px-1.5 py-0.2 rounded bg-secondary/10 text-secondary/70">
                        #{member.rank}
                      </span>
                    </div>

                    <p className="text-[10px] text-secondary/50 truncate">{member.email}</p>

                    <div className="mt-2 flex items-center justify-between text-[11px]">
                      <span className="font-semibold text-emerald-400">
                        {member.changeCount} file changes
                      </span>
                      <span className="text-[10px] text-secondary/40">
                        {formatRelativeTime(member.lastActivityAt)}
                      </span>
                    </div>

                    {/* Action pill counts */}
                    {member.actionsCount && (
                      <div className="mt-2 flex items-center flex-wrap gap-1">
                        {Object.entries(member.actionsCount).slice(0, 3).map(([act, cnt]) => (
                          <span
                            key={act}
                            className="text-[9px] px-1.5 py-0.2 rounded-full bg-primary/10 text-primary border border-primary/20 capitalize"
                          >
                            {cnt} {act}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ================= MODAL 1: ACTIVITY DETAILS MODAL ================= */}
      {selectedActivity && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4 animate-fade-in">
          <div className="w-full max-w-lg rounded-xl border border-border bg-[var(--vsc-editor-background,#1e1e1e)] p-6 shadow-2xl space-y-5">
            {/* Header */}
            <div className="flex items-center justify-between border-b border-border/40 pb-4">
              <div className="flex items-center gap-3">
                <UserAvatar
                  name={selectedActivity.displayName}
                  username={selectedActivity.username}
                  email={selectedActivity.email}
                  avatarUrl={selectedActivity.avatarUrl}
                  size={42}
                  showOnlineDot={false}
                />
                <div>
                  <h3 className="text-sm font-bold text-primary">{selectedActivity.displayName}</h3>
                  <p className="text-xs text-secondary/60">{selectedActivity.email}</p>
                </div>
              </div>
              <button
                onClick={() => setSelectedActivity(null)}
                className="p-1 rounded-md text-secondary/60 hover:text-primary hover:bg-btn-hover/30"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Content Details */}
            <div className="space-y-3.5 text-xs">
              <div className="grid grid-cols-2 gap-3 p-3 rounded-lg bg-[var(--vsc-sideBar-background)] border border-border">
                <div>
                  <span className="text-[10px] text-secondary/50 uppercase tracking-wider">Action</span>
                  <div className="mt-0.5 font-semibold capitalize text-primary">
                    {selectedActivity.action}
                  </div>
                </div>
                <div>
                  <span className="text-[10px] text-secondary/50 uppercase tracking-wider">Timestamp</span>
                  <div className="mt-0.5 font-medium text-primary">
                    {formatExactTime(selectedActivity.timestamp)}
                  </div>
                </div>
                <div>
                  <span className="text-[10px] text-secondary/50 uppercase tracking-wider">Project</span>
                  <div className="mt-0.5 font-medium text-primary truncate">
                    {selectedActivity.projectName}
                  </div>
                </div>
                <div>
                  <span className="text-[10px] text-secondary/50 uppercase tracking-wider">Workspace</span>
                  <div className="mt-0.5 font-medium text-primary truncate">
                    {selectedActivity.workspace}
                  </div>
                </div>
              </div>

              {/* File Info */}
              <div className="p-3 rounded-lg bg-[var(--vsc-sideBar-background)] border border-border space-y-1">
                <span className="text-[10px] text-secondary/50 uppercase tracking-wider">File</span>
                <div className="font-semibold text-sky-400 text-sm break-all">
                  {selectedActivity.fileName}
                </div>
                <div className="text-[11px] text-secondary/60 font-mono break-all">
                  {selectedActivity.filePath}
                </div>
              </div>

              {/* Change Metrics */}
              {(selectedActivity.linesAdded || selectedActivity.linesRemoved || selectedActivity.linesChanged) && (
                <div className="flex items-center gap-3 p-2.5 rounded-lg bg-primary/5 border border-primary/10">
                  <span className="text-[11px] text-secondary/70">Changes Recorded:</span>
                  {selectedActivity.linesAdded && (
                    <span className="text-emerald-400 font-semibold">+{selectedActivity.linesAdded} lines added</span>
                  )}
                  {selectedActivity.linesRemoved && (
                    <span className="text-rose-400 font-semibold">-{selectedActivity.linesRemoved} lines removed</span>
                  )}
                  {selectedActivity.linesChanged && (
                    <span className="text-sky-400 font-semibold">{selectedActivity.linesChanged} total lines</span>
                  )}
                </div>
              )}
            </div>

            {/* Actions */}
            <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-border/40">
              <button
                onClick={() => {
                  handleOpenDiff(selectedActivity);
                  setSelectedActivity(null);
                }}
                className="px-3.5 py-1.5 rounded-lg border border-border bg-[var(--vsc-sideBar-background)] hover:bg-btn-hover/30 text-xs font-medium text-primary flex items-center gap-1.5 transition-all"
              >
                <Eye className="w-3.5 h-3.5 text-secondary" />
                <span>View Changes</span>
              </button>

              <button
                onClick={() => {
                  handleOpenFile(selectedActivity.filePath, selectedActivity.fileName);
                  setSelectedActivity(null);
                }}
                className="px-4 py-1.5 rounded-lg bg-sky-500 hover:bg-sky-600 text-white text-xs font-semibold flex items-center gap-1.5 shadow-md transition-all"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span>Open File in Editor</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ================= MODAL 2: FILE DETAILS & HISTORY MODAL ================= */}
      {selectedFileForHistory && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4 animate-fade-in">
          <div className="w-full max-w-xl rounded-xl border border-border bg-[var(--vsc-editor-background,#1e1e1e)] p-6 shadow-2xl space-y-5 max-h-[85vh] flex flex-col">
            {/* Header */}
            <div className="flex items-start justify-between border-b border-border/40 pb-4 flex-shrink-0">
              <div className="flex items-center gap-3 min-w-0">
                <div className="p-2.5 rounded-lg bg-sky-500/10 text-sky-400 border border-sky-500/20">
                  <FileCode2 className="w-6 h-6" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-sm font-bold text-primary truncate">{selectedFileForHistory.fileName}</h3>
                  <p className="text-[11px] text-secondary/60 font-mono truncate max-w-sm">
                    {selectedFileForHistory.filePath}
                  </p>
                </div>
              </div>
              <button
                onClick={() => setSelectedFileForHistory(null)}
                className="p-1 rounded-md text-secondary/60 hover:text-primary hover:bg-btn-hover/30"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Overview Info */}
            <div className="grid grid-cols-3 gap-2.5 p-3 rounded-lg bg-[var(--vsc-sideBar-background)] border border-border text-xs flex-shrink-0">
              <div>
                <span className="text-[10px] text-secondary/50 uppercase">Total Changes</span>
                <div className="mt-0.5 font-bold text-sky-400">{selectedFileForHistory.changeCount}</div>
              </div>
              <div>
                <span className="text-[10px] text-secondary/50 uppercase">Contributors</span>
                <div className="mt-0.5 font-bold text-primary">
                  {selectedFileForHistory.contributorsCount || selectedFileForHistory.contributors?.length || 1}
                </div>
              </div>
              <div>
                <span className="text-[10px] text-secondary/50 uppercase">Last Modified</span>
                <div className="mt-0.5 font-medium text-primary">
                  {formatRelativeTime(selectedFileForHistory.lastModifiedAt)}
                </div>
              </div>
            </div>

            {/* Change History Stream */}
            <div className="flex-1 overflow-y-auto space-y-3 min-h-0 pr-1">
              <div className="text-[11px] font-bold uppercase tracking-wider text-secondary/70 flex items-center gap-2">
                <History className="w-3.5 h-3.5" />
                <span>File Change History</span>
              </div>

              {selectedFileForHistory.history && selectedFileForHistory.history.length > 0 ? (
                <div className="space-y-2 relative before:absolute before:left-3 before:top-2 before:bottom-2 before:w-0.5 before:bg-border/60">
                  {selectedFileForHistory.history.map((h, index) => {
                    const actionConfig = ACTION_CONFIG[h.action] || {
                      label: h.action,
                      color: '#94a3b8',
                      bg: 'rgba(148, 163, 184, 0.12)',
                      border: 'rgba(148, 163, 184, 0.3)',
                      icon: FileCode2,
                    };
                    const ActionIcon = actionConfig.icon;

                    return (
                      <div
                        key={h.id || index}
                        className="relative pl-7 p-2.5 rounded-lg bg-[var(--vsc-sideBar-background)]/70 border border-border/50 flex items-center justify-between text-xs"
                      >
                        <div
                          className="absolute left-1.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 rounded-full flex items-center justify-center"
                          style={{ backgroundColor: actionConfig.color }}
                        >
                          <div className="w-1.5 h-1.5 rounded-full bg-white" />
                        </div>

                        <div className="flex items-center gap-2">
                          <UserAvatar
                            name={h.displayName}
                            avatarUrl={h.avatarUrl}
                            size={20}
                            showOnlineDot={false}
                          />
                          <span className="font-semibold text-primary">{h.displayName}</span>
                          <span
                            className="px-1.5 py-0.2 rounded text-[10px] font-medium"
                            style={{
                              color: actionConfig.color,
                              backgroundColor: actionConfig.bg,
                            }}
                          >
                            {h.action}
                          </span>
                        </div>

                        <span className="text-[10px] text-secondary/50">
                          {formatExactTime(h.timestamp)}
                        </span>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="p-4 rounded-lg bg-[var(--vsc-sideBar-background)] text-center text-xs text-secondary/60">
                  No detailed history recorded for this file.
                </div>
              )}
            </div>

            {/* Actions */}
            <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-border/40 flex-shrink-0">
              <button
                onClick={() => {
                  handleOpenDiff(selectedFileForHistory);
                  setSelectedFileForHistory(null);
                }}
                className="px-3.5 py-1.5 rounded-lg border border-border bg-[var(--vsc-sideBar-background)] hover:bg-btn-hover/30 text-xs font-medium text-primary flex items-center gap-1.5 transition-all"
              >
                <Eye className="w-3.5 h-3.5 text-secondary" />
                <span>View Changes</span>
              </button>

              <button
                onClick={() => {
                  handleOpenFile(selectedFileForHistory.filePath, selectedFileForHistory.fileName);
                  setSelectedFileForHistory(null);
                }}
                className="px-4 py-1.5 rounded-lg bg-sky-500 hover:bg-sky-600 text-white text-xs font-semibold flex items-center gap-1.5 shadow-md transition-all"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span>Open File in Editor</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ================= MODAL 3: VIEW ALL ACTIVITY HISTORY MODAL ================= */}
      {isViewAllOpen && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4 animate-fade-in">
          <div className="w-full max-w-3xl rounded-xl border border-border bg-[var(--vsc-editor-background,#1e1e1e)] p-6 shadow-2xl space-y-5 max-h-[90vh] flex flex-col">
            {/* Header */}
            <div className="flex items-center justify-between border-b border-border/40 pb-4 flex-shrink-0">
              <div>
                <h3 className="text-base font-bold text-primary flex items-center gap-2">
                  <span>Complete Team Activity Stream</span>
                  <span className="text-xs font-normal text-secondary/60">
                    ({viewAllTotal} total events)
                  </span>
                </h3>
                <p className="text-xs text-secondary/60 mt-0.5">
                  Chronological record of all team members and file modifications
                </p>
              </div>
              <button
                onClick={() => setIsViewAllOpen(false)}
                className="p-1 rounded-md text-secondary/60 hover:text-primary hover:bg-btn-hover/30"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Paginated List */}
            <div className="flex-1 overflow-y-auto space-y-2.5 min-h-0 pr-1">
              {viewAllLoading ? (
                <div className="p-8 text-center text-xs text-secondary/60 animate-pulse">
                  Loading activity page...
                </div>
              ) : viewAllActivities.length === 0 ? (
                <div className="p-8 text-center text-xs text-secondary/60">
                  No matching activities found for current filters.
                </div>
              ) : (
                viewAllActivities.map((act) => {
                  const actionConfig = ACTION_CONFIG[act.action] || {
                    label: act.action,
                    color: '#94a3b8',
                    bg: 'rgba(148, 163, 184, 0.12)',
                    border: 'rgba(148, 163, 184, 0.3)',
                    icon: FileCode2,
                  };
                  const ActionIcon = actionConfig.icon;

                  return (
                    <div
                      key={act.id}
                      onClick={() => {
                        setSelectedActivity(act);
                      }}
                      className="cursor-pointer p-3.5 rounded-lg border border-border/60 bg-[var(--vsc-sideBar-background)] hover:border-primary/40 hover:bg-[var(--vsc-sideBar-background)]/90 transition-all flex items-center justify-between gap-3 text-xs"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <UserAvatar
                          name={act.displayName}
                          username={act.username}
                          email={act.email}
                          avatarUrl={act.avatarUrl}
                          size={32}
                          showOnlineDot={false}
                        />
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="font-semibold text-primary">{act.displayName}</span>
                            <span
                              className="px-1.5 py-0.2 rounded text-[10px] font-medium"
                              style={{
                                color: actionConfig.color,
                                backgroundColor: actionConfig.bg,
                              }}
                            >
                              {act.action}
                            </span>
                          </div>
                          <div className="text-sky-400 font-medium truncate mt-0.5">
                            {act.fileName}
                          </div>
                        </div>
                      </div>

                      <div className="text-right flex-shrink-0 text-[10px] text-secondary/60">
                        <div>{formatRelativeTime(act.timestamp)}</div>
                        <div className="text-secondary/40">{formatExactTime(act.timestamp)}</div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            {/* Pagination Controls */}
            <div className="flex items-center justify-between pt-3 border-t border-border/40 flex-shrink-0 text-xs">
              <span className="text-secondary/60 text-[11px]">
                Page {viewAllPage + 1} of {Math.max(1, viewAllTotalPages)}
              </span>

              <div className="flex items-center gap-2">
                <button
                  onClick={() => loadViewAllActivities(Math.max(0, viewAllPage - 1))}
                  disabled={viewAllPage === 0 || viewAllLoading}
                  className="px-3 py-1.5 rounded-md border border-border bg-[var(--vsc-sideBar-background)] disabled:opacity-40 hover:bg-btn-hover/30 text-primary flex items-center gap-1"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                  <span>Previous</span>
                </button>
                <button
                  onClick={() => loadViewAllActivities(viewAllPage + 1)}
                  disabled={viewAllPage >= viewAllTotalPages - 1 || viewAllLoading}
                  className="px-3 py-1.5 rounded-md border border-border bg-[var(--vsc-sideBar-background)] disabled:opacity-40 hover:bg-btn-hover/30 text-primary flex items-center gap-1"
                >
                  <span>Next</span>
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default ActivityPanel;