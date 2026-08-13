import React, { useEffect, useState } from "react";
import { ChevronDown, Plus, UserCircle } from "lucide-react";
import ProfileSidebar from "./ProfileSidebar";
import ProfileDetails from "./ProfileDetails";
import ProfileWizard from "../wizard/ProfileWizard";
import { useProfileSummaries, useProfiles } from "../store/useProfileStore";
import { ProfileStore } from "../store/ProfileStore";
import type { Profile } from "../types";

const ProfilesEditor: React.FC = () => {
  const profiles = useProfiles();
  const summaries = useProfileSummaries();
  const [selectedId, setSelectedId] = useState<string | null>(
    ProfileStore.getActiveId(),
  );
  const [wizardOpen, setWizardOpen] = useState(false);
  const [wizardCloneFromId, setWizardCloneFromId] = useState<string | null>(
    null,
  );

  // Keep a valid selection if the currently selected profile gets deleted
  // elsewhere, or on first mount before any explicit selection is made.
  useEffect(() => {
    if (selectedId && profiles.some((p) => p.id === selectedId)) return;
    setSelectedId(profiles[0]?.id ?? null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profiles]);

  const selectedProfile: Profile | undefined = profiles.find(
    (p) => p.id === selectedId,
  );

  const openWizard = (cloneFromId?: string) => {
    setWizardCloneFromId(cloneFromId ?? null);
    setWizardOpen(true);
  };

  const handleCreated = (created: Profile) => {
    setWizardOpen(false);
    setSelectedId(created.id);
  };

  const handleDeleted = () => {
    setSelectedId(ProfileStore.getActiveId());
  };

  return (
    <div
      className="h-full flex flex-col text-primary"
      style={{ background: "var(--vsc-editor-background, var(--vsc-side-bar-background))" }}
    >
      {/* Top Toolbar */}
      <div
        className="flex items-center justify-between px-3 py-2 flex-shrink-0"
        style={{
          borderBottom: "1px solid var(--vsc-side-bar-border)",
          background: "var(--vsc-side-bar-section-header-background)",
        }}
      >
        <div className="flex items-center gap-1.5 text-xs font-semibold">
          <UserCircle size={14} className="text-primary" />
          Profiles
        </div>
        <button
          onClick={() => openWizard()}
          className="flex items-center gap-1 px-2.5 py-1 rounded text-[11px] bg-primary/10 text-primary hover:bg-primary/20 transition-colors duration-100"
        >
          <Plus size={12} />
          New Profile
          <ChevronDown size={11} />
        </button>
      </div>

      {/* Body */}
      <div className="flex-1 flex min-h-0">
        <ProfileSidebar
          profiles={summaries}
          selectedId={selectedId}
          onSelect={setSelectedId}
        />
        {selectedProfile ? (
          <ProfileDetails
            key={selectedProfile.id}
            profile={selectedProfile}
            onRequestClone={(id) => openWizard(id)}
            onDeleted={handleDeleted}
          />
        ) : (
          <div className="flex-1 flex items-center justify-center text-xs text-secondary/50">
            Select a profile to see its details.
          </div>
        )}
      </div>

      {wizardOpen && (
        <ProfileWizard
          profiles={summaries}
          initialCloneFromId={wizardCloneFromId}
          onClose={() => setWizardOpen(false)}
          onCreated={handleCreated}
        />
      )}
    </div>
  );
};

export default ProfilesEditor;