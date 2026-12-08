// src/renderer/services/teamAnalyticsService.ts

export interface AnalyticsUser {
  id: number;
  full_name: string;
  username: string | null;
  email: string;
  country?: string | null;
  country_code?: string | null;
  city?: string | null;
  avatar_url: string | null;
  created_at: string;
  last_login_at: string | null;
  activity_count: number;
  session_count: number;
  total_duration_seconds: number;
  engagement_tier: 'highly_active' | 'active' | 'moderate' | 'low_activity';
  status?: 'Active' | 'Idle' | 'Offline' | string;
  is_online: boolean | null;
  latest_activity_type?: string | null;
  latest_activity_at?: string | null;
}

export interface SessionRecord {
  id: number | string;
  user_id: number;
  full_name: string;
  email: string;
  avatar_url: string | null;
  city: string;
  country_code: string;
  started_at: string;
  ended_at: string | null;
  last_activity_at: string;
  duration_seconds: number;
  is_active: boolean;
  is_engaged: boolean;
  source: string;
  activity_count: number;
}

export interface AuditEvent {
  id: string;
  room_id?: string;
  project_name?: string;
  user_id?: number;
  username: string;
  full_name?: string;
  email?: string;
  avatar_url?: string | null;
  city?: string;
  country?: string;
  country_code?: string;
  activity_type: string;
  details?: string | any;
  source?: string;
  created_at: string;
}

export interface FileActivityItem {
  id: string;
  userId: number;
  displayName: string;
  username: string;
  email: string;
  avatarUrl: string | null;
  city: string | null;
  country: string | null;
  countryCode: string | null;
  action: 'created' | 'modified' | 'edited' | 'renamed' | 'deleted' | 'saved' | 'committed' | 'moved' | 'uploaded' | 'downloaded' | 'restored' | string;
  fileName: string;
  filePath: string;
  folderPath: string;
  fileExtension: string;
  fileType: string;
  projectId: string;
  projectName: string;
  workspace: string;
  timestamp: string;
  source: string;
  linesAdded?: number | null;
  linesRemoved?: number | null;
  linesChanged?: number | null;
  oldPath?: string | null;
  branch?: string | null;
  commit?: string | null;
  details?: any;
}

export interface FileSummaryItem {
  fileName: string;
  filePath: string;
  folderPath: string;
  fileExtension: string;
  fileType: string;
  projectName: string;
  changeCount: number;
  lastModifiedAt: string;
  lastModifiedBy: {
    userId: number;
    displayName: string;
    email?: string;
    avatarUrl: string | null;
  };
  actions: string[];
  contributors?: Array<{
    userId: number;
    displayName: string;
    avatarUrl: string | null;
  }>;
  contributorsCount?: number;
  history?: Array<{
    id: string;
    action: string;
    displayName: string;
    userId: number;
    avatarUrl: string | null;
    timestamp: string;
    linesAdded?: number | null;
    linesRemoved?: number | null;
  }>;
}

export interface ContributorRanking {
  userId: number;
  displayName: string;
  email: string;
  avatarUrl: string | null;
  city: string | null;
  country: string | null;
  countryCode: string | null;
  changeCount: number;
  lastActivityAt: string;
  actionsCount: Record<string, number>;
  rank: number;
}

export interface FileActivitySummary {
  filesChangedCount: number;
  activeContributorsCount: number;
  changesToday: number;
  changesThisWeek: number;
  fileBreakdown: FileSummaryItem[];
  contributorRankings: ContributorRanking[];
  totalActivities: number;
}

export interface FileActivityResponse {
  activities: FileActivityItem[];
  total: number;
  page: number;
  size: number;
  totalPages: number;
  hasMore: boolean;
}

export interface FileActivityFilters {
  page?: number;
  size?: number;
  limit?: number;
  from?: string;
  to?: string;
  days?: number;
  userId?: number | string;
  action?: string;
  fileType?: string;
  search?: string;
  projectId?: string;
  workspaceId?: string;
}

