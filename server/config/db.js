const { Pool } = require('pg');

let pool = null;
let initPromise = null;
let isInMemory = false;

const SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS users (
  id UUID PRIMARY KEY,
  name TEXT NOT NULL,
  mobile TEXT UNIQUE NOT NULL,
  email TEXT UNIQUE NOT NULL,
  password TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'user',
  is_active BOOLEAN NOT NULL DEFAULT true,
  profile_photo TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS notifications (
  id UUID PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  message TEXT NOT NULL,
  read BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS applications (
  id UUID PRIMARY KEY,
  application_id TEXT UNIQUE NOT NULL,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  personal_details JSONB NOT NULL DEFAULT '{}'::jsonb,
  address_details JSONB NOT NULL DEFAULT '{}'::jsonb,
  pass_category TEXT NOT NULL,
  pass_plan TEXT NOT NULL DEFAULT 'Monthly',
  student_details JSONB NOT NULL DEFAULT '{}'::jsonb,
  employee_details JSONB NOT NULL DEFAULT '{}'::jsonb,
  general_details JSONB NOT NULL DEFAULT '{}'::jsonb,
  travel_details JSONB NOT NULL DEFAULT '{}'::jsonb,
  previous_pass_details JSONB NOT NULL DEFAULT '{}'::jsonb,
  documents JSONB NOT NULL DEFAULT '{}'::jsonb,
  payment JSONB NOT NULL DEFAULT '{"status":"Pending","amount":250}'::jsonb,
  application_status TEXT NOT NULL DEFAULT 'Draft',
  admin_remarks TEXT,
  reviewed_by TEXT,
  reviewed_at TIMESTAMPTZ,
  bus_pass JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
`;

async function connectDB() {
  if (pool) return pool;
  if (initPromise) return initPromise;

  initPromise = (async () => {
    const dbUrl = process.env.DATABASE_URL || process.env.SUPABASE_DB_URL;

    if (dbUrl) {
      const isLocal = /localhost|127\.0\.0\.1/i.test(dbUrl);
      const pgPool = new Pool({
        connectionString: dbUrl,
        ssl: isLocal ? false : { rejectUnauthorized: false },
        max: 10,
        idleTimeoutMillis: 30000,
        connectionTimeoutMillis: 10000
      });

      // Verify connectivity
      const client = await pgPool.connect();
      try {
        await client.query(SCHEMA_SQL);
      } finally {
        client.release();
      }

      pool = pgPool;
      isInMemory = false;
      console.log('✅ Connected to Supabase / PostgreSQL');
      return pool;
    }

    if (process.env.NODE_ENV === 'production') {
      throw new Error('DATABASE_URL environment variable is required in production');
    }

    // Local development fallback when DATABASE_URL is not configured yet
    console.warn('⚠️ DATABASE_URL not set in server/.env. Starting in-memory PostgreSQL (pg-mem) for local dev...');
    const { newDb } = require('pg-mem');
    const mem = newDb();
    mem.public.none(SCHEMA_SQL);
    const { Pool: MemPool } = mem.adapters.createPg();
    pool = new MemPool();
    isInMemory = true;
    console.log('✅ Local in-memory PostgreSQL ready (configure DATABASE_URL in .env to persist to Supabase)');
    return pool;
  })();

  try {
    return await initPromise;
  } catch (err) {
    initPromise = null;
    throw err;
  }
}

async function query(text, params = []) {
  const activePool = await connectDB();
  return activePool.query(text, params);
}

async function closeDB() {
  if (pool && !isInMemory && typeof pool.end === 'function') {
    await pool.end();
  }
  pool = null;
  initPromise = null;
}

module.exports = connectDB;
module.exports.query = query;
module.exports.closeDB = closeDB;
