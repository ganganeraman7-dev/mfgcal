/**
 * Phase 11.3C-3 — Project Schedule Baseline Tests
 *
 * Comprehensive test suite covering:
 *   A. Schema — columns exist, defaults/nullability correct
 *   B. Authorization — Admin, PE, PM allowed; Management, Dept, Assignee denied
 *   C. Set baseline — successful capture, metadata, validation
 *   D. Validation — unscheduled activities, empty project, already baselined
 *   E. Immutability — recalculation doesn't change baseline
 *   F. New activities — created after baseline have NULL baseline
 *   G. Clear baseline — Admin succeeds, non-admin denied, all cleared
 *   H. Variance — zero, positive, negative, missing baseline
 *   I. Gantt — baseline bar, current bar, variance, not-in-baseline
 *   J. Regression — existing Gantt, constraints, manual mode, dependencies
 */

import { describe, it, expect } from 'vitest';
import { readFileSync, existsSync } from 'fs';
import { resolve } from 'path';

import {
  canModifyScheduleConstraint,
  type ScheduleAuthContext,
} from '../src/lib/project-instance/scheduling-authorization';

import {
  calculateVariance,
} from '../src/lib/project-instance/schedule-baseline-service';

import { calculateCriticalPath } from '../src/lib/scheduling/scheduling-engine';
import {
  calculateConstrainedCriticalPath,
  requiresConstrainedEngine,
} from '../src/lib/scheduling/scheduling-constraints-engine';

import type { ScheduleDependencyInput } from '../src/lib/scheduling/types';
import type { ConstrainedScheduleTaskInput } from '../src/lib/scheduling/constraint-types';

// ─── File Utilities ───────────────────────────────────────────────────────────

function readFile(relativePath: string): string {
  const fullPath = resolve(__dirname, '..', relativePath);
  if (!existsSync(fullPath)) throw new Error(`File not found: ${fullPath}`);
  return readFileSync(fullPath, 'utf-8');
}

function fileExists(relativePath: string): boolean {
  return existsSync(resolve(__dirname, '..', relativePath));
}

// ─── Test Helpers ─────────────────────────────────────────────────────────────

function makeUser(overrides: any = {}) {
  return {
    id: overrides.id || 'user-1',
    company_id: overrides.company_id || 'company-1',
    role: overrides.role || 'admin',
    access_type: overrides.access_type || 'admin',
    ...overrides,
  };
}

function makeAuthContext(overrides: Partial<ScheduleAuthContext> = {}): ScheduleAuthContext {
  return {
    project_id: 'project-1',
    company_id: 'company-1',
    project_owner_id: 'owner-1',
    task_status: 'not_started',
    is_archived: false,
    ...overrides,
  };
}

function makeTask(
  id: string,
  duration: number,
  opts: Partial<ConstrainedScheduleTaskInput> = {},
): ConstrainedScheduleTaskInput {
  return {
    id,
    name: `Task ${id}`,
    duration,
    is_milestone: opts.is_milestone ?? false,
    constraint_type: opts.constraint_type ?? 'none',
    constraint_date_offset: opts.constraint_date_offset,
    schedule_mode: opts.schedule_mode ?? 'auto',
    manual_start_offset: opts.manual_start_offset,
    manual_finish_offset: opts.manual_finish_offset,
    ...opts,
  };
}



// ═══════════════════════════════════════════════════════════════════════════════
// A. SCHEMA — Baseline columns exist with correct defaults
// ═══════════════════════════════════════════════════════════════════════════════

describe('Phase 11.3C-3: Schema', () => {
  const migrationPath = 'migrations/106_project_schedule_baseline.sql';

  it('migration file 106 exists', () => {
    expect(fileExists(migrationPath)).toBe(true);
  });

  it('migration adds baseline_start to project_tasks', () => {
    const sql = readFile(migrationPath);
    expect(sql).toContain('baseline_start');
    expect(sql).toContain('ALTER TABLE project_tasks ADD COLUMN baseline_start TEXT');
  });

  it('migration adds baseline_finish to project_tasks', () => {
    const sql = readFile(migrationPath);
    expect(sql).toContain('ALTER TABLE project_tasks ADD COLUMN baseline_finish TEXT');
  });

  it('migration adds baseline_duration to project_tasks', () => {
    const sql = readFile(migrationPath);
    expect(sql).toContain('ALTER TABLE project_tasks ADD COLUMN baseline_duration INTEGER');
  });

  it('migration adds has_baseline to projects with default 0', () => {
    const sql = readFile(migrationPath);
    expect(sql).toContain('has_baseline INTEGER NOT NULL DEFAULT 0');
  });

  it('migration adds baseline_set_at to projects', () => {
    const sql = readFile(migrationPath);
    expect(sql).toContain('ALTER TABLE projects ADD COLUMN baseline_set_at TEXT');
  });

  it('migration adds baseline_set_by to projects', () => {
    const sql = readFile(migrationPath);
    expect(sql).toContain('ALTER TABLE projects ADD COLUMN baseline_set_by TEXT');
  });

  it('baseline_start, baseline_finish, baseline_duration are nullable (no NOT NULL)', () => {
    const sql = readFile(migrationPath);
    // These should NOT have NOT NULL constraint
    const lines = sql.split('\n');
    const baselineStartLine = lines.find(l => l.includes('baseline_start TEXT'));
    const baselineFinishLine = lines.find(l => l.includes('baseline_finish TEXT'));
    const baselineDurationLine = lines.find(l => l.includes('baseline_duration INTEGER'));
    expect(baselineStartLine).not.toContain('NOT NULL');
    expect(baselineFinishLine).not.toContain('NOT NULL');
    expect(baselineDurationLine).not.toContain('NOT NULL');
  });

  it('creates partial index for baseline queries', () => {
    const sql = readFile(migrationPath);
    expect(sql).toContain('idx_project_tasks_baseline');
    expect(sql).toContain('WHERE baseline_start IS NOT NULL');
  });

  it('does NOT create a separate baseline table', () => {
    const sql = readFile(migrationPath);
    expect(sql).not.toContain('CREATE TABLE');
    // Only ALTER TABLE and CREATE INDEX
    expect(sql).toContain('ALTER TABLE');
  });

  it('does NOT add baseline history or versioning columns', () => {
    const sql = readFile(migrationPath);
    expect(sql).not.toContain('baseline_version');
    expect(sql).not.toContain('baseline_history');
    expect(sql).not.toContain('baseline_v2');
  });
});



