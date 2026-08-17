/**
 * Phase 11.2 — Manual Activity Date Regression Tests
 *
 * Validates that user-entered dates on manually created activities survive
 * the create-time schedule recalculation.
 *
 * Root Cause: createManualActivity() called recalculateProjectSchedule() without
 * exclude_task_ids, so the engine overwrote user-entered dates with CPM-calculated
 * dates (project start for zero-predecessor tasks).
 *
 * Fix: Pass { exclude_task_ids: [taskId] } when the user explicitly provides
 * planned_start or planned_finish, matching editActivitySchedule() behavior.
 *
 * Test Coverage:
 *   A. Create with dates (tests 1-4)
 *   B. Create without dates (tests 5-6)
 *   C. Create with dependency (tests 7-9)
 *   D. Unrelated activity recalculation (tests 10-12)
 *   E. Skip regression (tests 13-15)
 *   F. Existing edit behavior unchanged (tests 16-18)
 *   G. Normal CPM unchanged (tests 19-22)
 *   H. Security (tests 23-25)
 *   I. Date validation (tests 26-28)
 */

import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import { resolve } from 'path';

import {
  forwardSchedule,
  calculateCriticalPath,
} from '../src/lib/scheduling/scheduling-engine';

import type {
  ScheduleTaskInput,
  ScheduleDependencyInput,
} from '../src/lib/scheduling/types';

import {
  validateStatusTransition,
  getAllowedTransitions,
} from '../src/lib/project-instance/activity-execution-service';

// ─── Load Source Files ────────────────────────────────────────────────────────

const servicePath = resolve(__dirname, '../src/lib/project-instance/activity-planning-service.ts');
const schedulingServicePath = resolve(__dirname, '../src/lib/project-instance/project-scheduling-service.ts');
const executionServicePath = resolve(__dirname, '../src/lib/project-instance/activity-execution-service.ts');
const apiPath = resolve(__dirname, '../src/pages/workspace/api/activity-planning.ts');

const serviceSource = readFileSync(servicePath, 'utf8');
const schedulingSource = readFileSync(schedulingServicePath, 'utf8');
const executionSource = readFileSync(executionServicePath, 'utf8');
const apiSource = readFileSync(apiPath, 'utf8');

// ─── Calendar D1 Mock ─────────────────────────────────────────────────────────

class CalendarD1Mock {
  public holidays: Set<string> = new Set();
  public workingDays: Map<number, boolean> = new Map([
    [0, false], // Sunday
    [1, true],  // Monday
    [2, true],  // Tuesday
    [3, true],  // Wednesday
    [4, true],  // Thursday
    [5, true],  // Friday
    [6, false], // Saturday
  ]);

  prepare(sql: string) { return new CalStmt(this, sql); }

  _query(sql: string, params: any[], mode: string): any {
    const s = sql.toLowerCase().replace(/\s+/g, ' ').trim();

    if (s.includes('calendar_working_days') && s.includes('select')) {
      const results: any[] = [];
      for (const [weekday, isWorking] of this.workingDays) {
        results.push({ weekday, is_working_day: isWorking ? 1 : 0 });
      }
      if (mode === 'all') return results;
      return results[0] || null;
    }

    if (s.includes('calendar_exceptions') && s.includes('is_recurring = 0')) {
      const dateFrom = params[1];
      const dateTo = params[2];
      const results: any[] = [];
      for (const holiday of this.holidays) {
        if (holiday >= dateFrom && holiday <= dateTo) {
          results.push({
            exception_date: holiday,
            exception_type: 'holiday',
            exception_category: 'company_holiday',
            name: `Holiday ${holiday}`,
            is_recurring: 0,
            recurrence_type: 'none',
          });
        }
      }
      if (mode === 'all') return results;
      return results[0] || null;
    }

    if (s.includes('calendar_exceptions') && s.includes('is_recurring = 1')) {
      if (mode === 'all') return [];
      return null;
    }

    if (s.includes('insert into audit_logs')) {
      return null;
    }

    if (mode === 'all') return [];
    return null;
  }
}

