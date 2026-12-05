import { createClient } from '@supabase/supabase-js';

const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_ANON_KEY = process.env.SUPABASE_ANON_KEY;
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

export function isSupabaseConfigured() {
  return Boolean(SUPABASE_URL && SUPABASE_ANON_KEY);
}

/**
 * Anonymous client used solely for verifying JWTs via auth.getUser(token).
 */
export function getAnonClient() {
  if (!isSupabaseConfigured()) {
    throw new Error('Supabase is not configured (missing SUPABASE_URL or SUPABASE_ANON_KEY)');
  }
  return createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

/**
 * User-scoped Supabase client that passes the student's verified JWT
 * so PostgreSQL Row Level Security (RLS) policies are strictly enforced.
 */
export function createUserClient(accessToken) {
  if (!isSupabaseConfigured()) {
    throw new Error('Supabase is not configured (missing SUPABASE_URL or SUPABASE_ANON_KEY)');
  }
  return createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    global: {
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    },
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

/**
 * Service-role client for explicitly trusted administrative operations only.
 * Never expose this key to the browser.
 */
export function getAdminClient() {
  if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) {
    throw new Error('Supabase service-role key is not configured');
  }
  return createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

export async function verifyAccessToken(accessToken) {
  const client = getAnonClient();
  const { data, error } = await client.auth.getUser(accessToken);
  if (error || !data?.user) {
    return null;
  }
  return data.user;
}
