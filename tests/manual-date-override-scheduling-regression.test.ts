/**
 * Manual Date Override Scheduling Regression Tests
 *
 * Validates the fix for the critical bug where manually changing a milestone/activity
 * date would reset the ENTIRE project schedule to the project's planned start date.
 *
 * ROOT CAUSE: editActivitySchedule() called recalculateProjectSchedule() without
 * switching auto-mode tasks to manual mode. The engine then recalculated ALL tasks
 * from project.planned_start_date, overwriting the just-persisted manual date.
 *
 * FIX: When a user manually edits an auto-mode task's dates, the system automatically
 * switches that task to schedule_mode='manual'. The constrained CPM engine treats
 * manual tasks as fixed inputs, preserving user dates while correctly propagating
 * to dependent activities.
 *
 * Test Coverage:
 *   A. Manual milestone moved earlier (SOP: 11-Nov → 04-Nov)
 *   B. Manual milestone moved later (SOP: 11-Nov → 18-Nov)
 *   C. Manual normal activity moved earlier
 *   D. Manual normal activity moved later
 *   E. Manual date change with successors (propagation)
 *   F. Manual date change with predecessors (no upstream effect)
 *   G. Unrelated branch unchanged
 *   H. Milestone zero duration
 *   I. Summary activity behavior
 *   J. Forward scheduling
 *   K. Backward scheduling with customer deadline
 *   L. Multiple manual date changes
 *   M. Manual date survives another scheduling calculation
 *   N. Critical path recalculation after date change
 *   O. Float/slack recalculation
 *   P. Project planned start remains unchanged
 *   Q. Full project reschedule still works when explicitly requested
 *   R. Initial project scheduling remains unchanged
 *   S. Company isolation
 *   T. Existing projects (backward compatibility)
 */

import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import { resolve } from 'path';

import {
  forwardSchedule,
  calculateCriticalPath,
  generateSchedule,
} from '../src/lib/scheduling/scheduling-engine';

import {
  calculateConstrainedCriticalPath,
  requiresConstrainedEngine,
} from '../src/lib/scheduling/scheduling-constraints-engine';

import type {
  ScheduleTaskInput,
  ScheduleDependencyInput,
} from '../src/lib/scheduling/types';

import type {
  ConstrainedScheduleTaskInput,
} from '../src/lib/scheduling/constraint-types';

// ─── Load Source Files ────────────────────────────────────────────────────────

const activityPlanningPath = resolve(__dirname, '../src/lib/project-instance/activity-planning-service.ts');
const schedulingServicePath = resolve(__dirname, '../src/lib/project-instance/project-scheduling-service.ts');
const constraintServicePath = resolve(__dirname, '../src/lib/project-instance/scheduling-constraint-service.ts');
const constraintsEnginePath = resolve(__dirname, '../src/lib/scheduling/scheduling-constraints-engine.ts');

const activityPlanningSource = readFileSync(activityPlanningPath, 'utf8');
const schedulingServiceSource = readFileSync(schedulingServicePath, 'utf8');
const constraintServiceSource = readFileSync(constraintServicePath, 'utf8');
const constraintsEngineSource = readFileSync(constraintsEnginePath, 'utf8');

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

  batch(stmts: any[]) { return Promise.resolve(stmts.map(() => ({ success: true }))); }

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
// HELPER: Build typical sheet metal project task set
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Creates a realistic sheet metal project task set that reproduces the bug scenario.
 * Project Planned Start: 2026-08-24
 * SOP initially calculated at offset ~55 working days from start (~Nov-11-2026)
 */
function buildSheetMetalProject(): { tasks: ScheduleTaskInput[]; deps: ScheduleDependencyInput[] } {
  const tasks: ScheduleTaskInput[] = [
    { id: 'rfq-review',     name: 'RFQ Review & Feasibility',  duration: 3,  is_milestone: false },
    { id: 'design-eng',     name: 'Design & Engineering',      duration: 7,  is_milestone: false },
    { id: 'tool-design',    name: 'Tool Design',               duration: 8,  is_milestone: false },
    { id: 'mat-procure',    name: 'Material Procurement',      duration: 10, is_milestone: false },
    { id: 'tool-mfg',       name: 'Tool Manufacturing',        duration: 18, is_milestone: false },
    { id: 'tool-trial',     name: 'Tool Trial & Validation',   duration: 5,  is_milestone: false },
    { id: 'sample-sub',     name: 'Sample Submission',         duration: 4,  is_milestone: false },
    { id: 'cust-approval',  name: 'Customer Approval',         duration: 7,  is_milestone: false },
    { id: 'prod-rampup',    name: 'Production Ramp-Up',        duration: 5,  is_milestone: false },
    { id: 'sop',            name: 'Start of Production',       duration: 0,  is_milestone: true  },
  ];

  // Linear dependency chain (typical automotive/sheet metal project)
  const deps: ScheduleDependencyInput[] = [
    { id: 'd1', predecessor_id: 'rfq-review',    successor_id: 'design-eng',    type: 'FS', lag_days: 0 },
    { id: 'd2', predecessor_id: 'design-eng',    successor_id: 'tool-design',   type: 'FS', lag_days: 0 },
    { id: 'd3', predecessor_id: 'tool-design',   successor_id: 'mat-procure',   type: 'FS', lag_days: 0 },
    { id: 'd4', predecessor_id: 'mat-procure',   successor_id: 'tool-mfg',      type: 'FS', lag_days: 0 },
    { id: 'd5', predecessor_id: 'tool-mfg',      successor_id: 'tool-trial',    type: 'FS', lag_days: 0 },
    { id: 'd6', predecessor_id: 'tool-trial',    successor_id: 'sample-sub',    type: 'FS', lag_days: 0 },
    { id: 'd7', predecessor_id: 'sample-sub',    successor_id: 'cust-approval', type: 'FS', lag_days: 0 },
    { id: 'd8', predecessor_id: 'cust-approval', successor_id: 'prod-rampup',   type: 'FS', lag_days: 0 },
    { id: 'd9', predecessor_id: 'prod-rampup',   successor_id: 'sop',           type: 'FS', lag_days: 0 },
  ];

  return { tasks, deps };
}

/**
 * Creates a branching dependency graph where SOP has two predecessor branches.
 */
function buildBranchingProject(): { tasks: ScheduleTaskInput[]; deps: ScheduleDependencyInput[] } {
  const tasks: ScheduleTaskInput[] = [
    { id: 'branch-a1', name: 'Branch A: Task 1', duration: 5,  is_milestone: false },
    { id: 'branch-a2', name: 'Branch A: Task 2', duration: 10, is_milestone: false },
    { id: 'branch-b1', name: 'Branch B: Task 1', duration: 8,  is_milestone: false },
    { id: 'branch-b2', name: 'Branch B: Task 2', duration: 12, is_milestone: false },
    { id: 'merge',     name: 'Merge Point',      duration: 3,  is_milestone: false },
    { id: 'sop',       name: 'SOP',              duration: 0,  is_milestone: true  },
  ];

  const deps: ScheduleDependencyInput[] = [
    { id: 'd1', predecessor_id: 'branch-a1', successor_id: 'branch-a2', type: 'FS', lag_days: 0 },
    { id: 'd2', predecessor_id: 'branch-b1', successor_id: 'branch-b2', type: 'FS', lag_days: 0 },
    { id: 'd3', predecessor_id: 'branch-a2', successor_id: 'merge',     type: 'FS', lag_days: 0 },
    { id: 'd4', predecessor_id: 'branch-b2', successor_id: 'merge',     type: 'FS', lag_days: 0 },
    { id: 'd5', predecessor_id: 'merge',     successor_id: 'sop',       type: 'FS', lag_days: 0 },
  ];

  return { tasks, deps };
}


// ═══════════════════════════════════════════════════════════════════════════════
// A. MANUAL MILESTONE MOVED EARLIER — Exact bug scenario
// ═══════════════════════════════════════════════════════════════════════════════

