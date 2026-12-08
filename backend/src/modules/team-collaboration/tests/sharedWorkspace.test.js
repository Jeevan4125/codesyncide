import assert from "node:assert/strict";
import test from "node:test";
import { ParticipantModel } from "../models/Participant.js";
import {
  authorizeSharedWorkspaceMember,
  sharedWorkspaceAuth,
} from "../middleware/roomMembership.js";
import { DocumentHandler } from "../socket/handlers/documentHandler.js";
import { EditorTypingHandler } from "../socket/handlers/editorTypingHandler.js";
import { ChatHandler } from "../socket/handlers/chatHandler.js";
import { syncChatNotificationRooms } from "../socket/chatNotificationRooms.js";
import { MessageService } from "../services/MessageService.js";
import { MessageModel } from "../models/Message.js";
import { ChatAttachmentService } from "../services/ChatAttachmentService.js";
import { RoomModel } from "../models/Room.js";
import {
  canEditSharedFiles,
  canManageSharedProject,
  canReadSharedFiles,
  MAX_FILE_BYTES,
  MAX_TREE_BYTES,
  SharedWorkspaceService,
  validateSharedEntries,
} from "../services/SharedWorkspaceService.js";

const makeRequest = (roomId, guestId) => ({
  params: { roomId },
  headers: { "x-guest-id": guestId },
  get(name) {
    return this.headers[name.toLowerCase()];
  },
});

const makeResponse = () => ({
  statusCode: 200,
  body: null,
  status(code) {
    this.statusCode = code;
    return this;
  },
  json(body) {
    this.body = body;
    return this;
  },
});

test("active guest room membership grants file access only in that room", async () => {
  const guestId = "guest_test_session_123";
  const originalLookup = ParticipantModel.findActiveByRoomAndGuest;
  ParticipantModel.findActiveByRoomAndGuest = async (roomId, candidateId) =>
    roomId === "room-a" && candidateId === guestId
      ? { id: "participant-a", guest_id: guestId, role: "viewer" }
      : null;

  try {
    const request = makeRequest("room-a", guestId);
    const response = makeResponse();
    let authenticated = false;
    let authorized = false;
    sharedWorkspaceAuth(request, response, () => {
      authenticated = true;
    });
    await authorizeSharedWorkspaceMember(request, response, () => {
      authorized = true;
    });
    assert.equal(authenticated, true);
    assert.equal(authorized, true);
    assert.equal(request.sharedParticipant.role, "viewer");

    const otherRoomRequest = makeRequest("room-b", guestId);
    const otherRoomResponse = makeResponse();
    await authorizeSharedWorkspaceMember(otherRoomRequest, otherRoomResponse, () => {
      assert.fail("A guest must not be authorized in a different room");
    });
    assert.equal(otherRoomResponse.statusCode, 403);

    const invalidRequest = makeRequest("room-a", "not-a-guest-session");
    const invalidResponse = makeResponse();
    sharedWorkspaceAuth(invalidRequest, invalidResponse, () => {
      assert.fail("Malformed guest sessions must not be authenticated");
    });
    assert.equal(invalidResponse.statusCode, 401);
  } finally {
    ParticipantModel.findActiveByRoomAndGuest = originalLookup;
  }
});

test("shared-file permissions preserve viewer, editor, and owner roles", () => {
  for (const role of ["owner", "editor", "viewer"]) {
    assert.equal(canReadSharedFiles(role), true);
  }
  assert.equal(canEditSharedFiles("owner"), true);
  assert.equal(canEditSharedFiles("editor"), true);
  assert.equal(canEditSharedFiles("viewer"), false);
  assert.equal(canManageSharedProject("owner"), true);
  assert.equal(canManageSharedProject("editor"), false);
  assert.equal(canManageSharedProject("viewer"), false);
});

