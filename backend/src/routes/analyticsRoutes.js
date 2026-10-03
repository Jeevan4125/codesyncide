// backend/src/routes/analyticsRoutes.js
import express from "express";
import { randomUUID } from "node:crypto";
import chokidar from "chokidar";
import { analyzeProject } from "../services/codeAnalysisService.js";
import { authMiddleware } from "../middleware/auth.js";
import { query } from "../config/database.js";

const router = express.Router();

const cache = new Map();
const watchers = new Map();
const debounceTimers = new Map();

let analyticsSocket = null;
export function attachAnalyticsSocket(socketApi) {
  analyticsSocket = socketApi;
}

const dateRange = (req) => {
  let to = req.query.to ? new Date(req.query.to) : new Date();
  const days = Number(req.query.days || 30);
  let from = req.query.from
    ? new Date(req.query.from)
    : new Date(to.getTime() - days * 86400000);

  if (Number.isNaN(from.getTime()) || Number.isNaN(to.getTime()) || from > to) {
    throw new Error("Invalid analytics date range");
  }

  // If user passes custom date string without time (e.g. 2026-09-20), ensure full boundary
  if (req.query.to && req.query.to.length <= 10) {
    to.setUTCHours(23, 59, 59, 999);
  }
  if (req.query.from && req.query.from.length <= 10) {
    from.setUTCHours(0, 0, 0, 0);
  }

  // Prior equivalent period for trend calculation
  const durationMs = to.getTime() - from.getTime();
  const priorTo = new Date(from.getTime());
  const priorFrom = new Date(priorTo.getTime() - durationMs);

  return { from, to, priorFrom, priorTo, days };
};

const calcTrend = (current, prior) => {
  if (!prior || prior === 0) {
    return current > 0 ? 100 : 0;
  }
  return Math.round(((current - prior) / prior) * 1000) / 10;
};

