// src/renderer/store/analyticsStore.ts

import { create } from 'zustand';
import { ProjectAnalytics, DeveloperRecommendation } from '../types/analytics';

interface AnalyticsState {
  analytics: ProjectAnalytics | null;
  isLoading: boolean;
  isDeepAnalyzing: boolean;
  error: string | null;
  lastUpdated: number | null;
  selectedFile: string | null;
  selectedMetric: string | null;
}

interface AnalyticsActions {
  setAnalytics: (analytics: ProjectAnalytics) => void;
  setLoading: (isLoading: boolean) => void;
  setDeepAnalyzing: (isDeepAnalyzing: boolean) => void;
  setError: (error: string | null) => void;
  setSelectedFile: (filePath: string | null) => void;
  setSelectedMetric: (metric: string | null) => void;
  clear: () => void;
  updateRecommendations: (recommendations: DeveloperRecommendation[]) => void;
}

type AnalyticsStore = AnalyticsState & AnalyticsActions;

const initialState: AnalyticsState = {
  analytics: null,
  isLoading: false,
  isDeepAnalyzing: false,
  error: null,
  lastUpdated: null,
  selectedFile: null,
  selectedMetric: null,
};

export const useAnalyticsStore = create<AnalyticsStore>((set, get) => ({
  ...initialState,

  setAnalytics: (analytics) => set({ 
    analytics, 
    lastUpdated: Date.now(),
    error: null 
  }),

  setLoading: (isLoading) => set({ isLoading }),

  setDeepAnalyzing: (isDeepAnalyzing) => set({ isDeepAnalyzing }),

  setError: (error) => set({ error }),

  setSelectedFile: (filePath) => set({ selectedFile: filePath }),

  setSelectedMetric: (metric) => set({ selectedMetric: metric }),

  clear: () => set(initialState),

  updateRecommendations: (recommendations) => {
    const state = get();
    if (state.analytics) {
      set({
        analytics: {
          ...state.analytics,
          recommendations,
        },
      });
    }
  },
}));