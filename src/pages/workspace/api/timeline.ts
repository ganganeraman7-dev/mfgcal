import { env } from 'cloudflare:workers';
export const prerender = false;
import type { APIRoute } from 'astro';
import { calculateTimeline, calculateTimelineWithValidation, recalculateFromOverride } from '../../../lib/workflow/timeline';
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
    const { project_id: projId, submission_date, rfq_received_date } = body;
    if (!projId || !submission_date) return json({ error: 'project_id and submission_date required' }, 400);

    // 1. Load active workflow template (single source of truth for workflow structure)
    const defaultTemplate = await db.prepare(
      `SELECT id FROM workflow_templates WHERE company_id = ? AND is_active = 1 ORDER BY is_default DESC, name LIMIT 1`
    ).bind(user.company_id).first<{ id: string }>();
    if (!defaultTemplate) {
      return json({ error: 'No active workflow template found. Please create one in Settings → Workflow Templates.' }, 400);
    }

    // 2. Load ALL workflow_template_steps ordered by sequence — this is the source of truth
    //    Do NOT collapse repeated departments. Every template step becomes a planning step.
    const { results: templateSteps } = await db.prepare(
      `SELECT department_id, department_name, sequence, duration_days, is_parallel, parallel_group, screen_key
       FROM workflow_template_steps WHERE template_id = ? ORDER BY sequence`
    ).bind(defaultTemplate.id).all<any>();
    if (!templateSteps || templateSteps.length === 0) {
      return json({ error: 'Workflow template has no steps configured.' }, 400);
    }

    // 3. Load project_team_mappings separately — used ONLY for owner resolution
    const ownerMap: Record<string, { owner_id: string; owner_name: string }> = {};
    const ownerByName: Record<string, { owner_id: string; owner_name: string }> = {};
    try {
      const { results: teamRows } = await db.prepare(
        `SELECT ptm.department_id, d.department_name, ptm.primary_owner_id, u.name as owner_name
         FROM project_team_mappings ptm
         JOIN departments d ON ptm.department_id = d.id
         JOIN users u ON ptm.primary_owner_id = u.id
         WHERE ptm.project_id = ? AND ptm.company_id = ?`
      ).bind(projId, user.company_id).all<any>();
      for (const row of teamRows || []) {
        ownerMap[row.department_id] = { owner_id: row.primary_owner_id, owner_name: row.owner_name };
        // Also index by department name (lowercase) for fallback matching
        if (row.department_name) {
          ownerByName[row.department_name.toLowerCase()] = { owner_id: row.primary_owner_id, owner_name: row.owner_name };
        }
      }
    } catch {}

    if (Object.keys(ownerMap).length === 0) {
      return json({ error: 'No team mapping found for this project. Please configure the Team in the Project\'s Team tab.' }, 400);
    }

    // 4. Build planning steps directly from workflow_template_steps
    //    Repeated departments (e.g. PD at seq 2 and seq 4) are preserved as separate steps.
    const steps: TemplateStep[] = templateSteps.map((s: any) => ({
      department_id: s.department_id,
      department_name: s.department_name,
      sequence: s.sequence,
      duration_days: s.duration_days || 1,
      is_parallel: s.is_parallel === 1,
      parallel_group: s.parallel_group,
      screen_key: s.screen_key || 'document_review',
    }));

    // 5. Calculate target dates with validation against rfq_received_date
    const { timeline, valid, error } = calculateTimelineWithValidation(steps, submission_date, rfq_received_date || undefined);

    // 6. Attach owners from project_team_mappings (lookup by department_id, fallback to name)
    //    Repeated steps using the same department receive the same owner — this is expected.
    const enriched = timeline.map((step) => {
      const owner = ownerMap[step.department_id] || ownerByName[step.department_name.toLowerCase()];
      return {
        ...step,
        owner_id: owner?.owner_id || null,
        owner_name: owner?.owner_name || null,
      };
    });

    return json({ timeline: enriched, valid, error: error || undefined });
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