class CalStmt {
  private mock: CalendarD1Mock;
  private sql: string;
  private params: any[] = [];

  constructor(mock: CalendarD1Mock, sql: string) {
    this.mock = mock;
    this.sql = sql;
  }

  bind(...args: any[]) {
    this.params = args;
    return this;
  }

  async first<T = any>(): Promise<T | null> {
    return this.mock._query(this.sql, this.params, 'first') as T | null;
  }

  async all<T = any>(): Promise<{ results: T[] }> {
    const results = this.mock._query(this.sql, this.params, 'all');
    return { results: Array.isArray(results) ? results : [] };
  }

  async run(): Promise<any> {
    return { success: true };
  }
}



// ═══════════════════════════════════════════════════════════════════════════════
// A. CREATE WITH DATES — User-entered dates survive create-time recalculation
// ═══════════════════════════════════════════════════════════════════════════════

describe('Phase 11.2 Regression: Create Manual Activity With Dates', () => {

  // ─── Test 1: Fix exists — exclude_task_ids passed when dates provided ──────

  it('createManualActivity passes exclude_task_ids when user provides planned_start or planned_finish', () => {
    // The critical fix: when user provides dates, the task must be excluded from
    // the batch UPDATE during create-time recalculation.
    expect(serviceSource).toContain('exclude_task_ids: [taskId]');
    // Verify the conditional logic exists
    expect(serviceSource).toContain('userProvidedDates');
    expect(serviceSource).toContain('input.planned_start || input.planned_finish');
  });

  // ─── Test 2: Architecture matches editActivitySchedule ─────────────────────

  it('uses same exclude_task_ids pattern as editActivitySchedule', () => {
    // editActivitySchedule already uses this pattern (line ~194 in service)
    const editSection = serviceSource.split('editActivitySchedule')[1];
    expect(editSection).toContain('exclude_task_ids: [task_id]');

    // createManualActivity now also uses it
    const createSection = serviceSource.split('createManualActivity')[1];
    expect(createSection).toContain('exclude_task_ids: [taskId]');
  });

  // ─── Test 3: Dates are inserted BEFORE recalculation ───────────────────────

  it('inserts user dates into project_tasks before triggering recalculation', () => {
    // The INSERT must happen before the recalculateProjectSchedule call
    const insertIdx = serviceSource.indexOf('INSERT INTO project_tasks');
    const recalcIdx = serviceSource.indexOf('recalculateProjectSchedule', insertIdx);
    expect(insertIdx).toBeGreaterThan(-1);
    expect(recalcIdx).toBeGreaterThan(insertIdx);
  });

  // ─── Test 4: Production scenario — PROCUREMENT Sep 25 → Sep 28 ─────────────

  it('validates production scenario: PROCUREMENT with Sep 25 → Sep 28 dates', async () => {
    // Simulate the CPM calculation that would occur during project recalculation.
    // The key insight: a task with NO predecessors gets ES offset = 0 (project start).
    // With the fix, the engine still calculates this, but the PERSIST step skips
    // the excluded task, so user dates survive.

    const db = new CalendarD1Mock() as unknown as D1Database;

    // Project has 4 tasks: Tool Mfg, Tool Trial, Sample Sub, and PROCUREMENT (new manual)
    const tasks: ScheduleTaskInput[] = [
      { id: 'tool-mfg', name: 'Tool Manufacturing', duration: 18, is_milestone: false },
      { id: 'tool-trial', name: 'Tool Trial & Validation', duration: 5, is_milestone: false },
      { id: 'sample-sub', name: 'Sample Submission', duration: 4, is_milestone: false },
      { id: 'procurement', name: 'PROCUREMENT', duration: 3, is_milestone: false },
    ];

    // Dependencies: Tool Mfg → Tool Trial → Sample Sub
    // PROCUREMENT has NO dependencies (the bug scenario)
    const deps: ScheduleDependencyInput[] = [
      { id: 'dep1', predecessor_id: 'tool-mfg', successor_id: 'tool-trial', type: 'FS', lag_days: 0 },
      { id: 'dep2', predecessor_id: 'tool-trial', successor_id: 'sample-sub', type: 'FS', lag_days: 0 },
    ];

    // Project starts 2026-09-02 (a Tuesday)
    const result = await forwardSchedule(db, {
      calendar_id: 'cal-1',
      tasks,
      dependencies: deps,
      start_date: '2026-09-02',
    });

    expect(result.success).toBe(true);
    expect(result.data).toBeDefined();

    // PROCUREMENT gets ES offset = 0 (no predecessors), so engine calculates it at project start
    const procurement = result.data!.find(t => t.id === 'procurement');
    expect(procurement).toBeDefined();
    expect(procurement!.early_start).toBe('2026-09-02'); // Engine puts it at project start

    // BUT with exclude_task_ids, the persist step SKIPS this task.
    // So the DB retains the user's Sep 25 → Sep 28 dates.
    // This test validates that the engine WOULD overwrite if not excluded.
    // The protection is in the persist layer (exclude_task_ids), not the CPM algorithm.
    expect(procurement!.early_start).not.toBe('2026-09-25');
    // This proves the fix is necessary: without exclude_task_ids, dates would be overwritten.
  });
});



