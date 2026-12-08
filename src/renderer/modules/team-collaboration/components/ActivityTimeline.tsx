import React from "react";
import {
  UserPlus,
  UserMinus,
  FileCode,
  MousePointer2,
  MessageSquare,
  ListChecks,
  Settings,
  Clock,
} from "lucide-react";
import { useCollaboration } from "../context/CollaborationContext";

const ActivityTimeline: React.FC = () => {
  const { activities, participants } = useCollaboration();

  const getActivityIcon = (type: string) => {
    switch (type) {
      case "join":
        return <UserPlus size={12} className="text-green-500" />;
      case "leave":
        return <UserMinus size={12} className="text-red-500" />;
      case "file_change":
        return <FileCode size={12} className="text-blue-400" />;
      case "cursor_move":
        return <MousePointer2 size={12} className="text-purple-400" />;
      case "message_sent":
        return <MessageSquare size={12} className="text-primary" />;
      case "task_created":
        return <ListChecks size={12} className="text-yellow-500" />;
      case "task_updated":
        return <Settings size={12} className="text-orange-400" />;
      case "role_changed":
        return <Settings size={12} className="text-purple-400" />;
      default:
        return <Clock size={12} className="text-secondary/30" />;
    }
  };

  const getActivityMessage = (activity: any) => {
    switch (activity.type) {
      case "join":
        return `${activity.username} joined the room`;
      case "leave":
        return `${activity.username} left the room`;
      case "file_change":
        if (activity.details?.action === "opened") {
          return `${activity.username} opened ${activity.details.path}`;
        }
        if (activity.details?.action === "edited") {
          return `${activity.username} edited ${activity.details.path}`;
        }
        if (activity.details?.action === "saved") {
          return `${activity.username} saved ${activity.details.path}`;
        }
        if (activity.details?.action === "created_file") {
          return `${activity.username} created ${activity.details.path}`;
        }
        if (activity.details?.action === "created_folder") {
          return `${activity.username} created folder ${activity.details.path}`;
        }
        if (activity.details?.action === "renamed") {
          return `${activity.username} renamed ${activity.details.from} to ${activity.details.to}`;
        }
        if (activity.details?.action === "deleted") {
          return `${activity.username} deleted ${activity.details.path}`;
        }
        if (activity.details?.action === "shared_project_imported") {
          return `${activity.username} shared a project`;
        }
        return `${activity.username} changed ${activity.details?.path || "a shared file"}`;
      case "cursor_move":
        return `${activity.username} moved cursor`;
      case "message_sent":
        return `${activity.username} sent a message`;
      case "task_created":
        return `${activity.username} created task: ${activity.details?.task_title || "unknown"}`;
      case "task_updated":
        return `${activity.username} updated a task`;
      case "role_changed":
        return `${activity.username} changed role of ${activity.details?.target || "someone"}`;
      default:
        return `${activity.username} performed an action`;
    }
  };

  const getTimeAgo = (date: Date) => {
    const diff = Date.now() - new Date(date).getTime();
    const minutes = Math.floor(diff / 60000);
    if (minutes < 1) return "Just now";
    if (minutes < 60) return `${minutes}m ago`;
    const hours = Math.floor(minutes / 60);
    if (hours < 24) return `${hours}h ago`;
    const days = Math.floor(hours / 24);
    return `${days}d ago`;
  };

  const allActivities = activities;

  return (
    <div className="h-full flex flex-col">
      {/* Header */}
      <div className="px-3 py-2 border-b border-border flex-shrink-0">
        <span className="text-[10px] font-medium text-secondary/70 uppercase tracking-wider">
          Activity Timeline
        </span>
      </div>

      {/* List */}
      <div className="flex-1 overflow-y-auto p-3 space-y-2">
        {allActivities.map((activity) => (
          <div key={activity.id} className="flex items-start gap-2 group">
            <div className="w-5 h-5 rounded-full bg-[#252526] flex items-center justify-center flex-shrink-0 mt-0.5">
              {getActivityIcon(activity.type)}
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-1">
                <span className="text-[10px] text-secondary">
                  {getActivityMessage(activity)}
                </span>
              </div>
              <div className="text-[7px] text-secondary/30 mt-0.5">
                {getTimeAgo(activity.createdAt)}
              </div>
            </div>
          </div>
        ))}

        {allActivities.length === 0 && (
          <div className="text-center py-8 text-secondary/40 text-xs">
            No activity yet
          </div>
        )}
      </div>

      {/* Footer */}
      <div className="px-3 py-1.5 border-t border-border flex-shrink-0">
        <div className="text-[7px] text-secondary/20 text-center">
          {participants.length} participants online
        </div>
      </div>
    </div>
  );
};

export default ActivityTimeline;
