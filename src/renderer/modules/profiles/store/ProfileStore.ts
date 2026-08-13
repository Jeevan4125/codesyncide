/**
 * ProfileStore
 * ------------
 * Persists VS Code style profiles to localStorage (mirrors the pattern used
 * by SettingsStore), exposes a subscribable CRUD API, and owns the notion of
 * "which profile is active". Switching the active profile pushes its
 * settings into SettingsStore immediately, without a restart.
 *
 * Electron builds can swap the two `loadFromStorage` / `persistToStorage`
 * helpers below for `window.electronAPI` / electron-store calls; every
 * caller in this module only ever goes through ProfileStore, so that swap
 * is a one-file change.
 */

import {
  NewProfileDraft,
  Profile,
  ProfileContents,
  ProfileItemKey,
  ProfileSummary,
  ProfileWorkspaceEntry,
  PROFILE_ITEM_ORDER,
} from "../types";
// Fixed import path - adjust based on your actual project structure
// Option 1: If SettingsStore is at the same level as profiles folder
import { SettingsStore } from "../../settings/store/SettingsStore";
// Option 2: If SettingsStore is in a shared store location
// import { SettingsStore } from "../../../stores/SettingsStore";
// Option 3: If using absolute paths (if configured in your project)
// import { SettingsStore } from "@/modules/settings/store/SettingsStore";
import { PROFILE_ICON_MAP } from "../components/profileIcons";

const STORAGE_KEY = "codesync.profiles.v1";
const ACTIVE_KEY = "codesync.profiles.activeId.v1";

type Listener = () => void;

