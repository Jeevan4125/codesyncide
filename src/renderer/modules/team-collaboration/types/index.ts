// src/renderer/modules/team-collaboration/types/index.ts

export interface User {
  id: number;
  full_name: string;
  username: string | null;
  email: string;
  is_verified: boolean;
}

export interface Participant {
  id: string;
  userId: number | null;
  guestId: string | null;
  username: string;
  role: "owner" | "editor" | "viewer";
  status: "online" | "away" | "offline";
  currentFile: string | null;
  cursorPosition: number | null;
  isTyping: boolean;
  joinedAt: Date;
  lastActive?: Date;
}

export interface ParticipantProfile {
  memberId: string;
  displayName: string;
  username: string | null;
  isVerified: boolean | null;
  accountCreatedAt: Date | string | null;
  role: Participant["role"];
  status: Participant["status"];
  joinedAt: Date | string | null;
  lastActive: Date | string | null;
  currentFile: string | null;
}

export interface Room {
  id: string;
  name: string;
  language: string;
  isPrivate: boolean;
  allowViewers: boolean;
  requireApproval: boolean;
  ownerId: number;
  ownerName: string;
  inviteCode: string;
  createdAt: Date;
  updatedAt: Date;
  isActive: boolean;
  participants: Participant[];
  participantCount: number;
}

export interface MessageReaction {
  id: string;
  userId: number | null;
  guestId: string | null;
  username: string;
  reaction: string;
  createdAt: Date;
}

export interface Message {
  id: string;
  roomId: string;
  userId: number | null;
  guestId: string | null;
  username: string;
  content: string;
  messageType: "chat" | "system" | "announcement" | "attachment";
  isPinned: boolean;
  parentId: string | null;
  createdAt: Date;
  updatedAt: Date;
  isEdited?: boolean;
  isDeleted?: boolean;
  seenBy?: string[];
  attachment?: MessageAttachment;
  reactions?: MessageReaction[];
  replies?: Message[];
}

export interface MessageAttachment {
  id: string;
  roomId: string;
  originalName: string;
  mimeType: string;
  size: number;
  caption?: string;
  createdAt?: Date | string;
}

export interface TaskComment {
  id: string;
  taskId: string;
  userId: number | null;
  guestId: string | null;
  username: string;
  content: string;
  createdAt: Date;
}

export interface Task {
  id: string;
  roomId: string;
  title: string;
  description: string | null;
  status: "todo" | "in_progress" | "review" | "completed";
  priority: "low" | "medium" | "high" | "critical";
  assignedUserId: number | null;
  assignedGuestId: string | null;
  assignedName: string | null;
  createdById: number;
  createdByName: string;
  dueDate: Date | null;
  progress: number;
  createdAt: Date;
  updatedAt: Date;
  comments?: TaskComment[];
}

export interface Activity {
  id: string;
  roomId: string;
  userId: number | null;
  guestId: string | null;
  username: string;
  type:
    | "join"
    | "leave"
    | "file_change"
    | "cursor_move"
    | "message_sent"
    | "task_created"
    | "task_updated"
    | "role_changed";
  details: any;
  createdAt: Date;
}

export interface SharedFileEntry {
  path: string;
  name: string;
  type: "file" | "folder";
  updated_at?: Date | string;
}

export interface CollaborationState {
  room: Room | null;
  participants: Participant[];
  messages: Message[];
  tasks: Task[];
  activities: Activity[];
  isConnected: boolean;
  isInRoom: boolean;
  isLoading: boolean;
  error: string | null;
  remoteEditorUpdate: RemoteEditorUpdate | null;
  remoteCursors: RemoteCursor[];
}

export interface CreateRoomData {
  name: string;
  language: string;
  isPrivate: boolean;
  allowViewers: boolean;
  requireApproval: boolean;
}

export interface JoinRoomData {
  inviteCode: string;
}

export interface SendMessageData {
  content: string;
  messageType?: "chat" | "announcement" | "attachment";
  parentId?: string | null;
}

export interface MessageReadReceipt {
  userId: number | null;
  guestId: string | null;
  username: string;
  lastReadAt: Date | string;
}

