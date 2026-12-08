import { ParticipantModel } from "../models/Participant.js";

const CHAT_NOTIFICATION_ROOM_PREFIX = "collaboration-chat-notifications:";

export const getChatNotificationRoom = (roomId) =>
  `${CHAT_NOTIFICATION_ROOM_PREFIX}${roomId}`;

export const syncChatNotificationRooms = async (socket) => {
  const memberships = socket.userId
    ? await ParticipantModel.findActiveRoomIdsByUser(socket.userId)
    : socket.guestId
      ? await ParticipantModel.findActiveRoomIdsByGuest(socket.guestId)
      : [];
  const targetRooms = new Set(
    memberships.map(({ room_id: roomId }) => getChatNotificationRoom(roomId)),
  );
  const currentRooms = [...socket.rooms].filter((room) =>
    room.startsWith(CHAT_NOTIFICATION_ROOM_PREFIX),
  );

  await Promise.all(
    currentRooms
      .filter((room) => !targetRooms.has(room))
      .map((room) => socket.leave(room)),
  );
  await Promise.all(
    [...targetRooms]
      .filter((room) => !socket.rooms.has(room))
      .map((room) => socket.join(room)),
  );
};
