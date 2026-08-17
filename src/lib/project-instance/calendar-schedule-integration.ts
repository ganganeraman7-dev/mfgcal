/**
 * Calendar-Schedule Integration — Phase 11.2
 *
 * Bridges calendar exception changes to project schedule recalculation.
 * When a calendar exception is created/updated/deleted, affected projects
 * (those using the modified calendar) must recalculate their schedules.
 *
 * DESIGN DECISIONS:
 *   - Only recalculates projects using the affected calendar_id
 *   - Only recalculates active projects (not planning/completed/archived)
 *   - Scoped by company_id (never touches other companies)
 *   - Non-blocking: if one project recalculation fails, others still proceed
 *   - Bulk-loads project IDs to avoid N+1 queries
 */

import { recalculateProjectSchedule } from './project-scheduling-service';

/**
 * Find all active projects using a specific calendar and recalculate their schedules.
 *
 * Called after calendar exception create/update/delete operations.
 *
 * @param db - D1 database connection
 * @param companyId - Company isolation
 * @param calendarId - The calendar that was modified
 * @param userId - Who triggered the change (for audit trail)
 * @returns Summary of recalculation results
 */
export async function recalculateAffectedProjects(
  db: D1Database,
  companyId: string,
  calendarId: string,
  userId: string,
): Promise<{ projects_found: number; projects_recalculated: number; errors: string[] }> {
  // Find all active projects using this calendar within this company
  const result = await db.prepare(
    `SELECT id FROM projects
     WHERE company_id = ? AND calendar_id = ? AND status = 'active'`
  ).bind(companyId, calendarId).all<{ id: string }>();

  const projectIds = result.results || [];

  if (projectIds.length === 0) {
    return { projects_found: 0, projects_recalculated: 0, errors: [] };
  }

  let recalculated = 0;
  const errors: string[] = [];

  // Recalculate each affected project
  for (const project of projectIds) {
    try {
      const scheduleResult = await recalculateProjectSchedule(db, companyId, project.id, userId);
      if (scheduleResult.success) {
        recalculated++;
      } else {
        errors.push(`Project ${project.id}: ${scheduleResult.error || 'Unknown error'}`);
      }
    } catch (e: any) {
      errors.push(`Project ${project.id}: ${e.message || 'Unexpected error'}`);
    }
  }

  return {
    projects_found: projectIds.length,
    projects_recalculated: recalculated,
    errors,
  };
}