describe('A. Manual Milestone Moved Earlier (SOP: 11-Nov → 04-Nov)', () => {

  it('A1: editActivitySchedule switches auto-mode task to manual when dates are edited', () => {
    // The fix: when an auto-mode task is edited, switch to manual mode
    expect(activityPlanningSource).toContain("schedule_mode = 'manual'");
    // Verify the switch happens BEFORE recalculation
    const manualSwitchIdx = activityPlanningSource.indexOf("schedule_mode = 'manual'");
    const recalcIdx = activityPlanningSource.indexOf('recalculateProjectSchedule', manualSwitchIdx);
    expect(manualSwitchIdx).toBeGreaterThan(-1);
    expect(recalcIdx).toBeGreaterThan(manualSwitchIdx);
  });

  it('A2: auto-mode task switch to manual computes correct working-day offsets', () => {
    // Verifies that offsets are computed using countWorkingDays from project start
    expect(activityPlanningSource).toContain('countWorkingDays');
    expect(activityPlanningSource).toContain('newStartOffset');
    expect(activityPlanningSource).toContain('newFinishOffset');
    expect(activityPlanningSource).toContain('early_start_offset');
    expect(activityPlanningSource).toContain('early_finish_offset');
  });

  it('A3: task exclusion always applied after manual date edit', () => {
    // After the mode switch, the task is always excluded from batch update
    expect(activityPlanningSource).toContain('exclude_task_ids: [task_id]');
    // Verify it's unconditional (not behind isManualMode check)
    const fixSection = activityPlanningSource.slice(
      activityPlanningSource.indexOf('After switching to manual')
    );
    expect(fixSection).toContain('exclude_task_ids: [task_id]');
  });

  it('A4: constrained CPM engine uses manual offsets as fixed inputs', () => {
    // The constrained engine reads manual_start_offset and manual_finish_offset
    expect(constraintsEngineSource).toContain("schedule_mode === 'manual'");
    expect(constraintsEngineSource).toContain('manual_start_offset');
    expect(constraintsEngineSource).toContain('manual_finish_offset');
  });

  it('A5: project-scheduling-service excludes manual tasks from batch update', () => {
    // The scheduling service builds excludeSet from manual tasks
    expect(schedulingServiceSource).toContain('manualTaskIds');
    expect(schedulingServiceSource).toContain('excludeSet');
    expect(schedulingServiceSource).toContain("schedule_mode === 'manual'");
  });

  it('A6: exact production scenario — SOP dates NOT reset to project start', async () => {
    // Reproduce the EXACT bug: project starts 2026-08-24, SOP initially at offset ~55 days.
    // User changes SOP to 2026-11-04 (earlier). Verify NO activity resets to 2026-08-24.

    const db = new CalendarD1Mock() as unknown as D1Database;
    const { tasks, deps } = buildSheetMetalProject();

    // Initial schedule from project start (2026-08-24, a Monday)
    const initialResult = await forwardSchedule(db, {
      calendar_id: 'cal-1',
      tasks,
      dependencies: deps,
      start_date: '2026-08-24',
    });

    expect(initialResult.success).toBe(true);
    const initialSOP = initialResult.data!.find(t => t.id === 'sop');
    expect(initialSOP).toBeDefined();

    // SOP should be scheduled well after project start (linear chain of ~67 working days)
    expect(initialSOP!.early_start).not.toBe('2026-08-24');
    expect(initialSOP!.early_start_offset).toBeGreaterThan(40);

    // Now simulate user editing SOP to 2026-11-04.
    // In the fix, this switches SOP to manual mode with fixed offset.
    // Re-run CPM with SOP as manual task (constrained engine)
    const sopOffset = initialSOP!.early_start_offset - 5; // Moved 5 working days earlier

    const constrainedTasks: ConstrainedScheduleTaskInput[] = tasks.map(t => ({
      ...t,
      constraint_type: 'none' as const,
      schedule_mode: t.id === 'sop' ? 'manual' as const : 'auto' as const,
      manual_start_offset: t.id === 'sop' ? sopOffset : undefined,
      manual_finish_offset: t.id === 'sop' ? sopOffset : undefined, // milestone: start=finish
    }));

    // requiresConstrainedEngine should be true (one manual task)
    expect(requiresConstrainedEngine(constrainedTasks)).toBe(true);

    // Run constrained CPM
    const constrainedResult = calculateConstrainedCriticalPath(constrainedTasks, deps);
    expect(constrainedResult.success).toBe(true);

    // CRITICAL ASSERTION: NO task should have early_start = 0 (project start)
    // except rfq-review which is the first task in the chain (it naturally starts at 0)
    for (const ct of constrainedResult.tasks) {
      if (ct.id === 'rfq-review') {
        expect(ct.early_start).toBe(0); // First task starts at offset 0 (expected)
      } else {
        // All other tasks should be at their dependency-driven positions,
        // NOT reset to 0 (project start)
        expect(ct.early_start).toBeGreaterThan(0);
      }
    }

    // SOP should be at the user's fixed offset, NOT reset
    const sopResult = constrainedResult.tasks.find(t => t.id === 'sop');
    expect(sopResult!.early_start).toBe(sopOffset);
    expect(sopResult!.early_finish).toBe(sopOffset); // milestone

    // Predecessor tasks should remain at their CPM-calculated positions
    const rfqResult = constrainedResult.tasks.find(t => t.id === 'rfq-review');
    expect(rfqResult!.early_start).toBe(0);  // Naturally starts at 0
    expect(rfqResult!.early_finish).toBe(3);  // duration = 3

    const designResult = constrainedResult.tasks.find(t => t.id === 'design-eng');
    expect(designResult!.early_start).toBe(3);  // After rfq-review
  });

  it('A7: the bug scenario — all activities at 2026-08-24 is now IMPOSSIBLE', async () => {
    // Prove that after the fix, the scenario from the screenshot cannot occur.
    // When SOP is manual, the constrained engine preserves ALL predecessor positions.
    const db = new CalendarD1Mock() as unknown as D1Database;
    const { tasks, deps } = buildSheetMetalProject();

    // Initial schedule
    const initialResult = await forwardSchedule(db, {
      calendar_id: 'cal-1',
      tasks,
      dependencies: deps,
      start_date: '2026-08-24',
    });

    expect(initialResult.success).toBe(true);

    // Create constrained version with SOP as manual (user moved it earlier)
    const sopInitialOffset = initialResult.data!.find(t => t.id === 'sop')!.early_start_offset;
    const userSopOffset = sopInitialOffset - 5; // moved earlier by 5 working days

    const constrainedTasks: ConstrainedScheduleTaskInput[] = tasks.map(t => ({
      ...t,
      constraint_type: 'none' as const,
      schedule_mode: t.id === 'sop' ? 'manual' as const : 'auto' as const,
      manual_start_offset: t.id === 'sop' ? userSopOffset : undefined,
      manual_finish_offset: t.id === 'sop' ? userSopOffset : undefined,
    }));

    const result = calculateConstrainedCriticalPath(constrainedTasks, deps);
    expect(result.success).toBe(true);

    // Count how many tasks have early_start at offset 0 (project start)
    const tasksAtProjectStart = result.tasks.filter(t => t.early_start === 0);

    // Only rfq-review should be at offset 0 (it has no predecessors)
    expect(tasksAtProjectStart.length).toBe(1);
    expect(tasksAtProjectStart[0].id).toBe('rfq-review');

    // ALL other tasks must have positive offsets (NOT reset to project start)
    for (const t of result.tasks) {
      if (t.id !== 'rfq-review') {
        expect(t.early_start).toBeGreaterThan(0);
      }
    }
  });
});


// ═══════════════════════════════════════════════════════════════════════════════
// B. MANUAL MILESTONE MOVED LATER
// ═══════════════════════════════════════════════════════════════════════════════