export interface CountryPerformance {
  country: string;
  country_code: string;
  activeUsers: number;
  newUsers: number;
  sessions: number;
  averageDuration: number;
  keyEvents: number;
  engagementRate: number;
  users: AnalyticsUser[];
}

export interface IndiaLocationData {
  city: string;
  state: string;
  state_code: string;
  activeUsers: number;
  newUsers: number;
  sessions: number;
  totalDuration: number;
  averageDuration: number;
  keyEvents: number;
  engagementRate: number;
  users: AnalyticsUser[];
  projects?: Array<{ id: string; name: string }>;
}

export interface ProjectAnalyticsItem {
  id: string;
  name: string;
  language: string;
  owner_name: string;
  created_at: string;
  completed_at: string | null;
  status: string;
  durationHours: number;
  durationDays: number;
}

export interface TeamAnalyticsData {
  range: { from: string; to: string; days: number };
  metrics: {
    activeUsers: number;
    activeUsersTrend: number;
    newUsers: number;
    newUsersTrend: number;
    sessions: number;
    sessionsTrend: number;
    averageSessionDuration: number;
    averageSessionDurationTrend: number;
    teamKeyEvents: number;
    teamKeyEventsTrend: number;
    engagedTimeRate: number;
    engagedTimeRateTrend: number;
  };
  daily: {
    users: Array<{ date: string; newUsers: number; activeUsers: number }>;
    sessions: Array<{ date: string; sessions: number; engaged_sessions: number; average_duration?: number }>;
  };
  sources?: {
    activeUsers: Array<{ source: string; count: number }>;
    sessions: Array<{ source: string; count: number }>;
  };
  collaboration: Array<{ type: string; count: number }>;
  activity: Array<{ date: string; type: string; source?: string; count: number }>;
  engagement: Array<{ category: string; label: string; count: number; percentage: number }>;
  teamOverview: {
    teamName: string;
    activeUsers: number;
    totalMembers: number;
    activeRooms: number;
    totalRooms: number;
    projectRate: string;
    tasks?: { total_tasks: number; completed_tasks: number; in_progress_tasks: number; todo_tasks: number };
  };
  members: AnalyticsUser[];
  rooms: Array<{ id: string; name: string; language?: string; owner_name: string; created_at: string; is_active?: boolean; completion_status?: string }>;
  locations: CountryPerformance[];
  indiaLocations?: IndiaLocationData[];
  projects: {
    metrics: {
      averageDurationHours: number;
      averageDurationDays: number;
      fastestDurationHours: number;
      longestDurationHours: number;
      completedCount: number;
      totalCount: number;
      completionRate: string;
    };
    list: ProjectAnalyticsItem[];
  };
  sessionRecords?: SessionRecord[];
  recentEvents?: AuditEvent[];
}

const getRawServerUrl = () => {
  const url = (import.meta.env.VITE_API_URL as string) || 'http://localhost:5000';
  return url.replace(/\/+$/, '').replace(/\/api$/, '');
};
const API_BASE = `${getRawServerUrl()}/api`;

async function getToken(): Promise<string | null> {
  try {
    const electronAPI = (window as any).electronAPI;
    if (electronAPI?.getStore) {
      const token = await electronAPI.getStore('authToken');
      if (token) return typeof token === 'string' ? token : token?.token || null;
    }
  } catch (e) {}
  return localStorage.getItem('token') || localStorage.getItem('authToken');
}

export async function fetchTeamAnalytics(options: { days?: number; from?: string; to?: string } | number): Promise<TeamAnalyticsData> {
  const token = await getToken();
  let queryUrl = `${API_BASE}/analytics/team`;
  
  if (typeof options === 'number') {
    queryUrl += `?days=${options}`;
  } else if (options) {
    const params = new URLSearchParams();
    if (options.days) params.append('days', String(options.days));
    if (options.from) params.append('from', options.from);
    if (options.to) params.append('to', options.to);
    queryUrl += `?${params.toString()}`;
  }

  const response = await fetch(queryUrl, {
    headers: { Authorization: `Bearer ${token || ''}` },
  });
  
  const body = await response.json().catch(() => ({}));
  if (!response.ok || !body.success) {
    throw new Error(body.message || `Analytics request failed (${response.status})`);
  }
  return body.data;
}

