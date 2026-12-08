import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import authRoutes from './routes/authRoutes.js';
import aiRoutes from './modules/ai-assistant/routes/aiRoutes.js';
import collaborationRoutes from './modules/team-collaboration/routes/CollaborationRoutes.js';
import analyticsRoutes from './routes/analyticsRoutes.js';
import workspaceRoutes from './routes/workspaceRoutes.js';
import githubRoutes from './routes/githubRoutes.js';
import taskRoutes from './routes/taskRoutes.js';
import { initDatabase } from './config/database.js';
import { createCorsOptions } from './config/cors.js';
import c2xRegistryRoutes from './modules/c2x-registry/registryRoutes.js';

dotenv.config();

const app = express();

app.use(cors(createCorsOptions()));

app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

app.get('/health', (req, res) => {
  res.status(200).json({
    status: 'ok',
    message: 'Cloud IDE API is running',
  });
});

// Routes
app.use('/api/auth', authRoutes);
app.use('/api/ai', aiRoutes);
app.use('/api/collaboration', collaborationRoutes);
app.use('/api/analytics', analyticsRoutes);
app.use('/api/github', githubRoutes);
app.use('/api/workspaces', workspaceRoutes);
app.use('/api/tasks', taskRoutes);
app.use('/api', c2xRegistryRoutes);

app.use((req, res) => {
  res.status(404).json({
    success: false,
    message: 'Route not found',
  });
});

app.use((err, req, res, next) => {
  console.error('Global error handler:', err);
  if (
    err.status === 413 &&
    /^\/api\/collaboration\/rooms\/[^/]+\/shared-files\/tree(?:\?|$)/.test(req.originalUrl)
  ) {
    return res.status(413).json({
      success: false,
      message: 'Project import exceeds the 8 MB shared-project limit',
    });
  }
  const status = Number.isInteger(err.status) && err.status >= 400 && err.status < 600
    ? err.status
    : 500;
  res.status(status).json({
    success: false,
    message: status === 500 ? 'Internal server error' : err.message,
  });
});

export default app;