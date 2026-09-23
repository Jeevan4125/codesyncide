// src/sockets/taskSocket.js
//
// Real-time task sync. Wire this up alongside your other socket modules
// (e.g. from src/sockets/index.js: require('./taskSocket').registerTaskSocket(io)).

let ioInstance = null;

function registerTaskSocket(io) {
  ioInstance = io;

  io.on('connection', (socket) => {
    // Client joins a workspace room to receive that workspace's task events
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

// Called from the controller after any mutation.
// event: 'task:created' | 'task:updated' | 'task:moved' | 'task:deleted'
function emitTaskEvent(event, payload, { workspaceId } = {}) {
  if (!ioInstance) return; // sockets not initialized (e.g. in tests) — fail silently

  if (workspaceId) {
    ioInstance.to(roomFor(workspaceId)).emit(event, payload);
  } else {
    ioInstance.emit(event, payload); // no workspace scoping — broadcast to all
  }
}

module.exports = {
  registerTaskSocket,
  emitTaskEvent,
};