import { ParticipantModel } from "../../models/Participant.js";
import { normalizeSharedPath } from "../../services/SharedWorkspaceService.js";

const TYPING_EXPIRY_MS = 6000;

export class EditorTypingHandler {
  constructor(io) {
    this.io = io;
    this.activeBySocket = new Map();
  }

  async getEditableMember(socket, roomId) {
    if (
      !roomId ||
      socket.roomId !== roomId ||
      !socket.rooms.has(roomId)
    ) {
      return null;
    }

    const participant = socket.userId
      ? await ParticipantModel.findActiveByRoomAndUser(roomId, socket.userId)
      : await ParticipantModel.findActiveByRoomAndGuest(roomId, socket.guestId);

    return participant && ["owner", "editor"].includes(participant.role)
      ? participant
      : null;
  }

  async handleStart(socket, data) {
    await this.setTyping(socket, data);
  }

  async handleUpdate(socket, data) {
    await this.setTyping(socket, data);
  }

  async setTyping(socket, data) {
    try {
      const roomId = data?.roomId;
      const filePath = normalizeSharedPath(data?.filePath);
      const participant = await this.getEditableMember(socket, roomId);
      const current = this.activeBySocket.get(socket.id);
      if (!participant) {
        if (current?.roomId === roomId) this.clearSocketTyping(socket.id);
        return;
      }

      if (
        current &&
        (current.roomId !== roomId || current.filePath !== filePath)
      ) {
        this.clearSocketTyping(socket.id);
      }

      const wasAlreadyTyping = this.activeBySocket.has(socket.id);
      this.clearExpiry(socket.id);
      const timeout = setTimeout(
        () => this.clearSocketTyping(socket.id),
        TYPING_EXPIRY_MS,
      );
      this.activeBySocket.set(socket.id, {
        roomId,
        filePath,
        participantId: participant.id,
        timeout,
      });

      const event = wasAlreadyTyping
        ? "editor:typing:updated"
        : "editor:typing:started";
      socket.to(roomId).emit(event, {
        roomId,
        filePath,
        participantId: participant.id,
        username: participant.username,
      });
    } catch (error) {
      console.error("Editor typing authorization failed:", error);
    }
  }

  async handleStop(socket, data) {
    try {
      const current = this.activeBySocket.get(socket.id);
      if (!current) return;
      if (
        data?.roomId !== current.roomId ||
        data?.filePath !== current.filePath ||
        socket.roomId !== current.roomId ||
        !socket.rooms.has(current.roomId)
      ) {
        return;
      }

      const participant = socket.userId
        ? await ParticipantModel.findActiveByRoomAndUser(current.roomId, socket.userId)
        : await ParticipantModel.findActiveByRoomAndGuest(current.roomId, socket.guestId);
      if (!participant || participant.id !== current.participantId) {
        this.clearSocketTyping(socket.id);
        return;
      }
      this.clearSocketTyping(socket.id);
    } catch (error) {
      console.error("Editor typing stop authorization failed:", error);
    }
  }

  clearExpiry(socketId) {
    const active = this.activeBySocket.get(socketId);
    if (active) clearTimeout(active.timeout);
  }

  clearSocketTyping(socketId) {
    const active = this.activeBySocket.get(socketId);
    if (!active) return;

    clearTimeout(active.timeout);
    this.activeBySocket.delete(socketId);
    this.io.to(active.roomId).emit("editor:typing:stopped", {
      roomId: active.roomId,
      filePath: active.filePath,
      participantId: active.participantId,
    });
  }

  clearSocket(socket) {
    this.clearSocketTyping(socket.id);
  }
}
