export const prerender = false;

import type { APIRoute } from 'astro';
import { seedDemoData } from '../../lib/demo-seed';

export const POST: APIRoute = async ({ locals }) => {
  const db = (locals as any).runtime.env.DB;
  if (!db) return new Response(JSON.stringify({ success: false, message: 'DB not available' }), { status: 500, headers: { 'Content-Type': 'application/json' } });

  try {
    const result = await seedDemoData(db);
    return new Response(JSON.stringify(result), { headers: { 'Content-Type': 'application/json' } });
  } catch (e: any) {
    return new Response(JSON.stringify({ success: false, message: e.message, stack: e.stack?.slice(0, 500) }), { status: 500, headers: { 'Content-Type': 'application/json' } });
  }
};
