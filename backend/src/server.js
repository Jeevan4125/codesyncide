// backend/src/server.js
import app from "./app.js";
import { initDatabase, closeDatabase, query } from "./config/database.js";
import { setupCollaborationSocket } from "./modules/team-collaboration/index.js";
import { setupAnalyticsSocket } from "./sockets/analyticsSocket.js";
import { attachAnalyticsSocket } from "./routes/analyticsRoutes.js";
import { createServer } from "http";
import { Server } from "socket.io";
import dotenv from "dotenv";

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

// Initialize database and start server
const startServer = async () => {
  try {
    // Initialize PostgreSQL database
    await initDatabase();
    await ensureAnalyticsSchema();
    console.log("✅ PostgreSQL connected successfully");

    // Create HTTP server
    const httpServer = createServer(app);

    // Initialize Socket.IO
    const allowedOrigins = (process.env.FRONTEND_URL || "http://localhost:5173")
      .split(",")
      .map((o) => o.trim());

    const io = new Server(httpServer, {
      cors: {
        origin: (origin, callback) => {
          if (!origin || allowedOrigins.includes(origin)) {
            return callback(null, true);
          }
          return callback(new Error("Not allowed by CORS"));
        },
        credentials: true,
      },
      pingTimeout: 30000,
      pingInterval: 25000,
    });

    // Setup collaboration socket handlers
    setupCollaborationSocket(io);

    // Setup analytics socket handlers (progress + real-time updates)
    const analyticsSocket = setupAnalyticsSocket(io);
    attachAnalyticsSocket(analyticsSocket);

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