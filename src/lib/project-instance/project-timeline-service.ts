/**
 * Project Timeline Service — Event Recording & Retrieval
 *
 * Phase 7.4: Timeline, Scheduling, Dependencies, Milestones, and Critical Path
 *
 * Records project and activity events to the project_timeline_events table.
 * Provides retrieval with filtering and pagination for timeline UI display.
 *
 * Reuses (does NOT duplicate):
 *   - Existing Timeline Engine and Audit Engine patterns
 *   - project_timeline_events table (migration 093)
 *
 * Platform Service compliance:
 *   - All operations scoped by company_id
 *   - Chronological ordering by performed_at
 *   - Supports pagination and filtering
 */

import type { ServiceResult, PaginatedResult } from './types';

// ─── Types ────────────────────────────────────────────────────────────────────

export type TimelineEventType =
  | 'project_created'
  | 'project_started'
  | 'project_completed'
  | 'project_on_hold'
  | 'project_cancelled'
  | 'project_resumed'
  | 'schedule_generated'
  | 'schedule_recalculated'
  | 'task_started'
  | 'task_completed'
  | 'task_blocked'
  | 'task_unblocked'
  | 'task_status_changed'
  | 'task_progress_updated'
  | 'task_assigned'
  | 'task_reassigned'
  | 'task_dates_recorded'
  | 'dependency_added'
  | 'dependency_removed'
  | 'dependency_updated'
  | 'milestone_reached'
  | 'milestone_missed'
  | 'milestone_date_changed'
  | 'comment_added'
  | 'document_uploaded'
  | 'document_deleted'
  // Phase 11.3B: Scheduling constraint events
  | 'constraint_set'
  | 'constraint_changed'
  | 'constraint_removed'
  | 'schedule_mode_changed'
  // Phase 11.3C-3: Baseline events
  | 'baseline_set'
  | 'baseline_cleared'
  // Phase 11.3C-4: Constraint conflict notification events
  | 'constraint_conflict_detected'
  | 'constraint_conflict_resolved';

export interface TimelineEvent {
  id: string;
  project_id: string;
  task_id: string | null;
  event_type: TimelineEventType;
  event_title: string;
  event_description: string | null;
  event_data: Record<string, any> | null;
  performed_by: string;
  performed_by_name: string | null;
  performed_at: string;
}

export interface RecordEventInput {
  project_id: string;
  task_id?: string | null;
  event_type: TimelineEventType;
  event_title: string;
  event_description?: string | null;
  event_data?: Record<string, any> | null;
  performed_by: string;
  performed_by_name?: string | null;
}

export interface ListTimelineOptions {
  event_type?: TimelineEventType | TimelineEventType[];
  task_id?: string;
  from_date?: string;
  to_date?: string;
  performed_by?: string;
  page?: number;
  per_page?: number;
}

// ─── Recording Functions ──────────────────────────────────────────────────────

/**
 * Record a single timeline event.
 *
 * @param db - D1 database connection
 * @param companyId - Company isolation
 * @param input - Event details
 * @returns The created event record
 */
export async function recordTimelineEvent(
  db: D1Database,
  companyId: string,
  input: RecordEventInput,
): Promise<ServiceResult<TimelineEvent>> {
  const id = generateId();
  const nowStr = new Date().toISOString().replace('T', ' ').slice(0, 19);
  const eventDataStr = input.event_data ? JSON.stringify(input.event_data) : null;

  await db.prepare(
    `INSERT INTO project_timeline_events
       (id, company_id, project_id, task_id, event_type, event_title, event_description, event_data, performed_by, performed_by_name, performed_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).bind(
    id, companyId, input.project_id, input.task_id || null,
    input.event_type, input.event_title, input.event_description || null,
    eventDataStr, input.performed_by, input.performed_by_name || null, nowStr
  ).run();

  return {
    success: true,
    data: {
      id,
      project_id: input.project_id,
      task_id: input.task_id || null,
      event_type: input.event_type,
      event_title: input.event_title,
      event_description: input.event_description || null,
      event_data: input.event_data || null,
      performed_by: input.performed_by,
      performed_by_name: input.performed_by_name || null,
      performed_at: nowStr,
    },
  };
}

/**
 * Record multiple timeline events in batch (for bulk operations like schedule recalc).
 *
 * @param db - D1 database connection
 * @param companyId - Company isolation
 * @param events - Array of event inputs
 * @returns Number of events recorded
 */
export async function recordTimelineEvents(
  db: D1Database,
  companyId: string,
  events: RecordEventInput[],
): Promise<ServiceResult<{ recorded: number }>> {
  if (events.length === 0) return { success: true, data: { recorded: 0 } };

  const nowStr = new Date().toISOString().replace('T', ' ').slice(0, 19);
  const statements: D1PreparedStatement[] = [];

  for (const input of events) {
    const id = generateId();
    const eventDataStr = input.event_data ? JSON.stringify(input.event_data) : null;

    statements.push(
      db.prepare(
        `INSERT INTO project_timeline_events
           (id, company_id, project_id, task_id, event_type, event_title, event_description, event_data, performed_by, performed_by_name, performed_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).bind(
        id, companyId, input.project_id, input.task_id || null,
        input.event_type, input.event_title, input.event_description || null,
        eventDataStr, input.performed_by, input.performed_by_name || null, nowStr
      )
    );
  }

  // Batch in groups of 100 (D1 limit)
  const BATCH_SIZE = 100;
  for (let i = 0; i < statements.length; i += BATCH_SIZE) {
    const batch = statements.slice(i, i + BATCH_SIZE);
    await db.batch(batch);
  }

  return { success: true, data: { recorded: events.length } };
}