test("shared imports accept the configured limits and reject either exceeded limit", () => {
  assert.doesNotThrow(() =>
    validateSharedEntries([
      { path: "src/one.js", type: "file", content: "x".repeat(MAX_FILE_BYTES) },
    ]),
  );
  assert.throws(
    () =>
      validateSharedEntries([
        { path: "src/large.js", type: "file", content: "x".repeat(MAX_FILE_BYTES + 1) },
      ]),
    { statusCode: 413, message: /1 MB/ },
  );

  const atProjectLimit = Array.from({ length: 8 }, (_, index) => ({
    path: `src/file-${index}.js`,
    type: "file",
    content: "x".repeat(MAX_FILE_BYTES),
  }));
  assert.equal(atProjectLimit.reduce((size, entry) => size + Buffer.byteLength(entry.content), 0), MAX_TREE_BYTES);
  assert.doesNotThrow(() => validateSharedEntries(atProjectLimit));
  assert.throws(
    () =>
      validateSharedEntries([
        ...atProjectLimit,
        { path: "src/extra.js", type: "file", content: "x" },
      ]),
    { statusCode: 413, message: /8 MB/ },
  );
});

test("chat attachment validation rejects unsupported files and invalid signatures", async () => {
  await assert.rejects(
    ChatAttachmentService.save({
      roomId: "room-a",
      userId: 1,
      fileName: "payload.exe",
      buffer: Buffer.from("data"),
    }),
    { statusCode: 415 },
  );
  await assert.rejects(
    ChatAttachmentService.save({
      roomId: "room-a",
      userId: 1,
      fileName: "image.png",
      buffer: Buffer.from("not a png"),
    }),
    { statusCode: 415 },
  );
});

test("message pinning allows only the author or an owner/editor", async () => {
  const originalFindById = MessageModel.findById;
  const originalTogglePin = MessageModel.togglePin;
  let toggleCount = 0;
  MessageModel.findById = async () => ({
    id: "message-a",
    room_id: "room-a",
    user_id: 8,
    guest_id: null,
    username: "Author",
    content: "Message",
    message_type: "chat",
  });
  MessageModel.togglePin = async () => {
    toggleCount += 1;
    return {
      id: "message-a",
      room_id: "room-a",
      user_id: 8,
      username: "Author",
      content: "Message",
      message_type: "chat",
      is_pinned: true,
    };
  };

  try {
    await assert.rejects(
      MessageService.togglePin("message-a", 9, null, "viewer"),
      /Only the author, owner, or editor/,
    );
    assert.equal(toggleCount, 0);
    await MessageService.togglePin("message-a", 9, null, "editor");
    await MessageService.togglePin("message-a", 8, null, "viewer");
    assert.equal(toggleCount, 2);
  } finally {
    MessageModel.findById = originalFindById;
    MessageModel.togglePin = originalTogglePin;
  }
});

test("chat search rejects invalid date ranges before querying", async () => {
  const originalLookup = ParticipantModel.findActiveByRoomAndUser;
  const originalSearch = MessageService.searchMessages;
  let queryCount = 0;
  ParticipantModel.findActiveByRoomAndUser = async () => ({ id: "participant-a" });
  MessageService.searchMessages = async () => {
    queryCount += 1;
    return [];
  };

  try {
    const handler = new ChatHandler({});
    const socket = { roomId: "room-a", userId: 8, guestId: null };
    for (const range of [
      { from: "2025-02-31" },
      { from: "2025-03-10", to: "2025-03-01" },
    ]) {
      let response;
      await handler.handleSearch(
        socket,
        { roomId: "room-a", term: "parser", ...range },
        (value) => {
          response = value;
        },
      );
      assert.equal(response.success, false);
      assert.match(response.message, /valid date range/);
    }
    assert.equal(queryCount, 0);
  } finally {
    ParticipantModel.findActiveByRoomAndUser = originalLookup;
    MessageService.searchMessages = originalSearch;
  }
});