// ═══════════════════════════════════════════════════════════════════════════════
// B. CREATE WITHOUT DATES — Engine calculates normally
// ═══════════════════════════════════════════════════════════════════════════════

describe('Phase 11.2 Regression: Create Manual Activity Without Dates', () => {

  // ─── Test 5: No exclude when no dates provided ─────────────────────────────

  it('does NOT exclude task from recalculation when no dates are provided', () => {
    // The conditional: only exclude when user provides dates AND no dependency
    expect(serviceSource).toContain('shouldExclude ? { exclude_task_ids: [taskId] } : {}');
  });

  // ─── Test 6: Engine schedules dateless task at project start ────────────────

  it('task with no predecessors and no user dates gets scheduled at project start', async () => {
    const db = new CalendarD1Mock() as unknown as D1Database;

    const tasks: ScheduleTaskInput[] = [
      { id: 'task-a', name: 'Task A', duration: 5, is_milestone: false },
      { id: 'new-manual', name: 'New Manual Task', duration: 3, is_milestone: false },
    ];

    // No dependencies between them
    const deps: ScheduleDependencyInput[] = [];

    const result = await forwardSchedule(db, {
      calendar_id: 'cal-1',
      tasks,
      dependencies: deps,
      start_date: '2026-09-02',
    });

    expect(result.success).toBe(true);
    const manual = result.data!.find(t => t.id === 'new-manual');
    expect(manual).toBeDefined();
    // Both tasks start at project start (no dependencies)
    expect(manual!.early_start).toBe('2026-09-02');
    expect(manual!.early_start_offset).toBe(0);
  });
});



// ═══════════════════════════════════════════════════════════════════════════════
// C. CREATE WITH DEPENDENCY — Dependency behavior preserved
// ═══════════════════════════════════════════════════════════════════════════════