export async function recordAnalyticsEvent(event: {
  activityType: string;
  source?: string;
  roomId?: string;
  details?: any;
}): Promise<boolean> {
  try {
    const token = await getToken();
    if (!token) return false;

    const res = await fetch(`${API_BASE}/analytics/events`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(event),
    });
    return res.ok;
  } catch (err) {
    console.error('Failed to log analytics event:', err);
    return false;
  }
}

export async function sendAnalyticsHeartbeat(isEngaged: boolean = true, source: string = 'editor'): Promise<boolean> {
  try {
    const token = await getToken();
    if (!token) return false;

    const res = await fetch(`${API_BASE}/analytics/heartbeat`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ isEngaged, source }),
    });
    return res.ok;
  } catch {
    return false;
  }
}

export async function fetchTeamFileActivity(filters?: FileActivityFilters): Promise<FileActivityResponse> {
  const token = await getToken();
  let queryUrl = `${API_BASE}/analytics/team-activity`;
  
  if (filters) {
    const params = new URLSearchParams();
    if (filters.page !== undefined) params.append('page', String(filters.page));
    if (filters.size !== undefined) params.append('size', String(filters.size));
    if (filters.limit !== undefined) params.append('limit', String(filters.limit));
    if (filters.days !== undefined) params.append('days', String(filters.days));
    if (filters.from) params.append('from', filters.from);
    if (filters.to) params.append('to', filters.to);
    if (filters.userId) params.append('userId', String(filters.userId));
    if (filters.action) params.append('action', filters.action);
    if (filters.fileType) params.append('fileType', filters.fileType);
    if (filters.search) params.append('search', filters.search);
    if (filters.projectId) params.append('projectId', filters.projectId);
    if (filters.workspaceId) params.append('workspaceId', filters.workspaceId);
    queryUrl += `?${params.toString()}`;
  }

  const response = await fetch(queryUrl, {
    headers: { Authorization: `Bearer ${token || ''}` },
  });

  const body = await response.json().catch(() => ({}));
  if (!response.ok || !body.success) {
    throw new Error(body.message || `Failed to fetch team file activities (${response.status})`);
  }
  return body.data;
}

export async function fetchTeamFileActivitySummary(filters?: { days?: number; from?: string; to?: string }): Promise<FileActivitySummary> {
  const token = await getToken();
  let queryUrl = `${API_BASE}/analytics/team-activity/summary`;

  if (filters) {
    const params = new URLSearchParams();
    if (filters.days !== undefined) params.append('days', String(filters.days));
    if (filters.from) params.append('from', filters.from);
    if (filters.to) params.append('to', filters.to);
    queryUrl += `?${params.toString()}`;
  }

  const response = await fetch(queryUrl, {
    headers: { Authorization: `Bearer ${token || ''}` },
  });

  const body = await response.json().catch(() => ({}));
  if (!response.ok || !body.success) {
    throw new Error(body.message || `Failed to fetch file activity summary (${response.status})`);
  }
  return body.data;
}

export async function fetchTeamFileActivityFiles(filters?: { days?: number; from?: string; to?: string }): Promise<FileSummaryItem[]> {
  const token = await getToken();
  let queryUrl = `${API_BASE}/analytics/team-activity/files`;

  if (filters) {
    const params = new URLSearchParams();
    if (filters.days !== undefined) params.append('days', String(filters.days));
    if (filters.from) params.append('from', filters.from);
    if (filters.to) params.append('to', filters.to);
    queryUrl += `?${params.toString()}`;
  }

  const response = await fetch(queryUrl, {
    headers: { Authorization: `Bearer ${token || ''}` },
  });

  const body = await response.json().catch(() => ({}));
  if (!response.ok || !body.success) {
    throw new Error(body.message || `Failed to fetch changed files list (${response.status})`);
  }
  return body.data;
}

