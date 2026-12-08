import { useEffect, useRef, useState } from 'react';

const STORAGE_KEY = 'c2x.coding-activity';
const IDLE_THRESHOLD_MS = 2 * 60 * 1000;
const TICK_INTERVAL_MS = 1000;

export type CodingActivityStatus = 'Active' | 'Idle' | 'Paused';

export interface CodingActivity {
  todayMs: number;
  sessionMs: number;
  idleMs: number;
  status: CodingActivityStatus;
  sessionHistory: Array<{ startedAt: string; durationMs: number }>;
}

interface StoredActivity {
  date: string;
  totalMs: number;
  history: Array<{ startedAt: string; durationMs: number }>;
}

const getLocalDate = () => {
  const date = new Date();
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(
    date.getDate(),
  ).padStart(2, '0')}`;
};

const loadStoredActivity = (): StoredActivity => {
  const today = getLocalDate();
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (!stored) return { date: today, totalMs: 0, history: [] };
    const parsed = JSON.parse(stored) as Partial<StoredActivity>;
    if (parsed.date !== today || typeof parsed.totalMs !== 'number' || parsed.totalMs < 0) {
      return { date: today, totalMs: 0, history: [] };
    }
    return { date: today, totalMs: parsed.totalMs, history: Array.isArray(parsed.history) ? parsed.history : [] };
  } catch (error) {
    console.error('[CodingActivity] Failed to load persisted activity:', error);
    return { date: today, totalMs: 0, history: [] };
  }
};

const persistActivity = (activity: StoredActivity) => {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(activity));
  } catch (error) {
    console.error('[CodingActivity] Failed to persist activity:', error);
  }
};

export const useCodingActivity = (): CodingActivity => {
  const [activity, setActivity] = useState<CodingActivity>(() => {
    const stored = loadStoredActivity();
    return {
    todayMs: stored.totalMs,
    sessionMs: 0,
    idleMs: 0,
    status: 'Active',
    sessionHistory: stored.history,
  };
  });
  const sessionStartedAtRef = useRef(new Date().toISOString());
  const idleStartedAtRef = useRef<number | null>(null);
  const idleTotalRef = useRef(0);
  const sessionHistoryRef = useRef(activity.sessionHistory);
  const storedTotalRef = useRef(activity.todayMs);
  const sessionTotalRef = useRef(0);
  const activeSinceRef = useRef(Date.now());
  const lastMeaningfulActivityRef = useRef(Date.now());
  const statusRef = useRef<CodingActivityStatus>('Active');

  useEffect(() => {
    const refresh = (nextStatus?: CodingActivityStatus) => {
      const now = Date.now();
      const isActive = statusRef.current === 'Active';
      const activeElapsed = isActive ? now - activeSinceRef.current : 0;
      const nextActivity = nextStatus ?? statusRef.current;
      const todayMs = storedTotalRef.current + activeElapsed;
      setActivity({
        todayMs,
        sessionMs: sessionTotalRef.current + activeElapsed,
        idleMs: idleTotalRef.current + (idleStartedAtRef.current ? now - idleStartedAtRef.current : 0),
        status: nextActivity,
        sessionHistory: sessionHistoryRef.current,
      });
      persistActivity({ date: getLocalDate(), totalMs: todayMs, history: sessionHistoryRef.current });
    };

    const pause = (status: 'Idle' | 'Paused') => {
      if (statusRef.current === 'Active') {
        const elapsed = Math.max(0, Date.now() - activeSinceRef.current);
        storedTotalRef.current += elapsed;
        sessionTotalRef.current += elapsed;
        sessionHistoryRef.current = [
          { startedAt: sessionStartedAtRef.current, durationMs: sessionTotalRef.current },
          ...sessionHistoryRef.current,
        ].slice(0, 10);
        persistActivity({
          date: getLocalDate(),
          totalMs: storedTotalRef.current,
          history: sessionHistoryRef.current,
        });
      }
      statusRef.current = status;
      if (status === 'Idle') idleStartedAtRef.current = Date.now();
      refresh(status);
    };

    const markMeaningfulActivity = () => {
      const now = Date.now();
      lastMeaningfulActivityRef.current = now;
      if (document.visibilityState !== 'visible') return;
      if (statusRef.current !== 'Active') {
        if (idleStartedAtRef.current) {
          idleTotalRef.current += now - idleStartedAtRef.current;
          idleStartedAtRef.current = null;
        }
        statusRef.current = 'Active';
        activeSinceRef.current = now;
        sessionStartedAtRef.current = new Date(now).toISOString();
        sessionTotalRef.current = 0;
      }
      refresh('Active');
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        pause('Paused');
      } else {
        markMeaningfulActivity();
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (!event.ctrlKey && !event.altKey && !event.metaKey && !event.isComposing) {
        markMeaningfulActivity();
      }
    };

    const intervalId = window.setInterval(() => {
      if (getLocalDate() !== loadStoredActivity().date) {
        storedTotalRef.current = 0;
        sessionTotalRef.current = 0;
        idleTotalRef.current = 0;
        sessionHistoryRef.current = [];
        activeSinceRef.current = Date.now();
      }
      if (
        document.visibilityState === 'visible' &&
        statusRef.current === 'Active' &&
        Date.now() - lastMeaningfulActivityRef.current >= IDLE_THRESHOLD_MS
      ) {
        pause('Idle');
      } else {
        refresh();
      }
    }, TICK_INTERVAL_MS);

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('pointerdown', markMeaningfulActivity, { passive: true });
    window.addEventListener('focus', markMeaningfulActivity);
    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      window.clearInterval(intervalId);
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('pointerdown', markMeaningfulActivity);
      window.removeEventListener('focus', markMeaningfulActivity);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      pause('Paused');
    };
  }, []);

  return activity;
};

export const formatCodingDuration = (durationMs: number) => {
  const totalSeconds = Math.max(0, Math.floor(durationMs / 1000));
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:${String(
    seconds,
  ).padStart(2, '0')}`;
};

export const formatDailyDuration = (durationMs: number) => {
  const totalMinutes = Math.floor(Math.max(0, durationMs) / 60000);
  return `${Math.floor(totalMinutes / 60)}h ${String(totalMinutes % 60).padStart(2, '0')}m`;
};
