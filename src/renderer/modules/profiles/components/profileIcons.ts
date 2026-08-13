import {
  Layers,
  Globe,
  Atom,
  Hexagon,
  Terminal,
  Sparkles,
  Code2,
  Server,
  User,
} from "lucide-react";
import type { ProfileIconDef, ProfileIconName } from "../types";

export const PROFILE_ICON_MAP: Record<ProfileIconName, ProfileIconDef> = {
  Layers: { name: "Layers", Icon: Layers },
  Globe: { name: "Globe", Icon: Globe },
  Atom: { name: "Atom", Icon: Atom },
  Hexagon: { name: "Hexagon", Icon: Hexagon },
  Terminal: { name: "Terminal", Icon: Terminal },
  Sparkles: { name: "Sparkles", Icon: Sparkles },
  Code2: { name: "Code2", Icon: Code2 },
  Server: { name: "Server", Icon: Server },
  User: { name: "User", Icon: User },
};

export const PROFILE_ICON_LIST: ProfileIconDef[] = Object.values(
  PROFILE_ICON_MAP,
);

/**
 * Safe lookup for PROFILE_ICON_MAP. Profiles are persisted to localStorage,
 * so a profile saved by an older build (or edited/imported by hand) can have
 * an `icon` value that isn't a valid ProfileIconName. A raw
 * `PROFILE_ICON_MAP[profile.icon]` in that case is `undefined`, and
 * destructuring `{ Icon }` from it throws - which, with no error boundary
 * around the profiles UI, blanks the entire screen. This always returns a
 * valid icon def instead.
 */
export function getProfileIcon(name: string | undefined | null): ProfileIconDef {
  if (name && name in PROFILE_ICON_MAP) {
    return PROFILE_ICON_MAP[name as ProfileIconName];
  }
  return PROFILE_ICON_MAP.User;
}