export interface MessageSearchOptions {
  term: string;
  senderUserId?: number | null;
  senderGuestId?: string | null;
  from?: string | null;
  to?: string | null;
}

export interface CreateTaskData {
  title: string;
  description?: string | null;
  status?: "todo" | "in_progress" | "review" | "completed";
  priority?: "low" | "medium" | "high" | "critical";
  assignedUserId?: number | null;
  assignedGuestId?: string | null;
  assignedName?: string | null;
  dueDate?: Date | null;
  progress?: number;
}

export interface UpdateTaskData {
  title?: string;
  description?: string | null;
  status?: "todo" | "in_progress" | "review" | "completed";
  priority?: "low" | "medium" | "high" | "critical";
  assignedUserId?: number | null;
  assignedGuestId?: string | null;
  assignedName?: string | null;
  dueDate?: Date | null;
  progress?: number;
}

export interface EditorSyncData {
  filePath: string;
  content?: string;
  delta?: any;
  version?: number;
}

export interface CursorData {
  filePath: string;
  position: { line: number; column: number };
  selection?: {
    startLine: number;
    startColumn: number;
    endLine: number;
    endColumn: number;
  };
}

export type ParticipantKey = string;

export const getParticipantKey = (p: {
  userId?: number | null;
  guestId?: string | null;
}): ParticipantKey => `${p.userId ?? ""}:${p.guestId ?? ""}`;

export interface RemoteEditorUpdate extends EditorSyncData {
  userId: number | null;
  guestId: string | null;
  username: string;
  timestamp: Date;
}

export interface RemoteCursor {
  key: ParticipantKey;
  userId: number | null;
  guestId: string | null;
  username: string;
  filePath: string;
  position: { line: number; column: number };
  selection?: CursorData["selection"];
  updatedAt: Date;
}

export interface EditorTypingStatus {
  roomId: string;
  participantId: string;
  username: string;
  filePath: string;
}

export const getEditorTypingKey = (
  status: Pick<EditorTypingStatus, "roomId" | "participantId" | "filePath">
): string =>
  `${status.roomId}:${status.participantId}:${status.filePath}`;

export interface SocketEventMap {
  // Room events
  "room:create": (
    data: CreateRoomData,
    callback: (response: any) => void
  ) => void;
  "room:join": (data: JoinRoomData, callback: (response: any) => void) => void;
  "room:leave": (
    data: undefined | null,
    callback?: (response: any) => void
  ) => void;
  "room:participants": (data: {
    roomId: string;
    participants: Participant[];
  }) => void;
  "room:error": (data: { message: string }) => void;
  "room:created": (data: { room: Room }) => void;
  "room:join:notification": (data: {
    username: string;
    timestamp: Date;
  }) => void;
  "room:leave:notification": (data: {
    username: string;
    timestamp: Date;
  }) => void;
  "room:closed": (data: { roomId: string; reason: string }) => void;

  // Editor events
  "editor:update": (data: EditorSyncData & { roomId: string }) => void;
  "editor:typing:start": (data: { roomId: string; filePath: string }) => void;
  "editor:typing:update": (data: { roomId: string; filePath: string }) => void;
  "editor:typing:stop": (data: { roomId: string; filePath: string }) => void;
  "editor:typing:started": (data: EditorTypingStatus) => void;
  "editor:typing:updated": (data: EditorTypingStatus) => void;
  "editor:typing:stopped": (
    data: Pick<EditorTypingStatus, "roomId" | "participantId" | "filePath">
  ) => void;
  "editor:sync": (
    data: EditorSyncData & {
      userId: number | null;
      guestId: string | null;
      username: string;
      timestamp: Date;
    }
  ) => void;
  "cursor:move": (data: CursorData & { roomId: string }) => void;
  "cursor:sync": (
    data: CursorData & {
      userId: number | null;
      guestId: string | null;
      username: string;
      timestamp: Date;
    }
  ) => void;
  "selection:update": (data: CursorData & { roomId: string }) => void;
  "selection:sync": (
    data: CursorData & {
      userId: number | null;
      guestId: string | null;
      username: string;
      timestamp: Date;
    }
  ) => void;
  "file:change": (data: {
    roomId: string;
    filePath: string;
    action: string;
  }) => void;
  "file:saved": (data: {
    roomId: string;
    filePath: string;
    content: string;
    userId: number | null;
    guestId: string | null;
    username: string;
    timestamp: Date;
  }) => void;

