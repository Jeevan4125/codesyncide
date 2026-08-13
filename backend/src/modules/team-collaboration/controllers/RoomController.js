// backend/src/modules/team-collaboration/controllers/RoomController.js
import { RoomService } from '../services/RoomService.js';
import { validateCreateRoom, validateJoinRoom } from '../utils/validators.js';
import { formatRoom } from '../utils/formatters.js';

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
    
    const { inviteCode } = req.body;
    if (!inviteCode) {
      return res.status(400).json({
        success: false,
        message: 'Room ID (inviteCode) is required',
      });
    }
    
    if (inviteCode.length !== 8) {
      return res.status(400).json({
        success: false,
        message: 'Room ID must be 8 characters long',
      });
    }
    
    const room = await RoomService.joinRoom(
      inviteCode.toUpperCase(),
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
    return res.status(400).json({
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

export const updateParticipantRole = async (req, res) => {
  try {
    const { roomId } = req.params;
    const { targetUserId, role } = req.body;
    const userId = req.user.id;
    
    const room = await RoomService.updateParticipantRole(
      roomId,
      userId,
      targetUserId,
      role
    );
    
    return res.status(200).json({
      success: true,
      data: room,
    });
  } catch (error) {
    console.error('Update role error:', error);
    return res.status(400).json({
      success: false,
      message: error.message || 'Failed to update role',
    });
  }
};

export const getRooms = async (req, res) => {
  try {
    return res.status(200).json({
      success: true,
      data: [],
    });
  } catch (error) {
    console.error('Get rooms error:', error);
    return res.status(400).json({
      success: false,
      message: error.message || 'Failed to get rooms',
    });
  }
};