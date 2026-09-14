/**
 * Activity Format / Sample Documents — REST API Endpoint
 * ======================================================
 *
 * Dedicated endpoint for Activity Format/Sample operations. Deliberately NOT
 * overloaded onto the generic /workspace/api/project-documents endpoint so that
 * format resolution + download never expose raw document-by-id access.
 *
 * All operations are company-scoped from the authenticated session
 * (locals.user.company_id). No company_id / user_id / document_id from the
 * browser is trusted as an authorization decision.
 *
 * ─── GET ──────────────────────────────────────────────────────────────────────
 *   ?action=effective&task_id=<id>       — resolve effective format for a project activity
 *   ?action=download&task_id=<id>        — stream the effective format (auth: activity access)
 *
 * ─── POST (multipart or JSON) ───────────────────────────────────────────────────
 *   TEMPLATE (multipart, requires template-management authority):
 *     action=attach_template   fields: template_id, milestone_id, file, [label]
 *     action=replace_template  fields: template_id, milestone_id, file, [label]
 *   TEMPLATE (JSON):
 *     action=remove_template   body:  { template_id, milestone_id }
 *
 *   PROJECT OVERRIDE (multipart, requires project-level authority):
 *     action=attach_project    fields: task_id, file, [label]
 *     action=replace_project   fields: task_id, file, [label]
 *   PROJECT OVERRIDE (JSON):
 *     action=remove_project    body:  { task_id }
 */
import { env } from 'cloudflare:workers';
export const prerender = false;
import type { APIRoute } from 'astro';
import {
  resolveEffectiveActivityFormat,
  streamActivityFormat,
  getTemplateMilestoneFormat,
  streamTemplateMilestoneFormat,
  canManageTemplateFormat,
  attachTemplateActivityFormat,
  replaceTemplateActivityFormat,
  removeTemplateActivityFormat,
  attachProjectActivityFormat,
  replaceProjectActivityFormat,
  removeProjectActivityFormat,
} from '../../../lib/project-instance/activity-format-service';
import { authorizeActivityExecution } from '../../../lib/project-instance/activity-authorization';

