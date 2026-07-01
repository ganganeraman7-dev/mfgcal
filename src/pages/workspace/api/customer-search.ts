import { env } from 'cloudflare:workers';
import type { APIRoute } from 'astro';

export const GET: APIRoute = async ({ locals, url }) => {
  const user = locals.user;
  if (!user) return new Response(JSON.stringify({ error: 'Unauthorized' }), { status: 401 });

  const q = (url.searchParams.get('q') || '').trim();
  const exclude = url.searchParams.get('exclude') || '';
  const db = env.DB;

  let sql = 'SELECT id, company_name FROM customers WHERE company_id = ?';
  const params: any[] = [user.company_id];

  if (q) {
    sql += ' AND company_name LIKE ?';
    params.push(`%${q}%`);
  }

  if (exclude) {
    const ids = exclude.split(',').filter(Boolean);
    if (ids.length) {
      sql += ` AND id NOT IN (${ids.map(() => '?').join(',')})`;
      params.push(...ids);
    }
  }

  sql += ' ORDER BY company_name ASC LIMIT 20';

  const res = await db.prepare(sql).bind(...params).all<any>();
  return new Response(JSON.stringify(res.results || []), { headers: { 'Content-Type': 'application/json' } });
};
