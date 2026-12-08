// backend/src/modules/team-collaboration/routes/CollaborationRoutes.js
import express from 'express';
import {
  createRoom,
  joinRoom,
  leaveRoom,
  getRoomInfo,
  getCallToken,
  getParticipantProfile,
  updateParticipantRole,
  removeParticipant,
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
import {
  getSharedFiles,
  replaceSharedTree,
  getSharedFileContent,
  createSharedEntry,
  renameSharedEntry,
  deleteSharedEntry,
  saveSharedFile,
  getRoomActivity,
} from '../controllers/SharedWorkspaceController.js';
import {
  uploadChatAttachment,
  downloadChatAttachment,
  discardChatAttachment,
} from '../controllers/ChatAttachmentController.js';
import { authMiddleware } from '../../../middleware/auth.js';
import { getPool } from '../../../config/database.js';
import {
  authorizeSharedWorkspaceMember,
  authorizeMessageParam,
  authorizeRoomParam,
  authorizeTaskParam,
  sharedWorkspaceAuth,
} from '../middleware/roomMembership.js';

const router = express.Router();
const sharedWorkspaceRouter = express.Router({ mergeParams: true });

router.post(
  '/rooms/:roomId/attachments',
  sharedWorkspaceAuth,
  authorizeSharedWorkspaceMember,
  express.raw({ type: 'application/octet-stream', limit: '10mb' }),
  uploadChatAttachment,
);
router.get(
  '/rooms/:roomId/attachments/:attachmentId',
  sharedWorkspaceAuth,
  authorizeSharedWorkspaceMember,
  downloadChatAttachment,
);
router.delete(
  '/rooms/:roomId/attachments/:attachmentId',
  sharedWorkspaceAuth,
  authorizeSharedWorkspaceMember,
  discardChatAttachment,
);

sharedWorkspaceRouter.use(sharedWorkspaceAuth, authorizeSharedWorkspaceMember);
sharedWorkspaceRouter.get('/', getSharedFiles);
sharedWorkspaceRouter.put('/tree', replaceSharedTree);
sharedWorkspaceRouter.get('/content', getSharedFileContent);
sharedWorkspaceRouter.post('/save', saveSharedFile);
sharedWorkspaceRouter.post('/entry', createSharedEntry);
sharedWorkspaceRouter.put('/entry', renameSharedEntry);
sharedWorkspaceRouter.delete('/entry', deleteSharedEntry);
router.use('/rooms/:roomId/shared-files', sharedWorkspaceRouter);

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
router.use('/rooms/:roomId', authorizeRoomParam);
router.param('messageId', authorizeMessageParam);
router.param('taskId', authorizeTaskParam);

// Room routes
router.post('/rooms', createRoom);
router.post('/rooms/join', joinRoom);
router.post('/rooms/:roomId/leave', leaveRoom);
router.get('/rooms/:roomId', getRoomInfo);
router.post('/rooms/:roomId/call-token', getCallToken);
router.get('/rooms/:roomId/activity', getRoomActivity);
router.get('/rooms/:roomId/participants/:participantId/profile', getParticipantProfile);
router.put('/rooms/:roomId/participants/role', updateParticipantRole);
router.delete('/rooms/:roomId/participants/:participantId', removeParticipant);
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