import { SOCKET_EVENTS } from "../constants/index.js";
import { socketAuthMiddleware } from "./middleware/socketAuth.js";
import { RoomHandler } from "./handlers/roomHandler.js";
import { EditorHandler } from "./handlers/editorHandler.js";
import { ChatHandler } from "./handlers/chatHandler.js";
import { PresenceHandler } from "./handlers/presenceHandler.js";
import { TaskHandler } from "./handlers/TaskHandler.js";
import { DocumentHandler } from "./handlers/documentHandler.js";
import { EditorTypingHandler } from "./handlers/editorTypingHandler.js";
import { syncChatNotificationRooms } from "./chatNotificationRooms.js";

export const setupCollaborationSocket = (io) => {
  // Apply authentication middleware
  io.use(socketAuthMiddleware);

  const documentHandler = new DocumentHandler(io);
  const editorTypingHandler = new EditorTypingHandler(io);
  const roomHandler = new RoomHandler(io, documentHandler);
  roomHandler.editorTypingHandler = editorTypingHandler;
  roomHandler.syncChatNotificationRooms = async (socket) => {
    try {
      await syncChatNotificationRooms(socket);
    } catch (error) {
      console.error("Could not refresh collaboration chat notification rooms:", error);
    }
  };
  const editorHandler = new EditorHandler(io);
  const chatHandler = new ChatHandler(io);
  const presenceHandler = new PresenceHandler(io);
  const taskHandler = new TaskHandler(io);

  io.on("connection", (socket) => {
    console.log(`🔌 Socket connected: ${socket.id} (${socket.username})`);
    console.log(`📋 User ID: ${socket.userId}, Guest ID: ${socket.guestId}`);
    void syncChatNotificationRooms(socket).catch((error) => {
      console.error("Could not subscribe socket to collaboration chat notifications:", error);
    });

    // Room events
    socket.on(SOCKET_EVENTS.ROOM_CREATE, (data, callback) => {
      roomHandler.handleCreate(socket, data, callback);
    });

    socket.on(SOCKET_EVENTS.ROOM_JOIN, (data, callback) => {
      roomHandler.handleJoin(socket, data, callback);
    });

    socket.on(SOCKET_EVENTS.ROOM_LEAVE, () => {
      roomHandler.handleLeave(socket);
    });

    // Editor events
    socket.on(SOCKET_EVENTS.EDITOR_UPDATE, (data) => {
      editorHandler.handleEditorUpdate(socket, data);
    });

    socket.on(SOCKET_EVENTS.CURSOR_MOVE, (data) => {
      editorHandler.handleCursorMove(socket, data);
    });

    socket.on(SOCKET_EVENTS.SELECTION_UPDATE, (data) => {
      editorHandler.handleSelectionUpdate(socket, data);
    });

    socket.on("file:change", (data) => {
      editorHandler.handleFileChange(socket, data);
    });

    socket.on("file:save", (data) => {
      editorHandler.handleSaveFile(socket, data);
    });

    socket.on("document:join", (data, callback) => {
      void documentHandler.handleJoin(socket, data, callback);
    });

    socket.on("shared-files:activate", (data, callback) => {
      void documentHandler.handleActivateFile(socket, data, callback);
    });

    socket.on("document:update", (data) => {
      void documentHandler.handleUpdate(socket, data);
    });

    socket.on("document:awareness", (data) => {
      void documentHandler.handleAwareness(socket, data);
    });

    socket.on("editor:typing:start", (data) => {
      void editorTypingHandler.handleStart(socket, data);
    });

    socket.on("editor:typing:update", (data) => {
      void editorTypingHandler.handleUpdate(socket, data);
    });

    socket.on("editor:typing:stop", (data) => {
      void editorTypingHandler.handleStop(socket, data);
    });

    // Chat events
    socket.on(SOCKET_EVENTS.CHAT_MESSAGE, (data, callback) => {
      console.log("📩 Chat message event received:", data);
      chatHandler.handleMessage(socket, data, callback);
    });

    socket.on(SOCKET_EVENTS.CHAT_TYPING, (data) => {
      chatHandler.handleTyping(socket, data);
    });

    socket.on("chat:reaction", (data, callback) => {
      chatHandler.handleReaction(socket, data, callback);
    });

    socket.on("chat:pin", (data, callback) => {
      chatHandler.handlePin(socket, data, callback);
    });

    socket.on("chat:delete", (data, callback) => {
      chatHandler.handleDelete(socket, data, callback);
    });

    socket.on("chat:edit", (data, callback) => {
      chatHandler.handleEdit(socket, data, callback);
    });

    socket.on("chat:history", (data, callback) => {
      chatHandler.handleGetHistory(socket, data, callback);
    });

    socket.on("chat:search", (data, callback) => {
      void chatHandler.handleSearch(socket, data, callback);
    });

    socket.on("chat:pinned", (data, callback) => {
      void chatHandler.handleGetPinned(socket, data, callback);
    });

    socket.on("chat:read", (data, callback) => {
      void chatHandler.handleMarkRead(socket, data, callback);
    });

    socket.on("chat:reads", (data, callback) => {
      void chatHandler.handleGetReads(socket, data, callback);
    });

    // Task events
    socket.on(SOCKET_EVENTS.TASK_CREATE, (data, callback) => {
      void taskHandler.handleCreate(socket, data, callback);
    });

    socket.on(SOCKET_EVENTS.TASK_UPDATE, (data, callback) => {
      void taskHandler.handleUpdate(socket, data, callback);
    });

    socket.on(SOCKET_EVENTS.TASK_DELETE, (data, callback) => {
      void taskHandler.handleDelete(socket, data, callback);
    });

    socket.on(SOCKET_EVENTS.TASK_DRAG, (data, callback) => {
      void taskHandler.handleDrag(socket, data, callback);
    });

    socket.on(SOCKET_EVENTS.TASK_REORDER, (data, callback) => {
      void taskHandler.handleReorder(socket, data, callback);
    });

    // Presence events
    socket.on(SOCKET_EVENTS.PRESENCE_UPDATE, (data) => {
      presenceHandler.handlePresenceUpdate(socket, data);
    });

    socket.on(SOCKET_EVENTS.PRESENCE_STATUS, (data) => {
      presenceHandler.handleStatus(socket, data);
    });

    socket.on("presence:get", (data, callback) => {
      presenceHandler.handleGetPresence(socket, data, callback);
    });

    socket.on("presence:typing", (data) => {
      presenceHandler.handleTyping(socket, data);
    });

    // Disconnect
    socket.on("disconnect", () => {
      editorTypingHandler.clearSocket(socket);
      documentHandler.clearSocketAwareness(socket, socket.roomId);
      roomHandler.handleDisconnect(socket);
      console.log(`🔌 Socket disconnected: ${socket.id}`);
    });

    // Error handling
    socket.on("error", (error) => {
      console.error(`Socket error (${socket.id}):`, error);
    });
  });

  console.log("✅ Collaboration Socket handlers initialized");
  return io;
};
