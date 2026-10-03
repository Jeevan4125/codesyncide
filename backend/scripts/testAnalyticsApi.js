import { initDatabase, query, closeDatabase } from '../src/config/database.js';
import jwt from 'jsonwebtoken';

async function testApi() {
  await initDatabase();
  const user = (await query('SELECT * FROM users LIMIT 1')).rows[0];
  const token = jwt.sign({ id: user.id, email: user.email }, process.env.JWT_SECRET || 'your_jwt_secret_here', { expiresIn: '1h' });

  console.log('Testing GET http://localhost:5000/api/analytics/team?days=30 ...');
  const res = await fetch('http://localhost:5000/api/analytics/team?days=30', {
    headers: { Authorization: `Bearer ${token}` }
  });

  const json = await res.json();
  console.log('STATUS:', res.status);
  console.log('SUCCESS:', json.success);
  if (json.data) {
    console.log('METRICS:', json.data.metrics);
    console.log('DAILY USERS COUNT:', json.data.daily.users.length);
    console.log('DAILY SESSIONS COUNT:', json.data.daily.sessions.length);
    console.log('COLLABORATION TYPES:', json.data.collaboration);
    console.log('ENGAGEMENT TIERS:', json.data.engagement);
    console.log('LOCATIONS COUNT:', json.data.locations.length);
    console.log('FIRST LOCATION:', json.data.locations[0]);
    console.log('PROJECTS METRICS:', json.data.projects.metrics);
    console.log('PROJECTS COUNT:', json.data.projects.list.length);
    console.log('MEMBERS COUNT:', json.data.members.length);
  } else {
    console.log('RESPONSE:', json);
  }

  await closeDatabase();
}

testApi().catch(console.error);
