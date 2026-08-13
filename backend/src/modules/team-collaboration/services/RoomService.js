// backend/src/modules/team-collaboration/services/RoomService.js
import { RoomModel } from '../models/Room.js';
import { ParticipantModel } from '../models/Participant.js';
import { ActivityModel } from '../models/Activity.js';
import { formatRoom } from '../utils/formatters.js';
import { ROLE_TYPES } from '../constants/index.js';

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
      throw new Error('Invalid room ID. Please check and try again.');
    }
    
    if (!room.is_active) {
      throw new Error('Room is no longer active');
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
        await ParticipantModel.updateStatus(participant.id, 'online');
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
    return participant || null;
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
    let requester;
    if (userId) {
      requester = await ParticipantModel.findByRoomAndUser(roomId, userId);
    } else if (guestId) {
      requester = await ParticipantModel.findByRoomAndGuest(roomId, guestId);
    }
    
    if (!requester || requester.role !== ROLE_TYPES.OWNER) {
      throw new Error('Only owner can change roles');
    }
    
    const target = await ParticipantModel.findByRoomAndUser(roomId, targetUserId);
    if (!target) {
      throw new Error('Target participant not found');
    }
    
    await ParticipantModel.updateRole(target.id, role);
    return this.getRoomInfo(roomId);
  }
}