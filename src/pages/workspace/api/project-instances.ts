/**
 * Project Instances — REST API Endpoint
 *
 * Phase 6: Project Instance Generator API
 *
 * Endpoints:
 *   GET  — Get project by ID, list projects, get generation summary
 *   POST — Create project from template, preview, validate, regenerate schedule
 *
 * All operations require admin permissions.
 * Company-scoped — all queries isolated by company_id.
 */
import { env } from 'cloudflare:workers';
export const prerender = false;
import type { APIRoute } from 'astro';
import { isOwnerOrAdmin } from '../../../lib/rbac';
import { getClientIp } from '../../../lib/audit';
import {
  createProjectFromTemplate,
  regenerateSchedule,
  previewProjectGeneration,
  validateTemplate,
  getGenerationSummary,
  getProject,
  listProjects,
} from '../../../lib/project-instance/project-instance-service';
import { autoAssignActivities, validatePreExecutionOwnership, repairProjectOwnership } from '../../../lib/project-instance/activity-ownership-service';
import type { ListProjectsOptions, ProjectSortField } from '../../../lib/project-instance/types';
// ─── Phase 2: Execution Activation — authoritative Project Driver gate ────────
import {
  getProjectDriver,
  getProjectDriverHistory,
  validateDriverForActivation,
  assignDriverForActivation,
  unassignProjectDriver,
  reassignProjectDriver,
  isProjectStatusReassignable,
  DriverValidationError,
  ACTIVATION_DRIVER_REASON,
} from '../../../lib/project-driver-service';
import { getRfqIntendedDriver } from '../../../lib/rfq-intended-driver-service';
// ─── Phase 2.5: WON RFQ → Project Driver Execution Handoff ────────────────────
// Scoped activation authorization for a valid Intended Project Driver. This does
// NOT introduce a new access_type or a global permission tier — it grants the
// narrow authority to start execution of THE SPECIFIC project for which the user
// is the deterministic, unambiguous, still-valid Intended Project Driver.
import {
  authorizeIntendedDriverActivation,
  type HandoffAuthResult,
} from '../../../lib/project-driver-handoff-service';

// Map DriverValidationError.code → HTTP status for activation responses.
function driverErrorStatus(code: string): number {
  switch (code) {
    case 'PROJECT_NOT_FOUND':
    case 'RFQ_NOT_FOUND':
      return 404;
    case 'MISSING_FIELDS':
    case 'REASON_REQUIRED':
      return 400;
    case 'ROLE_WRONG_COMPANY':
    case 'USER_WRONG_COMPANY':
      return 403; // cross-tenant driver — forbidden
    case 'PROJECT_NOT_ELIGIBLE':
    case 'NO_EXISTING_DRIVER':
      return 422;
    default:
      return 422; // ROLE/USER not found/inactive, USER_ROLE_MISMATCH
  }
}

const json = (data: any, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });

// ─── GET: List projects, get single project, get generation summary ───────────

export const GET: APIRoute = async ({ locals, url }) => {
  const user = locals.user;
  if (!user) return json({ error: 'Unauthorized' }, 401);
  if (!user.company_id) return json({ error: 'No workspace' }, 403);
  if (!isOwnerOrAdmin(user.access_type || user.role)) {
    return json({ error: 'Forbidden. Admin access required.' }, 403);
  }

  const db = env.DB;
  const companyId = user.company_id;

  // Single project by ID
  const projectId = url.searchParams.get('id');
  if (projectId) {
    const result = await getProject(db, companyId, projectId);
    if (!result.success) return json({ success: false, error: result.error }, 404);
    return json({ success: true, data: result.data });
  }

  // Generation summary
  const summaryId = url.searchParams.get('summary');
  if (summaryId) {
    const result = await getGenerationSummary(db, companyId, summaryId);
    if (!result.success) return json({ success: false, error: result.error }, 404);
    return json({ success: true, data: result.data });
  }

  // List projects with filters
  const options: ListProjectsOptions = {};

  const search = url.searchParams.get('search') || url.searchParams.get('q');
  if (search) options.search = search;

  const status = url.searchParams.get('status');
  if (status) options.status = status as any;

  const calendarId = url.searchParams.get('calendar_id');
  if (calendarId) options.calendar_id = calendarId;

  const templateId = url.searchParams.get('template_id');
  if (templateId) options.template_id = templateId;

  const sortBy = url.searchParams.get('sort_by') as ProjectSortField | null;
  if (sortBy) options.sort_by = sortBy;

  const sortDir = url.searchParams.get('sort_dir');
  if (sortDir === 'asc' || sortDir === 'desc') options.sort_dir = sortDir;

  const page = url.searchParams.get('page');
  if (page) options.page = parseInt(page, 10);

  const perPage = url.searchParams.get('per_page');
  if (perPage) options.per_page = parseInt(perPage, 10);

  const result = await listProjects(db, companyId, options);
  return json({ success: true, data: result.data });
};

