// backend/src/routes/taskRoutes.js
import express from 'express';
import * as taskController from '../controllers/taskController.js';

const router = express.Router();

router.get('/', taskController.listTasks);
router.get('/:id', taskController.getTask);
router.post('/', taskController.createTask);
router.patch('/:id', taskController.updateTask);
router.patch('/:id/status', taskController.moveTask);
router.delete('/:id', taskController.deleteTask);

export default router;
