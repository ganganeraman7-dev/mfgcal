import { env } from 'cloudflare:workers';
import type { APIRoute } from 'astro';
import { loadCustomerDashboard, type DatePreset } from '../../../lib/customers/dashboard';

export const GET: APIRoute = async ({ locals, url }) => {
  const user = locals.user;
  if (!user) return new Response(JSON.stringify({ error: 'Unauthorized' }), { status: 401 });

  const customerId = url.searchParams.get('customer_id');
  if (!customerId) return new Response(JSON.stringify({ error: 'customer_id required' }), { status: 400 });

  const preset = (url.searchParams.get('preset') || 'lifetime') as DatePreset;
  const from = url.searchParams.get('from') || undefined;
  const to = url.searchParams.get('to') || undefined;
  const db = env.DB;

  const data = await loadCustomerDashboard(db, user.company_id!, customerId, preset, from, to);
  if (!data) return new Response(JSON.stringify({ error: 'Customer not found' }), { status: 404 });

  return new Response(JSON.stringify(data), { headers: { 'Content-Type': 'application/json' } });
};
