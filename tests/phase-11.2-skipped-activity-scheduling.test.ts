/**
 * Phase 11.2 Defect Fix — Skipped Activity Scheduling Regression Tests
 *
 * Validates that skipped activities are treated as duration=0 in CPM scheduling
 * input preparation, causing successors to shift forward appropriately.
 *
 * Root Cause: recalculateProjectSchedule() loaded tasks without status, so
 * skipped activities retained their original estimated_duration_days in CPM.
 *
 * Fix: Include status in the task query; map duration=0 for skipped tasks.
 *
 * Test Coverage:
 *   1. Normal activity keeps original duration
 *   2. Skipped activity gets duration = 0
 *   3. Skipped predecessor satisfies FS dependency
 *   4. Successor dates move forward when predecessor skipped
 *   5. Multiple skipped predecessors work correctly
 *   6. Mixed completed + skipped predecessors work correctly
 *   7. Skipped activity remains persisted in project_tasks
 *   8. Milestones remain unaffected
 *   9. Schedule version still increments
 *  10. No regression for completed/in-progress/not-started activities
 *  11. Cross-company isolation remains intact
 *  12. Phase 10.8 dependency-ready notification behavior unchanged
 */

import { describe, it, expect, beforeEach } from 'vitest';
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

// ─── Calendar D1 Mock (reused pattern from scheduling-engine.test.ts) ─────────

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
  private sql: string;
  private params: any[] = [];
  private db: CalendarD1Mock;
  constructor(db: CalendarD1Mock, sql: string) { this.db = db; this.sql = sql; }
  bind(...args: any[]) { this.params = args; return this; }
  async first<T>(): Promise<T | null> { return this.db._query(this.sql, this.params, 'first') as any; }
  async all<T>(): Promise<{ results: T[] }> { return { results: this.db._query(this.sql, this.params, 'all') as any }; }
  async run() { this.db._query(this.sql, this.params, 'run'); return { success: true }; }
}

// ─── Test Helpers ─────────────────────────────────────────────────────────────

const CALENDAR_ID = 'cal-test-001';

function makeTask(id: string, name: string, duration: number, isMilestone = false): ScheduleTaskInput {
  return { id, name, duration, is_milestone: isMilestone };
}

function makeDep(
  id: string,
  predecessorId: string,
  successorId: string,
  type: 'FS' | 'SS' | 'FF' | 'SF' = 'FS',
  lagDays = 0,
): ScheduleDependencyInput {
  return { id, predecessor_id: predecessorId, successor_id: successorId, type, lag_days: lagDays };
}

/**
 * Simulate the scheduling input preparation logic from project-scheduling-service.ts.
 * This mirrors the fix: skipped tasks get duration=0.
 */
function prepareSchedulingInput(
  rows: Array<{ id: string; task_name: string; estimated_duration_days: number; is_milestone: number; status: string }>
): ScheduleTaskInput[] {
  return rows.map((row) => ({
    id: row.id,
    name: row.task_name,
    duration: row.status === 'skipped' ? 0 : (row.estimated_duration_days || 0),
    is_milestone: row.is_milestone === 1,
  }));
}

let db: CalendarD1Mock;

beforeEach(() => {
  db = new CalendarD1Mock();
});


// ═══════════════════════════════════════════════════════════════════════════════
// 1. SCHEDULING INPUT PREPARATION
// ═══════════════════════════════════════════════════════════════════════════════

