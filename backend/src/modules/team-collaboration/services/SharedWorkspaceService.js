import * as Y from "yjs";
import { getPool } from "../../../config/database.js";
import { ActivityModel } from "../models/Activity.js";
import { formatActivity } from "../utils/formatters.js";

export const MAX_TREE_ENTRIES = 5000;
export const MAX_FILE_BYTES = 1024 * 1024;
export const MAX_TREE_BYTES = 8 * 1024 * 1024;
const IMPORT_BATCH_SIZE = 250;

export const canReadSharedFiles = (role) =>
  role === "owner" || role === "editor" || role === "viewer";
export const canEditSharedFiles = (role) => role === "owner" || role === "editor";
export const canManageSharedProject = (role) => role === "owner";

const workspaceError = (message, statusCode = 400) =>
  Object.assign(new Error(message), { statusCode });

export const normalizeSharedPath = (value) => {
  if (typeof value !== "string" || !value.trim() || value.length > 500) {
    throw workspaceError("A valid shared file path is required");
  }

  const path = value.replace(/\\/g, "/").replace(/^\.\/+/, "");
  const segments = path.split("/");
  if (
    path.startsWith("/") ||
    /^[a-zA-Z]:/.test(path) ||
    segments.some((segment) => !segment || segment === "." || segment === "..") ||
    path.includes("\0")
  ) {
    throw workspaceError("The shared file path is invalid");
  }
  return path;
};

export const validateSharedEntries = (entries) => {
  if (!Array.isArray(entries) || entries.length > MAX_TREE_ENTRIES) {
    throw workspaceError(`A project import can contain at most ${MAX_TREE_ENTRIES} entries`);
  }

  let totalBytes = 0;
  const paths = new Set();
  const validated = entries.map((entry) => {
    if (!entry || typeof entry !== "object") {
      throw workspaceError("Each shared project entry must be an object");
    }
    const path = normalizeSharedPath(entry?.path);
    if (paths.has(path)) throw workspaceError(`Duplicate shared path: ${path}`);
    paths.add(path);
    if (entry.type !== "file" && entry.type !== "folder") {
      throw workspaceError(`Unsupported shared entry type for ${path}`);
    }

    const name = path.split("/").pop();
    const content = entry.type === "file" ? entry.content : "";
    if (typeof content !== "string") {
      throw workspaceError(`File content must be text: ${path}`);
    }
    const bytes = Buffer.byteLength(content, "utf8");
    if (bytes > MAX_FILE_BYTES) {
      throw workspaceError(`File exceeds the 1 MB shared-file limit: ${path}`, 413);
    }
    totalBytes += bytes;
    if (totalBytes > MAX_TREE_BYTES) {
      throw workspaceError("Project import exceeds the 8 MB shared-text limit", 413);
    }
    return { path, name, type: entry.type, content };
  });

  return validated;
};

export class SharedWorkspaceService {
  static async ensureSchema() {
    const pool = getPool();
    await pool.query(`
      CREATE TABLE IF NOT EXISTS collaboration_shared_files (
        room_id TEXT NOT NULL REFERENCES collaboration_rooms(id) ON DELETE CASCADE,
        path TEXT NOT NULL,
        name TEXT NOT NULL,
        type TEXT NOT NULL CHECK (type IN ('file', 'folder')),
        content TEXT NOT NULL DEFAULT '',
        updated_by INTEGER,
        created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        PRIMARY KEY (room_id, path)
      )
    `);
    await pool.query(`
      CREATE TABLE IF NOT EXISTS collaboration_documents (
        room_id TEXT NOT NULL,
        file_path TEXT NOT NULL,
        state BYTEA NOT NULL,
        updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        PRIMARY KEY (room_id, file_path),
        FOREIGN KEY (room_id, file_path)
          REFERENCES collaboration_shared_files(room_id, path)
          ON DELETE CASCADE ON UPDATE CASCADE
      )
    `);
    await pool.query(`
      CREATE TABLE IF NOT EXISTS collaboration_workspace_state (
        room_id TEXT PRIMARY KEY REFERENCES collaboration_rooms(id) ON DELETE CASCADE,
        active_file_path TEXT,
        updated_by INTEGER,
        updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
      )
    `);
    await pool.query(`
      CREATE INDEX IF NOT EXISTS idx_collaboration_shared_files_room
      ON collaboration_shared_files(room_id, path)
    `);
  }

