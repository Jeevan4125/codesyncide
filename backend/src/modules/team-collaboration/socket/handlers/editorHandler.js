import { SOCKET_EVENTS } from "../../constants/index.js";
import { ParticipantModel } from "../../models/Participant.js";

export class EditorHandler {
  constructor(io) {
    this.io = io;
  }

  async isRoomMember(socket, roomId, requiresEdit = false) {
    if (
      !roomId ||
      socket.roomId !== roomId ||
      !socket.rooms.has(roomId)
    ) {
      return false;
    }

    const participant = socket.userId
      ? await ParticipantModel.findActiveByRoomAndUser(roomId, socket.userId)
      : await ParticipantModel.findActiveByRoomAndGuest(roomId, socket.guestId);

    return Boolean(
      participant &&
        (!requiresEdit ||
          participant.role === "owner" ||
          participant.role === "editor"),
    );
  }

  async handleEditorUpdate(socket, data) {
    const { roomId, filePath, content, delta, version } = data;

    try {
      if (!(await this.isRoomMember(socket, roomId, true))) return;

      socket.to(roomId).emit(SOCKET_EVENTS.EDITOR_SYNC, {
        userId: socket.userId,
        guestId: socket.guestId,
        username: socket.username,
        filePath,
        content,
        delta,
        version,
        timestamp: new Date(),
      });
    } catch (error) {
      console.error("Editor update authorization failed:", error);
    }
  }

  async handleCursorMove(socket, data) {
    const { roomId, filePath, position, selection } = data;

    try {
      if (!(await this.isRoomMember(socket, roomId))) return;

      socket.to(roomId).emit(SOCKET_EVENTS.CURSOR_SYNC, {
        userId: socket.userId,
        guestId: socket.guestId,
        username: socket.username,
        filePath,
        position,
        selection,
        timestamp: new Date(),
      });
    } catch (error) {
      console.error("Cursor authorization failed:", error);
    }
  }

  async handleSelectionUpdate(socket, data) {
    const { roomId, filePath, selection } = data;

    try {
      if (!(await this.isRoomMember(socket, roomId))) return;

      socket.to(roomId).emit(SOCKET_EVENTS.SELECTION_SYNC, {
        userId: socket.userId,
        guestId: socket.guestId,
        username: socket.username,
        filePath,
        selection,
        timestamp: new Date(),
      });
    } catch (error) {
      console.error("Selection authorization failed:", error);
    }
  }

  async handleFileChange(socket, data) {
    const { roomId, filePath, action } = data;

    try {
      if (!(await this.isRoomMember(socket, roomId, true))) return;

      socket.to(roomId).emit("file:change", {
        userId: socket.userId,
        guestId: socket.guestId,
        username: socket.username,
        filePath,
        action,
        timestamp: new Date(),
      });
    } catch (error) {
      console.error("File change authorization failed:", error);
    }
  }

  async handleSaveFile(socket, data) {
    const { roomId, filePath, content } = data;

    try {
      if (!(await this.isRoomMember(socket, roomId, true))) return;

      socket.to(roomId).emit("file:saved", {
        userId: socket.userId,
        guestId: socket.guestId,
        username: socket.username,
        filePath,
        content,
        timestamp: new Date(),
      });
    } catch (error) {
      console.error("File save authorization failed:", error);
    }
  }
}
