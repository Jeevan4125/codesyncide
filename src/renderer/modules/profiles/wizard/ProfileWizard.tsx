import React, { useRef, useState } from "react";
import { X, FilePlus, Copy, Upload, Check } from "lucide-react";
import type {
  NewProfileDraft,
  Profile,
  ProfileIconName,
  ProfileItemKey,
  ProfileSummary,
} from "../types";
import { PROFILE_COLORS, PROFILE_ITEM_LABELS, PROFILE_ITEM_ORDER } from "../types";
import { PROFILE_ICON_LIST } from "../components/profileIcons";
import { ProfileStore } from "../store/ProfileStore";

type WizardMode = "empty" | "clone" | "import";

interface ProfileWizardProps {
  profiles: ProfileSummary[];
  /** Pre-selects "Clone" mode with this profile, when opened via ProfileDetails' Clone button. */
  initialCloneFromId?: string | null;
  onClose: () => void;
  onCreated: (profile: Profile) => void;
}

const ProfileWizard: React.FC<ProfileWizardProps> = ({
  profiles,
  initialCloneFromId,
  onClose,
  onCreated,
}) => {
  const [mode, setMode] = useState<WizardMode>(
    initialCloneFromId ? "clone" : "empty",
  );
  const [name, setName] = useState("");
  const [icon, setIcon] = useState<ProfileIconName>("User");
  const [color, setColor] = useState<string>(PROFILE_COLORS[0]);
  const [cloneFromId, setCloneFromId] = useState<string>(
    initialCloneFromId ?? profiles[0]?.id ?? "",
  );
  const [includedItems, setIncludedItems] = useState<ProfileItemKey[]>([
    "settings",
    "extensions",
    "keyboardShortcuts",
  ]);
  const [importedProfile, setImportedProfile] = useState<Profile | null>(
    null,
  );
  const [importError, setImportError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const toggleItem = (key: ProfileItemKey) => {
    setIncludedItems((prev) =>
      prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key],
    );
  };

  const handlePickImportFile = () => fileInputRef.current?.click();

  const handleImportFileChange = (
    e: React.ChangeEvent<HTMLInputElement>,
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      try {
        const text = ev.target?.result as string;
        const parsed = ProfileStore.parseImport(text);
        setImportedProfile(parsed);
        setName(parsed.name);
        setIcon(parsed.icon);
        setColor(parsed.color);
        setImportError(null);
      } catch (err) {
        setImportError(
          err instanceof Error ? err.message : "Invalid profile file.",
        );
        setImportedProfile(null);
      }
      e.target.value = "";
    };
    reader.readAsText(file);
  };

  const canCreate =
    mode === "import"
      ? importedProfile !== null
      : name.trim().length > 0 && (mode === "empty" || !!cloneFromId);

  const handleCreate = () => {
    if (!canCreate) return;
    const draft: NewProfileDraft = {
      mode,
      name: mode === "import" ? importedProfile!.name : name,
      icon,
      color,
      cloneFromId: mode === "clone" ? cloneFromId : undefined,
      importedProfile: mode === "import" ? importedProfile! : undefined,
      includedItems,
    };
    const created = ProfileStore.create(draft);
    onCreated(created);
  };

  // Reusable inline style objects for theme-driven surfaces, so every
  // panel/border/input in this modal tracks the active color theme
  // (including CRT-style custom themes) instead of a fixed dark palette.
  const inputStyle: React.CSSProperties = {
    background: "var(--vsc-input-background, var(--vsc-side-bar-section-header-background))",
    border: "1px solid var(--vsc-side-bar-border)",
  };
  const borderStyle: React.CSSProperties = {
    border: "1px solid var(--vsc-side-bar-border)",
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-[440px] max-h-[80vh] rounded-lg shadow-2xl flex flex-col overflow-hidden"
        style={{
          background: "var(--vsc-side-bar-background)",
          border: "1px solid var(--vsc-side-bar-border)",
          color: "var(--vsc-foreground)",
        }}
      >
        {/* Header */}
        <div
          className="flex items-center justify-between px-4 py-2.5 flex-shrink-0"
          style={{
            borderBottom: "1px solid var(--vsc-side-bar-border)",
            background: "var(--vsc-side-bar-section-header-background)",
          }}
        >
          <h2 className="text-xs font-semibold text-primary">New Profile</h2>
          <button
            onClick={onClose}
            className="p-1 rounded hover:bg-btn-hover text-secondary hover:text-primary"
          >
            <X size={14} />
          </button>
        </div>

        <div className="overflow-y-auto px-4 py-3 space-y-4 scrollbar-thin scrollbar-thumb-border scrollbar-track-transparent">
          {/* Mode selector */}
          <div className="grid grid-cols-3 gap-1.5">
            <button
              onClick={() => setMode("empty")}
              className={`flex flex-col items-center gap-1 px-2 py-2 rounded text-[10px] transition-colors duration-100 ${
                mode === "empty"
                  ? "bg-primary/10 text-primary"
                  : "text-secondary hover:bg-btn-hover"
              }`}
              style={
                mode === "empty"
                  ? { border: "1px solid var(--vsc-accent-color)" }
                  : borderStyle
              }
            >
              <FilePlus size={16} />
              Create Empty
            </button>
            <button
              onClick={() => setMode("clone")}
              className={`flex flex-col items-center gap-1 px-2 py-2 rounded text-[10px] transition-colors duration-100 ${
                mode === "clone"
                  ? "bg-primary/10 text-primary"
                  : "text-secondary hover:bg-btn-hover"
              }`}
              style={
                mode === "clone"
                  ? { border: "1px solid var(--vsc-accent-color)" }
                  : borderStyle
              }
            >
              <Copy size={16} />
              Clone Existing
            </button>
            <button
              onClick={() => setMode("import")}
              className={`flex flex-col items-center gap-1 px-2 py-2 rounded text-[10px] transition-colors duration-100 ${
                mode === "import"
                  ? "bg-primary/10 text-primary"
                  : "text-secondary hover:bg-btn-hover"
              }`}
              style={
                mode === "import"
                  ? { border: "1px solid var(--vsc-accent-color)" }
                  : borderStyle
              }
            >
              <Upload size={16} />
              Import Profile
            </button>
          </div>

          {mode === "import" ? (
            <div className="space-y-2">
              <button
                onClick={handlePickImportFile}
                className="w-full flex items-center justify-center gap-1.5 px-3 py-2 rounded border-dashed text-[11px] text-secondary hover:text-primary transition-colors duration-100"
                style={{ borderWidth: 1, borderStyle: "dashed", borderColor: "var(--vsc-side-bar-border)" }}
                onMouseEnter={(e) => {
                  (e.currentTarget as HTMLButtonElement).style.borderColor = "var(--vsc-accent-color)";
                }}
                onMouseLeave={(e) => {
                  (e.currentTarget as HTMLButtonElement).style.borderColor = "var(--vsc-side-bar-border)";
                }}
              >
                <Upload size={12} />
                Choose Profile JSON File
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept="application/json"
                className="hidden"
                onChange={handleImportFileChange}
              />
              {importedProfile && (
                <p className="text-[10px] text-green-400">
                  Loaded "{importedProfile.name}" - ready to import.
                </p>
              )}
              {importError && (
                <p className="text-[10px] text-red-400">{importError}</p>
              )}
            </div>
          ) : (
            <>
              {mode === "clone" && (
                <div>
                  <label className="text-[10px] text-secondary/60 uppercase tracking-wider block mb-1">
                    Clone From
                  </label>
                  <select
                    value={cloneFromId}
                    onChange={(e) => setCloneFromId(e.target.value)}
                    className="w-full text-[11px] text-primary rounded px-2 py-1.5 outline-none focus:ring-1 focus:ring-primary/40"
                    style={inputStyle}
                  >
                    {profiles.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div>
                <label className="text-[10px] text-secondary/60 uppercase tracking-wider block mb-1">
                  Profile Name
                </label>
                <input
                  autoFocus
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Rust, Data Science, Client Work"
                  className="w-full text-[11px] text-primary placeholder:text-secondary/40 rounded px-2 py-1.5 outline-none focus:ring-1 focus:ring-primary/40"
                  style={inputStyle}
                />
              </div>

              <div>
                <label className="text-[10px] text-secondary/60 uppercase tracking-wider block mb-1">
                  Choose Icon
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {PROFILE_ICON_LIST.map(({ name: iconName, Icon: IconComp }) => (
                    <button
                      key={iconName}
                      onClick={() => setIcon(iconName)}
                      className={`w-7 h-7 rounded flex items-center justify-center transition-colors duration-100 ${
                        icon === iconName
                          ? `bg-primary/10 ${color}`
                          : "text-secondary hover:bg-btn-hover"
                      }`}
                      style={
                        icon === iconName
                          ? { border: "1px solid var(--vsc-accent-color)" }
                          : borderStyle
                      }
                      title={iconName}
                    >
                      <IconComp size={14} />
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="text-[10px] text-secondary/60 uppercase tracking-wider block mb-1">
                  Choose Colour
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {PROFILE_COLORS.map((c) => (
                    <button
                      key={c}
                      onClick={() => setColor(c)}
                      className={`w-6 h-6 rounded-full flex items-center justify-center border-2 transition-colors duration-100 ${
                        color === c ? "border-primary" : "border-transparent"
                      }`}
                      title={c}
                    >
                      <span
                        className={`w-4 h-4 rounded-full bg-current ${c}`}
                      />
                    </button>
                  ))}
                </div>
              </div>

              {mode === "clone" && (
                <div>
                  <label className="text-[10px] text-secondary/60 uppercase tracking-wider block mb-1">
                    Choose Included Items
                  </label>
                  <div className="space-y-1">
                    {PROFILE_ITEM_ORDER.map((key) => (
                      <label
                        key={key}
                        className="flex items-center gap-2 text-[11px] text-secondary cursor-pointer"
                      >
                        <input
                          type="checkbox"
                          checked={includedItems.includes(key)}
                          onChange={() => toggleItem(key)}
                          className="accent-primary"
                        />
                        {PROFILE_ITEM_LABELS[key]}
                      </label>
                    ))}
                  </div>
                </div>
              )}
            </>
          )}
        </div>

        {/* Footer */}
        <div
          className="flex items-center justify-end gap-2 px-4 py-2.5 flex-shrink-0"
          style={{
            borderTop: "1px solid var(--vsc-side-bar-border)",
            background: "var(--vsc-side-bar-section-header-background)",
          }}
        >
          <button
            onClick={onClose}
            className="px-3 py-1.5 rounded text-[11px] text-secondary hover:bg-btn-hover transition-colors duration-100"
          >
            Cancel
          </button>
          <button
            onClick={handleCreate}
            disabled={!canCreate}
            className="flex items-center gap-1 px-3 py-1.5 rounded text-[11px] bg-primary text-white disabled:opacity-40 disabled:cursor-default hover:bg-primary/90 transition-colors duration-100"
          >
            <Check size={12} />
            Create Profile
          </button>
        </div>
      </div>
    </div>
  );
};

export default ProfileWizard;