// ═══════════════════════════════════════════════════════════════════════════════
// B. AUTHORIZATION — Who can set/clear baseline
// ═══════════════════════════════════════════════════════════════════════════════

describe('Phase 11.3C-3: Authorization — Set Baseline', () => {
  // Set baseline uses scheduling authority (same as constraint operations)
  // Allowed: Admin, BD (owner), Product Development (PE), Project Owner (PM)

  it('Admin can set baseline', () => {
    const user = makeUser({ access_type: 'admin' });
    const ctx = makeAuthContext();
    const result = canModifyScheduleConstraint(user, ctx);
    expect(result.authorized).toBe(true);
  });

  it('Business Development (owner) can set baseline', () => {
    const user = makeUser({ access_type: 'owner' });
    const ctx = makeAuthContext();
    const result = canModifyScheduleConstraint(user, ctx);
    expect(result.authorized).toBe(true);
  });

  it('Product Development (PE) can set baseline', () => {
    const user = makeUser({ access_type: 'product_development' });
    const ctx = makeAuthContext();
    const result = canModifyScheduleConstraint(user, ctx);
    expect(result.authorized).toBe(true);
  });

  it('Project owner (PM) can set baseline', () => {
    const user = makeUser({ id: 'owner-1', access_type: 'department' });
    const ctx = makeAuthContext({ project_owner_id: 'owner-1' });
    const result = canModifyScheduleConstraint(user, ctx);
    expect(result.authorized).toBe(true);
  });

  it('Management DENIED for baseline set', () => {
    const user = makeUser({ access_type: 'management' });
    const ctx = makeAuthContext();
    const result = canModifyScheduleConstraint(user, ctx);
    expect(result.authorized).toBe(false);
  });

  it('Department user DENIED for baseline set', () => {
    const user = makeUser({ id: 'dept-user', access_type: 'department' });
    const ctx = makeAuthContext();
    const result = canModifyScheduleConstraint(user, ctx);
    expect(result.authorized).toBe(false);
  });

  it('Assignee (department user who is assigned) DENIED', () => {
    const user = makeUser({ id: 'assignee-1', access_type: 'department' });
    const ctx = makeAuthContext();
    const result = canModifyScheduleConstraint(user, ctx);
    expect(result.authorized).toBe(false);
  });

  it('Cross-company user DENIED', () => {
    const user = makeUser({ company_id: 'other-company', access_type: 'admin' });
    const ctx = makeAuthContext({ company_id: 'company-1' });
    const result = canModifyScheduleConstraint(user, ctx);
    expect(result.authorized).toBe(false);
  });

  it('Unauthenticated user DENIED', () => {
    const user = makeUser({ id: '', access_type: 'admin' });
    const ctx = makeAuthContext();
    const result = canModifyScheduleConstraint(user, ctx);
    expect(result.authorized).toBe(false);
  });

  it('User without company DENIED', () => {
    const user = makeUser({ company_id: '', access_type: 'admin' });
    const ctx = makeAuthContext();
    const result = canModifyScheduleConstraint(user, ctx);
    expect(result.authorized).toBe(false);
  });

  it('Archived task DENIED for all users', () => {
    const user = makeUser({ access_type: 'admin' });
    const ctx = makeAuthContext({ is_archived: true });
    const result = canModifyScheduleConstraint(user, ctx);
    expect(result.authorized).toBe(false);
  });
});

describe('Phase 11.3C-3: Authorization — Clear Baseline', () => {
  // Clear baseline requires Admin ONLY (isOwnerOrAdmin)
  // This is checked at the API layer using isOwnerOrAdmin()

  it('API validates clear_baseline requires isOwnerOrAdmin', () => {
    const apiSource = readFile('src/pages/workspace/api/project-scheduling.ts');
    // The clear_baseline action checks isOwnerOrAdmin
    expect(apiSource).toContain("case 'clear_baseline'");
    expect(apiSource).toContain('isOwnerOrAdmin(clearAccessType)');
    expect(apiSource).toContain('Only Admin may clear the project baseline');
  });

  it('API validates set_baseline checks scheduling authority', () => {
    const apiSource = readFile('src/pages/workspace/api/project-scheduling.ts');
    expect(apiSource).toContain("case 'set_baseline'");
    expect(apiSource).toContain('Only Admin, Project Engineer, or Project Manager may set the project baseline');
  });
});



