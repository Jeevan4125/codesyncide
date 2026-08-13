import { Server } from "socket.io";
import { SOCKET_EVENTS } from "../constants/index.js";

let io = null;

export const initSocketService = (httpServer) => {
  if (!io) {
    const allowedOrigins = (process.env.FRONTEND_URL || "http://localhost:5173")
      .split(",")
      .map((o) => o.trim());

    io = new Server(httpServer, {
      cors: {
        origin: (origin, callback) => {
          if (!origin || allowedOrigins.includes(origin)) {
            return callback(null, true);
          }
          return callback(new Error("Not allowed by CORS"));
        },
        credentials: true,
      },
      pingTimeout: 30000,
      pingInterval: 25000,
    });
  }
  return io;
};

export const getSocketService = () => {
  if (!io) {
    throw new Error("Socket service not initialized");
  }
  return io;
};

export const broadcastToRoom = (roomId, event, data) => {
  if (!io) {
    console.error("Socket service not initialized");
    return;
  }
  io.to(roomId).emit(event, data);
};

export const emitToParticipant = (socketId, event, data) => {
  if (!io) {
    console.error("Socket service not initialized");
    return;
  }
  io.to(socketId).emit(event, data);
};

export const getRoomParticipants = (roomId) => {
  if (!io) {
    return [];
  }
  const room = io.sockets.adapter.rooms.get(roomId);
  if (!room) {
    return [];
  }
  return Array.from(room);
};

export const isParticipantInRoom = (socketId, roomId) => {
  if (!io) {
    return false;
  }
  const room = io.sockets.adapter.rooms.get(roomId);
  if (!room) {
    return false;
  }
  return room.has(socketId);
};

export default {
  initSocketService,
  getSocketService,
  broadcastToRoom,
  emitToParticipant,
  getRoomParticipants,
  isParticipantInRoom,
};
