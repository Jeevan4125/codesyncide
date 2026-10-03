// src/renderer/components/hub/analytics/AnalyticsDrilldownModal.tsx
import React, { useState } from 'react';
import {
  X,
  Calendar,
  User,
  Globe,
  FolderGit2,
  Activity,
  Clock,
  Zap,
  Percent,
  Layers,
  MapPin,
  CheckCircle2,
  FileCode,
  Search,
} from 'lucide-react';
import {
  AnalyticsUser,
  ProjectAnalyticsItem,
  SessionRecord,
  AuditEvent,
} from '../../../services/teamAnalyticsService';
import { UserAvatar, getRealDisplayName } from './UserAvatar';
import { formatUserLocation, getUserCountryCode } from './TeamMembersGrid';

export interface DrilldownData {
  type:
    | 'active_users'
    | 'new_users'
    | 'sessions'
    | 'avg_duration'
    | 'events'
    | 'engaged_rate'
    | 'date'
    | 'category'
    | 'source'
    | 'country'
    | 'india_city'
    | 'tier'
    | 'user'
    | 'project';
  title: string;
  subtitle?: string;
  items?: any[];
  sessions?: SessionRecord[];
  events?: AuditEvent[];
  users?: AnalyticsUser[];
  user?: AnalyticsUser;
  project?: ProjectAnalyticsItem;
  extraStats?: Record<string, any>;
}

interface AnalyticsDrilldownModalProps {
  data: DrilldownData | null;
  onClose: () => void;
}

const formatDuration = (seconds: number) => {
  if (!seconds || seconds <= 0) return '00:00';
  const hrs = Math.floor(seconds / 3600);
  const mins = Math.floor((seconds % 3600) / 60);
  const secs = Math.floor(seconds % 60);
  if (hrs > 0) {
    return `${hrs}h ${mins}m ${secs}s`;
  }
  if (mins > 0) {
    return `${mins}m ${secs}s`;
  }
  return `${secs}s`;
};

