// src/renderer/services/analyticsService.ts
import { io, Socket } from 'socket.io-client';
import { useAnalyticsStore } from '../store/analyticsStore';

const getRawServerUrl = () => {
  const url = (import.meta.env.VITE_API_URL as string) || 'http://localhost:5000';
  return url.replace(/\/+$/, '').replace(/\/api$/, '');
};
const API_BASE = `${getRawServerUrl()}/api`;

// Adjust this to however your app resolves "the currently open project" —
// e.g. an Electron IPC call, a router param, or a workspace context.
// Resolves the currently open project using the real Electron IPC bridge:
// - window.electronAPI.workspace.get() -> { success, path }
// - window.electronAPI.snapshot.getProjectId(path) -> { success, projectId }
// Both are async IPC calls (see preload.js), not plain getters.
async function getProjectContext(): Promise<{ projectId: string; projectPath: string } | null> {
  const electronAPI = (window as any).electronAPI;

  if (electronAPI?.workspace?.get) {
    try {
      const workspaceResult = await electronAPI.workspace.get();
      const projectPath: string | null = workspaceResult?.path ?? null;
      if (!projectPath) return null;

      let projectId = projectPath; // safe fallback: use the path itself as the id
      if (electronAPI?.snapshot?.getProjectId) {
        const idResult = await electronAPI.snapshot.getProjectId(projectPath);
        if (idResult?.success && idResult?.projectId) {
          projectId = idResult.projectId;
        }
      }
      return { projectId, projectPath };
    } catch (err) {
      console.error('[analyticsService] Failed to resolve project context:', err);
      return null;
    }
  }

  // Non-Electron fallback (e.g. running the renderer standalone in a browser)
  const projectId = localStorage.getItem('projectId');
  const projectPath = localStorage.getItem('projectPath');
  if (!projectId || !projectPath) return null;
  return { projectId, projectPath };
}

// Tries every storage strategy this codebase might plausibly use, in order.
// Once you confirm which one is real (see DevTools console check), trim
// this down to just that one line.
async function getAuthToken(): Promise<string | null> {
  const fromLocalStorage =
    localStorage.getItem('token') ||
    localStorage.getItem('authToken') ||
    localStorage.getItem('accessToken');
  if (fromLocalStorage) return fromLocalStorage;

  const fromSessionStorage =
    sessionStorage.getItem('token') || sessionStorage.getItem('authToken');
  if (fromSessionStorage) return fromSessionStorage;

  const electronAPI = (window as any).electronAPI;
  if (electronAPI?.getStore) {
    for (const key of ['token', 'authToken', 'auth', 'jwt']) {
      try {
        const value = await electronAPI.getStore(key);
        if (typeof value === 'string' && value) return value;
        if (value && typeof value === 'object' && value.token) return value.token;
      } catch {
        /* key doesn't exist, keep trying */
      }
    }
  }

  return null;
}

class AnalyticsService {
  private socket: Socket | null = null;
  private currentProjectId: string | null = null;

  private projectRoute(projectId: string) {
    return encodeURIComponent(projectId);
  }

  private async ensureSocket(projectId: string) {
    if (this.socket && this.currentProjectId === projectId) return this.socket;

    this.socket?.disconnect();
    const { setConnectionStatus, setAnalytics, setProgress, setError } = useAnalyticsStore.getState();

    setConnectionStatus('connecting');
    const token = await getAuthToken();
    this.socket = io(getRawServerUrl(), {
      auth: { token },
      transports: ['websocket'],
    });
    this.currentProjectId = projectId;

    this.socket.on('connect', () => {
      setConnectionStatus('live');
      this.socket?.emit('analytics:join', { projectId });
    });

    this.socket.on('disconnect', () => setConnectionStatus('offline'));
    this.socket.on('connect_error', () => setConnectionStatus('offline'));

    this.socket.on('analytics:progress', (progress) => setProgress(progress));

    this.socket.on('analytics:complete', (analytics) => {
      setAnalytics(analytics);
    });

    this.socket.on('analytics:error', ({ message }: { message: string }) => {
      setError(message);
    });

    return this.socket;
  }

  private async request(path: string, options: RequestInit = {}) {
    const token = await getAuthToken();
    const res = await fetch(`${API_BASE}/analytics${path}`, {
      ...options,
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
        ...(options.headers || {}),
      },
    });
    if (!res.ok && res.status !== 202) {
      const body = await res.json().catch(() => ({}));
      throw new Error(body.message || `Request failed (${res.status})`);
    }
    return res.json();
  }

  async analyzeProject(deep = false) {
    const ctx = await getProjectContext();
    if (!ctx) {
      useAnalyticsStore.getState().setError('No project is open.');
      return;
    }
    const { setLoading, setDeepAnalyzing } = useAnalyticsStore.getState();
    deep ? setDeepAnalyzing(true) : setLoading(true);

    await this.ensureSocket(ctx.projectId);

    try {
      // Try to fetch cached results first for instant paint, then kick off a fresh scan.
      try {
        const cached = await this.request(`/${this.projectRoute(ctx.projectId)}`);
        if (cached?.data) useAnalyticsStore.getState().setAnalytics(cached.data);
      } catch {
        /* no cache yet, that's fine */
      }

      await this.request(`/${this.projectRoute(ctx.projectId)}/analyze`, {
        method: 'POST',
        body: JSON.stringify({ projectPath: ctx.projectPath, deep, watch: true }),
      });
      // Real result arrives asynchronously via the 'analytics:complete' socket event.
    } catch (err: any) {
      useAnalyticsStore.getState().setError(err.message || 'Failed to analyze project');
    }
  }

  async refresh() {
    const ctx = await getProjectContext();
    if (!ctx) return;
    useAnalyticsStore.getState().setLoading(true);
    await this.ensureSocket(ctx.projectId);
    try {
      await this.request(`/${this.projectRoute(ctx.projectId)}/refresh`, {
        method: 'POST',
        body: JSON.stringify({ projectPath: ctx.projectPath }),
      });
    } catch (err: any) {
      useAnalyticsStore.getState().setError(err.message || 'Failed to refresh analytics');
    }
  }

  async deepAnalyze() {
    return this.analyzeProject(true);
  }

  disconnect() {
    this.socket?.disconnect();
    this.socket = null;
    this.currentProjectId = null;
  }
}

export const analyticsService = new AnalyticsService();