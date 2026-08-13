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
  CreateTaskData,
  UpdateTaskData,
  EditorSyncData,
  CursorData,
  RemoteEditorUpdate,
  RemoteCursor,
  getParticipantKey,
} from "../types";

interface CollaborationContextType extends CollaborationState {
  createRoom: (data: CreateRoomData) => Promise<Room>;
  joinRoom: (data: JoinRoomData) => Promise<Room>;
  leaveRoom: () => Promise<void>;
  sendMessage: (data: SendMessageData) => Promise<Message>;
  sendTyping: (isTyping: boolean) => void;
  addReaction: (messageId: string, reaction: string) => Promise<void>;
  removeReaction: (messageId: string, reaction: string) => Promise<void>;
  togglePinMessage: (messageId: string) => Promise<void>;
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
  fetchMessages: (limit?: number, offset?: number) => Promise<void>;
  fetchTasks: (status?: string) => Promise<void>;
  refreshRoom: () => Promise<void>;
  clearCollaboration: () => void;
}

const CollaborationContext = createContext<
  CollaborationContextType | undefined
>(undefined);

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

    // Chat typing
    const typingHandler = (data: {
      userId: number | null;
      guestId: string | null;
      username: string;
      isTyping: boolean;
    }) => {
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
      const response = await collaborationApi.joinRoom(data);
      if (!response.success) {
        throw new Error("Failed to join room");
      }

      const room = response.data;
      console.log("Joined room via API:", room);

      socketService.setRoomId(room.inviteCode);

      socketService.emit(
        "room:join",
        { inviteCode: data.inviteCode },
        (socketResponse: any) => {
          console.log("Socket join response:", socketResponse);
          if (socketResponse && socketResponse.success) {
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
      console.error("Join room error:", error);
      setState((prev) => ({ ...prev, isLoading: false, error: error.message }));
      throw error;
    }
  }, []);

  // Leave room
  const leaveRoom = useCallback(async (): Promise<void> => {
    if (!state.room) return;

    setState((prev) => ({ ...prev, isLoading: true }));
    try {
      await collaborationApi.leaveRoom(state.room.id);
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
      }));
    } catch (error: any) {
      console.error("Leave room error:", error);
      setState((prev) => ({ ...prev, isLoading: false, error: error.message }));
    }
  }, [state.room]);

  // Send message - THIS IS THE KEY FUNCTION
  const sendMessage = useCallback(
    async (data: SendMessageData): Promise<Message> => {
      if (!state.room) {
        console.error("❌ Not in a room");
        throw new Error("Not in a room");
      }

      console.log("📤 Sending message:", data);
      console.log("📌 Room ID:", state.room.id);

      return new Promise((resolve, reject) => {
        socketService.emit(
          "chat:message",
          {
            roomId: state.room!.id,
            content: data.content,
            messageType: data.messageType || "chat",
            parentId: data.parentId || null,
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
              reject(
                new Error(socketResponse?.message || "Failed to send message"),
              );
            }
          }
        );
      });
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
      try {
        const response = await collaborationApi.togglePinMessage(messageId);
        if (response.success) {
          setState((prev) => ({
            ...prev,
            messages: prev.messages.map((m) =>
              m.id === messageId ? { ...m, isPinned: !m.isPinned } : m,
            ),
          }));
        }
      } catch (error: any) {
        setState((prev) => ({ ...prev, error: error.message }));
        throw error;
      }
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
                messages: prev.messages.filter((m) => m.id !== messageId),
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

      return new Promise((resolve, reject) => {
        socketService.emit(
          "task:create",
          {
            roomId: state.room!.id,
            title: data.title,
            description: data.description || null,
            priority: data.priority || "medium",
            assignedUserId: data.assignedUserId || null,
            dueDate: data.dueDate || null,
          },
          (socketResponse: any) => {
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
      if (!state.room) return;
      socketService.emit("editor:update", { ...data, roomId: state.room.id });
    },
    [state.room],
  );

  // Send cursor move
  const sendCursorMove = useCallback(
    (data: CursorData): void => {
      if (!state.room) return;
      socketService.emit("cursor:move", { ...data, roomId: state.room.id });
    },
    [state.room],
  );

  // Update presence
  const updatePresence = useCallback(
    (status: string, currentFile?: string, cursorPosition?: number): void => {
      if (!state.room) return;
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
    async (limit = 100, offset = 0): Promise<void> => {
      if (!state.room) return;
      try {
        const response = await collaborationApi.getMessages(
          state.room.id,
          limit,
          offset,
        );
        if (response.success) {
          setState((prev) => ({
            ...prev,
            messages: [...response.data, ...prev.messages],
          }));
        }
      } catch (error: any) {
        setState((prev) => ({ ...prev, error: error.message }));
      }
    },
    [state.room],
  );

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

  // Refresh room
  const refreshRoom = useCallback(async (): Promise<void> => {
    if (!state.room) return;
    try {
      const response = await collaborationApi.getRoomInfo(state.room.id);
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
  }, [state.room]);

  // Clear collaboration state
  const clearCollaboration = useCallback((): void => {
    console.log("🧹 Clearing collaboration state...");
    socketService.disconnect();
    socketService.clearRoomId();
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
    createRoom,
    joinRoom,
    leaveRoom,
    sendMessage,
    sendTyping,
    addReaction,
    removeReaction,
    togglePinMessage,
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
    fetchTasks,
    refreshRoom,
    clearCollaboration,
  };

  return (
    <CollaborationContext.Provider value={value}>
      {children}
    </CollaborationContext.Provider>
  );
};

export default CollaborationProvider;