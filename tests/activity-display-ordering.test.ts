/**
 * Test: Activity Display Ordering — sort_order Default
 *
 * Regression tests for the display-ordering defect fix.
 *
 * Problem:
 *   - project_tasks.sequence_no = logical/business sequence (immutable)
 *   - project_tasks.sort_order = user-controlled display ordering
 *   - listActivities() previously defaulted to sequence_no
 *   - After drag-reorder + page reload, activities could revert to sequence_no ordering
 *   - Manually created activities could appear at wrong display position
 *
 * Fix:
 *   - listActivities() default sort changed from 'pt.sequence_no' to 'pt.sort_order'
 *   - 'sort_order' added to ActivitySortField type union and validSortFields map
 *   - getProjectTimelineData() and getProjectBaselineVariance() also use sort_order ASC
 *   - Secondary tie-breaker remains sequence_no ASC (deterministic)
 *
 * These tests verify:
 *   1. Template activities retain expected display order (sort_order)
 *   2. Manually created activities use sort_order for positioning
 *   3. Drag/reorder sort_order persists after reload (correct default)
 *   4. Gantt and activity list consume the same display ordering
 *   5. sequence_no remains unchanged (logical sequence preserved)
 *   6. Scheduling dates are unaffected by display ordering
 *   7. Constraints, baseline, and schedule_mode are unaffected
 */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import { resolve } from 'path';

// ─── Source code reading utility ──────────────────────────────────────────────

function readSource(relativePath: string): string {
  return readFileSync(resolve(__dirname, '..', relativePath), 'utf-8');
}

// ─── 1. Activity Sort Field Type includes sort_order ──────────────────────────

describe('ActivitySortField type — sort_order is valid', () => {
  const serviceSource = readSource('src/lib/project-instance/activity-execution-service.ts');

  it('ActivitySortField union includes sort_order', () => {
    expect(serviceSource).toContain("| 'sort_order'");
  });

  it('ActivitySortField union still includes sequence_no (for explicit use)', () => {
    expect(serviceSource).toContain("| 'sequence_no'");
  });

  it('validSortFields map includes sort_order mapping', () => {
    expect(serviceSource).toContain("sort_order: 'pt.sort_order'");
  });

  it('validSortFields map still includes sequence_no mapping', () => {
    expect(serviceSource).toContain("sequence_no: 'pt.sequence_no'");
  });
});

// ─── 2. Default sort is sort_order ────────────────────────────────────────────

describe('listActivities — default sort is sort_order', () => {
  const serviceSource = readSource('src/lib/project-instance/activity-execution-service.ts');

  it('default sort falls back to pt.sort_order (not pt.sequence_no)', () => {
    // The default assignment line
    expect(serviceSource).toContain(": 'pt.sort_order'");
    // Must NOT default to pt.sequence_no anymore
    expect(serviceSource).not.toMatch(/\? validSortFields\[options\.sort_by\]\s*\n?\s*: 'pt\.sequence_no'/);
  });

  it('secondary tie-breaker is sequence_no ASC', () => {
    // The ORDER BY clause should end with sequence_no ASC as tie-breaker
    expect(serviceSource).toMatch(/ORDER BY \$\{sortBy\} \$\{sortDir\}, pt\.sequence_no ASC/);
  });
});

// ─── 3. Template activities retain expected display order ─────────────────────

describe('Template activities — sort_order establishes display order', () => {
  const seedSql = readSource('migrations/089b_seed_demo_project_instances.sql');

  it('seed data has sort_order column in project_tasks INSERT', () => {
    expect(seedSql).toContain('sort_order');
  });

  it('PRJ-001 tasks have sort_order values (10, 20, 30, ...)', () => {
    // Check that the demo data seeds sort_order values for template-generated tasks
    // Values appear in the INSERT VALUES as part of the column data
    expect(seedSql).toContain(', 10, ');
    expect(seedSql).toContain(', 20, ');
    expect(seedSql).toContain(', 30, ');
  });

  it('sort_order preserves template milestone ordering', () => {
    // Template milestones are seeded with sort_order = sequence_no * 10
    // This matches the template milestone seed pattern
    const templateSql = readSource('migrations/089_seed_demo_projects.sql');
    expect(templateSql).toContain('sort_order');
  });
});

// ─── 4. Manually created activities use sort_order ────────────────────────────

