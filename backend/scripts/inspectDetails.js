import { initDatabase, query, closeDatabase } from '../src/config/database.js';

async function run() {
  await initDatabase();

  // Check users table columns
  const userCols = await query(`
    SELECT column_name, data_type 
    FROM information_schema.columns 
    WHERE table_name = 'users'
  `);
  console.log('USER COLUMNS:', userCols.rows.map(c => c.column_name));

  const allUsers = await query(`SELECT id, full_name, username, email, created_at, last_login_at FROM users ORDER BY id ASC`);
  console.log(`Total users in DB: ${allUsers.rows.length}`);
  console.log(allUsers.rows);

  const allRooms = await query(`SELECT id, name, language, owner_id, owner_name, created_at, updated_at FROM collaboration_rooms ORDER BY created_at DESC`);
  console.log(`Total rooms in DB: ${allRooms.rows.length}`);

  const allActivities = await query(`SELECT activity_type, COUNT(*) as cnt FROM room_activity GROUP BY activity_type`);
  console.log('Activities count by type:', allActivities.rows);

  const sessionCount = await query(`SELECT COUNT(*) as count FROM analytics_sessions`);
  console.log('Session count:', sessionCount.rows[0].count);

  await closeDatabase();
}

run().catch(console.error);
