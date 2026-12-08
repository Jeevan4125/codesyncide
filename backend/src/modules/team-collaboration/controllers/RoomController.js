// backend/src/modules/team-collaboration/controllers/RoomController.js
import { RoomService } from '../services/RoomService.js';
import { RoomModel } from '../models/Room.js';
import { validateCreateRoom, validateJoinRoom } from '../utils/validators.js';
import { formatRoom } from '../utils/formatters.js';
import { getSocketService } from '../services/socketService.js';
import { CallService } from '../services/CallService.js';

export const createRoom = async (req, res) => {
  try {
    console.log('📝 [createRoom] Starting...');
    console.log('📝 [createRoom] User:', req.user);
    console.log('📝 [createRoom] Body:', req.body);
    
    const userId = req.user.id;
    const username = req.user.full_name || req.user.username || 'User';
    
    console.log('📝 [createRoom] User ID:', userId, 'Username:', username);
    
    const validation = validateCreateRoom(req.body);
    if (!validation.valid) {
      console.log('❌ [createRoom] Validation failed:', validation.error);
      return res.status(400).json({
        success: false,
        errors: validation.error,
      });
    }
    
    console.log('✅ [createRoom] Validation passed, data:', validation.data);
    console.log('📝 [createRoom] Calling RoomService.createRoom...');
    
    const room = await RoomService.createRoom(
      validation.data,
      userId,
      username
    );
    
    console.log('✅ [createRoom] Room created successfully:', room);
    
    return res.status(201).json({
      success: true,
      data: room,
    });
  } catch (error) {
    console.error('❌ [createRoom] Error:', error);
    console.error('❌ [createRoom] Stack trace:', error.stack);
    return res.status(500).json({
      success: false,
      message: error.message || 'Failed to create room',
      stack: process.env.NODE_ENV === 'development' ? error.stack : undefined,
    });
  }
};

export const joinRoom = async (req, res) => {
  try {
    const userId = req.user.id;
    const username = req.user.full_name || req.user.username || 'User';
    
    console.log('📝 Join room request for user:', userId, username);
    console.log('📝 Request body:', req.body);
    
    const rawInviteCode = req.body?.inviteCode;
    if (typeof rawInviteCode !== 'string' || !rawInviteCode.trim()) {
      return res.status(400).json({
        success: false,
        message: 'Room ID (inviteCode) is required',
      });
    }

    const validation = validateJoinRoom({
      invite_code: rawInviteCode.trim().toUpperCase(),
    });
    if (!validation.valid) {
      return res.status(400).json({
        success: false,
        message: 'Room ID must be 8 characters long',
        errors: validation.error,
      });
    }
    
    const room = await RoomService.joinRoom(
      validation.data.invite_code,
      userId,
      username
    );
    
    console.log('✅ Room joined successfully:', room);
    
    return res.status(200).json({
      success: true,
      data: room,
    });
  } catch (error) {
    console.error('❌ Join room error:', error);
    const statusCode = Number.isInteger(error?.statusCode) ? error.statusCode : 500;
    return res.status(statusCode).json({
      success: false,
      message: error.message || 'Failed to join room',
    });
  }
};

export const leaveRoom = async (req, res) => {
  try {
    const { roomId } = req.params;
    const userId = req.user.id;
    const username = req.user.full_name || req.user.username || 'User';
    
    await RoomService.leaveRoom(roomId, userId, null, username);
    
    return res.status(200).json({
      success: true,
      message: 'Left room successfully',
    });
  } catch (error) {
    console.error('Leave room error:', error);
    return res.status(400).json({
      success: false,
      message: error.message || 'Failed to leave room',
    });
  }
};

export const getRoomInfo = async (req, res) => {
  try {
    const { roomId } = req.params;
    const userId = req.user.id;
    
    const participant = await RoomService.getParticipant(roomId, userId);
    if (!participant) {
      return res.status(403).json({
        success: false,
        message: 'You are not a participant in this room',
      });
    }
    
    const room = await RoomService.getRoomInfo(roomId);
    
    return res.status(200).json({
      success: true,
      data: room,
    });
  } catch (error) {
    console.error('Get room info error:', error);
    return res.status(400).json({
      success: false,
      message: error.message || 'Failed to get room info',
    });
  }
};

export const getCallToken = async (req, res) => {
  try {
    const data = await CallService.createParticipantToken(
      req.params.roomId,
      req.user.id,
    );
    return res.status(200).json({ success: true, data });
  } catch (error) {
    console.error('Create collaboration call token error:', error);
    return res.status(error.statusCode || 500).json({
      success: false,
      message: error.message || 'Could not authorize the room call',
    });
  }
};

export const getParticipantProfile = async (req, res) => {
  try {
    const profile = await RoomService.getParticipantProfile(
      req.params.roomId,
      req.params.participantId,
    );
    return res.status(200).json({ success: true, data: profile });
  } catch (error) {
    console.error('Get participant profile error:', error);
    return res.status(error.statusCode || 400).json({
      success: false,
      message: error.message || 'Failed to load member profile',
    });
  }
};

export const updateParticipantRole = async (req, res) => {
  try {
    const { roomId } = req.params;
    const { targetParticipantId, role } = req.body;
    const userId = req.user.id;
    
    const room = await RoomService.updateParticipantRole(
      roomId,
      userId,
      targetParticipantId,
      role
    );

    getSocketService().to(roomId).emit('room:participants', {
      roomId,
      participants: room.participants,
    });
    
    return res.status(200).json({
      success: true,
      data: room,
    });
  } catch (error) {
    console.error('Update role error:', error);
    return res.status(error.statusCode || 400).json({
      success: false,
      message: error.message || 'Failed to update role',
    });
  }
};

export const removeParticipant = async (req, res) => {
  try {
    const { roomId, participantId } = req.params;
    const { participant, room } = await RoomService.removeParticipant(
      roomId,
      req.user.id,
      participantId,
    );
    const io = getSocketService();
    const sockets = await io.in(roomId).fetchSockets();

    for (const remoteSocket of sockets) {
      if (
        (remoteSocket.data?.userId &&
          String(remoteSocket.data.userId) === String(participant.user_id)) ||
        (remoteSocket.data?.guestId &&
          remoteSocket.data.guestId === participant.guest_id)
      ) {
        remoteSocket.emit('room:removed', { roomId });
        await remoteSocket.disconnect(true);
      }
    }

    io.to(roomId).emit('room:participants', {
      roomId,
      participants: room.participants,
    });

    return res.status(200).json({ success: true, data: room });
  } catch (error) {
    console.error('Remove participant error:', error);
    return res.status(error.statusCode || 400).json({
      success: false,
      message: error.message || 'Failed to remove participant',
    });
  }
};

export const getRooms = async (req, res) => {
  try {
    const rooms = await RoomModel.findRoomHistoryByUserId(req.user.id);
    return res.status(200).json({
      success: true,
      data: rooms.map((room) => formatRoom(room)),
    });
  } catch (error) {
    console.error('Get rooms error:', error);
    return res.status(400).json({
      success: false,
      message: error.message || 'Failed to get rooms',
    });
  }
};