export const AnalyticsDrilldownModal: React.FC<AnalyticsDrilldownModalProps> = ({
  data,
  onClose,
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [activeSubTab, setActiveSubTab] = useState<'all' | 'users' | 'sessions' | 'events'>('all');

  if (!data) return null;

  const renderIcon = () => {
    switch (data.type) {
      case 'active_users':
      case 'new_users':
      case 'tier':
      case 'user':
        return <User size={18} className="text-sky-400" />;
      case 'sessions':
      case 'avg_duration':
        return <Clock size={18} className="text-amber-400" />;
      case 'events':
      case 'category':
      case 'source':
        return <Zap size={18} className="text-purple-400" />;
      case 'engaged_rate':
        return <Percent size={18} className="text-cyan-400" />;
      case 'date':
        return <Calendar size={18} className="text-emerald-400" />;
      case 'country':
      case 'india_city':
        return <MapPin size={18} className="text-emerald-400" />;
      case 'project':
        return <FolderGit2 size={18} className="text-sky-400" />;
      default:
        return <Activity size={18} className="text-sky-400" />;
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-black/75 backdrop-blur-md animate-in fade-in duration-200">
      <div
        className="relative w-full max-w-4xl max-h-[88vh] rounded-2xl border shadow-2xl flex flex-col overflow-hidden animate-in zoom-in-95 duration-200"
        style={{
          backgroundColor: 'var(--vsc-sideBar-background, #252526)',
          borderColor: 'var(--vsc-side-bar-border, #454545)',
          boxShadow: '0 25px 60px rgba(0,0,0,0.8), 0 0 25px rgba(56, 189, 248, 0.25)',
        }}
      >
        {/* Modal Header */}
        <div
          className="flex items-center justify-between px-5 py-4 border-b flex-shrink-0"
          style={{
            backgroundColor: 'var(--vsc-title-bar-active-background, #2d2d30)',
            borderColor: 'var(--vsc-side-bar-border, #3c3c3c)',
          }}
        >
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-lg bg-white/5 border border-white/10">
              {renderIcon()}
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-sm font-bold text-primary tracking-tight">
                  {data.title}
                </h3>
                <span className="text-[10px] px-2 py-0.5 rounded-full bg-sky-500/10 text-sky-400 font-mono font-medium">
                  VERIFIED DB DATA
                </span>
              </div>
              {data.subtitle && (
                <p className="text-[11px] text-secondary/70 mt-0.5">{data.subtitle}</p>
              )}
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-secondary hover:text-primary hover:bg-white/10 transition-colors"
          >
            <X size={18} />
          </button>
        </div>

        {/* Modal Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {/* User Single View */}
          {data.type === 'user' && data.user && (
            <div className="space-y-4">
              <div className="flex items-center gap-4 p-4 rounded-xl bg-white/5 border border-white/10">
                <UserAvatar
                  avatarUrl={data.user.avatar_url}
                  name={getRealDisplayName(data.user)}
                  email={data.user.email}
                  username={data.user.username}
                  size="xl"
                  showOnlineDot={true}
                  isOnline={Boolean(data.user.is_online)}
                />
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="text-base font-bold text-primary truncate">
                      {getRealDisplayName(data.user)}
                    </span>
                    <span className={`text-[10px] px-2 py-0.5 rounded-full font-semibold ${
                      data.user.is_online ? 'bg-emerald-500/20 text-emerald-400' : 'bg-white/10 text-secondary'
                    }`}>
                      {data.user.status || (data.user.is_online ? 'Active' : 'Offline')}
                    </span>
                  </div>
                  <div className="text-xs text-secondary">{data.user.email}</div>
                  <div className="text-[11px] text-sky-400 mt-1 flex items-center gap-1.5">
                    <MapPin size={12} />
                    {formatUserLocation(data.user.country, data.user.city)}
                    {getUserCountryCode(data.user.country_code, data.user.country) && (
                      <span className="text-[10px] font-mono font-bold text-secondary">
                        ({getUserCountryCode(data.user.country_code, data.user.country)})
                      </span>
                    )}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-center">
                <div className="p-3 rounded-lg bg-white/5 border border-white/5">
                  <div className="text-[10px] uppercase font-semibold text-secondary">Events Logged</div>
                  <div className="text-xl font-bold text-sky-400 font-mono mt-0.5">
                    {data.user.activity_count}
                  </div>
                </div>
                <div className="p-3 rounded-lg bg-white/5 border border-white/5">
                  <div className="text-[10px] uppercase font-semibold text-secondary">Sessions</div>
                  <div className="text-xl font-bold text-emerald-400 font-mono mt-0.5">
                    {data.user.session_count}
                  </div>
                </div>
                <div className="p-3 rounded-lg bg-white/5 border border-white/5">
                  <div className="text-[10px] uppercase font-semibold text-secondary">Tracked Time</div>
                  <div className="text-xl font-bold text-amber-400 font-mono mt-0.5">
                    {formatDuration(data.user.total_duration_seconds)}
                  </div>
                </div>
                <div className="p-3 rounded-lg bg-white/5 border border-white/5">
                  <div className="text-[10px] uppercase font-semibold text-secondary">Status</div>
                  <div className="text-sm font-bold text-purple-400 uppercase mt-1">
                    {data.user.status || (data.user.is_online ? 'Active' : 'Offline')}
                  </div>
                </div>
              </div>

              <div className="text-xs text-secondary/80 p-3.5 rounded-lg bg-white/5 border border-white/5 space-y-1.5">
                <div>Registration Date: <span className="text-primary font-medium">{new Date(data.user.created_at).toLocaleString()}</span></div>
                {data.user.last_login_at && (
                  <div>Last Login: <span className="text-primary font-medium">{new Date(data.user.last_login_at).toLocaleString()}</span></div>
                )}
                {data.user.latest_activity_type && (
                  <div>Latest Action: <span className="text-sky-400 font-medium uppercase">{data.user.latest_activity_type.replace(/_/g, ' ')}</span></div>
                )}
              </div>
            </div>
          )}

          {/* Project Single View */}
          {data.type === 'project' && data.project && (
            <div className="space-y-4">
              <div className="p-4 rounded-xl bg-white/5 border border-white/10 space-y-3">
                <div className="flex justify-between items-start">
                  <div>
                    <h4 className="text-base font-bold text-primary">{data.project.name}</h4>
                    <span className="text-xs text-secondary font-mono">Project ID: {data.project.id}</span>
                  </div>
                  <span className={`px-2.5 py-1 rounded-full text-xs font-semibold ${
                    data.project.status === 'completed'
                      ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20'
                      : 'bg-amber-500/10 text-amber-400 border border-amber-500/20'
                  }`}>
                    {data.project.status === 'completed' ? 'Completed' : 'In Progress'}
                  </span>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-3 border-t border-white/10 text-xs">
                  <div>
                    <span className="text-secondary block text-[10px]">Owner</span>
                    <span className="text-primary font-semibold">{data.project.owner_name}</span>
                  </div>
                  <div>
                    <span className="text-secondary block text-[10px]">Language</span>
                    <span className="text-sky-400 font-mono font-semibold">{data.project.language}</span>
                  </div>
                  <div>
                    <span className="text-secondary block text-[10px]">Work Duration</span>
                    <span className="text-emerald-400 font-bold font-mono">
                      {data.project.durationDays} days ({data.project.durationHours}h)
                    </span>
                  </div>
                  <div>
                    <span className="text-secondary block text-[10px]">Created Date</span>
                    <span className="text-primary">
                      {new Date(data.project.created_at).toLocaleDateString()}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Sessions List View (for Sessions card, Avg duration card, Engaged rate card) */}
          {(data.sessions || data.type === 'sessions' || data.type === 'avg_duration' || data.type === 'engaged_rate') && (
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <div className="text-[11px] font-semibold text-secondary uppercase tracking-wider">
                  Session Records ({data.sessions?.length || data.items?.length || 0})
                </div>
                <div className="text-[10px] text-secondary font-mono">
                  Real authentication & activity logs
                </div>
              </div>

              <div className="overflow-x-auto rounded-xl border border-white/10">
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="bg-white/5 border-b border-white/10 text-[10px] uppercase font-semibold text-secondary">
                      <th className="py-2.5 px-3">User</th>
                      <th className="py-2.5 px-3">Session Start</th>
                      <th className="py-2.5 px-3">Session End</th>
                      <th className="py-2.5 px-3">Duration</th>
                      <th className="py-2.5 px-3">Activities</th>
                      <th className="py-2.5 px-3">Channel</th>
                      <th className="py-2.5 px-3">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/5">
                    {(data.sessions || data.items || []).map((s: any, idx: number) => {
                      const isAct = s.is_active || (!s.ended_at && (Date.now() - new Date(s.last_activity_at || s.started_at).getTime()) < 1800000);

                      return (
                        <tr key={s.id || idx} className="hover:bg-white/5 transition-colors">
                          <td className="py-2.5 px-3">
                            <div className="flex items-center gap-2">
                              <UserAvatar
                                avatarUrl={s.avatar_url}
                                name={s.full_name}
                                email={s.email}
                                size="sm"
                              />
                              <div>
                                <div className="font-semibold text-primary truncate max-w-[120px]">{s.full_name || 'Developer'}</div>
                                <div className="text-[10px] text-secondary truncate max-w-[120px]">{s.email || ''}</div>
                              </div>
                            </div>
                          </td>
                          <td className="py-2.5 px-3 font-mono text-[11px] text-secondary">
                            {new Date(s.started_at).toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}
                          </td>
                          <td className="py-2.5 px-3 font-mono text-[11px] text-secondary">
                            {s.ended_at ? new Date(s.ended_at).toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }) : (
                              <span className="text-emerald-400 font-semibold">Active</span>
                            )}
                          </td>
                          <td className="py-2.5 px-3 font-mono text-primary font-semibold">
                            {formatDuration(s.duration_seconds || 0)}
                          </td>
                          <td className="py-2.5 px-3 font-mono text-sky-400 font-bold">
                            {s.activity_count || 0}
                          </td>
                          <td className="py-2.5 px-3">
                            <span className="px-2 py-0.5 rounded bg-white/5 text-[10px] text-secondary font-mono uppercase">
                              {s.source || 'web'}
                            </span>
                          </td>
                          <td className="py-2.5 px-3">
                            <span className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                              isAct
                                ? 'bg-emerald-500/20 text-emerald-400'
                                : 'bg-white/5 text-secondary'
                            }`}>
                              {isAct ? 'Active' : 'Ended'}
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Events Audit Log View (for Team Key Events card, channel click, collaboration click) */}
          {(data.events || data.type === 'events' || data.type === 'category') && (
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <div className="text-[11px] font-semibold text-secondary uppercase tracking-wider">
                  Event Audit Log ({data.events?.length || data.items?.length || 0})
                </div>
                <div className="text-[10px] text-secondary font-mono">
                  Timestamped collaboration & file records
                </div>
              </div>

              <div className="space-y-2 max-h-[420px] overflow-y-auto pr-1">
                {(data.events || data.items || []).map((ev: any, idx: number) => (
                  <div
                    key={ev.id || idx}
                    className="p-3 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs transition-colors hover:bg-white/5"
                    style={{
                      backgroundColor: 'var(--vsc-editor-background, #1e1e1e)',
                      borderColor: 'var(--vsc-side-bar-border, #3c3c3c)',
                    }}
                  >
                    <div className="flex items-center gap-3">
                      <UserAvatar
                        avatarUrl={ev.avatar_url}
                        name={ev.full_name || ev.username}
                        email={ev.email}
                        size="sm"
                      />
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-sky-400 uppercase tracking-wide text-[11px]">
                            {ev.activity_type?.replace(/_/g, ' ')}
                          </span>
                          <span className="px-1.5 py-0.2 rounded bg-white/5 text-[9px] text-secondary font-mono uppercase">
                            {ev.source || 'collaboration'}
                          </span>
                        </div>
                        <div className="text-secondary text-[11px] mt-0.5">
                          By <span className="text-primary font-semibold">{ev.full_name || ev.username || 'Developer'}</span>
                          {ev.project_name && <span> in <span className="text-primary">{ev.project_name}</span></span>}
                          {ev.city && <span> ({formatUserLocation(ev.country, ev.city)})</span>}
                        </div>
                        {ev.details && (
                          <div className="text-[10px] text-secondary/60 font-mono mt-1 bg-black/30 p-1 rounded max-w-lg truncate">
                            {typeof ev.details === 'object' ? JSON.stringify(ev.details) : String(ev.details)}
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="text-right font-mono text-[11px] text-secondary flex-shrink-0">
                      {new Date(ev.created_at).toLocaleString([], {
                        month: 'short',
                        day: 'numeric',
                        hour: '2-digit',
                        minute: '2-digit',
                        second: '2-digit',
                      })}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Users List View (for Active Users card, New Users card, Tier click, Location click) */}
          {(data.users || data.type === 'active_users' || data.type === 'new_users' || data.type === 'tier' || data.type === 'country' || data.type === 'india_city') && (
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <div className="text-[11px] font-semibold text-secondary uppercase tracking-wider">
                  Users Directory ({data.users?.length || data.items?.length || 0})
                </div>
                <div className="text-[10px] text-secondary font-mono">
                  Real registered CodeSync users
                </div>
              </div>

              {(!data.users || data.users.length === 0) ? (
                <div className="py-8 text-center text-xs text-secondary/50 border border-dashed border-white/10 rounded-xl">
                  No users found for this category.
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-h-[420px] overflow-y-auto pr-1">
                  {data.users.map((u: any, idx: number) => {
                    const dName = getRealDisplayName(u);
                    const locStr = formatUserLocation(u.country, u.city);
                    const cCode = getUserCountryCode(u.country_code, u.country);

                    return (
                      <div
                        key={u.id || idx}
                        className="p-3 rounded-xl border flex items-center justify-between gap-3 text-xs transition-colors hover:bg-white/5"
                        style={{
                          backgroundColor: 'var(--vsc-editor-background, #1e1e1e)',
                          borderColor: 'var(--vsc-side-bar-border, #3c3c3c)',
                        }}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <UserAvatar
                            avatarUrl={u.avatar_url}
                            name={dName}
                            email={u.email}
                            username={u.username}
                            size="md"
                            showOnlineDot={true}
                            isOnline={Boolean(u.is_online)}
                          />
                          <div className="min-w-0">
                            <div className="font-bold text-primary truncate flex items-center gap-1.5">
                              <span>{dName}</span>
                              {cCode && (
                                <span className="text-[9px] font-mono px-1 py-0.2 rounded bg-white/5 text-sky-400">
                                  {cCode}
                                </span>
                              )}
                            </div>
                            <div className="text-[10px] text-secondary truncate">{u.email}</div>
                            <div className="text-[10px] text-sky-400 mt-0.5 flex items-center gap-1 truncate">
                              <MapPin size={10} />
                              {locStr}
                            </div>
                          </div>
                        </div>

                        <div className="text-right font-mono text-[10px] text-secondary flex-shrink-0 space-y-0.5">
                          <div className="text-sky-400 font-bold">{u.activity_count || 0} events</div>
                          <div>{u.session_count || 0} sessions</div>
                          {u.created_at && (
                            <div className="text-secondary/60">
                              Joined {new Date(u.created_at).toLocaleDateString([], { month: 'short', day: 'numeric' })}
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Modal Footer */}
        <div
          className="flex items-center justify-between px-5 py-3 border-t flex-shrink-0"
          style={{
            backgroundColor: 'var(--vsc-title-bar-active-background, #2d2d30)',
            borderColor: 'var(--vsc-side-bar-border, #3c3c3c)',
          }}
        >
          <span className="text-[11px] text-secondary/60">
            CodeSync Real-Time Analytics Audit View
          </span>
          <button
            onClick={onClose}
            className="px-4 py-1.5 rounded-lg text-xs font-semibold text-primary border border-white/10 hover:bg-white/10 transition-colors"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};

export default AnalyticsDrilldownModal;
