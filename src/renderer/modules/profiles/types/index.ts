import type { ComponentType } from "react";
import type { LucideProps } from "lucide-react";

export type ProfileIconName =
  | "Layers"
  | "Globe"
  | "Atom"
  | "Hexagon"
  | "Terminal"
  | "Sparkles"
  | "Code2"
  | "Server"
  | "User";

export type ProfileItemKey =
  | "settings"
  | "keyboardShortcuts"
  | "extensions"
  | "tasks"
  | "snippets"
  | "mcpServers"
  | "globalState"
  | "workspaceState";

export interface ProfileSectionContent {
  /** Free-form serialized payload for this section (mock/opaque in Phase 3). */
  data: Record<string, unknown>;
  /** Number of entries, shown as a count badge next to the section header. */
  count: number;
}

export type ProfileContents = Record<ProfileItemKey, ProfileSectionContent>;

export type WorkspaceHost = "Local" | "Remote";

export interface ProfileWorkspaceEntry {
  id: string;
  host: WorkspaceHost;
  path: string;
}

export interface Profile {
  id: string;
  name: string;
  icon: ProfileIconName;
  /** Tailwind color token, e.g. "text-blue-400". */
  color: string;
  isBuiltIn: boolean;
  isActive: boolean;
  isDefault: boolean;
  useForNewWindows: boolean;
  createdAt: number;
  updatedAt: number;
  contents: ProfileContents;
  workspaces: ProfileWorkspaceEntry[];
}

export interface ProfileSummary {
  id: string;
  name: string;
  icon: ProfileIconName;
  color: string;
  isBuiltIn: boolean;
  isActive: boolean;
  isDefault: boolean;
}

/** What a "New Profile" wizard run produces before ProfileStore.create() runs. */
export interface NewProfileDraft {
  mode: "empty" | "clone" | "import";
  name: string;
  icon: ProfileIconName;
  color: string;
  cloneFromId?: string;
  importedProfile?: Profile;
  includedItems: ProfileItemKey[];
}

export interface ProfileIconDef {
  name: ProfileIconName;
  Icon: ComponentType<LucideProps>;
}

export const PROFILE_ITEM_LABELS: Record<ProfileItemKey, string> = {
  settings: "Settings",
  keyboardShortcuts: "Keyboard Shortcuts",
  extensions: "Extensions",
  tasks: "Tasks",
  snippets: "Snippets",
  mcpServers: "MCP Servers",
  globalState: "Global State",
  workspaceState: "Workspace State",
};

export const PROFILE_ITEM_ORDER: ProfileItemKey[] = [
  "settings",
  "keyboardShortcuts",
  "extensions",
  "tasks",
  "snippets",
  "mcpServers",
  "globalState",
  "workspaceState",
];

export const PROFILE_COLORS: string[] = [
  "text-blue-400",
  "text-green-400",
  "text-purple-400",
  "text-yellow-400",
  "text-red-400",
  "text-orange-400",
  "text-pink-400",
  "text-cyan-400",
  "text-secondary",
];