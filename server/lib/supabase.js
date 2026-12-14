import pg from 'pg';
import { createClient } from '@supabase/supabase-js';

const { Pool } = pg;

function normalizeSupabaseUrl(raw) {
  const s = String(raw || '').trim();
  if (!s) return '';
  try {
    return new URL(s).origin;
  } catch {
    return s.replace(/\/+$/, '');
  }
}

const databaseUrl = String(process.env.DATABASE_URL || '').trim();
const supabaseUrl = normalizeSupabaseUrl(process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL);
const supabaseAnonKey = String(process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY || '').trim();
const supabaseServiceRoleKey = String(process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();

const isLocalPg =
  databaseUrl.includes('127.0.0.1') ||
  databaseUrl.includes('localhost') ||
  process.env.PGSSLMODE === 'disable';

export const pool = databaseUrl
  ? new Pool({
      connectionString: databaseUrl,
      ssl: isLocalPg ? false : { rejectUnauthorized: false },
      max: Number(process.env.PG_POOL_MAX || 10),
      idleTimeoutMillis: 30000,
      connectionTimeoutMillis: 10000
    })
  : null;

if (pool) {
  pool.on('error', (err) => {
    console.error('Unexpected PostgreSQL pool error:', err.message);
  });
}

export const supabaseAuth =
  supabaseUrl && supabaseAnonKey
    ? createClient(supabaseUrl, supabaseAnonKey, {
        auth: {
          autoRefreshToken: false,
          persistSession: false
        }
      })
    : null;

export const supabaseAdmin =
  supabaseUrl && supabaseServiceRoleKey
    ? createClient(supabaseUrl, supabaseServiceRoleKey, {
        auth: {
          autoRefreshToken: false,
          persistSession: false
        }
      })
    : null;

export function assertDbConfigured() {
  if (!pool) {
    throw new Error(
      'DATABASE_URL is not configured. Set your Supabase PostgreSQL connection string in .env.'
    );
  }
}

export function assertSupabaseAuthConfigured() {
  if (!supabaseAuth || !supabaseAdmin) {
    throw new Error(
      'Supabase Auth credentials are missing. Set SUPABASE_URL, SUPABASE_ANON_KEY, and SUPABASE_SERVICE_ROLE_KEY in .env.'
    );
  }
}

export async function query(text, params = []) {
  assertDbConfigured();
  return pool.query(text, params);
}

export async function withTransaction(fn) {
  assertDbConfigured();
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    try {
      await client.query('ROLLBACK');
    } catch {
      // ignore rollback errors
    }
    throw err;
  } finally {
    client.release();
  }
}