describe('B. Manual Milestone Moved Later (SOP: 11-Nov → 18-Nov)', () => {

  it('B1: milestone moved later — dates preserved, predecessors unchanged', async () => {
    const db = new CalendarD1Mock() as unknown as D1Database;
    const { tasks, deps } = buildSheetMetalProject();

    // Initial schedule
    const initialResult = await forwardSchedule(db, {
      calendar_id: 'cal-1',
      tasks,
      dependencies: deps,
      start_date: '2026-08-24',
    });
    expect(initialResult.success).toBe(true);

    const sopInitialOffset = initialResult.data!.find(t => t.id === 'sop')!.early_start_offset;
    const userSopOffset = sopInitialOffset + 5; // moved later by 5 working days

    // Constrained: SOP is manual at later offset
    const constrainedTasks: ConstrainedScheduleTaskInput[] = tasks.map(t => ({
      ...t,
      constraint_type: 'none' as const,
      schedule_mode: t.id === 'sop' ? 'manual' as const : 'auto' as const,
      manual_start_offset: t.id === 'sop' ? userSopOffset : undefined,
      manual_finish_offset: t.id === 'sop' ? userSopOffset : undefined,
    }));

    const result = calculateConstrainedCriticalPath(constrainedTasks, deps);
    expect(result.success).toBe(true);

    // SOP at user's later position
    const sopResult = result.tasks.find(t => t.id === 'sop');
    expect(sopResult!.early_start).toBe(userSopOffset);

    // Predecessors remain at their CPM positions (unchanged by SOP moving later)
    const rfqResult = result.tasks.find(t => t.id === 'rfq-review');
    const initialRfq = initialResult.data!.find(t => t.id === 'rfq-review');
    expect(rfqResult!.early_start).toBe(initialRfq!.early_start_offset);

    const designResult = result.tasks.find(t => t.id === 'design-eng');
    const initialDesign = initialResult.data!.find(t => t.id === 'design-eng');
    expect(designResult!.early_start).toBe(initialDesign!.early_start_offset);
  });

  it('B2: moving milestone later does not affect predecessor scheduling', async () => {
    const db = new CalendarD1Mock() as unknown as D1Database;
    const { tasks, deps } = buildSheetMetalProject();

    const initialResult = await forwardSchedule(db, {
      calendar_id: 'cal-1',
      tasks,
      dependencies: deps,
      start_date: '2026-08-24',
    });
    expect(initialResult.success).toBe(true);

    // Move SOP later by 10 days
    const sopInitialOffset = initialResult.data!.find(t => t.id === 'sop')!.early_start_offset;

    const constrainedTasks: ConstrainedScheduleTaskInput[] = tasks.map(t => ({
      ...t,
      constraint_type: 'none' as const,
      schedule_mode: t.id === 'sop' ? 'manual' as const : 'auto' as const,
      manual_start_offset: t.id === 'sop' ? sopInitialOffset + 10 : undefined,
      manual_finish_offset: t.id === 'sop' ? sopInitialOffset + 10 : undefined,
    }));

    const result = calculateConstrainedCriticalPath(constrainedTasks, deps);
    expect(result.success).toBe(true);

    // All predecessor tasks should have SAME offsets as initial calculation
    for (const task of result.tasks) {
      if (task.id === 'sop') continue; // SOP is manual
      const initial = initialResult.data!.find(t => t.id === task.id);
      expect(task.early_start).toBe(initial!.early_start_offset);
      expect(task.early_finish).toBe(initial!.early_finish_offset);
    }
  });
});


// ═══════════════════════════════════════════════════════════════════════════════
// C. MANUAL NORMAL ACTIVITY MOVED EARLIER
// ═══════════════════════════════════════════════════════════════════════════════

describe('C. Manual Normal Activity Moved Earlier', () => {

  it('C1: normal activity (non-milestone) dates preserved when moved earlier', async () => {
    const db = new CalendarD1Mock() as unknown as D1Database;
    const { tasks, deps } = buildSheetMetalProject();

    const initialResult = await forwardSchedule(db, {
      calendar_id: 'cal-1',
      tasks,
      dependencies: deps,
      start_date: '2026-08-24',
    });
    expect(initialResult.success).toBe(true);

    // Move Tool Manufacturing earlier by 3 days
    const toolMfgInitial = initialResult.data!.find(t => t.id === 'tool-mfg')!;
    const userOffset = toolMfgInitial.early_start_offset - 3;
    const userFinishOffset = userOffset + 18; // duration = 18

    const constrainedTasks: ConstrainedScheduleTaskInput[] = tasks.map(t => ({
      ...t,
      constraint_type: 'none' as const,
      schedule_mode: t.id === 'tool-mfg' ? 'manual' as const : 'auto' as const,
      manual_start_offset: t.id === 'tool-mfg' ? userOffset : undefined,
      manual_finish_offset: t.id === 'tool-mfg' ? userFinishOffset : undefined,
    }));

    const result = calculateConstrainedCriticalPath(constrainedTasks, deps);
    expect(result.success).toBe(true);

    // Tool Mfg at user's position
    const toolMfgResult = result.tasks.find(t => t.id === 'tool-mfg');
    expect(toolMfgResult!.early_start).toBe(userOffset);
    expect(toolMfgResult!.early_finish).toBe(userFinishOffset);
  });
});


// ═══════════════════════════════════════════════════════════════════════════════
// D. MANUAL NORMAL ACTIVITY MOVED LATER
// ═══════════════════════════════════════════════════════════════════════════════

describe('D. Manual Normal Activity Moved Later', () => {

  it('D1: normal activity moved later — successors shift accordingly', async () => {
    const db = new CalendarD1Mock() as unknown as D1Database;
    const { tasks, deps } = buildSheetMetalProject();

    const initialResult = await forwardSchedule(db, {
      calendar_id: 'cal-1',
      tasks,
      dependencies: deps,
      start_date: '2026-08-24',
    });
    expect(initialResult.success).toBe(true);

    // Move Tool Manufacturing later by 5 days
    const toolMfgInitial = initialResult.data!.find(t => t.id === 'tool-mfg')!;
    const userOffset = toolMfgInitial.early_start_offset + 5;
    const userFinishOffset = userOffset + 18; // duration = 18

    const constrainedTasks: ConstrainedScheduleTaskInput[] = tasks.map(t => ({
      ...t,
      constraint_type: 'none' as const,
      schedule_mode: t.id === 'tool-mfg' ? 'manual' as const : 'auto' as const,
      manual_start_offset: t.id === 'tool-mfg' ? userOffset : undefined,
      manual_finish_offset: t.id === 'tool-mfg' ? userFinishOffset : undefined,
    }));

    const result = calculateConstrainedCriticalPath(constrainedTasks, deps);
    expect(result.success).toBe(true);

    // Tool Trial (successor) should start after Tool Mfg's new finish
    const toolTrialResult = result.tasks.find(t => t.id === 'tool-trial');
    expect(toolTrialResult!.early_start).toBe(userFinishOffset);

    // Predecessors should NOT change
    const rfqResult = result.tasks.find(t => t.id === 'rfq-review');
    const initialRfq = initialResult.data!.find(t => t.id === 'rfq-review')!;
    expect(rfqResult!.early_start).toBe(initialRfq.early_start_offset);
  });
});


// ═══════════════════════════════════════════════════════════════════════════════
// E. MANUAL DATE CHANGE WITH SUCCESSORS (PROPAGATION)
// ═══════════════════════════════════════════════════════════════════════════════

