/**
 * Project Team Mappings — REST API Endpoint
 *
 * Phase 7.5: Team Management for Project Detail Page
 *
 * GET Endpoints:
 *   ?project_id=<id>                — List team members for a project (JOIN users + departments)
 *   ?project_id=<id>&available=true — Get available users and departments for adding
 *
 * POST Endpoints (action-based):
 *   { action: "add_member", project_id, department_id, primary_owner_id, backup_owner_id? }
 *   { action: "remove_member", id }
 *   { action: "update_member", id, primary_owner_id?, backup_owner_id?, department_id? }
 *
 * All operations scoped by company_id.
 * Requires 'projects' view/edit permission.
 */
import { env } from 'cloudflare:workers';
export const prerender = false;
import type { APIRoute } from 'astro';

const json = (data: any, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });

// ─── GET: List team members or available users/departments ────────────────────

export const GET: APIRoute = async ({ locals, url }) => {
  const user = locals.user;
  if (!user) return json({ error: 'Unauthorized' }, 401);
  if (!user.company_id) return json({ error: 'No workspace' }, 403);

  const can = locals.can;
  if (!can('projects', 'view')) {
    return json({ error: 'Forbidden. Insufficient permissions.' }, 403);
  }

  const db = env.DB;
  const companyId = user.company_id;

  const projectId = url.searchParams.get('project_id');
  if (!projectId) {
    return json({ success: false, error: 'Missing required parameter: project_id' }, 400);
  }

  // Verify project exists and belongs to company
  const projectExists = await db.prepare(
    `SELECT id FROM projects WHERE id = ? AND company_id = ?`
  ).bind(projectId, companyId).first();
  if (!projectExists) {
    return json({ success: false, error: 'Project not found' }, 404);
  }

  // Available users and departments for adding
  if (url.searchParams.get('available') === 'true') {
    const [usersResult, departmentsResult] = await Promise.all([
      db.prepare(
        `SELECT id, name, email, access_type, status, department_id FROM users WHERE company_id = ? AND status = 'active' ORDER BY name`
      ).bind(companyId).all(),
      db.prepare(
        `SELECT id, department_name, department_code FROM departments WHERE company_id = ? AND is_active = 1 ORDER BY department_name`
      ).bind(companyId).all(),
    ]);

    return json({
      success: true,
      data: {
        users: usersResult.results || [],
        departments: departmentsResult.results || [],
      },
    });
  }

  // List team members for the project
  const membersResult = await db.prepare(`
    SELECT
      ptm.id,
      ptm.project_id,
      ptm.department_id,
      ptm.primary_owner_id,
      ptm.backup_owner_id,
      ptm.created_at,
      ptm.updated_at,
      d.department_name AS department_name,
      d.department_code AS department_code,
      pu.name AS primary_owner_name,
      pu.email AS primary_owner_email,
      pu.access_type AS primary_owner_role,
      pu.status AS primary_owner_status,
      bu.name AS backup_owner_name,
      bu.email AS backup_owner_email,
      bu.access_type AS backup_owner_role,
      bu.status AS backup_owner_status
    FROM project_team_mappings ptm
    JOIN departments d ON d.id = ptm.department_id
    JOIN users pu ON pu.id = ptm.primary_owner_id
    LEFT JOIN users bu ON bu.id = ptm.backup_owner_id
    WHERE ptm.project_id = ? AND ptm.company_id = ?
    ORDER BY d.department_name ASC
  `).bind(projectId, companyId).all();

  return json({
    success: true,
    data: {
      members: membersResult.results || [],
      total: membersResult.results?.length || 0,
    },
  });
};

// ─── POST: Team member mutations (add, remove, update) ────────────────────────