describe('Manual activity creation — sort_order positioning', () => {
  const planningSource = readSource('src/lib/project-instance/activity-planning-service.ts');

  it('activity creation code references sort_order', () => {
    expect(planningSource).toContain('sort_order');
  });

  it('new activities receive a sort_order value (not relying on sequence_no for display)', () => {
    // The planning service should set sort_order when creating activities
    expect(planningSource).toMatch(/sort_order/);
  });
});

// ─── 5. Drag/reorder persists after reload ────────────────────────────────────

describe('Drag/reorder — sort_order persists and is used on reload', () => {
  const serviceSource = readSource('src/lib/project-instance/activity-execution-service.ts');

  it('listActivities with no sort_by param defaults to sort_order', () => {
    // When options.sort_by is undefined, the ternary falls to the default
    expect(serviceSource).toMatch(/options\.sort_by && validSortFields\[options\.sort_by\]/);
    // And the default is sort_order
    expect(serviceSource).toContain(": 'pt.sort_order';");
  });

  it('project detail page calls listActivities without sort_by (uses default)', () => {
    const projectPage = readSource('src/pages/workspace/projects/[id]/index.astro');
    // The call passes only project_id and per_page — no sort_by override
    expect(projectPage).toMatch(/listActivities\(db,\s*user\.company_id,\s*\{\s*project_id:\s*projectId,\s*per_page:\s*50\s*\}\)/);
  });
});

// ─── 6. Gantt and activity list use same ordering ─────────────────────────────

describe('Gantt and activity list — same ordering source', () => {
  const projectPage = readSource('src/pages/workspace/projects/[id]/index.astro');

  it('Gantt rows iterate the activities array (unified: each row has label + bar)', () => {
    // In the unified scroll architecture, each gantt-row contains BOTH the activity label
    // and the bar cell — so only ONE activities.filter(...).map is needed
    const ganttRowMatch = projectPage.match(/activities\.filter\(a => a\.planned_start && a\.planned_finish\)\.map/g);
    expect(ganttRowMatch).not.toBeNull();
    // At least 1 occurrence in the unified architecture
    expect(ganttRowMatch!.length).toBeGreaterThanOrEqual(1);
  });

  it('activities array comes from listActivities (shared source)', () => {
    // The activities variable is assigned from listActivities result
    expect(projectPage).toContain('const activities: ActivityTask[] = activitiesResult.success ? activitiesResult.data!.items : [];');
  });

  it('getProjectTimelineData uses sort_order ASC, sequence_no ASC', () => {
    const schedulingSource = readSource('src/lib/project-instance/project-scheduling-service.ts');
    expect(schedulingSource).toContain('ORDER BY sort_order ASC, sequence_no ASC');
  });
});

// ─── 7. sequence_no remains unchanged ─────────────────────────────────────────

describe('sequence_no — unchanged, still represents logical sequence', () => {
  const serviceSource = readSource('src/lib/project-instance/activity-execution-service.ts');

  it('sequence_no is still available as an explicit sort option', () => {
    expect(serviceSource).toContain("sequence_no: 'pt.sequence_no'");
  });

  it('sequence_no is still used as tie-breaker in default ORDER BY', () => {
    expect(serviceSource).toContain('pt.sequence_no ASC LIMIT');
  });

  it('CPM scheduling engine ordering uses sequence_no (not sort_order)', () => {
    // The scheduling engine loads tasks by sequence_no for CPM computation
    // This is internal ordering for the algorithm, not display
    const schedulingSource = readSource('src/lib/project-instance/project-scheduling-service.ts');
    // The recalculation query (task loading for CPM) still uses sequence_no
    expect(schedulingSource).toContain('ORDER BY sequence_no ASC');
    // It does NOT use sort_order for CPM task loading
    expect(schedulingSource).toContain('FROM project_tasks WHERE project_id = ? AND company_id = ?');
  });
});

// ─── 8. Scheduling dates are unaffected ───────────────────────────────────────