// ─── POST: Create project, preview, validate, regenerate ──────────────────────

export const POST: APIRoute = async ({ locals, url, request }) => {
  const user = locals.user;
  if (!user) return json({ error: 'Unauthorized' }, 401);
  if (!user.company_id) return json({ error: 'No workspace' }, 403);

  // ─── Authorization model (Phase 2.5) ──────────────────────────────────────
  // Historically the ENTIRE POST handler was Owner/Admin-only. That remains the
  // rule for every action EXCEPT `start_execution`, which now ALSO permits a
  // valid Intended Project Driver to activate THEIR specific project (roadmap
  // §7). We therefore compute the privileged flag here and DEFER the reject:
  //   - Owner/Admin  → allowed for all actions (unchanged).
  //   - Non-privileged → allowed to reach ONLY the `start_execution` scoped
  //     path (which performs its own per-project intended-driver authorization
  //     below); EVERY other action returns 403 (roadmap §28, API action
  //     isolation). This scoped exception grants NO global authority.
  const isPrivileged = isOwnerOrAdmin(user.access_type || user.role);

  const db = env.DB;
  const companyId = user.company_id;
  const userId = user.id;
  const userEmail = user.email || '';

  let body: any;
  try {
    body = await request.json();
  } catch {
    return json({ success: false, error: 'Invalid JSON body' }, 400);
  }

  const action = body.action;

  // Enforce the scoped-authorization boundary: a non-Owner/Admin may ONLY use
  // this endpoint for `start_execution`. Any other action (create, preview,
  // validate, regenerate_schedule, get_summary, validate_ownership,
  // repair_ownership, get_activation_context, get_driver, driver_history,
  // reassign_driver, …) stays Owner/Admin-only — the intended-driver exception
  // never leaks to unrelated project mutations (roadmap §28).
  if (!isPrivileged && action !== 'start_execution') {
    return json({ error: 'Forbidden. Admin access required.' }, 403);
  }

  // ─── Create Project from Template ─────────────────────────────────────────
  if (!action || action === 'create') {
    const { template_id, project_name, description, calendar_id, start_date, deadline } = body;

    if (!template_id || !project_name || !calendar_id || !start_date) {
      return json({ success: false, error: 'Missing required fields: template_id, project_name, calendar_id, start_date' }, 400);
    }

    const result = await createProjectFromTemplate(db, companyId, userId, userEmail, {
      template_id,
      project_name: project_name.trim(),
      description: description || null,
      calendar_id,
      start_date,
      deadline: deadline || null,
    });

    if (!result.success) {
      return json({ success: false, error: result.error, errors: result.errors }, result.errors ? 422 : 400);
    }

    return json({ success: true, data: result.data }, 201);
  }

  // ─── Preview Project Generation ───────────────────────────────────────────
  if (action === 'preview') {
    const { template_id, calendar_id, start_date, deadline } = body;

    if (!template_id || !calendar_id || !start_date) {
      return json({ success: false, error: 'Missing required fields: template_id, calendar_id, start_date' }, 400);
    }

    const result = await previewProjectGeneration(db, companyId, {
      template_id,
      calendar_id,
      start_date,
      deadline: deadline || null,
    });

    if (!result.success) {
      return json({ success: false, error: result.error }, 400);
    }

    return json({ success: true, data: result.data });
  }

  // ─── Validate Template ────────────────────────────────────────────────────
  if (action === 'validate') {
    const { template_id, calendar_id } = body;

    if (!template_id || !calendar_id) {
      return json({ success: false, error: 'Missing required fields: template_id, calendar_id' }, 400);
    }

    const result = await validateTemplate(db, companyId, template_id, calendar_id);
    return json({ success: true, data: result.data });
  }

  // ─── Regenerate Schedule ──────────────────────────────────────────────────
  if (action === 'regenerate_schedule') {
    const { project_id, start_date, deadline } = body;

    if (!project_id) {
      return json({ success: false, error: 'Missing required field: project_id' }, 400);
    }

    const result = await regenerateSchedule(db, companyId, userId, userEmail, {
      project_id,
      start_date: start_date || undefined,
      deadline: deadline !== undefined ? deadline : undefined,
    });

    if (!result.success) {
      return json({ success: false, error: result.error }, 400);
    }

    return json({ success: true, data: result.data });
  }

  // ─── Get Generation Summary ───────────────────────────────────────────────
  if (action === 'get_summary') {
    const { project_id } = body;

    if (!project_id) {
      return json({ success: false, error: 'Missing required field: project_id' }, 400);
    }

    const result = await getGenerationSummary(db, companyId, project_id);
    if (!result.success) {
      return json({ success: false, error: result.error }, 404);
    }

    return json({ success: true, data: result.data });
  }

  // ─── Validate Ownership (Pre-Execution Check) ──────────────────────────
  // Returns detailed validation of ownership configuration before execution starts.
  if (action === 'validate_ownership') {
    const { project_id } = body;

    if (!project_id) {
      return json({ success: false, error: 'Missing required field: project_id' }, 400);
    }

    const project = await db.prepare(
      `SELECT id, status, source_template_id FROM projects WHERE id = ? AND company_id = ?`
    ).bind(project_id, companyId).first<any>();

    if (!project) {
      return json({ success: false, error: 'Project not found' }, 404);
    }
    if (!project.source_template_id) {
      return json({ success: false, error: 'Project must have a template assigned' }, 422);
    }

    const validation = await validatePreExecutionOwnership(db, companyId, project_id, project.source_template_id);
    return json({ success: true, data: validation });
  }

  // ─── Repair Ownership (Existing Active Projects) ───────────────────────
  // Safely repair unassigned activities in existing active projects.
  // Never overwrites manually reassigned activities.
  if (action === 'repair_ownership') {
    const { project_id } = body;

    if (!project_id) {
      return json({ success: false, error: 'Missing required field: project_id' }, 400);
    }

    const project = await db.prepare(
      `SELECT id, status FROM projects WHERE id = ? AND company_id = ?`
    ).bind(project_id, companyId).first<any>();

    if (!project) {
      return json({ success: false, error: 'Project not found' }, 404);
    }
    if (project.status !== 'active') {
      return json({ success: false, error: 'Ownership repair is only available for active projects.' }, 422);
    }

    const repairResult = await repairProjectOwnership(db, companyId, project_id, userId);
    if (!repairResult.success) {
      return json({ success: false, error: repairResult.error }, 500);
    }
    return json({ success: true, data: repairResult.data });
  }

  // ─── Get Activation Context (Phase 2: Project Driver prefill) ──────────
  // Returns everything the Start Project Execution modal needs to prefill and
  // confirm the authoritative Project Driver:
  //   - the project's CURRENT authoritative driver (Phase 0) — if already set
  //     (e.g. re-opening the flow), it is preserved and used as the value;
  //   - a SUGGESTED driver sourced from a linked RFQ's optional intended driver
  //     (Phase 1). MfgCal is Project-First (many RFQs per project) so we pick a
  //     single suggestion and report WHICH RFQ it came from. Preference order:
  //     the Won RFQ that actually names an intended driver, else the first RFQ
  //     (by creation) that names one. Suggestion is NEVER written here — the
  //     user must explicitly confirm/override it at activation.
  // Read-only, company-scoped. Does not touch access_type, workflow templates,
  // project_team_mappings, or activity ownership.
  if (action === 'get_activation_context') {
    const { project_id } = body;
    if (!project_id) {
      return json({ success: false, error: 'Missing required field: project_id' }, 400);
    }

    let currentDriver;
    try {
      currentDriver = await getProjectDriver(db, companyId, project_id);
    } catch (e: any) {
      if (e instanceof DriverValidationError) {
        return json({ success: false, error: e.message }, driverErrorStatus(e.code));
      }
      throw e;
    }

    // Gather linked RFQs (Won first, then oldest) and find one naming an
    // intended driver to use as the suggestion.
    const rfqRows = await db.prepare(
      `SELECT id, rfq_number, status,
              intended_project_driver_role_id AS role_id,
              intended_project_driver_user_id AS user_id
         FROM rfqs
        WHERE project_id = ? AND company_id = ?
        ORDER BY (status = 'won') DESC, created_at ASC`
    ).bind(project_id, companyId).all<any>();

    let suggestion: any = null;
    for (const r of (rfqRows.results || [])) {
      if (r.role_id && r.user_id) {
        // Resolve names via the Phase 1 service (company-scoped).
        const intended = await getRfqIntendedDriver(db, companyId, r.id);
        if (intended.is_assigned) {
          suggestion = {
            rfq_id: r.id,
            rfq_number: r.rfq_number,
            rfq_status: r.status,
            role_id: intended.role_id,
            role_name: intended.role_name,
            user_id: intended.user_id,
            user_name: intended.user_name,
          };
          break;
        }
      }
    }

    return json({
      success: true,
      data: {
        current_driver: {
          is_assigned: currentDriver.is_assigned,
          role_id: currentDriver.role_id,
          role_name: currentDriver.role_name,
          user_id: currentDriver.user_id,
          user_name: currentDriver.user_name,
        },
        suggestion, // null when no linked RFQ names an intended driver
      },
    });
  }

  // ─── Start Project Execution ────────────────────────────────────────────
  // Project-First Architecture: When user confirms, instantiate template,
  // generate activities with auto-assignment, calculate schedule, transition to active.
  if (action === 'start_execution') {
    const { project_id, template_id, start_date, deadline, driver_role_id, driver_user_id, confirm_driver } = body;

    if (!project_id) {
      return json({ success: false, error: 'Missing required field: project_id' }, 400);
    }
    if (!start_date) {
      return json({ success: false, error: 'Missing required field: start_date' }, 400);
    }

    // ─── Scoped activation authorization (Phase 2.5) ───────────────────────
    // Owner/Admin keep their existing broad authority. A NON-privileged user may
    // activate ONLY when the server confirms — at activation time, from the
    // authenticated session identity (never the browser) — that they are the
    // STILL-VALID Project Lead of THIS specific project (project is planning +
    // has a Won RFQ + project.project_driver_user_id = current user + user
    // active + lead role active + user still holds the role). All revalidated
    // here so a stale/changed lead, a deactivated user, a removed role, or
    // cross-company manipulation is rejected.
    let scopedHandoff: HandoffAuthResult | null = null;
    if (!isPrivileged) {
      scopedHandoff = await authorizeIntendedDriverActivation(db, companyId, project_id, userId);
      if (!scopedHandoff.authorized) {
        // 404 for a project not visible/eligible to this user (do not leak
        // existence across tenants / unrelated projects); 403 for a real
        // authorization denial on an otherwise-visible handoff.
        const notFound = !scopedHandoff.handoff
          || scopedHandoff.reason === 'PROJECT_NOT_PLANNING'
          || scopedHandoff.reason === 'NO_WON_RFQ'
          || scopedHandoff.reason === 'NO_PROJECT_LEAD';
        const status = notFound ? 404 : 403;
        return json({
          success: false,
          error: 'You are not authorized to start execution for this project.',
          code: scopedHandoff.reason || 'NOT_AUTHORIZED',
        }, status);
      }
    }

    // Verify project exists, is in planning status, has a template
    const project = await db.prepare(
      `SELECT id, status, source_template_id, calendar_id, customer_id
       FROM projects WHERE id = ? AND company_id = ?`
    ).bind(project_id, companyId).first<any>();

    if (!project) {
      return json({ success: false, error: 'Project not found' }, 404);
    }
    if (project.status !== 'planning') {
      return json({ success: false, error: 'Project must be in Planning status to start execution' }, 422);
    }
    // ─── Template Selection at Activation ──────────────────────────────────
    // The template is now chosen AT "Start Project Execution" (after the RFQ is
    // Won), not at project creation. Resolve the effective template as: the one
    // provided in this request, else the project's existing source_template_id
    // (backward-compatible for projects that were created with a template).
    // A template is MANDATORY — execution generates activities/milestones from it.
    const effectiveTemplateId: string | null =
      (typeof template_id === 'string' && template_id.trim()) ? template_id.trim() : (project.source_template_id || null);

    if (!effectiveTemplateId) {
      return json({ success: false, error: 'A Project Template must be selected to start execution.', code: 'TEMPLATE_REQUIRED' }, 422);
    }

    // Validate the chosen template exists, belongs to this company, and is active
    // (blocks cross-tenant / deleted / inactive templates).
    const templateRow = await db.prepare(
      `SELECT id FROM project_templates WHERE id = ? AND company_id = ? AND is_active = 1`
    ).bind(effectiveTemplateId, companyId).first<any>();
    if (!templateRow) {
      return json({ success: false, error: 'The selected Project Template was not found or is not active.', code: 'TEMPLATE_INVALID' }, 422);
    }

    if (!project.calendar_id) {
      return json({ success: false, error: 'Project must have a working calendar assigned. Go to Project Settings to assign one.' }, 422);
    }

    // Verify a Won RFQ exists for this project
    const wonRfq = await db.prepare(
      `SELECT id FROM rfqs WHERE project_id = ? AND status = 'won' LIMIT 1`
    ).bind(project_id).first<any>();

    if (!wonRfq) {
      return json({ success: false, error: 'No Won RFQ found. A linked RFQ must reach Won status before execution can begin.' }, 422);
    }

    // ─── Project Driver Confirmation Gate (Phase 2) ────────────────────────
    // Activation requires an explicitly confirmed authoritative Project Driver.
    // We VALIDATE the driver input up-front (before any template expansion /
    // scheduling / status write) so an invalid/cross-tenant/missing driver
    // aborts activation cleanly with the project untouched (roadmap §6, §20).
    // The actual driver WRITE happens later, INSIDE the activation transaction
    // boundary, so a downstream failure rolls it back.
    //
    // Re-activation safety (roadmap §19): if the project already has a fully
    // assigned driver, it is preserved — we do NOT require re-confirmation and
    // do NOT reassign. Driver changes are a Phase 3 concern.
    let existingDriver;
    try {
      existingDriver = await getProjectDriver(db, companyId, project_id);
    } catch (e: any) {
      if (e instanceof DriverValidationError) {
        return json({ success: false, error: e.message }, driverErrorStatus(e.code));
      }
      throw e;
    }

    // Whether we will need to assign a driver as part of this activation.
    const needsDriverAssignment = !existingDriver.is_assigned;

    if (needsDriverAssignment) {
      // A driver must be explicitly confirmed. No silent fallback to RFQ owner,
      // current user, department owner, or any hardcoded default (roadmap §3).
      if (!driver_role_id || !driver_user_id) {
        return json({
          success: false,
          error: 'A Project Driver (role and person) must be selected before execution can be activated.',
          code: 'DRIVER_REQUIRED',
        }, 422);
      }
      if (confirm_driver !== true) {
        return json({
          success: false,
          error: 'You must confirm the Project Driver before starting execution.',
          code: 'DRIVER_NOT_CONFIRMED',
        }, 422);
      }
      // ─── Driver-assignment authority distinction (Phase 2.5) ─────────────
      // Owner/Admin may select/override ANY valid Project Lead. A scoped Project
      // Lead (the non-privileged activation path) may ONLY confirm THEMSELVES
      // as the driver with the (role, user) the server validated in
      // authorizeIntendedDriverActivation — they cannot silently assign some
      // OTHER arbitrary person as part of gaining activation authority.
      if (scopedHandoff && scopedHandoff.authorized) {
        const h = scopedHandoff.handoff!;
        if (driver_user_id !== h.lead_user_id || driver_role_id !== h.lead_role_id) {
          return json({
            success: false,
            error: 'As the Project Lead you may only confirm yourself as the Project Driver. Selecting a different driver requires an administrator.',
            code: 'DRIVER_SELF_ONLY',
          }, 403);
        }
      }
      // Up-front validation (tenant isolation + role/user relationship). No write.
      try {
        await validateDriverForActivation(db, companyId, project_id, driver_role_id, driver_user_id);
      } catch (e: any) {
        if (e instanceof DriverValidationError) {
          return json({ success: false, error: e.message, code: e.code }, driverErrorStatus(e.code));
        }
        throw e;
      }
    }

    // ─── Persist the chosen template onto the project ──────────────────────
    // If the driver/engineer selected a template at activation (or changed it),
    // record it as the project's source_template_id BEFORE generation so the
    // project reflects the template it was executed from. Idempotent: only
    // writes when the value differs.
    if (effectiveTemplateId !== project.source_template_id) {
      try {
        await db.prepare(
          `UPDATE projects SET source_template_id = ?, updated_by = ?, updated_at = datetime('now') WHERE id = ? AND company_id = ?`
        ).bind(effectiveTemplateId, userId, project_id, companyId).run();
      } catch (e: any) {
        return json({ success: false, error: `Failed to assign template: ${e.message || 'Unknown error'}` }, 500);
      }
    }

    // ─── Pre-Execution Ownership Validation (Advisory) ─────────────────────
    // Check ownership completeness. If incomplete, execution still proceeds —
    // activities without an owner are created as "unassigned" and can be
    // manually assigned later from the Activities tab.
    let ownershipValidation;
    try {
      ownershipValidation = await validatePreExecutionOwnership(db, companyId, project_id, effectiveTemplateId);
    } catch (e: any) {
      // Non-fatal: log but proceed — ownership will be resolved post-execution
      ownershipValidation = { valid: false, issues: [], total_milestones: 0, milestones_with_department: 0, milestones_with_mapping: 0, milestones_with_owner: 0 };
    }

    // Use the start_date and deadline provided by the client (from the Start Execution dialog)
    const startDate = start_date;

    // Create from template — this generates activities, dependencies, milestones, and calculates schedule
    let result;
    try {
      result = await createProjectFromTemplate(db, companyId, userId, userEmail, {
        template_id: effectiveTemplateId,
        project_name: '__EXECUTION_START__', // Marker: the service will update existing project
        description: null,
        customer_id: project.customer_id || null,
        calendar_id: project.calendar_id,
        start_date: startDate,
        deadline: deadline || null,
      });
    } catch (e: any) {
      return json({ success: false, error: `Execution generation failed: ${e.message || 'Unknown error'}` }, 500);
    }

    if (!result.success) {
      return json({ success: false, error: result.error || 'Failed to generate execution data', errors: result.errors }, 422);
    }

    // The createProjectFromTemplate creates a NEW project. We need to move the generated
    // tasks/dependencies/milestones to the existing project and delete the temporary one.
    const tempProject = result.data!.project;
    const tempProjectId = tempProject.id;

    // Tracks whether THIS activation performed the driver assignment, so the
    // rollback can undo it (and only it) on failure. Hoisted so the catch sees it.
    let driverWasAssigned = false;

    try {
      // Move tasks to existing project
      await db.prepare(
        `UPDATE project_tasks SET project_id = ? WHERE project_id = ? AND company_id = ?`
      ).bind(project_id, tempProjectId, companyId).run();

      // Move dependencies to existing project
      await db.prepare(
        `UPDATE project_task_dependencies SET project_id = ? WHERE project_id = ? AND company_id = ?`
      ).bind(project_id, tempProjectId, companyId).run();

      // Move milestones to existing project
      await db.prepare(
        `UPDATE project_milestones SET project_id = ? WHERE project_id = ? AND company_id = ?`
      ).bind(project_id, tempProjectId, companyId).run();

      // ─── Assign the confirmed authoritative Project Driver (Phase 2) ─────
      // Inside the transaction boundary so a downstream failure rolls it back.
      // Reuses the Phase 0 service (projects.project_driver_* + project_driver_
      // history) — no second persistence mechanism. No-op if a driver already
      // exists (re-activation safety), so no duplicate history is written.
      if (needsDriverAssignment) {
        const driverResult = await assignDriverForActivation(db, companyId, project_id, {
          roleId: driver_role_id,
          userId: driver_user_id,
          performedBy: userId,
          reason: ACTIVATION_DRIVER_REASON,
        });
        driverWasAssigned = driverResult.assigned;
      }

      // Auto-assign activities based on responsible_department → project team matching
      // Non-fatal: if auto-assignment fails, execution proceeds with unassigned activities
      let assignResult = { assigned: 0, unassigned: 0, skipped: 0 };
      try {
        assignResult = await autoAssignActivities(db, companyId, project_id, userId);
      } catch (assignErr: any) {
        // Log but continue — activities can be manually assigned later
        console.error('[start_execution] autoAssignActivities failed (non-fatal):', assignErr?.message);
      }

      // Update existing project: status → active, copy schedule dates, set deadline, increment task counts
      await db.prepare(
        `UPDATE projects SET
           status = 'active',
           planned_start_date = ?,
           planned_end_date = ?,
           deadline = ?,
           actual_start_date = ?,
           total_tasks = ?,
           completed_tasks = 0,
           progress_percentage = 0,
           updated_by = ?,
           updated_at = datetime('now')
         WHERE id = ? AND company_id = ?`
      ).bind(
        tempProject.planned_start_date || null,
        tempProject.planned_end_date || null,
        deadline || null,
        new Date().toISOString().slice(0, 10),
        tempProject.total_tasks || 0,
        userId,
        project_id, companyId
      ).run();

      // Delete the temporary project
      await db.prepare(
        `DELETE FROM projects WHERE id = ? AND company_id = ?`
      ).bind(tempProjectId, companyId).run();

      // Log audit
      const { logAudit } = await import('../../../lib/audit');
      await logAudit(db, {
        user_id: userId,
        action: 'project.execution_started',
        entity_type: 'project',
        entity_id: project_id,
        details: `Started project execution. ${tempProject.total_tasks} activities generated.`,
        ip_address: '',
      });

      // ─── Notify the confirmed Project Driver (Phase 2) ──────────────────
      // Only AFTER activation has succeeded. Reuses the existing project-scoped
      // in-app notifications table (migration 091 added notifications.project_id)
      // — no new notification architecture. Non-fatal: a notification failure
      // must not roll back a completed activation.
      const finalDriver = await getProjectDriver(db, companyId, project_id).catch(() => null);
      if (finalDriver && finalDriver.is_assigned && finalDriver.user_id) {
        try {
          const projRow = await db.prepare(
            `SELECT project_number, project_name FROM projects WHERE id = ? AND company_id = ?`
          ).bind(project_id, companyId).first<any>();
          const projLabel = projRow?.project_number || projRow?.project_name || project_id;
          await db.prepare(
            `INSERT INTO notifications (id, company_id, user_id, project_id, type, title, message, link, is_read, created_at)
             VALUES (?, ?, ?, ?, 'project_driver_assigned', ?, ?, ?, 0, datetime('now'))`
          ).bind(
            crypto.randomUUID(), companyId, finalDriver.user_id, project_id,
            'You are the Project Driver',
            `Project execution has started for ${projLabel}. You are the Project Driver (${finalDriver.role_name || 'Driver'}) and are accountable for driving this project.`,
            `/workspace/projects/${project_id}/`,
          ).run();
        } catch (notifyErr: any) {
          console.error('[start_execution] driver notification failed (non-fatal):', notifyErr?.message);
        }
      }

      return json({ success: true, data: { project_id, status: 'active', tasks_generated: tempProject.total_tasks, driver: finalDriver ? { role_id: finalDriver.role_id, role_name: finalDriver.role_name, user_id: finalDriver.user_id, user_name: finalDriver.user_name } : null, assignment: { assigned: assignResult.assigned, unassigned: assignResult.unassigned, skipped: assignResult.skipped } } });
    } catch (e: any) {
      // Cleanup: rollback moved data AND delete temp project on failure
      try { await db.prepare(`DELETE FROM project_tasks WHERE project_id = ? AND company_id = ?`).bind(project_id, companyId).run(); } catch {}
      try { await db.prepare(`DELETE FROM project_task_dependencies WHERE project_id = ? AND company_id = ?`).bind(project_id, companyId).run(); } catch {}
      try { await db.prepare(`DELETE FROM project_milestones WHERE project_id = ? AND company_id = ?`).bind(project_id, companyId).run(); } catch {}
      try { await db.prepare(`DELETE FROM projects WHERE id = ?`).bind(tempProjectId).run(); } catch {}
      // Roll back the authoritative Project Driver assignment IFF this activation
      // performed it — so a failed activation leaves the project with NO driver
      // (its previous state), never a partially-committed driver (roadmap §20).
      // If the project already had a driver (re-activation), we did NOT assign it
      // and must NOT unassign it.
      if (driverWasAssigned) {
        try {
          await unassignProjectDriver(db, companyId, project_id, userId, 'Rolled back: Project Execution activation failed');
        } catch {}
      }
      return json({ success: false, error: `Execution start failed: ${e.message || 'Unknown error'}` }, 500);
    }
  }

  // ─── Get Project Driver (Phase 3: display current authoritative driver) ──
  // Read-only, company-scoped. Returns the CURRENT authoritative Project Driver
  // (role + user, resolved names) so the Project page can display it. Distinct
  // from the RFQ intended driver (Phase 1) — never conflated.
  if (action === 'get_driver') {
    const { project_id } = body;
    if (!project_id) {
      return json({ success: false, error: 'Missing required field: project_id' }, 400);
    }
    try {
      const driver = await getProjectDriver(db, companyId, project_id);
      // Also surface reassignment eligibility so the UI can decide whether to
      // show the "Change Project Driver" action (server remains the source of
      // truth — see reassign_driver's own gate below).
      const project = await db.prepare(
        `SELECT status FROM projects WHERE id = ? AND company_id = ?`
      ).bind(project_id, companyId).first<any>();
      const canReassign = !!project && isProjectStatusReassignable(project.status) && driver.is_assigned;
      return json({ success: true, data: { driver, can_reassign: canReassign } });
    } catch (e: any) {
      if (e instanceof DriverValidationError) {
        return json({ success: false, error: e.message, code: e.code }, driverErrorStatus(e.code));
      }
      throw e;
    }
  }

  // ─── Get Project Driver History (Phase 3: audit trail view) ──────────────
  // Read-only, company-scoped. Reuses the Phase 0 project_driver_history service
  // with its deterministic ordering (performed_at DESC, rowid DESC). No separate
  // history table or UI history architecture.
  if (action === 'driver_history') {
    const { project_id } = body;
    if (!project_id) {
      return json({ success: false, error: 'Missing required field: project_id' }, 400);
    }
    // Verify the project belongs to this company before returning history
    // (blocks cross-tenant history reads).
    const project = await db.prepare(
      `SELECT id FROM projects WHERE id = ? AND company_id = ?`
    ).bind(project_id, companyId).first<any>();
    if (!project) {
      return json({ success: false, error: 'Project not found' }, 404);
    }
    const history = await getProjectDriverHistory(db, companyId, project_id);
    return json({ success: true, data: { history } });
  }

  // ─── Reassign Project Driver (Phase 3) ───────────────────────────────────
  // Controlled, audited, post-activation change of the authoritative Project
  // Driver to a new (role + user) with a MANDATORY reason.
  //
  // Authorization (roadmap §18/§19): enforced SERVER-SIDE by the same
  // isOwnerOrAdmin project-management gate that guards this whole endpoint
  // (activation, ownership repair, etc.). This is the narrowest EXISTING
  // project-level authorization and is NOT broadened; no new access_type is
  // introduced. Whoever performs the change is recorded as changed_by
  // (performedBy = userId), including self-reassignment when permitted.
  //
  // Ordering / atomicity (roadmap §21): the service VALIDATES (eligibility,
  // mandatory reason, tenant isolation, role/user relationship) and then commits
  // the driver change + history together. Notifications to the OLD and NEW
  // driver are sent ONLY AFTER the change succeeds, and a notification failure is
  // non-fatal (it never rolls back a committed reassignment).
  if (action === 'reassign_driver') {
    const { project_id, driver_role_id, driver_user_id, reason } = body;
    if (!project_id) {
      return json({ success: false, error: 'Missing required field: project_id' }, 400);
    }
    if (!driver_role_id || !driver_user_id) {
      return json({ success: false, error: 'A new Project Driver role and person are required.', code: 'DRIVER_REQUIRED' }, 400);
    }
    if (!reason || !String(reason).trim()) {
      return json({ success: false, error: 'A reason is required to change the Project Driver.', code: 'REASON_REQUIRED' }, 400);
    }

    let result;
    try {
      result = await reassignProjectDriver(db, companyId, project_id, {
        roleId: driver_role_id,
        userId: driver_user_id,
        performedBy: userId,
        reason: String(reason),
      });
    } catch (e: any) {
      if (e instanceof DriverValidationError) {
        return json({ success: false, error: e.message, code: e.code }, driverErrorStatus(e.code));
      }
      // Any DB failure leaves the driver unchanged (no partial commit) — surface
      // a 500 without a success notification.
      return json({ success: false, error: `Driver reassignment failed: ${e.message || 'Unknown error'}` }, 500);
    }

    // Same-driver no-op (roadmap §20): clear result, no history, no notification.
    if (!result.changed) {
      return json({
        success: true,
        data: {
          changed: false,
          message: result.noopReason === 'SAME_DRIVER' ? 'This user is already the Project Driver.' : 'No change.',
          driver: result.driver,
        },
      });
    }

    // ─── Audit (roadmap §22) ────────────────────────────────────────────────
    // Reuse the existing application audit logging (same shape as the
    // start_execution audit above) — WHO/WHEN/FROM/TO/WHY/WHICH-PROJECT.
    try {
      const { logAudit } = await import('../../../lib/audit');
      await logAudit(db, {
        user_id: userId,
        action: 'project.driver_reassigned',
        entity_type: 'project',
        entity_id: project_id,
        details: `Project Driver reassigned from ${result.previous.user_name || result.previous.user_id} (${result.previous.role_name || 'role'}) to ${result.driver.user_name || result.driver.user_id} (${result.driver.role_name || 'role'}). Reason: ${String(reason).trim()}`,
        ip_address: getClientIp(request),
      } as any);
    } catch (auditErr: any) {
      console.error('[reassign_driver] audit log failed (non-fatal):', auditErr?.message);
    }

    // ─── Notifications (roadmap §12/§13) ────────────────────────────────────
    // AFTER the reassignment succeeds, notify BOTH the previous and the new
    // driver using the existing project-scoped in-app notifications table
    // (mig 091 added notifications.project_id). Non-fatal: a notification
    // failure must NOT roll back a committed reassignment (roadmap §21).
    try {
      const projRow = await db.prepare(
        `SELECT p.project_number, p.project_name, c.company_name AS customer_name
           FROM projects p
           LEFT JOIN customers c ON c.id = p.customer_id AND c.company_id = p.company_id
          WHERE p.id = ? AND p.company_id = ?`
      ).bind(project_id, companyId).first<any>();
      const projLabel = projRow?.project_number || projRow?.project_name || project_id;
      const customerBit = projRow?.customer_name ? ` (Customer: ${projRow.customer_name})` : '';
      const link = `/workspace/projects/${project_id}/`;
      const reasonText = String(reason).trim();
      const stmts: any[] = [];

      // New driver: "You are now the Project Driver."
      if (result.driver.user_id) {
        stmts.push(db.prepare(
          `INSERT INTO notifications (id, company_id, user_id, project_id, type, title, message, link, is_read, created_at)
           VALUES (?, ?, ?, ?, 'project_driver_reassigned', ?, ?, ?, 0, datetime('now'))`
        ).bind(
          crypto.randomUUID(), companyId, result.driver.user_id, project_id,
          'You are now the Project Driver',
          `You are now the Project Driver (${result.driver.role_name || 'Driver'}) for ${projLabel}${customerBit}. Previous driver: ${result.previous.user_name || 'Unassigned'}. Changed by ${userEmail || 'a project administrator'}. Reason: ${reasonText}`,
          link,
        ));
      }
      // Previous driver: "You are no longer the Project Driver."
      // Skip when identical to the new driver's user (defensive; same-driver is
      // already short-circuited above).
      if (result.previous.user_id && result.previous.user_id !== result.driver.user_id) {
        stmts.push(db.prepare(
          `INSERT INTO notifications (id, company_id, user_id, project_id, type, title, message, link, is_read, created_at)
           VALUES (?, ?, ?, ?, 'project_driver_reassigned', ?, ?, ?, 0, datetime('now'))`
        ).bind(
          crypto.randomUUID(), companyId, result.previous.user_id, project_id,
          'You are no longer the Project Driver',
          `You are no longer the Project Driver for ${projLabel}${customerBit}. New driver: ${result.driver.user_name || 'Unassigned'} (${result.driver.role_name || 'Driver'}). Changed by ${userEmail || 'a project administrator'}. Reason: ${reasonText}. Your department and activity responsibilities are unchanged.`,
          link,
        ));
      }
      if (stmts.length) await db.batch(stmts);
    } catch (notifyErr: any) {
      console.error('[reassign_driver] driver notifications failed (non-fatal):', notifyErr?.message);
    }

    return json({
      success: true,
      data: {
        changed: true,
        driver: {
          role_id: result.driver.role_id,
          role_name: result.driver.role_name,
          user_id: result.driver.user_id,
          user_name: result.driver.user_name,
        },
        previous: {
          role_id: result.previous.role_id,
          role_name: result.previous.role_name,
          user_id: result.previous.user_id,
          user_name: result.previous.user_name,
        },
      },
    });
  }

  return json({ success: false, error: `Unknown action: ${action}` }, 400);
};
