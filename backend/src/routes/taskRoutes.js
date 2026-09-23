// src/routes/taskRoutes.js

const express = require('express');
const router = express.Router();
const taskController = require('../controllers/taskController');
// const { requireAuth } = require('../middleware/auth'); // uncomment if your other routes use this

// router.use(requireAuth);

router.get('/', taskController.listTasks);
router.get('/:id', taskController.getTask);
router.post('/', taskController.createTask);
router.patch('/:id', taskController.updateTask);
router.patch('/:id/status', taskController.moveTask);
router.delete('/:id', taskController.deleteTask);

module.exports = router;

// In your central routes index (e.g. src/routes/index.js) add:
//   router.use('/tasks', require('./taskRoutes'));