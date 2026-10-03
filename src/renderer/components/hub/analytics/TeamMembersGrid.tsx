// src/renderer/components/hub/analytics/TeamMembersGrid.tsx
import React, { useState } from 'react';
import { Users, UserX } from 'lucide-react';
import { AnalyticsUser } from '../../../services/teamAnalyticsService';
import { UserAvatar, getRealDisplayName } from './UserAvatar';

interface TeamMembersGridProps {
  overview: {
    teamName: string;
    activeUsers: number;
    totalMembers: number;
    activeRooms: number;
    totalRooms: number;
    projectRate: string;
  };
  members: AnalyticsUser[];
  selectedEngagementTier?: string | null;
  onSelectMember?: (member: AnalyticsUser) => void;
  onClearFilter?: () => void;
}

const STATUS_CONFIG: Record<string, { label: string; color: string; bg: string; border: string }> = {
  Active: { label: 'Active', color: '#4ade80', bg: 'rgba(74, 222, 128, 0.12)', border: 'rgba(74, 222, 128, 0.25)' },
  Idle: { label: 'Idle', color: '#fbbf24', bg: 'rgba(251, 191, 36, 0.12)', border: 'rgba(251, 191, 36, 0.25)' },
  Offline: { label: 'Offline', color: '#94a3b8', bg: 'rgba(148, 163, 184, 0.12)', border: 'rgba(148, 163, 184, 0.25)' },
};

/**
 * Format location string:
 * - "city, country" if both available
 * - "country" or "city" if only one available
 * - "Location unavailable" if neither available
 */
export function formatUserLocation(country?: string | null, city?: string | null): string {
  const cleanCity = city?.trim();
  const cleanCountry = country?.trim();
  if (cleanCity && cleanCountry) {
    return `${cleanCity}, ${cleanCountry}`;
  }
  if (cleanCountry) return cleanCountry;
  if (cleanCity) return cleanCity;
  return 'Location unavailable';
}

/**
 * Get country code if country information exists, otherwise null
 */
export function getUserCountryCode(countryCode?: string | null, country?: string | null): string | null {
  if (countryCode && countryCode.trim()) {
    return countryCode.trim().toUpperCase();
  }
  if (country && country.trim()) {
    const c = country.trim().toLowerCase();
    const map: Record<string, string> = {
      india: 'IN',
      'united states': 'US',
      usa: 'US',
      'united kingdom': 'GB',
      uk: 'GB',
      germany: 'DE',
      canada: 'CA',
      france: 'FR',
      japan: 'JP',
      netherlands: 'NL',
      australia: 'AU',
      singapore: 'SG',
      brazil: 'BR',
    };
    return map[c] || (c.length === 2 ? c.toUpperCase() : null);
  }
  return null;
}

