import jwt from "jsonwebtoken";
import { ParticipantModel } from "../../models/Participant.js";

export const socketAuthMiddleware = async (socket, next) => {
  try {
    const token = socket.handshake.auth.token;
    const guestId = socket.handshake.auth.guestId;

    if (token) {
      // Authenticated user
      const decoded = jwt.verify(token, process.env.JWT_SECRET);
      socket.userId = decoded.id;
      socket.username = decoded.full_name || decoded.username || "User";
      socket.isGuest = false;
    } else if (guestId) {
      // Guest user
      socket.guestId = guestId;
      socket.username = `Guest_${guestId.slice(0, 6)}`;
      socket.isGuest = true;
    } else {
      throw new Error("Authentication required");
    }

    next();
  } catch (error) {
    console.error("Socket auth error:", error);
    next(new Error("Authentication failed"));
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
