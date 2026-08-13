import { Message, Task, Participant } from "../types";

export const formatTime = (date: Date): string => {
  return date.toLocaleTimeString("en-US", {
    hour: "2-digit",
    minute: "2-digit",
  });
};

export const formatDate = (date: Date): string => {
  return date.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
};

export const formatDateTime = (date: Date): string => {
  return `${formatDate(date)} at ${formatTime(date)}`;
};

export const getTimeAgo = (date: Date): string => {
  const diff = Date.now() - new Date(date).getTime();
  const minutes = Math.floor(diff / 60000);

  if (minutes < 1) return "Just now";
  if (minutes < 60) return `${minutes}m ago`;

  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;

  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}d ago`;

  return formatDate(date);
};

export const getStatusLabel = (status: string): string => {
  const labels: Record<string, string> = {
    online: "Online",
    away: "Away",
    offline: "Offline",
    todo: "To Do",
    in_progress: "In Progress",
    review: "Review",
    completed: "Completed",
  };
  return labels[status] || status;
};

export const getPriorityLabel = (priority: string): string => {
  const labels: Record<string, string> = {
    low: "Low",
    medium: "Medium",
    high: "High",
    critical: "Critical",
  };
  return labels[priority] || priority;
};

export const getRoleLabel = (role: string): string => {
  const labels: Record<string, string> = {
    owner: "Owner",
    editor: "Editor",
    viewer: "Viewer",
  };
  return labels[role] || role;
};

export const getStatusColor = (status: string): string => {
  const colors: Record<string, string> = {
    online: "text-green-500",
    away: "text-yellow-500",
    offline: "text-gray-500",
    todo: "text-gray-400",
    in_progress: "text-blue-400",
    review: "text-yellow-400",
    completed: "text-green-400",
  };
  return colors[status] || "text-secondary/30";
};

export const getPriorityColor = (priority: string): string => {
  const colors: Record<string, string> = {
    low: "text-green-400 bg-green-400/10",
    medium: "text-yellow-400 bg-yellow-400/10",
    high: "text-orange-400 bg-orange-400/10",
    critical: "text-red-400 bg-red-400/10",
  };
  return colors[priority] || "text-secondary/30 bg-[#252526]";
};

export const groupMessagesByDate = (
  messages: Message[],
): Record<string, Message[]> => {
  const groups: Record<string, Message[]> = {};

  messages.forEach((message) => {
    const date = new Date(message.createdAt);
    const key = date.toDateString();
    if (!groups[key]) {
      groups[key] = [];
    }
    groups[key].push(message);
  });

  return groups;
};

export const sortTasksByPriority = (tasks: Task[]): Task[] => {
  const priorityOrder: Record<string, number> = {
    critical: 0,
    high: 1,
    medium: 2,
    low: 3,
  };

  return [...tasks].sort((a, b) => {
    return (priorityOrder[a.priority] || 4) - (priorityOrder[b.priority] || 4);
  });
};

export const sortTasksByStatus = (tasks: Task[]): Task[] => {
  const statusOrder: Record<string, number> = {
    todo: 0,
    in_progress: 1,
    review: 2,
    completed: 3,
  };

  return [...tasks].sort((a, b) => {
    return (statusOrder[a.status] || 4) - (statusOrder[b.status] || 4);
  });
};

export const getTaskProgress = (task: Task): number => {
  return Math.min(Math.max(task.progress, 0), 100);
};

export const isTaskOverdue = (task: Task): boolean => {
  if (!task.dueDate) return false;
  return new Date(task.dueDate) < new Date() && task.status !== "completed";
};

export const getParticipantDisplayName = (participant: Participant): string => {
  return participant.username || "Unknown User";
};

export const isParticipantOnline = (participant: Participant): boolean => {
  return participant.status === "online";
};

export const isParticipantAway = (participant: Participant): boolean => {
  return participant.status === "away";
};

export const isParticipantOffline = (participant: Participant): boolean => {
  return participant.status === "offline";
};
