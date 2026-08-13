import React, { useRef, useState } from "react";
import {
  Check,
  Copy,
  Download,
  Pencil,
  Star,
  Trash2,
  Upload,
  PlayCircle,
  PauseCircle,
} from "lucide-react";
import type { Profile, ProfileItemKey, WorkspaceHost } from "../types";
import { PROFILE_ITEM_ORDER } from "../types";
import { getProfileIcon } from "./profileIcons";
import ProfileContentSection from "./ProfileContentSection";
import WorkspaceTable from "./WorkspaceTable";
import { ProfileStore } from "../store/ProfileStore";

interface ProfileDetailsProps {
  profile: Profile;
  onRequestClone: (profileId: string) => void;
  onDeleted: () => void;
}

const ProfileDetails: React.FC<ProfileDetailsProps> = ({
  profile,
  onRequestClone,
  onDeleted,
}) => {
  const [isRenaming, setIsRenaming] = useState(false);
  const [nameDraft, setNameDraft] = useState(profile.name);
  const importInputRef = useRef<HTMLInputElement>(null);
  const [importError, setImportError] = useState<string | null>(null);

  const { Icon } = getProfileIcon(profile.icon);

  const commitRename = () => {
    if (nameDraft.trim() && nameDraft.trim() !== profile.name) {
      ProfileStore.rename(profile.id, nameDraft.trim());
    }
    setIsRenaming(false);
  };

  const handleDuplicate = () => {
    ProfileStore.duplicate(profile.id);
  };

  const handleDelete = () => {
    if (profile.isBuiltIn) return;
    const confirmed = window.confirm(
      `Delete profile "${profile.name}"? This can't be undone.`,
    );
    if (!confirmed) return;
    ProfileStore.delete(profile.id);
    onDeleted();
  };

  const handleActivate = () => {
    ProfileStore.setActive(profile.id);
  };

  const handleDeactivate = () => {
    ProfileStore.deactivate();
  };

  const handleSetDefault = () => {
    ProfileStore.setAsDefault(profile.id);
  };

  const handleExport = () => {
    const json = ProfileStore.exportProfile(profile.id);
    const blob = new Blob([json], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${profile.name.replace(/\s+/g, "-").toLowerCase()}.profile.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportClick = () => importInputRef.current?.click();

  const handleImportFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      try {
        const text = ev.target?.result as string;
        ProfileStore.importAndCreate(text);
        setImportError(null);
      } catch (err) {
        setImportError(
          err instanceof Error ? err.message : "Failed to import profile.",
        );
      }
      e.target.value = "";
    };
    reader.readAsText(file);
  };

  const handleAddWorkspace = (entry: { host: WorkspaceHost; path: string }) => {
    ProfileStore.addWorkspace(profile.id, entry);
  };

  const handleRemoveWorkspace = (workspaceId: string) => {
    ProfileStore.removeWorkspace(profile.id, workspaceId);
  };

  return (
    <div className="flex-1 overflow-y-auto scrollbar-thin scrollbar-thumb-border scrollbar-track-transparent">
      {/* Header */}
      <div
        className="px-4 pt-4 pb-3"
        style={{ borderBottom: "1px solid var(--vsc-side-bar-border)" }}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div
              className={`w-9 h-9 rounded-lg bg-btn-hover flex items-center justify-center flex-shrink-0 ${profile.color}`}
            >
              <Icon size={18} />
            </div>
            <div className="min-w-0">
              {isRenaming ? (
                <input
                  autoFocus
                  value={nameDraft}
                  onChange={(e) => setNameDraft(e.target.value)}
                  onBlur={commitRename}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") commitRename();
                    if (e.key === "Escape") {
                      setNameDraft(profile.name);
                      setIsRenaming(false);
                    }
                  }}
                  className="text-sm font-semibold text-primary rounded px-1.5 py-0.5 outline-none focus:ring-1 focus:ring-primary/40 w-full"
                  style={{
                    background: "var(--vsc-input-background, var(--vsc-side-bar-section-header-background))",
                    border: "1px solid var(--vsc-side-bar-border)",
                  }}
                />
              ) : (
                <h2 className="text-sm font-semibold text-primary truncate flex items-center gap-1.5">
                  {profile.name}
                  {!profile.isBuiltIn && (
                    <button
                      onClick={() => setIsRenaming(true)}
                      className="opacity-50 hover:opacity-100 transition-opacity"
                      title="Rename"
                    >
                      <Pencil size={11} />
                    </button>
                  )}
                </h2>
              )}
              <div className="flex items-center gap-1.5 mt-0.5">
                <span className="text-[10px] text-secondary/60">
                  {profile.isBuiltIn ? "Built-in" : "Custom"}
                </span>
                {profile.isActive && (
                  <span className="flex items-center gap-0.5 text-[10px] text-green-400 bg-green-500/10 px-1.5 py-0.5 rounded-full">
                    <Check size={9} />
                    Active
                  </span>
                )}
                {profile.isDefault && (
                  <span className="flex items-center gap-0.5 text-[10px] text-yellow-400 bg-yellow-500/10 px-1.5 py-0.5 rounded-full">
                    <Star size={9} />
                    Default
                  </span>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Action bar */}
        <div className="flex flex-wrap items-center gap-1.5 mt-3">
          {profile.isActive ? (
            <button
              onClick={handleDeactivate}
              className="flex items-center gap-1 px-2 py-1 rounded text-[11px] bg-btn-hover text-secondary hover:text-primary transition-colors duration-100"
            >
              <PauseCircle size={12} />
              Deactivate
            </button>
          ) : (
            <button
              onClick={handleActivate}
              className="flex items-center gap-1 px-2 py-1 rounded text-[11px] bg-primary/10 text-primary hover:bg-primary/20 transition-colors duration-100"
            >
              <PlayCircle size={12} />
              Activate
            </button>
          )}
          <button
            onClick={() => onRequestClone(profile.id)}
            className="flex items-center gap-1 px-2 py-1 rounded text-[11px] bg-btn-hover text-secondary hover:text-primary transition-colors duration-100"
          >
            <Copy size={12} />
            Clone
          </button>
          <button
            onClick={handleDuplicate}
            className="flex items-center gap-1 px-2 py-1 rounded text-[11px] bg-btn-hover text-secondary hover:text-primary transition-colors duration-100"
          >
            <Copy size={12} />
            Duplicate
          </button>
          <button
            onClick={handleSetDefault}
            disabled={profile.isDefault}
            className="flex items-center gap-1 px-2 py-1 rounded text-[11px] bg-btn-hover text-secondary hover:text-primary transition-colors duration-100 disabled:opacity-40 disabled:cursor-default"
          >
            <Star size={12} />
            Set as Default
          </button>
          <button
            onClick={handleExport}
            className="flex items-center gap-1 px-2 py-1 rounded text-[11px] bg-btn-hover text-secondary hover:text-primary transition-colors duration-100"
          >
            <Download size={12} />
            Export
          </button>
          <button
            onClick={handleImportClick}
            className="flex items-center gap-1 px-2 py-1 rounded text-[11px] bg-btn-hover text-secondary hover:text-primary transition-colors duration-100"
          >
            <Upload size={12} />
            Import
          </button>
          <input
            ref={importInputRef}
            type="file"
            accept="application/json"
            className="hidden"
            onChange={handleImportFile}
          />
          {!profile.isBuiltIn && (
            <button
              onClick={handleDelete}
              className="flex items-center gap-1 px-2 py-1 rounded text-[11px] bg-red-500/10 text-red-400 hover:bg-red-500/20 transition-colors duration-100 ml-auto"
            >
              <Trash2 size={12} />
              Delete
            </button>
          )}
        </div>
        {importError && (
          <p className="text-[10px] text-red-400 mt-1.5">{importError}</p>
        )}
      </div>

      <div className="px-4 py-3 space-y-4">
        {/* Use for new windows */}
        <label className="flex items-center gap-2 text-[11px] text-secondary cursor-pointer w-fit">
          <input
            type="checkbox"
            checked={profile.useForNewWindows}
            onChange={(e) =>
              ProfileStore.setUseForNewWindows(profile.id, e.target.checked)
            }
            className="accent-primary"
          />
          Use this profile as default for new windows
        </label>

        {/* Contents */}
        <div>
          <h3 className="text-[10px] font-semibold text-secondary/60 uppercase tracking-wider mb-1.5">
            Contents
          </h3>
          <div className="space-y-1.5">
            {PROFILE_ITEM_ORDER.map((key) => (
              <ProfileContentSection
                key={key}
                itemKey={key as ProfileItemKey}
                content={profile.contents[key as ProfileItemKey]}
              />
            ))}
          </div>
        </div>

        {/* Folders & Workspaces */}
        <div>
          <h3 className="text-[10px] font-semibold text-secondary/60 uppercase tracking-wider mb-1.5">
            Folders & Workspaces
          </h3>
          <WorkspaceTable
            workspaces={profile.workspaces}
            onAdd={handleAddWorkspace}
            onRemove={handleRemoveWorkspace}
          />
        </div>
      </div>
    </div>
  );
};

export default ProfileDetails;