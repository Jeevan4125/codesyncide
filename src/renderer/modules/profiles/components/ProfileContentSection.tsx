import React, { useState } from "react";
import { ChevronRight, ChevronDown } from "lucide-react";
import type { ProfileItemKey, ProfileSectionContent } from "../types";
import { PROFILE_ITEM_LABELS } from "../types";

interface ProfileContentSectionProps {
  itemKey: ProfileItemKey;
  content: ProfileSectionContent;
  defaultExpanded?: boolean;
}

const ProfileContentSection: React.FC<ProfileContentSectionProps> = ({
  itemKey,
  content,
  defaultExpanded = false,
}) => {
  const [expanded, setExpanded] = useState(defaultExpanded);

  return (
    <div
      className="rounded overflow-hidden"
      style={{ border: "1px solid var(--vsc-side-bar-border)" }}
    >
      <button
        onClick={() => setExpanded((v) => !v)}
        className="w-full flex items-center justify-between px-2.5 py-1.5 text-[11px] text-primary hover:bg-btn-hover transition-colors duration-100"
      >
        <span className="flex items-center gap-1.5">
          {expanded ? (
            <ChevronDown size={12} className="text-secondary" />
          ) : (
            <ChevronRight size={12} className="text-secondary" />
          )}
          {PROFILE_ITEM_LABELS[itemKey]}
        </span>
        <span className="text-[10px] text-secondary/50 bg-btn-hover px-1.5 py-0.5 rounded-full">
          {content.count}
        </span>
      </button>
      {expanded && (
        <div
          className="px-3 py-2 text-[10px] text-secondary/60"
          style={{
            borderTop: "1px solid var(--vsc-side-bar-border)",
            background: "var(--vsc-editor-background, var(--vsc-side-bar-background))",
          }}
        >
          {content.count === 0 ? (
            <p>Nothing stored in this profile for {PROFILE_ITEM_LABELS[itemKey]} yet.</p>
          ) : (
            <p>
              {content.count} item{content.count === 1 ? "" : "s"} saved to
              this profile.
            </p>
          )}
        </div>
      )}
    </div>
  );
};

export default ProfileContentSection;