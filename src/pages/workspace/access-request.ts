import { env } from 'cloudflare:workers';
export const prerender = false;
import type { APIRoute } from 'astro';

function generateId(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(21));
  return Array.from(bytes).map(b => b.toString(36)).join('').slice(0, 21);
}

/** POST: Submit access request (checks domain match) */
export const POST: APIRoute = async ({ request, locals }) => {
  const db = env.DB;
  const body = await request.json() as any;
  const email = body.email?.trim()?.toLowerCase();
  const name = body.name?.trim();

  if (!email || !name) return new Response(JSON.stringify({ error: 'Name and email required' }), { status: 400, headers: { 'Content-Type': 'application/json' } });

  const domain = email.split('@')[1];
  if (!domain) return new Response(JSON.stringify({ error: 'Invalid email' }), { status: 400, headers: { 'Content-Type': 'application/json' } });

  // Find company by domain
  const company = await db.prepare("SELECT id, name FROM companies WHERE domain = ?").bind(domain).first<any>();
  if (!company) return new Response(JSON.stringify({ error: 'No workspace found for this domain', matched: false }), { status: 404, headers: { 'Content-Type': 'application/json' } });

  // Check if already a member
  const existing = await db.prepare("SELECT id FROM users WHERE email = ? AND company_id = ?").bind(email, company.id).first();
  if (existing) return new Response(JSON.stringify({ error: 'Already a member' }), { status: 409, headers: { 'Content-Type': 'application/json' } });

  // Check pending request
  const pending = await db.prepare("SELECT id FROM access_requests WHERE email = ? AND company_id = ? AND status = 'pending'").bind(email, company.id).first();
  if (pending) return new Response(JSON.stringify({ error: 'Request already pending' }), { status: 409, headers: { 'Content-Type': 'application/json' } });

  const id = generateId();
  await db.prepare("INSERT INTO access_requests (id, email, name, company_id) VALUES (?, ?, ?, ?)").bind(id, email, name, company.id).run();

  return new Response(JSON.stringify({ success: true, company_name: company.name, message: `Access request sent to ${company.name}. The workspace owner will review your request.` }), { headers: { 'Content-Type': 'application/json' } });
};
