// backend/src/routes/workspaceRoutes.js
import express from 'express';
import { workspaceController } from '../controllers/workspaceController.js';
import { authMiddleware } from '../middleware/auth.js';

const router = express.Router();

router.get('/recent', authMiddleware, workspaceController.getRecent);
router.post('/recent', authMiddleware, workspaceController.upsertRecent);
router.delete('/recent/:id', authMiddleware, workspaceController.deleteRecent);

export default router;
