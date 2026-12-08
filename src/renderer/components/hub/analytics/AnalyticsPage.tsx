// src/renderer/components/hub/analytics/AnalyticsPage.tsx
import React, { useCallback, useEffect, useState, useRef } from 'react';
import {
  RefreshCw,
  Calendar,
  Users,
  UserPlus,
  Activity,
  Clock,
  Zap,
  Percent,
  AlertCircle,
} from 'lucide-react';
import { io, Socket } from 'socket.io-client';
import {
  fetchTeamAnalytics,
  TeamAnalyticsData,
  AnalyticsUser,
  ProjectAnalyticsItem,
} from '../../../services/teamAnalyticsService';
import AnalyticsMetricCard from './AnalyticsMetricCard';
import UsersTimeSeriesChart from './UsersTimeSeriesChart';
import SessionsTimeSeriesChart from './SessionsTimeSeriesChart';
import SourceBreakdownChart from './SourceBreakdownChart';
import CollaborationSection from './CollaborationSection';
import WorldMapAnalytics from './WorldMapAnalytics';
import CountryPerformanceTable from './CountryPerformanceTable';
import ProjectCompletionSection from './ProjectCompletionSection';
import TeamMembersGrid from './TeamMembersGrid';
import TeamFileActivitySection from './TeamFileActivitySection';
import AnalyticsDrilldownModal, { DrilldownData } from './AnalyticsDrilldownModal';

const getRawServerUrl = () => {
  const url = (import.meta.env.VITE_API_URL as string) || 'http://localhost:5000';
  return url.replace(/\/+$/, '').replace(/\/api$/, '');
};

const formatDuration = (seconds: number) => {
  if (!seconds || seconds <= 0) return '00:00';
  const hrs = Math.floor(seconds / 3600);
  const mins = Math.floor((seconds % 3600) / 60);
  const secs = seconds % 60;
  if (hrs > 0) {
    return `${hrs}h ${mins}m`;
  }
  return `${mins}m ${secs}s`;
};

