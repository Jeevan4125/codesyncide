import { SOCKET_EVENTS } from "../constants/index.js";
import { socketAuthMiddleware } from "./middleware/socketAuth.js";
import { RoomHandler } from "./handlers/roomHandler.js";
import { EditorHandler } from "./handlers/editorHandler.js";
import { ChatHandler } from "./handlers/chatHandler.js";
import { PresenceHandler } from "./handlers/presenceHandler.js";

export const setupCollaborationSocket = (io) => {
  // Apply authentication middleware
  io.use(socketAuthMiddleware);

  const roomHandler = new RoomHandler(io);
  const editorHandler = new EditorHandler(io);
  const chatHandler = new ChatHandler(io);
  const presenceHandler = new PresenceHandler(io);

  io.on("connection", (socket) => {
    console.log(`🔌 Socket connected: ${socket.id} (${socket.username})`);
    console.log(`📋 User ID: ${socket.userId}, Guest ID: ${socket.guestId}`);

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

    socket.on("chat:history", (data, callback) => {
      chatHandler.handleGetHistory(socket, data, callback);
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
