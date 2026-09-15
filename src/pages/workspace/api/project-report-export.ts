/**
 * Project Report Export — REST API Endpoint
 *
 * Single endpoint for generating and downloading project Excel reports.
 * Called by the "Download Project Report" button in the project header.
 *
 * Endpoints:
 *   GET ?project_id=<id>  — Generate and download a professionally styled
 *                           SpreadsheetML management review workbook. Served as .xml
 *                           (the correct extension for SpreadsheetML content) so Excel
 *                           opens it natively without a format/extension mismatch warning.
 *   (Content-Type and filename are provided by the service layer.)
 *
 * Security:
 *   - Session authentication required
 *   - User must have 'exports' 'download' permission
 *   - Project must belong to user's company_id
 *   - Financial data gated by canViewFinancials()
 *   - No SELECT * — explicit field selection in service layer
 *   - Never trusts browser-supplied projectId without server verification
 */
import { env } from 'cloudflare:workers';
export const prerender = false;
import type { APIRoute } from 'astro';
import { generateProjectReport } from '../../../lib/project-instance/project-report-export-service';

// ─── GET: Generate and download project report ────────────────────────────────

export const GET: APIRoute = async ({ locals, url }) => {
  // 1. Authenticate session
  const user = locals.user;
  if (!user) {
    return new Response(JSON.stringify({ error: 'Unauthorized' }), {
      status: 401,
      headers: { 'Content-Type': 'application/json' },
    });
  }
  if (!user.company_id) {
    return new Response(JSON.stringify({ error: 'No workspace' }), {
      status: 403,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  // 2. Validate project_id parameter
  const projectId = url.searchParams.get('project_id');
  if (!projectId) {
    return new Response(JSON.stringify({ error: 'Missing required parameter: project_id' }), {
      status: 400,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  // 3. Generate report (service handles all authorization internally)
  const db = env.DB;
  try {
    const result = await generateProjectReport(db, user, { projectId });

    if (!result.success) {
      const status = result.error?.includes('Forbidden') ? 403
        : result.error?.includes('not found') ? 404
        : 500;
      return new Response(JSON.stringify({ error: result.error }), {
        status,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    // 4. Return the .xlsx binary as a downloadable file
    const { buffer, filename, contentType } = result.data!;
    return new Response(buffer, {
      status: 200,
      headers: {
        'Content-Type': contentType,
        'Content-Disposition': `attachment; filename="${filename}"`,
        'Cache-Control': 'no-store, no-cache, must-revalidate',
        'X-Content-Type-Options': 'nosniff',
      },
    });
  } catch (e: any) {
    console.error('[ProjectReportExport] Error:', e?.message || e);
    return new Response(JSON.stringify({ error: 'Export failed: ' + (e?.message || 'Internal error') }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' },
    });
  }
};
