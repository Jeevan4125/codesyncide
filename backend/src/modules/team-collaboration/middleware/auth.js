import jwt from "jsonwebtoken";

export const collaborationAuth = async (req, res, next) => {
  try {
    const token = req.headers.authorization?.split(" ")[1];

    if (!token) {
      return res.status(401).json({
        success: false,
        message: "Authentication required",
      });
    }

    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    req.user = decoded;
    next();
  } catch (error) {
    console.error("Collaboration auth error:", error);
    return res.status(401).json({
      success: false,
      message: "Invalid or expired token",
    });
  }
};

export const checkRoomParticipation = async (req, res, next) => {
  try {
    const { roomId } = req.params;
    const userId = req.user.id;

    const participant = await ParticipantModel.findByRoomAndUser(
      roomId,
      userId,
    );
    if (!participant) {
      return res.status(403).json({
        success: false,
        message: "You are not a participant in this room",
      });
    }

    req.participant = participant;
    next();
  } catch (error) {
    console.error("Check room participation error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to verify room participation",
    });
  }
};

export const checkRoomOwner = async (req, res, next) => {
  try {
    const { roomId } = req.params;
    const userId = req.user.id;

    const room = await RoomModel.findById(roomId);
    if (!room) {
      return res.status(404).json({
        success: false,
        message: "Room not found",
      });
    }

    if (room.owner_id !== userId) {
      return res.status(403).json({
        success: false,
        message: "Only the room owner can perform this action",
      });
    }

    req.room = room;
    next();
  } catch (error) {
    console.error("Check room owner error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to verify room ownership",
    });
  }
};

export const checkRole = (allowedRoles) => {
  return async (req, res, next) => {
    try {
      const { roomId } = req.params;
      const userId = req.user.id;

      const participant = await ParticipantModel.findByRoomAndUser(
        roomId,
        userId,
      );
      if (!participant) {
        return res.status(403).json({
          success: false,
          message: "You are not a participant in this room",
        });
      }

      if (!allowedRoles.includes(participant.role)) {
        return res.status(403).json({
          success: false,
          message: `Requires one of these roles: ${allowedRoles.join(", ")}`,
        });
      }

      req.participant = participant;
      next();
    } catch (error) {
      console.error("Check role error:", error);
      return res.status(500).json({
        success: false,
        message: "Failed to verify role",
      });
    }
  };
};