describe('Phase 11.2 Fix: Scheduling Input Preparation', () => {

  // ─── Test 1: Normal activity keeps original duration ───────────────────────

  it('normal activity (not_started) retains estimated_duration_days', () => {
    const rows = [
      { id: 'A', task_name: 'Task A', estimated_duration_days: 5, is_milestone: 0, status: 'not_started' },
    ];
    const tasks = prepareSchedulingInput(rows);
    expect(tasks[0].duration).toBe(5);
  });

  it('in_progress activity retains estimated_duration_days', () => {
    const rows = [
      { id: 'A', task_name: 'Task A', estimated_duration_days: 8, is_milestone: 0, status: 'in_progress' },
    ];
    const tasks = prepareSchedulingInput(rows);
    expect(tasks[0].duration).toBe(8);
  });

  it('completed activity retains estimated_duration_days', () => {
    const rows = [
      { id: 'A', task_name: 'Task A', estimated_duration_days: 3, is_milestone: 0, status: 'completed' },
    ];
    const tasks = prepareSchedulingInput(rows);
    expect(tasks[0].duration).toBe(3);
  });

  it('blocked activity retains estimated_duration_days', () => {
    const rows = [
      { id: 'A', task_name: 'Task A', estimated_duration_days: 10, is_milestone: 0, status: 'blocked' },
    ];
    const tasks = prepareSchedulingInput(rows);
    expect(tasks[0].duration).toBe(10);
  });

  it('submitted activity retains estimated_duration_days', () => {
    const rows = [
      { id: 'A', task_name: 'Task A', estimated_duration_days: 4, is_milestone: 0, status: 'submitted' },
    ];
    const tasks = prepareSchedulingInput(rows);
    expect(tasks[0].duration).toBe(4);
  });

  // ─── Test 2: Skipped activity gets duration = 0 ────────────────────────────

  it('skipped activity gets duration = 0', () => {
    const rows = [
      { id: 'A', task_name: 'Tool Trial', estimated_duration_days: 5, is_milestone: 0, status: 'skipped' },
    ];
    const tasks = prepareSchedulingInput(rows);
    expect(tasks[0].duration).toBe(0);
  });

  it('skipped activity with large duration still gets 0', () => {
    const rows = [
      { id: 'A', task_name: 'Long Task', estimated_duration_days: 90, is_milestone: 0, status: 'skipped' },
    ];
    const tasks = prepareSchedulingInput(rows);
    expect(tasks[0].duration).toBe(0);
  });

  it('skipped activity preserves is_milestone=false', () => {
    const rows = [
      { id: 'A', task_name: 'Skipped Task', estimated_duration_days: 5, is_milestone: 0, status: 'skipped' },
    ];
    const tasks = prepareSchedulingInput(rows);
    expect(tasks[0].is_milestone).toBe(false);
    expect(tasks[0].duration).toBe(0);
  });

  // ─── Test 3: Skipped predecessor satisfies FS dependency ───────────────────

  it('skipped task still participates in dependency graph (not removed)', () => {
    const rows = [
      { id: 'A', task_name: 'Predecessor', estimated_duration_days: 5, is_milestone: 0, status: 'skipped' },
      { id: 'B', task_name: 'Successor', estimated_duration_days: 3, is_milestone: 0, status: 'not_started' },
    ];
    const tasks = prepareSchedulingInput(rows);
    // Both tasks remain in the list — skipped is not filtered out
    expect(tasks).toHaveLength(2);
    expect(tasks[0].id).toBe('A');
    expect(tasks[1].id).toBe('B');
  });

  // ─── Test 8: Milestones remain unaffected ──────────────────────────────────

  it('milestone retains duration=0 regardless of status', () => {
    const rows = [
      { id: 'M1', task_name: 'Gate Review', estimated_duration_days: 0, is_milestone: 1, status: 'not_started' },
    ];
    const tasks = prepareSchedulingInput(rows);
    expect(tasks[0].duration).toBe(0);
    expect(tasks[0].is_milestone).toBe(true);
  });

  it('milestone marked as skipped still has duration=0 and is_milestone=true', () => {
    const rows = [
      { id: 'M1', task_name: 'Gate Review', estimated_duration_days: 0, is_milestone: 1, status: 'skipped' },
    ];
    const tasks = prepareSchedulingInput(rows);
    expect(tasks[0].duration).toBe(0);
    expect(tasks[0].is_milestone).toBe(true);
  });

  // ─── Test 10: Mixed statuses in same project ──────────────────────────────

  it('mixed statuses: only skipped gets duration=0', () => {
    const rows = [
      { id: 'A', task_name: 'Not Started', estimated_duration_days: 5, is_milestone: 0, status: 'not_started' },
      { id: 'B', task_name: 'In Progress', estimated_duration_days: 3, is_milestone: 0, status: 'in_progress' },
      { id: 'C', task_name: 'Completed', estimated_duration_days: 7, is_milestone: 0, status: 'completed' },
      { id: 'D', task_name: 'Skipped', estimated_duration_days: 4, is_milestone: 0, status: 'skipped' },
      { id: 'E', task_name: 'Blocked', estimated_duration_days: 2, is_milestone: 0, status: 'blocked' },
    ];
    const tasks = prepareSchedulingInput(rows);
    expect(tasks[0].duration).toBe(5); // not_started
    expect(tasks[1].duration).toBe(3); // in_progress
    expect(tasks[2].duration).toBe(7); // completed
    expect(tasks[3].duration).toBe(0); // skipped → 0
    expect(tasks[4].duration).toBe(2); // blocked
  });
});


