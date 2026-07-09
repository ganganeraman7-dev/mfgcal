import { env } from 'cloudflare:workers';
export const prerender = false;
import type { APIRoute } from 'astro';
import { calculateTimeline, recalculateFromOverride } from '../../../lib/workflow/timeline';
import type { TemplateStep } from '../../../lib/workflow/timeline';

const json = (d: any, s = 200) => new Response(JSON.stringify(d), { status: s, headers: { 'Content-Type': 'application/json' } });

export const POST: APIRoute = async ({ locals, request }) => {
  const user = locals.user;
  if (!user) return json({ error: 'Unauthorized' }, 401);
  const db = env.DB;
  const body = await request.json() as any;
  const { action } = body;

  if (action === 'calculate') {
    const { template_id, submission_date, project_id } = body;
    if (!template_id || !submission_date) return json({ error: 'template_id and submission_date required' }, 400);

    // Get template steps (process only — no user assignments)
    const rows = await db.prepare(
      `SELECT department_id, department_name, sequence, duration_days, is_parallel, parallel_group
       FROM workflow_template_steps WHERE template_id = ? ORDER BY sequence`
    ).bind(template_id).all<any>();
    if (!rows.results.length) return json({ error: 'Template has no steps' }, 404);

    // Load owners from project_team_mappings
    let teamMap: Record<string, { user_id: string; user_name: string; backup_id: string | null; backup_name: string | null }> = {};
    let resolvedProjectId = project_id || null;

    // If no project specified, try to find the default/only project for this company
    if (!resolvedProjectId) {
      try {
        const defaultProject = await db.prepare(
          `SELECT id FROM projects WHERE company_id = ? LIMIT 1`
        ).bind(user.company_id).first<{ id: string }>();
        if (defaultProject) resolvedProjectId = defaultProject.id;
      } catch {}
    }

    if (resolvedProjectId) {
      try {
        const team = await db.prepare(
          `SELECT ptm.department_id, ptm.primary_owner_id, u1.name as primary_name,
                  ptm.backup_owner_id, u2.name as backup_name
           FROM project_team_mappings ptm
           JOIN users u1 ON ptm.primary_owner_id = u1.id
           LEFT JOIN users u2 ON ptm.backup_owner_id = u2.id
           WHERE ptm.project_id = ? AND ptm.company_id = ?`
        ).bind(resolvedProjectId, user.company_id).all<any>();
        for (const m of team.results || []) {
          teamMap[m.department_id] = {
            user_id: m.primary_owner_id, user_name: m.primary_name,
            backup_id: m.backup_owner_id || null, backup_name: m.backup_name || null,
          };
        }
      } catch {}
    }

    const steps: TemplateStep[] = rows.results.map((r: any) => ({
      department_id: r.department_id, department_name: r.department_name,
      sequence: r.sequence, duration_days: r.duration_days || 1,
      is_parallel: r.is_parallel === 1, parallel_group: r.parallel_group,
    }));
    const timeline = calculateTimeline(steps, submission_date);

    // Resolve correct department IDs from the departments table (template may have stale IDs)
    const { results: deptRows } = await db.prepare(
      `SELECT id, department_name FROM departments WHERE company_id = ?`
    ).bind(user.company_id).all<{ id: string; department_name: string }>();
    const deptNameToId: Record<string, string> = {};
    for (const d of deptRows || []) {
      deptNameToId[d.department_name] = d.id;
    }

    // Resolve owners from project_team_mappings
    const enriched = timeline.map((step) => {
      const resolvedDeptId = deptNameToId[step.department_name] || step.department_id;
      const ptm = teamMap[resolvedDeptId] || teamMap[step.department_id];
      return {
        ...step,
        department_id: resolvedDeptId,
        owner_id: ptm?.user_id || null,
        owner_name: ptm?.user_name || null,
        backup_owner_id: ptm?.backup_id || null,
        backup_owner_name: ptm?.backup_name || null,
      };
    });

    return json({ timeline: enriched });
  }

  if (action === 'calculate_from_project') {
    const { project_id: projId, submission_date } = body;
    if (!projId || !submission_date) return json({ error: 'project_id and submission_date required' }, 400);

    // Load team from project_team_mappings
    const { results: teamRows } = await db.prepare(
      `SELECT ptm.department_id, d.department_name, d.department_code, ptm.primary_owner_id, u.name as owner_name
       FROM project_team_mappings ptm
       JOIN departments d ON ptm.department_id = d.id
       JOIN users u ON ptm.primary_owner_id = u.id
       WHERE ptm.project_id = ? AND ptm.company_id = ?
       ORDER BY d.department_name`
    ).bind(projId, user.company_id).all<any>();

    if (!teamRows || teamRows.length === 0) {
      return json({ error: 'No team mapping found for this project. Please configure the Team in the Project\'s Team tab.' }, 400);
    }

    // Use the first/default template for date calculation (duration_days per department)
    const defaultTemplate = await db.prepare(
      `SELECT id FROM workflow_templates WHERE company_id = ? AND is_active = 1 ORDER BY is_default DESC, name LIMIT 1`
    ).bind(user.company_id).first<{ id: string }>();

    // Build timeline steps from template if available, otherwise use 1-day defaults
    let deptDurations: Record<string, { sequence: number; duration_days: number; is_parallel: boolean; parallel_group: number | null }> = {};
    if (defaultTemplate) {
      const { results: templateSteps } = await db.prepare(
        `SELECT department_id, department_name, sequence, duration_days, is_parallel, parallel_group
         FROM workflow_template_steps WHERE template_id = ? ORDER BY sequence`
      ).bind(defaultTemplate.id).all<any>();
      for (const s of templateSteps || []) {
        deptDurations[s.department_id] = { sequence: s.sequence, duration_days: s.duration_days || 1, is_parallel: s.is_parallel === 1, parallel_group: s.parallel_group };
        // Also map by name for fallback matching
        deptDurations[s.department_name] = { sequence: s.sequence, duration_days: s.duration_days || 1, is_parallel: s.is_parallel === 1, parallel_group: s.parallel_group };
      }
    }

    // Define department ordering
    const DEPT_ORDER = ['Business Development', 'Product Development', 'Manufacturing Engineering', 'Tool Engineering', 'Material', 'Sourcing', 'Customer Pricing', 'Management'];
    const PARALLEL_DEPTS = new Set(['Manufacturing Engineering', 'Tool Engineering', 'Material', 'Sourcing']);

    // Build steps
    const steps: TemplateStep[] = teamRows.map((row: any, idx: number) => {
      const tmpl = deptDurations[row.department_id] || deptDurations[row.department_name];
      const isParallel = PARALLEL_DEPTS.has(row.department_name);
      return {
        department_id: row.department_id,
        department_name: row.department_name,
        sequence: tmpl?.sequence ?? (DEPT_ORDER.indexOf(row.department_name) + 1) || (idx + 1),
        duration_days: tmpl?.duration_days ?? 1,
        is_parallel: tmpl?.is_parallel ?? isParallel,
        parallel_group: tmpl?.parallel_group ?? (isParallel ? 1 : null),
      };
    });

    // Sort by sequence
    steps.sort((a, b) => a.sequence - b.sequence);

    // Calculate dates
    const timeline = calculateTimeline(steps, submission_date);

    // Enrich with owners
    const enriched = timeline.map((step) => {
      const teamRow = teamRows.find((t: any) => t.department_id === step.department_id);
      return {
        ...step,
        owner_id: teamRow?.primary_owner_id || null,
        owner_name: teamRow?.owner_name || null,
      };
    });

    return json({ timeline: enriched });
  }

  if (action === 'recalculate') {
    const { steps, changed_index, new_date } = body;
    if (!steps || changed_index == null || !new_date) return json({ error: 'steps, changed_index, new_date required' }, 400);
    const result = recalculateFromOverride(steps, changed_index, new_date);
    return json({ timeline: result });
  }

  if (action === 'get_team') {
    const { project_id } = body;
    if (!project_id) return json({ error: 'project_id required' }, 400);
    try {
      const res = await db.prepare(
        `SELECT ptm.department_id, d.department_name, ptm.primary_owner_id, u1.name as primary_name,
                ptm.backup_owner_id, u2.name as backup_name
         FROM project_team_mappings ptm
         JOIN departments d ON ptm.department_id = d.id
         JOIN users u1 ON ptm.primary_owner_id = u1.id
         LEFT JOIN users u2 ON ptm.backup_owner_id = u2.id
         WHERE ptm.project_id = ? AND ptm.company_id = ?`
      ).bind(project_id, user.company_id).all<any>();
      return json({ team: res.results || [] });
    } catch { return json({ team: [] }); }
  }

  if (action === 'get_users') {
    try {
      const res = await db.prepare(
        `SELECT id, name FROM users WHERE company_id = ? AND status = 'active' ORDER BY name`
      ).bind(user.company_id).all<any>();
      return json({ users: res.results || [] });
    } catch { return json({ users: [] }); }
  }

  if (action === 'get_department_users') {
    const { department_id, project_id: projId } = body;
    if (!department_id) return json({ error: 'department_id required' }, 400);

    // First try: get users from project_team_mappings for this department
    if (projId) {
      try {
        const ptmRes = await db.prepare(
          `SELECT ptm.primary_owner_id as id, u.name,
           (SELECT COUNT(*) FROM rfq_department_tasks rdt WHERE rdt.assigned_to = u.id AND rdt.status IN ('assigned','in_progress')) as active_rfqs
           FROM project_team_mappings ptm
           JOIN users u ON ptm.primary_owner_id = u.id
           WHERE ptm.department_id = ? AND ptm.project_id = ? AND ptm.company_id = ?
           UNION
           SELECT ptm.backup_owner_id as id, u.name,
           (SELECT COUNT(*) FROM rfq_department_tasks rdt WHERE rdt.assigned_to = u.id AND rdt.status IN ('assigned','in_progress')) as active_rfqs
           FROM project_team_mappings ptm
           JOIN users u ON ptm.backup_owner_id = u.id
           WHERE ptm.department_id = ? AND ptm.project_id = ? AND ptm.company_id = ? AND ptm.backup_owner_id IS NOT NULL`
        ).bind(department_id, projId, user.company_id, department_id, projId, user.company_id).all<any>();
        if (ptmRes.results && ptmRes.results.length > 0) {
          return json({ users: ptmRes.results });
        }
      } catch {}
    }

    // Fallback: get all active users in the company (since users.department is a text field and unreliable)
    try {
      const res = await db.prepare(
        `SELECT u.id, u.name,
         (SELECT COUNT(*) FROM rfq_department_tasks rdt WHERE rdt.assigned_to = u.id AND rdt.status IN ('assigned','in_progress')) as active_rfqs
         FROM users u WHERE u.company_id = ? AND u.status = 'active' ORDER BY u.name`
      ).bind(user.company_id).all<any>();
      return json({ users: res.results || [] });
    } catch { return json({ users: [] }); }
  }

  if (action === 'override_owner') {
    const { rfq_id, department_id, original_owner_id, new_owner_id, reason } = body;
    if (!rfq_id || !department_id || !new_owner_id) return json({ error: 'rfq_id, department_id, new_owner_id required' }, 400);
    try {
      const id = crypto.randomUUID();
      await db.prepare(
        `INSERT INTO rfq_owner_overrides (id, rfq_id, department_id, original_owner_id, new_owner_id, changed_by, reason) VALUES (?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(rfq_id, department_id) DO UPDATE SET original_owner_id=excluded.original_owner_id, new_owner_id=excluded.new_owner_id, changed_by=excluded.changed_by, reason=excluded.reason, changed_at=datetime('now')`
      ).bind(id, rfq_id, department_id, original_owner_id || null, new_owner_id, user.id, reason || null).run();
    } catch {}
    try {
      await db.prepare(
        `INSERT INTO activity (id, user_id, type, entity_type, entity_id, description, metadata) VALUES (?, ?, 'owner_changed', 'rfq', ?, ?, ?)`
      ).bind(crypto.randomUUID(), user.id, rfq_id, `Owner changed for department ${department_id}`, JSON.stringify({ department_id, original_owner_id, new_owner_id, reason })).run();
    } catch {}
    return json({ success: true });
  }

  return json({ error: 'Invalid action' }, 400);
};
