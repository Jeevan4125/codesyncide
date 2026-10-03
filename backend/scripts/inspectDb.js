import { initDatabase, query, closeDatabase } from '../src/config/database.js';

async function run() {
  await initDatabase();
  const tables = await query("SELECT table_name FROM information_schema.tables WHERE table_schema = 'public' ORDER BY table_name");
  console.log('TABLES IN DB:', tables.rows.map(r => r.table_name));

  for (const row of tables.rows) {
    const countRes = await query(`SELECT COUNT(*) as count FROM "${row.table_name}"`);
    const cols = await query(`SELECT column_name, data_type FROM information_schema.columns WHERE table_name = '${row.table_name}' ORDER BY ordinal_position`);
    console.log(`Table ${row.table_name} (${countRes.rows[0].count} rows):`, cols.rows.map(c => `${c.column_name}:${c.data_type}`).join(', '));
  }
  await closeDatabase();
}

run().catch(console.error);
