import { ParticipantModel } from "../../models/Participant.js";
import { SharedWorkspaceService, normalizeSharedPath } from "../../services/SharedWorkspaceService.js";

const MAX_AWARENESS_BYTES = 64 * 1024;

export class DocumentHandler {
  constructor(io) {
    this.io = io;
    this.lastEditActivityAt = new Map();
  }

  async getMember(socket, roomId) {
    if (!roomId || socket.roomId !== roomId || !socket.rooms.has(roomId)) {
      return null;
    }
    return socket.userId
      ? ParticipantModel.findActiveByRoomAndUser(roomId, socket.userId)
      : ParticipantModel.findActiveByRoomAndGuest(roomId, socket.guestId);
  }

  async handleJoin(socket, data, callback) {
    try {
      const { roomId } = data || {};
      const filePath = normalizeSharedPath(data?.filePath);
      const participant = await this.getMember(socket, roomId);
      if (!participant) throw Object.assign(new Error("Room membership is required"), { statusCode: 403 });

      const state = await SharedWorkspaceService.getDocumentState(roomId, filePath);
      socket.data.participantId = participant.id;
      const sockets = await this.io.in(roomId).fetchSockets();
      const awareness = sockets
        .filter((remoteSocket) => remoteSocket.id !== socket.id)
        .map((remoteSocket) => remoteSocket.data?.documentAwareness?.[filePath])
        .filter(Boolean);

      socket.data.documentAwareness ??= {};
      callback?.({
        success: true,
        state,
        awareness,
        participantId: participant.id,
        username: participant.username,
        role: participant.role,
      });
    } catch (error) {
      callback?.({
        success: false,
        message: error.message || "Could not open the shared document",
        statusCode: error.statusCode || 500,
      });
    }
  }

  async handleActivateFile(socket, data, callback) {
    try {
      const { roomId } = data || {};
      const participant = await this.getMember(socket, roomId);
      if (!participant) {
        throw Object.assign(new Error("Room membership is required"), { statusCode: 403 });
      }
      const filePath = await SharedWorkspaceService.setActiveFile(
        roomId,
        participant.user_id,
        data?.filePath,
      );
      const activeFile = {
        roomId,
        filePath,
        participantId: participant.id,
        username: participant.username,
      };
      this.io.to(roomId).emit("shared-files:active", activeFile);
      callback?.({ success: true, data: activeFile });
    } catch (error) {
      callback?.({
        success: false,
        message: error.message || "Could not synchronize the active shared file",
      });
    }
  }

  async handleUpdate(socket, data) {
    try {
      const { roomId } = data || {};
      const filePath = normalizeSharedPath(data?.filePath);
      const participant = await this.getMember(socket, roomId);
      if (!participant) {
        socket.emit("document:error", {
          filePath,
          message: "Room membership is required",
        });
        return;
      }
      if (!["owner", "editor"].includes(participant.role)) {
        socket.emit("document:error", {
          filePath,
          message: "Viewer role does not allow editing shared files",
        });
        return;
      }

      await SharedWorkspaceService.applyDocumentUpdate(
        roomId,
        participant.user_id,
        filePath,
        data.update,
      );
      await this.recordEditActivity(roomId, participant, filePath);
      socket.to(roomId).emit("document:update", {
        roomId,
        filePath,
        update: data.update,
        participantId: participant.id,
        username: participant.username,
      });
    } catch (error) {
      console.error("Persist shared document update failed:", error);
      socket.emit("document:error", {
        filePath: data?.filePath,
        message: error.message || "Could not synchronize document changes",
      });
    }
  }

  async recordEditActivity(roomId, participant, filePath) {
    const activityKey = `${roomId}:${participant.id}:${filePath}`;
    const now = Date.now();
    if (now - (this.lastEditActivityAt.get(activityKey) || 0) < 60_000) return;
    this.lastEditActivityAt.set(activityKey, now);
    try {
      const activity = await SharedWorkspaceService.recordActivity(
        roomId,
        participant.user_id,
        participant.username,
        "file_change",
        { action: "edited", path: filePath },
        participant.guest_id,
      );
      this.io.to(roomId).emit("room:activity", activity);
    } catch (error) {
      console.error("Could not record shared document activity:", error);
    }
    if (this.lastEditActivityAt.size > 10_000) {
      for (const [key, timestamp] of this.lastEditActivityAt) {
        if (now - timestamp > 60 * 60_000) this.lastEditActivityAt.delete(key);
      }
    }
  }

  async handleAwareness(socket, data) {
    try {
      const { roomId } = data || {};
      const filePath = normalizeSharedPath(data?.filePath);
      const participant = await this.getMember(socket, roomId);
      if (!participant || typeof data?.update !== "string") return;
      if (data.update.length > MAX_AWARENESS_BYTES * 2) return;

      socket.data.documentAwareness ??= {};
      socket.data.documentAwareness[filePath] = data.update;
      socket.to(roomId).emit("document:awareness", {
        roomId,
        filePath,
        update: data.update,
        participantId: participant.id,
        username: participant.username,
      });
    } catch (error) {
      console.error("Shared document awareness relay failed:", error);
    }
  }

  clearSocketAwareness(socket, roomId) {
    const awarenessByFile = socket.data?.documentAwareness;
    if (!awarenessByFile || !roomId) return;

    for (const filePath of Object.keys(awarenessByFile)) {
      this.io.to(roomId).emit("document:awareness:remove", {
        roomId,
        filePath,
        participantId: socket.data?.participantId,
      });
    }
    delete socket.data.documentAwareness;
  }
}