function uid(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random()
    .toString(36)
    .slice(2, 8)}`;
}

function emptyContents(): ProfileContents {
  const contents = {} as ProfileContents;
  for (const key of PROFILE_ITEM_ORDER) {
    contents[key] = { data: {}, count: 0 };
  }
  return contents;
}

function seededContents(overrides: Partial<Record<ProfileItemKey, number>>): ProfileContents {
  const contents = emptyContents();
  for (const [key, count] of Object.entries(overrides) as [ProfileItemKey, number][]) {
    contents[key] = { data: {}, count };
  }
  return contents;
}

function buildDefaultProfiles(): Profile[] {
  const now = Date.now();
  const base = (
    partial: Omit<
      Profile,
      | "createdAt"
      | "updatedAt"
      | "isActive"
      | "isDefault"
      | "useForNewWindows"
      | "workspaces"
    > & { isActive?: boolean },
  ): Profile => ({
    createdAt: now,
    updatedAt: now,
    isDefault: partial.isActive ?? false,
    useForNewWindows: partial.isActive ?? false,
    workspaces: [],
    isActive: false,
    ...partial,
  });

  return [
    base({
      id: "default",
      name: "Default",
      icon: "User",
      color: "text-secondary",
      isBuiltIn: true,
      isActive: true,
      contents: seededContents({
        settings: 12,
        keyboardShortcuts: 4,
        extensions: 6,
      }),
    }),
    base({
      id: "development",
      name: "Development",
      icon: "Code2",
      color: "text-blue-400",
      isBuiltIn: false,
      contents: seededContents({
        settings: 18,
        extensions: 14,
        tasks: 5,
        snippets: 9,
      }),
    }),
    base({
      id: "web",
      name: "Web",
      icon: "Globe",
      color: "text-cyan-400",
      isBuiltIn: false,
      contents: seededContents({ settings: 10, extensions: 9, snippets: 6 }),
    }),
    base({
      id: "react",
      name: "React",
      icon: "Atom",
      color: "text-purple-400",
      isBuiltIn: false,
      contents: seededContents({ settings: 14, extensions: 11, snippets: 12 }),
    }),
    base({
      id: "nodejs",
      name: "Node.js",
      icon: "Hexagon",
      color: "text-green-400",
      isBuiltIn: false,
      contents: seededContents({ settings: 9, extensions: 7, tasks: 8 }),
    }),
    base({
      id: "python",
      name: "Python",
      icon: "Terminal",
      color: "text-yellow-400",
      isBuiltIn: false,
      contents: seededContents({ settings: 11, extensions: 8, tasks: 4 }),
    }),
    base({
      id: "ai",
      name: "AI",
      icon: "Sparkles",
      color: "text-pink-400",
      isBuiltIn: false,
      contents: seededContents({
        settings: 7,
        extensions: 5,
        mcpServers: 3,
        snippets: 4,
      }),
    }),
  ];
}

function safeParse(raw: string | null): Profile[] | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) return parsed as Profile[];
    return null;
  } catch {
    return null;
  }
}

function loadFromStorage(): Profile[] {
  if (typeof window === "undefined" || !window.localStorage) {
    return buildDefaultProfiles();
  }
  const parsed = safeParse(window.localStorage.getItem(STORAGE_KEY));
  if (!parsed || parsed.length === 0) {
    return buildDefaultProfiles();
  }
  // Backfill/repair fields for data saved by older builds (or hand-edited),
  // so a corrupted or partial record can't crash the profiles UI later -
  // e.g. an unrecognized `icon` used to reach PROFILE_ICON_MAP[...] directly
  // and throw on destructuring, blanking the whole screen.
  const VALID_ICONS = new Set(Object.keys(PROFILE_ICON_MAP));
  return parsed
    .filter((p): p is Profile => !!p && typeof p === "object" && !!p.id)
    .map((p) => ({
      ...p,
      name: typeof p.name === "string" && p.name.trim() ? p.name : "Profile",
      icon: VALID_ICONS.has(p.icon as string) ? p.icon : "User",
      color: typeof p.color === "string" && p.color ? p.color : "text-secondary",
      workspaces: Array.isArray(p.workspaces) ? p.workspaces : [],
      contents: { ...emptyContents(), ...p.contents },
    }));
}

function persistToStorage(profiles: Profile[]): void {
  if (typeof window === "undefined" || !window.localStorage) return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(profiles));
  } catch {
    // Storage full/unavailable - in-memory state still works for this session.
  }
}

function loadActiveId(profiles: Profile[]): string {
  if (typeof window !== "undefined" && window.localStorage) {
    const stored = window.localStorage.getItem(ACTIVE_KEY);
    if (stored && profiles.some((p) => p.id === stored)) return stored;
  }
  const flagged = profiles.find((p) => p.isActive);
  return flagged ? flagged.id : profiles[0]?.id ?? "default";
}

function persistActiveId(id: string): void {
  if (typeof window === "undefined" || !window.localStorage) return;
  try {
    window.localStorage.setItem(ACTIVE_KEY, id);
  } catch {
    // ignore
  }
}

class ProfileStoreImpl {
  private profiles: Profile[];
  private activeId: string;
  private listeners: Set<Listener> = new Set();
  private summariesCache: ProfileSummary[] | null = null;

  constructor() {
    this.profiles = loadFromStorage();
    this.activeId = loadActiveId(this.profiles);
    this.profiles = this.profiles.map((p) => ({
      ...p,
      isActive: p.id === this.activeId,
    }));
    persistToStorage(this.profiles);
    persistActiveId(this.activeId);
  }

  // ---- reads ----------------------------------------------------------

  getAll(): Profile[] {
    return this.profiles;
  }

  getSummaries(): ProfileSummary[] {
    // useSyncExternalStore requires getSnapshot to return the SAME
    // reference until something actually changes, or React re-renders
    // forever trying to reconcile a "new" snapshot every time. Building a
    // fresh array on every call (as this used to) broke that contract.
    if (!this.summariesCache) {
      this.summariesCache = this.profiles.map((p) => ({
        id: p.id,
        name: p.name,
        icon: p.icon,
        color: p.color,
        isBuiltIn: p.isBuiltIn,
        isActive: p.id === this.activeId,
        isDefault: p.isDefault,
      }));
    }
    return this.summariesCache;
  }

  get(id: string): Profile | undefined {
    return this.profiles.find((p) => p.id === id);
  }

  getActive(): Profile {
    return (
      this.profiles.find((p) => p.id === this.activeId) ?? this.profiles[0]
    );
  }

  getActiveId(): string {
    return this.activeId;
  }

  search(query: string): Profile[] {
    const q = query.trim().toLowerCase();
    if (!q) return this.profiles;
    return this.profiles.filter((p) => p.name.toLowerCase().includes(q));
  }

  // ---- mutations --------------------------------------------------------

  create(draft: NewProfileDraft): Profile {
    const now = Date.now();
    let contents: ProfileContents = emptyContents();
    let workspaces: ProfileWorkspaceEntry[] = [];

    if (draft.mode === "clone" && draft.cloneFromId) {
      const source = this.get(draft.cloneFromId);
      if (source) {
        contents = JSON.parse(JSON.stringify(source.contents));
        workspaces = JSON.parse(JSON.stringify(source.workspaces));
      }
    } else if (draft.mode === "import" && draft.importedProfile) {
      contents = JSON.parse(JSON.stringify(draft.importedProfile.contents));
      workspaces = JSON.parse(
        JSON.stringify(draft.importedProfile.workspaces ?? []),
      );
    }

    // Zero out any section the user didn't opt into including.
    for (const key of PROFILE_ITEM_ORDER) {
      if (!draft.includedItems.includes(key)) {
        contents[key] = { data: {}, count: 0 };
      }
    }

    const profile: Profile = {
      id: uid("profile"),
      name: draft.name.trim() || "New Profile",
      icon: draft.icon,
      color: draft.color,
      isBuiltIn: false,
      isActive: false,
      isDefault: false,
      useForNewWindows: false,
      createdAt: now,
      updatedAt: now,
      contents,
      workspaces,
    };

    this.profiles = [...this.profiles, profile];
    this.commit();
    return profile;
  }

  rename(id: string, name: string): void {
    this.update(id, { name: name.trim() || this.get(id)?.name || "Profile" });
  }

  duplicate(id: string): Profile | undefined {
    const source = this.get(id);
    if (!source) return undefined;
    const now = Date.now();
    const copy: Profile = {
      ...JSON.parse(JSON.stringify(source)),
      id: uid("profile"),
      name: `${source.name} (Copy)`,
      isBuiltIn: false,
      isActive: false,
      isDefault: false,
      useForNewWindows: false,
      createdAt: now,
      updatedAt: now,
    };
    this.profiles = [...this.profiles, copy];
    this.commit();
    return copy;
  }

  delete(id: string): void {
    const target = this.get(id);
    if (!target || target.isBuiltIn) return; // Built-in profile can't be deleted.

    this.profiles = this.profiles.filter((p) => p.id !== id);

    if (this.activeId === id) {
      const fallback =
        this.profiles.find((p) => p.isBuiltIn) ?? this.profiles[0];
      if (fallback) this.setActive(fallback.id);
    }
    this.commit();
  }

  update(id: string, patch: Partial<Profile>): void {
    this.profiles = this.profiles.map((p) =>
      p.id === id ? { ...p, ...patch, updatedAt: Date.now() } : p,
    );
    this.commit();
  }

  setActive(id: string): void {
    if (!this.get(id)) return;
    this.activeId = id;
    this.profiles = this.profiles.map((p) => ({
      ...p,
      isActive: p.id === id,
    }));
    persistActiveId(id);
    this.applyProfileToApp(id);
    this.commit();
  }

  deactivate(): void {
    const fallback = this.profiles.find((p) => p.isBuiltIn);
    if (fallback) this.setActive(fallback.id);
  }

  setAsDefault(id: string): void {
    this.profiles = this.profiles.map((p) => ({
      ...p,
      isDefault: p.id === id,
      useForNewWindows: p.id === id ? true : p.useForNewWindows,
    }));
    this.commit();
  }

  setUseForNewWindows(id: string, value: boolean): void {
    this.update(id, { useForNewWindows: value });
  }

  addWorkspace(id: string, entry: Omit<ProfileWorkspaceEntry, "id">): void {
    const profile = this.get(id);
    if (!profile) return;
    const workspaces = [
      ...profile.workspaces,
      { ...entry, id: uid("workspace") },
    ];
    this.update(id, { workspaces });
  }

  removeWorkspace(id: string, workspaceId: string): void {
    const profile = this.get(id);
    if (!profile) return;
    this.update(id, {
      workspaces: profile.workspaces.filter((w) => w.id !== workspaceId),
    });
  }

  toggleSection(id: string, key: ProfileItemKey): void {
    const profile = this.get(id);
    if (!profile) return;
    const section = profile.contents[key];
    this.update(id, {
      contents: {
        ...profile.contents,
        [key]: { ...section, count: section.count === 0 ? 1 : 0 },
      },
    });
  }

  // ---- import / export ---------------------------------------------------

  exportProfile(id: string): string {
    const profile = this.get(id);
    if (!profile) throw new Error(`Profile "${id}" not found`);
    return JSON.stringify(profile, null, 2);
  }

  /** Validates the raw JSON text; throws a human-readable error on failure. */
  parseImport(raw: string): Profile {
    let parsed: unknown;
    try {
      parsed = JSON.parse(raw);
    } catch {
      throw new Error("That file isn't valid JSON.");
    }
    if (!parsed || typeof parsed !== "object") {
      throw new Error("That file doesn't contain a profile object.");
    }
    const candidate = parsed as Partial<Profile>;
    if (!candidate.name || typeof candidate.name !== "string") {
      throw new Error('The profile is missing a "name" field.');
    }
    if (!candidate.contents || typeof candidate.contents !== "object") {
      throw new Error('The profile is missing a "contents" field.');
    }
    return {
      id: uid("profile"),
      name: candidate.name,
      icon: (candidate.icon as Profile["icon"]) ?? "User",
      color: candidate.color ?? "text-secondary",
      isBuiltIn: false,
      isActive: false,
      isDefault: false,
      useForNewWindows: false,
      createdAt: Date.now(),
      updatedAt: Date.now(),
      contents: { ...emptyContents(), ...candidate.contents },
      workspaces: candidate.workspaces ?? [],
    };
  }

  importAndCreate(raw: string): Profile {
    const parsedProfile = this.parseImport(raw);
    this.profiles = [...this.profiles, parsedProfile];
    this.commit();
    return parsedProfile;
  }

  // ---- internal -----------------------------------------------------------

  /**
   * Pushes the profile's stored settings into SettingsStore so switching
   * profiles updates theme/settings live, without an app restart. Phase 3
   * mock: only the settings the profile actually stores are applied, and
   * unknown keys are ignored by SettingsStore's schema lookup.
   */
  private applyProfileToApp(id: string): void {
    const profile = this.get(id);
    if (!profile) return;
    const storedSettings = profile.contents.settings?.data ?? {};
    if (Object.keys(storedSettings).length > 0) {
      const asSettingsMap = storedSettings as Record<
        string,
        boolean | string | number
      >;
      SettingsStore.setAllUser(asSettingsMap);
    }
  }

  private commit(): void {
    this.summariesCache = null;
    persistToStorage(this.profiles);
    this.notify();
  }

  subscribe(listener: Listener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private notify(): void {
    this.listeners.forEach((l) => l());
  }
}

export const ProfileStore = new ProfileStoreImpl();