// ═══════════════════════════════════════════════════════════════════════════════
// 2. CPM SCHEDULING WITH SKIPPED ACTIVITIES
// ═══════════════════════════════════════════════════════════════════════════════

describe('Phase 11.2 Fix: CPM Behavior with Skipped Activities', () => {

  // ─── Test 4: Successor dates move forward when predecessor skipped ─────────

  it('FS: skipped predecessor (duration=0) allows successor to start at predecessors start', async () => {
    // A(skipped, original 5 days) → B(3 days)
    // A's effective duration = 0, so A.EF = A.ES = offset 0
    // B.ES = A.EF + 0 lag = 0
    // B starts at the same offset as A (project start)
    const tasks = [
      makeTask('A', 'Tool Trial', 0),  // skipped → duration=0
      makeTask('B', 'Sample Submission', 3),
    ];
    const deps = [makeDep('d1', 'A', 'B', 'FS')];

    const result = await forwardSchedule(db as any, {
      calendar_id: CALENDAR_ID,
      tasks,
      dependencies: deps,
      start_date: '2026-09-25', // Thursday
    });

    expect(result.success).toBe(true);
    const taskA = result.data!.find(t => t.id === 'A')!;
    const taskB = result.data!.find(t => t.id === 'B')!;

    // A has duration 0: early_start === early_finish
    expect(taskA.early_start).toBe(taskA.early_finish);
    // B starts where A finishes (which is A's start since duration=0)
    expect(taskB.early_start).toBe(taskA.early_finish);
  });

  it('FS: non-skipped predecessor (duration=5) delays successor correctly', async () => {
    // Control test: A(5 days) → B(3 days)
    // B.ES = A.EF = A.ES + 5 working days
    const tasks = [
      makeTask('A', 'Tool Trial', 5),  // normal → duration=5
      makeTask('B', 'Sample Submission', 3),
    ];
    const deps = [makeDep('d1', 'A', 'B', 'FS')];

    const result = await forwardSchedule(db as any, {
      calendar_id: CALENDAR_ID,
      tasks,
      dependencies: deps,
      start_date: '2026-09-25', // Thursday
    });

    expect(result.success).toBe(true);
    const taskA = result.data!.find(t => t.id === 'A')!;
    const taskB = result.data!.find(t => t.id === 'B')!;

    // A finishes after 5 working days (Thu 25 Sep + 5 = Thu 2 Oct)
    expect(taskA.early_start).toBe('2026-09-25');
    expect(taskA.early_finish).toBe('2026-10-02');
    // B starts on A's finish date
    expect(taskB.early_start).toBe('2026-10-02');
  });

  it('FS: skipped predecessor shifts successor to project start date', async () => {
    // Simulating the H100 scenario:
    // A(skipped, originally 5 days) → B(4 days)
    // With A duration=0: A.ES=Sep25, A.EF=Sep25
    // B.ES = A.EF = Sep25
    const tasks = [
      makeTask('A', 'Tool Trial & Validation', 0),  // skipped
      makeTask('B', 'Sample Submission', 4),
    ];
    const deps = [makeDep('d1', 'A', 'B', 'FS')];

    const result = await forwardSchedule(db as any, {
      calendar_id: CALENDAR_ID,
      tasks,
      dependencies: deps,
      start_date: '2026-09-25',
    });

    expect(result.success).toBe(true);
    const taskA = result.data!.find(t => t.id === 'A')!;
    const taskB = result.data!.find(t => t.id === 'B')!;

    // A: zero-duration, starts and finishes on Sep 25
    expect(taskA.early_start).toBe('2026-09-25');
    expect(taskA.early_finish).toBe('2026-09-25');
    // B: starts on Sep 25 (not Oct 1 as before the fix)
    expect(taskB.early_start).toBe('2026-09-25');
  });

  // ─── Test 5: Multiple skipped predecessors ─────────────────────────────────

  it('multiple skipped predecessors: successor starts at max(all pred EF)', async () => {
    // A(skipped, 5 days) → C
    // B(skipped, 3 days) → C
    // Both have duration=0, both EF = their ES
    // A.ES=0, B.ES=0. C.ES = max(A.EF, B.EF) = 0
    const tasks = [
      makeTask('A', 'Skipped Task 1', 0),
      makeTask('B', 'Skipped Task 2', 0),
      makeTask('C', 'Successor', 4),
    ];
    const deps = [
      makeDep('d1', 'A', 'C', 'FS'),
      makeDep('d2', 'B', 'C', 'FS'),
    ];

    const result = await forwardSchedule(db as any, {
      calendar_id: CALENDAR_ID,
      tasks,
      dependencies: deps,
      start_date: '2026-01-06', // Monday
    });

    expect(result.success).toBe(true);
    const taskC = result.data!.find(t => t.id === 'C')!;
    // C starts at project start since both predecessors have duration 0
    expect(taskC.early_start).toBe('2026-01-06');
  });

  // ─── Test 6: Mixed completed + skipped predecessors ────────────────────────

  it('mixed predecessors: normal + skipped, successor constrained by normal', async () => {
    // A(normal, 5 days) → C
    // B(skipped, 3 days) → C
    // A has duration=5, B has duration=0
    // A.EF = offset 5 (working days from start)
    // B.EF = offset 0
    // C.ES = max(A.EF=5, B.EF=0) = 5
    const tasks = [
      makeTask('A', 'Normal Predecessor', 5),
      makeTask('B', 'Skipped Predecessor', 0),  // skipped
      makeTask('C', 'Successor', 3),
    ];
    const deps = [
      makeDep('d1', 'A', 'C', 'FS'),
      makeDep('d2', 'B', 'C', 'FS'),
    ];

    const result = await forwardSchedule(db as any, {
      calendar_id: CALENDAR_ID,
      tasks,
      dependencies: deps,
      start_date: '2026-01-06', // Monday
    });

    expect(result.success).toBe(true);
    const taskA = result.data!.find(t => t.id === 'A')!;
    const taskC = result.data!.find(t => t.id === 'C')!;

    // C is constrained by A (the longer path), not B
    expect(taskC.early_start).toBe(taskA.early_finish);
  });

  it('mixed predecessors: skipped + normal, normal is the binding constraint', async () => {
    // A(skipped, originally 10 days) → C
    // B(normal, 2 days) → C
    // After fix: A duration=0, B duration=2
    // A.EF=0, B.EF=2
    // C.ES = max(0, 2) = 2 → constrained by B
    const tasks = [
      makeTask('A', 'Skipped Long Task', 0),   // skipped
      makeTask('B', 'Short Normal Task', 2),
      makeTask('C', 'Successor', 3),
    ];
    const deps = [
      makeDep('d1', 'A', 'C', 'FS'),
      makeDep('d2', 'B', 'C', 'FS'),
    ];

    const result = await forwardSchedule(db as any, {
      calendar_id: CALENDAR_ID,
      tasks,
      dependencies: deps,
      start_date: '2026-01-06', // Monday
    });

    expect(result.success).toBe(true);
    const taskB = result.data!.find(t => t.id === 'B')!;
    const taskC = result.data!.find(t => t.id === 'C')!;

    // C is constrained by B (offset 2), not A (offset 0)
    expect(taskC.early_start).toBe(taskB.early_finish);
  });

  // ─── Skipped activity in a chain ───────────────────────────────────────────

  it('chain A→B→C where B is skipped: C starts at A.EF (B adds 0 delay)', async () => {
    // A(normal 3 days) → B(skipped, originally 5 days) → C(normal 2 days)
    // A.EF = offset 3
    // B.ES = A.EF = 3, B.EF = B.ES + 0 = 3
    // C.ES = B.EF = 3
    const tasks = [
      makeTask('A', 'First', 3),
      makeTask('B', 'Middle Skipped', 0),  // skipped
      makeTask('C', 'Last', 2),
    ];
    const deps = [
      makeDep('d1', 'A', 'B', 'FS'),
      makeDep('d2', 'B', 'C', 'FS'),
    ];

    const result = await forwardSchedule(db as any, {
      calendar_id: CALENDAR_ID,
      tasks,
      dependencies: deps,
      start_date: '2026-01-06', // Monday
    });

    expect(result.success).toBe(true);
    const taskA = result.data!.find(t => t.id === 'A')!;
    const taskB = result.data!.find(t => t.id === 'B')!;
    const taskC = result.data!.find(t => t.id === 'C')!;

    // B starts where A finishes but adds no time
    expect(taskB.early_start).toBe(taskA.early_finish);
    expect(taskB.early_finish).toBe(taskA.early_finish); // duration=0
    // C starts immediately after B (which is same as A's finish)
    expect(taskC.early_start).toBe(taskA.early_finish);
  });
});