export const POST: APIRoute = async ({ locals, request }) => {
  const user = locals.user;
  if (!user) return json({ error: 'Unauthorized' }, 401);
  if (!user.company_id) return json({ error: 'No workspace' }, 403);

  const can = locals.can;
  if (!can('projects', 'edit')) {
    return json({ error: 'Forbidden. Insufficient permissions to edit projects.' }, 403);
  }

  const db = env.DB;
  const companyId = user.company_id;

  let body: any;
  try {
    body = await request.json();
  } catch {
    return json({ success: false, error: 'Invalid JSON body' }, 400);
  }

  const { action } = body;

  // ─── Add Team Member ────────────────────────────────────────────────────
  if (action === 'add_member') {
    const { project_id, department_id, primary_owner_id, backup_owner_id } = body;

    if (!project_id || !department_id || !primary_owner_id) {
      return json({ success: false, error: 'Missing required fields: project_id, department_id, primary_owner_id' }, 400);
    }

    // Verify project belongs to company
    const projectExists = await db.prepare(
      `SELECT id FROM projects WHERE id = ? AND company_id = ?`
    ).bind(project_id, companyId).first();
    if (!projectExists) {
      return json({ success: false, error: 'Project not found' }, 404);
    }

    // Verify department belongs to company
    const deptExists = await db.prepare(
      `SELECT id FROM departments WHERE id = ? AND company_id = ?`
    ).bind(department_id, companyId).first();
    if (!deptExists) {
      return json({ success: false, error: 'Department not found' }, 404);
    }

    // Verify primary owner belongs to company
    const ownerExists = await db.prepare(
      `SELECT id FROM users WHERE id = ? AND company_id = ?`
    ).bind(primary_owner_id, companyId).first();
    if (!ownerExists) {
      return json({ success: false, error: 'Primary owner not found' }, 404);
    }

    // Verify backup owner if provided
    if (backup_owner_id) {
      const backupExists = await db.prepare(
        `SELECT id FROM users WHERE id = ? AND company_id = ?`
      ).bind(backup_owner_id, companyId).first();
      if (!backupExists) {
        return json({ success: false, error: 'Backup owner not found' }, 404);
      }
    }

    // Check for duplicate (project + department)
    const existing = await db.prepare(
      `SELECT id FROM project_team_mappings WHERE project_id = ? AND department_id = ? AND company_id = ?`
    ).bind(project_id, department_id, companyId).first();
    if (existing) {
      return json({ success: false, error: 'This department is already assigned to the project. Use update to change owners.' }, 409);
    }

    // Generate ID
    const id = crypto.randomUUID();
    const now = new Date().toISOString().replace('T', ' ').slice(0, 19);

    await db.prepare(`
      INSERT INTO project_team_mappings (id, company_id, project_id, department_id, primary_owner_id, backup_owner_id, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `).bind(id, companyId, project_id, department_id, primary_owner_id, backup_owner_id || null, now, now).run();

    return json({ success: true, data: { id } }, 201);
  }

  // ─── Remove Team Member ─────────────────────────────────────────────────
  if (action === 'remove_member') {
    const { id } = body;
    if (!id) {
      return json({ success: false, error: 'Missing required field: id' }, 400);
    }

    // Verify mapping exists and belongs to company
    const mapping = await db.prepare(
      `SELECT id FROM project_team_mappings WHERE id = ? AND company_id = ?`
    ).bind(id, companyId).first();
    if (!mapping) {
      return json({ success: false, error: 'Team mapping not found' }, 404);
    }

    await db.prepare(
      `DELETE FROM project_team_mappings WHERE id = ? AND company_id = ?`
    ).bind(id, companyId).run();

    return json({ success: true });
  }

  // ─── Update Team Member ─────────────────────────────────────────────────
  if (action === 'update_member') {
    const { id, primary_owner_id, backup_owner_id, department_id } = body;
    if (!id) {
      return json({ success: false, error: 'Missing required field: id' }, 400);
    }

    // Verify mapping exists and belongs to company
    const mapping = await db.prepare(
      `SELECT id, project_id, department_id FROM project_team_mappings WHERE id = ? AND company_id = ?`
    ).bind(id, companyId).first() as any;
    if (!mapping) {
      return json({ success: false, error: 'Team mapping not found' }, 404);
    }

    const updates: string[] = [];
    const params: any[] = [];

    if (primary_owner_id) {
      // Verify user belongs to company
      const ownerExists = await db.prepare(
        `SELECT id FROM users WHERE id = ? AND company_id = ?`
      ).bind(primary_owner_id, companyId).first();
      if (!ownerExists) {
        return json({ success: false, error: 'Primary owner not found' }, 404);
      }
      updates.push('primary_owner_id = ?');
      params.push(primary_owner_id);
    }

    if (backup_owner_id !== undefined) {
      if (backup_owner_id) {
        const backupExists = await db.prepare(
          `SELECT id FROM users WHERE id = ? AND company_id = ?`
        ).bind(backup_owner_id, companyId).first();
        if (!backupExists) {
          return json({ success: false, error: 'Backup owner not found' }, 404);
        }
        updates.push('backup_owner_id = ?');
        params.push(backup_owner_id);
      } else {
        // Allow clearing backup owner
        updates.push('backup_owner_id = NULL');
      }
    }

    if (department_id) {
      // Verify department belongs to company
      const deptExists = await db.prepare(
        `SELECT id FROM departments WHERE id = ? AND company_id = ?`
      ).bind(department_id, companyId).first();
      if (!deptExists) {
        return json({ success: false, error: 'Department not found' }, 404);
      }
      // Check for duplicate if changing department
      if (department_id !== mapping.department_id) {
        const existing = await db.prepare(
          `SELECT id FROM project_team_mappings WHERE project_id = ? AND department_id = ? AND company_id = ? AND id != ?`
        ).bind(mapping.project_id, department_id, companyId, id).first();
        if (existing) {
          return json({ success: false, error: 'This department is already assigned to the project.' }, 409);
        }
      }
      updates.push('department_id = ?');
      params.push(department_id);
    }

    if (updates.length === 0) {
      return json({ success: false, error: 'No fields to update' }, 400);
    }

    const now = new Date().toISOString().replace('T', ' ').slice(0, 19);
    updates.push('updated_at = ?');
    params.push(now);
    params.push(id);
    params.push(companyId);

    await db.prepare(
      `UPDATE project_team_mappings SET ${updates.join(', ')} WHERE id = ? AND company_id = ?`
    ).bind(...params).run();

    return json({ success: true });
  }

  return json({ success: false, error: `Unknown action: ${action}` }, 400);
};
