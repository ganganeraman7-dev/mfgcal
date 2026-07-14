import { env } from 'cloudflare:workers';
import { createClient } from '@supabase/supabase-js';

export function getSupabaseClient(env: { SUPABASE_URL: string; SUPABASE_ANON_KEY: string }) {
  if (!env.SUPABASE_URL || !env.SUPABASE_ANON_KEY) {
    throw new Error('Missing SUPABASE_URL or SUPABASE_ANON_KEY secrets. Set them with: npx wrangler secret put <KEY>');
  }
  return createClient(env.SUPABASE_URL.trim(), env.SUPABASE_ANON_KEY.trim());
}