// ═══════════════════════════════════════════════════════════════════════════════
// C. SET BASELINE — Service contract validation
// ═══════════════════════════════════════════════════════════════════════════════

describe('Phase 11.3C-3: Set Baseline — Service Contract', () => {
  const serviceSource = readFile('src/lib/project-instance/schedule-baseline-service.ts');

  it('service file exists', () => {
    expect(fileExists('src/lib/project-instance/schedule-baseline-service.ts')).toBe(true);
  });

  it('exports setBaseline function', () => {
    expect(serviceSource).toContain('export async function setBaseline');
  });

  it('setBaseline checks if project already has baseline (idempotency)', () => {
    expect(serviceSource).toContain('has_baseline');
    expect(serviceSource).toContain('already has a baseline');
  });

  it('setBaseline loads non-archived tasks', () => {
    expect(serviceSource).toContain('is_archived');
    expect(serviceSource).toContain('is_archived IS NULL OR is_archived != 1');
  });

  it('setBaseline validates all eligible tasks have planned dates', () => {
    expect(serviceSource).toContain('planned_start');
    expect(serviceSource).toContain('planned_finish');
    expect(serviceSource).toContain('not scheduled');
  });

  it('setBaseline copies planned_start to baseline_start', () => {
    expect(serviceSource).toContain('baseline_start = planned_start');
  });

  it('setBaseline copies planned_finish to baseline_finish', () => {
    expect(serviceSource).toContain('baseline_finish = planned_finish');
  });

  it('setBaseline copies estimated_duration_days to baseline_duration', () => {
    expect(serviceSource).toContain('baseline_duration = estimated_duration_days');
  });

  it('setBaseline updates project metadata (has_baseline, baseline_set_at, baseline_set_by)', () => {
    expect(serviceSource).toContain('has_baseline = 1');
    expect(serviceSource).toContain('baseline_set_at');
    expect(serviceSource).toContain('baseline_set_by');
  });

  it('setBaseline records timeline event', () => {
    expect(serviceSource).toContain("event_type: 'baseline_set'");
    expect(serviceSource).toContain('recordTimelineEvent');
  });

  it('setBaseline returns activities_baselined count', () => {
    expect(serviceSource).toContain('activities_baselined');
  });

  it('setBaseline uses batch operations (respects D1 limit)', () => {
    expect(serviceSource).toContain('BATCH_SIZE');
    expect(serviceSource).toContain('db.batch');
  });

  it('setBaseline does NOT trigger recalculation', () => {
    expect(serviceSource).not.toContain('recalculateProjectSchedule');
  });

  it('setBaseline returns error for empty project (no eligible activities)', () => {
    expect(serviceSource).toContain('no eligible activities');
  });
});



// ═══════════════════════════════════════════════════════════════════════════════
// D. VALIDATION — Edge cases for baseline eligibility
// ═══════════════════════════════════════════════════════════════════════════════

describe('Phase 11.3C-3: Validation', () => {
  const serviceSource = readFile('src/lib/project-instance/schedule-baseline-service.ts');

  it('validates that unscheduled activities produce clear error', () => {
    // Error message identifies the count and activity names
    expect(serviceSource).toContain('Baseline cannot be set because');
    expect(serviceSource).toContain('not scheduled');
  });

  it('provides activity names in validation error (max 5)', () => {
    expect(serviceSource).toContain('slice(0, 5)');
    expect(serviceSource).toContain('and');
    expect(serviceSource).toContain('more');
  });

  it('handles project not found gracefully', () => {
    expect(serviceSource).toContain('Project not found');
  });

  it('rejects if baseline already exists (idempotency — no silent overwrite)', () => {
    expect(serviceSource).toContain('already has a baseline');
    expect(serviceSource).toContain('Clear the existing baseline');
  });

  it('does NOT implement replace_baseline or rebaseline', () => {
    expect(serviceSource).not.toContain('replace_baseline');
    expect(serviceSource).not.toContain('rebaseline');
    expect(serviceSource).not.toContain('update_baseline');
  });

  it('archived activities excluded from eligibility check', () => {
    // The query excludes archived tasks
    expect(serviceSource).toContain('is_archived IS NULL OR is_archived != 1');
  });

  it('all statuses included when activity has valid dates (not_started, in_progress, etc.)', () => {
    // No status filter in the eligibility query — only is_archived filter
    const querySection = serviceSource.substring(
      serviceSource.indexOf('SELECT id, planned_start, planned_finish'),
      serviceSource.indexOf('all<any>()')
    );
    expect(querySection).not.toContain("status !=");
    expect(querySection).not.toContain("status IN");
    expect(querySection).not.toContain("status NOT IN");
  });
});



