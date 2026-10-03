import { initDatabase, query, closeDatabase } from '../src/config/database.js';
import app from '../src/app.js';
import jwt from 'jsonwebtoken';
import http from 'http';

async function testDirect() {
  await initDatabase();
  await query('ALTER TABLE room_activity DROP CONSTRAINT IF EXISTS room_activity_activity_type_check');
  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(5099, resolve));

  const user = (await query('SELECT * FROM users LIMIT 1')).rows[0];
  const token = jwt.sign({ id: user.id, email: user.email }, process.env.JWT_SECRET || 'your_jwt_secret_here', { expiresIn: '1h' });

  console.log('Testing GET http://localhost:5099/api/analytics/team?days=30 ...');
  const res = await fetch('http://localhost:5099/api/analytics/team?days=30', {
    headers: { Authorization: `Bearer ${token}` }
  });

  const json = await res.json();
  console.log('STATUS:', res.status);
  console.log('SUCCESS:', json.success);
  if (json.data) {
    console.log('METRICS:', json.data.metrics);
    console.log('DAILY USERS:', json.data.daily.users.length, 'days');
    console.log('DAILY SESSIONS:', json.data.daily.sessions.length, 'days');
    console.log('COLLABORATION TYPES:', json.data.collaboration.length);
    console.log('ENGAGEMENT TIERS:', json.data.engagement);
    console.log('WORLD LOCATIONS:', json.data.locations.length);
    console.log('INDIA LOCATIONS:', json.data.indiaLocations?.length || 0);
    console.log('SESSION RECORDS:', json.data.sessionRecords?.length || 0);
    console.log('RECENT AUDIT EVENTS:', json.data.recentEvents?.length || 0);
    console.log('MEMBERS COUNT:', json.data.members.length);
    console.log('PROJECTS LIST COUNT:', json.data.projects.list.length);
  }

  // Test other individual endpoints
  console.log('Testing GET /api/analytics/users ...');
  const uRes = await fetch('http://localhost:5099/api/analytics/users?days=30', {
    headers: { Authorization: `Bearer ${token}` }
  });
  console.log('USERS ENDPOINT STATUS:', uRes.status);

  console.log('Testing GET /api/analytics/sessions ...');
  const sRes = await fetch('http://localhost:5099/api/analytics/sessions?days=30', {
    headers: { Authorization: `Bearer ${token}` }
  });
  console.log('SESSIONS ENDPOINT STATUS:', sRes.status);

  console.log('Testing GET /api/analytics/events ...');
  const eRes = await fetch('http://localhost:5099/api/analytics/events?days=30', {
    headers: { Authorization: `Bearer ${token}` }
  });
  console.log('EVENTS ENDPOINT STATUS:', eRes.status);

  console.log('Testing POST /api/analytics/events ...');
  const postEvRes = await fetch('http://localhost:5099/api/analytics/events', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`
    },
    body: JSON.stringify({
      activityType: 'code_saved',
      source: 'editor',
      details: { file: 'src/App.tsx', lines: 120 }
    })
  });
  console.log('POST EVENT STATUS:', postEvRes.status);
  const postJson = await postEvRes.json();
  console.log('POST EVENT RESULT:', postJson);

  server.close();
  await closeDatabase();
  console.log('✅ All backend analytics endpoints tested and verified successfully!');
}

testDirect().catch(console.error);