export const AnalyticsPage: React.FC = () => {
  const [days, setDays] = useState<number>(30);
  const [isCustomRange, setIsCustomRange] = useState(false);
  const [customFrom, setCustomFrom] = useState('');
  const [customTo, setCustomTo] = useState('');

  const [data, setData] = useState<TeamAnalyticsData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedChartDate, setSelectedChartDate] = useState<string | null>(null);
  const [selectedEngagementTier, setSelectedEngagementTier] = useState<string | null>(null);
  const [drilldownData, setDrilldownData] = useState<DrilldownData | null>(null);
  const [activityRefreshToken, setActivityRefreshToken] = useState(0);
  const socketRef = useRef<Socket | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      let options: { days?: number; from?: string; to?: string } = { days };
      if (isCustomRange && customFrom && customTo) {
        options = { from: customFrom, to: customTo };
      }
      const result = await fetchTeamAnalytics(options);
      setData(result);
    } catch (err) {
      console.error('Failed to load team analytics:', err);
      setError(err instanceof Error ? err.message : 'Unable to load analytics');
    } finally {
      setLoading(false);
    }
  }, [days, isCustomRange, customFrom, customTo]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // Connect Socket.IO for real-time updates when events or logins occur
  useEffect(() => {
    const socket = io(getRawServerUrl(), {
      transports: ['websocket', 'polling'],
    });
    socketRef.current = socket;

    socket.on('analytics:update', () => {
      setActivityRefreshToken((value) => value + 1);
      loadData();
    });

    return () => {
      socket.disconnect();
    };
  }, [loadData]);

  // 1. KPI Card Drill-down Handlers
  const handleActiveUsersKPIClick = () => {
    if (!data) return;
    const activeUsers = data.members.filter(
      (m) => m.activity_count > 0 || m.session_count > 0
    );
    setDrilldownData({
      type: 'active_users',
      title: 'Active Developers Directory',
      subtitle: `${activeUsers.length} authenticated users with real activity in selected period`,
      users: activeUsers,
    });
  };

  const handleNewUsersKPIClick = () => {
    if (!data) return;
    const fromDate = new Date(data.range.from);
    const toDate = new Date(data.range.to);
    const newUsers = data.members.filter((m) => {
      const created = new Date(m.created_at);
      return created >= fromDate && created <= toDate;
    });
    setDrilldownData({
      type: 'new_users',
      title: 'New User Registrations',
      subtitle: `${newUsers.length} user accounts registered during selected period`,
      users: newUsers,
    });
  };

  const handleSessionsKPIClick = () => {
    if (!data) return;
    setDrilldownData({
      type: 'sessions',
      title: 'Authenticated Session Audit Log',
      subtitle: `${data.metrics.sessions} real session records in selected period`,
      sessions: data.sessionRecords || [],
    });
  };

  const handleAvgDurationKPIClick = () => {
    if (!data) return;
    setDrilldownData({
      type: 'avg_duration',
      title: 'Session Duration Breakdown',
      subtitle: `Average length: ${formatDuration(data.metrics.averageSessionDuration)} calculated from real sessions`,
      sessions: data.sessionRecords || [],
    });
  };

  const handleTeamEventsKPIClick = () => {
    if (!data) return;
    setDrilldownData({
      type: 'events',
      title: 'Team Key Events Audit Log',
      subtitle: `${data.metrics.teamKeyEvents} total collaboration, editor, and task operations`,
      events: data.recentEvents || [],
    });
  };

  const handleEngagedRateKPIClick = () => {
    if (!data) return;
    setDrilldownData({
      type: 'engaged_rate',
      title: 'Engaged Time & Activity Rate',
      subtitle: `${data.metrics.engagedTimeRate}% active engagement rate across sessions`,
      sessions: data.sessionRecords || [],
    });
  };

  // 2. Chart & Section Drill-down Handlers
  const handleDateClick = (date: string) => {
    setSelectedChartDate(date);
    if (!data) return;

    const dateUsers = data.members.filter((m) => {
      const matchLogin = m.last_login_at && m.last_login_at.startsWith(date);
      const matchCreated = m.created_at && m.created_at.startsWith(date);
      return matchLogin || matchCreated || m.activity_count > 0;
    });

    const dateSessions = (data.sessionRecords || []).filter((s) =>
      s.started_at.startsWith(date)
    );

    const dateEvents = (data.recentEvents || []).filter((e) =>
      e.created_at.startsWith(date)
    );

    setDrilldownData({
      type: 'date',
      title: `Analytics for ${new Date(date).toLocaleDateString(undefined, {
        weekday: 'long',
        month: 'long',
        day: 'numeric',
        year: 'numeric',
      })}`,
      subtitle: `${dateUsers.length} Active Users · ${dateSessions.length} Sessions · ${dateEvents.length} Events`,
      users: dateUsers,
      sessions: dateSessions,
      events: dateEvents,
    });
  };

  const handleSourceClick = (source: string) => {
    if (!data) return;
    const matchingEvents = (data.recentEvents || []).filter(
      (e) => (e.source || 'collaboration').toLowerCase() === source.toLowerCase()
    );
    const matchingSessions = (data.sessionRecords || []).filter(
      (s) => (s.source || 'web').toLowerCase() === source.toLowerCase()
    );

    setDrilldownData({
      type: 'source',
      title: `Channel Analytics: ${source.toUpperCase()}`,
      subtitle: `${matchingEvents.length} events · ${matchingSessions.length} sessions logged`,
      events: matchingEvents,
      sessions: matchingSessions,
    });
  };

  const handleCollaborationTypeClick = (type: string) => {
    if (!data) return;
    const matchingActivities = (data.recentEvents || []).filter(
      (a) => a.activity_type.toLowerCase() === type.toLowerCase()
    );

    setDrilldownData({
      type: 'category',
      title: `Collaboration Category: ${type.replace(/_/g, ' ').toUpperCase()}`,
      subtitle: `${matchingActivities.length} recorded events in selected period`,
      events: matchingActivities,
    });
  };

  const handleCountryClick = (country: string) => {
    if (!data) return;
    const countryData = data.locations.find(
      (l) => l.country.toLowerCase() === country.toLowerCase()
    );

    setDrilldownData({
      type: 'country',
      title: `${country} Analytics & Team Activity`,
      subtitle: `${countryData?.activeUsers || 0} Active Users · ${countryData?.sessions || 0} Sessions · ${countryData?.keyEvents || 0} Events`,
      users: countryData?.users || [],
      events: (data.recentEvents || []).filter(
        (e) => (e.country || 'India').toLowerCase() === country.toLowerCase()
      ),
    });
  };

  const handleIndiaCityClick = (city: string) => {
    if (!data) return;
    const cityData = (data.indiaLocations || []).find(
      (l) => l.city.toLowerCase() === city.toLowerCase()
    );

    setDrilldownData({
      type: 'india_city',
      title: `${city} (${cityData?.state || 'India'}) Developer Hub`,
      subtitle: `${cityData?.activeUsers || 0} Active Devs · ${cityData?.keyEvents || 0} Events · ${cityData?.sessions || 0} Sessions`,
      users: cityData?.users || [],
      events: (data.recentEvents || []).filter(
        (e) => (e.city || '').toLowerCase() === city.toLowerCase()
      ),
    });
  };

  const handleTierClick = (tier: string) => {
    if (!data) return;
    const tierUsers = data.members.filter((m) => m.engagement_tier === tier);
    setDrilldownData({
      type: 'tier',
      title: `${tier.replace('_', ' ').toUpperCase()} Member Tier`,
      subtitle: `${tierUsers.length} members in this tier based on sessions and events`,
      users: tierUsers,
    });
  };

  const handleUserClick = (user: AnalyticsUser) => {
    setDrilldownData({
      type: 'user',
      title: user.full_name,
      subtitle: `${user.email} · ${user.city}, ${user.country}`,
      user,
    });
  };

  const handleProjectClick = (project: ProjectAnalyticsItem) => {
    setDrilldownData({
      type: 'project',
      title: project.name,
      subtitle: `${project.language} project · Created by ${project.owner_name}`,
      project,
    });
  };

  return (
    <div className="h-full flex flex-col overflow-hidden select-none">
      {/* Header */}
      <header
        className="flex flex-col sm:flex-row sm:items-center justify-between px-5 py-3 flex-shrink-0 gap-3 border-b"
        style={{
          borderColor: 'var(--vsc-side-bar-border, #3c3c3c)',
          backgroundColor: 'var(--vsc-sideBar-background, #252526)',
        }}
      >
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-sm font-bold text-primary tracking-tight">
              Codebase Analytics
            </h1>
            <span className="text-[10px] px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-400 font-mono font-medium border border-emerald-500/20">
              LIVE DATABASE
            </span>
          </div>
          <div className="text-[11px] text-secondary/60 mt-0.5">
            Real-time analytics from CodeSync authentication, collaboration rooms, and editor activity
          </div>
        </div>

        {/* Date Filter Controls */}
        <div className="flex items-center gap-2 flex-wrap">
          <div className="flex items-center bg-white/5 border border-white/10 rounded-lg p-0.5">
            <button
              onClick={() => {
                setIsCustomRange(false);
                setDays(7);
              }}
              className={`px-2.5 py-1 text-xs rounded-md font-medium transition-all ${
                !isCustomRange && days === 7
                  ? 'bg-sky-500 text-white shadow-[0_0_10px_rgba(56,189,248,0.5)]'
                  : 'text-secondary hover:text-primary'
              }`}
            >
              7 Days
            </button>
            <button
              onClick={() => {
                setIsCustomRange(false);
                setDays(30);
              }}
              className={`px-2.5 py-1 text-xs rounded-md font-medium transition-all ${
                !isCustomRange && days === 30
                  ? 'bg-sky-500 text-white shadow-[0_0_10px_rgba(56,189,248,0.5)]'
                  : 'text-secondary hover:text-primary'
              }`}
            >
              30 Days
            </button>
            <button
              onClick={() => {
                setIsCustomRange(false);
                setDays(90);
              }}
              className={`px-2.5 py-1 text-xs rounded-md font-medium transition-all ${
                !isCustomRange && days === 90
                  ? 'bg-sky-500 text-white shadow-[0_0_10px_rgba(56,189,248,0.5)]'
                  : 'text-secondary hover:text-primary'
              }`}
            >
              90 Days
            </button>
            <button
              onClick={() => setIsCustomRange(true)}
              className={`px-2.5 py-1 text-xs rounded-md font-medium transition-all flex items-center gap-1 ${
                isCustomRange
                  ? 'bg-sky-500 text-white shadow-[0_0_10px_rgba(56,189,248,0.5)]'
                  : 'text-secondary hover:text-primary'
              }`}
            >
              <Calendar size={12} />
              Custom
            </button>
          </div>

          {/* Custom Date Inputs */}
          {isCustomRange && (
            <div className="flex items-center gap-1.5 animate-in fade-in duration-150">
              <input
                type="date"
                value={customFrom}
                onChange={(e) => setCustomFrom(e.target.value)}
                className="bg-white/5 border border-white/10 rounded-md px-2 py-1 text-[11px] text-primary focus:outline-none focus:border-sky-500"
              />
              <span className="text-secondary text-xs">to</span>
              <input
                type="date"
                value={customTo}
                onChange={(e) => setCustomTo(e.target.value)}
                className="bg-white/5 border border-white/10 rounded-md px-2 py-1 text-[11px] text-primary focus:outline-none focus:border-sky-500"
              />
              <button
                onClick={loadData}
                disabled={!customFrom || !customTo}
                className="px-2.5 py-1 bg-sky-600 hover:bg-sky-500 disabled:opacity-40 text-white text-xs rounded-md transition-colors"
              >
                Apply
              </button>
            </div>
          )}

          {/* Refresh Button */}
          <button
            title="Refresh analytics from database"
            onClick={loadData}
            className="p-1.5 rounded-lg border border-white/10 text-secondary hover:text-primary hover:bg-white/5 transition-colors"
          >
            <RefreshCw size={14} className={loading ? 'animate-spin text-sky-400' : ''} />
          </button>
        </div>
      </header>

      {/* Main Content Area */}
      <main className="flex-1 overflow-y-auto p-5 space-y-6">
        {/* Error Notification */}
        {error && (
          <div className="rounded-xl p-4 border border-rose-500/30 bg-rose-500/10 flex items-center justify-between text-xs text-rose-300">
            <div className="flex items-center gap-3">
              <AlertCircle size={18} className="text-rose-400 flex-shrink-0" />
              <div>
                <div className="font-semibold text-rose-200">Unable to load team members.</div>
                <div className="text-[11px] text-rose-300/80 mt-0.5">
                  {error.includes('failed') ? 'Please check your connection and try again.' : `${error}. Please try again.`}
                </div>
              </div>
            </div>
            <button
              onClick={loadData}
              className="px-3.5 py-1.5 rounded-lg bg-rose-500/20 hover:bg-rose-500/30 font-semibold border border-rose-500/40 text-rose-200 transition-colors"
            >
              Try Again
            </button>
          </div>
        )}

        {/* Loading Skeleton */}
        {loading && !data && (
          <div className="space-y-4">
            <div className="flex items-center gap-2 text-xs text-sky-400 font-mono animate-pulse">
              <RefreshCw size={14} className="animate-spin" />
              <span>Loading team members...</span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
              {[...Array(6)].map((_, i) => (
                <div key={i} className="h-24 rounded-xl bg-white/5 animate-pulse" />
              ))}
            </div>
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <div className="h-64 rounded-xl bg-white/5 animate-pulse" />
              <div className="h-64 rounded-xl bg-white/5 animate-pulse" />
            </div>
            <div className="h-64 rounded-xl bg-white/5 animate-pulse" />
          </div>
        )}

        {data && (
          <>
            {/* 1. Top 6 Clickable Metric KPI Cards */}
            <section className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
              {/* 1. Active Users */}
              <AnalyticsMetricCard
                title="Active Users"
                value={data.metrics.activeUsers}
                trend={data.metrics.activeUsersTrend}
                subtitle="Click to view active users"
                icon={Users}
                color="#38bdf8"
                glowColor="rgba(56, 189, 248, 0.3)"
                onClick={handleActiveUsersKPIClick}
              />

              {/* 2. New Users */}
              <AnalyticsMetricCard
                title="New Users"
                value={data.metrics.newUsers}
                trend={data.metrics.newUsersTrend}
                subtitle="Click to view new users"
                icon={UserPlus}
                color="#4ade80"
                glowColor="rgba(74, 222, 128, 0.3)"
                onClick={handleNewUsersKPIClick}
              />

              {/* 3. Sessions */}
              <AnalyticsMetricCard
                title="Sessions"
                value={data.metrics.sessions}
                trend={data.metrics.sessionsTrend}
                subtitle="Click to view session log"
                icon={Activity}
                color="#fbbf24"
                glowColor="rgba(251, 191, 36, 0.3)"
                onClick={handleSessionsKPIClick}
              />

              {/* 4. Average Session Duration */}
              <AnalyticsMetricCard
                title="Avg Session Duration"
                value={formatDuration(data.metrics.averageSessionDuration)}
                trend={data.metrics.averageSessionDurationTrend}
                subtitle="Click to view duration breakdown"
                icon={Clock}
                color="#fb7185"
                glowColor="rgba(251, 113, 133, 0.3)"
                onClick={handleAvgDurationKPIClick}
              />

              {/* 5. Team Key Events */}
              <AnalyticsMetricCard
                title="Team Key Events"
                value={data.metrics.teamKeyEvents}
                trend={data.metrics.teamKeyEventsTrend}
                subtitle="Click to view audit log"
                icon={Zap}
                color="#a855f7"
                glowColor="rgba(168, 85, 247, 0.3)"
                onClick={handleTeamEventsKPIClick}
              />

              {/* 6. Team Engaged Time Rate */}
              <AnalyticsMetricCard
                title="Engaged Time Rate"
                value={`${data.metrics.engagedTimeRate}%`}
                trend={data.metrics.engagedTimeRateTrend}
                subtitle="Click to view engagement data"
                icon={Percent}
                color="#06b6d4"
                glowColor="rgba(6, 182, 212, 0.3)"
                onClick={handleEngagedRateKPIClick}
              />
            </section>

            {/* 2. Time Series Charts: Users & Sessions */}
            <section className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <div
                className="rounded-xl p-4 border"
                style={{
                  backgroundColor: 'var(--vsc-sideBar-background, #252526)',
                  borderColor: 'var(--vsc-side-bar-border, #3c3c3c)',
                }}
              >
                <UsersTimeSeriesChart
                  data={data.daily.users}
                  selectedDate={selectedChartDate}
                  onSelectDate={handleDateClick}
                />
              </div>

              <div
                className="rounded-xl p-4 border"
                style={{
                  backgroundColor: 'var(--vsc-sideBar-background, #252526)',
                  borderColor: 'var(--vsc-side-bar-border, #3c3c3c)',
                }}
              >
                <SessionsTimeSeriesChart
                  data={data.daily.sessions}
                  selectedDate={selectedChartDate}
                  onSelectDate={handleDateClick}
                />
              </div>
            </section>

            {/* 3. Channels / Source Activity Breakdown */}
            {data.sources && (
              <section>
                <SourceBreakdownChart
                  activeUsersBySource={data.sources.activeUsers}
                  keyEventsBySource={data.sources.sessions}
                  onSelectSource={handleSourceClick}
                />
              </section>
            )}

            {/* 4. Team Collaboration Visualizations (Pie, Activity Timeline, Engagement Tiers) */}
            <section>
              <CollaborationSection
                collaboration={data.collaboration}
                activity={data.activity}
                engagement={data.engagement}
                onSelectType={handleCollaborationTypeClick}
                onSelectDate={handleDateClick}
                onSelectEngagement={handleTierClick}
              />
            </section>

            {/* 5. Team Activities / File Activity Module (Real Authenticated Team File Changes) */}
            <section>
              <TeamFileActivitySection
                members={data.members}
                initialDays={days}
                refreshToken={activityRefreshToken}
                onRefresh={loadData}
              />
            </section>

            {/* 6. Team Overview & Members Directory */}
            <section>
              <TeamMembersGrid
                overview={data.teamOverview}
                members={data.members}
                selectedEngagementTier={selectedEngagementTier}
                onSelectMember={handleUserClick}
                onClearFilter={() => setSelectedEngagementTier(null)}
              />
            </section>

            {/* 6. Active Users by Country / State (Interactive National India Map & International World Map) */}
            <section className="space-y-4">
              <div className="grid grid-cols-1 gap-4">
                <div
                  className="rounded-xl p-4 border"
                  style={{
                    backgroundColor: 'var(--vsc-sideBar-background, #252526)',
                    borderColor: 'var(--vsc-side-bar-border, #3c3c3c)',
                  }}
                >
                  <WorldMapAnalytics
                    locations={data.locations}
                    indiaLocations={data.indiaLocations}
                    onSelectCountry={handleCountryClick}
                    onSelectIndiaCity={handleIndiaCityClick}
                  />
                </div>
              </div>

              {/* Country Performance Table */}
              <CountryPerformanceTable
                locations={data.locations}
                onSelectCountry={handleCountryClick}
              />
            </section>

            {/* 7. Project Completion Duration Section */}
            <section>
              <ProjectCompletionSection
                metrics={data.projects.metrics}
                projects={data.projects.list}
                onSelectProject={handleProjectClick}
              />
            </section>
          </>
        )}
      </main>

      {/* Drill-down Interactive Modal */}
      <AnalyticsDrilldownModal
        data={drilldownData}
        onClose={() => setDrilldownData(null)}
      />
    </div>
  );
};

export default AnalyticsPage;