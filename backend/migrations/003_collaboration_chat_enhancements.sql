ALTER TABLE room_messages
  ADD COLUMN IF NOT EXISTS is_edited BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMP;

ALTER TABLE room_messages
  DROP CONSTRAINT IF EXISTS room_messages_message_type_check;

ALTER TABLE room_messages
  ADD CONSTRAINT room_messages_message_type_check
  CHECK (message_type IN ('chat', 'system', 'announcement', 'attachment'));

CREATE TABLE IF NOT EXISTS room_message_attachments (
  id UUID PRIMARY KEY,
  room_id TEXT NOT NULL REFERENCES collaboration_rooms(id) ON DELETE CASCADE,
  uploader_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  uploader_guest_id TEXT,
  message_id TEXT REFERENCES room_messages(id) ON DELETE SET NULL,
  original_name TEXT NOT NULL,
  mime_type TEXT NOT NULL,
  byte_size BIGINT NOT NULL,
  storage_key UUID NOT NULL UNIQUE,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_room_message_attachments_room
  ON room_message_attachments(room_id, created_at);

CREATE TABLE IF NOT EXISTS room_message_reads (
  id BIGSERIAL PRIMARY KEY,
  room_id TEXT NOT NULL REFERENCES collaboration_rooms(id) ON DELETE CASCADE,
  user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
  guest_id TEXT,
  username TEXT NOT NULL,
  last_read_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_room_message_reads_user
  ON room_message_reads(room_id, user_id)
  WHERE user_id IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS idx_room_message_reads_guest
  ON room_message_reads(room_id, guest_id)
  WHERE guest_id IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS idx_message_reactions_user
  ON message_reactions(message_id, user_id, reaction)
  WHERE user_id IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS idx_message_reactions_guest
  ON message_reactions(message_id, guest_id, reaction)
  WHERE guest_id IS NOT NULL;
