import jwt from "jsonwebtoken";
import { ParticipantModel } from "../../models/Participant.js";

export const socketAuthMiddleware = async (socket, next) => {
  try {
    const token = socket.handshake.auth.token;
    const guestId = socket.handshake.auth.guestId;

    if (token) {
      // Authenticated user
      try {
        const decoded = jwt.verify(token, process.env.JWT_SECRET);
        socket.userId = decoded.id;
        socket.username = decoded.full_name || decoded.username || "User";
        socket.isGuest = false;
        socket.data.userId = socket.userId;
        socket.user = decoded;
        console.log(
          `🔐 Authenticated user: ${socket.username} (${socket.userId})`,
        );
      } catch (error) {
        console.error("Token verification failed:", error);
        throw new Error("Invalid token");
      }
    } else if (guestId) {
      // Guest user
      socket.guestId = guestId;
      socket.username = `Guest_${guestId.slice(0, 6)}`;
      socket.isGuest = true;
      socket.data.guestId = guestId;
      socket.user = null;
      console.log(`👤 Guest connected: ${socket.username}`);
    } else {
      throw new Error("Authentication required - provide token or guestId");
    }

    // Store room data for the socket
    socket.roomId = null;
    socket.roomData = null;

    next();
  } catch (error) {
    console.error("Socket auth error:", error);
    next(new Error(error.message || "Authentication failed"));
  }
};

export const verifyRoomParticipation = async (socket, roomId) => {
  const userId = socket.userId;
  const guestId = socket.guestId;

  if (userId) {
    return await ParticipantModel.findByRoomAndUser(roomId, userId);
  } else if (guestId) {
    return await ParticipantModel.findByRoomAndGuest(roomId, guestId);
  }

  return null;
};

export const requireRoomParticipation = async (socket, roomId) => {
  const participant = await verifyRoomParticipation(socket, roomId);
  if (!participant) {
    throw new Error("Not a participant in this room");
  }
  return participant;
};
