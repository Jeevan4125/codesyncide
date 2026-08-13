import React, { useMemo, useState } from "react";
import { Search, X } from "lucide-react";
import type { ProfileSummary } from "../types";
import ProfileCard from "./ProfileCard";

interface ProfileSidebarProps {
  profiles: ProfileSummary[];
  selectedId: string | null;
  onSelect: (id: string) => void;
}

const ProfileSidebar: React.FC<ProfileSidebarProps> = ({
  profiles,
  selectedId,
  onSelect,
}) => {
  const [query, setQuery] = useState("");

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return profiles;
    return profiles.filter((p) => p.name.toLowerCase().includes(q));
  }, [profiles, query]);

  return (
    <div
      className="w-[220px] flex-shrink-0 flex flex-col h-full"
      style={{
        borderRight: "1px solid var(--vsc-side-bar-border)",
        background: "var(--vsc-editor-background, var(--vsc-side-bar-background))",
      }}
    >
      <div
        className="p-2"
        style={{ borderBottom: "1px solid var(--vsc-side-bar-border)" }}
      >
        <div className="relative">
          <Search
            size={12}
            className="absolute left-2 top-1/2 -translate-y-1/2 text-secondary/50"
          />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search profiles"
            className="w-full text-[11px] text-primary placeholder:text-secondary/40 rounded pl-6 pr-6 py-1.5 outline-none focus:ring-1 focus:ring-primary/40"
            style={{
              background: "var(--vsc-input-background, var(--vsc-side-bar-section-header-background))",
              border: "1px solid var(--vsc-side-bar-border)",
            }}
          />
          {query && (
            <button
              onClick={() => setQuery("")}
              className="absolute right-1.5 top-1/2 -translate-y-1/2 text-secondary/50 hover:text-secondary"
            >
              <X size={11} />
            </button>
          )}
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-1.5 space-y-0.5 scrollbar-thin scrollbar-thumb-border scrollbar-track-transparent">
        {filtered.length === 0 ? (
          <p className="text-[10px] text-secondary/40 text-center py-4">
            No profiles match "{query}"
          </p>
        ) : (
          filtered.map((profile) => (
            <ProfileCard
              key={profile.id}
              profile={profile}
              isSelected={profile.id === selectedId}
              onSelect={() => onSelect(profile.id)}
            />
          ))
        )}
      </div>
    </div>
  );
};

export default ProfileSidebar;