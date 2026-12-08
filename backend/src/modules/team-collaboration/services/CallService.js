import { AccessToken, RoomServiceClient } from 'livekit-server-sdk';
import { TrackSource } from '@livekit/protocol';
import { ParticipantModel } from '../models/Participant.js';

const getLiveKitConfig = () => {
  const { LIVEKIT_URL, LIVEKIT_API_KEY, LIVEKIT_API_SECRET } = process.env;
  if (!LIVEKIT_URL || !LIVEKIT_API_KEY || !LIVEKIT_API_SECRET) {
    const error = new Error('Voice and video calling is not configured on this server');
    error.statusCode = 503;
    throw error;
  }
  return { url: LIVEKIT_URL, apiKey: LIVEKIT_API_KEY, apiSecret: LIVEKIT_API_SECRET };
};

export const getCallRoomName = (roomId) => `c2x-room-${roomId}`;

const getLiveKitHttpUrl = (url) => {
  const parsedUrl = new URL(url);
  if (parsedUrl.protocol === 'wss:') parsedUrl.protocol = 'https:';
  if (parsedUrl.protocol === 'ws:') parsedUrl.protocol = 'http:';
  return parsedUrl.toString().replace(/\/$/, '');
};

export class CallService {
  static async createParticipantToken(roomId, userId) {
    const participant = await ParticipantModel.findActiveByRoomAndUser(roomId, userId);
    if (!participant) {
      const error = new Error('You are not an active member of this room');
      error.statusCode = 403;
      throw error;
    }

    const config = getLiveKitConfig();
    const identity = `participant-${participant.id}`;
    const token = new AccessToken(config.apiKey, config.apiSecret, {
      identity,
      name: participant.username,
      ttl: '5m',
    });
    token.addGrant({
      roomJoin: true,
      room: getCallRoomName(roomId),
      canPublishSources: [TrackSource.MICROPHONE, TrackSource.CAMERA],
      canSubscribe: true,
      canPublishData: false,
    });

    return {
      serverUrl: config.url,
      token: await token.toJwt(),
      identity,
      participantName: participant.username,
    };
  }

  static async removeParticipant(roomId, participant) {
    if (!process.env.LIVEKIT_URL || !process.env.LIVEKIT_API_KEY || !process.env.LIVEKIT_API_SECRET) {
      return;
    }
    if (!participant.user_id) return;

    const client = new RoomServiceClient(
      getLiveKitHttpUrl(process.env.LIVEKIT_URL),
      process.env.LIVEKIT_API_KEY,
      process.env.LIVEKIT_API_SECRET,
    );
    const roomName = getCallRoomName(roomId);
    const rooms = await client.listRooms([roomName]);
    if (!rooms.some((room) => room.name === roomName)) return;
    const participants = await client.listParticipants(roomName);
    if (!participants.some((entry) => entry.identity === `participant-${participant.id}`)) {
      return;
    }
    await client.removeParticipant(
      roomName,
      `participant-${participant.id}`,
    );
  }
}