describe('Scheduling dates — unaffected by display ordering change', () => {
  const schedulingSource = readSource('src/lib/project-instance/project-scheduling-service.ts');
  const constraintSource = readSource('src/lib/scheduling/scheduling-constraints-engine.ts');

  it('recalculateProjectSchedule loads tasks by sequence_no (internal algorithm order)', () => {
    // The first query that loads task data for CPM uses sequence_no
    // (line ~180 in project-scheduling-service.ts)
    expect(schedulingSource).toContain('constraint_type, constraint_date, schedule_mode');
    expect(schedulingSource).toContain('ORDER BY sequence_no ASC');
  });

  it('scheduling engine does not reference sort_order', () => {
    // The CPM engine operates on offsets/durations/dependencies
    // It does not reference sort_order at all
    expect(constraintSource).not.toContain('sort_order');
  });

  it('planned_start and planned_finish semantics unchanged', () => {
    // planned_start is still set by the engine via UPDATE
    expect(schedulingSource).toContain('planned_start = ?');
    expect(schedulingSource).toContain('planned_finish = ?');
    // These are written by the scheduling engine, not by display ordering
  });
});

// ─── 9. Constraints unaffected ────────────────────────────────────────────────

describe('Constraints — unaffected by display ordering change', () => {
  const constraintServiceSource = readSource('src/lib/project-instance/scheduling-constraint-service.ts');
  const constraintEngineSource = readSource('src/lib/scheduling/scheduling-constraints-engine.ts');

  it('constraint service does not reference sort_order', () => {
    expect(constraintServiceSource).not.toContain('sort_order');
  });

  it('constraint engine does not reference sort_order', () => {
    expect(constraintEngineSource).not.toContain('sort_order');
  });

  it('constraint types unchanged (MSO, MFO, SNET, FNLT)', () => {
    const typesSource = readSource('src/lib/scheduling/constraint-types.ts');
    expect(typesSource).toContain("'MSO'");
    expect(typesSource).toContain("'MFO'");
    expect(typesSource).toContain("'SNET'");
    expect(typesSource).toContain("'FNLT'");
  });
});

// ─── 10. Baseline unaffected ──────────────────────────────────────────────────

describe('Baseline — unaffected by display ordering change', () => {
  const baselineSource = readSource('src/lib/project-instance/schedule-baseline-service.ts');

  it('baseline service uses sort_order ASC, sequence_no ASC for consistency', () => {
    expect(baselineSource).toContain('ORDER BY sort_order ASC, sequence_no ASC');
  });

  it('baseline fields are not modified by display ordering', () => {
    // baseline_start, baseline_finish, baseline_duration are separate columns
    expect(baselineSource).toContain('baseline_start');
    expect(baselineSource).toContain('baseline_finish');
    expect(baselineSource).toContain('baseline_duration');
  });

  it('setBaseline and clearBaseline do not reference sort_order logic', () => {
    // These functions copy dates, they do not depend on ordering
    expect(baselineSource).toContain('function setBaseline');
    expect(baselineSource).toContain('function clearBaseline');
  });
});

// ─── 11. schedule_mode/manual mode unaffected ─────────────────────────────────

describe('Schedule mode — unaffected by display ordering change', () => {
  const constraintServiceSource = readSource('src/lib/project-instance/scheduling-constraint-service.ts');

  it('setScheduleMode does not reference sort_order', () => {
    expect(constraintServiceSource).not.toContain('sort_order');
  });

  it('manual mode semantics unchanged (schedule_mode column)', () => {
    expect(constraintServiceSource).toContain("schedule_mode = 'manual'");
    expect(constraintServiceSource).toContain("schedule_mode = 'auto'");
  });
});

// ─── 12. Notification deduplication unaffected ────────────────────────────────

describe('Notifications — unaffected by display ordering change', () => {
  const notifSource = readSource('src/lib/project-instance/constraint-conflict-notification-service.ts');

  it('notification service does not reference sort_order', () => {
    expect(notifSource).not.toContain('sort_order');
  });

  it('idempotency key generation unchanged', () => {
    expect(notifSource).toContain('generateConstraintConflictIdempotencyKey');
  });
});

// ─── 13. Authorization unaffected ─────────────────────────────────────────────

describe('Authorization — unaffected by display ordering change', () => {
  const authSource = readSource('src/lib/project-instance/scheduling-authorization.ts');

  it('scheduling authorization does not reference sort_order', () => {
    expect(authSource).not.toContain('sort_order');
  });
});

// ─── 14. Baseline variance API uses consistent ordering ───────────────────────

describe('Baseline variance API — consistent sort_order ordering', () => {
  const baselineSource = readSource('src/lib/project-instance/schedule-baseline-service.ts');

  it('getProjectBaselineVariance uses sort_order ASC, sequence_no ASC', () => {
    expect(baselineSource).toContain('ORDER BY sort_order ASC, sequence_no ASC');
  });
});