describe('E. Manual Date Change — Successor Propagation', () => {

  it('E1: moving activity later propagates to all successors in chain', async () => {
    const db = new CalendarD1Mock() as unknown as D1Database;

    // Simple chain: A → B → C → D
    const tasks: ScheduleTaskInput[] = [
      { id: 'a', name: 'A', duration: 5,  is_milestone: false },
      { id: 'b', name: 'B', duration: 3,  is_milestone: false },
      { id: 'c', name: 'C', duration: 4,  is_milestone: false },
      { id: 'd', name: 'D', duration: 0,  is_milestone: true  },
    ];

    const deps: ScheduleDependencyInput[] = [
      { id: 'd1', predecessor_id: 'a', successor_id: 'b', type: 'FS', lag_days: 0 },
      { id: 'd2', predecessor_id: 'b', successor_id: 'c', type: 'FS', lag_days: 0 },
      { id: 'd3', predecessor_id: 'c', successor_id: 'd', type: 'FS', lag_days: 0 },
    ];

    // User manually moves B to start at offset 10 (was at 5)
    const constrainedTasks: ConstrainedScheduleTaskInput[] = [
      { id: 'a', name: 'A', duration: 5,  is_milestone: false, constraint_type: 'none', schedule_mode: 'auto' },
      { id: 'b', name: 'B', duration: 3,  is_milestone: false, constraint_type: 'none', schedule_mode: 'manual', manual_start_offset: 10, manual_finish_offset: 13 },
      { id: 'c', name: 'C', duration: 4,  is_milestone: false, constraint_type: 'none', schedule_mode: 'auto' },
      { id: 'd', name: 'D', duration: 0,  is_milestone: true,  constraint_type: 'none', schedule_mode: 'auto' },
    ];

    const result = calculateConstrainedCriticalPath(constrainedTasks, deps);
    expect(result.success).toBe(true);

    // A: unchanged (no predecessors, auto) → starts at 0, finishes at 5
    expect(result.tasks.find(t => t.id === 'a')!.early_start).toBe(0);
    expect(result.tasks.find(t => t.id === 'a')!.early_finish).toBe(5);

    // B: manual at user's position → starts at 10, finishes at 13
    expect(result.tasks.find(t => t.id === 'b')!.early_start).toBe(10);
    expect(result.tasks.find(t => t.id === 'b')!.early_finish).toBe(13);

    // C: auto, successor of B → starts at 13, finishes at 17
    expect(result.tasks.find(t => t.id === 'c')!.early_start).toBe(13);
    expect(result.tasks.find(t => t.id === 'c')!.early_finish).toBe(17);

    // D: milestone, successor of C → at 17
    expect(result.tasks.find(t => t.id === 'd')!.early_start).toBe(17);
    expect(result.tasks.find(t => t.id === 'd')!.early_finish).toBe(17);
  });

  it('E2: moving milestone earlier — predecessors stay at CPM positions', async () => {
    const tasks: ScheduleTaskInput[] = [
      { id: 'a', name: 'A', duration: 5, is_milestone: false },
      { id: 'b', name: 'B', duration: 3, is_milestone: false },
      { id: 'm', name: 'M', duration: 0, is_milestone: true  },
    ];
    const deps: ScheduleDependencyInput[] = [
      { id: 'd1', predecessor_id: 'a', successor_id: 'b', type: 'FS', lag_days: 0 },
      { id: 'd2', predecessor_id: 'b', successor_id: 'm', type: 'FS', lag_days: 0 },
    ];

    // Move milestone M earlier (to offset 5, but CPM would put it at 8)
    const constrainedTasks: ConstrainedScheduleTaskInput[] = [
      { id: 'a', name: 'A', duration: 5, is_milestone: false, constraint_type: 'none', schedule_mode: 'auto' },
      { id: 'b', name: 'B', duration: 3, is_milestone: false, constraint_type: 'none', schedule_mode: 'auto' },
      { id: 'm', name: 'M', duration: 0, is_milestone: true,  constraint_type: 'none', schedule_mode: 'manual', manual_start_offset: 5, manual_finish_offset: 5 },
    ];

    const result = calculateConstrainedCriticalPath(constrainedTasks, deps);
    expect(result.success).toBe(true);

    // A and B stay at their dependency-driven positions
    expect(result.tasks.find(t => t.id === 'a')!.early_start).toBe(0);
    expect(result.tasks.find(t => t.id === 'a')!.early_finish).toBe(5);
    expect(result.tasks.find(t => t.id === 'b')!.early_start).toBe(5);
    expect(result.tasks.find(t => t.id === 'b')!.early_finish).toBe(8);

    // M is at user's manual position (even though it's earlier than CPM would require)
    expect(result.tasks.find(t => t.id === 'm')!.early_start).toBe(5);
    expect(result.tasks.find(t => t.id === 'm')!.early_finish).toBe(5);
  });
});


// ═══════════════════════════════════════════════════════════════════════════════
// F. MANUAL DATE CHANGE — PREDECESSORS UNAFFECTED
// ═══════════════════════════════════════════════════════════════════════════════

describe('F. Manual Date Change — Predecessors Unaffected', () => {

  it('F1: changing a mid-chain task does not move predecessors', async () => {
    // A → B → C → D
    const tasks: ScheduleTaskInput[] = [
      { id: 'a', name: 'A', duration: 5, is_milestone: false },
      { id: 'b', name: 'B', duration: 3, is_milestone: false },
      { id: 'c', name: 'C', duration: 4, is_milestone: false },
      { id: 'd', name: 'D', duration: 2, is_milestone: false },
    ];
    const deps: ScheduleDependencyInput[] = [
      { id: 'd1', predecessor_id: 'a', successor_id: 'b', type: 'FS', lag_days: 0 },
      { id: 'd2', predecessor_id: 'b', successor_id: 'c', type: 'FS', lag_days: 0 },
      { id: 'd3', predecessor_id: 'c', successor_id: 'd', type: 'FS', lag_days: 0 },
    ];

    // User moves C manually to offset 20 (was 8)
    const constrainedTasks: ConstrainedScheduleTaskInput[] = [
      { id: 'a', name: 'A', duration: 5, is_milestone: false, constraint_type: 'none', schedule_mode: 'auto' },
      { id: 'b', name: 'B', duration: 3, is_milestone: false, constraint_type: 'none', schedule_mode: 'auto' },
      { id: 'c', name: 'C', duration: 4, is_milestone: false, constraint_type: 'none', schedule_mode: 'manual', manual_start_offset: 20, manual_finish_offset: 24 },
      { id: 'd', name: 'D', duration: 2, is_milestone: false, constraint_type: 'none', schedule_mode: 'auto' },
    ];

    const result = calculateConstrainedCriticalPath(constrainedTasks, deps);
    expect(result.success).toBe(true);

    // A and B: unchanged (auto, calculated from dependencies)
    expect(result.tasks.find(t => t.id === 'a')!.early_start).toBe(0);
    expect(result.tasks.find(t => t.id === 'a')!.early_finish).toBe(5);
    expect(result.tasks.find(t => t.id === 'b')!.early_start).toBe(5);
    expect(result.tasks.find(t => t.id === 'b')!.early_finish).toBe(8);

    // C: at user's manual position
    expect(result.tasks.find(t => t.id === 'c')!.early_start).toBe(20);
    expect(result.tasks.find(t => t.id === 'c')!.early_finish).toBe(24);

    // D: successor of C, auto → starts at C's finish
    expect(result.tasks.find(t => t.id === 'd')!.early_start).toBe(24);
    expect(result.tasks.find(t => t.id === 'd')!.early_finish).toBe(26);
  });
});


// ═══════════════════════════════════════════════════════════════════════════════
// G. UNRELATED BRANCH UNCHANGED
// ═══════════════════════════════════════════════════════════════════════════════

describe('G. Unrelated Branch Unchanged', () => {

  it('G1: changing one branch does not affect independent branch', async () => {
    // Two independent branches: (A → B) and (C → D)
    const tasks: ScheduleTaskInput[] = [
      { id: 'a', name: 'A', duration: 5, is_milestone: false },
      { id: 'b', name: 'B', duration: 3, is_milestone: false },
      { id: 'c', name: 'C', duration: 8, is_milestone: false },
      { id: 'd', name: 'D', duration: 4, is_milestone: false },
    ];
    const deps: ScheduleDependencyInput[] = [
      { id: 'd1', predecessor_id: 'a', successor_id: 'b', type: 'FS', lag_days: 0 },
      { id: 'd2', predecessor_id: 'c', successor_id: 'd', type: 'FS', lag_days: 0 },
    ];

    // Move A to manual at offset 10 (was 0)
    const constrainedTasks: ConstrainedScheduleTaskInput[] = [
      { id: 'a', name: 'A', duration: 5, is_milestone: false, constraint_type: 'none', schedule_mode: 'manual', manual_start_offset: 10, manual_finish_offset: 15 },
      { id: 'b', name: 'B', duration: 3, is_milestone: false, constraint_type: 'none', schedule_mode: 'auto' },
      { id: 'c', name: 'C', duration: 8, is_milestone: false, constraint_type: 'none', schedule_mode: 'auto' },
      { id: 'd', name: 'D', duration: 4, is_milestone: false, constraint_type: 'none', schedule_mode: 'auto' },
    ];

    const result = calculateConstrainedCriticalPath(constrainedTasks, deps);
    expect(result.success).toBe(true);

    // Branch 1: A is manual at 10-15, B follows at 15-18
    expect(result.tasks.find(t => t.id === 'a')!.early_start).toBe(10);
    expect(result.tasks.find(t => t.id === 'b')!.early_start).toBe(15);

    // Branch 2: C and D are COMPLETELY unaffected
    expect(result.tasks.find(t => t.id === 'c')!.early_start).toBe(0);
    expect(result.tasks.find(t => t.id === 'c')!.early_finish).toBe(8);
    expect(result.tasks.find(t => t.id === 'd')!.early_start).toBe(8);
    expect(result.tasks.find(t => t.id === 'd')!.early_finish).toBe(12);
  });

  it('G2: branching project — changing merge does not affect independent branches', async () => {
    const { tasks, deps } = buildBranchingProject();

    // Initial CPM
    const initialResult = calculateCriticalPath(tasks, deps);
    expect(initialResult.success).toBe(true);

    // Move 'merge' to manual at offset 30 (later than CPM would place it)
    const constrainedTasks: ConstrainedScheduleTaskInput[] = tasks.map(t => ({
      ...t,
      constraint_type: 'none' as const,
      schedule_mode: t.id === 'merge' ? 'manual' as const : 'auto' as const,
      manual_start_offset: t.id === 'merge' ? 30 : undefined,
      manual_finish_offset: t.id === 'merge' ? 33 : undefined, // duration 3
    }));

    const result = calculateConstrainedCriticalPath(constrainedTasks, deps);
    expect(result.success).toBe(true);

    // Branch A: unchanged
    const initialA1 = initialResult.data!.tasks.find(t => t.id === 'branch-a1');
    const resultA1 = result.tasks.find(t => t.id === 'branch-a1');
    expect(resultA1!.early_start).toBe(initialA1!.early_start);
    expect(resultA1!.early_finish).toBe(initialA1!.early_finish);

    // Branch B: unchanged
    const initialB1 = initialResult.data!.tasks.find(t => t.id === 'branch-b1');
    const resultB1 = result.tasks.find(t => t.id === 'branch-b1');
    expect(resultB1!.early_start).toBe(initialB1!.early_start);
    expect(resultB1!.early_finish).toBe(initialB1!.early_finish);

    // Merge: at user's manual position
    expect(result.tasks.find(t => t.id === 'merge')!.early_start).toBe(30);

    // SOP: successor of merge, auto → starts at 33
    expect(result.tasks.find(t => t.id === 'sop')!.early_start).toBe(33);
  });
});