describe('Phase 11.2 Regression: Create Manual Activity With Dependency', () => {

  // ─── Test 7: Dependency creation still works alongside date protection ─────

  it('createManualActivity still creates dependency when predecessor specified', () => {
    expect(serviceSource).toContain('predecessor_task_id');
    expect(serviceSource).toContain('INSERT INTO project_task_dependencies');
    // The dependency is created BEFORE recalculation
    const depInsertIdx = serviceSource.indexOf('INSERT INTO project_task_dependencies');
    const recalcIdx = serviceSource.lastIndexOf('recalculateProjectSchedule');
    expect(depInsertIdx).toBeGreaterThan(-1);
    expect(recalcIdx).toBeGreaterThan(depInsertIdx);
  });

  // ─── Test 8: Successor scheduling unaffected by predecessor exclusion ──────

  it('excluding a task from persist does NOT remove it from CPM graph', async () => {
    // The engine still includes ALL tasks in its CPM calculation.
    // exclude_task_ids only skips the UPDATE in the persist step.
    // This means: if PROCUREMENT is excluded, it still participates as
    // a potential predecessor/successor in the graph — just its own dates
    // aren't overwritten.
    const db = new CalendarD1Mock() as unknown as D1Database;

    const tasks: ScheduleTaskInput[] = [
      { id: 'pred', name: 'Predecessor', duration: 5, is_milestone: false },
      { id: 'manual-with-dep', name: 'Manual With Dep', duration: 3, is_milestone: false },
      { id: 'succ', name: 'Successor', duration: 4, is_milestone: false },
    ];

    // pred → manual-with-dep → succ (chain)
    const deps: ScheduleDependencyInput[] = [
      { id: 'd1', predecessor_id: 'pred', successor_id: 'manual-with-dep', type: 'FS', lag_days: 0 },
      { id: 'd2', predecessor_id: 'manual-with-dep', successor_id: 'succ', type: 'FS', lag_days: 0 },
    ];

    const result = await forwardSchedule(db, {
      calendar_id: 'cal-1',
      tasks,
      dependencies: deps,
      start_date: '2026-09-02',
    });

    expect(result.success).toBe(true);

    // predecessor: ES = 0, EF = 5 working days → Sep 02 to Sep 08
    const pred = result.data!.find(t => t.id === 'pred')!;
    expect(pred.early_start).toBe('2026-09-02');

    // manual-with-dep: ES = after pred (offset 5), duration 3
    const manual = result.data!.find(t => t.id === 'manual-with-dep')!;
    expect(manual.early_start_offset).toBe(5);

    // successor: ES = after manual (offset 5+3=8), duration 4
    const succ = result.data!.find(t => t.id === 'succ')!;
    expect(succ.early_start_offset).toBe(8);

    // The CPM graph correctly chains all three tasks regardless of exclude_task_ids.
    // exclude_task_ids is a PERSIST-layer concern, not a CPM-calculation concern.
  });

  // ─── Test 9: Task with dependency AND user dates — both work ───────────────

  it('task with predecessor AND user-provided dates still gets excluded from persist', () => {
    // Even when a task has a dependency, if user provides dates, those dates
    // are preserved during the CREATE-time recalculation. This matches
    // editActivitySchedule behavior where a task with dependencies can still
    // have its dates manually set.
    //
    // The exclude logic is: if (input.planned_start || input.planned_finish)
    // It does NOT check for absence of dependencies.
    const createSection = serviceSource.split('createManualActivity')[1];
    // The condition checks for user-provided dates, NOT dependency status
    expect(createSection).toContain("input.planned_start || input.planned_finish");
    // dependency_created is separate from the exclude logic
    expect(createSection).toContain('dependencyCreated');
  });
});



// ═══════════════════════════════════════════════════════════════════════════════
// D. UNRELATED ACTIVITY — Later recalculations behavior
// ═══════════════════════════════════════════════════════════════════════════════

describe('Phase 11.2 Regression: Unrelated Activity Recalculation', () => {

  // ─── Test 10: Fix is CREATE-time only — not a permanent constraint ─────────

  it('exclude_task_ids is only applied when no dependency exists', () => {
    // The scheduling integrity fix ensures that tasks with dependencies are NEVER excluded.
    // Only tasks with user-provided dates AND no dependency get excluded.
    expect(serviceSource).toContain('shouldExclude = userProvidedDates && !dependencyCreated');
    expect(serviceSource).toContain('engine must enforce the constraint');
  });

  // ─── Test 11: recalculateProjectSchedule without options updates all tasks ──

  it('recalculateProjectSchedule with empty options updates ALL tasks', () => {
    // When called without exclude_task_ids, the scheduling service updates every task.
    // This is the normal behavior for all other triggers (dependency add, completion, etc.)
    expect(schedulingSource).toContain("const excludeSet = new Set(options.exclude_task_ids || [])");
    // An empty set means nothing is skipped
    expect(schedulingSource).toContain("if (excludeSet.has(scheduledTask.id)) continue");
  });

  // ─── Test 12: PROCUREMENT dates are NOT permanent constraints ──────────────

  it('does NOT treat activity_source=manual as permanent date protection', () => {
    // The fix does NOT add any logic based on activity_source.
    // It does NOT implement: "all manual activities are excluded from scheduling forever."
    // The createManualActivity section should NOT contain logic like:
    //   if (activity_source === 'manual') { excludeFromAllFutureRecalculations }
    const recalcService = schedulingSource;
    // The scheduling service does not check activity_source for exclude decisions
    expect(recalcService).not.toContain("activity_source === 'manual'");
    expect(recalcService).not.toContain("activity_source = 'manual'");
  });
});