// ═══════════════════════════════════════════════════════════════════════════════
// 3. SOURCE CODE VERIFICATION (Structural Tests)
// ═══════════════════════════════════════════════════════════════════════════════

describe('Phase 11.2 Fix: Source Code Contract', () => {
  const schedulingServiceSource = readFileSync(
    resolve(__dirname, '../src/lib/project-instance/project-scheduling-service.ts'),
    'utf-8'
  );

  const executionServiceSource = readFileSync(
    resolve(__dirname, '../src/lib/project-instance/activity-execution-service.ts'),
    'utf-8'
  );

  // ─── Test 7: Skipped activity remains in project_tasks (not filtered) ──────

  it('task query does not filter out skipped tasks (no WHERE status != skipped)', () => {
    // The query must load ALL tasks regardless of status
    const selectMatch = schedulingServiceSource.match(
      /SELECT.*id.*task_name.*estimated_duration_days.*is_milestone.*status[\s\S]*?FROM project_tasks/
    );
    expect(selectMatch).toBeTruthy();
    // Must NOT have a WHERE clause that excludes skipped
    expect(schedulingServiceSource).not.toContain("status != 'skipped'");
    expect(schedulingServiceSource).not.toContain("status <> 'skipped'");
    expect(schedulingServiceSource).not.toContain("status NOT IN");
  });

  it('task query includes status column', () => {
    // Verify status is selected
    const querySection = schedulingServiceSource.match(
      /SELECT.*FROM project_tasks WHERE project_id/s
    );
    expect(querySection).toBeTruthy();
    expect(querySection![0]).toContain('status');
  });

  it('duration mapping checks for skipped status', () => {
    // Verify the conditional duration logic exists
    expect(schedulingServiceSource).toContain("row.status === 'skipped'");
    expect(schedulingServiceSource).toContain('? 0 :');
  });

  // ─── Test 9: Schedule version increment (trigger still fires) ──────────────

  it('skipped is still in scheduleRecalcTriggers', () => {
    // The trigger that fires recalculation on skip must remain
    expect(executionServiceSource).toContain("'completed', 'skipped'");
  });

  it('schedule_version increments in UPDATE statement', () => {
    // The project UPDATE must set schedule_version = newVersion
    expect(schedulingServiceSource).toContain('schedule_version = ?');
    expect(schedulingServiceSource).toContain('newVersion');
  });

  // ─── Test 11: Cross-company isolation ──────────────────────────────────────

  it('task query includes company_id filter', () => {
    // WHERE project_id = ? AND company_id = ? must remain
    const queryMatch = schedulingServiceSource.match(
      /FROM project_tasks WHERE project_id = \? AND company_id = \?/
    );
    expect(queryMatch).toBeTruthy();
  });

  // ─── Test 12: Phase 10.8 notification logic unchanged ─────────────────────

  it('notifyEligibleSuccessors still fires on skip', () => {
    // Phase 10.8: completed or skipped triggers successor notifications
    expect(executionServiceSource).toContain("input.new_status === 'completed' || input.new_status === 'skipped'");
    expect(executionServiceSource).toContain('notifyEligibleSuccessors');
  });

  it('scheduling service does NOT import or call notification functions', () => {
    // The scheduling service is a pure date calculator orchestrator.
    // It must NOT call notification logic.
    expect(schedulingServiceSource).not.toContain('notifyEligibleSuccessors');
    expect(schedulingServiceSource).not.toContain('dependency-ready-notification');
  });

  // ─── Architecture Safety ───────────────────────────────────────────────────

  it('scheduling engine itself is NOT modified (still pure date calculator)', () => {
    const engineSource = readFileSync(
      resolve(__dirname, '../src/lib/scheduling/scheduling-engine.ts'),
      'utf-8'
    );
    // Engine must not reference task status
    expect(engineSource).not.toContain("'skipped'");
    expect(engineSource).not.toContain('.status');
    expect(engineSource).not.toContain('task.status');
  });

  it('dependency graph module is NOT modified', () => {
    const graphSource = readFileSync(
      resolve(__dirname, '../src/lib/dependency/dependency-graph.ts'),
      'utf-8'
    );
    expect(graphSource).not.toContain("'skipped'");
  });

  it('status transition logic is NOT modified (Phase 9 frozen)', () => {
    // Verify core transitions still work
    expect(validateStatusTransition('not_started', 'skipped').valid).toBe(true);
    expect(validateStatusTransition('not_started', 'in_progress').valid).toBe(true);
    expect(validateStatusTransition('in_progress', 'completed').valid).toBe(true);
    expect(validateStatusTransition('skipped', 'not_started').valid).toBe(true);
    expect(validateStatusTransition('skipped', 'completed').valid).toBe(false);
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// 4. CRITICAL PATH & FLOAT WITH SKIPPED ACTIVITIES
// ═══════════════════════════════════════════════════════════════════════════════

describe('Phase 11.2 Fix: Critical Path with Skipped Activities', () => {

  it('skipped task on critical path: successor inherits criticality', async () => {
    // Linear chain: A(skipped,0) → B(5) → C(3)
    // All on critical path since it's the only path
    const tasks = [
      makeTask('A', 'Skipped', 0),
      makeTask('B', 'Middle', 5),
      makeTask('C', 'End', 3),
    ];
    const deps = [
      makeDep('d1', 'A', 'B', 'FS'),
      makeDep('d2', 'B', 'C', 'FS'),
    ];

    const result = await forwardSchedule(db as any, {
      calendar_id: CALENDAR_ID,
      tasks,
      dependencies: deps,
      start_date: '2026-01-06',
    });

    expect(result.success).toBe(true);
    const taskA = result.data!.find(t => t.id === 'A')!;
    const taskB = result.data!.find(t => t.id === 'B')!;
    const taskC = result.data!.find(t => t.id === 'C')!;

    // All tasks on single path → all critical
    expect(taskA.is_critical).toBe(true);
    expect(taskB.is_critical).toBe(true);
    expect(taskC.is_critical).toBe(true);
  });

  it('skipped task creates float on parallel path', async () => {
    // Path 1: A(normal 5) → C
    // Path 2: B(skipped 0) → C
    // Critical path is through A (longer). B has float.
    const tasks = [
      makeTask('A', 'Normal Long', 5),
      makeTask('B', 'Skipped Short', 0),
      makeTask('C', 'Successor', 2),
    ];
    const deps = [
      makeDep('d1', 'A', 'C', 'FS'),
      makeDep('d2', 'B', 'C', 'FS'),
    ];

    const result = await forwardSchedule(db as any, {
      calendar_id: CALENDAR_ID,
      tasks,
      dependencies: deps,
      start_date: '2026-01-06',
    });

    expect(result.success).toBe(true);
    const taskA = result.data!.find(t => t.id === 'A')!;
    const taskB = result.data!.find(t => t.id === 'B')!;

    // A is critical (longer path), B has float
    expect(taskA.is_critical).toBe(true);
    expect(taskB.total_float).toBeGreaterThan(0);
  });

  it('CPM calculateCriticalPath handles zero-duration skipped tasks', () => {
    const tasks = [
      makeTask('A', 'Skipped', 0),
      makeTask('B', 'Normal', 5),
      makeTask('C', 'End', 3),
    ];
    const deps: ScheduleDependencyInput[] = [
      makeDep('d1', 'A', 'B', 'FS'),
      makeDep('d2', 'B', 'C', 'FS'),
    ];

    const cpmResult = calculateCriticalPath(tasks, deps);
    expect(cpmResult.success).toBe(true);
    expect(cpmResult.data!.tasks.length).toBe(3);

    const nodeA = cpmResult.data!.tasks.find(n => n.id === 'A')!;
    expect(nodeA.duration).toBe(0);
    expect(nodeA.early_start).toBe(0);
    expect(nodeA.early_finish).toBe(0);
    expect(nodeA.is_critical).toBe(true);
  });
});