// ─── Retrieval Functions ──────────────────────────────────────────────────────

/**
 * List timeline events for a project with filtering and pagination.
 *
 * @param db - D1 database connection
 * @param companyId - Company isolation
 * @param projectId - The project
 * @param options - Filtering and pagination options
 * @returns Paginated list of timeline events
 */
export async function listTimelineEvents(
  db: D1Database,
  companyId: string,
  projectId: string,
  options: ListTimelineOptions = {},
): Promise<ServiceResult<PaginatedResult<TimelineEvent>>> {
  const page = options.page || 1;
  const perPage = options.per_page || 25;
  const offset = (page - 1) * perPage;

  let whereClause = 'WHERE e.project_id = ? AND e.company_id = ?';
  const params: any[] = [projectId, companyId];

  // Filter by event type(s)
  if (options.event_type) {
    if (Array.isArray(options.event_type)) {
      const placeholders = options.event_type.map(() => '?').join(',');
      whereClause += ` AND e.event_type IN (${placeholders})`;
      params.push(...options.event_type);
    } else {
      whereClause += ' AND e.event_type = ?';
      params.push(options.event_type);
    }
  }

  // Filter by task
  if (options.task_id) {
    whereClause += ' AND e.task_id = ?';
    params.push(options.task_id);
  }

  // Filter by date range
  if (options.from_date) {
    whereClause += ' AND e.performed_at >= ?';
    params.push(options.from_date);
  }
  if (options.to_date) {
    whereClause += ' AND e.performed_at <= ?';
    params.push(options.to_date + ' 23:59:59');
  }

  // Filter by performer
  if (options.performed_by) {
    whereClause += ' AND e.performed_by = ?';
    params.push(options.performed_by);
  }

  // Count total
  const countQuery = `SELECT COUNT(*) as cnt FROM project_timeline_events e ${whereClause}`;
  const countResult = await db.prepare(countQuery).bind(...params).first<any>();
  const total = countResult?.cnt || 0;

  // Fetch page
  const dataQuery = `
    SELECT e.id, e.project_id, e.task_id, e.event_type, e.event_title,
           e.event_description, e.event_data, e.performed_by, e.performed_by_name, e.performed_at
    FROM project_timeline_events e
    ${whereClause}
    ORDER BY e.performed_at DESC
    LIMIT ? OFFSET ?
  `;

  const dataResult = await db.prepare(dataQuery).bind(...params, perPage, offset).all<any>();

  const items: TimelineEvent[] = (dataResult.results || []).map((row: any) => ({
    id: row.id,
    project_id: row.project_id,
    task_id: row.task_id,
    event_type: row.event_type,
    event_title: row.event_title,
    event_description: row.event_description,
    event_data: row.event_data ? JSON.parse(row.event_data) : null,
    performed_by: row.performed_by,
    performed_by_name: row.performed_by_name,
    performed_at: row.performed_at,
  }));

  return {
    success: true,
    data: {
      items,
      total,
      page,
      per_page: perPage,
      total_pages: Math.ceil(total / perPage),
    },
  };
}

/**
 * Get activity-level timeline (events for a specific task).
 *
 * @param db - D1 database connection
 * @param companyId - Company isolation
 * @param projectId - The project
 * @param taskId - The specific task
 * @param limit - Maximum events to return (default 50)
 * @returns Task-level events in chronological order
 */
export async function getActivityTimeline(
  db: D1Database,
  companyId: string,
  projectId: string,
  taskId: string,
  limit: number = 50,
): Promise<ServiceResult<TimelineEvent[]>> {
  const rows = await db.prepare(
    `SELECT id, project_id, task_id, event_type, event_title,
            event_description, event_data, performed_by, performed_by_name, performed_at
     FROM project_timeline_events
     WHERE project_id = ? AND company_id = ? AND task_id = ?
     ORDER BY performed_at DESC
     LIMIT ?`
  ).bind(projectId, companyId, taskId, limit).all<any>();

  const events: TimelineEvent[] = (rows.results || []).map((row: any) => ({
    id: row.id,
    project_id: row.project_id,
    task_id: row.task_id,
    event_type: row.event_type,
    event_title: row.event_title,
    event_description: row.event_description,
    event_data: row.event_data ? JSON.parse(row.event_data) : null,
    performed_by: row.performed_by,
    performed_by_name: row.performed_by_name,
    performed_at: row.performed_at,
  }));

  return { success: true, data: events };
}