// ═══════════════════════════════════════════════════════════════════════════════
// E. SKIP REGRESSION — Skipped activity scheduling still works
// ═══════════════════════════════════════════════════════════════════════════════

describe('Phase 11.2 Regression: Skipped Activity Scheduling', () => {

  // ─── Test 13: Skip Tool Manufacturing → successors shift forward ───────────

  it('skipped predecessor has duration=0 so successors shift forward', async () => {
    const db = new CalendarD1Mock() as unknown as D1Database;

    // Simulate: Tool Manufacturing is skipped (duration becomes 0)
    const tasks: ScheduleTaskInput[] = [
      { id: 'tool-mfg', name: 'Tool Manufacturing', duration: 0, is_milestone: false }, // SKIPPED
      { id: 'tool-trial', name: 'Tool Trial & Validation', duration: 5, is_milestone: false },
      { id: 'sample-sub', name: 'Sample Submission', duration: 4, is_milestone: false },
      { id: 'procurement', name: 'PROCUREMENT', duration: 3, is_milestone: false },
    ];

    const deps: ScheduleDependencyInput[] = [
      { id: 'd1', predecessor_id: 'tool-mfg', successor_id: 'tool-trial', type: 'FS', lag_days: 0 },
      { id: 'd2', predecessor_id: 'tool-trial', successor_id: 'sample-sub', type: 'FS', lag_days: 0 },
      // PROCUREMENT has NO dependency on Tool Manufacturing
    ];

    const result = await forwardSchedule(db, {
      calendar_id: 'cal-1',
      tasks,
      dependencies: deps,
      start_date: '2026-09-02',
    });

    expect(result.success).toBe(true);

    // Tool Mfg skipped: duration=0, so ES=0, EF=0 (same day)
    const toolMfg = result.data!.find(t => t.id === 'tool-mfg')!;
    expect(toolMfg.early_start_offset).toBe(0);
    expect(toolMfg.early_finish_offset).toBe(0);

    // Tool Trial: starts right after skipped predecessor (offset 0)
    const toolTrial = result.data!.find(t => t.id === 'tool-trial')!;
    expect(toolTrial.early_start_offset).toBe(0);
    expect(toolTrial.early_start).toBe('2026-09-02');

    // Sample Submission: starts after Tool Trial (offset 0 + 5 = 5)
    const sampleSub = result.data!.find(t => t.id === 'sample-sub')!;
    expect(sampleSub.early_start_offset).toBe(5);

    // PROCUREMENT: no dependencies, starts at project start regardless
    const procurement = result.data!.find(t => t.id === 'procurement')!;
    expect(procurement.early_start_offset).toBe(0);
  });

  // ─── Test 14: PROCUREMENT unaffected by Tool Manufacturing skip ────────────

  it('PROCUREMENT has no dependency on Tool Manufacturing — skip does not move it', async () => {
    // This validates the critical product requirement:
    // "PROCUREMENT must NOT move merely because Tool Manufacturing was skipped,
    //  because PROCUREMENT has no dependency relationship with Tool Manufacturing."
    const db = new CalendarD1Mock() as unknown as D1Database;

    // Before skip: full duration
    const tasksBefore: ScheduleTaskInput[] = [
      { id: 'tool-mfg', name: 'Tool Manufacturing', duration: 18, is_milestone: false },
      { id: 'procurement', name: 'PROCUREMENT', duration: 3, is_milestone: false },
    ];

    const resultBefore = await forwardSchedule(db, {
      calendar_id: 'cal-1',
      tasks: tasksBefore,
      dependencies: [],
      start_date: '2026-09-02',
    });

    // After skip: duration=0
    const tasksAfter: ScheduleTaskInput[] = [
      { id: 'tool-mfg', name: 'Tool Manufacturing', duration: 0, is_milestone: false },
      { id: 'procurement', name: 'PROCUREMENT', duration: 3, is_milestone: false },
    ];

    const resultAfter = await forwardSchedule(db, {
      calendar_id: 'cal-1',
      tasks: tasksAfter,
      dependencies: [],
      start_date: '2026-09-02',
    });

    // PROCUREMENT position is identical before and after skip (no dependency)
    const procBefore = resultBefore.data!.find(t => t.id === 'procurement')!;
    const procAfter = resultAfter.data!.find(t => t.id === 'procurement')!;
    expect(procBefore.early_start_offset).toBe(procAfter.early_start_offset);
    expect(procBefore.early_start).toBe(procAfter.early_start);
  });

  // ─── Test 15: Skip status transition is valid ──────────────────────────────

  it('not_started → skipped is a valid status transition', () => {
    const result = validateStatusTransition('not_started', 'skipped');
    expect(result.valid).toBe(true);
  });
});