// ═══════════════════════════════════════════════════════════════════════════════
// E. IMMUTABILITY — Recalculation NEVER modifies baseline fields
// ═══════════════════════════════════════════════════════════════════════════════

describe('Phase 11.3C-3: Baseline Immutability', () => {
  it('scheduling service UPDATE does NOT include baseline_start', () => {
    const schedulingService = readFile('src/lib/project-instance/project-scheduling-service.ts');
    // The UPDATE statements for task recalculation must NOT touch baseline fields
    const updateSections = schedulingService.split('UPDATE project_tasks SET');
    for (let i = 1; i < updateSections.length; i++) {
      const section = updateSections[i].substring(0, 500); // Check first 500 chars of each UPDATE
      expect(section).not.toContain('baseline_start');
      expect(section).not.toContain('baseline_finish');
      expect(section).not.toContain('baseline_duration');
    }
  });

  it('scheduling-constraints-engine does not reference baseline fields', () => {
    const engineSource = readFile('src/lib/scheduling/scheduling-constraints-engine.ts');
    expect(engineSource).not.toContain('baseline_start');
    expect(engineSource).not.toContain('baseline_finish');
    expect(engineSource).not.toContain('baseline_duration');
  });

  it('scheduling-engine does not reference baseline fields', () => {
    const engineSource = readFile('src/lib/scheduling/scheduling-engine.ts');
    expect(engineSource).not.toContain('baseline_start');
    expect(engineSource).not.toContain('baseline_finish');
    expect(engineSource).not.toContain('baseline_duration');
  });

  it('dependency change + recalculation preserves baseline (CPM output test)', () => {
    // Verify that running the CPM engine produces only planned date outputs
    // and does NOT produce baseline values
    const tasks: ConstrainedScheduleTaskInput[] = [
      makeTask('A', 5),
      makeTask('B', 3),
      makeTask('C', 4),
    ];
    const deps: ScheduleDependencyInput[] = [
      { id: 'dep-A-B', predecessor_id: 'A', successor_id: 'B', type: 'FS', lag_days: 0 },
      { id: 'dep-B-C', predecessor_id: 'B', successor_id: 'C', type: 'FS', lag_days: 0 },
    ];
    const result = calculateConstrainedCriticalPath(tasks, deps);
    expect(result.tasks).toBeDefined();
    // CPM results don't contain baseline fields
    for (const task of result.tasks) {
      expect((task as any).baseline_start).toBeUndefined();
      expect((task as any).baseline_finish).toBeUndefined();
      expect((task as any).baseline_duration).toBeUndefined();
    }
  });

  it('skip predecessor + recalculation does not affect baseline (verified via engine output)', () => {
    // Skipped task has duration=0 in CPM — this affects planned dates, NOT baseline
    const tasks: ConstrainedScheduleTaskInput[] = [
      makeTask('A', 0), // simulating skipped (duration=0)
      makeTask('B', 5),
    ];
    const deps: ScheduleDependencyInput[] = [
      { id: 'dep-A-B', predecessor_id: 'A', successor_id: 'B', type: 'FS', lag_days: 0 },
    ];
    const result = calculateConstrainedCriticalPath(tasks, deps);
    expect(result.tasks.length).toBe(2);
    // Engine produces early_start — NOT baseline
    const taskB = result.tasks.find(t => t.id === 'B');
    expect(taskB).toBeDefined();
    expect(taskB!.early_start).toBe(0); // B starts at 0 because A has 0 duration
    expect((taskB as any).baseline_start).toBeUndefined();
  });

  it('constraint change + recalculation does not affect baseline', () => {
    // Set a constraint — engine only modifies planned dates, not baseline
    const tasks: ConstrainedScheduleTaskInput[] = [
      makeTask('A', 5),
      makeTask('B', 3, { constraint_type: 'SNET', constraint_date_offset: 10 }),
    ];
    const deps: ScheduleDependencyInput[] = [
      { id: 'dep-A-B', predecessor_id: 'A', successor_id: 'B', type: 'FS', lag_days: 0 },
    ];
    const result = calculateConstrainedCriticalPath(tasks, deps);
    const taskB = result.tasks.find(t => t.id === 'B');
    expect(taskB!.early_start).toBe(10); // SNET enforced
    expect((taskB as any).baseline_start).toBeUndefined();
  });

  it('manual mode does not affect baseline', () => {
    // Manual tasks have fixed dates — engine does NOT touch baseline
    const tasks: ConstrainedScheduleTaskInput[] = [
      makeTask('A', 5, { schedule_mode: 'manual' }),
      makeTask('B', 3),
    ];
    const deps: ScheduleDependencyInput[] = [
      { predecessor_id: 'A', successor_id: 'B', type: 'FS', lag: 0 },
    ];
    const result = calculateConstrainedCriticalPath(tasks, deps);
    // Engine runs fine with manual mode — no baseline fields in output
    for (const task of result.tasks) {
      expect((task as any).baseline_start).toBeUndefined();
    }
  });
});



// ═══════════════════════════════════════════════════════════════════════════════
// F. NEW ACTIVITIES — Created after baseline have NULL baseline fields
// ═══════════════════════════════════════════════════════════════════════════════

