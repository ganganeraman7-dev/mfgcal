import { env } from 'cloudflare:workers';
export const prerender = false;

import type { APIRoute } from 'astro';
import { seedDemoData } from '../../lib/demo-seed';
import { isSuperAdmin } from '../../lib/rbac';

export const POST: APIRoute = async ({ locals }) => {
  const user = (locals as any).user;
  if (!user) return new Response(JSON.stringify({ success: false, message: 'Unauthorized' }), { status: 401, headers: { 'Content-Type': 'application/json' } });

  if (!isSuperAdmin(user.role)) {
    return new Response(JSON.stringify({ success: false, message: 'Forbidden — super admin only' }), { status: 403, headers: { 'Content-Type': 'application/json' } });
  }

  const db = (locals as any).runtime.env.DB;
  if (!db) return new Response(JSON.stringify({ success: false, message: 'DB not available' }), { status: 500, headers: { 'Content-Type': 'application/json' } });

  try {
    const result = await seedDemoData(db);
    return new Response(JSON.stringify(result), { headers: { 'Content-Type': 'application/json' } });
  } catch (e: any) {
    console.error('[seed-demo] Error:', e.message, e.stack?.slice(0, 500));
    const userMessage = e.message?.includes('D1_') ? 'Database operation failed. Please try again or contact support.' : (e.message || 'An unexpected error occurred');
    return new Response(JSON.stringify({ success: false, message: userMessage }), { status: 500, headers: { 'Content-Type': 'application/json' } });
  }
};
