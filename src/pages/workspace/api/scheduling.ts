/**
 * Scheduling Engine — REST API Endpoint
 *
 * Phase 3: Scheduling calculation API.
 * Supports POST-based operations for schedule generation, validation,
 * forward/backward scheduling, critical path analysis, and project summary.
 *
 * All operations require admin permissions.
 * Company-scoped — all queries are isolated by company_id.
 *
 * This endpoint ONLY calculates schedules. It does NOT:
 *   - Persist schedule data
 *   - Track project execution
 *   - Manage resources or assignments
 *   - Modify any existing data
 *
 * All operations are read-only calculations (except audit of generation events).
 */
import { env } from 'cloudflare:workers';
export const prerender = false;
import type { APIRoute } from 'astro';
import { isOwnerOrAdmin } from '../../../lib/rbac';
import { logAudit, getClientIp } from '../../../lib/audit';
import {
  generateSchedule,
  forwardSchedule,
  backwardSchedule,
  calculateCriticalPath,
  calculateProjectDates,
  calculateMilestones,
  recalculateSchedule,
} from '../../../lib/scheduling/scheduling-engine';
import { validateSchedule } from '../../../lib/scheduling/schedule-validator';
import type {
  ScheduleTaskInput,
  ScheduleDependencyInput,
  GenerateScheduleInput,
} from '../../../lib/scheduling/types';

const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });

// ─── GET: Schedule summary and info ───────────────────────────────────────────

export const GET: APIRoute = async ({ locals, url }) => {
  const user = locals.user;
  if (!user) return json({ error: 'Unauthorized' }, 401);
  if (!user.company_id) return json({ error: 'No workspace' }, 403);
  if (!isOwnerOrAdmin(user.access_type || user.role)) {
    return json({ error: 'Forbidden. Admin access required.' }, 403);
  }

  // GET ?info — Return scheduling engine capabilities and limits
  const info = url.searchParams.get('info');
  if (info !== null) {
    return json({
      success: true,
      data: {
        engine: 'Scheduling Engine',
        version: '1.0',
        capabilities: [
          'forward_scheduling',
          'backward_scheduling',
          'critical_path',
          'schedule_validation',
          'recalculation',
        ],
        dependency_types: ['FS', 'SS', 'FF', 'SF'],
        limits: {
          max_tasks: 1000,
          max_dependencies: 5000,
          max_duration_days: 3650,
          max_lag_days: 365,
        },
      },
    });
  }

  return json({ error: 'Use ?info for engine info, or POST for schedule operations.' }, 400);
};

// ─── POST: Schedule operations ────────────────────────────────────────────────

export const POST: APIRoute = async ({ locals, request, url }) => {
  const user = locals.user;
  if (!user) return json({ error: 'Unauthorized' }, 401);
  if (!user.company_id) return json({ error: 'No workspace' }, 403);
  if (!isOwnerOrAdmin(user.access_type || user.role)) {
    return json({ error: 'Forbidden. Admin access required.' }, 403);
  }

  const db = env.DB;
  const companyId = user.company_id;

  let body: Record<string, unknown>;
  try {
    body = await request.json() as Record<string, unknown>;
  } catch {
    return json({ error: 'Invalid JSON body.' }, 400);
  }

  const action = body.action as string;
  if (!action) {
    return json({ error: 'Missing "action" field. Supported: generate, validate, forward, backward, critical_path, recalculate' }, 400);
  }

  switch (action) {
    case 'generate':
      return handleGenerate(db, companyId, user, body);

    case 'validate':
      return handleValidate(db, body);

    case 'forward':
      return handleForward(db, body);

    case 'backward':
      return handleBackward(db, body);

    case 'critical_path':
      return handleCriticalPath(body);

    case 'recalculate':
      return handleRecalculate(db, body);

    default:
      return json({ error: `Unknown action: "${action}". Supported: generate, validate, forward, backward, critical_path, recalculate` }, 400);
  }
};

// ─── Action Handlers ──────────────────────────────────────────────────────────

async function handleGenerate(
  db: D1Database,
  companyId: string,
  user: Record<string, any>,
  body: Record<string, unknown>,
): Promise<Response> {
  const { calendar_id, tasks, dependencies, start_date, deadline, template_id } = body;

  if (!calendar_id || typeof calendar_id !== 'string') {
    return json({ error: 'calendar_id is required.' }, 400);
  }
  if (!tasks || !Array.isArray(tasks) || tasks.length === 0) {
    return json({ error: 'tasks array is required and must not be empty.' }, 400);
  }
  if (!start_date || typeof start_date !== 'string') {
    return json({ error: 'start_date is required (YYYY-MM-DD).' }, 400);
  }

  const input: GenerateScheduleInput = {
    template_id: (template_id as string) || '',
    company_id: companyId,
    calendar_id: calendar_id as string,
    tasks: tasks as ScheduleTaskInput[],
    dependencies: (dependencies as ScheduleDependencyInput[]) || [],
    start_date: start_date as string,
    deadline: deadline as string | undefined,
  };

  const result = await generateSchedule(db, input);

  if (result.success && result.data) {
    // Audit schedule generation
    await logAudit(db, {
      userId: user.id,
      userEmail: user.email,
      action: 'schedule.generated' as any,
      entityType: 'schedule',
      entityId: input.template_id || undefined,
      newValue: {
        template_id: input.template_id,
        calendar_id: input.calendar_id,
        start_date: input.start_date,
        deadline: input.deadline,
        tasks_count: input.tasks.length,
        dependencies_count: input.dependencies.length,
        critical_path_length: result.data.critical_path.length,
      },
    });
  }

  if (!result.success) {
    return json({ success: false, error: result.error }, 400);
  }

  return json({ success: true, data: result.data });
}