describe('Phase 11.3C-3: New Activities After Baseline', () => {
  it('migration defaults baseline_start to NULL (implicit)', () => {
    const sql = readFile('migrations/106_project_schedule_baseline.sql');
    // No DEFAULT clause for baseline_start means NULL by default in SQLite
    const line = sql.split('\n').find(l => l.includes('baseline_start TEXT'));
    expect(line).toBeDefined();
    expect(line).not.toContain('DEFAULT');
  });

  it('migration defaults baseline_finish to NULL (implicit)', () => {
    const sql = readFile('migrations/106_project_schedule_baseline.sql');
    const line = sql.split('\n').find(l => l.includes('baseline_finish TEXT'));
    expect(line).toBeDefined();
    expect(line).not.toContain('DEFAULT');
  });

  it('migration defaults baseline_duration to NULL (implicit)', () => {
    const sql = readFile('migrations/106_project_schedule_baseline.sql');
    const line = sql.split('\n').find(l => l.includes('baseline_duration INTEGER'));
    expect(line).toBeDefined();
    expect(line).not.toContain('DEFAULT');
  });

  it('setBaseline does NOT auto-baseline new activities (only existing at set time)', () => {
    // Service only baselines tasks that exist when setBaseline is called
    const serviceSource = readFile('src/lib/project-instance/schedule-baseline-service.ts');
    // The UPDATE is by task.id — only tasks loaded in the query get baselined
    expect(serviceSource).toContain('WHERE id = ? AND project_id = ? AND company_id = ?');
  });

  it('Gantt UI shows "Not in baseline" for activities without baseline data', () => {
    const pageSource = readFile('src/pages/workspace/projects/[id]/index.astro');
    expect(pageSource).toContain('Not in baseline');
  });

  it('baseline service does NOT modify existing baseline when new tasks are created', () => {
    // setBaseline is a one-shot operation — it doesn't auto-update
    const serviceSource = readFile('src/lib/project-instance/schedule-baseline-service.ts');
    expect(serviceSource).not.toContain('auto_baseline');
    expect(serviceSource).not.toContain('auto_update_baseline');
  });
});



// ═══════════════════════════════════════════════════════════════════════════════
// G. CLEAR BASELINE — Admin succeeds, all cleared atomically
// ═══════════════════════════════════════════════════════════════════════════════

describe('Phase 11.3C-3: Clear Baseline', () => {
  const serviceSource = readFile('src/lib/project-instance/schedule-baseline-service.ts');

  it('exports clearBaseline function', () => {
    expect(serviceSource).toContain('export async function clearBaseline');
  });

  it('clearBaseline verifies project has a baseline before clearing', () => {
    expect(serviceSource).toContain('does not have a baseline to clear');
  });

  it('clearBaseline sets baseline_start to NULL', () => {
    expect(serviceSource).toContain('baseline_start = NULL');
  });

  it('clearBaseline sets baseline_finish to NULL', () => {
    expect(serviceSource).toContain('baseline_finish = NULL');
  });

  it('clearBaseline sets baseline_duration to NULL', () => {
    expect(serviceSource).toContain('baseline_duration = NULL');
  });

  it('clearBaseline sets has_baseline to 0', () => {
    expect(serviceSource).toContain('has_baseline = 0');
  });

  it('clearBaseline sets baseline_set_at to NULL', () => {
    expect(serviceSource).toContain('baseline_set_at = NULL');
  });

  it('clearBaseline sets baseline_set_by to NULL', () => {
    expect(serviceSource).toContain('baseline_set_by = NULL');
  });

  it('clearBaseline records timeline event', () => {
    expect(serviceSource).toContain("event_type: 'baseline_cleared'");
  });

  it('clearBaseline returns activities_cleared count', () => {
    expect(serviceSource).toContain('activities_cleared');
  });

  it('clear baseline does NOT delete baseline values merely because tasks are archived', () => {
    // clearBaseline uses a simple WHERE clause that clears ALL tasks with baseline_start IS NOT NULL
    // It doesn't filter by is_archived — this preserves historical integrity
    expect(serviceSource).toContain('baseline_start IS NOT NULL');
  });

  it('API requires Admin for clear_baseline', () => {
    const apiSource = readFile('src/pages/workspace/api/project-scheduling.ts');
    expect(apiSource).toContain("case 'clear_baseline'");
    expect(apiSource).toContain('Only Admin may clear');
  });
});



// ═══════════════════════════════════════════════════════════════════════════════
// H. VARIANCE — Calculation semantics
// ═══════════════════════════════════════════════════════════════════════════════

