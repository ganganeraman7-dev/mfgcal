/**
 * Project Template Versioning — REST API Endpoint
 *
 * Phase 2.4: Versioning operations for project templates.
 * Supports: Create Version, Publish, Archive, Deprecate, Restore,
 * Get History, Compare Versions, Get Latest Published, Get by Version Number.
 *
 * All operations require admin permissions.
 * Company-scoped — all queries are isolated by company_id.
 *
 * Pattern: Follows project-templates.ts API style with action-based routing.
 */
import { env } from 'cloudflare:workers';
export const prerender = false;
import type { APIRoute } from 'astro';
import { isOwnerOrAdmin } from '../../../lib/rbac';
import { getClientIp } from '../../../lib/audit';
import {
  createNewVersion,
  publishVersion,
  archiveVersion,
  deprecateVersion,
  restoreVersion,
  getVersionHistory,
  getVersionStatusCounts,
  compareVersions,
  getLatestPublishedVersion,
  duplicateVersion,
  getVersion,
  getVersionByNumber,
} from '../../../lib/project/versioning-engine';

const json = (data: any, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });

// ─── GET: Version history, single version, latest published ───────────────────

export const GET: APIRoute = async ({ locals, url }) => {
  const user = locals.user;
  if (!user) return json({ error: 'Unauthorized' }, 401);
  if (!user.company_id) return json({ error: 'No workspace' }, 403);
  if (!isOwnerOrAdmin(user.access_type || user.role)) {
    return json({ error: 'Forbidden. Admin access required.' }, 403);
  }

  const db = env.DB;
  const companyId = user.company_id;

  // Get single version by ID
  const versionId = url.searchParams.get('id');
  if (versionId) {
    const template = await getVersion(db, companyId, versionId);
    if (!template) return json({ error: 'Version not found.' }, 404);
    return json({ success: true, data: template });
  }

  // Get version by family + version number
  const parentId = url.searchParams.get('parent_template_id');
  const versionNum = url.searchParams.get('version_number');
  if (parentId && versionNum) {
    const template = await getVersionByNumber(db, companyId, parentId, parseInt(versionNum, 10));
    if (!template) return json({ error: 'Version not found.' }, 404);
    return json({ success: true, data: template });
  }

  // Get latest published version
  const templateId = url.searchParams.get('template_id');
  if (templateId && url.searchParams.get('latest') === 'true') {
    const result = await getLatestPublishedVersion(db, companyId, templateId);
    if (!result.success) return json(result, 400);
    return json({ success: true, data: result.data });
  }

  // Get version history
  if (templateId && url.searchParams.get('history') === 'true') {
    const result = await getVersionHistory(db, companyId, templateId);
    if (!result.success) return json(result, 400);
    return json({ success: true, data: result.data });
  }

  // Get version status counts
  if (templateId && url.searchParams.get('counts') === 'true') {
    const result = await getVersionStatusCounts(db, companyId, templateId);
    if (!result.success) return json(result, 400);
    return json({ success: true, data: result.data });
  }

  // If just template_id provided with no qualifier, return history
  if (templateId) {
    const result = await getVersionHistory(db, companyId, templateId);
    if (!result.success) return json(result, 400);
    return json({ success: true, data: result.data });
  }

  return json({ error: 'Missing required parameters. Provide id, template_id, or parent_template_id + version_number.' }, 400);
};

// ─── POST: Versioning actions ─────────────────────────────────────────────────

export const POST: APIRoute = async ({ locals, request }) => {
  const user = locals.user;
  if (!user) return json({ error: 'Unauthorized' }, 401);
  if (!user.company_id) return json({ error: 'No workspace' }, 403);
  if (!isOwnerOrAdmin(user.access_type || user.role)) {
    return json({ error: 'Forbidden. Admin access required.' }, 403);
  }

  const db = env.DB;
  const companyId = user.company_id;
  const ip = getClientIp(request);

  let body: any;
  try {
    body = await request.json();
  } catch {
    return json({ error: 'Invalid JSON body.' }, 400);
  }

  const { action } = body;
  if (!action) {
    return json({ error: 'action is required.' }, 400);
  }

  switch (action) {
    case 'create_version': {
      const sourceId = body.source_template_id || body.template_id;
      if (!sourceId) return json({ error: 'source_template_id is required.' }, 400);
      const result = await createNewVersion(db, companyId, {
        source_template_id: sourceId,
        version_notes: body.version_notes || null,
      }, user.id, user.email, ip);
      return json(result, result.success ? 201 : 400);
    }

    case 'publish': {
      const templateId = body.template_id || body.id;
      if (!templateId) return json({ error: 'template_id is required.' }, 400);
      const result = await publishVersion(db, companyId, {
        template_id: templateId,
        version_notes: body.version_notes,
      }, user.id, user.email, ip);
      return json(result, result.success ? 200 : 400);
    }

    case 'archive': {
      const templateId = body.template_id || body.id;
      if (!templateId) return json({ error: 'template_id is required.' }, 400);
      const result = await archiveVersion(db, companyId, {
        template_id: templateId,
      }, user.id, user.email, ip);
      return json(result, result.success ? 200 : 400);
    }

    case 'deprecate': {
      const templateId = body.template_id || body.id;
      if (!templateId) return json({ error: 'template_id is required.' }, 400);
      const result = await deprecateVersion(db, companyId, {
        template_id: templateId,
        version_notes: body.version_notes,
      }, user.id, user.email, ip);
      return json(result, result.success ? 200 : 400);
    }

    case 'restore': {
      const templateId = body.template_id || body.id;
      if (!templateId) return json({ error: 'template_id is required.' }, 400);
      const result = await restoreVersion(db, companyId, {
        template_id: templateId,
      }, user.id, user.email, ip);
      return json(result, result.success ? 200 : 400);
    }

    case 'duplicate': {
      const sourceId = body.source_template_id || body.template_id;
      if (!sourceId) return json({ error: 'source_template_id is required.' }, 400);
      const result = await duplicateVersion(db, companyId, sourceId, body.version_notes || null, user.id, user.email, ip);
      return json(result, result.success ? 201 : 400);
    }

    case 'compare': {
      const versionAId = body.version_a_id;
      const versionBId = body.version_b_id;
      if (!versionAId) return json({ error: 'version_a_id is required.' }, 400);
      if (!versionBId) return json({ error: 'version_b_id is required.' }, 400);
      const result = await compareVersions(db, companyId, versionAId, versionBId, user.id, user.email, ip);
      return json(result, result.success ? 200 : 400);
    }

    default:
      return json({ error: `Unknown action: ${action}` }, 400);
  }
};