async function handleValidate(
  db: D1Database,
  body: Record<string, unknown>,
): Promise<Response> {
  const { calendar_id, tasks, dependencies, start_date, deadline } = body;

  if (!calendar_id || typeof calendar_id !== 'string') {
    return json({ error: 'calendar_id is required.' }, 400);
  }

  const result = await validateSchedule(
    db,
    calendar_id as string,
    (tasks as ScheduleTaskInput[]) || [],
    (dependencies as ScheduleDependencyInput[]) || [],
    start_date as string | undefined,
    deadline as string | undefined,
  );

  return json({ success: true, data: result });
}

async function handleForward(
  db: D1Database,
  body: Record<string, unknown>,
): Promise<Response> {
  const { calendar_id, tasks, dependencies, start_date } = body;

  if (!calendar_id || typeof calendar_id !== 'string') {
    return json({ error: 'calendar_id is required.' }, 400);
  }
  if (!tasks || !Array.isArray(tasks) || tasks.length === 0) {
    return json({ error: 'tasks array is required and must not be empty.' }, 400);
  }
  if (!start_date || typeof start_date !== 'string') {
    return json({ error: 'start_date is required (YYYY-MM-DD).' }, 400);
  }

  const result = await forwardSchedule(db, {
    calendar_id: calendar_id as string,
    tasks: tasks as ScheduleTaskInput[],
    dependencies: (dependencies as ScheduleDependencyInput[]) || [],
    start_date: start_date as string,
  });

  if (!result.success) {
    return json({ success: false, error: result.error }, 400);
  }

  return json({ success: true, data: result.data });
}

async function handleBackward(
  db: D1Database,
  body: Record<string, unknown>,
): Promise<Response> {
  const { calendar_id, tasks, dependencies, deadline } = body;

  if (!calendar_id || typeof calendar_id !== 'string') {
    return json({ error: 'calendar_id is required.' }, 400);
  }
  if (!tasks || !Array.isArray(tasks) || tasks.length === 0) {
    return json({ error: 'tasks array is required and must not be empty.' }, 400);
  }
  if (!deadline || typeof deadline !== 'string') {
    return json({ error: 'deadline is required (YYYY-MM-DD).' }, 400);
  }

  const result = await backwardSchedule(db, {
    calendar_id: calendar_id as string,
    tasks: tasks as ScheduleTaskInput[],
    dependencies: (dependencies as ScheduleDependencyInput[]) || [],
    deadline: deadline as string,
  });

  if (!result.success) {
    return json({ success: false, error: result.error }, 400);
  }

  return json({ success: true, data: result.data });
}

function handleCriticalPath(
  body: Record<string, unknown>,
): Response {
  const { tasks, dependencies } = body;

  if (!tasks || !Array.isArray(tasks) || tasks.length === 0) {
    return json({ error: 'tasks array is required and must not be empty.' }, 400);
  }

  const result = calculateCriticalPath(
    tasks as ScheduleTaskInput[],
    (dependencies as ScheduleDependencyInput[]) || [],
  );

  if (!result.success) {
    return json({ success: false, error: result.error }, 400);
  }

  return json({ success: true, data: result.data });
}

async function handleRecalculate(
  db: D1Database,
  body: Record<string, unknown>,
): Promise<Response> {
  const { calendar_id, tasks, dependencies, start_date, deadline } = body;

  if (!calendar_id || typeof calendar_id !== 'string') {
    return json({ error: 'calendar_id is required.' }, 400);
  }
  if (!tasks || !Array.isArray(tasks) || tasks.length === 0) {
    return json({ error: 'tasks array is required and must not be empty.' }, 400);
  }
  if (!start_date && !deadline) {
    return json({ error: 'Either start_date or deadline is required.' }, 400);
  }

  const result = await recalculateSchedule(db, {
    calendar_id: calendar_id as string,
    tasks: tasks as ScheduleTaskInput[],
    dependencies: (dependencies as ScheduleDependencyInput[]) || [],
    start_date: (start_date as string) || '',
    deadline: deadline as string | undefined,
  });

  if (!result.success) {
    return json({ success: false, error: result.error }, 400);
  }

  return json({ success: true, data: result.data });
}
