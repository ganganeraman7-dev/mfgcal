export const prerender = false;

import type { APIRoute } from 'astro';
import { seedDemoData } from '../../lib/demo-seed';

export const POST: APIRoute = async ({ locals, request }) => {
  const db = (locals as any).runtime.env.DB;
  if (!db) return new Response('DB not available', { status: 500 });

  try {
    const result = await seedDemoData(db);
    return new Response(JSON.stringify(result), { headers: { 'Content-Type': 'application/json' } });
  } catch (e: any) {
    return new Response(JSON.stringify({ success: false, message: e.message }), { status: 500, headers: { 'Content-Type': 'application/json' } });
  }
};