const json = (data: any, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json' } });

const htmlError = (msg: string, status: number) =>
  new Response(`<!doctype html><meta charset="utf-8"><title>Error</title><p>${msg}</p>`, {
    status,
    headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' },
  });

function clientIp(request: Request): string {
  return request.headers.get('cf-connecting-ip') || 'unknown';
}

// ─── GET: effective format + download ──────────────────────────────────────────

export const GET: APIRoute = async ({ locals, url, request }) => {
  const user = locals.user;
  if (!user) return json({ error: 'Unauthorized' }, 401);
  if (!user.company_id) return json({ error: 'No workspace' }, 403);

  const db = env.DB;
  const storage = env.STORAGE;
  const action = url.searchParams.get('action') || 'effective';
  const taskId = url.searchParams.get('task_id');

  try {
    if (action === 'download') {
      if (!taskId) return htmlError('No activity was specified.', 400);
      const result = await streamActivityFormat(db, storage, user, taskId, clientIp(request));
      if ('error' in result) return htmlError(result.error, result.status);
      return new Response(result.stream as any, {
        status: 200,
        headers: {
          'Content-Type': result.mimeType || 'application/octet-stream',
          'Content-Disposition': `attachment; filename="${encodeURIComponent(result.fileName)}"`,
          'Cache-Control': 'no-store',
        },
      });
    }

    // template_download: stream the template activity's format (template managers only).
    if (action === 'template_download') {
      const templateId = url.searchParams.get('template_id');
      const milestoneId = url.searchParams.get('milestone_id');
      if (!templateId || !milestoneId) return htmlError('Template and activity are required.', 400);
      const result = await streamTemplateMilestoneFormat(db, storage, user, templateId, milestoneId, clientIp(request));
      if ('error' in result) return htmlError(result.error, result.status);
      return new Response(result.stream as any, {
        status: 200,
        headers: {
          'Content-Type': result.mimeType || 'application/octet-stream',
          'Content-Disposition': `attachment; filename="${encodeURIComponent(result.fileName)}"`,
          'Cache-Control': 'no-store',
        },
      });
    }

    // template_format: read the format currently attached to a template milestone.
    if (action === 'template_format') {
      if (!canManageTemplateFormat(user)) return json({ error: 'Forbidden.' }, 403);
      const templateId = url.searchParams.get('template_id');
      const milestoneId = url.searchParams.get('milestone_id');
      if (!templateId || !milestoneId) return json({ error: 'template_id and milestone_id required' }, 400);
      const fmt = await getTemplateMilestoneFormat(db, user.company_id, templateId, milestoneId);
      return json({ success: true, data: fmt });
    }

    // effective (default): resolve + require activity view authorization
    if (!taskId) return json({ error: 'task_id required' }, 400);
    const auth = await authorizeActivityExecution(db, user, taskId);
    if (auth === null) return json({ error: 'Activity not found' }, 404);
    if (!auth.authorized) return json({ error: 'Forbidden.' }, 403);

    const eff = await resolveEffectiveActivityFormat(db, user.company_id, taskId);
    return json({ success: true, data: eff });
  } catch (e: any) {
    console.error('[activity-formats.get]', e?.message, e?.stack);
    return json({ error: 'Unable to load the activity format. Please try again.' }, 500);
  }
};

// ─── POST: attach / replace / remove (template + project) ───────────────────────

export const POST: APIRoute = async ({ locals, request }) => {
  const user = locals.user;
  if (!user) return json({ error: 'Unauthorized' }, 401);
  if (!user.company_id) return json({ error: 'No workspace' }, 403);

  const db = env.DB;
  const storage = env.STORAGE;
  const ip = clientIp(request);
  const contentType = request.headers.get('content-type') || '';

  try {
    // ── Multipart: upload-based operations ──
    if (contentType.includes('multipart/form-data')) {
      const form = await request.formData();
      const action = String(form.get('action') || '');
      const file = form.get('file') as File | null;
      const label = (form.get('label') as string) || undefined;

      if (!file) return json({ error: 'File required' }, 400);

      switch (action) {
        case 'attach_template':
        case 'replace_template': {
          const template_id = String(form.get('template_id') || '');
          const milestone_id = String(form.get('milestone_id') || '');
          if (!template_id || !milestone_id) return json({ error: 'template_id and milestone_id required' }, 400);
          const fn = action === 'attach_template' ? attachTemplateActivityFormat : replaceTemplateActivityFormat;
          const r = await fn(db, storage, user, { template_id, milestone_id, file, label }, ip);
          return r.success ? json({ success: true, data: (r as any).data }, 201) : json({ error: r.error }, r.status || 400);
        }
        case 'attach_project':
        case 'replace_project': {
          const task_id = String(form.get('task_id') || '');
          if (!task_id) return json({ error: 'task_id required' }, 400);
          const fn = action === 'attach_project' ? attachProjectActivityFormat : replaceProjectActivityFormat;
          const r = await fn(db, storage, user, { task_id, file, label }, ip);
          return r.success ? json({ success: true, data: (r as any).data }, 201) : json({ error: r.error }, r.status || 400);
        }
        default:
          return json({ error: `Unknown multipart action: ${action}` }, 400);
      }
    }

    // ── JSON: removal operations ──
    const body = (await request.json()) as any;
    const action = body.action;

    switch (action) {
      case 'remove_template': {
        if (!body.template_id || !body.milestone_id) return json({ error: 'template_id and milestone_id required' }, 400);
        const r = await removeTemplateActivityFormat(db, storage, user, { template_id: body.template_id, milestone_id: body.milestone_id }, ip);
        return r.success ? json({ success: true }) : json({ error: r.error }, r.status || 400);
      }
      case 'remove_project': {
        if (!body.task_id) return json({ error: 'task_id required' }, 400);
        const r = await removeProjectActivityFormat(db, storage, user, { task_id: body.task_id }, ip);
        return r.success ? json({ success: true }) : json({ error: r.error }, r.status || 400);
      }
      default:
        return json({ error: `Unknown action: ${action}` }, 400);
    }
  } catch (e: any) {
    console.error('[activity-formats.post]', e?.message, e?.stack);
    return json({ error: 'The operation could not be completed. Please try again.' }, 500);
  }
};
