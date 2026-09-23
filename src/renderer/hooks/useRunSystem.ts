// src/hooks/useRunSystem.ts

import { useCallback } from 'react';
import { RunManager } from '../services/runManager';

export function useRunSystem() {
  const runManager = RunManager.getInstance();

  const runCurrentFile = useCallback(async () => {
    return await runManager.runCurrentFile();
  }, [runManager]);

  const getCurrentSession = useCallback(() => {
    return runManager.getCurrentSession();
  }, [runManager]);

  const getSession = useCallback((sessionId: string) => {
    return runManager.getSession(sessionId);
  }, [runManager]);

  const getAllSessions = useCallback(() => {
    return runManager.getAllSessions();
  }, [runManager]);

  const clearSession = useCallback((sessionId: string) => {
    runManager.clearSession(sessionId);
  }, [runManager]);

  const clearAllSessions = useCallback(() => {
    runManager.clearAllSessions();
  }, [runManager]);

  const stopRun = useCallback(() => {
    runManager.stopRun();
  }, [runManager]);

  return {
    runCurrentFile,
    getCurrentSession,
    getSession,
    getAllSessions,
    clearSession,
    clearAllSessions,
    stopRun,
  };
}