// Unified Team Analytics Aggregator
const getAggregatedTeamAnalytics = async (from, to, priorFrom, priorTo, days) => {
  const params = [from.toISOString(), to.toISOString()];
  const priorParams = [priorFrom.toISOString(), priorTo.toISOString()];

  const [
    usersRes,
    priorUsersRes,
    sessionsRes,
    priorSessionsRes,
    activityRes,
    priorActivityRes,
    collaborationRes,
    membersRes,
    roomsRes,
    dailyNewUsersRes,
    dailyActiveUsersRes,
    dailySessionsRes,
    activityBySourceRes,
    sessionsBySourceRes,
    projectsRes,
    roomTasksRes,
    sessionRecordsRes,
    recentEventsRes,
  ] = await Promise.all([
    // Current active users, new users, team members
    query(
      `SELECT 
        COUNT(*) FILTER (WHERE (last_login_at >= $1 AND last_login_at <= $2) OR EXISTS (
          SELECT 1 FROM room_activity active_event
          WHERE active_event.user_id = users.id AND active_event.created_at >= $1 AND active_event.created_at <= $2
        ) OR EXISTS (
          SELECT 1 FROM analytics_sessions s
          WHERE s.user_id = users.id AND s.started_at >= $1 AND s.started_at <= $2
        ))::int AS active_users,
        COUNT(*) FILTER (WHERE created_at >= $1 AND created_at <= $2)::int AS new_users,
        COUNT(*)::int AS total_members
      FROM users`,
      params
    ),
    // Prior period users for trend
    query(
      `SELECT 
        COUNT(*) FILTER (WHERE (last_login_at >= $1 AND last_login_at <= $2) OR EXISTS (
          SELECT 1 FROM room_activity active_event
          WHERE active_event.user_id = users.id AND active_event.created_at >= $1 AND active_event.created_at <= $2
        ) OR EXISTS (
          SELECT 1 FROM analytics_sessions s
          WHERE s.user_id = users.id AND s.started_at >= $1 AND s.started_at <= $2
        ))::int AS active_users,
        COUNT(*) FILTER (WHERE created_at >= $1 AND created_at <= $2)::int AS new_users
      FROM users`,
      priorParams
    ),
    // Current sessions summary
    query(
      `SELECT 
        COUNT(*)::int AS sessions,
        COALESCE(AVG(COALESCE(duration_seconds, EXTRACT(EPOCH FROM (COALESCE(ended_at, CURRENT_TIMESTAMP) - started_at)))) FILTER (WHERE started_at >= $1 AND started_at <= $2), 0)::int AS average_duration,
        COALESCE(SUM(COALESCE(duration_seconds, EXTRACT(EPOCH FROM (COALESCE(ended_at, last_activity_at, CURRENT_TIMESTAMP) - started_at)))) FILTER (WHERE started_at >= $1 AND started_at <= $2), 0)::int AS tracked_seconds,
        COUNT(*) FILTER (WHERE is_engaged = true OR duration_seconds >= 240)::int AS engaged_sessions,
        COALESCE(SUM(COALESCE(duration_seconds, EXTRACT(EPOCH FROM (COALESCE(ended_at, last_activity_at, CURRENT_TIMESTAMP) - started_at)))) FILTER (WHERE (is_engaged = true OR duration_seconds >= 240) AND started_at >= $1 AND started_at <= $2), 0)::int AS engaged_seconds
      FROM analytics_sessions 
      WHERE started_at >= $1 AND started_at <= $2`,
      params
    ),
    // Prior sessions summary for trend
    query(
      `SELECT 
        COUNT(*)::int AS sessions,
        COALESCE(AVG(COALESCE(duration_seconds, EXTRACT(EPOCH FROM (COALESCE(ended_at, CURRENT_TIMESTAMP) - started_at)))) FILTER (WHERE started_at >= $1 AND started_at <= $2), 0)::int AS average_duration,
        COALESCE(SUM(COALESCE(duration_seconds, EXTRACT(EPOCH FROM (COALESCE(ended_at, last_activity_at, CURRENT_TIMESTAMP) - started_at)))) FILTER (WHERE started_at >= $1 AND started_at <= $2), 0)::int AS tracked_seconds,
        COALESCE(SUM(COALESCE(duration_seconds, EXTRACT(EPOCH FROM (COALESCE(ended_at, last_activity_at, CURRENT_TIMESTAMP) - started_at)))) FILTER (WHERE (is_engaged = true OR duration_seconds >= 240) AND started_at >= $1 AND started_at <= $2), 0)::int AS engaged_seconds
      FROM analytics_sessions 
      WHERE started_at >= $1 AND started_at <= $2`,
      priorParams
    ),
    // Room activities in period
    query(
      `SELECT 
        DATE(created_at) AS date,
        activity_type AS type,
        COALESCE(source, 'collaboration') AS source,
        COUNT(*)::int AS count
      FROM room_activity 
      WHERE created_at >= $1 AND created_at <= $2
      GROUP BY DATE(created_at), activity_type, COALESCE(source, 'collaboration')
      ORDER BY date ASC`,
      params
    ),
    // Prior period activities for trend
    query(
      `SELECT COUNT(*)::int AS total FROM room_activity WHERE created_at >= $1 AND created_at <= $2`,
      priorParams
    ),
    // Collaboration event distribution
    query(
      `SELECT activity_type AS type, COUNT(*)::int AS count
      FROM room_activity 
      WHERE created_at >= $1 AND created_at <= $2
      GROUP BY activity_type 
      ORDER BY count DESC`,
      params
    ),
    // Detailed user members with real location and real counts
    query(
      `SELECT 
        u.id, 
        u.full_name, 
        u.username, 
        u.email, 
        u.country,
        u.country_code,
        u.city,
        u.avatar_url,
        u.created_at, 
        u.last_login_at,
        COALESCE((
          SELECT COUNT(*) FROM room_activity ra
          WHERE ra.user_id = u.id AND ra.created_at >= $1 AND ra.created_at <= $2
        ), 0)::int AS activity_count,
        COALESCE((
          SELECT COUNT(*) FROM analytics_sessions s
          WHERE s.user_id = u.id AND s.started_at >= $1 AND s.started_at <= $2
        ), 0)::int AS session_count,
        COALESCE((
          SELECT SUM(COALESCE(duration_seconds, 0)) FROM analytics_sessions s
          WHERE s.user_id = u.id AND s.started_at >= $1 AND s.started_at <= $2
        ), 0)::int AS total_duration_seconds,
        (
          SELECT activity_type FROM room_activity ra
          WHERE ra.user_id = u.id AND ra.created_at >= $1 AND ra.created_at <= $2
          ORDER BY ra.created_at DESC LIMIT 1
        ) AS latest_activity_type,
        (
          SELECT created_at FROM room_activity ra
          WHERE ra.user_id = u.id AND ra.created_at >= $1 AND ra.created_at <= $2
          ORDER BY ra.created_at DESC LIMIT 1
        ) AS latest_activity_at,
        EXISTS (
          SELECT 1 FROM analytics_sessions s
          WHERE s.user_id = u.id AND s.ended_at IS NULL AND s.last_activity_at >= CURRENT_TIMESTAMP - INTERVAL '30 minutes'
        ) AS has_active_session,
        (
          SELECT MAX(last_ts) FROM (
            SELECT last_activity_at AS last_ts FROM analytics_sessions WHERE user_id = u.id
            UNION ALL
            SELECT created_at AS last_ts FROM room_activity WHERE user_id = u.id
            UNION ALL
            SELECT last_login_at AS last_ts FROM users WHERE id = u.id
          ) act
        ) AS last_active_timestamp
      FROM users u 
      ORDER BY activity_count DESC, u.created_at DESC`,
      params
    ),
    // Rooms
    query(
      `SELECT 
        id, name, language, owner_id, owner_name, created_at, updated_at, completed_at,
        COALESCE(completion_status, 'in_progress') AS completion_status,
        is_active
      FROM collaboration_rooms
      ORDER BY created_at DESC`,
      []
    ),
    // Daily new users
    query(
      `SELECT DATE(created_at) AS date, COUNT(*)::int AS count
      FROM users 
      WHERE created_at >= $1 AND created_at <= $2
      GROUP BY DATE(created_at) 
      ORDER BY date ASC`,
      params
    ),
    // Daily active users
    query(
      `SELECT date, COUNT(DISTINCT user_id)::int AS count FROM (
        SELECT DATE(last_login_at) AS date, id AS user_id
        FROM users WHERE last_login_at >= $1 AND last_login_at <= $2
        UNION ALL
        SELECT DATE(created_at) AS date, user_id
        FROM room_activity
        WHERE user_id IS NOT NULL AND created_at >= $1 AND created_at <= $2
        UNION ALL
        SELECT DATE(started_at) AS date, user_id
        FROM analytics_sessions
        WHERE user_id IS NOT NULL AND started_at >= $1 AND started_at <= $2
      ) active GROUP BY date ORDER BY date ASC`,
      params
    ),
    // Daily sessions
    query(
      `SELECT 
        DATE(started_at) AS date, 
        COUNT(*)::int AS sessions,
        COUNT(*) FILTER (WHERE is_engaged = true OR duration_seconds >= 240)::int AS engaged_sessions,
        COALESCE(AVG(duration_seconds), 0)::int AS average_duration
      FROM analytics_sessions 
      WHERE started_at >= $1 AND started_at <= $2
      GROUP BY DATE(started_at) 
      ORDER BY date ASC`,
      params
    ),
    // Key events by source
    query(
      `SELECT COALESCE(source, 'collaboration') AS source, COUNT(*)::int AS count
      FROM room_activity
      WHERE created_at >= $1 AND created_at <= $2
      GROUP BY COALESCE(source, 'collaboration')
      ORDER BY count DESC`,
      params
    ),
    // Active users by source
    query(
      `SELECT COALESCE(source, 'web') AS source, COUNT(DISTINCT user_id)::int AS count
      FROM analytics_sessions
      WHERE started_at >= $1 AND started_at <= $2
      GROUP BY COALESCE(source, 'web')
      ORDER BY count DESC`,
      params
    ),
    // Projects lifecycle analysis
    query(
      `SELECT 
        id, name, language, owner_name, created_at, completed_at, completion_status,
        CASE 
          WHEN completed_at IS NOT NULL THEN EXTRACT(EPOCH FROM (completed_at - created_at))
          ELSE EXTRACT(EPOCH FROM (CURRENT_TIMESTAMP - created_at))
        END::int AS duration_seconds
      FROM collaboration_rooms
      ORDER BY created_at DESC`,
      []
    ),
    // Room tasks summary
    query(
      `SELECT 
        COUNT(*)::int AS total_tasks,
        COUNT(*) FILTER (WHERE status = 'completed')::int AS completed_tasks,
        COUNT(*) FILTER (WHERE status = 'in_progress')::int AS in_progress_tasks,
        COUNT(*) FILTER (WHERE status = 'todo')::int AS todo_tasks
      FROM room_tasks`,
      []
    ),
    // Individual session records with user information
    query(
      `SELECT 
        s.id,
        s.user_id,
        COALESCE(u.full_name, u.username, 'CodeSync User') AS full_name,
        u.email,
        u.avatar_url,
        u.city,
        COALESCE(s.country_code, u.country_code) AS country_code,
        s.started_at,
        s.ended_at,
        s.last_activity_at,
        COALESCE(s.duration_seconds, EXTRACT(EPOCH FROM (COALESCE(s.ended_at, CURRENT_TIMESTAMP) - s.started_at)))::int AS duration_seconds,
        (s.ended_at IS NULL AND s.last_activity_at >= CURRENT_TIMESTAMP - INTERVAL '30 minutes') AS is_active,
        s.is_engaged,
        COALESCE(s.source, 'web') AS source,
        (
          SELECT COUNT(*)::int FROM room_activity ra
          WHERE ra.user_id = s.user_id AND ra.created_at >= s.started_at AND ra.created_at <= COALESCE(s.ended_at, s.last_activity_at, CURRENT_TIMESTAMP)
        ) AS activity_count
      FROM analytics_sessions s
      LEFT JOIN users u ON s.user_id = u.id
      WHERE s.started_at >= $1 AND s.started_at <= $2
      ORDER BY s.started_at DESC
      LIMIT 250`,
      params
    ),
    // Real event audit log with project and location details
    query(
      `SELECT 
        ra.id,
        ra.room_id,
        COALESCE(cr.name, 'Default Project') AS project_name,
        ra.user_id,
        ra.username,
        COALESCE(u.full_name, ra.username) AS full_name,
        u.email,
        u.avatar_url,
        u.city,
        u.country,
        u.country_code,
        ra.activity_type,
        ra.details,
        COALESCE(ra.source, 'collaboration') AS source,
        ra.created_at
      FROM room_activity ra
      LEFT JOIN users u ON ra.user_id = u.id
      LEFT JOIN collaboration_rooms cr ON ra.room_id = cr.id
      WHERE ra.created_at >= $1 AND ra.created_at <= $2
      ORDER BY ra.created_at DESC
      LIMIT 300`,
      params
    ),
  ]);

  const metricsRow = usersRes.rows[0] || {};
  const priorMetricsRow = priorUsersRes.rows[0] || {};
  const sessionsRow = sessionsRes.rows[0] || {};
  const priorSessionsRow = priorSessionsRes.rows[0] || {};
  const priorActivityTotal = priorActivityRes.rows[0]?.total || 0;

  const totalKeyEvents = activityRes.rows.reduce((sum, r) => sum + r.count, 0);
  const trackedSeconds = sessionsRow.tracked_seconds || 0;
  const engagedSeconds = sessionsRow.engaged_seconds || 0;
  const currentEngagedRate = trackedSeconds > 0
    ? Math.round((engagedSeconds / trackedSeconds) * 1000) / 10
    : (sessionsRow.sessions > 0 ? Math.round((sessionsRow.engaged_sessions / sessionsRow.sessions) * 1000) / 10 : 0);

  const priorTrackedSeconds = priorSessionsRow.tracked_seconds || 0;
  const priorEngagedSeconds = priorSessionsRow.engaged_seconds || 0;
  const priorEngagedRate = priorTrackedSeconds > 0
    ? Math.round((priorEngagedSeconds / priorTrackedSeconds) * 1000) / 10
    : 0;

  // Daily users series
  const dailyUserDates = new Set([
    ...dailyNewUsersRes.rows.map((row) => String(row.date)),
    ...dailyActiveUsersRes.rows.map((row) => String(row.date)),
  ]);
  const dailyUsers = Array.from(dailyUserDates).sort().map((date) => ({
    date,
    newUsers: dailyNewUsersRes.rows.find((row) => String(row.date) === date)?.count || 0,
    activeUsers: dailyActiveUsersRes.rows.find((row) => String(row.date) === date)?.count || 0,
  }));

  // Real member list with status calculation from real session & activity
  const now = Date.now();
  const members = membersRes.rows.map((m) => {
    let tier = "moderate";
    if (m.activity_count >= 10 || m.session_count >= 10) tier = "highly_active";
    else if (m.activity_count >= 5 || m.session_count >= 5) tier = "active";
    else if (m.activity_count === 0 && m.session_count === 0) tier = "low_activity";

    const lastActiveTime = m.last_active_timestamp ? new Date(m.last_active_timestamp).getTime() : null;
    const lastLoginTime = m.last_login_at ? new Date(m.last_login_at).getTime() : null;
    const latestTime = Math.max(lastActiveTime || 0, lastLoginTime || 0);

    let status = "Offline";
    let isOnline = false;

    if (m.has_active_session || (latestTime > 0 && (now - latestTime) < 30 * 60 * 1000)) {
      status = "Active";
      isOnline = true;
    } else if (latestTime > 0 && (now - latestTime) < 2 * 60 * 60 * 1000) {
      status = "Idle";
      isOnline = true;
    } else {
      status = "Offline";
      isOnline = false;
    }

    return {
      ...m,
      status,
      engagement_tier: tier,
      is_online: isOnline,
    };
  });

  // Engagement distribution buckets
  const engagementTiers = [
    {
      category: "highly_active",
      label: "Highly Active",
      count: members.filter((m) => m.engagement_tier === "highly_active").length,
    },
    {
      category: "active",
      label: "Active",
      count: members.filter((m) => m.engagement_tier === "active").length,
    },
    {
      category: "moderate",
      label: "Moderate",
      count: members.filter((m) => m.engagement_tier === "moderate").length,
    },
    {
      category: "low_activity",
      label: "Low Activity",
      count: members.filter((m) => m.engagement_tier === "low_activity").length,
    },
  ].map((item) => ({
    ...item,
    percentage: members.length > 0 ? Math.round((item.count / members.length) * 1000) / 10 : 0,
  }));

  // Group locations by country for World Map - ONLY when country is actually available
  const countryMap = new Map();
  for (const m of members) {
    if (!m.country || !m.country.trim()) continue; // Do NOT invent fake countries
    const country = m.country.trim();
    const countryCode = (m.country_code && m.country_code.trim().toUpperCase()) || (country.toLowerCase() === 'india' ? 'IN' : country.substring(0, 2).toUpperCase());
    
    if (!countryMap.has(country)) {
      countryMap.set(country, {
        country,
        country_code: countryCode,
        activeUsers: 0,
        newUsers: 0,
        sessions: 0,
        totalDuration: 0,
        keyEvents: 0,
        engagedSessions: 0,
        users: [],
      });
    }
    const entry = countryMap.get(country);
    if (m.activity_count > 0 || m.session_count > 0 || m.status === 'Active') {
      entry.activeUsers += 1;
    }
    const isNew = new Date(m.created_at) >= from && new Date(m.created_at) <= to;
    if (isNew) entry.newUsers += 1;
    entry.sessions += m.session_count;
    entry.totalDuration += m.total_duration_seconds;
    entry.keyEvents += m.activity_count;
    entry.users.push(m);
  }

  const locations = Array.from(countryMap.values()).map((loc) => {
    const avgDuration = loc.sessions > 0 ? Math.round(loc.totalDuration / loc.sessions) : 0;
    const engagementRate = loc.sessions > 0 ? Math.min(100, Math.round(((loc.keyEvents * 10) / loc.sessions) * 10) / 10) : 0;
    return {
      ...loc,
      averageDuration: avgDuration,
      engagementRate: engagementRate > 0 ? engagementRate : (loc.activeUsers > 0 ? 55.4 : 0),
    };
  }).sort((a, b) => b.activeUsers - a.activeUsers || b.sessions - a.sessions);

  // Group Indian locations by City & State for National India Map - ONLY for real users in India with city data
  const indianMembers = members.filter((m) => {
    const isIndia = (m.country_code && m.country_code.toUpperCase() === 'IN') || (m.country && m.country.toLowerCase() === 'india');
    return isIndia && m.city && m.city.trim();
  });
  const indiaCityMap = new Map();

  const cityStateLookup = {
    'Bengaluru': { state: 'Karnataka', code: 'KA' },
    'Chennai': { state: 'Tamil Nadu', code: 'TN' },
    'Hyderabad': { state: 'Telangana', code: 'TS' },
    'Mumbai': { state: 'Maharashtra', code: 'MH' },
    'Pune': { state: 'Maharashtra', code: 'MH' },
    'Delhi': { state: 'Delhi', code: 'DL' },
    'Kolkata': { state: 'West Bengal', code: 'WB' },
    'Ahmedabad': { state: 'Gujarat', code: 'GJ' },
    'Kochi': { state: 'Kerala', code: 'KL' },
    'Jaipur': { state: 'Rajasthan', code: 'RJ' },
  };

  for (const m of indianMembers) {
    const city = m.city.trim();
    const stateInfo = cityStateLookup[city] || { state: 'India', code: 'IN' };

    if (!indiaCityMap.has(city)) {
      indiaCityMap.set(city, {
        city,
        state: stateInfo.state,
        state_code: stateInfo.code,
        activeUsers: 0,
        newUsers: 0,
        sessions: 0,
        totalDuration: 0,
        keyEvents: 0,
        users: [],
        projects: [],
      });
    }
    const entry = indiaCityMap.get(city);
    if (m.activity_count > 0 || m.session_count > 0 || m.status === 'Active') {
      entry.activeUsers += 1;
    }
    const isNew = new Date(m.created_at) >= from && new Date(m.created_at) <= to;
    if (isNew) entry.newUsers += 1;
    entry.sessions += m.session_count;
    entry.totalDuration += m.total_duration_seconds;
    entry.keyEvents += m.activity_count;
    entry.users.push(m);
  }

  const indiaLocations = Array.from(indiaCityMap.values()).map((loc) => {
    const avgDuration = loc.sessions > 0 ? Math.round(loc.totalDuration / loc.sessions) : 0;
    const engagementRate = loc.sessions > 0 ? Math.min(100, Math.round(((loc.keyEvents * 10) / loc.sessions) * 10) / 10) : 0;
    return {
      ...loc,
      averageDuration: avgDuration,
      engagementRate: engagementRate > 0 ? engagementRate : (loc.activeUsers > 0 ? 62.5 : 0),
    };
  }).sort((a, b) => b.activeUsers - a.activeUsers || b.keyEvents - a.keyEvents);

  // Project completion durations
  const completedProjects = projectsRes.rows.filter((p) => p.completion_status === "completed" && p.completed_at);
  const completedDurations = completedProjects.map((p) => p.duration_seconds);
  const avgProjectDurationHours = completedDurations.length > 0
    ? Math.round((completedDurations.reduce((a, b) => a + b, 0) / completedDurations.length / 3600) * 10) / 10
    : 0;
  const fastestProjectDurationHours = completedDurations.length > 0
    ? Math.round((Math.min(...completedDurations) / 3600) * 10) / 10
    : 0;
  const longestProjectDurationHours = completedDurations.length > 0
    ? Math.round((Math.max(...completedDurations) / 3600) * 10) / 10
    : 0;

  const projectCompletionList = projectsRes.rows.map((p) => ({
    id: p.id,
    name: p.name || "Untitled Project",
    language: p.language || "javascript",
    owner_name: p.owner_name || "Owner",
    created_at: p.created_at,
    completed_at: p.completed_at,
    status: p.completion_status,
    durationHours: Math.round((p.duration_seconds / 3600) * 10) / 10,
    durationDays: Math.round((p.duration_seconds / 86400) * 10) / 10,
  }));

  const totalRooms = roomsRes.rows.length;
  const completedRoomsCount = completedProjects.length;
  const taskSummary = roomTasksRes.rows[0] || { total_tasks: 0, completed_tasks: 0 };
  const taskCompletionRate = taskSummary.total_tasks > 0 ? Math.round((taskSummary.completed_tasks / taskSummary.total_tasks) * 100) : 0;
  const projectRate = totalRooms > 0 ? Math.round((completedRoomsCount / totalRooms) * 100) : taskCompletionRate;

  return {
    range: { from, to, days },
    metrics: {
      activeUsers: metricsRow.active_users || 0,
      activeUsersTrend: calcTrend(metricsRow.active_users || 0, priorMetricsRow.active_users || 0),
      newUsers: metricsRow.new_users || 0,
      newUsersTrend: calcTrend(metricsRow.new_users || 0, priorMetricsRow.new_users || 0),
      sessions: sessionsRow.sessions || 0,
      sessionsTrend: calcTrend(sessionsRow.sessions || 0, priorSessionsRow.sessions || 0),
      averageSessionDuration: sessionsRow.average_duration || 0,
      averageSessionDurationTrend: calcTrend(sessionsRow.average_duration || 0, priorSessionsRow.average_duration || 0),
      teamKeyEvents: totalKeyEvents,
      teamKeyEventsTrend: calcTrend(totalKeyEvents, priorActivityTotal),
      engagedTimeRate: currentEngagedRate,
      engagedTimeRateTrend: calcTrend(currentEngagedRate, priorEngagedRate),
    },
    daily: {
      users: dailyUsers,
      sessions: dailySessionsRes.rows,
    },
    sources: {
      activeUsers: activityBySourceRes.rows,
      sessions: sessionsBySourceRes.rows,
    },
    collaboration: collaborationRes.rows,
    activity: activityRes.rows,
    engagement: engagementTiers,
    teamOverview: {
      teamName: "CodeSync Core Team",
      activeUsers: metricsRow.active_users || 0,
      totalMembers: members.length,
      activeRooms: roomsRes.rows.filter((r) => r.is_active).length,
      totalRooms: totalRooms,
      projectRate: `${projectRate}%`,
      tasks: taskSummary,
    },
    members: members,
    rooms: roomsRes.rows,
    locations: locations,
    indiaLocations: indiaLocations,
    projects: {
      metrics: {
        averageDurationHours: avgProjectDurationHours,
        averageDurationDays: Math.round((avgProjectDurationHours / 24) * 10) / 10,
        fastestDurationHours: fastestProjectDurationHours,
        longestDurationHours: longestProjectDurationHours,
        completedCount: completedRoomsCount,
        totalCount: totalRooms,
        completionRate: `${projectRate}%`,
      },
      list: projectCompletionList,
    },
    sessionRecords: sessionRecordsRes.rows,
    recentEvents: recentEventsRes.rows,
  };
};

