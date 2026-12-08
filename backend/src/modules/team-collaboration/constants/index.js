// backend/src/modules/team-collaboration/constants/index.js
export const ROOM_CONSTANTS = {
  MAX_ROOM_NAME_LENGTH: 100,
  MAX_PARTICIPANTS: 50,
  DEFAULT_LANGUAGE: 'plaintext',
  INVITE_CODE_LENGTH: 8,
};

export const ROLE_TYPES = {
  OWNER: 'owner',
  EDITOR: 'editor',
  VIEWER: 'viewer',
};

export const PARTICIPANT_STATUS = {
  ONLINE: 'online',
  AWAY: 'away',
  OFFLINE: 'offline',
};

export const MESSAGE_TYPES = {
  CHAT: 'chat',
  SYSTEM: 'system',
  ANNOUNCEMENT: 'announcement',
  ATTACHMENT: 'attachment',
};

export const TASK_STATUS = {
  TODO: 'todo',
  IN_PROGRESS: 'in_progress',
  REVIEW: 'review',
  COMPLETED: 'completed',
};

export const TASK_PRIORITY = {
  LOW: 'low',
  MEDIUM: 'medium',
  HIGH: 'high',
  CRITICAL: 'critical',
};

export const ACTIVITY_TYPES = {
  JOIN: 'join',
  LEAVE: 'leave',
  FILE_CHANGE: 'file_change',
  CURSOR_MOVE: 'cursor_move',
  MESSAGE_SENT: 'message_sent',
  TASK_CREATED: 'task_created',
  TASK_UPDATED: 'task_updated',
  ROLE_CHANGED: 'role_changed',
};

export const SOCKET_EVENTS = {
  ROOM_CREATE: 'room:create',
  ROOM_JOIN: 'room:join',
  ROOM_LEAVE: 'room:leave',
  ROOM_PARTICIPANTS: 'room:participants',
  ROOM_ERROR: 'room:error',
  ROOM_CLOSED: 'room:closed',
  EDITOR_UPDATE: 'editor:update',
  EDITOR_SYNC: 'editor:sync',
  CURSOR_MOVE: 'cursor:move',
  CURSOR_SYNC: 'cursor:sync',
  SELECTION_UPDATE: 'selection:update',
  SELECTION_SYNC: 'selection:sync',
  CHAT_MESSAGE: 'chat:message',
  CHAT_RECEIVE: 'chat:receive',
  CHAT_TYPING: 'chat:typing',
  CHAT_TYPING_STOP: 'chat:typing:stop',
  CHAT_READ: 'chat:read',
  CHAT_REACTION: 'chat:reaction',
  CHAT_PIN: 'chat:pin',
  CHAT_UNPIN: 'chat:unpin',
  CHAT_DELETE: 'chat:delete',
  PRESENCE_UPDATE: 'presence:update',
  PRESENCE_SYNC: 'presence:sync',
  PRESENCE_STATUS: 'presence:status',
  TASK_CREATE: 'task:create',
  TASK_UPDATE: 'task:update',
  TASK_DELETE: 'task:delete',
  TASK_SYNC: 'task:sync',
  TASK_DRAG: 'task:drag',
  TASK_REORDER: 'task:reorder',
};

export default {
  ROOM_CONSTANTS,
  ROLE_TYPES,
  PARTICIPANT_STATUS,
  MESSAGE_TYPES,
  TASK_STATUS,
  TASK_PRIORITY,
  ACTIVITY_TYPES,
  SOCKET_EVENTS,
};