// src/renderer/modules/team-collaboration/components/CreateRoomModal.tsx

import React, { useState } from "react";
import type { FormEvent } from "react";
import { X, Plus, Globe, Lock, Users, Eye } from "lucide-react";
import { useRoom } from "../hooks/useRoom";

interface CreateRoomModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const CreateRoomModal: React.FC<CreateRoomModalProps> = ({
  isOpen,
  onClose,
}) => {
  const [roomName, setRoomName] = useState("");
  const [language, setLanguage] = useState("javascript");
  const [isPrivate, setIsPrivate] = useState(true);
  const [allowViewers, setAllowViewers] = useState(true);
  const [requireApproval, setRequireApproval] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const { createNewRoom } = useRoom();

  const languages = [
    "javascript",
    "typescript",
    "python",
    "java",
    "csharp",
    "cpp",
    "go",
    "rust",
    "php",
    "ruby",
    "swift",
    "kotlin",
    "html",
    "css",
    "sql",
    "plaintext",
  ];

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!roomName.trim()) {
      setError("Room name is required");
      return;
    }

    setIsLoading(true);
    setError(null);

    try {
      console.log("Creating room with data:", {
        name: roomName.trim(),
        language,
        isPrivate,
        allowViewers,
        requireApproval,
      });

      const result = await createNewRoom({
        name: roomName.trim(),
        language,
        isPrivate,
        allowViewers,
        requireApproval,
      });

      console.log("Room created successfully:", result);

      // Close the modal
      onClose();
    } catch (err: any) {
      console.error("Create room error:", err);
      setError(err.message || "Failed to create room");
    } finally {
      setIsLoading(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm">
      <div className="bg-card rounded-xl border border-border w-full max-w-md p-6 shadow-2xl animate-in fade-in zoom-in duration-200">
        {/* Header */}
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2">
            <Plus size={18} className="text-primary" />
            <h2 className="text-sm font-semibold text-primary">
              Create Collaboration Room
            </h2>
          </div>
          <button
            onClick={onClose}
            className="p-1 rounded hover:bg-btn-hover text-secondary/50 hover:text-secondary transition-colors"
            type="button"
          >
            <X size={18} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Room Name */}
          <div>
            <label className="text-xs text-secondary/70 block mb-1.5">
              Room Name
            </label>
            <input
              type="text"
              value={roomName}
              onChange={(e) => setRoomName(e.target.value)}
              placeholder="e.g., Project Alpha"
              className="w-full bg-sidebar border border-border rounded-lg px-3 py-2 text-xs text-primary placeholder-secondary/40 outline-none focus:border-primary/50 transition-colors"
              autoFocus
            />
          </div>

          {/* Language */}
          <div>
            <label className="text-xs text-secondary/70 block mb-1.5">
              Language
            </label>
            <select
              value={language}
              onChange={(e) => setLanguage(e.target.value)}
              className="w-full bg-sidebar border border-border rounded-lg px-3 py-2 text-xs text-primary outline-none focus:border-primary/50 transition-colors"
            >
              {languages.map((lang) => (
                <option key={lang} value={lang}>
                  {lang.charAt(0).toUpperCase() + lang.slice(1)}
                </option>
              ))}
            </select>
          </div>

          {/* Settings */}
          <div className="space-y-2 bg-sidebar rounded-lg p-3 border border-border">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                {isPrivate ? (
                  <Lock size={14} className="text-secondary/50" />
                ) : (
                  <Globe size={14} className="text-secondary/50" />
                )}
                <span className="text-xs text-secondary/70">Private Room</span>
              </div>
              <button
                type="button"
                onClick={() => setIsPrivate(!isPrivate)}
                aria-pressed={isPrivate}
                className={`relative w-10 h-[22px] rounded-full transition-colors duration-200 flex-shrink-0 ${
                  isPrivate ? "bg-primary" : "bg-btn"
                }`}
              >
                <span
                  className={`absolute top-[3px] left-[3px] w-4 h-4 rounded-full bg-white shadow transition-transform duration-200 ${
                    isPrivate ? "translate-x-[18px]" : "translate-x-0"
                  }`}
                />
              </button>
            </div>

            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Users size={14} className="text-secondary/50" />
                <span className="text-xs text-secondary/70">Allow Viewers</span>
              </div>
              <button
                type="button"
                onClick={() => setAllowViewers(!allowViewers)}
                aria-pressed={allowViewers}
                className={`relative w-10 h-[22px] rounded-full transition-colors duration-200 flex-shrink-0 ${
                  allowViewers ? "bg-primary" : "bg-btn"
                }`}
              >
                <span
                  className={`absolute top-[3px] left-[3px] w-4 h-4 rounded-full bg-white shadow transition-transform duration-200 ${
                    allowViewers ? "translate-x-[18px]" : "translate-x-0"
                  }`}
                />
              </button>
            </div>

            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Eye size={14} className="text-secondary/50" />
                <span className="text-xs text-secondary/70">
                  Require Approval
                </span>
              </div>
              <button
                type="button"
                onClick={() => setRequireApproval(!requireApproval)}
                aria-pressed={requireApproval}
                className={`relative w-10 h-[22px] rounded-full transition-colors duration-200 flex-shrink-0 ${
                  requireApproval ? "bg-primary" : "bg-btn"
                }`}
              >
                <span
                  className={`absolute top-[3px] left-[3px] w-4 h-4 rounded-full bg-white shadow transition-transform duration-200 ${
                    requireApproval ? "translate-x-[18px]" : "translate-x-0"
                  }`}
                />
              </button>
            </div>
          </div>

          {error && (
            <div className="text-red-500 text-xs bg-red-500/10 rounded-lg px-3 py-2 border border-red-500/20">
              {error}
            </div>
          )}

          {/* Actions */}
          <div className="flex items-center gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 py-2 rounded-lg bg-sidebar hover:bg-btn-hover text-secondary text-xs transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isLoading || !roomName.trim()}
              className="flex-1 py-2 rounded-lg bg-primary/20 hover:bg-primary/30 text-primary text-xs font-medium transition-all duration-200 disabled:opacity-50 disabled:cursor-not-allowed hover:scale-[1.02] active:scale-[0.98]"
            >
              {isLoading ? "Creating..." : "Create Room"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default CreateRoomModal;