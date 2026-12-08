import React, {
  createContext,
  useContext,
  useState,
  useEffect,
  useCallback,
  useRef,
  ReactNode,
} from "react";
import { useAuth } from "../../../components/AuthContext";
import { socketService } from "../services/socketService";
import { collaborationApi } from "../services/collaborationApi";
import { useNotificationStore } from "../../../store/notificationStore";
import {
  Room,
  Participant,
  Message,
  Task,
  Activity,
  CollaborationState,
  CreateRoomData,
  JoinRoomData,
  SendMessageData,
  MessageSearchOptions,
  MessageReadReceipt,
  CreateTaskData,
  UpdateTaskData,
  EditorSyncData,
  CursorData,
  RemoteEditorUpdate,
  RemoteCursor,
  EditorTypingStatus,
  getEditorTypingKey,
  getParticipantKey,
} from "../types";

const notifyMeetingToast = (message: string) => {
  window.dispatchEvent(
    new CustomEvent("showToast", {
      detail: {
        message,
        type: "success",
        duration: 3500,
        playNotificationSound: true,
      },
    }),
  );
};

const applyReadReceipt = (
  messages: Message[],
  receipt: MessageReadReceipt,
  currentUserId: number | null,
  currentGuestId: string | null,
) => {
  const isCurrentUser =
    (receipt.userId != null &&
      currentUserId != null &&
      String(receipt.userId) === String(currentUserId)) ||
    (receipt.guestId != null && receipt.guestId === currentGuestId);
  if (isCurrentUser) return messages;
  const readAt = new Date(receipt.lastReadAt).getTime();
  return messages.map((message) => {
    const sentAt = new Date(message.createdAt).getTime();
    const isOwnMessage =
      (message.userId != null &&
        currentUserId != null &&
        String(message.userId) === String(currentUserId)) ||
      (message.guestId != null && message.guestId === currentGuestId);
    if (!isOwnMessage || sentAt > readAt) return message;
    const seenBy = message.seenBy || [];
    return seenBy.includes(receipt.username)
      ? message
      : { ...message, seenBy: [...seenBy, receipt.username] };
  });
};

interface CollaborationContextType extends CollaborationState {
  createRoom: (data: CreateRoomData) => Promise<Room>;
  joinRoom: (data: JoinRoomData) => Promise<Room>;
  leaveRoom: () => Promise<void>;
  openRoomForMessage: (roomId: string, messageId: string) => Promise<void>;
  updateParticipantRole: (
    participantId: string,
    role: "editor" | "viewer",
  ) => Promise<void>;
  removeParticipant: (participantId: string) => Promise<void>;
  sendMessage: (data: SendMessageData) => Promise<Message>;
  sendTyping: (isTyping: boolean) => void;
  editorTyping: Record<string, EditorTypingStatus>;
  addReaction: (messageId: string, reaction: string) => Promise<void>;
  removeReaction: (messageId: string, reaction: string) => Promise<void>;
  togglePinMessage: (messageId: string) => Promise<void>;
  editMessage: (messageId: string, content: string) => Promise<Message>;
  deleteMessage: (messageId: string) => Promise<void>;
  createTask: (data: CreateTaskData) => Promise<Task>;
  updateTask: (taskId: string, data: UpdateTaskData) => Promise<Task>;
  deleteTask: (taskId: string) => Promise<void>;
  moveTask: (taskId: string, targetStatus: string) => Promise<void>;
  addTaskComment: (taskId: string, content: string) => Promise<void>;
  sendEditorUpdate: (data: EditorSyncData) => void;
  sendCursorMove: (data: CursorData) => void;
  updatePresence: (
    status: string,
    currentFile?: string,
    cursorPosition?: number,
  ) => void;
  fetchMessages: (limit?: number, offset?: number) => Promise<number>;
  searchMessages: (options: MessageSearchOptions) => Promise<Message[]>;
  fetchPinnedMessages: () => Promise<Message[]>;
  markMessagesRead: () => Promise<void>;
  fetchReadReceipts: () => Promise<void>;
  fetchTasks: (status?: string) => Promise<void>;
  fetchActivities: () => Promise<void>;
  refreshRoom: () => Promise<void>;
  clearCollaboration: () => void;
  isCollaborationPaused: boolean;
  setCollaborationPaused: (paused: boolean) => void;
}

const hotContext = import.meta.hot?.data
  .collaborationContext as
  | React.Context<CollaborationContextType | undefined>
  | undefined;
const CollaborationContext: React.Context<
  CollaborationContextType | undefined
> = hotContext ?? createContext<CollaborationContextType | undefined>(undefined);

if (import.meta.hot) {
  import.meta.hot.data.collaborationContext = CollaborationContext;
}

export const useCollaboration = () => {
  const context = useContext(CollaborationContext);
  if (!context) {
    throw new Error(
      "useCollaboration must be used within CollaborationProvider",
    );
  }
  return context;
};

interface CollaborationProviderProps {
  children: ReactNode;
}