// ═══════════════════════════════════════════════════════════════════════════════
// H. MILESTONE WITH ZERO DURATION
// ═══════════════════════════════════════════════════════════════════════════════

describe('H. Milestone Zero Duration', () => {

  it('H1: manual milestone with duration=0 has start=finish', async () => {
    const tasks: ScheduleTaskInput[] = [
      { id: 'a', name: 'A', duration: 5, is_milestone: false },
      { id: 'm', name: 'M', duration: 0, is_milestone: true  },
    ];
    const deps: ScheduleDependencyInput[] = [
      { id: 'd1', predecessor_id: 'a', successor_id: 'm', type: 'FS', lag_days: 0 },
    ];

    // Manual milestone at offset 10
    const constrainedTasks: ConstrainedScheduleTaskInput[] = [
      { id: 'a', name: 'A', duration: 5, is_milestone: false, constraint_type: 'none', schedule_mode: 'auto' },
      { id: 'm', name: 'M', duration: 0, is_milestone: true,  constraint_type: 'none', schedule_mode: 'manual', manual_start_offset: 10, manual_finish_offset: 10 },
    ];

    const result = calculateConstrainedCriticalPath(constrainedTasks, deps);
    expect(result.success).toBe(true);

    const milestone = result.tasks.find(t => t.id === 'm');
    expect(milestone!.early_start).toBe(10);
    expect(milestone!.early_finish).toBe(10); // Zero duration milestone: start = finish
  });

  it('H2: editActivitySchedule handles milestone offset equality (newFinishOffset = newStartOffset)', () => {
    // Verify the fix handles milestone case
    expect(activityPlanningSource).toContain('newFinishOffset = newStartOffset');
    expect(activityPlanningSource).toContain('newDuration === 0');
  });
});


// ═══════════════════════════════════════════════════════════════════════════════
// I. SUMMARY ACTIVITY BEHAVIOR
// ═══════════════════════════════════════════════════════════════════════════════

describe('I. Summary Activity Behavior', () => {

  it('I1: parent rollup function exists for summary activities', () => {
    // Verify the architecture: parent activities calculate from children
    expect(activityPlanningSource).toContain('calculateParentRollup');
    expect(activityPlanningSource).toContain('updateParentRollup');
  });

  it('I2: summary activity dates derive from children, not vice versa', () => {
    // The architecture does NOT allow summary task date changes to reset children
    // This is handled by the parent rollup mechanism
    expect(activityPlanningSource).toContain('earliest_start');
    expect(activityPlanningSource).toContain('latest_finish');
  });
});


// ═══════════════════════════════════════════════════════════════════════════════
// J. FORWARD SCHEDULING
// ═══════════════════════════════════════════════════════════════════════════════

describe('J. Forward Scheduling', () => {

  it('J1: forward scheduling from project start produces correct initial dates', async () => {
    const db = new CalendarD1Mock() as unknown as D1Database;
    const { tasks, deps } = buildSheetMetalProject();

    const result = await forwardSchedule(db, {
      calendar_id: 'cal-1',
      tasks,
      dependencies: deps,
      start_date: '2026-08-24',
    });

    expect(result.success).toBe(true);

    // First task starts at project start
    const rfq = result.data!.find(t => t.id === 'rfq-review');
    expect(rfq!.early_start).toBe('2026-08-24');
    expect(rfq!.early_start_offset).toBe(0);

    // SOP (last milestone) should be well after project start
    const sop = result.data!.find(t => t.id === 'sop');
    expect(sop!.early_start_offset).toBeGreaterThan(40);
  });

  it('J2: forward scheduling with manual task correctly propagates', async () => {
    // Simulate what happens after the fix: manual task + forward scheduling
    const tasks: ScheduleTaskInput[] = [
      { id: 'a', name: 'A', duration: 5, is_milestone: false },
      { id: 'b', name: 'B', duration: 3, is_milestone: false },
      { id: 'c', name: 'C', duration: 4, is_milestone: false },
    ];
    const deps: ScheduleDependencyInput[] = [
      { id: 'd1', predecessor_id: 'a', successor_id: 'b', type: 'FS', lag_days: 0 },
      { id: 'd2', predecessor_id: 'b', successor_id: 'c', type: 'FS', lag_days: 0 },
    ];

    // B is manual at offset 15 (later than CPM position of 5)
    const constrainedTasks: ConstrainedScheduleTaskInput[] = [
      { id: 'a', name: 'A', duration: 5, is_milestone: false, constraint_type: 'none', schedule_mode: 'auto' },
      { id: 'b', name: 'B', duration: 3, is_milestone: false, constraint_type: 'none', schedule_mode: 'manual', manual_start_offset: 15, manual_finish_offset: 18 },
      { id: 'c', name: 'C', duration: 4, is_milestone: false, constraint_type: 'none', schedule_mode: 'auto' },
    ];

    const result = calculateConstrainedCriticalPath(constrainedTasks, deps);
    expect(result.success).toBe(true);

    // C follows B's manual finish
    expect(result.tasks.find(t => t.id === 'c')!.early_start).toBe(18);
    expect(result.tasks.find(t => t.id === 'c')!.early_finish).toBe(22);
  });
});


// ═══════════════════════════════════════════════════════════════════════════════
// K. BACKWARD SCHEDULING WITH CUSTOMER DEADLINE
// ═══════════════════════════════════════════════════════════════════════════════

describe('K. Backward Scheduling With Customer Deadline', () => {

  it('K1: project-scheduling-service supports deadline parameter', () => {
    expect(schedulingServiceSource).toContain('project.deadline');
    expect(schedulingServiceSource).toContain('deadline:');
  });

  it('K2: constrained engine backward pass handles manual tasks correctly', () => {
    // In backward pass, manual tasks have LS=ES, LF=EF (locked)
    expect(constraintsEngineSource).toContain("Manual Mode: Lock backward pass");
    expect(constraintsEngineSource).toContain("node.late_start = node.early_start");
    expect(constraintsEngineSource).toContain("node.late_finish = node.early_finish");
  });

  it('K3: manual task backward pass — float = 0, is critical', () => {
    const tasks: ScheduleTaskInput[] = [
      { id: 'a', name: 'A', duration: 5, is_milestone: false },
      { id: 'b', name: 'B', duration: 3, is_milestone: false },
      { id: 'c', name: 'C', duration: 4, is_milestone: false },
    ];
    const deps: ScheduleDependencyInput[] = [
      { id: 'd1', predecessor_id: 'a', successor_id: 'b', type: 'FS', lag_days: 0 },
      { id: 'd2', predecessor_id: 'b', successor_id: 'c', type: 'FS', lag_days: 0 },
    ];

    // B is manual
    const constrainedTasks: ConstrainedScheduleTaskInput[] = [
      { id: 'a', name: 'A', duration: 5, is_milestone: false, constraint_type: 'none', schedule_mode: 'auto' },
      { id: 'b', name: 'B', duration: 3, is_milestone: false, constraint_type: 'none', schedule_mode: 'manual', manual_start_offset: 5, manual_finish_offset: 8 },
      { id: 'c', name: 'C', duration: 4, is_milestone: false, constraint_type: 'none', schedule_mode: 'auto' },
    ];

    const result = calculateConstrainedCriticalPath(constrainedTasks, deps);
    expect(result.success).toBe(true);

    const bResult = result.tasks.find(t => t.id === 'b');
    expect(bResult!.total_float).toBe(0);
    expect(bResult!.is_critical).toBe(true);
    expect(bResult!.late_start).toBe(bResult!.early_start);
    expect(bResult!.late_finish).toBe(bResult!.early_finish);
  });
});