test("socket document updates enforce the current database role", async () => {
  const originalLookup = ParticipantModel.findActiveByRoomAndGuest;
  const originalApply = SharedWorkspaceService.applyDocumentUpdate;
  const originalActivity = SharedWorkspaceService.recordActivity;
  let currentRole = "editor";
  let persistedUpdates = 0;
  const emitted = [];
  ParticipantModel.findActiveByRoomAndGuest = async () => ({
    id: "participant-a",
    guest_id: "guest_test_session_123",
    user_id: null,
    username: "Guest",
    role: currentRole,
  });
  SharedWorkspaceService.applyDocumentUpdate = async () => {
    persistedUpdates += 1;
  };
  SharedWorkspaceService.recordActivity = async () => ({ id: "activity-a" });

  try {
    const handler = new DocumentHandler({
      to: () => ({ emit: (...args) => emitted.push(args) }),
    });
    const socket = {
      roomId: "room-a",
      rooms: new Set(["room-a"]),
      userId: null,
      guestId: "guest_test_session_123",
      data: {},
      emit: (...args) => emitted.push(args),
      to: () => ({ emit: (...args) => emitted.push(args) }),
    };
    const update = {
      roomId: "room-a",
      filePath: "src/file.js",
      update: Buffer.from("update").toString("base64"),
    };

    await handler.handleUpdate(socket, update);
    assert.equal(persistedUpdates, 1);
    assert.equal(emitted.some(([event]) => event === "document:update"), true);

    currentRole = "viewer";
    await handler.handleUpdate(socket, update);
    assert.equal(persistedUpdates, 1);
    assert.equal(
      emitted.some(
        ([event, payload]) =>
          event === "document:error" && /Viewer role/.test(payload.message),
      ),
      true,
    );
  } finally {
    ParticipantModel.findActiveByRoomAndGuest = originalLookup;
    SharedWorkspaceService.applyDocumentUpdate = originalApply;
    SharedWorkspaceService.recordActivity = originalActivity;
  }
});

test("editor typing broadcasts only authorized room activity and clears on stop or file switch", async () => {
  const originalLookup = ParticipantModel.findActiveByRoomAndGuest;
  let currentRole = "editor";
  const roomEmissions = [];
  const recipientEmissions = [];
  ParticipantModel.findActiveByRoomAndGuest = async () => ({
    id: "participant-a",
    guest_id: "guest_test_session_123",
    username: "Guest",
    role: currentRole,
  });

  try {
    const handler = new EditorTypingHandler({
      to: (roomId) => ({
        emit: (...args) => roomEmissions.push([roomId, ...args]),
      }),
    });
    const socket = {
      id: "socket-a",
      roomId: "room-a",
      rooms: new Set(["room-a"]),
      userId: null,
      guestId: "guest_test_session_123",
      to: (roomId) => ({
        emit: (...args) => recipientEmissions.push([roomId, ...args]),
      }),
    };

    await handler.handleStart(socket, {
      roomId: "room-a",
      filePath: "src/one.ts",
    });
    assert.equal(recipientEmissions[0][1], "editor:typing:started");
    assert.equal(recipientEmissions[0][2].participantId, "participant-a");
    assert.equal(recipientEmissions[0][2].username, "Guest");
    assert.equal(roomEmissions.length, 0);

    await handler.handleUpdate(socket, {
      roomId: "room-a",
      filePath: "src/one.ts",
    });
    assert.equal(recipientEmissions[1][1], "editor:typing:updated");

    await handler.handleUpdate(socket, {
      roomId: "room-a",
      filePath: "src/two.ts",
    });
    assert.equal(roomEmissions[0][1], "editor:typing:stopped");
    assert.equal(roomEmissions[0][2].filePath, "src/one.ts");
    assert.equal(recipientEmissions[2][1], "editor:typing:started");
    assert.equal(recipientEmissions[2][2].filePath, "src/two.ts");

    await handler.handleStop(socket, {
      roomId: "room-a",
      filePath: "src/two.ts",
    });
    assert.equal(roomEmissions[1][1], "editor:typing:stopped");

    currentRole = "viewer";
    await handler.handleStart(socket, {
      roomId: "room-a",
      filePath: "src/one.ts",
    });
    assert.equal(handler.activeBySocket.has(socket.id), false);
    assert.equal(recipientEmissions.length, 3);
  } finally {
    ParticipantModel.findActiveByRoomAndGuest = originalLookup;
  }
});

