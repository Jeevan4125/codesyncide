// backend/src/modules/team-collaboration/services/RoomService.js
import { RoomModel } from '../models/Room.js';
import { ParticipantModel } from '../models/Participant.js';
import { ActivityModel } from '../models/Activity.js';
import { UserModel } from '../../../models/User.js';
import { CallService } from './CallService.js';
import { formatRoom } from '../utils/formatters.js';
import { ROLE_TYPES } from '../constants/index.js';

const roomError = (message, statusCode) =>
  Object.assign(new Error(message), { statusCode });

export class RoomService {
  static async createRoom(data, userId, username) {
    console.log('📝 [RoomService.createRoom] Called with:', { data, userId, username });
    
    try {
      // Create the room
      const room = await RoomModel.create({
        ...data,
        owner_id: userId,
        owner_name: username,
      });
      
      console.log('✅ [RoomService.createRoom] Room created:', room);
      
      if (!room) {
        throw new Error('Failed to create room - no data returned from database');
      }
      
      // Add owner as participant
      const participant = await ParticipantModel.create({
        room_id: room.id,
        user_id: userId,
        username,
        role: ROLE_TYPES.OWNER,
      });
      
      console.log('✅ [RoomService.createRoom] Participant added:', participant);
      
      // Log activity
      await ActivityModel.create({
        room_id: room.id,
        user_id: userId,
        username,
        activity_type: 'join',
        details: { action: 'created_room' },
      });
      
      // Get all participants
      const participants = await ParticipantModel.findByRoom(room.id);
      console.log(`📊 [RoomService.createRoom] Found ${participants.length} participants`);
      
      return formatRoom(room, participants);
    } catch (error) {
      console.error('❌ [RoomService.createRoom] Error:', error);
      throw error;
    }
  }

  static async joinRoom(inviteCode, userId, username, guestId = null) {
    console.log('📝 [RoomService.joinRoom] Called with:', { inviteCode, userId, username, guestId });
    
    // Find room by invite code
    const room = await RoomModel.findByInviteCode(inviteCode);
    if (!room) {
      console.log('❌ [RoomService.joinRoom] Room not found for inviteCode:', inviteCode);
      throw roomError('Invalid room ID. Please check and try again.', 400);
    }
    
    if (!room.is_active) {
      throw roomError('Room is no longer active', 400);
    }
    
    console.log('✅ [RoomService.joinRoom] Room found:', room.id, room.name);
    
    // Check if already a participant
    let participant;
    if (userId) {
      participant = await ParticipantModel.findByRoomAndUser(room.id, userId);
    } else if (guestId) {
      participant = await ParticipantModel.findByRoomAndGuest(room.id, guestId);
    }
    
    if (participant) {
      console.log('👤 [RoomService.joinRoom] Participant already exists:', participant.id);
      if (participant.left_at) {
        await ParticipantModel.rejoin(participant.id);
      }
      const participants = await ParticipantModel.findByRoom(room.id);
      return formatRoom(room, participants);
    }
    
    // Add new participant
    const newParticipant = await ParticipantModel.create({
      room_id: room.id,
      user_id: userId || null,
      guest_id: guestId || null,
      username,
      role: room.allow_viewers ? ROLE_TYPES.VIEWER : ROLE_TYPES.EDITOR,
    });
    
    console.log('✅ [RoomService.joinRoom] New participant added:', newParticipant.id);
    
    // Log activity
    await ActivityModel.create({
      room_id: room.id,
      user_id: userId || null,
      guest_id: guestId || null,
      username,
      activity_type: 'join',
      details: { action: 'joined_room' },
    });
    
    const participants = await ParticipantModel.findByRoom(room.id);
    console.log(`📊 [RoomService.joinRoom] Found ${participants.length} participants`);
    
    return formatRoom(room, participants);
  }

  static async leaveRoom(roomId, userId, guestId = null, username) {
    let participant;
    if (userId) {
      participant = await ParticipantModel.findByRoomAndUser(roomId, userId);
    } else if (guestId) {
      participant = await ParticipantModel.findByRoomAndGuest(roomId, guestId);
    }
    
    if (!participant) {
      throw new Error('Participant not found');
    }
    
    await CallService.removeParticipant(roomId, participant);
    await ParticipantModel.leave(participant.id);
    
    await ActivityModel.create({
      room_id: roomId,
      user_id: userId || null,
      guest_id: guestId || null,
      username,
      activity_type: 'leave',
      details: { action: 'left_room' },
    });
    
    const participants = await ParticipantModel.findByRoom(roomId);
    if (participants.length === 0) {
      await RoomModel.delete(roomId);
    }
    
    return { success: true };
  }

