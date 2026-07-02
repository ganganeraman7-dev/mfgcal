import type { APIRoute } from 'astro';
import { getSupabaseClient } from '../../../lib/supabase';

export const prerender = false;

export const GET: APIRoute = async ({ url }) => {
  try {
    const { env } = await import('cloudflare:workers');
    const supabase = getSupabaseClient(env as any);
    const redirectTo = `${url.origin}/workspace/auth/callback/`;

    const { data, error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo,
        scopes: 'openid email profile',
      },
    });

    if (error || !data.url) {
      return new Response(JSON.stringify({ error: error?.message || 'No URL' }), { status: 500 });
    }

    return Response.redirect(data.url, 302);
  } catch (e: any) {
    return new Response(JSON.stringify({ error: e.message }), { status: 500 });
  }
};
