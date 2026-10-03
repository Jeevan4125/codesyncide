import { initDatabase, query, closeDatabase } from '../src/config/database.js';

async function run() {
  await initDatabase();
  const users = await query("SELECT id, full_name, username, email, created_at, last_login_at FROM users LIMIT 10");
  console.log('SAMPLE USERS:', users.rows);

  const activities = await query("SELECT activity_type, COUNT(*) FROM room_activity GROUP BY activity_type");
  console.log('ACTIVITY TYPES:', activities.rows);

  const rooms = await query("SELECT id, name, language, owner_name, created_at, updated_at FROM collaboration_rooms LIMIT 5");
  console.log('SAMPLE ROOMS:', rooms.rows);

  await closeDatabase();
}

run().catch(console.error);