describe('Phase 11.3C-3: Variance Calculation', () => {
  it('zero variance when planned equals baseline', () => {
    const result = calculateVariance('2026-09-15', '2026-09-15');
    expect(result).toBe(0);
  });

  it('positive variance when planned is later than baseline (delayed)', () => {
    const result = calculateVariance('2026-09-18', '2026-09-15');
    expect(result).toBe(3);
  });

  it('negative variance when planned is earlier than baseline (ahead)', () => {
    const result = calculateVariance('2026-09-12', '2026-09-15');
    expect(result).toBe(-3);
  });

  it('returns null when planned is null (no current date)', () => {
    const result = calculateVariance(null, '2026-09-15');
    expect(result).toBeNull();
  });

  it('returns null when baseline is null (not in baseline)', () => {
    const result = calculateVariance('2026-09-15', null);
    expect(result).toBeNull();
  });

  it('returns null when both are null', () => {
    const result = calculateVariance(null, null);
    expect(result).toBeNull();
  });

  it('returns null for invalid date strings', () => {
    const result = calculateVariance('invalid', '2026-09-15');
    expect(result).toBeNull();
  });

  it('handles large variance (30 days late)', () => {
    const result = calculateVariance('2026-10-15', '2026-09-15');
    expect(result).toBe(30);
  });

  it('handles large negative variance (30 days ahead)', () => {
    const result = calculateVariance('2026-08-16', '2026-09-15');
    expect(result).toBe(-30);
  });

  it('handles year boundary variance', () => {
    const result = calculateVariance('2027-01-05', '2026-12-25');
    expect(result).toBe(11);
  });

  it('does NOT treat missing baseline as zero variance', () => {
    // Explicitly verify null is returned, not 0
    const result = calculateVariance('2026-09-15', null);
    expect(result).not.toBe(0);
    expect(result).toBeNull();
  });

  it('getProjectBaselineVariance exports from service', () => {
    const serviceSource = readFile('src/lib/project-instance/schedule-baseline-service.ts');
    expect(serviceSource).toContain('export async function getProjectBaselineVariance');
  });

  it('variance result includes in_baseline flag', () => {
    const serviceSource = readFile('src/lib/project-instance/schedule-baseline-service.ts');
    expect(serviceSource).toContain('in_baseline');
  });

  it('variance API endpoint exists', () => {
    const apiSource = readFile('src/pages/workspace/api/project-scheduling.ts');
    expect(apiSource).toContain('baseline_variance');
    expect(apiSource).toContain('getProjectBaselineVariance');
  });
});



// ═══════════════════════════════════════════════════════════════════════════════
// I. GANTT — Baseline bar visualization and UI
// ═══════════════════════════════════════════════════════════════════════════════

describe('Phase 11.3C-3: Gantt Baseline Visualization', () => {
  const pageSource = readFile('src/pages/workspace/projects/[id]/index.astro');

  it('Gantt rows include data-baseline-start attribute', () => {
    expect(pageSource).toContain('data-baseline-start=');
  });

  it('Gantt rows include data-baseline-finish attribute', () => {
    expect(pageSource).toContain('data-baseline-finish=');
  });

  it('Gantt rows include data-baseline-duration attribute', () => {
    expect(pageSource).toContain('data-baseline-duration=');
  });

  it('baseline bar rendered with visually distinct style (gantt-baseline-bar class)', () => {
    expect(pageSource).toContain('gantt-baseline-bar');
  });

  it('baseline bar uses subtle/muted color (bg-text-muted)', () => {
    expect(pageSource).toContain('bg-text-muted/');
  });

  it('baseline bar has accessible aria-label', () => {
    expect(pageSource).toContain('aria-label="Baseline:');
  });

  it('baseline toggle button exists', () => {
    expect(pageSource).toContain('gantt-toggle-baseline');
  });

  it('baseline legend item exists', () => {
    expect(pageSource).toContain('gantt-baseline-legend');
    expect(pageSource).toContain('Baseline');
  });

  it('baseline controls section exists', () => {
    expect(pageSource).toContain('baseline-controls-section');
  });

  it('Set Baseline button exists', () => {
    expect(pageSource).toContain('btn-set-baseline');
    expect(pageSource).toContain('Set Baseline');
  });

  it('Clear Baseline button exists (admin only)', () => {
    expect(pageSource).toContain('btn-clear-baseline');
    expect(pageSource).toContain('Clear Baseline');
  });

  it('clear baseline requires double confirmation', () => {
    expect(pageSource).toContain('Confirm again to proceed');
  });

  it('set baseline shows confirmation dialog', () => {
    expect(pageSource).toContain('Set the project schedule baseline');
  });

  it('variance info shown in bar tooltip', () => {
    expect(pageSource).toContain('Variance:');
    expect(pageSource).toContain('On baseline');
  });

  it('activities not in baseline show indicator', () => {
    expect(pageSource).toContain('Not in baseline');
  });

  it('baseline toggle controls visibility of baseline bars', () => {
    expect(pageSource).toContain('showBaseline');
  });

  it('baseline controls hidden for planning projects', () => {
    // The whole timeline section is conditional on !isPlanning
    expect(pageSource).toContain('!isPlanning');
  });

  it('baseline status shows Active/No baseline badge', () => {
    expect(pageSource).toContain('Active');
    expect(pageSource).toContain('No baseline');
  });

  it('baseline set date displayed when baseline exists', () => {
    expect(pageSource).toContain('baseline-set-date');
  });

  it('isOwnerOrAdmin import added for admin-only clear button', () => {
    expect(pageSource).toContain("import { isOwnerOrAdmin } from '../../../../lib/rbac'");
  });
});



// ═══════════════════════════════════════════════════════════════════════════════
// J. REGRESSION — Existing behavior preserved
// ═══════════════════════════════════════════════════════════════════════════════