  // Chat events
  "chat:message": (
    data: {
      roomId: string;
      content: string;
      messageType?: string;
      parentId?: string | null;
    },
    callback: (response: any) => void
  ) => void;
  "chat:edit": (
    data: { messageId: string; content: string },
    callback: (response: any) => void
  ) => void;
  "chat:search": (
    data: { roomId: string } & MessageSearchOptions,
    callback: (response: any) => void
  ) => void;
  "chat:pinned": (
    data: { roomId: string },
    callback: (response: any) => void
  ) => void;
  "chat:read": (
    data: { roomId: string },
    callback: (response: any) => void
  ) => void;
  "chat:reads": (
    data: { roomId: string },
    callback: (response: any) => void
  ) => void;
  "chat:read:sync": (data: MessageReadReceipt & { roomId: string }) => void;
  "chat:receive": (data: Message) => void;
  "chat:notification": (data: { message: Message; roomName: string }) => void;
  "chat:typing": (data: { roomId: string; isTyping: boolean }) => void;
  "chat:typing:stop": (data: {
    roomId: string;
    userId: number | null;
    guestId: string | null;
  }) => void;
  "chat:reaction": (
    data: { messageId: string; reaction: string; action: "add" | "remove" },
    callback: (response: any) => void
  ) => void;
  "chat:reaction:sync": (data: {
    messageId: string;
    reactions: MessageReaction[];
    updatedAt: Date;
  }) => void;
  "chat:pin": (
    data: { messageId: string },
    callback: (response: any) => void
  ) => void;
  "chat:pin:sync": (data: {
    messageId: string;
    isPinned: boolean;
    updatedAt: Date;
  }) => void;
  "chat:delete": (
    data: { messageId: string },
    callback: (response: any) => void
  ) => void;
  "chat:delete:sync": (data: {
    messageId: string;
    deletedBy: string;
    timestamp: Date;
  }) => void;
  "chat:history": (
    data: { roomId: string; limit?: number; offset?: number; messageId?: string },
    callback: (response: any) => void
  ) => void;

  // Task events
  "task:create": (
    data: {
      roomId: string;
      title: string;
      description?: string | null;
      priority?: string;
      assignedUserId?: number | null;
      assignedGuestId?: string | null;
      assignedName?: string | null;
      dueDate?: Date | null;
    },
    callback: (response: any) => void
  ) => void;
  "task:update": (
    data: { taskId: string; updates: UpdateTaskData },
    callback: (response: any) => void
  ) => void;
  "task:delete": (
    data: { taskId: string },
    callback: (response: any) => void
  ) => void;
  "task:sync": (data: {
    action: string;
    task?: Task;
    taskId?: string;
    timestamp: Date;
  }) => void;
  "task:drag": (
    data: {
      roomId: string;
      taskId: string;
      sourceStatus: string;
      targetStatus: string;
      order?: number;
    },
    callback: (response: any) => void
  ) => void;
  "task:reorder": (
    data: { roomId: string; orderedIds: string[] },
    callback: (response: any) => void
  ) => void;

  // Presence events
  "presence:update": (
    data: {
      roomId: string;
      status: string;
      currentFile?: string;
      cursorPosition?: number;
    },
    callback?: (response: any) => void
  ) => void;
  "presence:sync": (data: { participants: Participant[] }) => void;
  "presence:status": (data: {
    userId: number | null;
    guestId: string | null;
    username: string;
    status: string;
    timestamp: Date;
  }) => void;
  "presence:get": (
    data: { roomId: string },
    callback: (response: any) => void
  ) => void;
  "presence:typing": (data: {
    userId: number | null;
    guestId: string | null;
    username: string;
    isTyping: boolean;
    timestamp: Date;
  }) => void;

  // Generic
  connect: () => void;
  disconnect: (reason: string) => void;
  connect_error: (error: Error) => void;
}