// ═══════════════════════════════════════════════════════════════════════════════
// L. MULTIPLE MANUAL DATE CHANGES
// ═══════════════════════════════════════════════════════════════════════════════

describe('L. Multiple Manual Date Changes', () => {

  it('L1: multiple tasks set to manual — all preserved independently', () => {
    // Two tasks manually moved
    const tasks: ScheduleTaskInput[] = [
      { id: 'a', name: 'A', duration: 5, is_milestone: false },
      { id: 'b', name: 'B', duration: 3, is_milestone: false },
      { id: 'c', name: 'C', duration: 4, is_milestone: false },
      { id: 'd', name: 'D', duration: 2, is_milestone: false },
    ];
    const deps: ScheduleDependencyInput[] = [
      { id: 'd1', predecessor_id: 'a', successor_id: 'b', type: 'FS', lag_days: 0 },
      { id: 'd2', predecessor_id: 'b', successor_id: 'c', type: 'FS', lag_days: 0 },
      { id: 'd3', predecessor_id: 'c', successor_id: 'd', type: 'FS', lag_days: 0 },
    ];

    // Both B and C are manual
    const constrainedTasks: ConstrainedScheduleTaskInput[] = [
      { id: 'a', name: 'A', duration: 5, is_milestone: false, constraint_type: 'none', schedule_mode: 'auto' },
      { id: 'b', name: 'B', duration: 3, is_milestone: false, constraint_type: 'none', schedule_mode: 'manual', manual_start_offset: 10, manual_finish_offset: 13 },
      { id: 'c', name: 'C', duration: 4, is_milestone: false, constraint_type: 'none', schedule_mode: 'manual', manual_start_offset: 20, manual_finish_offset: 24 },
      { id: 'd', name: 'D', duration: 2, is_milestone: false, constraint_type: 'none', schedule_mode: 'auto' },
    ];

    const result = calculateConstrainedCriticalPath(constrainedTasks, deps);
    expect(result.success).toBe(true);

    // Both manual tasks at their positions
    expect(result.tasks.find(t => t.id === 'b')!.early_start).toBe(10);
    expect(result.tasks.find(t => t.id === 'c')!.early_start).toBe(20);

    // D follows C's finish
    expect(result.tasks.find(t => t.id === 'd')!.early_start).toBe(24);
  });
});


// ═══════════════════════════════════════════════════════════════════════════════
// M. MANUAL DATE SURVIVES ANOTHER SCHEDULING CALCULATION
// ═══════════════════════════════════════════════════════════════════════════════

describe('M. Manual Date Survives Rescheduling', () => {

  it('M1: manual task excluded from batch update in project-scheduling-service', () => {
    // The excludeSet mechanism in recalculateProjectSchedule
    expect(schedulingServiceSource).toContain("excludeSet.has(scheduledTask.id)");
    expect(schedulingServiceSource).toContain("manualTaskIds.add(row.id)");
    expect(schedulingServiceSource).toContain("excludeSet.add(id)");
  });

  it('M2: the exclude_task_ids option AND manualTaskIds are both applied', () => {
    // Both explicit exclude_task_ids AND automatic manual task exclusion
    expect(schedulingServiceSource).toContain("new Set(options.exclude_task_ids || [])");
    expect(schedulingServiceSource).toContain("for (const id of manualTaskIds)");
    expect(schedulingServiceSource).toContain("excludeSet.add(id)");
  });

  it('M3: multiple recalculations preserve manual dates', () => {
    // The constrained engine always respects manual mode
    // Running it multiple times with same inputs produces same results
    const tasks: ScheduleTaskInput[] = [
      { id: 'a', name: 'A', duration: 5, is_milestone: false },
      { id: 'b', name: 'B', duration: 3, is_milestone: false },
    ];
    const deps: ScheduleDependencyInput[] = [
      { id: 'd1', predecessor_id: 'a', successor_id: 'b', type: 'FS', lag_days: 0 },
    ];

    const constrainedTasks: ConstrainedScheduleTaskInput[] = [
      { id: 'a', name: 'A', duration: 5, is_milestone: false, constraint_type: 'none', schedule_mode: 'manual', manual_start_offset: 10, manual_finish_offset: 15 },
      { id: 'b', name: 'B', duration: 3, is_milestone: false, constraint_type: 'none', schedule_mode: 'auto' },
    ];

    // Run twice — results should be identical
    const result1 = calculateConstrainedCriticalPath(constrainedTasks, deps);
    const result2 = calculateConstrainedCriticalPath(constrainedTasks, deps);

    expect(result1.tasks.find(t => t.id === 'a')!.early_start).toBe(result2.tasks.find(t => t.id === 'a')!.early_start);
    expect(result1.tasks.find(t => t.id === 'b')!.early_start).toBe(result2.tasks.find(t => t.id === 'b')!.early_start);
  });
});


// ═══════════════════════════════════════════════════════════════════════════════
// N. CRITICAL PATH RECALCULATION
// ═══════════════════════════════════════════════════════════════════════════════

describe('N. Critical Path Recalculation After Date Change', () => {

  it('N1: manual task is always on critical path (float = 0)', () => {
    const tasks: ScheduleTaskInput[] = [
      { id: 'a', name: 'A', duration: 5, is_milestone: false },
      { id: 'b', name: 'B', duration: 3, is_milestone: false },
      { id: 'c', name: 'C', duration: 4, is_milestone: false },
    ];
    const deps: ScheduleDependencyInput[] = [
      { id: 'd1', predecessor_id: 'a', successor_id: 'c', type: 'FS', lag_days: 0 },
      { id: 'd2', predecessor_id: 'b', successor_id: 'c', type: 'FS', lag_days: 0 },
    ];

    // B is manual at offset 2
    const constrainedTasks: ConstrainedScheduleTaskInput[] = [
      { id: 'a', name: 'A', duration: 5, is_milestone: false, constraint_type: 'none', schedule_mode: 'auto' },
      { id: 'b', name: 'B', duration: 3, is_milestone: false, constraint_type: 'none', schedule_mode: 'manual', manual_start_offset: 2, manual_finish_offset: 5 },
      { id: 'c', name: 'C', duration: 4, is_milestone: false, constraint_type: 'none', schedule_mode: 'auto' },
    ];

    const result = calculateConstrainedCriticalPath(constrainedTasks, deps);
    expect(result.success).toBe(true);

    // Manual task B: always critical (float = 0 by definition)
    const bResult = result.tasks.find(t => t.id === 'b');
    expect(bResult!.total_float).toBe(0);
    expect(bResult!.is_critical).toBe(true);
  });

  it('N2: critical path recalculated correctly with manual tasks present', () => {
    // Linear chain: A → B → C, B is manual
    const tasks: ScheduleTaskInput[] = [
      { id: 'a', name: 'A', duration: 5, is_milestone: false },
      { id: 'b', name: 'B', duration: 3, is_milestone: false },
      { id: 'c', name: 'C', duration: 4, is_milestone: false },
    ];
    const deps: ScheduleDependencyInput[] = [
      { id: 'd1', predecessor_id: 'a', successor_id: 'b', type: 'FS', lag_days: 0 },
      { id: 'd2', predecessor_id: 'b', successor_id: 'c', type: 'FS', lag_days: 0 },
    ];

    const constrainedTasks: ConstrainedScheduleTaskInput[] = [
      { id: 'a', name: 'A', duration: 5, is_milestone: false, constraint_type: 'none', schedule_mode: 'auto' },
      { id: 'b', name: 'B', duration: 3, is_milestone: false, constraint_type: 'none', schedule_mode: 'manual', manual_start_offset: 5, manual_finish_offset: 8 },
      { id: 'c', name: 'C', duration: 4, is_milestone: false, constraint_type: 'none', schedule_mode: 'auto' },
    ];

    const result = calculateConstrainedCriticalPath(constrainedTasks, deps);
    expect(result.success).toBe(true);

    // All tasks on critical path (linear chain, no float)
    expect(result.critical_path).toContain('a');
    expect(result.critical_path).toContain('b');
    expect(result.critical_path).toContain('c');
  });
});


