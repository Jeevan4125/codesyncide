import { create } from "zustand";
import type { GitStatusResult } from "../electron.d";

export interface GitOutputEntry {
  id: string;
  command: string;
  output: string;
  success: boolean;
  createdAt: number;
}

interface GitStoreState {
  status: GitStatusResult | null;
  isDisabled: boolean;
  isRefreshing: boolean;
  error: string | null;
  output: GitOutputEntry[];
  setDisabled: (disabled: boolean) => void;
  refresh: (workspacePath: string | null) => Promise<GitStatusResult | null>;
  addOutput: (command: string, output: string, success: boolean) => void;
}

const STATUS_TIMEOUT_MS = 30000;
let activeRequestId = 0;
let pendingRefresh: { workspacePath: string; promise: Promise<GitStatusResult | null> } | null = null;

export const useGitStore = create<GitStoreState>((set, get) => ({
  status: null,
  isDisabled: false,
  isRefreshing: false,
  error: null,
  output: [],
  setDisabled: (isDisabled) => set({ isDisabled, ...(isDisabled ? { isRefreshing: false } : {}) }),
  refresh: (workspacePath) => {
    if (get().isDisabled) return Promise.resolve(null);
    if (!workspacePath) {
      activeRequestId += 1;
      pendingRefresh = null;
      set({ status: null, error: null, isRefreshing: false });
      return Promise.resolve(null);
    }

    if (pendingRefresh?.workspacePath === workspacePath) return pendingRefresh.promise;

    const git = window.electronAPI?.git;
    if (!git) {
      const message = "Git integration is only available in the C2X desktop app.";
      set({ status: null, error: message, isRefreshing: false });
      return Promise.resolve(null);
    }

    const requestId = ++activeRequestId;
    set({ isRefreshing: true, error: null });
    let timeoutId: number | undefined;
    const promise = (async () => {
      try {
        const result = await Promise.race([
          git.status(workspacePath),
          new Promise<never>((_resolve, reject) => {
            timeoutId = window.setTimeout(() => reject(new Error(`Git status timed out after ${STATUS_TIMEOUT_MS / 1000} seconds.`)), STATUS_TIMEOUT_MS);
          }),
        ]);
        if (requestId !== activeRequestId) return null;
        if (!result.success) {
          set({ status: null, error: result.error || "Unable to read Git status.", isRefreshing: false });
          return null;
        }
        set({ status: result, error: null, isRefreshing: false });
        return result;
      } catch (error) {
        const message = error instanceof Error ? error.message : "Unable to read Git status.";
        if (requestId === activeRequestId) set({ status: null, error: message, isRefreshing: false });
        return null;
      } finally {
        if (timeoutId !== undefined) window.clearTimeout(timeoutId);
      }
    })();
    pendingRefresh = { workspacePath, promise };
    void promise.finally(() => {
      if (pendingRefresh?.promise === promise) pendingRefresh = null;
    });
    return promise;
  },
  addOutput: (command, output, success) => {
    set((state) => ({
      output: [
        { id: `${Date.now()}-${Math.random().toString(16).slice(2)}`, command, output, success, createdAt: Date.now() },
        ...state.output,
      ].slice(0, 100),
    }));
  },
}));