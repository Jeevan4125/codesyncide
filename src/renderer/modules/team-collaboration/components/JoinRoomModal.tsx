// src/renderer/modules/team-collaboration/components/JoinRoomModal.tsx

import React, { useState } from "react";
import type { FormEvent } from "react";
import { X, Link, ArrowRight } from "lucide-react";
import { useRoom } from "../hooks/useRoom";

interface JoinRoomModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const JoinRoomModal: React.FC<JoinRoomModalProps> = ({ isOpen, onClose }) => {
  const [inviteCode, setInviteCode] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const { joinExistingRoom } = useRoom();

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();

    const trimmedCode = inviteCode.trim().toUpperCase();
    if (!trimmedCode) {
      setError("Room ID is required");
      return;
    }

    if (trimmedCode.length !== 8) {
      setError("Room ID must be exactly 8 characters");
      return;
    }

    setIsLoading(true);
    setError(null);

    try {
      console.log("Attempting to join room with code:", trimmedCode);
      const result = await joinExistingRoom({ inviteCode: trimmedCode });
      console.log("Join room result:", result);
      onClose();
    } catch (err: any) {
      console.error("Join room error:", err);
      setError(
        err.response?.data?.message ||
          err.message ||
          "Failed to join room. Please check the Room ID and try again.",
      );
    } finally {
      setIsLoading(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm">
      <div className="bg-[#1E1E1E] rounded-xl border border-border w-full max-w-md p-6 shadow-2xl animate-in fade-in zoom-in duration-200">
        {/* Header */}
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2">
            <Link size={18} className="text-primary" />
            <h2 className="text-sm font-semibold text-primary">
              Join Collaboration Room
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
          {/* Room ID */}
          <div>
            <label className="text-xs text-secondary/70 block mb-1.5">
              Room ID
            </label>
            <input
              type="text"
              value={inviteCode}
              onChange={(e) =>
                setInviteCode(e.target.value.toUpperCase().slice(0, 8))
              }
              placeholder="e.g., ABCD1234"
              className="w-full bg-[#252526] border border-border rounded-lg px-3 py-2 text-xs text-primary placeholder-secondary/40 outline-none focus:border-primary/50 transition-colors font-mono uppercase"
              autoFocus
              maxLength={8}
            />
            <p className="text-[9px] text-secondary/40 mt-1">
              Enter the 8-character room ID provided by the room owner
            </p>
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
              className="flex-1 py-2 rounded-lg bg-[#252526] hover:bg-[#2a2d2e] text-secondary text-xs transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isLoading || inviteCode.length !== 8}
              className="flex-1 py-2 rounded-lg bg-primary/20 hover:bg-primary/30 text-primary text-xs font-medium transition-all duration-200 disabled:opacity-50 disabled:cursor-not-allowed hover:scale-[1.02] active:scale-[0.98] flex items-center justify-center gap-1.5"
            >
              {isLoading ? (
                "Joining..."
              ) : (
                <>
                  Join Room
                  <ArrowRight size={14} />
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default JoinRoomModal;
