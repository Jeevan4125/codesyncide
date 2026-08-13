import { useCallback, useSyncExternalStore } from "react";
import { ProfileStore } from "./ProfileStore";
import type { Profile, ProfileSummary } from "../types";

/** Re-renders whenever any profile (or the active profile) changes. */
export function useProfiles(): Profile[] {
  return useSyncExternalStore(
    useCallback((onChange) => ProfileStore.subscribe(onChange), []),
    () => ProfileStore.getAll(),
    () => ProfileStore.getAll(),
  );
}

export function useProfileSummaries(): ProfileSummary[] {
  return useSyncExternalStore(
    useCallback((onChange) => ProfileStore.subscribe(onChange), []),
    () => ProfileStore.getSummaries(),
    () => ProfileStore.getSummaries(),
  );
}

export function useActiveProfile(): Profile {
  return useSyncExternalStore(
    useCallback((onChange) => ProfileStore.subscribe(onChange), []),
    () => ProfileStore.getActive(),
    () => ProfileStore.getActive(),
  );
}

export function useProfile(id: string | null): Profile | undefined {
  return useSyncExternalStore(
    useCallback((onChange) => ProfileStore.subscribe(onChange), []),
    () => (id ? ProfileStore.get(id) : undefined),
    () => (id ? ProfileStore.get(id) : undefined),
  );
}