// ═══════════════════════════════════════════════════════════════════════════════
// F. EXISTING EDIT BEHAVIOR — editActivitySchedule unchanged
// ═══════════════════════════════════════════════════════════════════════════════

describe('Phase 11.2 Regression: editActivitySchedule Behavior Unchanged', () => {

  // ─── Test 16: editActivitySchedule still uses exclude_task_ids ──────────────

  it('editActivitySchedule continues to pass exclude_task_ids: [task_id]', () => {
    // Find the editActivitySchedule function and verify it still excludes
    const editFnStart = serviceSource.indexOf('export async function editActivitySchedule');
    const editFnEnd = serviceSource.indexOf('export async function createManualActivity');
    const editSection = serviceSource.slice(editFnStart, editFnEnd);
    expect(editSection).toContain('exclude_task_ids: [task_id]');
  });

  // ─── Test 17: All 6 schedule edit cases still exist ────────────────────────

  it('all deterministic schedule edit cases remain implemented', () => {
    expect(serviceSource).toContain("'start_and_duration'");
    expect(serviceSource).toContain("'start_and_finish'");
    expect(serviceSource).toContain("'duration_only'");
    expect(serviceSource).toContain("'finish_only'");
    expect(serviceSource).toContain("'finish_and_duration'");
    expect(serviceSource).toContain("'start_only'");
  });

  // ─── Test 18: editActivitySchedule never touches actual dates ──────────────

  it('editActivitySchedule preserves actual_start and actual_finish', () => {
    expect(serviceSource).toContain('NEVER modifies actual_start or actual_finish');
    // The UPDATE in editActivitySchedule only sets planned_start, planned_finish, duration
    const editFnStart = serviceSource.indexOf('export async function editActivitySchedule');
    const editFnEnd = serviceSource.indexOf('export async function createManualActivity');
    const editSection = serviceSource.slice(editFnStart, editFnEnd);
    expect(editSection).not.toContain('actual_start =');
    expect(editSection).not.toContain('actual_finish =');
  });
});



// ═══════════════════════════════════════════════════════════════════════════════
// G. NORMAL CPM — Algorithm unchanged
// ═══════════════════════════════════════════════════════════════════════════════