  static async getRoomInfo(roomId) {
    const room = await RoomModel.findById(roomId);
    if (!room) {
      throw new Error('Room not found');
    }
    
    const participants = await ParticipantModel.findByRoom(roomId);
    return formatRoom(room, participants);
  }

  static async getParticipant(roomId, userId, guestId = null) {
    let participant;
    if (userId) {
      participant = await ParticipantModel.findByRoomAndUser(roomId, userId);
    } else if (guestId) {
      participant = await ParticipantModel.findByRoomAndGuest(roomId, guestId);
    }
    return participant && !participant.left_at ? participant : null;
  }

  static async getParticipantProfile(roomId, participantId) {
    const participant = await ParticipantModel.findActiveByIdInRoom(
      participantId,
      roomId,
    );
    if (!participant) {
      throw roomError('Target participant not found', 404);
    }

    const account = participant.user_id
      ? await UserModel.findPublicProfileById(participant.user_id)
      : null;

    return {
      memberId: participant.id,
      displayName: account?.full_name || participant.username,
      username: account?.username || null,
      isVerified: account ? Boolean(account.is_verified) : null,
      accountCreatedAt: account?.created_at || null,
      role: participant.role,
      status: participant.status,
      joinedAt: participant.joined_at,
      lastActive: participant.last_active,
      currentFile: participant.current_file
        ? participant.current_file.split(/[\\/]/).pop()
        : null,
    };
  }

  static async updateParticipantStatus(roomId, userId, status, guestId = null) {
    let participant;
    if (userId) {
      participant = await ParticipantModel.findByRoomAndUser(roomId, userId);
    } else if (guestId) {
      participant = await ParticipantModel.findByRoomAndGuest(roomId, guestId);
    }
    
    if (!participant) {
      throw new Error('Participant not found');
    }
    
    await ParticipantModel.updateStatus(participant.id, status);
    return this.getRoomInfo(roomId);
  }

  static async updateParticipantRole(roomId, userId, targetUserId, role, guestId = null) {
    const requester = userId
      ? await ParticipantModel.findActiveByRoomAndUser(roomId, userId)
      : guestId
        ? await ParticipantModel.findActiveByRoomAndGuest(roomId, guestId)
        : null;
    if (!requester || requester.role !== ROLE_TYPES.OWNER) {
      throw roomError('Only the room owner can change roles', 403);
    }

    if (![ROLE_TYPES.EDITOR, ROLE_TYPES.VIEWER].includes(role)) {
      throw roomError('Role must be editor or viewer', 400);
    }

    const target = await ParticipantModel.findActiveByIdInRoom(targetUserId, roomId);
    if (!target) {
      throw roomError('Target participant not found', 404);
    }

    if (target.role === ROLE_TYPES.OWNER || target.id === requester.id) {
      throw roomError('The room owner role cannot be changed', 403);
    }

    await ParticipantModel.updateRole(target.id, role);
    await ActivityModel.create({
      room_id: roomId,
      user_id: userId || null,
      guest_id: guestId || null,
      username: requester.username,
      activity_type: 'role_changed',
      details: { participant_id: target.id, role },
    });
    return this.getRoomInfo(roomId);
  }

  static async removeParticipant(roomId, requesterUserId, targetParticipantId) {
    const requester = await ParticipantModel.findActiveByRoomAndUser(
      roomId,
      requesterUserId,
    );
    if (!requester || requester.role !== ROLE_TYPES.OWNER) {
      throw roomError('Only the room owner can remove members', 403);
    }

    const target = await ParticipantModel.findActiveByIdInRoom(
      targetParticipantId,
      roomId,
    );
    if (!target) {
      throw roomError('Target participant not found', 404);
    }
    if (target.role === ROLE_TYPES.OWNER || target.id === requester.id) {
      throw roomError('The room owner cannot be removed', 403);
    }

    await CallService.removeParticipant(roomId, target);
    await ParticipantModel.leave(target.id);
    await ActivityModel.create({
      room_id: roomId,
      user_id: requesterUserId,
      username: requester.username,
      activity_type: 'leave',
      details: {
        action: 'removed_from_room',
        participant_id: target.id,
        username: target.username,
      },
    });

    return {
      participant: target,
      room: await this.getRoomInfo(roomId),
    };
  }
}