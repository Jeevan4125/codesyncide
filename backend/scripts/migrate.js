// backend/scripts/migrate.js
import dotenv from "dotenv";
import pkg from "pg";
const { Pool } = pkg;

dotenv.config();

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: {
    rejectUnauthorized: false,
  },
});

const sql = `
-- ============================================================
-- CodeSync AI - PostgreSQL Schema Migration
-- Version: 1.0.0
-- ============================================================

-- Enable UUID extension
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- ============================================================
-- 1. USERS TABLE
-- ============================================================
CREATE TABLE IF NOT EXISTS users (
    id SERIAL PRIMARY KEY,
    full_name VARCHAR(255) NOT NULL,
    username VARCHAR(100) UNIQUE,
    email VARCHAR(255) UNIQUE NOT NULL,
    password_hash TEXT NOT NULL,
    is_verified BOOLEAN DEFAULT FALSE,
    verification_token VARCHAR(255),
    verification_token_expires_at TIMESTAMP,
    reset_token VARCHAR(255),
    reset_token_expires_at TIMESTAMP,
    last_login_at TIMESTAMP,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_users_email ON users(email);
CREATE INDEX IF NOT EXISTS idx_users_username ON users(username);
CREATE INDEX IF NOT EXISTS idx_users_verification_token ON users(verification_token);
CREATE INDEX IF NOT EXISTS idx_users_reset_token ON users(reset_token);

-- ============================================================
-- 2. REFRESH TOKENS TABLE
-- ============================================================
CREATE TABLE IF NOT EXISTS refresh_tokens (
    id SERIAL PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    token TEXT NOT NULL UNIQUE,
    expires_at TIMESTAMP NOT NULL,
    revoked BOOLEAN DEFAULT FALSE,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_refresh_tokens_token ON refresh_tokens(token);
CREATE INDEX IF NOT EXISTS idx_refresh_tokens_user_id ON refresh_tokens(user_id);

CREATE TABLE IF NOT EXISTS analytics_sessions (
  id BIGSERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  started_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  ended_at TIMESTAMP,
  last_activity_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_analytics_sessions_user_started ON analytics_sessions(user_id, started_at);
CREATE INDEX IF NOT EXISTS idx_analytics_sessions_started ON analytics_sessions(started_at);

-- ============================================================
-- 3. COLLABORATION ROOMS TABLE
-- ============================================================
CREATE TABLE IF NOT EXISTS collaboration_rooms (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    language TEXT NOT NULL,
    is_private BOOLEAN DEFAULT TRUE,
    allow_viewers BOOLEAN DEFAULT TRUE,
    require_approval BOOLEAN DEFAULT FALSE,
    owner_id INTEGER NOT NULL,
    owner_name TEXT NOT NULL,
    invite_code TEXT UNIQUE NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    is_active BOOLEAN DEFAULT TRUE,
    FOREIGN KEY (owner_id) REFERENCES users(id)
);

CREATE INDEX IF NOT EXISTS idx_collaboration_rooms_invite_code ON collaboration_rooms(invite_code);
CREATE INDEX IF NOT EXISTS idx_collaboration_rooms_owner_id ON collaboration_rooms(owner_id);

-- ============================================================
-- 4. ROOM PARTICIPANTS TABLE
-- ============================================================
CREATE TABLE IF NOT EXISTS room_participants (
    id TEXT PRIMARY KEY,
    room_id TEXT NOT NULL,
    user_id INTEGER,
    guest_id TEXT,
    username TEXT NOT NULL,
    role TEXT CHECK(role IN ('owner', 'editor', 'viewer')) DEFAULT 'editor',
    status TEXT CHECK(status IN ('online', 'away', 'offline')) DEFAULT 'offline',
    current_file TEXT,
    cursor_position INTEGER,
    last_active TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    joined_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    left_at TIMESTAMP,
    is_typing BOOLEAN DEFAULT FALSE,
    FOREIGN KEY (room_id) REFERENCES collaboration_rooms(id) ON DELETE CASCADE,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_room_participants_room_id ON room_participants(room_id);
CREATE INDEX IF NOT EXISTS idx_room_participants_user_id ON room_participants(user_id);

-- ============================================================
-- 5. ROOM MESSAGES TABLE
-- ============================================================
CREATE TABLE IF NOT EXISTS room_messages (
    id TEXT PRIMARY KEY,
    room_id TEXT NOT NULL,
    user_id INTEGER,
    guest_id TEXT,
    username TEXT NOT NULL,
    content TEXT NOT NULL,
    message_type TEXT CHECK(message_type IN ('chat', 'system', 'announcement', 'attachment')) DEFAULT 'chat',
    is_pinned BOOLEAN DEFAULT FALSE,
    parent_id TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (room_id) REFERENCES collaboration_rooms(id) ON DELETE CASCADE,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL,
    FOREIGN KEY (parent_id) REFERENCES room_messages(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_room_messages_room_id ON room_messages(room_id);
CREATE INDEX IF NOT EXISTS idx_room_messages_parent_id ON room_messages(parent_id);

-- ============================================================
-- 6. MESSAGE REACTIONS TABLE
-- ============================================================
CREATE TABLE IF NOT EXISTS message_reactions (
    id TEXT PRIMARY KEY,
    message_id TEXT NOT NULL,
    user_id INTEGER,
    guest_id TEXT,
    reaction TEXT NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (message_id) REFERENCES room_messages(id) ON DELETE CASCADE,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_message_reactions_message_id ON message_reactions(message_id);

-- ============================================================
-- 7. ROOM TASKS TABLE
-- ============================================================
CREATE TABLE IF NOT EXISTS room_tasks (
    id TEXT PRIMARY KEY,
    room_id TEXT NOT NULL,
    title TEXT NOT NULL,
    description TEXT,
    status TEXT CHECK(status IN ('todo', 'in_progress', 'review', 'completed')) DEFAULT 'todo',
    priority TEXT CHECK(priority IN ('low', 'medium', 'high', 'critical')) DEFAULT 'medium',
    assigned_user_id INTEGER,
    assigned_guest_id TEXT,
    assigned_name TEXT,
    created_by_id INTEGER NOT NULL,
    created_by_name TEXT NOT NULL,
    due_date TIMESTAMP,
    progress INTEGER DEFAULT 0,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (room_id) REFERENCES collaboration_rooms(id) ON DELETE CASCADE,
    FOREIGN KEY (assigned_user_id) REFERENCES users(id) ON DELETE SET NULL,
    FOREIGN KEY (created_by_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_room_tasks_room_id ON room_tasks(room_id);
CREATE INDEX IF NOT EXISTS idx_room_tasks_status ON room_tasks(status);

-- ============================================================
-- 8. TASK COMMENTS TABLE
-- ============================================================
CREATE TABLE IF NOT EXISTS task_comments (
    id TEXT PRIMARY KEY,
    task_id TEXT NOT NULL,
    user_id INTEGER,
    guest_id TEXT,
    username TEXT NOT NULL,
    content TEXT NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (task_id) REFERENCES room_tasks(id) ON DELETE CASCADE,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS idx_task_comments_task_id ON task_comments(task_id);

-- ============================================================
-- 9. ROOM ACTIVITY TABLE
-- ============================================================
CREATE TABLE IF NOT EXISTS room_activity (
    id TEXT PRIMARY KEY,
    room_id TEXT NOT NULL,
    user_id INTEGER,
    guest_id TEXT,
    username TEXT NOT NULL,
    activity_type TEXT CHECK(activity_type IN ('join', 'leave', 'file_change', 'cursor_move', 'message_sent', 'task_created', 'task_updated', 'role_changed')),
    details TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (room_id) REFERENCES collaboration_rooms(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_room_activity_room_id ON room_activity(room_id);
CREATE INDEX IF NOT EXISTS idx_room_activity_created_at ON room_activity(created_at);

-- ============================================================
-- 10. AUTO-UPDATE UPDATED_AT TRIGGERS
-- ============================================================
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = CURRENT_TIMESTAMP;
    RETURN NEW;
END;
$$ language 'plpgsql';

-- Users table trigger
DROP TRIGGER IF EXISTS update_users_updated_at ON users;
CREATE TRIGGER update_users_updated_at
    BEFORE UPDATE ON users
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();

-- Refresh tokens table trigger
DROP TRIGGER IF EXISTS update_refresh_tokens_updated_at ON refresh_tokens;
CREATE TRIGGER update_refresh_tokens_updated_at
    BEFORE UPDATE ON refresh_tokens
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();

-- Collaboration rooms table trigger
DROP TRIGGER IF EXISTS update_collaboration_rooms_updated_at ON collaboration_rooms;
CREATE TRIGGER update_collaboration_rooms_updated_at
    BEFORE UPDATE ON collaboration_rooms
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();

-- Room messages table trigger
DROP TRIGGER IF EXISTS update_room_messages_updated_at ON room_messages;
CREATE TRIGGER update_room_messages_updated_at
    BEFORE UPDATE ON room_messages
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();

-- Room tasks table trigger
DROP TRIGGER IF EXISTS update_room_tasks_updated_at ON room_tasks;
CREATE TRIGGER update_room_tasks_updated_at
    BEFORE UPDATE ON room_tasks
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();
`;

async function migrate() {
  try {
    console.log("📊 Running PostgreSQL migration...");
    console.log("🔗 Database:", process.env.DATABASE_URL.replace(/:[^:@]*@/, ":****@"));

    await pool.query(sql);
    console.log("✅ Migration completed successfully");

    // Verify tables
    const result = await pool.query(`
      SELECT table_name 
      FROM information_schema.tables 
      WHERE table_schema = 'public'
      ORDER BY table_name
    `);

    console.log("📊 Tables created:");
    result.rows.forEach((row) => {
      console.log(`  - ${row.table_name}`);
    });
  } catch (error) {
    console.error("❌ Migration failed:", error.message);
    if (error.stack) {
      console.error("Stack:", error.stack);
    }
    process.exit(1);
  } finally {
    await pool.end();
  }
}

migrate();