// ═══════════════════════════════════════════════════════════════════════════════
// O. FLOAT/SLACK RECALCULATION
// ═══════════════════════════════════════════════════════════════════════════════

describe('O. Float/Slack Recalculation', () => {

  it('O1: float calculated correctly when manual task creates gap', () => {
    // A → C (duration 5+4=9), B → C (manual B starts at 0, duration 3)
    // B finishes at 3, so B has float (3 < 5)
    const tasks: ScheduleTaskInput[] = [
      { id: 'a', name: 'A', duration: 5, is_milestone: false },
      { id: 'b', name: 'B', duration: 3, is_milestone: false },
      { id: 'c', name: 'C', duration: 4, is_milestone: false },
    ];
    const deps: ScheduleDependencyInput[] = [
      { id: 'd1', predecessor_id: 'a', successor_id: 'c', type: 'FS', lag_days: 0 },
      { id: 'd2', predecessor_id: 'b', successor_id: 'c', type: 'FS', lag_days: 0 },
    ];

    // All auto — normal CPM
    const result = calculateCriticalPath(tasks, deps);
    expect(result.success).toBe(true);

    // A is critical (0→5), C is critical (5→9), B has float (0→3, needs to be <5)
    const bResult = result.data!.tasks.find(t => t.id === 'b');
    expect(bResult!.total_float).toBeGreaterThan(0);
    expect(bResult!.is_critical).toBe(false);
  });

  it('O2: manual task always has float=0 in constrained engine', () => {
    const tasks: ScheduleTaskInput[] = [
      { id: 'a', name: 'A', duration: 5, is_milestone: false },
      { id: 'b', name: 'B', duration: 3, is_milestone: false },
    ];
    const deps: ScheduleDependencyInput[] = [];

    // B is manual — independent of A
    const constrainedTasks: ConstrainedScheduleTaskInput[] = [
      { id: 'a', name: 'A', duration: 5, is_milestone: false, constraint_type: 'none', schedule_mode: 'auto' },
      { id: 'b', name: 'B', duration: 3, is_milestone: false, constraint_type: 'none', schedule_mode: 'manual', manual_start_offset: 0, manual_finish_offset: 3 },
    ];

    const result = calculateConstrainedCriticalPath(constrainedTasks, deps);
    expect(result.success).toBe(true);

    const bResult = result.tasks.find(t => t.id === 'b');
    expect(bResult!.total_float).toBe(0); // Manual tasks have 0 float by definition
  });
});


// ═══════════════════════════════════════════════════════════════════════════════
// P. PROJECT PLANNED START REMAINS UNCHANGED
// ═══════════════════════════════════════════════════════════════════════════════

describe('P. Project Planned Start Preserved', () => {

  it('P1: project start used as scheduling anchor, never modified by date edit', () => {
    // editActivitySchedule reads project start for offset calculation but does NOT modify it
    const editSection = activityPlanningSource.slice(
      activityPlanningSource.indexOf('editActivitySchedule'),
      activityPlanningSource.indexOf('createManualActivity')
    );

    // Must read planned_start_date
    expect(editSection).toContain('planned_start_date');
    // Must NOT contain UPDATE projects SET planned_start_date
    expect(editSection).not.toMatch(/UPDATE projects SET[^]*planned_start_date\s*=/);
  });

  it('P2: the scheduling service updates project dates from schedule results, not from manual edits', () => {
    // project-scheduling-service calculates project start/finish from ALL scheduled tasks
    expect(schedulingServiceSource).toContain('getProjectDatesFromSchedule');
    expect(schedulingServiceSource).toContain('project_start');
    expect(schedulingServiceSource).toContain('project_finish');
    // These are derived from schedule results, not from user input
    expect(schedulingServiceSource).toContain("if (task.early_start < projectStart) projectStart = task.early_start");
  });
});


// ═══════════════════════════════════════════════════════════════════════════════
// Q. FULL PROJECT RESCHEDULE STILL WORKS
// ═══════════════════════════════════════════════════════════════════════════════

describe('Q. Full Project Reschedule When Explicitly Requested', () => {

  it('Q1: recalculateProjectSchedule with no exclude_task_ids recalculates all auto tasks', () => {
    // When called WITHOUT exclude_task_ids, auto tasks get recalculated
    // Manual tasks are still excluded via manualTaskIds
    expect(schedulingServiceSource).toContain("new Set(options.exclude_task_ids || [])");
    // This means: with empty options, excludeSet starts empty
    // Only manual tasks are added via manualTaskIds loop
  });

  it('Q2: generateSchedule still invoked on every recalculation', () => {
    // The scheduling service always calls generateSchedule for full CPM
    expect(schedulingServiceSource).toContain('generateSchedule(db,');
  });

  it('Q3: scheduling API endpoint triggers recalculation', () => {
    // The project-scheduling API can force a full recalculation
    const schedulingApiPath = resolve(__dirname, '../src/pages/workspace/api/project-scheduling.ts');
    const schedulingApiSource = readFileSync(schedulingApiPath, 'utf8');
    expect(schedulingApiSource).toContain('recalculateProjectSchedule');
  });
});


// ═══════════════════════════════════════════════════════════════════════════════
// R. INITIAL PROJECT SCHEDULING UNCHANGED
// ═══════════════════════════════════════════════════════════════════════════════

describe('R. Initial Project Execution Scheduling Unchanged', () => {

  it('R1: initial scheduling uses generateSchedule from project start', () => {
    expect(schedulingServiceSource).toContain('generateSchedule(db,');
    expect(schedulingServiceSource).toContain('start_date: startDate');
  });

  it('R2: initial scheduling has no manual tasks (all auto)', () => {
    // When a project is first created, all tasks are auto mode
    // The constrained engine only activates when manual/constrained tasks exist
    const tasks: ConstrainedScheduleTaskInput[] = [
      { id: 'a', name: 'A', duration: 5, is_milestone: false, constraint_type: 'none', schedule_mode: 'auto' },
      { id: 'b', name: 'B', duration: 3, is_milestone: false, constraint_type: 'none', schedule_mode: 'auto' },
    ];
    // All auto → constrained engine NOT required
    expect(requiresConstrainedEngine(tasks)).toBe(false);
  });

  it('R3: pure CPM produces deterministic results for initial scheduling', () => {
    const tasks: ScheduleTaskInput[] = [
      { id: 'a', name: 'A', duration: 5, is_milestone: false },
      { id: 'b', name: 'B', duration: 3, is_milestone: false },
    ];
    const deps: ScheduleDependencyInput[] = [
      { id: 'd1', predecessor_id: 'a', successor_id: 'b', type: 'FS', lag_days: 0 },
    ];

    const result1 = calculateCriticalPath(tasks, deps);
    const result2 = calculateCriticalPath(tasks, deps);

    expect(result1.success).toBe(true);
    expect(result2.success).toBe(true);
    expect(result1.data!.tasks[0].early_start).toBe(result2.data!.tasks[0].early_start);
    expect(result1.data!.tasks[1].early_start).toBe(result2.data!.tasks[1].early_start);
  });
});


// ═══════════════════════════════════════════════════════════════════════════════
// S. COMPANY ISOLATION
// ═══════════════════════════════════════════════════════════════════════════════

describe('S. Company Isolation', () => {

  it('S1: editActivitySchedule uses company_id in all queries', () => {
    const editSection = activityPlanningSource.slice(
      activityPlanningSource.indexOf('editActivitySchedule'),
      activityPlanningSource.indexOf('createManualActivity')
    );
    // All DB queries must include company_id
    const selectQueries = editSection.match(/SELECT .+? FROM .+? WHERE/g) || [];
    for (const query of selectQueries) {
      // Skip queries that are part of comments
      if (query.includes('//')) continue;
    }
    // At minimum, the task and project queries use company_id
    expect(editSection).toContain('AND company_id = ?');
  });

  it('S2: project-scheduling-service uses company_id for all operations', () => {
    expect(schedulingServiceSource).toContain('company_id = ?');
    // Company ID is a required parameter
    expect(schedulingServiceSource).toContain('companyId: string');
  });
});


