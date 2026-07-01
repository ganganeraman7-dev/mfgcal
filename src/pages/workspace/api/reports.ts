import { env } from 'cloudflare:workers';
export const prerender = false;
import type { APIRoute } from 'astro';
import { REPORT_CATALOG, generateReport, exportToCsv, exportToExcelXml, canAccessReport } from '../../../lib/reporting/engine';

const json = (d: any, s = 200) => new Response(JSON.stringify(d), { status: s, headers: { 'Content-Type': 'application/json' } });

export const GET: APIRoute = async ({ locals }) => {
  const user = locals.user;
  if (!user) return json({error:'Unauthorized'}, 401);
  return json(REPORT_CATALOG.filter(r => canAccessReport(user.role, r.category)));
};

export const POST: APIRoute = async ({ locals, request }) => {
  const user = locals.user;
  if (!user) return json({error:'Unauthorized'}, 401);
  if (!user.company_id) return json({error:'No workspace'}, 403);
  const db = env.DB;
  const body = await request.json() as any;
  try {
    if (!canAccessReport(user.role, body.category || '')) return json({error:'Access denied'}, 403);
    const result = await generateReport(db, body.report_id, { company_id: user.company_id, ...body.filters, user_id: user.id });
    if (body.format === 'csv') {
      const csv = exportToCsv(result);
      return new Response(csv, { headers: { 'Content-Type': 'text/csv', 'Content-Disposition': `attachment; filename="${body.report_id}.csv"` } });
    }
    if (body.format === 'excel') {
      const xml = exportToExcelXml(result);
      return new Response(xml, { headers: { 'Content-Type': 'application/vnd.ms-excel', 'Content-Disposition': `attachment; filename="${body.report_id}.xls"` } });
    }
    return json(result);
  } catch (e: any) { return json({error: e.message}, 500); }
};
