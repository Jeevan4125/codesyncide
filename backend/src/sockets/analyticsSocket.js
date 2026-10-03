// backend/src/sockets/analyticsSocket.js
//
// Socket.IO namespace for pushing live analytics progress/results to the
// renderer. Clients join a room per project so multiple open projects
// don't cross-talk.

const room = (projectId) => `analytics:${projectId}`;

export function setupAnalyticsSocket(io) {
  io.on("connection", (socket) => {
    socket.on("analytics:join", ({ projectId }) => {
      if (!projectId) return;
      socket.join(room(projectId));
    });

    socket.on("analytics:leave", ({ projectId }) => {
      if (!projectId) return;
      socket.leave(room(projectId));
    });
  });

  return {
    emitProgress(projectId, progress) {
      io.to(room(projectId)).emit("analytics:progress", progress);
    },
    emitComplete(projectId, analytics) {
      io.to(room(projectId)).emit("analytics:complete", analytics);
    },
    emitError(projectId, message) {
      io.to(room(projectId)).emit("analytics:error", { message });
    },
    emitUpdate(data) {
      io.emit("analytics:update", data || { timestamp: Date.now() });
    },
  };
}

export default { setupAnalyticsSocket };