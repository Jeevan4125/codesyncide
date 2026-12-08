// backend/src/server.js
import app from "./app.js";
import { initDatabase, closeDatabase, query } from "./config/database.js";
import { setupCollaborationSocket } from "./modules/team-collaboration/index.js";
import { initSocketService } from "./modules/team-collaboration/services/socketService.js";
import { setupAnalyticsSocket } from "./sockets/analyticsSocket.js";
import { attachAnalyticsSocket } from "./routes/analyticsRoutes.js";
import { registerTaskSocket } from "./sockets/taskSocket.js";
import { ensureTaskSchema } from "./models/taskModel.js";
import { createServer } from "http";
import dotenv from "dotenv";
import { GitHubConnectionModel } from "./models/GitHubConnection.js";
import { RecentWorkspaceModel } from "./models/RecentWorkspace.js";
import { SharedWorkspaceService } from "./modules/team-collaboration/services/SharedWorkspaceService.js";
import { ChatAttachmentService } from "./modules/team-collaboration/services/ChatAttachmentService.js";
import { validateC2xRegistryConfig } from "./modules/c2x-registry/registryConfig.js";

dotenv.config();

const PORT = process.env.PORT || 5000;

const ensureAnalyticsSchema = async () => {
  await query(`
    CREATE TABLE IF NOT EXISTS analytics_sessions (
      id BIGSERIAL PRIMARY KEY,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      started_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      ended_at TIMESTAMP,
      last_activity_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      duration_seconds INTEGER DEFAULT 0,
      is_engaged BOOLEAN DEFAULT TRUE,
      country_code VARCHAR(10) DEFAULT 'IN',
      source VARCHAR(50) DEFAULT 'web'
    )
  `);
  await query('CREATE INDEX IF NOT EXISTS idx_analytics_sessions_user_started ON analytics_sessions(user_id, started_at)');
  await query('CREATE INDEX IF NOT EXISTS idx_analytics_sessions_started ON analytics_sessions(started_at)');

  // Ensure columns on existing tables
  await query(`
    ALTER TABLE users 
    ADD COLUMN IF NOT EXISTS country VARCHAR(100),
    ADD COLUMN IF NOT EXISTS country_code VARCHAR(10),
    ADD COLUMN IF NOT EXISTS city VARCHAR(100),
    ADD COLUMN IF NOT EXISTS avatar_url TEXT
  `);
  try {
    await query(`
      ALTER TABLE users 
      ALTER COLUMN country DROP DEFAULT,
      ALTER COLUMN country_code DROP DEFAULT,
      ALTER COLUMN city DROP DEFAULT
    `);
  } catch (e) {
    // Ignore if not exists
  }
  await query(`
    ALTER TABLE collaboration_rooms
    ADD COLUMN IF NOT EXISTS completed_at TIMESTAMP,
    ADD COLUMN IF NOT EXISTS completion_status VARCHAR(50) DEFAULT 'in_progress',
    ADD COLUMN IF NOT EXISTS description TEXT
  `);
  await query(`
    ALTER TABLE room_tasks
    ADD COLUMN IF NOT EXISTS completed_at TIMESTAMP
  `);
  await query(`
    ALTER TABLE room_activity
    ADD COLUMN IF NOT EXISTS source VARCHAR(50) DEFAULT 'collaboration'
  `);
  await query(`
    ALTER TABLE room_activity 
    DROP CONSTRAINT IF EXISTS room_activity_activity_type_check
  `);
};

const ensureCollaborationChatSchema = async () => {
  await query(`
    ALTER TABLE room_messages
    ADD COLUMN IF NOT EXISTS is_edited BOOLEAN NOT NULL DEFAULT FALSE,
    ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMP
  `);
  await query(`
    CREATE TABLE IF NOT EXISTS room_message_reads (
      id BIGSERIAL PRIMARY KEY,
      room_id TEXT NOT NULL REFERENCES collaboration_rooms(id) ON DELETE CASCADE,
      user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
      guest_id TEXT,
      username TEXT NOT NULL,
      last_read_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
    )
  `);
  await query(`
    CREATE UNIQUE INDEX IF NOT EXISTS idx_room_message_reads_user
      ON room_message_reads(room_id, user_id) WHERE user_id IS NOT NULL
  `);
  await query(`
    CREATE UNIQUE INDEX IF NOT EXISTS idx_room_message_reads_guest
      ON room_message_reads(room_id, guest_id) WHERE guest_id IS NOT NULL
  `);
  await query(`
    CREATE UNIQUE INDEX IF NOT EXISTS idx_message_reactions_user
      ON message_reactions(message_id, user_id, reaction) WHERE user_id IS NOT NULL
  `);
  await query(`
    CREATE UNIQUE INDEX IF NOT EXISTS idx_message_reactions_guest
      ON message_reactions(message_id, guest_id, reaction) WHERE guest_id IS NOT NULL
  `);
};

// Initialize database and start server
const startServer = async () => {
  try {
    const registryConfig = validateC2xRegistryConfig();
    console.log(`C2X Registry ${registryConfig.enabled ? "enabled" : "disabled"}.`);
    // Initialize PostgreSQL database
    await initDatabase();
    await ensureAnalyticsSchema();
    await RecentWorkspaceModel.ensureSchema();
    await ensureCollaborationChatSchema();
    await ensureTaskSchema();
    await GitHubConnectionModel.ensureSchema();
    await SharedWorkspaceService.ensureSchema();
    await ChatAttachmentService.ensureSchema();
    console.log("✅ PostgreSQL connected successfully");

    // Create HTTP server
    const httpServer = createServer(app);

    // Initialize Socket.IO
    const io = initSocketService(httpServer);

    // Setup collaboration socket handlers
    setupCollaborationSocket(io);

    // Setup analytics socket handlers (progress + real-time updates)
    const analyticsSocket = setupAnalyticsSocket(io);
    attachAnalyticsSocket(analyticsSocket);

    // Setup task socket handlers
    registerTaskSocket(io);

    // Start server
    httpServer.listen(PORT, () => {
      console.log(`🚀 Server running on http://localhost:${PORT}`);
      console.log(`📡 API endpoint: http://localhost:${PORT}/api`);
      console.log(`🔐 Auth routes: http://localhost:${PORT}/api/auth`);
      console.log(
        `🤝 Collaboration routes: http://localhost:${PORT}/api/collaboration`,
      );
      console.log(`📊 Analytics routes: http://localhost:${PORT}/api/analytics`);
      console.log(`🔌 Socket.IO server running on port ${PORT}`);
    });

    // Graceful shutdown
    const shutdown = async () => {
      console.log("\n👋 Shutting down server...");
      await closeDatabase();
      process.exit(0);
    };

    process.on("SIGINT", shutdown);
    process.on("SIGTERM", shutdown);
  } catch (error) {
    console.error("❌ Failed to start server:", error);
    process.exit(1);
  }
};

startServer();