  static async listFiles(roomId) {
    const { rows } = await getPool().query(
      `SELECT path, name, type, updated_at
       FROM collaboration_shared_files
       WHERE room_id = $1
       ORDER BY path`,
      [roomId],
    );
    return rows;
  }

  static async getActiveFile(roomId) {
    const { rows } = await getPool().query(
      `SELECT state.active_file_path AS "filePath"
       FROM collaboration_workspace_state state
       JOIN collaboration_shared_files file
         ON file.room_id = state.room_id
        AND file.path = state.active_file_path
        AND file.type = 'file'
       WHERE state.room_id = $1`,
      [roomId],
    );
    return rows[0]?.filePath || null;
  }

  static async setActiveFile(roomId, userId, filePath) {
    const path = normalizeSharedPath(filePath);
    const client = await getPool().connect();
    try {
      await client.query("BEGIN");
      const fileResult = await client.query(
        `SELECT type FROM collaboration_shared_files
         WHERE room_id = $1 AND path = $2 FOR UPDATE`,
        [roomId, path],
      );
      if (fileResult.rows[0]?.type !== "file") {
        throw workspaceError("Shared file not found", 404);
      }
      await client.query(
        `INSERT INTO collaboration_workspace_state (room_id, active_file_path, updated_by)
         VALUES ($1, $2, $3)
         ON CONFLICT (room_id) DO UPDATE SET
           active_file_path = EXCLUDED.active_file_path,
           updated_by = EXCLUDED.updated_by,
           updated_at = CURRENT_TIMESTAMP`,
        [roomId, path, userId],
      );
      await client.query("COMMIT");
      return path;
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
  }

  static async getFile(roomId, filePath) {
    const path = normalizeSharedPath(filePath);
    const { rows } = await getPool().query(
      `SELECT path, name, type, content, updated_at
       FROM collaboration_shared_files
       WHERE room_id = $1 AND path = $2`,
      [roomId, path],
    );
    if (!rows[0]) throw workspaceError("Shared file not found", 404);
    if (rows[0].type !== "file") throw workspaceError("The requested shared path is a folder");
    return rows[0];
  }

  static async replaceTree(roomId, userId, entries) {
    const files = validateSharedEntries(entries);
    const entriesByPath = new Map(files.map((entry) => [entry.path, entry]));
    const paths = new Set(entriesByPath.keys());
    for (const entry of files) {
      const segments = entry.path.split("/");
      for (let index = 1; index < segments.length; index += 1) {
        const parentPath = segments.slice(0, index).join("/");
        if (entriesByPath.has(parentPath) && entriesByPath.get(parentPath).type !== "folder") {
          throw workspaceError(`A file cannot contain child entries: ${parentPath}`);
        }
      }
    }

    const client = await getPool().connect();
    try {
      await client.query("BEGIN");
      for (let offset = 0; offset < files.length; offset += IMPORT_BATCH_SIZE) {
        const batch = files.slice(offset, offset + IMPORT_BATCH_SIZE);
        const values = [];
        const parameters = [roomId, userId];
        for (const entry of batch) {
          const parameterOffset = parameters.length + 1;
          values.push(
            `($1, $${parameterOffset}, $${parameterOffset + 1}, $${parameterOffset + 2}, $${parameterOffset + 3}, $2)`,
          );
          parameters.push(entry.path, entry.name, entry.type, entry.content);
        }
        await client.query(
          `INSERT INTO collaboration_shared_files AS existing_file
             (room_id, path, name, type, content, updated_by)
           VALUES ${values.join(",")}
           ON CONFLICT (room_id, path) DO UPDATE SET
             name = EXCLUDED.name,
             type = EXCLUDED.type,
             content = CASE
               WHEN EXISTS (
                 SELECT 1 FROM collaboration_documents
                 WHERE room_id = existing_file.room_id
                   AND file_path = existing_file.path
               ) THEN existing_file.content
               ELSE EXCLUDED.content
             END,
             updated_by = EXCLUDED.updated_by,
             updated_at = CURRENT_TIMESTAMP`,
          parameters,
        );
      }
      if (files.length > 0) {
        await client.query(
          `DELETE FROM collaboration_shared_files
           WHERE room_id = $1 AND NOT (path = ANY($2::text[]))`,
          [roomId, [...paths]],
        );
      } else {
        await client.query(
          "DELETE FROM collaboration_shared_files WHERE room_id = $1",
          [roomId],
        );
      }
      await client.query("COMMIT");
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
    return this.listFiles(roomId);
  }

  static async createEntry(roomId, userId, parentPath, name, type) {
    if (!["file", "folder"].includes(type)) {
      throw workspaceError("Entry type must be file or folder");
    }
    if (typeof name !== "string" || !name.trim() || /[/\\\0]/.test(name) || name.length > 255) {
      throw workspaceError("A valid file or folder name is required");
    }
    const parent = parentPath ? normalizeSharedPath(parentPath) : "";
    const path = normalizeSharedPath(parent ? `${parent}/${name.trim()}` : name.trim());
    const client = await getPool().connect();
    try {
      await client.query("BEGIN");
      if (parent) {
        const parentResult = await client.query(
          "SELECT type FROM collaboration_shared_files WHERE room_id = $1 AND path = $2 FOR UPDATE",
          [roomId, parent],
        );
        if (parentResult.rows[0]?.type !== "folder") {
          throw workspaceError("The parent shared folder does not exist", 404);
        }
      }
      await client.query(
        `INSERT INTO collaboration_shared_files (room_id, path, name, type, updated_by)
         VALUES ($1, $2, $3, $4, $5)`,
        [roomId, path, name.trim(), type, userId],
      );
      await client.query("COMMIT");
    } catch (error) {
      await client.query("ROLLBACK");
      if (error.code === "23505") throw workspaceError("A shared file or folder already has that name", 409);
      throw error;
    } finally {
      client.release();
    }
    return { path, name: name.trim(), type };
  }

  static async renameEntry(roomId, userId, oldPathValue, newName) {
    const oldPath = normalizeSharedPath(oldPathValue);
    if (typeof newName !== "string" || !newName.trim() || /[/\\\0]/.test(newName) || newName.length > 255) {
      throw workspaceError("A valid new name is required");
    }
    const newPath = normalizeSharedPath(
      `${oldPath.split("/").slice(0, -1).join("/")}${oldPath.includes("/") ? "/" : ""}${newName.trim()}`,
    );
    if (oldPath === newPath) return this.getFile(roomId, oldPath);

    const client = await getPool().connect();
    try {
      await client.query("BEGIN");
      const sourceResult = await client.query(
        `SELECT path, name, type, content FROM collaboration_shared_files
         WHERE room_id = $1 AND (path = $2 OR starts_with(path, $3))
         ORDER BY length(path)`,
        [roomId, oldPath, `${oldPath}/`],
      );
      if (!sourceResult.rows.length) throw workspaceError("Shared file or folder not found", 404);
      const sources = sourceResult.rows;
      const replacements = sources.map((entry) => ({
        ...entry,
        path: `${newPath}${entry.path.slice(oldPath.length)}`,
      }));
      const replacementPaths = replacements.map((entry) => entry.path);
      const conflicts = await client.query(
        `SELECT path FROM collaboration_shared_files
         WHERE room_id = $1 AND path = ANY($2::text[])
           AND path <> ALL($3::text[])`,
        [roomId, replacementPaths, sources.map((entry) => entry.path)],
      );
      if (conflicts.rows.length) throw workspaceError("A shared file or folder already has that name", 409);

      for (const entry of replacements) {
        const sourcePath = entry.path.slice(newPath.length) === ""
          ? oldPath
          : `${oldPath}${entry.path.slice(newPath.length)}`;
        const source = sources.find((candidate) => candidate.path === sourcePath);
        await client.query(
          `UPDATE collaboration_shared_files
           SET path = $3, name = $4, updated_by = $5, updated_at = CURRENT_TIMESTAMP
           WHERE room_id = $1 AND path = $2`,
          [roomId, sourcePath, entry.path, sourcePath === oldPath ? newName.trim() : source?.name, userId],
        );
      }
      await client.query("COMMIT");
    } catch (error) {
      await client.query("ROLLBACK");
      if (error.code === "23505") throw workspaceError("A shared file or folder already has that name", 409);
      throw error;
    } finally {
      client.release();
    }
    return { path: newPath, name: newName.trim(), type: sources[0].type };
  }

  static async deleteEntry(roomId, filePath) {
    const path = normalizeSharedPath(filePath);
    const { rows } = await getPool().query(
      `DELETE FROM collaboration_shared_files
       WHERE room_id = $1 AND (path = $2 OR starts_with(path, $3))
       RETURNING path`,
      [roomId, path, `${path}/`],
    );
    if (!rows.length) throw workspaceError("Shared file or folder not found", 404);
  }

  static async getDocumentState(roomId, filePath) {
    const path = normalizeSharedPath(filePath);
    const client = await getPool().connect();
    try {
      await client.query("BEGIN");
      const fileResult = await client.query(
        `SELECT type, content FROM collaboration_shared_files
         WHERE room_id = $1 AND path = $2 FOR UPDATE`,
        [roomId, path],
      );
      const file = fileResult.rows[0];
      if (!file) throw workspaceError("Shared file not found", 404);
      if (file.type !== "file") throw workspaceError("The requested shared path is a folder");

      await client.query(
        `INSERT INTO collaboration_documents (room_id, file_path, state)
         VALUES ($1, $2, $3)
         ON CONFLICT (room_id, file_path) DO NOTHING`,
        [roomId, path, Buffer.alloc(0)],
      );
      const documentResult = await client.query(
        `SELECT state FROM collaboration_documents
         WHERE room_id = $1 AND file_path = $2 FOR UPDATE`,
        [roomId, path],
      );
      let state = documentResult.rows[0].state;
      if (!state || state.length === 0) {
        const doc = new Y.Doc();
        if (file.content) doc.getText("monaco").insert(0, file.content);
        state = Buffer.from(Y.encodeStateAsUpdate(doc));
        await client.query(
          `UPDATE collaboration_documents SET state = $3, updated_at = CURRENT_TIMESTAMP
           WHERE room_id = $1 AND file_path = $2`,
          [roomId, path, state],
        );
      }
      await client.query("COMMIT");
      return state.toString("base64");
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
  }

  static async applyDocumentUpdate(roomId, userId, filePath, encodedUpdate) {
    const path = normalizeSharedPath(filePath);
    if (typeof encodedUpdate !== "string" || encodedUpdate.length > 1024 * 1024 * 2) {
      throw workspaceError("Invalid shared-document update", 413);
    }
    const incoming = Buffer.from(encodedUpdate, "base64");
    if (!incoming.length || incoming.length > MAX_FILE_BYTES) {
      throw workspaceError("Shared-document update exceeds the 1 MB limit", 413);
    }
    const client = await getPool().connect();
    try {
      await client.query("BEGIN");
      const docResult = await client.query(
        `SELECT state FROM collaboration_documents
         WHERE room_id = $1 AND file_path = $2 FOR UPDATE`,
        [roomId, path],
      );
      if (!docResult.rows[0]) throw workspaceError("Shared document has not been opened", 404);
      const doc = new Y.Doc();
      Y.applyUpdate(doc, docResult.rows[0].state);
      Y.applyUpdate(doc, incoming);
      const state = Buffer.from(Y.encodeStateAsUpdate(doc));
      const content = doc.getText("monaco").toString();
      if (Buffer.byteLength(content, "utf8") > MAX_FILE_BYTES) {
        throw workspaceError("Shared files are limited to 1 MB", 413);
      }
      await client.query(
        `UPDATE collaboration_documents
         SET state = $3, updated_at = CURRENT_TIMESTAMP
         WHERE room_id = $1 AND file_path = $2`,
        [roomId, path, state],
      );
      await client.query(
        `UPDATE collaboration_shared_files
         SET content = $3, updated_by = $4, updated_at = CURRENT_TIMESTAMP
         WHERE room_id = $1 AND path = $2`,
        [roomId, path, content, userId],
      );
      await client.query("COMMIT");
      return state;
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
  }

  static async recordActivity(roomId, userId, username, type, details, guestId = null) {
    const activity = await ActivityModel.create({
      room_id: roomId,
      user_id: userId,
      guest_id: guestId,
      username,
      activity_type: type,
      details,
    });
    return formatActivity(activity);
  }

}