/**
 * Get event counts by type for a project (for summary/dashboard).
 *
 * @param db - D1 database connection
 * @param companyId - Company isolation
 * @param projectId - The project
 * @returns Event count per type
 */
export async function getTimelineEventCounts(
  db: D1Database,
  companyId: string,
  projectId: string,
): Promise<ServiceResult<Record<string, number>>> {
  const rows = await db.prepare(
    `SELECT event_type, COUNT(*) as cnt
     FROM project_timeline_events
     WHERE project_id = ? AND company_id = ?
     GROUP BY event_type`
  ).bind(projectId, companyId).all<any>();

  const counts: Record<string, number> = {};
  for (const row of (rows.results || []) as any[]) {
    counts[row.event_type] = row.cnt;
  }

  return { success: true, data: counts };
}

// ─── Convenience Functions for Common Events ──────────────────────────────────

/**
 * Record a schedule recalculation event.
 */
export async function recordScheduleEvent(
  db: D1Database,
  companyId: string,
  projectId: string,
  userId: string,
  userName: string,
  data: { version: number; tasks_updated: number; trigger: string },
): Promise<void> {
  await recordTimelineEvent(db, companyId, {
    project_id: projectId,
    event_type: 'schedule_recalculated',
    event_title: `Schedule recalculated (v${data.version})`,
    event_description: `${data.tasks_updated} tasks updated. Triggered by: ${data.trigger}`,
    event_data: data,
    performed_by: userId,
    performed_by_name: userName,
  });
}

/**
 * Record a dependency change event.
 */
export async function recordDependencyEvent(
  db: D1Database,
  companyId: string,
  projectId: string,
  userId: string,
  userName: string,
  action: 'dependency_added' | 'dependency_removed' | 'dependency_updated',
  data: { predecessor_name: string; successor_name: string; type: string; lag?: number },
): Promise<void> {
  const titles: Record<string, string> = {
    dependency_added: `Dependency added: ${data.predecessor_name} → ${data.successor_name}`,
    dependency_removed: `Dependency removed: ${data.predecessor_name} → ${data.successor_name}`,
    dependency_updated: `Dependency updated: ${data.predecessor_name} → ${data.successor_name}`,
  };

  await recordTimelineEvent(db, companyId, {
    project_id: projectId,
    event_type: action,
    event_title: titles[action],
    event_description: `Type: ${data.type}${data.lag ? `, Lag: ${data.lag} days` : ''}`,
    event_data: data,
    performed_by: userId,
    performed_by_name: userName,
  });
}

/**
 * Record a milestone status change event.
 */
export async function recordMilestoneEvent(
  db: D1Database,
  companyId: string,
  projectId: string,
  taskId: string,
  userId: string,
  userName: string,
  action: 'milestone_reached' | 'milestone_missed' | 'milestone_date_changed',
  data: { milestone_name: string; planned_date?: string; actual_date?: string },
): Promise<void> {
  const titles: Record<string, string> = {
    milestone_reached: `Milestone reached: ${data.milestone_name}`,
    milestone_missed: `Milestone missed: ${data.milestone_name}`,
    milestone_date_changed: `Milestone date changed: ${data.milestone_name}`,
  };

  await recordTimelineEvent(db, companyId, {
    project_id: projectId,
    task_id: taskId,
    event_type: action,
    event_title: titles[action],
    event_description: data.actual_date
      ? `Completed on ${data.actual_date} (planned: ${data.planned_date})`
      : `New planned date: ${data.planned_date}`,
    event_data: data,
    performed_by: userId,
    performed_by_name: userName,
  });
}

/**
 * Record a task status change event.
 */
export async function recordTaskStatusEvent(
  db: D1Database,
  companyId: string,
  projectId: string,
  taskId: string,
  userId: string,
  userName: string,
  data: { task_name: string; from_status: string; to_status: string },
): Promise<void> {
  let eventType: TimelineEventType = 'task_status_changed';
  if (data.to_status === 'in_progress') eventType = 'task_started';
  if (data.to_status === 'completed') eventType = 'task_completed';
  if (data.to_status === 'blocked') eventType = 'task_blocked';

  await recordTimelineEvent(db, companyId, {
    project_id: projectId,
    task_id: taskId,
    event_type: eventType,
    event_title: `${data.task_name}: ${data.from_status} → ${data.to_status}`,
    event_data: data,
    performed_by: userId,
    performed_by_name: userName,
  });
}

// ─── Utility ──────────────────────────────────────────────────────────────────

function generateId(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(21));
  return Array.from(bytes).map(b => b.toString(36)).join('').slice(0, 21);
}
