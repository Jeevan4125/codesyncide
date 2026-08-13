// backend/src/config/database.js
import pkg from 'pg';
const { Pool } = pkg;
import dotenv from 'dotenv';

dotenv.config();

// PostgreSQL connection pool
let pool = null;
let isConnected = false;

export const getPool = () => {
  if (!pool) {
    throw new Error('Database not initialized. Call initDatabase() first.');
  }
  return pool;
};

export const initDatabase = async () => {
  try {
    const databaseUrl = process.env.DATABASE_URL;

    if (!databaseUrl) {
      throw new Error('DATABASE_URL is not defined in environment variables');
    }

    console.log('📊 Connecting to PostgreSQL database...');
    console.log(`🔗 Host: ${databaseUrl.split('@')[1]?.split('/')[0] || 'unknown'}`);

    const isLocal = databaseUrl.includes('localhost') || databaseUrl.includes('127.0.0.1');

    const poolConfig = {
      connectionString: databaseUrl,
      max: 20,
      idleTimeoutMillis: 30000,
      connectionTimeoutMillis: 15000,
    };

    if (!isLocal) {
      poolConfig.ssl = {
        rejectUnauthorized: false,
      };
      console.log('🔒 SSL enabled for remote connection');
    } else {
      console.log('🏠 Local PostgreSQL connection (no SSL)');
    }

    pool = new Pool(poolConfig);

    console.log('⏳ Testing connection...');
    const client = await pool.connect();
    const result = await client.query('SELECT NOW() as time, version() as version');
    client.release();

    console.log('✅ PostgreSQL connected successfully');
    console.log(`📅 Database time: ${result.rows[0].time}`);
    console.log(`📦 PostgreSQL version: ${result.rows[0].version}`);

    isConnected = true;
    return pool;
  } catch (error) {
    console.error('❌ PostgreSQL connection error:', error.message);

    if (error.message.includes('ECONNREFUSED')) {
      console.error('💡 PostgreSQL is not running. Please start PostgreSQL first.');
    } else if (error.message.includes('password authentication failed')) {
      console.error('💡 Password is incorrect. Check your DATABASE_URL.');
    } else if (error.message.includes('database "') && error.message.includes('" does not exist')) {
      console.error('💡 Database does not exist. Create it first.');
    } else if (error.message.includes('timeout')) {
      console.error('💡 Connection timeout. Check if PostgreSQL is running and accessible.');
    }

    throw error;
  }
};

export const getDb = () => {
  return getPool();
};

export const getDatabase = getDb;

export const closeDatabase = async () => {
  if (pool) {
    await pool.end();
    pool = null;
    isConnected = false;
    console.log('✅ PostgreSQL connection closed');
  }
};

export const query = async (text, params) => {
  const pool = getPool();
  try {
    const res = await pool.query(text, params);
    return res;
  } catch (error) {
    console.error('❌ Query error:', error.message);
    console.error('📝 Query:', text.substring(0, 200));
    throw error;
  }
};

export const getOne = async (text, params) => {
  const result = await query(text, params);
  return result.rows[0] || null;
};

export const getAll = async (text, params) => {
  const result = await query(text, params);
  return result.rows || [];
};

export const insert = async (text, params) => {
  const result = await query(text, params);
  return result.rows[0] || null;
};

export const update = async (text, params) => {
  const result = await query(text, params);
  return result.rows[0] || null;
};

export const deleteQuery = async (text, params) => {
  const result = await query(text, params);
  return result;
};

export default {
  initDatabase,
  closeDatabase,
  getPool,
  getDb,
  getDatabase: getDb,
  query,
  getOne,
  getAll,
  insert,
  update,
  deleteQuery,
};