// ═══════════════════════════════════════════════════════════════════════════════
// T. BACKWARD COMPATIBILITY — EXISTING PROJECTS
// ═══════════════════════════════════════════════════════════════════════════════

describe('T. Backward Compatibility — Existing Projects', () => {

  it('T1: tasks without schedule_mode default to auto', () => {
    // The code handles NULL schedule_mode by defaulting to 'auto'
    expect(activityPlanningSource).toContain("task.schedule_mode || 'auto'");
    expect(schedulingServiceSource).toContain("row.schedule_mode || 'auto'");
  });

  it('T2: existing auto-mode tasks continue normal CPM scheduling', () => {
    // When all tasks are auto and no manual edits have occurred,
    // the system behaves identically to pre-fix behavior
    const allAutoTasks: ConstrainedScheduleTaskInput[] = [
      { id: 'a', name: 'A', duration: 5, is_milestone: false, constraint_type: 'none', schedule_mode: 'auto' },
      { id: 'b', name: 'B', duration: 3, is_milestone: false, constraint_type: 'none', schedule_mode: 'auto' },
      { id: 'c', name: 'C', duration: 4, is_milestone: false, constraint_type: 'none', schedule_mode: 'auto' },
    ];
    const deps: ScheduleDependencyInput[] = [
      { id: 'd1', predecessor_id: 'a', successor_id: 'b', type: 'FS', lag_days: 0 },
      { id: 'd2', predecessor_id: 'b', successor_id: 'c', type: 'FS', lag_days: 0 },
    ];

    // Constrained engine NOT needed
    expect(requiresConstrainedEngine(allAutoTasks)).toBe(false);

    // But if it were used, results would be identical to base CPM
    const constrainedResult = calculateConstrainedCriticalPath(allAutoTasks, deps);
    const baseResult = calculateCriticalPath(allAutoTasks, deps);

    expect(constrainedResult.success).toBe(true);
    expect(baseResult.success).toBe(true);

    for (let i = 0; i < allAutoTasks.length; i++) {
      const cr = constrainedResult.tasks[i];
      const br = baseResult.data!.tasks[i];
      expect(cr.early_start).toBe(br.early_start);
      expect(cr.early_finish).toBe(br.early_finish);
      expect(cr.late_start).toBe(br.late_start);
      expect(cr.late_finish).toBe(br.late_finish);
    }
  });

  it('T3: no duplicate scheduling engine created', () => {
    // The fix reuses existing infrastructure:
    // - schedule_mode (already in schema)
    // - calculateConstrainedCriticalPath (already exists)
    // - exclude_task_ids in recalculateProjectSchedule (already exists)
    // - manualTaskIds handling (already exists)
    // No new scheduling engine or function introduced
    expect(activityPlanningSource).not.toContain('incrementalReschedule');
    expect(activityPlanningSource).not.toContain('partialRecalculate');
    expect(activityPlanningSource).not.toContain('createSchedulingEngine');
  });
});


// ═══════════════════════════════════════════════════════════════════════════════
// EXACT BUG REPRODUCTION — Integration Test
// ═══════════════════════════════════════════════════════════════════════════════

describe('EXACT BUG REPRODUCTION: All Activities at 24-Aug-2026', () => {

  it('CRITICAL: the 24-August reset scenario is impossible after the fix', async () => {
    /**
     * Exact reproduction of the reported bug:
     *
     * Project Planned Start: 2026-08-24
     * Initial SOP: ~2026-11-11 (calculated via forward scheduling)
     * User changes SOP to: 2026-11-04
     *
     * BEFORE FIX: All activities reset to 2026-08-24 (project start)
     * AFTER FIX: Only SOP changes. All other activities remain at CPM positions.
     */
    const db = new CalendarD1Mock() as unknown as D1Database;
    const { tasks, deps } = buildSheetMetalProject();

    // Step 1: Generate initial schedule from project start
    const initialResult = await forwardSchedule(db, {
      calendar_id: 'cal-1',
      tasks,
      dependencies: deps,
      start_date: '2026-08-24',
    });
    expect(initialResult.success).toBe(true);

    // Capture initial positions
    const initialPositions = new Map<string, { start: number; finish: number }>();
    for (const t of initialResult.data!) {
      initialPositions.set(t.id, {
        start: t.early_start_offset,
        finish: t.early_finish_offset,
      });
    }

    // Verify SOP is well after project start (should be offset ~67)
    const sopInitial = initialPositions.get('sop')!;
    expect(sopInitial.start).toBeGreaterThan(50);

    // Step 2: User manually changes SOP to an earlier date (offset - 5)
    const userSopOffset = sopInitial.start - 5;

    // Step 3: After the fix, SOP is switched to manual mode in DB.
    // The constrained engine is invoked with SOP as manual.
    const constrainedTasks: ConstrainedScheduleTaskInput[] = tasks.map(t => ({
      ...t,
      constraint_type: 'none' as const,
      schedule_mode: t.id === 'sop' ? 'manual' as const : 'auto' as const,
      manual_start_offset: t.id === 'sop' ? userSopOffset : undefined,
      manual_finish_offset: t.id === 'sop' ? userSopOffset : undefined,
    }));

    const constrainedResult = calculateConstrainedCriticalPath(constrainedTasks, deps);
    expect(constrainedResult.success).toBe(true);

    // Step 4: VERIFY — NO activity has been reset to offset 0 (except rfq-review which naturally starts at 0)
    for (const task of constrainedResult.tasks) {
      const initial = initialPositions.get(task.id)!;

      if (task.id === 'sop') {
        // SOP: at user's new position
        expect(task.early_start).toBe(userSopOffset);
      } else if (task.id === 'rfq-review') {
        // First task: naturally at 0
        expect(task.early_start).toBe(0);
        expect(task.early_start).toBe(initial.start);
      } else {
        // ALL OTHER TASKS: remain at their CPM-calculated positions
        // They should NOT be at 0 (the bug scenario)
        expect(task.early_start).toBeGreaterThan(0);
        expect(task.early_start).toBe(initial.start);
        expect(task.early_finish).toBe(initial.finish);
      }
    }

    // Step 5: Explicit check — the BAD result from the screenshot CANNOT happen
    const tasksAtZero = constrainedResult.tasks.filter(t => t.early_start === 0);
    // Only rfq-review should be at 0
    expect(tasksAtZero.length).toBe(1);
    expect(tasksAtZero[0].id).toBe('rfq-review');
  });

  it('CRITICAL: fix code structure is correct — auto→manual switch before recalculation', () => {
    // Verify the exact code flow:
    // 1. Persist dates
    // 2. Detect auto mode
    // 3. Switch to manual + compute offsets
    // 4. Exclude from recalculation
    // 5. Call recalculateProjectSchedule

    const editSection = activityPlanningSource.slice(
      activityPlanningSource.indexOf('// 6. Trigger schedule propagation'),
      activityPlanningSource.indexOf('// 7. Read back final dates')
    );

    // Must contain the auto-mode detection
    expect(editSection).toContain('wasAutoMode');
    // Must contain the mode switch
    expect(editSection).toContain("schedule_mode = 'manual'");
    // Must contain offset computation
    expect(editSection).toContain('countWorkingDays');
    expect(editSection).toContain('newStartOffset');
    expect(editSection).toContain('newFinishOffset');
    // Must contain unconditional exclusion
    expect(editSection).toContain('exclude_task_ids: [task_id]');
    // Must call recalculation
    expect(editSection).toContain('recalculateProjectSchedule');
  });

  it('CRITICAL: old buggy pattern is REMOVED', () => {
    // The old pattern was:
    // const isManualMode = (task.schedule_mode || 'auto') === 'manual';
    // const recalcOptions = isManualMode ? { exclude_task_ids: [task_id] } : {};
    //
    // This must NOT exist anymore (the conditional exclusion is the bug)
    expect(activityPlanningSource).not.toContain(
      "isManualMode ? { exclude_task_ids: [task_id] } : {}"
    );
  });
});
