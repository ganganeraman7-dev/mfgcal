import { env } from 'cloudflare:workers';
export const prerender = false;
import type { APIRoute } from 'astro';
import { REPORT_CATALOG, generateReport, exportToCsv, exportToExcelXml, canAccessReport } from '../../../lib/reporting/engine';
import { can, resolveAccessType } from '../../../lib/rbac';

const json = (d: any, s = 200) => new Response(JSON.stringify(d), { status: s, headers: { 'Content-Type': 'application/json' } });

export const GET: APIRoute = async ({ locals }) => {
  const user = locals.user;
  if (!user) return json({ error: 'Unauthorized' }, 401);
  const accessType = resolveAccessType(user);

  // Defense-in-depth: gate at API boundary before any report processing
  if (!can(accessType, 'reports', 'view')) {
    return json({ error: 'Forbidden' }, 403);
  }

  return json(REPORT_CATALOG.filter(r => canAccessReport(accessType, r.category)));
};

export const POST: APIRoute = async ({ locals, request }) => {
  const user = locals.user;
  if (!user) return json({ error: 'Unauthorized' }, 401);
  if (!user.company_id) return json({ error: 'No workspace' }, 403);
  const db = env.DB;
  const accessType = resolveAccessType(user);

  // Defense-in-depth: gate at API boundary before any report processing
  if (!can(accessType, 'reports', 'view')) {
    return json({ error: 'Forbidden' }, 403);
  }

  const body = await request.json() as any;

  try {
    const reportDef = REPORT_CATALOG.find(r => r.id === body.report_id);
    if (!reportDef) return json({ error: `Report "${body.report_id}" not found` }, 404);
    if (!canAccessReport(accessType, reportDef.category)) return json({ error: 'Access denied' }, 403);

    const filters = {
      company_id: user.company_id,
      user_id: user.id,
      ...(body.filters || {}),
    };

    const result = await generateReport(db, body.report_id, filters);

    if (body.format === 'csv') {
      const csv = exportToCsv(result);
      return new Response(csv, { headers: { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': `attachment; filename="${body.report_id}_${new Date().toISOString().slice(0,10)}.csv"` } });
    }
    if (body.format === 'excel') {
      const xml = exportToExcelXml(result);
      return new Response(xml, { headers: { 'Content-Type': 'application/vnd.ms-excel', 'Content-Disposition': `attachment; filename="${body.report_id}.xls"` } });
    }
    return json(result);
  } catch (e: any) {
    return json({ error: e.message }, 500);
  }
};
