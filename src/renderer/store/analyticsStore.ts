// src/renderer/store/analyticsStore.ts
import { create } from 'zustand';
import { ProjectAnalytics, AnalyticsProgress } from '../types/analytics';

type ConnectionStatus = 'connecting' | 'live' | 'offline';

interface AnalyticsState {
  analytics: ProjectAnalytics | null;
  isLoading: boolean;
  isDeepAnalyzing: boolean;
  progress: AnalyticsProgress | null;
  error: string | null;
  lastUpdated: number | null;
  connectionStatus: ConnectionStatus;

  setAnalytics: (analytics: ProjectAnalytics) => void;
  setLoading: (loading: boolean) => void;
  setDeepAnalyzing: (deep: boolean) => void;
  setProgress: (progress: AnalyticsProgress | null) => void;
  setError: (error: string | null) => void;
  setConnectionStatus: (status: ConnectionStatus) => void;
}

export const useAnalyticsStore = create<AnalyticsState>((set) => ({
  analytics: null,
  isLoading: false,
  isDeepAnalyzing: false,
  progress: null,
  error: null,
  lastUpdated: null,
  connectionStatus: 'connecting',

  setAnalytics: (analytics) =>
    set({
      analytics,
      isLoading: false,
      isDeepAnalyzing: false,
      progress: null,
      error: null,
      lastUpdated: Date.now(),
    }),
  setLoading: (isLoading) => set({ isLoading }),
  setDeepAnalyzing: (isDeepAnalyzing) => set({ isDeepAnalyzing }),
  setProgress: (progress) => set({ progress }),
  setError: (error) => set({ error, isLoading: false, isDeepAnalyzing: false }),
  setConnectionStatus: (connectionStatus) => set({ connectionStatus }),
}));