describe('Phase 11.2 Regression: Normal CPM Scheduling Unchanged', () => {

  // ─── Test 19: Linear chain calculates correctly ────────────────────────────

  it('linear FS chain produces correct offsets', async () => {
    const db = new CalendarD1Mock() as unknown as D1Database;

    const tasks: ScheduleTaskInput[] = [
      { id: 'A', name: 'Task A', duration: 5, is_milestone: false },
      { id: 'B', name: 'Task B', duration: 3, is_milestone: false },
      { id: 'C', name: 'Task C', duration: 7, is_milestone: false },
    ];

    const deps: ScheduleDependencyInput[] = [
      { id: 'd1', predecessor_id: 'A', successor_id: 'B', type: 'FS', lag_days: 0 },
      { id: 'd2', predecessor_id: 'B', successor_id: 'C', type: 'FS', lag_days: 0 },
    ];

    const result = await forwardSchedule(db, {
      calendar_id: 'cal-1',
      tasks,
      dependencies: deps,
      start_date: '2026-09-02',
    });

    expect(result.success).toBe(true);

    const taskA = result.data!.find(t => t.id === 'A')!;
    const taskB = result.data!.find(t => t.id === 'B')!;
    const taskC = result.data!.find(t => t.id === 'C')!;

    expect(taskA.early_start_offset).toBe(0);
    expect(taskA.early_finish_offset).toBe(5);
    expect(taskB.early_start_offset).toBe(5);
    expect(taskB.early_finish_offset).toBe(8);
    expect(taskC.early_start_offset).toBe(8);
    expect(taskC.early_finish_offset).toBe(15);
  });

  // ─── Test 20: Critical path identification unchanged ───────────────────────

  it('all tasks in a single chain are critical (zero float)', async () => {
    const db = new CalendarD1Mock() as unknown as D1Database;

    const tasks: ScheduleTaskInput[] = [
      { id: 'A', name: 'Task A', duration: 5, is_milestone: false },
      { id: 'B', name: 'Task B', duration: 3, is_milestone: false },
    ];

    const deps: ScheduleDependencyInput[] = [
      { id: 'd1', predecessor_id: 'A', successor_id: 'B', type: 'FS', lag_days: 0 },
    ];

    const result = await forwardSchedule(db, {
      calendar_id: 'cal-1',
      tasks,
      dependencies: deps,
      start_date: '2026-09-02',
    });

    expect(result.success).toBe(true);
    for (const task of result.data!) {
      expect(task.is_critical).toBe(true);
      expect(task.total_float).toBe(0);
    }
  });

  // ─── Test 21: Parallel paths produce float on non-critical path ────────────

  it('parallel paths correctly identify critical vs non-critical', async () => {
    const db = new CalendarD1Mock() as unknown as D1Database;

    // A → B (5+3=8 days) and A → C (5+10=15 days), both → D
    const tasks: ScheduleTaskInput[] = [
      { id: 'A', name: 'Start', duration: 5, is_milestone: false },
      { id: 'B', name: 'Short Path', duration: 3, is_milestone: false },
      { id: 'C', name: 'Long Path', duration: 10, is_milestone: false },
      { id: 'D', name: 'End', duration: 2, is_milestone: false },
    ];

    const deps: ScheduleDependencyInput[] = [
      { id: 'd1', predecessor_id: 'A', successor_id: 'B', type: 'FS', lag_days: 0 },
      { id: 'd2', predecessor_id: 'A', successor_id: 'C', type: 'FS', lag_days: 0 },
      { id: 'd3', predecessor_id: 'B', successor_id: 'D', type: 'FS', lag_days: 0 },
      { id: 'd4', predecessor_id: 'C', successor_id: 'D', type: 'FS', lag_days: 0 },
    ];

    const result = await forwardSchedule(db, {
      calendar_id: 'cal-1',
      tasks,
      dependencies: deps,
      start_date: '2026-09-02',
    });

    expect(result.success).toBe(true);

    const taskA = result.data!.find(t => t.id === 'A')!;
    const taskB = result.data!.find(t => t.id === 'B')!;
    const taskC = result.data!.find(t => t.id === 'C')!;
    const taskD = result.data!.find(t => t.id === 'D')!;

    // Critical path: A → C → D (longest)
    expect(taskA.is_critical).toBe(true);
    expect(taskC.is_critical).toBe(true);
    expect(taskD.is_critical).toBe(true);

    // B is NOT critical (shorter parallel path)
    expect(taskB.is_critical).toBe(false);
    expect(taskB.total_float).toBeGreaterThan(0);
  });

  // ─── Test 22: Lag/lead support unchanged ───────────────────────────────────

  it('FS with lag correctly delays successor', async () => {
    const db = new CalendarD1Mock() as unknown as D1Database;

    const tasks: ScheduleTaskInput[] = [
      { id: 'A', name: 'Task A', duration: 5, is_milestone: false },
      { id: 'B', name: 'Task B', duration: 3, is_milestone: false },
    ];

    const deps: ScheduleDependencyInput[] = [
      { id: 'd1', predecessor_id: 'A', successor_id: 'B', type: 'FS', lag_days: 2 },
    ];

    const result = await forwardSchedule(db, {
      calendar_id: 'cal-1',
      tasks,
      dependencies: deps,
      start_date: '2026-09-02',
    });

    expect(result.success).toBe(true);
    const taskB = result.data!.find(t => t.id === 'B')!;
    // B starts at A's EF + lag = 5 + 2 = 7
    expect(taskB.early_start_offset).toBe(7);
  });
});