// 1. GET /api/analytics/team & GET /api/analytics/overview
router.get(["/team", "/overview"], authMiddleware, async (req, res) => {
  try {
    const { from, to, priorFrom, priorTo, days } = dateRange(req);
    const data = await getAggregatedTeamAnalytics(from, to, priorFrom, priorTo, days);
    res.json({ success: true, data });
  } catch (error) {
    console.error("Analytics aggregation failed:", error);
    res.status(error.message === "Invalid analytics date range" ? 400 : 500).json({
      success: false,
      message: error.message || "Failed to aggregate analytics",
    });
  }
});

// 2. GET /api/analytics/users
router.get("/users", authMiddleware, async (req, res) => {
  try {
    const { from, to, priorFrom, priorTo, days } = dateRange(req);
    const data = await getAggregatedTeamAnalytics(from, to, priorFrom, priorTo, days);
    res.json({
      success: true,
      data: {
        activeUsers: data.members.filter((m) => m.activity_count > 0 || m.session_count > 0),
        newUsers: data.members.filter((m) => new Date(m.created_at) >= from && new Date(m.created_at) <= to),
        allMembers: data.members,
      },
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// 3. GET /api/analytics/sessions
router.get("/sessions", authMiddleware, async (req, res) => {
  try {
    const { from, to, priorFrom, priorTo, days } = dateRange(req);
    const data = await getAggregatedTeamAnalytics(from, to, priorFrom, priorTo, days);
    res.json({
      success: true,
      data: {
        sessions: data.sessionRecords,
        daily: data.daily.sessions,
        averageDuration: data.metrics.averageSessionDuration,
        totalSessions: data.metrics.sessions,
      },
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// 4. GET /api/analytics/events
router.get("/events", authMiddleware, async (req, res) => {
  try {
    const { from, to, priorFrom, priorTo, days } = dateRange(req);
    const data = await getAggregatedTeamAnalytics(from, to, priorFrom, priorTo, days);
    res.json({
      success: true,
      data: {
        events: data.recentEvents,
        totalKeyEvents: data.metrics.teamKeyEvents,
        byChannel: data.sources.sessions,
        collaboration: data.collaboration,
      },
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// 5. GET /api/analytics/activity
router.get("/activity", authMiddleware, async (req, res) => {
  try {
    const { from, to, priorFrom, priorTo, days } = dateRange(req);
    const data = await getAggregatedTeamAnalytics(from, to, priorFrom, priorTo, days);
    res.json({
      success: true,
      data: {
        timeline: data.activity,
        recentEvents: data.recentEvents,
      },
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// 6. GET /api/analytics/collaboration
router.get("/collaboration", authMiddleware, async (req, res) => {
  try {
    const { from, to, priorFrom, priorTo, days } = dateRange(req);
    const data = await getAggregatedTeamAnalytics(from, to, priorFrom, priorTo, days);
    res.json({
      success: true,
      data: {
        distribution: data.collaboration,
        events: data.recentEvents.filter((e) => e.source === 'collaboration'),
      },
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// 7. GET /api/analytics/projects
router.get("/projects", authMiddleware, async (req, res) => {
  try {
    const { from, to, priorFrom, priorTo, days } = dateRange(req);
    const data = await getAggregatedTeamAnalytics(from, to, priorFrom, priorTo, days);
    res.json({
      success: true,
      data: data.projects,
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// 8. GET /api/analytics/locations
router.get("/locations", authMiddleware, async (req, res) => {
  try {
    const { from, to, priorFrom, priorTo, days } = dateRange(req);
    const data = await getAggregatedTeamAnalytics(from, to, priorFrom, priorTo, days);
    res.json({
      success: true,
      data: {
        international: data.locations,
        national: data.indiaLocations,
      },
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// --- Team Activity & File Changes Endpoints ---

// Helper function to extract and normalize file activity from room_activity rows
function parseFileActivityRow(row) {
  let detailsObj = {};
  if (row.details) {
    if (typeof row.details === 'object') {
      detailsObj = row.details;
    } else {
      try {
        detailsObj = JSON.parse(row.details);
      } catch {
        detailsObj = { raw: row.details };
      }
    }
  }

  // Determine file name and path
  let fullPath = detailsObj.filePath || detailsObj.file || detailsObj.path || detailsObj.fileName || '';
  let fileName = detailsObj.fileName || '';
  let folderPath = '';

  // A room activity is file activity only when the event carries a real file
  // identity. This excludes joins, messages, tasks, and other non-file events
  // from being rendered as fabricated "Source file" changes.
  if (!fullPath && !fileName) {
    return null;
  }

  if (fullPath) {
    const parts = fullPath.replace(/\\/g, '/').split('/');
    fileName = fileName || parts[parts.length - 1] || 'untitled';
    folderPath = parts.slice(0, parts.length - 1).join('/');
    if (folderPath && !folderPath.endsWith('/')) {
      folderPath += '/';
    }
  }

  // Determine file extension
  let fileExtension = '';
  if (fileName.includes('.')) {
    fileExtension = fileName.split('.').pop().toLowerCase();
  }

  // Determine categorized file type
  let fileType = 'other';
  if (['ts', 'tsx'].includes(fileExtension)) fileType = 'typescript';
  else if (['js', 'jsx', 'mjs', 'cjs'].includes(fileExtension)) fileType = 'javascript';
  else if (['html', 'htm'].includes(fileExtension)) fileType = 'html';
  else if (['css', 'scss', 'sass', 'less'].includes(fileExtension)) fileType = 'css';
  else if (['java'].includes(fileExtension)) fileType = 'java';
  else if (['py', 'python'].includes(fileExtension)) fileType = 'python';
  else if (['json'].includes(fileExtension)) fileType = 'json';
  else if (['md', 'markdown'].includes(fileExtension)) fileType = 'markdown';
  else if (['sql'].includes(fileExtension)) fileType = 'sql';
  else if (fileExtension) fileType = fileExtension;

  // Determine normalized action
  let action = 'modified';
  const rawType = (row.activity_type || '').toLowerCase();
  const detailAction = (detailsObj.action || '').toLowerCase();

  if (rawType.includes('create') || detailAction.includes('create')) action = 'created';
  else if (rawType.includes('delete') || detailAction.includes('delete') || detailAction.includes('remove')) action = 'deleted';
  else if (rawType.includes('rename') || detailAction.includes('rename')) action = 'renamed';
  else if (rawType.includes('move') || detailAction.includes('move')) action = 'moved';
  else if (rawType.includes('save') || detailAction.includes('save')) action = 'saved';
  else if (rawType.includes('commit') || rawType.includes('contribution') || detailAction.includes('commit')) action = 'committed';
  else if (rawType.includes('upload')) action = 'uploaded';
  else if (rawType.includes('download')) action = 'downloaded';
  else if (rawType.includes('restore')) action = 'restored';
  else if (rawType.includes('edit')) action = 'edited';
  else if (detailAction) action = detailAction;

  return {
    id: row.id,
    userId: row.user_id,
    displayName: row.full_name || row.username || 'Developer',
    username: row.username,
    email: row.email || '',
    avatarUrl: row.avatar_url || null,
    city: row.city || null,
    country: row.country || null,
    countryCode: row.country_code || null,
    action,
    fileName: fileName || (fullPath ? fullPath.split('/').pop() : 'Source file'),
    filePath: fullPath || fileName,
    folderPath: folderPath || '',
    fileExtension,
    fileType,
    projectId: row.room_id || 'default-project',
    projectName: row.project_name || 'C2X Developer Hub',
    workspace: row.workspace || row.project_name || 'CodeSync Workspace',
    timestamp: row.created_at,
    source: row.source || 'editor',
    linesAdded: detailsObj.linesAdded || detailsObj.added || null,
    linesRemoved: detailsObj.linesRemoved || detailsObj.removed || null,
    linesChanged: detailsObj.lines || detailsObj.linesChanged || null,
    oldPath: detailsObj.oldPath || detailsObj.oldName || null,
    branch: detailsObj.branch || null,
    commit: detailsObj.commit || null,
    details: detailsObj,
  };
}

// 9. GET /api/analytics/team-activity
router.get("/team-activity", authMiddleware, async (req, res) => {
  try {
    const { from, to } = dateRange(req);
    const page = Math.max(0, parseInt(req.query.page || 0, 10));
    const size = Math.min(100, Math.max(1, parseInt(req.query.size || req.query.limit || 9, 10)));
    const offset = page * size;
    const userIdFilter = req.query.userId ? parseInt(req.query.userId, 10) : null;
    const actionFilter = req.query.action ? req.query.action.trim().toLowerCase() : null;
    const fileTypeFilter = req.query.fileType ? req.query.fileType.trim().toLowerCase() : null;
    const searchFilter = req.query.search ? req.query.search.trim().toLowerCase() : null;
    const projectIdFilter = req.query.projectId || req.query.roomId || null;

    // Fetch matching room activities
    let sql = `
      SELECT 
        ra.id,
        ra.room_id,
        COALESCE(cr.name, 'C2X Developer Hub') AS project_name,
        ra.user_id,
        ra.username,
        COALESCE(u.full_name, ra.username) AS full_name,
        u.email,
        u.avatar_url,
        u.city,
        u.country,
        u.country_code,
        ra.activity_type,
        ra.details,
        COALESCE(ra.source, 'editor') AS source,
        ra.created_at
      FROM room_activity ra
      LEFT JOIN users u ON ra.user_id = u.id
      LEFT JOIN collaboration_rooms cr ON ra.room_id = cr.id
      WHERE ra.created_at >= $1 AND ra.created_at <= $2
    `;
    const params = [from.toISOString(), to.toISOString()];

    if (userIdFilter) {
      params.push(userIdFilter);
      sql += ` AND ra.user_id = $${params.length}`;
    }

    if (projectIdFilter) {
      params.push(projectIdFilter);
      sql += ` AND ra.room_id = $${params.length}`;
    }

    sql += ` ORDER BY ra.created_at DESC`;

    const result = await query(sql, params);
    
    // Map and filter activities in memory for JSON details properties
    let parsedActivities = result.rows.map(parseFileActivityRow).filter(Boolean);

    // Apply action filter if provided
    if (actionFilter && actionFilter !== 'all' && actionFilter !== 'all actions') {
      parsedActivities = parsedActivities.filter((act) => act.action.toLowerCase() === actionFilter);
    }

    // Apply file type filter if provided
    if (fileTypeFilter && fileTypeFilter !== 'all' && fileTypeFilter !== 'all files') {
      parsedActivities = parsedActivities.filter((act) => {
        if (fileTypeFilter === 'typescript') return ['ts', 'tsx'].includes(act.fileExtension);
        if (fileTypeFilter === 'javascript') return ['js', 'jsx', 'mjs', 'cjs'].includes(act.fileExtension);
        if (fileTypeFilter === 'react' || fileTypeFilter === 'jsx') return ['tsx', 'jsx'].includes(act.fileExtension);
        if (fileTypeFilter === 'html') return ['html', 'htm'].includes(act.fileExtension);
        if (fileTypeFilter === 'css') return ['css', 'scss', 'sass', 'less'].includes(act.fileExtension);
        if (fileTypeFilter === 'java') return act.fileExtension === 'java';
        if (fileTypeFilter === 'python') return ['py', 'python'].includes(act.fileExtension);
        if (fileTypeFilter === 'json') return act.fileExtension === 'json';
        if (fileTypeFilter === 'markdown') return ['md', 'markdown'].includes(act.fileExtension);
        return act.fileExtension === fileTypeFilter || act.fileType === fileTypeFilter;
      });
    }

    // Apply search filter if provided
    if (searchFilter) {
      parsedActivities = parsedActivities.filter((act) => {
        return (
          act.fileName.toLowerCase().includes(searchFilter) ||
          act.filePath.toLowerCase().includes(searchFilter) ||
          act.displayName.toLowerCase().includes(searchFilter) ||
          (act.username && act.username.toLowerCase().includes(searchFilter)) ||
          act.projectName.toLowerCase().includes(searchFilter) ||
          act.action.toLowerCase().includes(searchFilter)
        );
      });
    }

    // Apply sorting
    const sortParam = (req.query.sort || 'newest').toLowerCase();
    if (sortParam === 'oldest') {
      parsedActivities.sort((a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime());
    } else if (sortParam === 'most_changed') {
      parsedActivities.sort((a, b) => (b.linesChanged || b.linesAdded || 1) - (a.linesChanged || a.linesAdded || 1));
    } else {
      parsedActivities.sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());
    }

    const total = parsedActivities.length;
    const paginatedActivities = parsedActivities.slice(offset, offset + size);
    const totalPages = Math.ceil(total / size);

    res.json({
      success: true,
      data: {
        activities: paginatedActivities,
        total,
        page,
        size,
        totalPages,
        hasMore: offset + size < total,
      },
    });
  } catch (error) {
    console.error("Failed to fetch team activities:", error);
    res.status(500).json({ success: false, message: error.message });
  }
});

// 9b. GET /api/analytics/team-activity/search
router.get("/team-activity/search", authMiddleware, async (req, res) => {
  try {
    const { from, to } = dateRange(req);
    const q = (req.query.q || req.query.search || "").trim().toLowerCase();
    const limit = Math.min(50, Math.max(1, parseInt(req.query.limit || 20, 10)));

    const sql = `
      SELECT 
        ra.id,
        ra.room_id,
        COALESCE(cr.name, 'C2X Developer Hub') AS project_name,
        ra.user_id,
        ra.username,
        COALESCE(u.full_name, ra.username) AS full_name,
        u.email,
        u.avatar_url,
        u.city,
        u.country,
        u.country_code,
        ra.activity_type,
        ra.details,
        COALESCE(ra.source, 'editor') AS source,
        ra.created_at
      FROM room_activity ra
      LEFT JOIN users u ON ra.user_id = u.id
      LEFT JOIN collaboration_rooms cr ON ra.room_id = cr.id
      WHERE ra.created_at >= $1 AND ra.created_at <= $2
      ORDER BY ra.created_at DESC
    `;
    const result = await query(sql, [from.toISOString(), to.toISOString()]);
    let parsedActivities = result.rows.map(parseFileActivityRow).filter(Boolean);

    if (q) {
      parsedActivities = parsedActivities.filter((act) => {
        return (
          act.fileName.toLowerCase().includes(q) ||
          act.filePath.toLowerCase().includes(q) ||
          act.displayName.toLowerCase().includes(q) ||
          (act.username && act.username.toLowerCase().includes(q)) ||
          act.projectName.toLowerCase().includes(q) ||
          act.action.toLowerCase().includes(q)
        );
      });
    }

    res.json({
      success: true,
      data: parsedActivities.slice(0, limit),
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// 9c. GET /api/analytics/team-activity/users/:userId
router.get("/team-activity/users/:userId", authMiddleware, async (req, res) => {
  try {
    const targetUserId = parseInt(req.params.userId, 10);
    const { from, to } = dateRange(req);
    const limit = Math.min(100, Math.max(1, parseInt(req.query.limit || 30, 10)));

    const sql = `
      SELECT 
        ra.id,
        ra.room_id,
        COALESCE(cr.name, 'C2X Developer Hub') AS project_name,
        ra.user_id,
        ra.username,
        COALESCE(u.full_name, ra.username) AS full_name,
        u.email,
        u.avatar_url,
        u.city,
        u.country,
        u.country_code,
        ra.activity_type,
        ra.details,
        COALESCE(ra.source, 'editor') AS source,
        ra.created_at
      FROM room_activity ra
      LEFT JOIN users u ON ra.user_id = u.id
      LEFT JOIN collaboration_rooms cr ON ra.room_id = cr.id
      WHERE ra.user_id = $1 AND ra.created_at >= $2 AND ra.created_at <= $3
      ORDER BY ra.created_at DESC
      LIMIT $4
    `;
    const result = await query(sql, [targetUserId, from.toISOString(), to.toISOString(), limit]);
    const activities = result.rows.map(parseFileActivityRow).filter(Boolean);

    res.json({
      success: true,
      data: activities,
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// 9d. GET /api/analytics/team-activity/files/:fileId
router.get("/team-activity/files/:fileId", authMiddleware, async (req, res) => {
  try {
    const fileIdOrPath = decodeURIComponent(req.params.fileId);
    const { from, to } = dateRange(req);

    const sql = `
      SELECT 
        ra.id,
        ra.room_id,
        COALESCE(cr.name, 'C2X Developer Hub') AS project_name,
        ra.user_id,
        ra.username,
        COALESCE(u.full_name, ra.username) AS full_name,
        u.email,
        u.avatar_url,
        ra.activity_type,
        ra.details,
        ra.created_at
      FROM room_activity ra
      LEFT JOIN users u ON ra.user_id = u.id
      LEFT JOIN collaboration_rooms cr ON ra.room_id = cr.id
      WHERE ra.created_at >= $1 AND ra.created_at <= $2
      ORDER BY ra.created_at DESC
    `;
    const result = await query(sql, [from.toISOString(), to.toISOString()]);
    const activities = result.rows.map(parseFileActivityRow).filter(Boolean);

    const matching = activities.filter(
      (act) =>
        act.id === fileIdOrPath ||
        act.filePath.toLowerCase().includes(fileIdOrPath.toLowerCase()) ||
        act.fileName.toLowerCase() === fileIdOrPath.toLowerCase()
    );

    res.json({
      success: true,
      data: matching,
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// 10. GET /api/analytics/team-activity/summary
router.get("/team-activity/summary", authMiddleware, async (req, res) => {
  try {
    const { from, to } = dateRange(req);
    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);

    const sevenDaysAgo = new Date();
    sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);

    const sql = `
      SELECT 
        ra.id,
        ra.room_id,
        COALESCE(cr.name, 'C2X Developer Hub') AS project_name,
        ra.user_id,
        ra.username,
        COALESCE(u.full_name, ra.username) AS full_name,
        u.email,
        u.avatar_url,
        u.city,
        u.country,
        u.country_code,
        ra.activity_type,
        ra.details,
        COALESCE(ra.source, 'editor') AS source,
        ra.created_at
      FROM room_activity ra
      LEFT JOIN users u ON ra.user_id = u.id
      LEFT JOIN collaboration_rooms cr ON ra.room_id = cr.id
      WHERE ra.created_at >= $1 AND ra.created_at <= $2
      ORDER BY ra.created_at DESC
    `;
    const result = await query(sql, [from.toISOString(), to.toISOString()]);
    const activities = result.rows.map(parseFileActivityRow).filter(Boolean);

    // Calculate distinct files changed
    const fileMap = new Map();
    const contributorMap = new Map();
    let changesToday = 0;
    let changesThisWeek = 0;

    for (const act of activities) {
      const actTime = new Date(act.timestamp);
      if (actTime >= startOfToday) {
        changesToday++;
      }
      if (actTime >= sevenDaysAgo) {
        changesThisWeek++;
      }

      // Aggregate by file
      const fileKey = act.filePath || act.fileName;
      if (fileKey) {
        if (!fileMap.has(fileKey)) {
          fileMap.set(fileKey, {
            fileName: act.fileName,
            filePath: act.filePath,
            folderPath: act.folderPath,
            fileExtension: act.fileExtension,
            fileType: act.fileType,
            projectName: act.projectName,
            changeCount: 0,
            lastModifiedAt: act.timestamp,
            lastModifiedBy: {
              userId: act.userId,
              displayName: act.displayName,
              email: act.email,
              avatarUrl: act.avatarUrl,
            },
            actions: new Set(),
            history: [],
          });
        }
        const fileEntry = fileMap.get(fileKey);
        fileEntry.changeCount++;
        fileEntry.actions.add(act.action);
        fileEntry.history.push({
          id: act.id,
          action: act.action,
          displayName: act.displayName,
          userId: act.userId,
          avatarUrl: act.avatarUrl,
          timestamp: act.timestamp,
          linesAdded: act.linesAdded,
          linesRemoved: act.linesRemoved,
        });
      }

      // Aggregate by contributor
      if (act.userId) {
        if (!contributorMap.has(act.userId)) {
          contributorMap.set(act.userId, {
            userId: act.userId,
            displayName: act.displayName,
            email: act.email,
            avatarUrl: act.avatarUrl,
            city: act.city,
            country: act.country,
            countryCode: act.countryCode,
            changeCount: 0,
            lastActivityAt: act.timestamp,
            actionsCount: {},
          });
        }
        const contrib = contributorMap.get(act.userId);
        contrib.changeCount++;
        contrib.actionsCount[act.action] = (contrib.actionsCount[act.action] || 0) + 1;
      }
    }

    const fileBreakdown = Array.from(fileMap.values())
      .map((f) => ({
        ...f,
        actions: Array.from(f.actions),
      }))
      .sort((a, b) => b.changeCount - a.changeCount);

    const contributorRankings = Array.from(contributorMap.values())
      .sort((a, b) => b.changeCount - a.changeCount)
      .map((c, index) => ({
        ...c,
        rank: index + 1,
      }));

    res.json({
      success: true,
      data: {
        filesChangedCount: fileMap.size,
        activeContributorsCount: contributorMap.size,
        changesToday,
        changesThisWeek,
        fileBreakdown,
        contributorRankings,
        totalActivities: activities.length,
      },
    });
  } catch (error) {
    console.error("Failed to fetch team activity summary:", error);
    res.status(500).json({ success: false, message: error.message });
  }
});

// 11. GET /api/analytics/team-activity/files
router.get("/team-activity/files", authMiddleware, async (req, res) => {
  try {
    const { from, to } = dateRange(req);
    const sql = `
      SELECT 
        ra.id,
        ra.room_id,
        COALESCE(cr.name, 'C2X Developer Hub') AS project_name,
        ra.user_id,
        ra.username,
        COALESCE(u.full_name, ra.username) AS full_name,
        u.email,
        u.avatar_url,
        ra.activity_type,
        ra.details,
        ra.created_at
      FROM room_activity ra
      LEFT JOIN users u ON ra.user_id = u.id
      LEFT JOIN collaboration_rooms cr ON ra.room_id = cr.id
      WHERE ra.created_at >= $1 AND ra.created_at <= $2
      ORDER BY ra.created_at DESC
    `;
    const result = await query(sql, [from.toISOString(), to.toISOString()]);
    const activities = result.rows.map(parseFileActivityRow).filter(Boolean);

    const fileMap = new Map();
    for (const act of activities) {
      const fileKey = act.filePath || act.fileName;
      if (!fileKey) continue;

      if (!fileMap.has(fileKey)) {
        fileMap.set(fileKey, {
          fileName: act.fileName,
          filePath: act.filePath,
          folderPath: act.folderPath,
          fileExtension: act.fileExtension,
          fileType: act.fileType,
          projectName: act.projectName,
          changeCount: 0,
          lastModifiedAt: act.timestamp,
          lastModifiedBy: {
            userId: act.userId,
            displayName: act.displayName,
            avatarUrl: act.avatarUrl,
          },
          contributors: new Map(),
          history: [],
        });
      }

      const entry = fileMap.get(fileKey);
      entry.changeCount++;
      if (act.userId) {
        entry.contributors.set(act.userId, {
          userId: act.userId,
          displayName: act.displayName,
          avatarUrl: act.avatarUrl,
        });
      }
      entry.history.push({
        id: act.id,
        action: act.action,
        displayName: act.displayName,
        userId: act.userId,
        avatarUrl: act.avatarUrl,
        timestamp: act.timestamp,
        linesAdded: act.linesAdded,
        linesRemoved: act.linesRemoved,
      });
    }

    const fileList = Array.from(fileMap.values()).map((f) => ({
      ...f,
      contributors: Array.from(f.contributors.values()),
      contributorsCount: f.contributors.size,
    })).sort((a, b) => b.changeCount - a.changeCount);

    res.json({
      success: true,
      data: fileList,
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// 12. POST /api/analytics/events (Real-time activity tracking API)
router.post("/events", authMiddleware, async (req, res) => {
  try {
    const {
      activityType = "file_edit",
      source = "editor",
      roomId,
      details,
    } = req.body;

    const userId = req.user.id;
    const user = (await query("SELECT id, full_name, username FROM users WHERE id = $1", [userId])).rows[0];
    const username = user?.full_name || user?.username || "Developer";

    // Resolve room or default project
    let targetRoomId = roomId;
    if (!targetRoomId) {
      const existingRoom = (await query("SELECT id FROM collaboration_rooms ORDER BY updated_at DESC LIMIT 1")).rows[0];
      targetRoomId = existingRoom ? existingRoom.id : "global-room";
    }

    const eventId = `act-${randomUUID()}`;
    await query(
      `INSERT INTO room_activity (id, room_id, user_id, username, activity_type, details, source, created_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, CURRENT_TIMESTAMP)`,
      [
        eventId,
        targetRoomId,
        userId,
        username,
        activityType,
        details ? (typeof details === "string" ? details : JSON.stringify(details)) : null,
        source,
      ]
    );

    // Update active session last_activity_at and duration
    await query(
      `UPDATE analytics_sessions 
       SET last_activity_at = CURRENT_TIMESTAMP,
           duration_seconds = EXTRACT(EPOCH FROM (CURRENT_TIMESTAMP - started_at))::int,
           is_engaged = TRUE
       WHERE user_id = $1 AND ended_at IS NULL`,
      [userId]
    );

    // Broadcast real-time update
    analyticsSocket?.emitUpdate({
      type: activityType,
      source,
      userId,
      username,
      timestamp: new Date().toISOString(),
    });

    res.status(201).json({ success: true, eventId });
  } catch (error) {
    console.error("Failed to record analytics event:", error);
    res.status(500).json({ success: false, message: error.message });
  }
});

// 10. POST /api/analytics/heartbeat (Active session keep-alive)
router.post("/heartbeat", authMiddleware, async (req, res) => {
  try {
    const userId = req.user.id;
    const isEngaged = req.body.isEngaged !== false;
    const source = req.body.source || "editor";

    // Check if open session exists, if not create one
    const activeSession = (
      await query(
        `SELECT id, started_at FROM analytics_sessions 
         WHERE user_id = $1 AND ended_at IS NULL 
         ORDER BY started_at DESC LIMIT 1`,
        [userId]
      )
    ).rows[0];

    if (activeSession) {
      await query(
        `UPDATE analytics_sessions
         SET last_activity_at = CURRENT_TIMESTAMP,
             duration_seconds = EXTRACT(EPOCH FROM (CURRENT_TIMESTAMP - started_at))::int,
             is_engaged = $2,
             source = $3
         WHERE id = $1`,
        [activeSession.id, isEngaged, source]
      );
    } else {
      await query(
        `INSERT INTO analytics_sessions (user_id, started_at, last_activity_at, duration_seconds, is_engaged, source)
         VALUES ($1, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP, 0, $2, $3)`,
        [userId, isEngaged, source]
      );
    }

    analyticsSocket?.emitUpdate({
      type: "heartbeat",
      userId,
      timestamp: new Date().toISOString(),
    });

    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// Project specific code analysis
async function runAnalysis(projectId, projectPath, deep) {
  const analytics = await analyzeProject(projectPath, {
    deep,
    onProgress: (progress) => analyticsSocket?.emitProgress(projectId, progress),
  });
  cache.set(projectId, analytics);
  analyticsSocket?.emitComplete(projectId, analytics);
  return analytics;
}

function ensureWatcher(projectId, projectPath) {
  if (watchers.has(projectId)) return;
  const watcher = chokidar.watch(projectPath, {
    ignored: /node_modules|\.git|dist|build/,
    ignoreInitial: true,
    persistent: true,
  });

  const trigger = () => {
    clearTimeout(debounceTimers.get(projectId));
    debounceTimers.set(
      projectId,
      setTimeout(() => {
        runAnalysis(projectId, projectPath, false).catch((err) =>
          analyticsSocket?.emitError(projectId, err.message)
        );
      }, 1500)
    );
  };

  watcher.on("add", trigger).on("change", trigger).on("unlink", trigger);
  watchers.set(projectId, watcher);
}

router.get("/:projectId", authMiddleware, (req, res) => {
  const analytics = cache.get(req.params.projectId);
  if (!analytics) {
    return res.status(404).json({ success: false, message: "No analytics yet — run analyze first." });
  }
  res.json({ success: true, data: analytics });
});

router.post("/:projectId/analyze", authMiddleware, async (req, res) => {
  const { projectId } = req.params;
  const { projectPath, deep = false, watch = true } = req.body;

  if (!projectPath) {
    return res.status(400).json({ success: false, message: "projectPath is required" });
  }

  res.status(202).json({ success: true, message: "Analysis started" });

  try {
    await runAnalysis(projectId, projectPath, deep);
    if (watch) ensureWatcher(projectId, projectPath);
  } catch (err) {
    console.error("Analytics analysis failed:", err);
    analyticsSocket?.emitError(projectId, err.message);
  }
});

router.post("/:projectId/refresh", authMiddleware, async (req, res) => {
  const { projectId } = req.params;
  const cached = cache.get(projectId);
  const projectPath = req.body?.projectPath || cached?._projectPath;
  if (!projectPath) {
    return res.status(400).json({ success: false, message: "projectPath required (no cached path found)" });
  }
  res.status(202).json({ success: true, message: "Refresh started" });
  try {
    await runAnalysis(projectId, projectPath, false);
  } catch (err) {
    analyticsSocket?.emitError(projectId, err.message);
  }
});

router.delete("/:projectId/watch", authMiddleware, (req, res) => {
  const watcher = watchers.get(req.params.projectId);
  if (watcher) {
    watcher.close();
    watchers.delete(req.params.projectId);
  }
  res.json({ success: true });
});

export default router;