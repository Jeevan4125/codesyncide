// backend/src/server.js
import app from "./app.js";
import { initDatabase, closeDatabase } from "./config/database.js";
import { setupCollaborationSocket } from "./modules/team-collaboration/index.js";
import { setupAnalyticsSocket } from "./sockets/analyticsSocket.js";
import { attachAnalyticsSocket } from "./routes/analyticsRoutes.js";
import { createServer } from "http";
import { Server } from "socket.io";
import dotenv from "dotenv";

dotenv.config();

const PORT = process.env.PORT || 5000;

// Initialize database and start server
const startServer = async () => {
  try {
    // Initialize PostgreSQL database
    await initDatabase();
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