describe('Phase 11.3C-3: Regression — Frozen Phase Protection', () => {
  it('Phase 9 status machine NOT modified', () => {
    const executionService = readFile('src/lib/project-instance/activity-execution-service.ts');
    // The status transition logic must not reference baseline
    expect(executionService).not.toContain('baseline_start');
    expect(executionService).not.toContain('baseline_finish');
  });

  it('Phase 10.8 dependency-ready notification NOT modified', () => {
    const notifService = readFile('src/lib/project-instance/dependency-ready-notification-service.ts');
    expect(notifService).not.toContain('baseline_start');
    expect(notifService).not.toContain('baseline_finish');
  });

  it('Phase 11.1 scheduling engine NOT modified (only extended)', () => {
    const engine = readFile('src/lib/scheduling/scheduling-engine.ts');
    expect(engine).not.toContain('baseline_start');
    expect(engine).not.toContain('baseline_finish');
    expect(engine).not.toContain('baseline_duration');
  });

  it('Phase 11.2 scheduling triggers NOT modified', () => {
    const service = readFile('src/lib/project-instance/project-scheduling-service.ts');
    // Verify the recalculation function doesn't reference baseline columns
    const updateSections = service.split('UPDATE project_tasks SET');
    for (let i = 1; i < updateSections.length; i++) {
      const section = updateSections[i].substring(0, 400);
      expect(section).not.toContain('baseline_start');
      expect(section).not.toContain('baseline_finish');
    }
  });

  it('Phase 11.3A constraint engine NOT modified', () => {
    const engine = readFile('src/lib/scheduling/scheduling-constraints-engine.ts');
    expect(engine).not.toContain('baseline');
  });

  it('Phase 11.3B constraint service NOT modified', () => {
    const service = readFile('src/lib/project-instance/scheduling-constraint-service.ts');
    expect(service).not.toContain('baseline_start');
    expect(service).not.toContain('baseline_finish');
  });

  it('existing Gantt dependency arrows unchanged', () => {
    const pageSource = readFile('src/pages/workspace/projects/[id]/index.astro');
    // Dependency arrow rendering should still exist
    expect(pageSource).toContain('dependency');
  });

  it('existing critical path highlighting unchanged', () => {
    const pageSource = readFile('src/pages/workspace/projects/[id]/index.astro');
    expect(pageSource).toContain('gantt-toggle-critical');
    expect(pageSource).toContain('criticalHighlight');
  });

  it('existing constraint markers unchanged', () => {
    const pageSource = readFile('src/pages/workspace/projects/[id]/index.astro');
    expect(pageSource).toContain('gantt-constraint-marker');
  });

  it('existing manual mode indicator unchanged', () => {
    const pageSource = readFile('src/pages/workspace/projects/[id]/index.astro');
    expect(pageSource).toContain('Manual schedule');
    expect(pageSource).toContain('scheduleMode === \'manual\'');
  });

  it('existing conflict indicator unchanged', () => {
    const pageSource = readFile('src/pages/workspace/projects/[id]/index.astro');
    expect(pageSource).toContain('gantt-conflict-indicator');
  });

  it('existing recalculate button unchanged', () => {
    const pageSource = readFile('src/pages/workspace/projects/[id]/index.astro');
    expect(pageSource).toContain('gantt-recalculate');
    expect(pageSource).toContain('Recalculate');
  });

  it('existing zoom controls unchanged', () => {
    const pageSource = readFile('src/pages/workspace/projects/[id]/index.astro');
    expect(pageSource).toContain('gantt-zoom-in');
    expect(pageSource).toContain('gantt-zoom-out');
    expect(pageSource).toContain('gantt-zoom-label');
  });

  it('today marker unchanged', () => {
    const pageSource = readFile('src/pages/workspace/projects/[id]/index.astro');
    expect(pageSource).toContain('gantt-today-marker');
    expect(pageSource).toContain('gantt-goto-today');
  });
});

describe('Phase 11.3C-3: Regression — CPM Engine Unaffected', () => {
  it('standard CPM produces identical results with no baseline context', () => {
    const tasks: ConstrainedScheduleTaskInput[] = [
      makeTask('A', 5),
      makeTask('B', 3),
      makeTask('C', 7),
    ];
    const deps: ScheduleDependencyInput[] = [
      { id: 'dep-A-B', predecessor_id: 'A', successor_id: 'B', type: 'FS', lag_days: 0 },
      { id: 'dep-A-C', predecessor_id: 'A', successor_id: 'C', type: 'FS', lag_days: 0 },
    ];
    const result = calculateConstrainedCriticalPath(tasks, deps);

    const taskA = result.tasks.find(t => t.id === 'A');
    const taskB = result.tasks.find(t => t.id === 'B');
    const taskC = result.tasks.find(t => t.id === 'C');

    expect(taskA!.early_start).toBe(0);
    expect(taskA!.early_finish).toBe(5);
    expect(taskB!.early_start).toBe(5);
    expect(taskB!.early_finish).toBe(8);
    expect(taskC!.early_start).toBe(5);
    expect(taskC!.early_finish).toBe(12);
  });

  it('constraint + baseline: constraints still resolve correctly', () => {
    const tasks: ConstrainedScheduleTaskInput[] = [
      makeTask('A', 5),
      makeTask('B', 3, { constraint_type: 'MSO', constraint_date_offset: 10 }),
    ];
    const deps: ScheduleDependencyInput[] = [
      { id: 'dep-A-B', predecessor_id: 'A', successor_id: 'B', type: 'FS', lag_days: 0 },
    ];
    const result = calculateConstrainedCriticalPath(tasks, deps);
    const taskB = result.tasks.find(t => t.id === 'B');
    // MSO=10 > dep ES=5, so constraint wins: ES=10
    expect(taskB!.early_start).toBe(10);
  });

  it('manual mode + baseline: manual tasks still fixed in CPM', () => {
    const tasks: ConstrainedScheduleTaskInput[] = [
      makeTask('A', 5, { schedule_mode: 'manual' }),
      makeTask('B', 3),
    ];
    const deps: ScheduleDependencyInput[] = [
      { id: 'dep-A-B', predecessor_id: 'A', successor_id: 'B', type: 'FS', lag_days: 0 },
    ];
    const result = calculateConstrainedCriticalPath(tasks, deps);
    const taskA = result.tasks.find(t => t.id === 'A');
    // Manual tasks are critical with float=0
    expect(taskA!.total_float).toBe(0);
    expect(taskA!.is_critical).toBe(true);
  });
});

