// backend/src/modules/team-collaboration/routes/CollaborationRoutes.js
import express from 'express';
import {
  createRoom,
  joinRoom,
  leaveRoom,
  getRoomInfo,
  updateParticipantRole,
  getRooms,
} from '../controllers/RoomController.js';
import {
  sendMessage,
  getMessages,
  getPinnedMessages,
  togglePin,
  deleteMessage,
  addReaction,
  removeReaction,
} from '../controllers/MessageController.js';
import {
  createTask,
  getTasks,
  updateTask,
  deleteTask,
  addComment,
  getComments,
  reorderTasks,
} from '../controllers/TaskController.js';
import {
  getParticipants,
  updateParticipantStatus,
  getOnlineParticipants,
} from '../controllers/ParticipantController.js';
import { authMiddleware } from '../../../middleware/auth.js';
import { getPool } from '../../../config/database.js';

const router = express.Router();

// Test route to check database connection
router.get('/test-db', async (req, res) => {
  try {
    const pool = getPool();
    const result = await pool.query('SELECT NOW() as time, version() as version');
    res.json({
      success: true,
      data: {
        time: result.rows[0].time,
        version: result.rows[0].version,
      },
    });
  } catch (error) {
    console.error('Database test error:', error);
    res.status(500).json({
      success: false,
      message: error.message,
    });
  }
});

// Apply auth middleware to all collaboration routes
router.use(authMiddleware);

// Room routes
router.post('/rooms', createRoom);
router.post('/rooms/join', joinRoom);
router.post('/rooms/:roomId/leave', leaveRoom);
router.get('/rooms/:roomId', getRoomInfo);
router.put('/rooms/:roomId/participants/role', updateParticipantRole);
router.get('/rooms', getRooms);

// Participant routes
router.get('/rooms/:roomId/participants', getParticipants);
router.put('/rooms/:roomId/participants/status', updateParticipantStatus);
router.get('/rooms/:roomId/participants/online', getOnlineParticipants);

// Message routes
router.post('/rooms/:roomId/messages', sendMessage);
router.get('/rooms/:roomId/messages', getMessages);
router.get('/rooms/:roomId/messages/pinned', getPinnedMessages);
router.put('/messages/:messageId/pin', togglePin);
router.delete('/messages/:messageId', deleteMessage);
router.post('/messages/:messageId/reactions', addReaction);
router.delete('/messages/:messageId/reactions', removeReaction);

// Task routes
router.post('/rooms/:roomId/tasks', createTask);
router.get('/rooms/:roomId/tasks', getTasks);
router.put('/tasks/:taskId', updateTask);
router.delete('/tasks/:taskId', deleteTask);
router.post('/tasks/:taskId/comments', addComment);
router.get('/tasks/:taskId/comments', getComments);
router.post('/rooms/:roomId/tasks/reorder', reorderTasks);

export default router;