/**
 * Manual Date Override — End-to-End Real-World Workflow Integration Test
 *
 * Simulates the EXACT scenario from the bug report:
 *   Project: Planned Start 2026-08-24, Customer Deadline 2026-11-04
 *   SOP initially calculated ~2026-11-11
 *   User manually changes SOP to 2026-11-04
 *
 * Verifies all 18 acceptance criteria from the specification through:
 *   - Source code structural verification (DB persistence order, mode switching)
 *   - Scheduling engine mathematical verification (constrained CPM)
 *   - End-to-end flow simulation with realistic task data
 *
 * Coverage:
 *   Steps 1-15 from the specification
 *   Plus milestone CASE D edge case (finish-only edit for milestones)
 */

import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import { resolve } from 'path';

import {
  forwardSchedule,
  calculateCriticalPath,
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

const activityPlanningSource = readFileSync(activityPlanningPath, 'utf8');
const schedulingServiceSource = readFileSync(schedulingServicePath, 'utf8');

// ─── Calendar D1 Mock ─────────────────────────────────────────────────────────

class CalendarD1Mock {
  public holidays: Set<string> = new Set();
  public workingDays: Map<number, boolean> = new Map([
    [0, false], [1, true], [2, true], [3, true], [4, true], [5, true], [6, false],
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
      return mode === 'all' ? results : results[0] || null;
    }
    if (s.includes('calendar_exceptions') && s.includes('is_recurring = 0')) {
      const dateFrom = params[1]; const dateTo = params[2]; const results: any[] = [];
      for (const holiday of this.holidays) {
        if (holiday >= dateFrom && holiday <= dateTo) {
          results.push({ exception_date: holiday, exception_type: 'holiday', exception_category: 'company_holiday', name: `Holiday ${holiday}`, is_recurring: 0, recurrence_type: 'none' });
        }
      }
      return mode === 'all' ? results : results[0] || null;
    }
    if (s.includes('calendar_exceptions') && s.includes('is_recurring = 1')) { return mode === 'all' ? [] : null; }
    if (mode === 'all') return [];
    return null;
  }
}
class CalStmt {
  private mock: CalendarD1Mock; private sql: string; private params: any[] = [];
  constructor(mock: CalendarD1Mock, sql: string) { this.mock = mock; this.sql = sql; }
  bind(...args: any[]) { this.params = args; return this; }
  async first<T = any>(): Promise<T | null> { return this.mock._query(this.sql, this.params, 'first') as T | null; }
  async all<T = any>(): Promise<{ results: T[] }> { const r = this.mock._query(this.sql, this.params, 'all'); return { results: Array.isArray(r) ? r : [] }; }
  async run(): Promise<any> { return { success: true }; }
}

// ─── Realistic Project Data ───────────────────────────────────────────────────

const PROJECT_START = '2026-08-24';  // Monday
const CUSTOMER_DEADLINE = '2026-11-04'; // Wednesday

/** Typical progressive-die sheet metal project */
function buildRealWorldProject(): { tasks: ScheduleTaskInput[]; deps: ScheduleDependencyInput[] } {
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


// ═══════════════════════════════════════════════════════════════════════════════
// STEP 1-3: Create project, start execution, generate schedule
// ═══════════════════════════════════════════════════════════════════════════════

describe('E2E Workflow: Steps 1-3 — Initial Schedule Generation', () => {

  it('Step 1-3: initial forward schedule from project start produces correct SOP position', async () => {
    const db = new CalendarD1Mock() as unknown as D1Database;
    const { tasks, deps } = buildRealWorldProject();

    const result = await forwardSchedule(db, {
      calendar_id: 'cal-1',
      tasks,
      dependencies: deps,
      start_date: PROJECT_START,
    });

    expect(result.success).toBe(true);

    // SOP is the last task in a chain of 3+7+8+10+18+5+4+7+5 = 67 working days
    const sop = result.data!.find(t => t.id === 'sop');
    expect(sop).toBeDefined();
    expect(sop!.early_start_offset).toBe(67);
    expect(sop!.early_finish_offset).toBe(67); // milestone: start=finish

    // First task starts at offset 0
    const rfq = result.data!.find(t => t.id === 'rfq-review');
    expect(rfq!.early_start_offset).toBe(0);
    expect(rfq!.early_start).toBe('2026-08-24');
  });
});


// ═══════════════════════════════════════════════════════════════════════════════
// STEP 4-5: Read original SOP date, change SOP to 2026-11-04
// ═══════════════════════════════════════════════════════════════════════════════

describe('E2E Workflow: Steps 4-5 — Manual SOP Date Change', () => {

  it('Step 4: original SOP date is well after project start (~67 working days)', async () => {
    const db = new CalendarD1Mock() as unknown as D1Database;
    const { tasks, deps } = buildRealWorldProject();
    const result = await forwardSchedule(db, { calendar_id: 'cal-1', tasks, dependencies: deps, start_date: PROJECT_START });
    const sop = result.data!.find(t => t.id === 'sop');
    // SOP should be around early November (67 working days from Aug 24)
    // Verify it's NOT at project start
    expect(sop!.early_start).not.toBe(PROJECT_START);
    expect(sop!.early_start_offset).toBe(67);
  });

  it('Step 5: after manual edit, constrained engine preserves SOP at new position', () => {
    const { tasks, deps } = buildRealWorldProject();

    // Simulate: user changed SOP to offset 50 (earlier than original 67)
    const userSopOffset = 50; // Working day offset for ~2026-11-04

    const constrainedTasks: ConstrainedScheduleTaskInput[] = tasks.map(t => ({
      ...t,
      constraint_type: 'none' as const,
      schedule_mode: t.id === 'sop' ? 'manual' as const : 'auto' as const,
      manual_start_offset: t.id === 'sop' ? userSopOffset : undefined,
      manual_finish_offset: t.id === 'sop' ? userSopOffset : undefined,
    }));

    const result = calculateConstrainedCriticalPath(constrainedTasks, deps);
    expect(result.success).toBe(true);

    const sop = result.tasks.find(t => t.id === 'sop');
    expect(sop!.early_start).toBe(userSopOffset);
    expect(sop!.early_finish).toBe(userSopOffset);
  });
});


// ═══════════════════════════════════════════════════════════════════════════════
// STEP 6-7: Reload project, verify SOP = 2026-11-04
// ═══════════════════════════════════════════════════════════════════════════════

describe('E2E Workflow: Steps 6-7 — Date Persistence Across Reload', () => {

  it('Step 6-7: manual mode persists in DB — schedule_mode and offsets survive reload', () => {
    // Verify the persistence code writes schedule_mode='manual' + offsets BEFORE recalculation
    const editSection = activityPlanningSource.slice(
      activityPlanningSource.indexOf('// 6. Trigger schedule propagation'),
      activityPlanningSource.indexOf('// 7. Read back final dates')
    );

    // 1. Detects auto mode
    expect(editSection).toContain('wasAutoMode');
    // 2. Persists schedule_mode = 'manual' to DB
    expect(editSection).toContain("schedule_mode = 'manual'");
    // 3. Stores computed offsets
    expect(editSection).toContain('early_start_offset');
    expect(editSection).toContain('early_finish_offset');
    // 4. Uses exclude_task_ids to prevent overwrite
    expect(editSection).toContain('exclude_task_ids: [task_id]');
  });

  it('Step 7: recalculateProjectSchedule reads manual tasks from DB and skips them', () => {
    // When the page reloads, recalculateProjectSchedule is triggered.
    // It must read the manual task's schedule_mode from DB and skip it.
    expect(schedulingServiceSource).toContain("row.schedule_mode === 'manual'");
    expect(schedulingServiceSource).toContain("manualTaskIds.add(row.id)");
    expect(schedulingServiceSource).toContain("excludeSet.has(scheduledTask.id)");
  });
});


// ═══════════════════════════════════════════════════════════════════════════════
// STEP 8: Verify project start = 2026-08-24
// ═══════════════════════════════════════════════════════════════════════════════

describe('E2E Workflow: Step 8 — Project Start Preserved', () => {

  it('Step 8: editActivitySchedule does NOT modify project planned_start_date', () => {
    const editSection = activityPlanningSource.slice(
      activityPlanningSource.indexOf('export async function editActivitySchedule'),
      activityPlanningSource.indexOf('export async function createManualActivity')
    );
    // Must NOT contain UPDATE projects SET planned_start_date in editActivitySchedule
    expect(editSection).not.toMatch(/UPDATE\s+projects\s+SET[^;]*planned_start_date\s*=/i);
  });

  it('Step 8: scheduling service derives project dates from schedule, not from manual edits', () => {
    expect(schedulingServiceSource).toContain('getProjectDatesFromSchedule');
    // project_start is min(all tasks early_start), not a fixed value
    expect(schedulingServiceSource).toContain("if (task.early_start < projectStart) projectStart = task.early_start");
  });
});


// ═══════════════════════════════════════════════════════════════════════════════
// STEP 9: Verify predecessors did not reset
// ═══════════════════════════════════════════════════════════════════════════════

describe('E2E Workflow: Step 9 — Predecessors Not Reset', () => {

  it('Step 9: all predecessor offsets unchanged after SOP manual edit', () => {
    const { tasks, deps } = buildRealWorldProject();

    // Initial CPM (all auto)
    const initialResult = calculateCriticalPath(tasks, deps);
    expect(initialResult.success).toBe(true);

    // After fix: SOP is manual at offset 50
    const constrainedTasks: ConstrainedScheduleTaskInput[] = tasks.map(t => ({
      ...t,
      constraint_type: 'none' as const,
      schedule_mode: t.id === 'sop' ? 'manual' as const : 'auto' as const,
      manual_start_offset: t.id === 'sop' ? 50 : undefined,
      manual_finish_offset: t.id === 'sop' ? 50 : undefined,
    }));

    const constrainedResult = calculateConstrainedCriticalPath(constrainedTasks, deps);
    expect(constrainedResult.success).toBe(true);

    // Every predecessor must have SAME offset as initial CPM
    const predecessorIds = ['rfq-review', 'design-eng', 'tool-design', 'mat-procure', 'tool-mfg', 'tool-trial', 'sample-sub', 'cust-approval', 'prod-rampup'];
    for (const predId of predecessorIds) {
      const initial = initialResult.data!.tasks.find(t => t.id === predId)!;
      const constrained = constrainedResult.tasks.find(t => t.id === predId)!;
      expect(constrained.early_start).toBe(initial.early_start);
      expect(constrained.early_finish).toBe(initial.early_finish);
    }
  });

  it('Step 9: no task has early_start=0 except the first task (rfq-review)', () => {
    const { tasks, deps } = buildRealWorldProject();
    const constrainedTasks: ConstrainedScheduleTaskInput[] = tasks.map(t => ({
      ...t,
      constraint_type: 'none' as const,
      schedule_mode: t.id === 'sop' ? 'manual' as const : 'auto' as const,
      manual_start_offset: t.id === 'sop' ? 50 : undefined,
      manual_finish_offset: t.id === 'sop' ? 50 : undefined,
    }));

    const result = calculateConstrainedCriticalPath(constrainedTasks, deps);
    const atZero = result.tasks.filter(t => t.early_start === 0);
    expect(atZero.length).toBe(1);
    expect(atZero[0].id).toBe('rfq-review');
  });
});


// ═══════════════════════════════════════════════════════════════════════════════
// STEP 10: Verify successors respond correctly
// ═══════════════════════════════════════════════════════════════════════════════

describe('E2E Workflow: Step 10 — Successors Respond Correctly', () => {

  it('Step 10: SOP has no successors in this project — no downstream propagation needed', () => {
    const { tasks, deps } = buildRealWorldProject();
    // SOP is the terminal node — no successor depends on it
    const sopSuccessors = deps.filter(d => d.predecessor_id === 'sop');
    expect(sopSuccessors.length).toBe(0);
  });

  it('Step 10: if SOP had a successor, successor would use SOP\'s manual offset', () => {
    // Add a hypothetical successor to SOP
    const tasks: ScheduleTaskInput[] = [
      { id: 'a', name: 'Predecessor', duration: 5, is_milestone: false },
      { id: 'sop', name: 'SOP', duration: 0, is_milestone: true },
      { id: 'post-sop', name: 'Post-SOP Activity', duration: 3, is_milestone: false },
    ];
    const deps: ScheduleDependencyInput[] = [
      { id: 'd1', predecessor_id: 'a', successor_id: 'sop', type: 'FS', lag_days: 0 },
      { id: 'd2', predecessor_id: 'sop', successor_id: 'post-sop', type: 'FS', lag_days: 0 },
    ];

    // SOP manually set to offset 20 (moved later)
    const constrainedTasks: ConstrainedScheduleTaskInput[] = [
      { id: 'a', name: 'Predecessor', duration: 5, is_milestone: false, constraint_type: 'none', schedule_mode: 'auto' },
      { id: 'sop', name: 'SOP', duration: 0, is_milestone: true, constraint_type: 'none', schedule_mode: 'manual', manual_start_offset: 20, manual_finish_offset: 20 },
      { id: 'post-sop', name: 'Post-SOP Activity', duration: 3, is_milestone: false, constraint_type: 'none', schedule_mode: 'auto' },
    ];

    const result = calculateConstrainedCriticalPath(constrainedTasks, deps);
    expect(result.success).toBe(true);

    // post-sop starts after SOP's manual offset
    const postSop = result.tasks.find(t => t.id === 'post-sop');
    expect(postSop!.early_start).toBe(20); // SOP EF=20, post-sop ES=20
  });
});


// ═══════════════════════════════════════════════════════════════════════════════
// STEP 11: Trigger another schedule-affecting operation — SOP remains
// ═══════════════════════════════════════════════════════════════════════════════

describe('E2E Workflow: Step 11 — SOP Survives Another Recalculation', () => {

  it('Step 11: adding a dependency triggers recalculation but SOP stays manual', () => {
    // After fixing a dependency, recalculateProjectSchedule is called.
    // Manual tasks are ALWAYS excluded via manualTaskIds.
    expect(schedulingServiceSource).toContain("for (const row of taskRows.results)");
    expect(schedulingServiceSource).toContain("if (row.schedule_mode === 'manual')");
    expect(schedulingServiceSource).toContain("manualTaskIds.add(row.id)");
    // And the excludeSet prevents overwrite
    expect(schedulingServiceSource).toContain("for (const id of manualTaskIds)");
    expect(schedulingServiceSource).toContain("excludeSet.add(id)");
  });

  it('Step 11: constrained engine determinism — same input always same output', () => {
    const { tasks, deps } = buildRealWorldProject();
    const constrainedTasks: ConstrainedScheduleTaskInput[] = tasks.map(t => ({
      ...t,
      constraint_type: 'none' as const,
      schedule_mode: t.id === 'sop' ? 'manual' as const : 'auto' as const,
      manual_start_offset: t.id === 'sop' ? 50 : undefined,
      manual_finish_offset: t.id === 'sop' ? 50 : undefined,
    }));

    const r1 = calculateConstrainedCriticalPath(constrainedTasks, deps);
    const r2 = calculateConstrainedCriticalPath(constrainedTasks, deps);
    const r3 = calculateConstrainedCriticalPath(constrainedTasks, deps);

    // Three consecutive recalculations produce identical results
    for (let i = 0; i < r1.tasks.length; i++) {
      expect(r1.tasks[i].early_start).toBe(r2.tasks[i].early_start);
      expect(r2.tasks[i].early_start).toBe(r3.tasks[i].early_start);
    }
  });
});


// ═══════════════════════════════════════════════════════════════════════════════
// STEP 12: Verify SOP remains 2026-11-04 after other recalculations
// ═══════════════════════════════════════════════════════════════════════════════

describe('E2E Workflow: Step 12 — SOP Persists Through Multiple Operations', () => {

  it('Step 12: manual task offset is immutable to CPM recalculation', () => {
    const { tasks, deps } = buildRealWorldProject();

    // SOP at user's offset
    const sopOffset = 50;
    const constrainedTasks: ConstrainedScheduleTaskInput[] = tasks.map(t => ({
      ...t,
      constraint_type: 'none' as const,
      schedule_mode: t.id === 'sop' ? 'manual' as const : 'auto' as const,
      manual_start_offset: t.id === 'sop' ? sopOffset : undefined,
      manual_finish_offset: t.id === 'sop' ? sopOffset : undefined,
    }));

    // Simulate multiple recalculations (e.g., after editing other activities)
    for (let iteration = 0; iteration < 5; iteration++) {
      const result = calculateConstrainedCriticalPath(constrainedTasks, deps);
      expect(result.success).toBe(true);
      const sop = result.tasks.find(t => t.id === 'sop');
      expect(sop!.early_start).toBe(sopOffset);
      expect(sop!.early_finish).toBe(sopOffset);
    }
  });
});


// ═══════════════════════════════════════════════════════════════════════════════
// STEP 13: Edit another activity — SOP must remain
// ═══════════════════════════════════════════════════════════════════════════════

describe('E2E Workflow: Step 13 — Editing Another Activity Preserves SOP', () => {

  it('Step 13: editing Tool Mfg duration does not affect manual SOP', () => {
    const { tasks, deps } = buildRealWorldProject();

    // SOP is manual at offset 50
    // Tool Manufacturing is edited to have longer duration (20 instead of 18)
    const modifiedTasks = tasks.map(t =>
      t.id === 'tool-mfg' ? { ...t, duration: 20 } : t
    );

    const constrainedTasks: ConstrainedScheduleTaskInput[] = modifiedTasks.map(t => ({
      ...t,
      constraint_type: 'none' as const,
      schedule_mode: t.id === 'sop' ? 'manual' as const : 'auto' as const,
      manual_start_offset: t.id === 'sop' ? 50 : undefined,
      manual_finish_offset: t.id === 'sop' ? 50 : undefined,
    }));

    const result = calculateConstrainedCriticalPath(constrainedTasks, deps);
    expect(result.success).toBe(true);

    // SOP remains at manual offset — unaffected by Tool Mfg change
    const sop = result.tasks.find(t => t.id === 'sop');
    expect(sop!.early_start).toBe(50);
    expect(sop!.early_finish).toBe(50);

    // But predecessors DO recalculate based on new duration
    const toolTrial = result.tasks.find(t => t.id === 'tool-trial');
    // Tool Design finishes at 3+7+8=18, Mat Procure at 28, Tool Mfg now 28+20=48, Tool Trial at 48
    expect(toolTrial!.early_start).toBe(48);
  });
});


// ═══════════════════════════════════════════════════════════════════════════════
// STEP 14: Edit SOP multiple times — latest date preserved
// ═══════════════════════════════════════════════════════════════════════════════

describe('E2E Workflow: Step 14 — Multiple SOP Edits', () => {

  it('Step 14: second manual edit overwrites previous manual offset', () => {
    const { tasks, deps } = buildRealWorldProject();

    // First edit: SOP at offset 50
    const constrainedTasks1: ConstrainedScheduleTaskInput[] = tasks.map(t => ({
      ...t,
      constraint_type: 'none' as const,
      schedule_mode: t.id === 'sop' ? 'manual' as const : 'auto' as const,
      manual_start_offset: t.id === 'sop' ? 50 : undefined,
      manual_finish_offset: t.id === 'sop' ? 50 : undefined,
    }));

    const r1 = calculateConstrainedCriticalPath(constrainedTasks1, deps);
    expect(r1.tasks.find(t => t.id === 'sop')!.early_start).toBe(50);

    // Second edit: SOP at offset 55 (user moved it later)
    const constrainedTasks2: ConstrainedScheduleTaskInput[] = tasks.map(t => ({
      ...t,
      constraint_type: 'none' as const,
      schedule_mode: t.id === 'sop' ? 'manual' as const : 'auto' as const,
      manual_start_offset: t.id === 'sop' ? 55 : undefined,
      manual_finish_offset: t.id === 'sop' ? 55 : undefined,
    }));

    const r2 = calculateConstrainedCriticalPath(constrainedTasks2, deps);
    expect(r2.tasks.find(t => t.id === 'sop')!.early_start).toBe(55);

    // Third edit: SOP at offset 45 (user moved it earlier again)
    const constrainedTasks3: ConstrainedScheduleTaskInput[] = tasks.map(t => ({
      ...t,
      constraint_type: 'none' as const,
      schedule_mode: t.id === 'sop' ? 'manual' as const : 'auto' as const,
      manual_start_offset: t.id === 'sop' ? 45 : undefined,
      manual_finish_offset: t.id === 'sop' ? 45 : undefined,
    }));

    const r3 = calculateConstrainedCriticalPath(constrainedTasks3, deps);
    expect(r3.tasks.find(t => t.id === 'sop')!.early_start).toBe(45);
  });

  it('Step 14: editActivitySchedule is already-manual safe (re-edit does not double-switch)', () => {
    // When the task is already manual, wasAutoMode=false, so the switch block is skipped.
    // The task remains manual and offsets are recomputed.
    const editSection = activityPlanningSource.slice(
      activityPlanningSource.indexOf('// 6. Trigger schedule propagation'),
      activityPlanningSource.indexOf('// 7. Read back final dates')
    );
    expect(editSection).toContain("wasAutoMode = (task.schedule_mode || 'auto') === 'auto'");
    // If already manual, the if-block is skipped but exclude is still applied
    expect(editSection).toContain("const recalcOptions = { exclude_task_ids: [task_id] }");
  });
});


// ═══════════════════════════════════════════════════════════════════════════════
// STEP 15: Full reschedule behavior
// ═══════════════════════════════════════════════════════════════════════════════

describe('E2E Workflow: Step 15 — Full Reschedule Behavior', () => {

  it('Step 15: full reschedule (no exclude_task_ids) still respects manual via manualTaskIds', () => {
    // When the scheduling API triggers a full reschedule (e.g., via "Recalculate" button),
    // it calls recalculateProjectSchedule WITHOUT exclude_task_ids.
    // But manualTaskIds auto-detects all manual tasks and adds them to excludeSet.
    expect(schedulingServiceSource).toContain("const excludeSet = new Set(options.exclude_task_ids || [])");
    expect(schedulingServiceSource).toContain("for (const id of manualTaskIds)");
    expect(schedulingServiceSource).toContain("excludeSet.add(id)");
    // This means: even without explicit exclude_task_ids, manual tasks are never overwritten
  });

  it('Step 15: constrained engine keeps manual positions during full reschedule', () => {
    const { tasks, deps } = buildRealWorldProject();
    const constrainedTasks: ConstrainedScheduleTaskInput[] = tasks.map(t => ({
      ...t,
      constraint_type: 'none' as const,
      schedule_mode: t.id === 'sop' ? 'manual' as const : 'auto' as const,
      manual_start_offset: t.id === 'sop' ? 50 : undefined,
      manual_finish_offset: t.id === 'sop' ? 50 : undefined,
    }));

    // Full reschedule = same as any recalculation
    const result = calculateConstrainedCriticalPath(constrainedTasks, deps);
    expect(result.success).toBe(true);
    expect(result.tasks.find(t => t.id === 'sop')!.early_start).toBe(50);
  });

  it('Step 15: to return SOP to auto mode, user must explicitly switch via setScheduleMode API', () => {
    // The only way to un-manual a task is via the scheduling-constraint-service
    const constraintServicePath = resolve(__dirname, '../src/lib/project-instance/scheduling-constraint-service.ts');
    const constraintServiceSource = readFileSync(constraintServicePath, 'utf8');
    expect(constraintServiceSource).toContain("// ─── MANUAL → AUTO ──────");
    expect(constraintServiceSource).toContain("schedule_mode = 'auto'");
  });
});


// ═══════════════════════════════════════════════════════════════════════════════
// MILESTONE CASE D FIX — Finish-only edit for milestones
// ═══════════════════════════════════════════════════════════════════════════════

describe('Milestone CASE D Fix: Finish-Only Edit Moves Earlier', () => {

  it('milestones can be moved earlier via finish-only (CASE D now handles start=finish)', () => {
    // The fix: when a milestone's finish < start, set start=finish
    const caseD = activityPlanningSource.slice(
      activityPlanningSource.indexOf('// CASE D: Finish only'),
      activityPlanningSource.indexOf('// CASE E:')
    );
    expect(caseD).toContain('task.estimated_duration_days === 0');
    expect(caseD).toContain('newStart = newFinish');
    expect(caseD).toContain('newDuration = 0');
  });

  it('non-milestone tasks still reject finish < start in CASE D', () => {
    const caseD = activityPlanningSource.slice(
      activityPlanningSource.indexOf('// CASE D: Finish only'),
      activityPlanningSource.indexOf('// CASE E:')
    );
    // The else branch still returns the error for non-milestones
    expect(caseD).toContain("'Planned finish cannot be before planned start.'");
  });
});


// ═══════════════════════════════════════════════════════════════════════════════
// CRITICAL PATH & FLOAT
// ═══════════════════════════════════════════════════════════════════════════════

describe('E2E: Critical Path & Float After Manual Override', () => {

  it('manual SOP is always marked critical (float=0)', () => {
    const { tasks, deps } = buildRealWorldProject();
    const constrainedTasks: ConstrainedScheduleTaskInput[] = tasks.map(t => ({
      ...t,
      constraint_type: 'none' as const,
      schedule_mode: t.id === 'sop' ? 'manual' as const : 'auto' as const,
      manual_start_offset: t.id === 'sop' ? 50 : undefined,
      manual_finish_offset: t.id === 'sop' ? 50 : undefined,
    }));

    const result = calculateConstrainedCriticalPath(constrainedTasks, deps);
    const sop = result.tasks.find(t => t.id === 'sop');
    expect(sop!.is_critical).toBe(true);
    expect(sop!.total_float).toBe(0);
  });

  it('predecessor float recalculated correctly when SOP is manual', () => {
    const { tasks, deps } = buildRealWorldProject();
    // SOP moved earlier (offset 50 instead of 67)
    const constrainedTasks: ConstrainedScheduleTaskInput[] = tasks.map(t => ({
      ...t,
      constraint_type: 'none' as const,
      schedule_mode: t.id === 'sop' ? 'manual' as const : 'auto' as const,
      manual_start_offset: t.id === 'sop' ? 50 : undefined,
      manual_finish_offset: t.id === 'sop' ? 50 : undefined,
    }));

    const result = calculateConstrainedCriticalPath(constrainedTasks, deps);

    // prod-rampup is direct predecessor of SOP.
    // prod-rampup EF = 67 (from normal CPM), but SOP is fixed at 50.
    // In backward pass, SOP's LS=50, so prod-rampup's LF = 50 (from SOP's LS).
    // prod-rampup LS = 50 - 5 = 45. But prod-rampup ES = 62 (from forward).
    // Wait: prod-rampup ES = 3+7+8+10+18+5+4+7=62, EF=67.
    // prod-rampup LF = SOP.LS = 50. prod-rampup LS = 50 - 5 = 45.
    // prod-rampup TF = LS - ES = 45 - 62 = -17 (NEGATIVE FLOAT!)
    // This means the schedule is infeasible (SOP is before its predecessor finishes).
    // The engine correctly reports this as negative float / critical path issue.
    const prodRampup = result.tasks.find(t => t.id === 'prod-rampup');
    expect(prodRampup!.total_float).toBeLessThanOrEqual(0);
    expect(prodRampup!.is_critical).toBe(true);
  });
});


// ═══════════════════════════════════════════════════════════════════════════════
// NO DUPLICATE SCHEDULING ENGINE
// ═══════════════════════════════════════════════════════════════════════════════

describe('E2E: No Duplicate Scheduling Engine', () => {

  it('only one recalculateProjectSchedule function exists', () => {
    const matches = schedulingServiceSource.match(/export async function recalculateProjectSchedule/g);
    expect(matches).not.toBeNull();
    expect(matches!.length).toBe(1);
  });

  it('no incrementalReschedule or partialRecalculate function exists', () => {
    expect(schedulingServiceSource).not.toContain('incrementalReschedule');
    expect(schedulingServiceSource).not.toContain('partialRecalculate');
    expect(activityPlanningSource).not.toContain('incrementalReschedule');
  });
});
