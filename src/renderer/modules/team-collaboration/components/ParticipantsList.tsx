import React, { useState } from "react";
import { Circle, Crown, Shield, User, UserPlus } from "lucide-react";
import { useCollaboration } from "../context/CollaborationContext";
import { Participant } from "../types";

const ParticipantsList: React.FC = () => {
  const { participants, room, updatePresence, editorTyping } = useCollaboration();
  const [showStatusMenu, setShowStatusMenu] = useState<string | null>(null);

  const getStatusColor = (status: string) => {
    switch (status) {
      case "online":
        return "text-green-500";
      case "away":
        return "text-yellow-500";
      case "offline":
        return "text-gray-500";
      default:
        return "text-gray-500";
    }
  };

  const getRoleIcon = (role: string) => {
    switch (role) {
      case "owner":
        return <Crown size={11} className="text-yellow-500" />;
      case "editor":
        return <Shield size={11} className="text-blue-400" />;
      case "viewer":
        return <User size={11} className="text-secondary/40" />;
      default:
        return null;
    }
  };

  const getStatusLabel = (status: string) => {
    switch (status) {
      case "online":
        return "Online";
      case "away":
        return "Away";
      case "offline":
        return "Offline";
      default:
        return "Unknown";
    }
  };

  const onlineCount = participants.filter((p) => p.status === "online").length;
  const awayCount = participants.filter((p) => p.status === "away").length;

  return (
    <div className="h-full flex flex-col">
      {/* Header Stats */}
      <div className="px-3 py-2 border-b border-border flex-shrink-0">
        <div className="flex items-center gap-4">
          <div className="flex items-center gap-1.5">
            <Circle size={8} className="text-green-500 fill-green-500" />
            <span className="text-[10px] text-secondary">
              {onlineCount} online
            </span>
          </div>
          {awayCount > 0 && (
            <div className="flex items-center gap-1.5">
              <Circle size={8} className="text-yellow-500 fill-yellow-500" />
              <span className="text-[10px] text-secondary">
                {awayCount} away
              </span>
            </div>
          )}
          <span className="text-[10px] text-secondary/40 ml-auto">
            {participants.length} total
          </span>
        </div>
      </div>

      {/* List */}
      <div className="flex-1 overflow-y-auto p-2 space-y-1">
        {participants.map((participant) => {
          const editingFiles = Object.values(editorTyping).filter(
            (status) =>
              status.roomId === room?.id &&
              status.participantId === participant.id,
          );
          return (
            <div
              key={participant.id}
              className="flex items-center gap-2 px-2 py-1.5 rounded-lg hover:bg-btn-hover transition-colors group"
            >
              {/* Avatar */}
              <div className="relative flex-shrink-0">
                <div className="w-7 h-7 rounded-full bg-primary/10 flex items-center justify-center">
                  <span className="text-[9px] font-semibold text-primary">
                    {participant.username.slice(0, 2).toUpperCase()}
                  </span>
                </div>
                <Circle
                  size={8}
                  className={`absolute -bottom-0.5 -right-0.5 ${getStatusColor(participant.status)} fill-current`}
                />
              </div>

              {/* Info */}
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-1.5">
                  <span className="text-xs text-primary truncate">
                    {participant.username}
                  </span>
                  {getRoleIcon(participant.role)}
                  {participant.isTyping && (
                    <span className="text-[8px] text-primary/50 animate-pulse">
                      typing...
                    </span>
                  )}
                </div>
                {participant.currentFile && (
                  <div className="text-[8px] text-secondary/40 truncate">
                    {participant.currentFile}
                  </div>
                )}
                {editingFiles.map((status) => (
                  <div
                    key={`${status.roomId}:${status.filePath}`}
                    className="flex min-w-0 items-center gap-1 text-[8px] text-emerald-400/80"
                    title={`${status.username} is editing ${status.filePath}`}
                  >
                    <span className="h-1 w-1 shrink-0 rounded-full bg-emerald-400 animate-pulse" />
                    <span className="truncate">
                      Editing {status.filePath.split("/").pop() || status.filePath}...
                    </span>
                  </div>
                ))}
              </div>

              {/* Status indicator */}
              <div className="flex-shrink-0">
                <span className="text-[8px] text-secondary/30">
                  {getStatusLabel(participant.status)}
                </span>
              </div>
            </div>
          );
        })}

        {participants.length === 0 && (
          <div className="text-center py-8 text-secondary/40 text-xs">
            No participants yet
          </div>
        )}
      </div>

      {/* Footer - Invite */}
      {room && (
        <div className="px-3 py-2 border-t border-border flex-shrink-0">
          <button
            className="w-full flex items-center justify-center gap-1.5 py-1.5 rounded-lg bg-primary/10 hover:bg-primary/20 text-primary text-[10px] transition-colors"
            onClick={() => {
              navigator.clipboard.writeText(room.inviteCode);
            }}
          >
            <UserPlus size={13} />
            Copy Invite Link
          </button>
          <div className="text-[8px] text-secondary/30 text-center mt-1">
            Room ID: {room.inviteCode}
          </div>
        </div>
      )}
    </div>
  );
};

export default ParticipantsList;
