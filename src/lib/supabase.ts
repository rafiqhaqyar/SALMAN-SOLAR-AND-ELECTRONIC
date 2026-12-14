import { createClient } from '@supabase/supabase-js';

const rawSupabaseUrl = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const supabaseUrl = (() => {
  const s = String(rawSupabaseUrl || '').trim();
  if (!s) return undefined;
  try {
    return new URL(s).origin;
  } catch {
    return s.replace(/\/+$/, '');
  }
})();
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

/**
 * Public browser-safe Supabase client (uses only anon key, never service role key).
 * Returns null when VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY are not set.
 */
export const supabase =
  supabaseUrl && supabaseAnonKey
    ? createClient(supabaseUrl, supabaseAnonKey, {
        auth: {
          persistSession: true,
          autoRefreshToken: true
        }
      })
    : null;