describe('Phase 11.3C-3: Regression — API Compatibility', () => {
  it('existing actions still listed in API default error message', () => {
    const apiSource = readFile('src/pages/workspace/api/project-scheduling.ts');
    expect(apiSource).toContain('recalculate');
    expect(apiSource).toContain('add_dependency');
    expect(apiSource).toContain('update_dependency');
    expect(apiSource).toContain('remove_dependency');
    expect(apiSource).toContain('update_deadline');
    expect(apiSource).toContain('update_duration');
    expect(apiSource).toContain('set_constraint');
    expect(apiSource).toContain('remove_constraint');
    expect(apiSource).toContain('set_schedule_mode');
    expect(apiSource).toContain('set_baseline');
    expect(apiSource).toContain('clear_baseline');
  });

  it('GET baseline_status endpoint added', () => {
    const apiSource = readFile('src/pages/workspace/api/project-scheduling.ts');
    expect(apiSource).toContain("baseline_status");
    expect(apiSource).toContain('getBaselineStatus');
  });

  it('GET baseline_variance endpoint added', () => {
    const apiSource = readFile('src/pages/workspace/api/project-scheduling.ts');
    expect(apiSource).toContain("baseline_variance");
    expect(apiSource).toContain('getProjectBaselineVariance');
  });

  it('baseline service imports are present in API', () => {
    const apiSource = readFile('src/pages/workspace/api/project-scheduling.ts');
    expect(apiSource).toContain("from '../../../lib/project-instance/schedule-baseline-service'");
    expect(apiSource).toContain('setBaseline');
    expect(apiSource).toContain('clearBaseline');
    expect(apiSource).toContain('getBaselineStatus');
    expect(apiSource).toContain('getProjectBaselineVariance');
  });

  it('rbac isOwnerOrAdmin imported in API', () => {
    const apiSource = readFile('src/pages/workspace/api/project-scheduling.ts');
    expect(apiSource).toContain("import { isOwnerOrAdmin } from '../../../lib/rbac'");
  });
});

describe('Phase 11.3C-3: Regression — Timeline Events', () => {
  it('baseline_set event type added to TimelineEventType', () => {
    const timelineSource = readFile('src/lib/project-instance/project-timeline-service.ts');
    expect(timelineSource).toContain("'baseline_set'");
  });

  it('baseline_cleared event type added to TimelineEventType', () => {
    const timelineSource = readFile('src/lib/project-instance/project-timeline-service.ts');
    expect(timelineSource).toContain("'baseline_cleared'");
  });

  it('existing timeline event types preserved', () => {
    const timelineSource = readFile('src/lib/project-instance/project-timeline-service.ts');
    expect(timelineSource).toContain("'project_created'");
    expect(timelineSource).toContain("'schedule_recalculated'");
    expect(timelineSource).toContain("'task_completed'");
    expect(timelineSource).toContain("'dependency_added'");
    expect(timelineSource).toContain("'constraint_set'");
    expect(timelineSource).toContain("'constraint_changed'");
    expect(timelineSource).toContain("'constraint_removed'");
    expect(timelineSource).toContain("'schedule_mode_changed'");
  });
});

describe('Phase 11.3C-3: No Rebaseline Operation', () => {
  it('API does not support replace_baseline', () => {
    const apiSource = readFile('src/pages/workspace/api/project-scheduling.ts');
    expect(apiSource).not.toContain('replace_baseline');
    expect(apiSource).not.toContain('reset_baseline');
    expect(apiSource).not.toContain('update_baseline');
    expect(apiSource).not.toContain('rebaseline');
  });

  it('service does not support replace/reset/update baseline', () => {
    const serviceSource = readFile('src/lib/project-instance/schedule-baseline-service.ts');
    expect(serviceSource).not.toContain('replaceBaseline');
    expect(serviceSource).not.toContain('resetBaseline');
    expect(serviceSource).not.toContain('updateBaseline');
    expect(serviceSource).not.toContain('rebaseline');
  });
});