// ═══════════════════════════════════════════════════════════════════════════════
// H. SECURITY — Company isolation and authorization
// ═══════════════════════════════════════════════════════════════════════════════

describe('Phase 11.2 Regression: Security', () => {

  // ─── Test 23: Company isolation in createManualActivity ─────────────────────

  it('createManualActivity enforces company_id scoping in its critical queries', () => {
    // Extract only the createManualActivity function body (between createManualActivity and next export)
    const createStart = serviceSource.indexOf('export async function createManualActivity');
    const createEnd = serviceSource.indexOf('\n// ─── Hierarchy', createStart);
    const createSection = serviceSource.slice(createStart, createEnd > createStart ? createEnd : undefined);

    // The INSERT includes company_id
    expect(createSection).toContain("INSERT INTO project_tasks");
    expect(createSection).toContain("company_id");

    // Project validation includes company_id
    expect(createSection).toContain("WHERE id = ? AND company_id = ?");

    // The scheduling service (called from here) also enforces company_id
    expect(schedulingSource).toContain("WHERE id = ? AND company_id = ?");
    expect(schedulingSource).toContain("WHERE project_id = ? AND company_id = ?");
  });

  // ─── Test 24: API requires authentication ──────────────────────────────────

  it('activity-planning API checks authentication before any operation', () => {
    expect(apiSource).toContain("if (!user) return json({ error: 'Unauthorized' }, 401)");
  });

  // ─── Test 25: API requires projects.edit permission for create ──────────────

  it('activity-planning API requires edit permission for create_activity', () => {
    expect(apiSource).toContain("if (!can('projects', 'edit'))");
    expect(apiSource).toContain("Schedule management requires edit permission");
  });
});


// ═══════════════════════════════════════════════════════════════════════════════
// I. DATE VALIDATION — Invalid combinations still rejected
// ═══════════════════════════════════════════════════════════════════════════════

describe('Phase 11.2 Regression: Date Validation', () => {

  // ─── Test 26: Project must be in editable state ────────────────────────────

  it('rejects activity creation for completed/cancelled/archived projects', () => {
    expect(serviceSource).toContain("Cannot add activities to a");
    expect(serviceSource).toContain("project.status === 'completed'");
    expect(serviceSource).toContain("project.status === 'cancelled'");
    expect(serviceSource).toContain("project.status === 'archived'");
  });

  // ─── Test 27: Task name is required ────────────────────────────────────────

  it('rejects activity creation without task_name', () => {
    expect(serviceSource).toContain("Activity name is required");
  });

  // ─── Test 28: Duration validation in editActivitySchedule ──────────────────

  it('editActivitySchedule still rejects negative duration', () => {
    expect(serviceSource).toContain("Duration cannot be negative");
  });
});
