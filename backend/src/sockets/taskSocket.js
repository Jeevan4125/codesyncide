// backend/src/sockets/taskSocket.js

let ioInstance = null;

export function registerTaskSocket(io) {
  ioInstance = io;

  io.on('connection', (socket) => {
    socket.on('task:join', (workspaceId) => {
      if (!workspaceId) return;
      socket.join(roomFor(workspaceId));
    });

    socket.on('task:leave', (workspaceId) => {
      if (!workspaceId) return;
      socket.leave(roomFor(workspaceId));
    });
  });
}

function roomFor(workspaceId) {
  return `tasks:${workspaceId}`;
}

export function emitTaskEvent(event, payload, { workspaceId } = {}) {
  if (!ioInstance) return;

  if (workspaceId) {
    ioInstance.to(roomFor(workspaceId)).emit(event, payload);
  } else {
    ioInstance.emit(event, payload);
  }
}

export default {
  registerTaskSocket,
  emitTaskEvent,
};
