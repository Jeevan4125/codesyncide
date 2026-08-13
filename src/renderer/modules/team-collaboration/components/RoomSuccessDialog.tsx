// src/renderer/modules/team-collaboration/components/RoomSuccessDialog.tsx

import React from "react";
import { CheckCircle, Copy, Users, X } from "lucide-react";

interface RoomSuccessDialogProps {
  isOpen: boolean;
  onClose: () => void;
  roomId: string;
  inviteCode: string;
  roomName: string;
  onOpenCollaboration: () => void;
}

const RoomSuccessDialog: React.FC<RoomSuccessDialogProps> = ({
  isOpen,
  onClose,
  roomId,
  inviteCode,
  roomName,
  onOpenCollaboration,
}) => {
  const [copied, setCopied] = React.useState(false);

  const handleCopy = () => {
    navigator.clipboard.writeText(inviteCode);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm">
      <div className="bg-[#1E1E1E] rounded-xl border border-border w-full max-w-md p-6 shadow-2xl animate-in fade-in zoom-in duration-200">
        {/* Success Icon */}
        <div className="flex flex-col items-center mb-4">
          <div className="w-16 h-16 rounded-full bg-green-500/20 flex items-center justify-center mb-3">
            <CheckCircle size={32} className="text-green-500" />
          </div>
          <h2 className="text-lg font-semibold text-primary">
            Room Created Successfully!
          </h2>
          <p className="text-xs text-secondary/50 mt-1">
            Your collaboration room is ready
          </p>
        </div>

        {/* Room Info */}
        <div className="bg-[#252526] rounded-lg p-4 border border-border space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs text-secondary/70">Room Name</span>
            <span className="text-xs text-primary font-medium">{roomName}</span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-xs text-secondary/70">Room ID</span>
            <div className="flex items-center gap-2">
              <code className="text-xs font-mono text-primary bg-primary/10 px-2 py-0.5 rounded">
                {inviteCode}
              </code>
              <button
                onClick={handleCopy}
                className="p-1 rounded hover:bg-btn-hover transition-colors"
                title="Copy Room ID"
              >
                {copied ? (
                  <CheckCircle size={14} className="text-green-500" />
                ) : (
                  <Copy
                    size={14}
                    className="text-secondary/50 hover:text-secondary"
                  />
                )}
              </button>
            </div>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-xs text-secondary/70">Status</span>
            <span className="text-xs text-green-500">Active</span>
          </div>
        </div>

        {/* Quick Actions */}
        <div className="flex items-center gap-2 mt-4">
          <button
            onClick={onOpenCollaboration}
            className="flex-1 py-2 rounded-lg bg-primary/20 hover:bg-primary/30 text-primary text-xs font-medium transition-all duration-200 flex items-center justify-center gap-1.5"
          >
            <Users size={14} />
            Open Collaboration
          </button>
        </div>

        {/* Close */}
        <button
          onClick={onClose}
          className="w-full mt-2 py-1.5 rounded-lg text-secondary/40 hover:text-secondary text-[10px] transition-colors"
        >
          Close
        </button>
      </div>
    </div>
  );
};

export default RoomSuccessDialog;