export const CollaborationProvider: React.FC<CollaborationProviderProps> = ({
  children,
}) => {
  const { user, token, isGuest, guestId } = useAuth();

  const [state, setState] = useState<CollaborationState>({
    room: null,
    participants: [],
    messages: [],
    tasks: [],
    activities: [],
    isConnected: false,
    isInRoom: false,
    isLoading: false,
    error: null,
    remoteEditorUpdate: null,
    remoteCursors: [],
  });

  const socket = socketService.getSocket();
  const unsubscribeRef = useRef<(() => void)[]>([]);
  const inviteAttemptRef = useRef<string | null>(null);
  const activeRoomIdRef = useRef<string | null>(null);
  const leavingRoomRef = useRef(false);
  const notificationIdentityRef = useRef({
    userId: user && "id" in user && !("isGuest" in user) ? user.id : null,
    guestId,
    recipientKey: user && "id" in user
      ? `${"isGuest" in user ? "guest" : "user"}:${user.id}`
      : guestId
        ? `guest:${guestId}`
        : null,
  });
  notificationIdentityRef.current = {
    userId: user && "id" in user && !("isGuest" in user) ? user.id : null,
    guestId,
    recipientKey: user && "id" in user
      ? `${"isGuest" in user ? "guest" : "user"}:${user.id}`
      : guestId
        ? `guest:${guestId}`
        : null,
  };
  const [editorTyping, setEditorTyping] = useState<Record<string, EditorTypingStatus>>({});
  const [isCollaborationPaused, setIsCollaborationPaused] = useState(false);
  const collaborationPausedRef = useRef(false);

  const setCollaborationPaused = useCallback((paused: boolean) => {
    collaborationPausedRef.current = paused;
    setIsCollaborationPaused(paused);
    if (paused) {
      setEditorTyping({});
      setState((prev) => ({ ...prev, remoteEditorUpdate: null, remoteCursors: [] }));
    }
  }, []);

  useEffect(() => {
    activeRoomIdRef.current = state.room?.id ?? null;
    setEditorTyping({});
  }, [state.room?.id]);

  // Clear collaboration state when auth changes (logout/login)
  useEffect(() => {
    if (!token && !guestId) {
      console.log("🔄 Auth changed - clearing collaboration state");
      clearCollaboration();
    }
  }, [token, guestId]);

  // Initialize socket connection
  useEffect(() => {
    if (token || guestId) {
      console.log("🔌 Initializing socket connection...");
      socketService.connect(token, guestId);
      setState((prev) => ({
        ...prev,
        isConnected: socketService.isSocketConnected(),
      }));
    } else {
      socketService.disconnect();
      clearCollaboration();
    }

    return () => {
      socketService.disconnect();
    };
  }, [token, guestId]);

  useEffect(() =>{
    const socketInstance = socketService.getSocket();
    if (!socketInstance) return;

    const chatNotificationHandler = (data: {
      message: Message;
      roomName: string;
    }) => {
      const { message, roomName } = data || {};
      if (collaborationPausedRef.current) return;
      const identity = notificationIdentityRef.current;
      if (
        !message?.id ||
        !message.roomId ||
        message.messageType !== "chat" ||
        !identity.recipientKey ||
        (identity.userId !== null &&
          String(message.userId) === String(identity.userId)) ||
        (identity.guestId && message.guestId === identity.guestId)
      ) {
        return;
      }

      useNotificationStore.getState().addCollaborationChatNotification({
        roomId: message.roomId,
        roomName: roomName || "Collaboration room",
        messageId: message.id,
        senderId: message.userId,
        senderGuestId: message.guestId,
        senderName: message.username || "Team member",
        message: message.content,
        createdAt: message.createdAt,
        recipientKey: identity.recipientKey,
      });
    };
    socketInstance.on("chat:notification", chatNotificationHandler);
    return () => {
      socketInstance.off("chat:notification", chatNotificationHandler);
    };
  }, [guestId, token]);

  // Socket event listeners
  useEffect(() => {
    const socketInstance = socketService.getSocket();
    if (!socketInstance) {
      console.warn("⚠️ No socket instance available");
      return;
    }

    console.log("📡 Setting up socket event listeners...");

    const cleanupFunctions: (() => void)[] = [];

    // Room participants update
    const participantsHandler = (data: {
      roomId: string;
      participants: Participant[];
    }) => {
      console.log("👥 Participants updated:", data.participants.length);
      setState((prev) => ({
        ...prev,
        participants: data.participants,
      }));
    };
    socketInstance.on("room:participants", participantsHandler);
    cleanupFunctions.push(() => socketInstance.off("room:participants"));

    const editorTypingStarted = (status: EditorTypingStatus) => {
      if (collaborationPausedRef.current) return;
      if (status.roomId !== activeRoomIdRef.current) return;
      const key = getEditorTypingKey(status);
      setEditorTyping((current) =>
        current[key] ? current : { ...current, [key]: status },
      );
    };
    const editorTypingUpdated = editorTypingStarted;
    const editorTypingStopped = (
      status: Pick<EditorTypingStatus, "roomId" | "participantId" | "filePath">,
    ) => {
      if (status.roomId !== activeRoomIdRef.current) return;
      const key = getEditorTypingKey(status);
      setEditorTyping((current) => {
        if (!current[key]) return current;
        const next = { ...current };
        delete next[key];
        return next;
      });
    };
    socketInstance.on("editor:typing:started", editorTypingStarted);
    socketInstance.on("editor:typing:updated", editorTypingUpdated);
    socketInstance.on("editor:typing:stopped", editorTypingStopped);
    cleanupFunctions.push(() => socketInstance.off("editor:typing:started", editorTypingStarted));
    cleanupFunctions.push(() => socketInstance.off("editor:typing:updated", editorTypingUpdated));
    cleanupFunctions.push(() => socketInstance.off("editor:typing:stopped", editorTypingStopped));

    const activityHandler = (activity: Activity) => {
      if (collaborationPausedRef.current) return;
      setState((prev) => ({
        ...prev,
        activities: [
          activity,
          ...prev.activities.filter((item) => item.id !== activity.id),
        ].slice(0, 100),
      }));
    };
    socketInstance.on("room:activity", activityHandler);
    cleanupFunctions.push(() => socketInstance.off("room:activity", activityHandler));

    const removedFromRoomHandler = (data: { roomId: string }) => {
      if (activeRoomIdRef.current !== data.roomId) return;
      activeRoomIdRef.current = null;
      socketService.clearRoomId();
      setEditorTyping({});
      notifyMeetingToast("You have left the meeting.");
      setState((prev) => {
        if (prev.room?.id !== data.roomId) return prev;
        return {
          ...prev,
          room: null,
          participants: [],
          messages: [],
          tasks: [],
          activities: [],
          isInRoom: false,
          isLoading: false,
          error: "You were removed from this collaboration room.",
          remoteEditorUpdate: null,
          remoteCursors: [],
        };
      });
    };
    socketInstance.on("room:removed", removedFromRoomHandler);
    cleanupFunctions.push(() =>
      socketInstance.off("room:removed", removedFromRoomHandler),
    );

    const roomClosedHandler = (data: { roomId: string; reason: string }) => {
      if (activeRoomIdRef.current !== data.roomId) return;
      activeRoomIdRef.current = null;
      socketService.clearRoomId();
      setEditorTyping({});
      notifyMeetingToast("Meeting ended");
      setState((prev) => {
        if (prev.room?.id !== data.roomId) return prev;
        return {
          ...prev,
          room: null,
          participants: [],
          messages: [],
          tasks: [],
          activities: [],
          isInRoom: false,
          isLoading: false,
          remoteEditorUpdate: null,
          remoteCursors: [],
        };
      });
    };
    socketInstance.on("room:closed", roomClosedHandler);
    cleanupFunctions.push(() =>
      socketInstance.off("room:closed", roomClosedHandler),
    );

    // Room error
    const errorHandler = (data: { message: string }) => {
      console.error("❌ Room error:", data.message);
      setState((prev) => ({ ...prev, error: data.message }));
    };
    socketInstance.on("room:error", errorHandler);
    cleanupFunctions.push(() => socketInstance.off("room:error"));

    // Room created
    const roomCreatedHandler = (data: { room: Room }) => {
      console.log("✅ Room created:", data.room);
      setState((prev) => ({
        ...prev,
        room: data.room,
        isInRoom: true,
        isLoading: false,
      }));
    };
    socketInstance.on("room:created", roomCreatedHandler);
    cleanupFunctions.push(() => socketInstance.off("room:created"));

    // Chat receive - KEY EVENT FOR RECEIVING MESSAGES
    const chatReceiveHandler = (data: Message) => {
      if (collaborationPausedRef.current) return;
      console.log("📩 Chat receive from socket:", data);
      console.log("📩 Current messages count:", state.messages.length);
      
      setState((prev) => {
        const exists = prev.messages.some((m) => m.id === data.id);
        if (exists) {
          console.log("⚠️ Message already exists, skipping duplicate");
          return prev;
        }
        const newMessages = [...prev.messages, data];
        console.log("✅ New messages count:", newMessages.length);
        return {
          ...prev,
          messages: newMessages,
        };
      });
    };
    socketInstance.on("chat:receive", chatReceiveHandler);
    cleanupFunctions.push(() => socketInstance.off("chat:receive"));

    const reactionSyncHandler = (data: {
      messageId: string;
      reactions: Message["reactions"];
    }) => {
      if (collaborationPausedRef.current) return;
      setState((prev) => ({
        ...prev,
        messages: prev.messages.map((message) =>
          message.id === data.messageId
            ? { ...message, reactions: data.reactions || [] }
            : message,
        ),
      }));
    };
    socketInstance.on("chat:reaction:sync", reactionSyncHandler);
    cleanupFunctions.push(() => socketInstance.off("chat:reaction:sync", reactionSyncHandler));

    const pinSyncHandler = (data: { messageId: string; isPinned: boolean }) => {
      if (collaborationPausedRef.current) return;
      setState((prev) => ({
        ...prev,
        messages: prev.messages.map((message) =>
          message.id === data.messageId
            ? { ...message, isPinned: data.isPinned }
            : message,
        ),
      }));
    };
    socketInstance.on("chat:pin:sync", pinSyncHandler);
    cleanupFunctions.push(() => socketInstance.off("chat:pin:sync", pinSyncHandler));

    const editSyncHandler = (data: { message: Message }) => {
      if (collaborationPausedRef.current) return;
      setState((prev) => ({
        ...prev,
        messages: prev.messages.map((message) =>
          message.id === data.message.id ? data.message : message,
        ),
      }));
    };
    socketInstance.on("chat:edit:sync", editSyncHandler);
    cleanupFunctions.push(() => socketInstance.off("chat:edit:sync", editSyncHandler));

    const deleteSyncHandler = (data: { message: Message }) => {
      if (collaborationPausedRef.current) return;
      setState((prev) => ({
        ...prev,
        messages: prev.messages.map((message) =>
          message.id === data.message.id ? data.message : message,
        ),
      }));
    };
    socketInstance.on("chat:delete:sync", deleteSyncHandler);
    cleanupFunctions.push(() => socketInstance.off("chat:delete:sync", deleteSyncHandler));

    const readSyncHandler = (receipt: MessageReadReceipt & { roomId: string }) => {
      if (collaborationPausedRef.current) return;
      if (receipt.roomId !== activeRoomIdRef.current) return;
      const identity = notificationIdentityRef.current;
      setState((prev) => ({
        ...prev,
        messages: applyReadReceipt(
          prev.messages,
          receipt,
          identity.userId,
          identity.guestId,
        ),
      }));
    };
    socketInstance.on("chat:read:sync", readSyncHandler);
    cleanupFunctions.push(() => socketInstance.off("chat:read:sync", readSyncHandler));

    // Chat typing
    const typingHandler = (data: {
      userId: number | null;
      guestId: string | null;
      username: string;
      isTyping: boolean;
    }) => {
      if (collaborationPausedRef.current) return;
      setState((prev) => ({
        ...prev,
        participants: prev.participants.map((p) => {
          const isUser =
            (data.userId && p.userId === data.userId) ||
            (data.guestId && p.guestId === data.guestId);
          if (isUser) {
            return { ...p, isTyping: data.isTyping };
          }
          return p;
        }),
      }));
    };
    socketInstance.on("chat:typing", typingHandler);
    cleanupFunctions.push(() => socketInstance.off("chat:typing"));

    // Task sync
    const taskSyncHandler = (data: {
      action: string;
      task?: Task;
      taskId?: string;
      timestamp: Date;
    }) => {
      if (collaborationPausedRef.current) return;
      setState((prev) => {
        let tasks = [...prev.tasks];
        if (data.action === "created" && data.task) {
          tasks = [...tasks, data.task];
        } else if (data.action === "updated" && data.task) {
          tasks = tasks.map((t) => (t.id === data.task!.id ? data.task! : t));
        } else if (data.action === "deleted" && data.taskId) {
          tasks = tasks.filter((t) => t.id !== data.taskId);
        }
        return { ...prev, tasks };
      });
    };
    socketInstance.on("task:sync", taskSyncHandler);
    cleanupFunctions.push(() => socketInstance.off("task:sync"));

    // Presence sync
    const presenceSyncHandler = (data: { participants: Participant[] }) => {
      if (collaborationPausedRef.current) return;
      setState((prev) => ({
        ...prev,
        participants: data.participants,
      }));
    };
    socketInstance.on("presence:sync", presenceSyncHandler);
    cleanupFunctions.push(() => socketInstance.off("presence:sync"));

    // Editor sync
    const editorSyncHandler = (
      data: EditorSyncData & {
        userId: number | null;
        guestId: string | null;
        username: string;
        timestamp: Date;
      },
    ) => {
      if (collaborationPausedRef.current) return;
      const update: RemoteEditorUpdate = { ...data };
      setState((prev) => ({ ...prev, remoteEditorUpdate: update }));
    };
    socketInstance.on("editor:sync", editorSyncHandler);
    cleanupFunctions.push(() => socketInstance.off("editor:sync"));

    // Cursor sync
    const cursorSyncHandler = (
      data: CursorData & {
        userId: number | null;
        guestId: string | null;
        username: string;
        timestamp: Date;
      },
    ) => {
      if (collaborationPausedRef.current) return;
      const key = getParticipantKey(data);
      const cursor: RemoteCursor = {
        key,
        userId: data.userId,
        guestId: data.guestId,
        username: data.username,
        filePath: data.filePath,
        position: data.position,
        selection: data.selection,
        updatedAt: data.timestamp,
      };
      setState((prev) => ({
        ...prev,
        remoteCursors: [
          ...prev.remoteCursors.filter((c) => c.key !== key),
          cursor,
        ],
      }));
    };
    socketInstance.on("cursor:sync", cursorSyncHandler);
    cleanupFunctions.push(() => socketInstance.off("cursor:sync"));

    // Selection sync
    const selectionSyncHandler = (
      data: CursorData & {
        userId: number | null;
        guestId: string | null;
        username: string;
        timestamp: Date;
      },
    ) => {
      if (collaborationPausedRef.current) return;
      const key = getParticipantKey(data);
      setState((prev) => {
        const existing = prev.remoteCursors.find((c) => c.key === key);
        const cursor: RemoteCursor = {
          key,
          userId: data.userId,
          guestId: data.guestId,
          username: data.username,
          filePath: data.filePath,
          position: existing?.position ?? data.position,
          selection: data.selection,
          updatedAt: data.timestamp,
        };
        return {
          ...prev,
          remoteCursors: [
            ...prev.remoteCursors.filter((c) => c.key !== key),
            cursor,
          ],
        };
      });
    };
    socketInstance.on("selection:sync", selectionSyncHandler);
    cleanupFunctions.push(() => socketInstance.off("selection:sync"));

    // Update connection status
    const connectHandler = () => {
      console.log("🔌 Socket connected");
      setState((prev) => ({ ...prev, isConnected: true }));
    };
    socketInstance.on("connect", connectHandler);
    cleanupFunctions.push(() => socketInstance.off("connect"));

    const disconnectHandler = () => {
      console.log("🔌 Socket disconnected");
      setState((prev) => ({ ...prev, isConnected: false }));
    };
    socketInstance.on("disconnect", disconnectHandler);
    cleanupFunctions.push(() => socketInstance.off("disconnect"));

    unsubscribeRef.current = cleanupFunctions;

    return () => {
      console.log("🧹 Cleaning up socket event listeners");
      cleanupFunctions.forEach((fn) => fn());
      unsubscribeRef.current = [];
    };
  }, []);

  // Create room
  const createRoom = useCallback(
    async (data: CreateRoomData): Promise<Room> => {
      setState((prev) => ({ ...prev, isLoading: true, error: null }));
      try {
        const response = await collaborationApi.createRoom(data);
        if (!response.success) {
          throw new Error("Failed to create room");
        }

        const room = response.data;
        console.log("Room created via API:", room);

        socketService.setRoomId(room.inviteCode);

        socketService.emit(
          "room:join",
          { inviteCode: room.inviteCode },
          (socketResponse: any) => {
            console.log("Socket join response:", socketResponse);
            if (socketResponse && socketResponse.success) {
              socketService.markRoomJoined(room.inviteCode);
              setState((prev) => ({
                ...prev,
                room: socketResponse.data,
                participants: socketResponse.data.participants || [],
                isInRoom: true,
                isLoading: false,
              }));
            } else {
              setState((prev) => ({
                ...prev,
                isLoading: false,
                error:
                  socketResponse?.message || "Failed to join room via socket",
              }));
            }
          },
        );

        return room;
      } catch (error: any) {
        console.error("Create room error:", error);
        setState((prev) => ({
          ...prev,
          isLoading: false,
          error: error.message || "Failed to create room",
        }));
        throw error;
      }
    },
    [],
  );

  // Join room
  const joinRoom = useCallback(async (data: JoinRoomData): Promise<Room> => {
    setState((prev) => ({ ...prev, isLoading: true, error: null }));
    try {
      const socket = socketService.getSocket();
      if (!socket?.connected) {
        throw new Error("Realtime connection is unavailable. Reconnect and try again.");
      }
      if (!isGuest) {
        const response = await collaborationApi.joinRoom(data);
        if (!response.success) {
          throw new Error("Failed to join room");
        }
        console.log("Joined room via API:", response.data);
        socketService.setRoomId(response.data.inviteCode);
      } else {
        socketService.setRoomId(data.inviteCode);
      }

      const joinedRoom = await new Promise<Room>((resolve, reject) => {
        let finished = false;
        const timeout = window.setTimeout(() => {
          finished = true;
          socketService.clearRoomId();
          reject(new Error("Timed out while connecting to the collaboration room"));
        }, 15000);
        socket.emit("room:join", { inviteCode: data.inviteCode }, (socketResponse: any) => {
          if (finished) {
            if (socketResponse?.success) socket.emit("room:leave");
            return;
          }
          finished = true;
          window.clearTimeout(timeout);
          console.log("Socket join response:", socketResponse);
          if (socketResponse?.success && socketResponse.data) {
            socketService.markRoomJoined(data.inviteCode);
            setState((prev) => ({
              ...prev,
              room: socketResponse.data,
              participants: socketResponse.data.participants || [],
              isInRoom: true,
              isLoading: false,
            }));
            resolve(socketResponse.data);
          } else {
            socketService.clearRoomId();
            reject(new Error(socketResponse?.message || "Failed to join room via socket"));
            setState((prev) => ({
              ...prev,
              isLoading: false,
              error: socketResponse?.message || "Failed to join room via socket",
            }));
          }
        });
      });

      return joinedRoom;
    } catch (error: any) {
      console.error("Join room error:", error);
      setState((prev) => ({ ...prev, isLoading: false, error: error.message }));
      throw error;
    }
  }, [isGuest]);

  const inviteCode = new URLSearchParams(window.location.search).get("invite");
  useEffect(() => {
    if (
      (!token && !guestId) ||
      !inviteCode ||
      state.isInRoom ||
      inviteAttemptRef.current === inviteCode
    ) {
      return;
    }

    const socket = socketService.getSocket();
    if (!socket) return;
    const joinFromInvite = () => {
      if (inviteAttemptRef.current === inviteCode) return;
      inviteAttemptRef.current = inviteCode;
      void joinRoom({ inviteCode })
        .then(() => {
          const nextUrl = new URL(window.location.href);
          nextUrl.searchParams.delete("invite");
          window.history.replaceState(window.history.state, "", nextUrl);
        })
        .catch((error: unknown) => {
          const message =
            error instanceof Error ? error.message : "Could not join the collaboration room";
          setState((prev) => ({ ...prev, error: message }));
        });
    };

    if (socket.connected) {
      joinFromInvite();
      return;
    }
    socket.once("connect", joinFromInvite);
    return () => {
      socket.off("connect", joinFromInvite);
    };
  }, [guestId, inviteCode, joinRoom, state.isInRoom, token]);

  // Leave room
  const leaveRoom = useCallback(async (): Promise<void> => {
    if (!state.room || leavingRoomRef.current) return;

    const roomId = state.room.id;
    leavingRoomRef.current = true;
    activeRoomIdRef.current = null;
    setState((prev) => ({ ...prev, isLoading: true, isInRoom: false }));
    try {
      if (!isGuest) {
        await collaborationApi.leaveRoom(roomId);
      }
      socketService.emit("room:leave", null);

      socketService.clearRoomId();
      notifyMeetingToast("You have left the meeting.");

      setState((prev) => ({
        ...prev,
        room: null,
        participants: [],
        messages: [],
        tasks: [],
        activities: [],
        isInRoom: false,
        isLoading: false,
        remoteEditorUpdate: null,
        remoteCursors: [],
      }));
      setEditorTyping({});
    } catch (error: any) {
      if (error?.response?.status === 403) {
        socketService.emit("room:leave", null);
        socketService.clearRoomId();
        setState((prev) => ({
          ...prev,
          room: null,
          participants: [],
          messages: [],
          tasks: [],
          activities: [],
          isInRoom: false,
          isLoading: false,
          remoteEditorUpdate: null,
          remoteCursors: [],
          error: null,
        }));
        setEditorTyping({});
        notifyMeetingToast("You have left the meeting.");
        return;
      }

      activeRoomIdRef.current = roomId;
      console.error("Leave room error:", error);
      setState((prev) => ({ ...prev, isLoading: false, isInRoom: true, error: error.message }));
    } finally {
      leavingRoomRef.current = false;
    }
  }, [isGuest, state.room]);

  const openRoomForMessage = useCallback(
    async (roomId: string, targetMessageId: string): Promise<void> => {
      let targetRoom = state.room;
      if (!targetRoom || targetRoom.id !== roomId) {
        const response = await collaborationApi.getRoomInfo(roomId);
        if (!response.success || !response.data?.inviteCode) {
          throw new Error("You no longer have access to this collaboration room.");
        }
        targetRoom = await joinRoom({ inviteCode: response.data.inviteCode });
      }

      const socketInstance = socketService.getSocket();
      if (!socketInstance?.connected) {
        throw new Error("Collaboration is offline. Reconnect and try again.");
      }

      const messages = await new Promise<Message[]>((resolve, reject) => {
        const timeout = window.setTimeout(
          () => reject(new Error("Timed out while loading this chat.")),
          15000,
        );
        socketInstance.emit(
          "chat:history",
          {
            roomId,
            limit: 100,
            offset: 0,
            messageId: targetMessageId,
          },
          (response: { success?: boolean; data?: Message[]; message?: string }) => {
            window.clearTimeout(timeout);
            if (!response?.success || !response.data) {
              reject(new Error(response?.message || "Could not load room messages."));
              return;
            }
            resolve(
              [...response.data].sort(
                (left, right) =>
                  new Date(left.createdAt).getTime() -
                  new Date(right.createdAt).getTime(),
              ),
            );
          },
        );
      });

      setState((current) =>
        current.room?.id === roomId ? { ...current, messages } : current,
      );
    },
    [joinRoom, state.room],
  );

  const updateParticipantRole = useCallback(
    async (participantId: string, role: "editor" | "viewer"): Promise<void> => {
      if (!state.room) throw new Error("Not in a room");
      const response = await collaborationApi.updateParticipantRole(
        state.room.id,
        participantId,
        role,
      );
      if (!response.success) throw new Error("Failed to update member role");
      setState((prev) => ({
        ...prev,
        room: response.data,
        participants: response.data.participants || [],
      }));
    },
    [state.room],
  );

  const removeParticipant = useCallback(
    async (participantId: string): Promise<void> => {
      if (!state.room) throw new Error("Not in a room");
      const response = await collaborationApi.removeParticipant(
        state.room.id,
        participantId,
      );
      if (!response.success) throw new Error("Failed to remove member");
      setState((prev) => ({
        ...prev,
        room: response.data,
        participants: response.data.participants || [],
      }));
    },
    [state.room],
  );

  // Send message - THIS IS THE KEY FUNCTION
  const sendMessage = useCallback(
    async (data: SendMessageData): Promise<Message> => {
      if (!state.room) {
        console.error("❌ Not in a room");
        throw new Error("Not in a room");
      }

      console.log("📤 Sending message:", data);
      console.log("📌 Room ID:", state.room.id);

      const send = () => new Promise<Message>((resolve, reject) => {
        socketService.emit(
          "chat:message",
          {
            roomId: state.room!.id,
            content: data.content,
            messageType: data.messageType || "chat",
            parentId: data.parentId ?? null,
          },
          (socketResponse: any) => {
            console.log("📩 Message response from server:", socketResponse);
            if (socketResponse && socketResponse.success) {
              const newMessage = socketResponse.data;
              console.log("✅ New message data:", newMessage);
              
              setState((prev) => {
                const exists = prev.messages.some((m) => m.id === newMessage.id);
                if (exists) {
                  return prev;
                }
                const updatedMessages = [...prev.messages, newMessage];
                console.log("📊 Updated messages count:", updatedMessages.length);
                return {
                  ...prev,
                  messages: updatedMessages,
                };
              });
              resolve(newMessage);
            } else {
              reject(new Error(socketResponse?.message || "Failed to send message"));
            }
          }
        );
      });

      try {
        await socketService.ensureRoomJoined(state.room.inviteCode);
        return await send();
      } catch (error) {
        const message = error instanceof Error ? error.message : "";
        if (!/not connected to a room|not in this room/i.test(message)) {
          throw error;
        }
        await socketService.ensureRoomJoined(state.room.inviteCode, true);
        return send();
      }
    },
    [state.room],
  );

  // Send typing indicator
  const sendTyping = useCallback(
    (isTyping: boolean): void => {
      if (!state.room) return;
      socketService.emit("chat:typing", {
        roomId: state.room.id,
        isTyping,
      });
    },
    [state.room],
  );

  // Add reaction
  const addReaction = useCallback(
    async (messageId: string, reaction: string): Promise<void> => {
      return new Promise((resolve, reject) => {
        socketService.emit(
          "chat:reaction",
          { messageId, reaction, action: "add" },
          (socketResponse: any) => {
            if (socketResponse && socketResponse.success) {
              resolve();
            } else {
              reject(
                new Error(socketResponse?.message || "Failed to add reaction"),
              );
            }
          },
        );
      });
    },
    [],
  );

  // Remove reaction
  const removeReaction = useCallback(
    async (messageId: string, reaction: string): Promise<void> => {
      return new Promise((resolve, reject) => {
        socketService.emit(
          "chat:reaction",
          { messageId, reaction, action: "remove" },
          (socketResponse: any) => {
            if (socketResponse && socketResponse.success) {
              resolve();
            } else {
              reject(
                new Error(
                  socketResponse?.message || "Failed to remove reaction",
                ),
              );
            }
          },
        );
      });
    },
    [],
  );

  // Toggle pin message
  const togglePinMessage = useCallback(
    async (messageId: string): Promise<void> => {
      await new Promise<void>((resolve, reject) => {
        socketService.emit("chat:pin", { messageId }, (response: any) => {
          if (response?.success) resolve();
          else reject(new Error(response?.message || "Could not update pinned message."));
        });
      });
    },
    [],
  );

  const editMessage = useCallback(
    async (messageId: string, content: string): Promise<Message> => {
      return new Promise((resolve, reject) => {
        socketService.emit(
          "chat:edit",
          { messageId, content },
          (response: { success?: boolean; data?: Message; message?: string }) => {
            if (response?.success && response.data) resolve(response.data);
            else reject(new Error(response?.message || "Could not edit message."));
          },
        );
      });
    },
    [],
  );

  // Delete message
  const deleteMessage = useCallback(
    async (messageId: string): Promise<void> => {
      return new Promise((resolve, reject) => {
        socketService.emit(
          "chat:delete",
          { messageId },
          (socketResponse: any) => {
            if (socketResponse && socketResponse.success) {
              setState((prev) => ({
                ...prev,
                messages: prev.messages.map((message) =>
                  message.id === messageId
                    ? {
                        ...message,
                        content: "This message was deleted",
                        isDeleted: true,
                        isPinned: false,
                      }
                    : message,
                ),
              }));
              resolve();
            } else {
              reject(
                new Error(
                  socketResponse?.message || "Failed to delete message",
                ),
              );
            }
          },
        );
      });
    },
    [],
  );

  // Create task
  const createTask = useCallback(
    async (data: CreateTaskData): Promise<Task> => {
      if (!state.room) {
        throw new Error("Not in a room");
      }

      await socketService.ensureRoomJoined(state.room.inviteCode);

      return new Promise((resolve, reject) => {
        const timeout = window.setTimeout(() => {
          reject(new Error("Timed out creating the task. Check the room connection and try again."));
        }, 15000);

        socketService.emit(
          "task:create",
          {
            roomId: state.room!.id,
            title: data.title,
            description: data.description || null,
            priority: data.priority || "medium",
            assignedUserId: data.assignedUserId ?? null,
            assignedGuestId: data.assignedGuestId ?? null,
            assignedName: data.assignedName ?? null,
            dueDate: data.dueDate || null,
          },
          (socketResponse: any) => {
            window.clearTimeout(timeout);
            if (socketResponse && socketResponse.success) {
              resolve(socketResponse.data);
            } else {
              reject(
                new Error(socketResponse?.message || "Failed to create task"),
              );
            }
          },
        );
      });
    },
    [state.room],
  );

  // Update task
  const updateTask = useCallback(
    async (taskId: string, data: UpdateTaskData): Promise<Task> => {
      return new Promise((resolve, reject) => {
        socketService.emit(
          "task:update",
          {
            taskId,
            updates: data,
          },
          (socketResponse: any) => {
            if (socketResponse && socketResponse.success) {
              resolve(socketResponse.data);
            } else {
              reject(
                new Error(socketResponse?.message || "Failed to update task"),
              );
            }
          },
        );
      });
    },
    [],
  );

  // Delete task
  const deleteTask = useCallback(async (taskId: string): Promise<void> => {
    return new Promise((resolve, reject) => {
      socketService.emit("task:delete", { taskId }, (socketResponse: any) => {
        if (socketResponse && socketResponse.success) {
          setState((prev) => ({
            ...prev,
            tasks: prev.tasks.filter((t) => t.id !== taskId),
          }));
          resolve();
        } else {
          reject(new Error(socketResponse?.message || "Failed to delete task"));
        }
      });
    });
  }, []);

  // Move task
  const moveTask = useCallback(
    async (taskId: string, targetStatus: string): Promise<void> => {
      if (!state.room) return;

      const task = state.tasks.find((t) => t.id === taskId);
      if (!task) return;

      return new Promise((resolve, reject) => {
        socketService.emit(
          "task:drag",
          {
            roomId: state.room!.id,
            taskId,
            sourceStatus: task.status,
            targetStatus,
          },
          (socketResponse: any) => {
            if (socketResponse && socketResponse.success) {
              resolve();
            } else {
              reject(
                new Error(socketResponse?.message || "Failed to move task"),
              );
            }
          },
        );
      });
    },
    [state.room, state.tasks],
  );

  // Add task comment
  const addTaskComment = useCallback(
    async (taskId: string, content: string): Promise<void> => {
      try {
        const response = await collaborationApi.addTaskComment(taskId, content);
        if (response.success) {
          setState((prev) => ({
            ...prev,
            tasks: prev.tasks.map((t) => (t.id === taskId ? response.data : t)),
          }));
        }
      } catch (error: any) {
        setState((prev) => ({ ...prev, error: error.message }));
        throw error;
      }
    },
    [],
  );

  // Send editor update
  const sendEditorUpdate = useCallback(
    (data: EditorSyncData): void => {
      if (!state.room || collaborationPausedRef.current) return;
      socketService.emit("editor:update", { ...data, roomId: state.room.id });
    },
    [state.room],
  );

  // Send cursor move
  const sendCursorMove = useCallback(
    (data: CursorData): void => {
      if (!state.room || collaborationPausedRef.current) return;
      socketService.emit("cursor:move", { ...data, roomId: state.room.id });
    },
    [state.room],
  );

  // Update presence
  const updatePresence = useCallback(
    (status: string, currentFile?: string, cursorPosition?: number): void => {
      if (!state.room || collaborationPausedRef.current) return;
      socketService.emit("presence:update", {
        roomId: state.room.id,
        status,
        currentFile,
        cursorPosition,
      });
    },
    [state.room],
  );

  // Fetch messages
  const fetchMessages = useCallback(
    async (limit = 50, offset = 0): Promise<number> => {
      if (!state.room) return 0;
      const room = state.room;
      const socketInstance = socketService.getSocket();
      if (!socketInstance?.connected) {
        throw new Error("Chat is offline. Reconnect and try again.");
      }

      await socketService.ensureRoomJoined(room.inviteCode);
      const response = await new Promise<{
        success?: boolean;
        data?: Message[];
        message?: string;
      }>((resolve, reject) => {
        const timeout = window.setTimeout(
          () => reject(new Error("Timed out while loading chat messages.")),
          15000,
        );
        socketInstance.emit(
          "chat:history",
          { roomId: room.id, limit, offset },
          (result: { success?: boolean; data?: Message[]; message?: string }) => {
            window.clearTimeout(timeout);
            if (!result?.success || !result.data) {
              reject(new Error(result?.message || "Could not load chat messages."));
              return;
            }
            resolve(result);
          },
        );
      });

      const page = [...response.data!].reverse();
      setState((prev) => {
        if (prev.room?.id !== room.id) return prev;
        const byId = new Map(prev.messages.map((message) => [message.id, message]));
        page.forEach((message) => byId.set(message.id, message));
        const messages = [...byId.values()].sort(
          (left, right) =>
            new Date(left.createdAt).getTime() - new Date(right.createdAt).getTime(),
        );
        return { ...prev, messages };
      });
      return page.length;
    },
    [state.room],
  );

  const searchMessages = useCallback(
    async (options: MessageSearchOptions): Promise<Message[]> => {
      if (!state.room) return [];
      await socketService.ensureRoomJoined(state.room.inviteCode);
      const socketInstance = socketService.getSocket();
      if (!socketInstance?.connected) throw new Error("Chat is offline.");
      return new Promise((resolve, reject) => {
        const timeout = window.setTimeout(
          () => reject(new Error("Timed out while searching messages.")),
          12000,
        );
        socketInstance.emit(
          "chat:search",
          { ...options, roomId: state.room!.id },
          (response: { success?: boolean; data?: Message[]; message?: string }) => {
            window.clearTimeout(timeout);
            if (response?.success && response.data) resolve(response.data);
            else reject(new Error(response?.message || "Message search failed."));
          },
        );
      });
    },
    [state.room],
  );

  const fetchPinnedMessages = useCallback(async (): Promise<Message[]> => {
    if (!state.room) return [];
    await socketService.ensureRoomJoined(state.room.inviteCode);
    const socketInstance = socketService.getSocket();
    if (!socketInstance?.connected) throw new Error("Chat is offline.");
    return new Promise((resolve, reject) => {
      const timeout = window.setTimeout(
        () => reject(new Error("Timed out while loading pinned messages.")),
        12000,
      );
      socketInstance.emit(
        "chat:pinned",
        { roomId: state.room!.id },
        (response: { success?: boolean; data?: Message[]; message?: string }) => {
          window.clearTimeout(timeout);
          if (response?.success && response.data) resolve(response.data);
          else reject(new Error(response?.message || "Could not load pinned messages."));
        },
      );
    });
  }, [state.room]);

  const markMessagesRead = useCallback(async (): Promise<void> => {
    if (!state.room) return;
    await socketService.ensureRoomJoined(state.room.inviteCode);
    const socketInstance = socketService.getSocket();
    if (!socketInstance?.connected) throw new Error("Chat is offline.");
    await new Promise<void>((resolve, reject) => {
      const timeout = window.setTimeout(
        () => reject(new Error("Timed out while marking messages as read.")),
        12000,
      );
      socketInstance.emit(
        "chat:read",
        { roomId: state.room!.id },
        (response: { success?: boolean; message?: string }) => {
          window.clearTimeout(timeout);
          if (response?.success) resolve();
          else reject(new Error(response?.message || "Could not mark messages as read."));
        },
      );
    });
  }, [state.room]);

  const fetchReadReceipts = useCallback(async (): Promise<void> => {
    if (!state.room) return;
    await socketService.ensureRoomJoined(state.room.inviteCode);
    const socketInstance = socketService.getSocket();
    if (!socketInstance?.connected) throw new Error("Chat is offline.");
    const receipts = await new Promise<MessageReadReceipt[]>((resolve, reject) => {
      const timeout = window.setTimeout(
        () => reject(new Error("Timed out while loading read receipts.")),
        12000,
      );
      socketInstance.emit(
        "chat:reads",
        { roomId: state.room!.id },
        (response: {
          success?: boolean;
          data?: MessageReadReceipt[];
          message?: string;
        }) => {
          window.clearTimeout(timeout);
          if (response?.success && response.data) resolve(response.data);
          else reject(new Error(response?.message || "Could not load read receipts."));
        },
      );
    });
    const identity = notificationIdentityRef.current;
    setState((prev) => ({
      ...prev,
      messages: receipts.reduce(
        (messages, receipt) =>
          applyReadReceipt(messages, receipt, identity.userId, identity.guestId),
        prev.messages,
      ),
    }));
  }, [state.room]);

  // Fetch tasks
  const fetchTasks = useCallback(
    async (status?: string): Promise<void> => {
      if (!state.room) return;
      try {
        const response = await collaborationApi.getTasks(state.room.id, status);
        if (response.success) {
          setState((prev) => ({ ...prev, tasks: response.data }));
        }
      } catch (error: any) {
        setState((prev) => ({ ...prev, error: error.message }));
      }
    },
    [state.room],
  );

  const fetchActivities = useCallback(async (): Promise<void> => {
    const roomId = state.room?.id;
    if (!roomId || !state.isInRoom || activeRoomIdRef.current !== roomId) return;
    try {
      const response = await collaborationApi.getRoomActivity(roomId);
      if (!state.isInRoom || activeRoomIdRef.current !== roomId) return;
      if (response.success) {
        setState((prev) => ({
          ...prev,
          activities: response.data,
        }));
      }
    } catch (error) {
      console.error("Could not load collaboration activity:", error);
    }
  }, [state.isInRoom, state.room?.id]);

  useEffect(() => {
    if (state.room && state.isInRoom) void fetchActivities();
  }, [fetchActivities, state.isInRoom, state.room?.id]);

  // Refresh room
  const refreshRoom = useCallback(async (): Promise<void> => {
    const roomId = state.room?.id;
    if (!roomId || !state.isInRoom || activeRoomIdRef.current !== roomId) return;
    try {
      const response = await collaborationApi.getRoomInfo(roomId);
      if (!state.isInRoom || activeRoomIdRef.current !== roomId) return;
      if (response.success) {
        setState((prev) => ({
          ...prev,
          room: response.data,
          participants: response.data.participants || [],
        }));
      }
    } catch (error: any) {
      setState((prev) => ({ ...prev, error: error.message }));
    }
  }, [state.isInRoom, state.room?.id]);

  // Clear collaboration state
  const clearCollaboration = useCallback((): void => {
    console.log("🧹 Clearing collaboration state...");
    collaborationPausedRef.current = false;
    setIsCollaborationPaused(false);
    socketService.disconnect();
    socketService.clearRoomId();
    setEditorTyping({});
    setState({
      room: null,
      participants: [],
      messages: [],
      tasks: [],
      activities: [],
      isConnected: false,
      isInRoom: false,
      isLoading: false,
      error: null,
      remoteEditorUpdate: null,
      remoteCursors: [],
    });
  }, []);

  const value: CollaborationContextType = {
    ...state,
    participants: isCollaborationPaused ? [] : state.participants,
    messages: isCollaborationPaused ? [] : state.messages,
    remoteEditorUpdate: isCollaborationPaused ? null : state.remoteEditorUpdate,
    remoteCursors: isCollaborationPaused ? [] : state.remoteCursors,
    createRoom,
    joinRoom,
    leaveRoom,
    openRoomForMessage,
    updateParticipantRole,
    removeParticipant,
    sendMessage,
    sendTyping,
    editorTyping,
    addReaction,
    removeReaction,
    togglePinMessage,
    editMessage,
    deleteMessage,
    createTask,
    updateTask,
    deleteTask,
    moveTask,
    addTaskComment,
    sendEditorUpdate,
    sendCursorMove,
    updatePresence,
    fetchMessages,
    searchMessages,
    fetchPinnedMessages,
    markMessagesRead,
    fetchReadReceipts,
    fetchTasks,
    fetchActivities,
    refreshRoom,
    clearCollaboration,
    isCollaborationPaused,
    setCollaborationPaused,
  };

  return (
    <CollaborationContext.Provider value={value}>
      {children}
    </CollaborationContext.Provider>
  );
};

export default CollaborationProvider;