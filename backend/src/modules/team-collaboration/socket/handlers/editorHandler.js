import { SOCKET_EVENTS } from "../../constants/index.js";

export class EditorHandler {
  constructor(io) {
    this.io = io;
  }

  handleEditorUpdate(socket, data) {
    const { roomId, filePath, content, delta, version } = data;

    if (!socket.roomId || socket.roomId !== roomId) return;

    // Broadcast to everyone except sender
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
  }

  handleCursorMove(socket, data) {
    const { roomId, filePath, position, selection } = data;

    if (!socket.roomId || socket.roomId !== roomId) return;

    // Broadcast to everyone except sender
    socket.to(roomId).emit(SOCKET_EVENTS.CURSOR_SYNC, {
      userId: socket.userId,
      guestId: socket.guestId,
      username: socket.username,
      filePath,
      position,
      selection,
      timestamp: new Date(),
    });
  }

  handleSelectionUpdate(socket, data) {
    const { roomId, filePath, selection } = data;

    if (!socket.roomId || socket.roomId !== roomId) return;

    socket.to(roomId).emit(SOCKET_EVENTS.SELECTION_SYNC, {
      userId: socket.userId,
      guestId: socket.guestId,
      username: socket.username,
      filePath,
      selection,
      timestamp: new Date(),
    });
  }

  handleFileChange(socket, data) {
    const { roomId, filePath, action } = data;

    if (!socket.roomId || socket.roomId !== roomId) return;

    socket.to(roomId).emit("file:change", {
      userId: socket.userId,
      guestId: socket.guestId,
      username: socket.username,
      filePath,
      action,
      timestamp: new Date(),
    });
  }

  handleSaveFile(socket, data) {
    const { roomId, filePath, content } = data;

    if (!socket.roomId || socket.roomId !== roomId) return;

    socket.to(roomId).emit("file:saved", {
      userId: socket.userId,
      guestId: socket.guestId,
      username: socket.username,
      filePath,
      content,
      timestamp: new Date(),
    });
  }
}