export const TeamMembersGrid: React.FC<TeamMembersGridProps> = ({
  overview,
  members,
  selectedEngagementTier,
  onSelectMember,
  onClearFilter,
}) => {
  const [hoveredMemberId, setHoveredMemberId] = useState<number | null>(null);

  const filteredMembers = selectedEngagementTier
    ? members.filter((m) => m.engagement_tier === selectedEngagementTier)
    : members;

  return (
    <div className="space-y-4">
      {/* 1. Team Overview Cards */}
      <div>
        <div className="flex items-center gap-2 mb-2">
          <span className="p-1 rounded bg-sky-500/10 text-sky-400">
            <Users size={16} />
          </span>
          <h2 className="text-sm font-semibold text-primary">Team Overview</h2>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
          {/* Team Name */}
          <div
            className="rounded-xl p-3.5 border"
            style={{
              backgroundColor: 'var(--vsc-sideBar-background, #252526)',
              borderColor: 'var(--vsc-side-bar-border, #3c3c3c)',
            }}
          >
            <div className="text-[10px] uppercase font-semibold text-secondary/70">
              Team
            </div>
            <div className="text-sm font-bold text-primary mt-1 truncate">
              {overview.teamName}
            </div>
            <div className="text-[10px] text-secondary/50 mt-0.5">Core Workspace</div>
          </div>

          {/* Active Users */}
          <div
            className="rounded-xl p-3.5 border"
            style={{
              backgroundColor: 'var(--vsc-sideBar-background, #252526)',
              borderColor: 'var(--vsc-side-bar-border, #3c3c3c)',
            }}
          >
            <div className="text-[10px] uppercase font-semibold text-secondary/70">
              Active Users
            </div>
            <div className="text-xl font-bold text-sky-400 mt-1 font-mono">
              {overview.activeUsers}
            </div>
            <div className="text-[10px] text-secondary/50 mt-0.5">In selected period</div>
          </div>

          {/* Total Members */}
          <div
            className="rounded-xl p-3.5 border"
            style={{
              backgroundColor: 'var(--vsc-sideBar-background, #252526)',
              borderColor: 'var(--vsc-side-bar-border, #3c3c3c)',
            }}
          >
            <div className="text-[10px] uppercase font-semibold text-secondary/70">
              Team Members
            </div>
            <div className="text-xl font-bold text-primary mt-1 font-mono">
              {overview.totalMembers}
            </div>
            <div className="text-[10px] text-secondary/50 mt-0.5">Registered accounts</div>
          </div>

          {/* Active Rooms */}
          <div
            className="rounded-xl p-3.5 border"
            style={{
              backgroundColor: 'var(--vsc-sideBar-background, #252526)',
              borderColor: 'var(--vsc-side-bar-border, #3c3c3c)',
            }}
          >
            <div className="text-[10px] uppercase font-semibold text-secondary/70">
              Active Rooms
            </div>
            <div className="text-xl font-bold text-emerald-400 mt-1 font-mono">
              {overview.activeRooms} / {overview.totalRooms}
            </div>
            <div className="text-[10px] text-secondary/50 mt-0.5">Collaboration hubs</div>
          </div>

          {/* Team Project Rate */}
          <div
            className="rounded-xl p-3.5 border"
            style={{
              backgroundColor: 'var(--vsc-sideBar-background, #252526)',
              borderColor: 'var(--vsc-side-bar-border, #3c3c3c)',
            }}
          >
            <div className="text-[10px] uppercase font-semibold text-secondary/70">
              Project Rate
            </div>
            <div className="text-xl font-bold text-purple-400 mt-1 font-mono">
              {overview.projectRate}
            </div>
            <div className="text-[10px] text-secondary/50 mt-0.5">Completion efficiency</div>
          </div>
        </div>
      </div>

      {/* 2. Team Member Details Grid */}
      <div
        className="rounded-xl p-4 border transition-all duration-300"
        style={{
          backgroundColor: 'var(--vsc-sideBar-background, #252526)',
          borderColor: 'var(--vsc-side-bar-border, #3c3c3c)',
        }}
      >
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2">
            <h3 className="text-xs font-semibold text-primary">Team Members Directory</h3>
            <span className="text-[10px] px-2 py-0.5 rounded-full bg-white/5 text-secondary border border-white/10 font-mono">
              {members.length} {members.length === 1 ? 'member' : 'members'}
            </span>
            {selectedEngagementTier && (
              <span className="text-[10px] px-2 py-0.5 rounded-full bg-sky-500/10 text-sky-400 font-medium">
                Filtering by: {selectedEngagementTier.replace('_', ' ')}
              </span>
            )}
          </div>
          {selectedEngagementTier && onClearFilter && (
            <button
              onClick={onClearFilter}
              className="text-[11px] text-sky-400 hover:underline"
            >
              Show All ({members.length})
            </button>
          )}
        </div>

        {/* Empty State when no real users exist */}
        {members.length === 0 ? (
          <div className="py-12 px-4 text-center rounded-xl border border-dashed border-white/10 bg-white/[0.02]">
            <Users className="mx-auto h-8 w-8 text-secondary/40 mb-2" />
            <h4 className="text-sm font-semibold text-primary">No team members found</h4>
            <p className="text-xs text-secondary/60 mt-1 max-w-sm mx-auto">
              Team members will appear here when users join your workspace.
            </p>
          </div>
        ) : filteredMembers.length === 0 ? (
          <div className="py-8 text-center text-xs text-secondary/50">
            No team members found in this category.
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
            {filteredMembers.map((member) => {
              const isHovered = hoveredMemberId === member.id;
              const displayName = getRealDisplayName(member);
              const countryCode = getUserCountryCode(member.country_code, member.country);
              const locationText = formatUserLocation(member.country, member.city);
              const userStatus = member.status || (member.is_online ? 'Active' : 'Offline');
              const statusBadge = STATUS_CONFIG[userStatus] || STATUS_CONFIG.Offline;

              return (
                <div
                  key={member.id}
                  className="group relative rounded-xl p-3.5 border transition-all duration-200 cursor-pointer flex flex-col justify-between"
                  style={{
                    backgroundColor: 'var(--vsc-editor-background, #1e1e1e)',
                    borderColor: isHovered
                      ? 'rgba(56, 189, 248, 0.5)'
                      : 'var(--vsc-side-bar-border, #3c3c3c)',
                    boxShadow: isHovered
                      ? '0 6px 18px rgba(0,0,0,0.4), 0 0 10px rgba(56, 189, 248, 0.2)'
                      : undefined,
                    transform: isHovered ? 'translateY(-2px)' : undefined,
                  }}
                  onMouseEnter={() => setHoveredMemberId(member.id)}
                  onMouseLeave={() => setHoveredMemberId(null)}
                  onClick={() => onSelectMember && onSelectMember(member)}
                >
                  <div>
                    {/* Top Row: Avatar on Left, Country Code Badge on Right */}
                    <div className="flex items-start justify-between gap-2">
                      <UserAvatar
                        avatarUrl={member.avatar_url}
                        name={displayName}
                        email={member.email}
                        username={member.username}
                        size="md"
                        showOnlineDot={true}
                        isOnline={Boolean(member.is_online)}
                      />

                      {/* Country Code badge shown ONLY if country information is available */}
                      {countryCode && (
                        <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded bg-white/5 border border-white/10 text-sky-400">
                          {countryCode}
                        </span>
                      )}
                    </div>

                    {/* Member Identity: Name, Email, Location */}
                    <div className="mt-2.5">
                      <div className="text-xs font-semibold text-primary truncate group-hover:text-sky-300 transition-colors">
                        {displayName}
                      </div>
                      <div className="text-[10px] text-secondary/70 truncate mt-0.5">
                        {member.email}
                      </div>
                      <div className="text-[9px] text-secondary/50 truncate mt-0.5">
                        {locationText}
                      </div>
                    </div>
                  </div>

                  {/* Divider and Bottom Metrics */}
                  <div className="mt-3 pt-2.5 border-t border-white/5 flex items-center justify-between text-[10px]">
                    {/* Real Status Badge */}
                    <span
                      className="px-2 py-0.5 rounded font-medium border text-[9px]"
                      style={{
                        color: statusBadge.color,
                        backgroundColor: statusBadge.bg,
                        borderColor: statusBadge.border,
                      }}
                    >
                      {statusBadge.label}
                    </span>

                    {/* Real Events & Sessions */}
                    <span className="font-mono text-secondary/80 text-[10px]">
                      <span className="text-primary font-bold">{member.activity_count}</span> events ·{' '}
                      <span className="text-primary font-bold">{member.session_count}</span> sessions
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};

export default TeamMembersGrid;
