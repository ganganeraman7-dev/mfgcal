/**
 * Project Template Validation & Preview — REST API Endpoint
 *
 * Phase 2.5: Supports GET operations for validation and preview.
 * All operations require admin permissions (settings resource).
 * Company-scoped — all queries are isolated by company_id.
 *
 * Endpoints:
 *   GET ?action=validate&template_id=...    → Full template validation with audit
 *   GET ?action=summary&template_id=...     → Lightweight validation summary
 *   GET ?action=score&template_id=...       → Numeric score only
 *   GET ?action=preview&template_id=...     → Full template preview with audit
 *   GET ?action=preview_data&template_id=... → Lightweight preview (no audit)
 *
 * Follows the same pattern as /workspace/api/project-templates.ts
 */
import { env } from 'cloudflare:workers';
export const prerender = false;
import type { APIRoute } from 'astro';
import { isOwnerOrAdmin } from '../../../lib/rbac';
import { getClientIp } from '../../../lib/audit';
import { validateTemplate, getValidationSummary, getValidationScore } from '../../../lib/project/validation-engine';
import { generateTemplatePreview, getPreviewData } from '../../../lib/project/preview-engine';

const json = (data: any, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });

// ─── GET: Validation and Preview operations ───────────────────────────────────

export const GET: APIRoute = async ({ locals, url, request }) => {
  const user = locals.user;
  if (!user) return json({ error: 'Unauthorized' }, 401);
  if (!user.company_id) return json({ error: 'No workspace' }, 403);
  if (!isOwnerOrAdmin(user.access_type || user.role)) {
    return json({ error: 'Forbidden. Admin access required.' }, 403);
  }

  const db = env.DB;
  const companyId = user.company_id;
  const action = url.searchParams.get('action');
  const templateId = url.searchParams.get('template_id');

  if (!action) {
    return json({ error: 'Missing required parameter: action' }, 400);
  }

  if (!templateId) {
    return json({ error: 'Missing required parameter: template_id' }, 400);
  }

  const ip = getClientIp(request);

  // ── Validate Template ─────────────────────────────────────────────────────
  if (action === 'validate') {
    const result = await validateTemplate(
      db,
      companyId,
      templateId,
      user.id,
      user.email,
      ip,
    );

    if (!result.success) {
      return json({ success: false, error: result.error }, 404);
    }

    return json({ success: true, data: result.data });
  }

  // ── Validation Summary (lightweight, no audit) ────────────────────────────
  if (action === 'summary') {
    const result = await getValidationSummary(db, companyId, templateId);

    if (!result.success) {
      return json({ success: false, error: result.error }, 404);
    }

    return json({ success: true, data: result.data });
  }

  // ── Validation Score (number only) ────────────────────────────────────────
  if (action === 'score') {
    const score = await getValidationScore(db, companyId, templateId);

    if (score === null) {
      return json({ success: false, error: 'Template not found.' }, 404);
    }

    return json({ success: true, data: { template_id: templateId, score } });
  }

  // ── Generate Preview (with audit) ─────────────────────────────────────────
  if (action === 'preview') {
    const result = await generateTemplatePreview(
      db,
      companyId,
      templateId,
      user.id,
      user.email,
      ip,
    );

    if (!result.success) {
      return json({ success: false, error: result.error }, 404);
    }

    return json({ success: true, data: result.data });
  }

  // ── Preview Data (lightweight, no audit) ──────────────────────────────────
  if (action === 'preview_data') {
    const result = await getPreviewData(db, companyId, templateId);

    if (!result.success) {
      return json({ success: false, error: result.error }, 404);
    }

    return json({ success: true, data: result.data });
  }

  // ── Unknown action ────────────────────────────────────────────────────────
  return json({
    error: `Unknown action: "${action}". Valid actions: validate, summary, score, preview, preview_data`,
  }, 400);
};
