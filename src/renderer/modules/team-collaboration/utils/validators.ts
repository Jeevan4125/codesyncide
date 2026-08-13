export const isValidRoomName = (name: string): boolean => {
  return name.trim().length >= 1 && name.trim().length <= 100;
};

export const isValidInviteCode = (code: string): boolean => {
  return /^[A-Z0-9]{8}$/.test(code.trim().toUpperCase());
};

export const isValidMessageContent = (content: string): boolean => {
  return content.trim().length >= 1 && content.trim().length <= 10000;
};

export const isValidTaskTitle = (title: string): boolean => {
  return title.trim().length >= 1 && title.trim().length <= 200;
};

export const isValidTaskDescription = (description: string | null): boolean => {
  if (!description) return true;
  return description.length <= 2000;
};

export const isValidPriority = (priority: string): boolean => {
  return ["low", "medium", "high", "critical"].includes(priority);
};

export const isValidStatus = (status: string): boolean => {
  return ["todo", "in_progress", "review", "completed"].includes(status);
};

export const isValidRole = (role: string): boolean => {
  return ["owner", "editor", "viewer"].includes(role);
};

export const sanitizeMessage = (content: string): string => {
  return content.trim().slice(0, 10000).replace(/[<>]/g, "");
};

export const sanitizeRoomName = (name: string): string => {
  return name.trim().slice(0, 100).replace(/[<>]/g, "");
};

export const sanitizeTaskTitle = (title: string): string => {
  return title.trim().slice(0, 200).replace(/[<>]/g, "");
};