test("chat notification subscriptions include all active user rooms and remove stale rooms", async () => {
  const originalLookup = ParticipantModel.findActiveRoomIdsByUser;
  ParticipantModel.findActiveRoomIdsByUser = async () => [
    { room_id: "room-a" },
    { room_id: "room-b" },
  ];
  const socket = {
    userId: 42,
    guestId: null,
    rooms: new Set([
      "socket-a",
      "collaboration-chat-notifications:room-a",
      "collaboration-chat-notifications:room-old",
    ]),
    async join(room) {
      this.rooms.add(room);
    },
    async leave(room) {
      this.rooms.delete(room);
    },
  };

  try {
    await syncChatNotificationRooms(socket);
    assert.deepEqual(
      [...socket.rooms].filter((room) => room.startsWith("collaboration-chat-notifications:")).sort(),
      [
        "collaboration-chat-notifications:room-a",
        "collaboration-chat-notifications:room-b",
      ],
    );
  } finally {
    ParticipantModel.findActiveRoomIdsByUser = originalLookup;
  }
});

test("chat message emits a notification to authorized room subscribers", async () => {
  const originalSendMessage = MessageService.sendMessage;
  const originalRoomLookup = RoomModel.findById;
  const originalParticipants = ParticipantModel.findByRoom;
  const originalActiveUserLookup = ParticipantModel.findActiveByRoomAndUser;
  const roomEmissions = [];
  MessageService.sendMessage = async () => ({
    id: "message-a",
    roomId: "room-a",
    username: "Teammate",
    content: "Updated the parser",
    messageType: "chat",
    createdAt: new Date().toISOString(),
    userId: 8,
    guestId: null,
  });
  RoomModel.findById = async () => ({ name: "Parser work" });
  ParticipantModel.findByRoom = async () => [
    { user_id: 8, guest_id: null },
    { user_id: 9, guest_id: null },
  ];
  ParticipantModel.findActiveByRoomAndUser = async (roomId, userId) =>
    roomId === "room-a" && userId === 8 ? { id: "participant-a", role: "owner" } : null;

  try {
    const handler = new ChatHandler({
      to: (roomId) => ({
        emit: (...args) => roomEmissions.push([roomId, ...args]),
      }),
      in: (roomId) => ({
        fetchSockets: async () => [
          { id: "sender-socket", data: { userId: 8 } },
          { id: "recipient-socket", data: { userId: 9 } },
          { id: "stale-socket", data: { userId: 10 } },
        ],
      }),
    });
    const socket = {
      roomId: "room-a",
      userId: 8,
      guestId: null,
      username: "Teammate",
    };
    let response;
    await handler.handleMessage(
      socket,
      { roomId: "room-a", content: "Updated the parser" },
      (value) => {
        response = value;
      },
    );

    assert.equal(response.success, true);
    assert.equal(roomEmissions[0][1], "chat:receive");
    assert.equal(roomEmissions.length, 2);
    assert.equal(roomEmissions[1][0], "recipient-socket");
    assert.equal(roomEmissions[1][1], "chat:notification");
    assert.equal(roomEmissions[1][2].roomName, "Parser work");
    assert.equal(roomEmissions[1][2].message.id, "message-a");
  } finally {
    MessageService.sendMessage = originalSendMessage;
    RoomModel.findById = originalRoomLookup;
    ParticipantModel.findByRoom = originalParticipants;
    ParticipantModel.findActiveByRoomAndUser = originalActiveUserLookup;
  }
});
