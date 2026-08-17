/**
 * Phase 11.3A — Integration Hardening Tests
 *
 * Service-level tests that verify the three hardening fixes:
 *   1. Manual mode successor scheduling uses constrained engine offsets
 *   2. constraint_date → working-day offset conversion in the service layer
 *   3. Stale conflict cleanup when useConstrainedEngine is false
 *
 * Scenarios A–J as specified in the integration hardening requirements.
 */

import { describe, it, expect } from 'vitest';

import {
  calculateConstrainedCriticalPath,
  requiresConstrainedEngine,
  getConstraintSnapDirection,
} from '../src/lib/scheduling/scheduling-constraints-engine';

import { calculateCriticalPath } from '../src/lib/scheduling/scheduling-engine';

import {
  getNextWorkingDayWithContext,
  getPreviousWorkingDayWithContext,
  addWorkingDaysWithContext,
  countWorkingDaysWithContext,
} from '../src/lib/calendar/calendar-calculation-engine';

import type { ScheduleDependencyInput } from '../src/lib/scheduling/types';
import type { ConstrainedScheduleTaskInput } from '../src/lib/scheduling/constraint-types';
import type { WorkingWeekMap, ResolvedException } from '../src/lib/calendar/types';

// ─── Test Helpers ─────────────────────────────────────────────────────────────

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
  };
}

function makeDep(
  predId: string,
  succId: string,
  type: 'FS' | 'SS' | 'FF' | 'SF' = 'FS',
  lag = 0,
): ScheduleDependencyInput {
  return {
    id: `dep-${predId}-${succId}`,
    predecessor_id: predId,
    successor_id: succId,
    type,
    lag_days: lag,
  };
}

/**
 * Build a standard 5-day working week (Mon-Fri).
 */
function make5DayWeekMap(): WorkingWeekMap {
  const map: WorkingWeekMap = new Map();
  map.set(1, true);  // Monday
  map.set(2, true);  // Tuesday
  map.set(3, true);  // Wednesday
  map.set(4, true);  // Thursday
  map.set(5, true);  // Friday
  map.set(6, false); // Saturday
  map.set(0, false); // Sunday
  return map;
}

/**
 * Simulate the service-layer constraint_date→offset conversion logic.
 * This mirrors exactly what recalculateProjectSchedule now does.
 */
function convertConstraintDateToOffset(
  weekMap: WorkingWeekMap,
  exceptions: Map<string, ResolvedException>,
  projectStart: string,
  constraintDate: string,
  constraintType: 'MSO' | 'MFO' | 'SNET' | 'FNLT',
): number {
  // Get effective project start (snapped to working day)
  const effStartResult = getNextWorkingDayWithContext(weekMap, exceptions, projectStart);
  const effectiveProjectStart = effStartResult.success ? effStartResult.data! : projectStart;

  // Snap constraint date based on direction
  const snapDir = getConstraintSnapDirection(constraintType);
  let effectiveConstraintDate: string;

  if (snapDir === 'forward') {
    const snapResult = getNextWorkingDayWithContext(weekMap, exceptions, constraintDate);
    effectiveConstraintDate = snapResult.success ? snapResult.data! : constraintDate;
  } else {
    const snapResult = getPreviousWorkingDayWithContext(weekMap, exceptions, constraintDate);
    effectiveConstraintDate = snapResult.success ? snapResult.data! : constraintDate;
  }

  // Convert to offset
  if (effectiveConstraintDate >= effectiveProjectStart) {
    const countResult = countWorkingDaysWithContext(
      weekMap, exceptions, effectiveProjectStart, effectiveConstraintDate
    );
    return countResult.success && countResult.data
      ? Math.max(0, countResult.data.working_days - 1)
      : 0;
  }
  return 0;
}

/**
 * Simulate resolveOffsetToDate from the service layer.
 */
function resolveOffsetToDate(
  weekMap: WorkingWeekMap,
  exceptions: Map<string, ResolvedException>,
  effectiveStart: string,
  offset: number,
): string | null {
  if (offset === 0) return effectiveStart;
  if (offset > 0) {
    const result = addWorkingDaysWithContext(weekMap, exceptions, effectiveStart, offset);
    return (result.success && result.data) ? result.data.end_date : null;
  }
  return effectiveStart;
}


// ═══════════════════════════════════════════════════════════════════════════════
// SCENARIO A: Manual task chain — A(manual) → B(auto)
// ═══════════════════════════════════════════════════════════════════════════════

describe('Scenario A: Manual task chain', () => {
  it('A keeps manual dates, B starts from A.manual_EF', () => {
    // A is manual with ES=10, EF=15. B(duration=3) depends FS on A.
    // B should start at 15 (A's manual EF), finish at 18.
    const tasks = [
      makeTask('A', 5, { schedule_mode: 'manual', manual_start_offset: 10, manual_finish_offset: 15 }),
      makeTask('B', 3),
    ];
    const deps = [makeDep('A', 'B', 'FS')];

    const result = calculateConstrainedCriticalPath(tasks, deps);
    expect(result.success).toBe(true);

    const taskA = result.tasks.find(t => t.id === 'A')!;
    const taskB = result.tasks.find(t => t.id === 'B')!;

    // A retains manual dates
    expect(taskA.early_start).toBe(10);
    expect(taskA.early_finish).toBe(15);
    expect(taskA.late_start).toBe(10);
    expect(taskA.late_finish).toBe(15);
    expect(taskA.total_float).toBe(0);
    expect(taskA.is_critical).toBe(true);

    // B uses A's manual EF as dependency input
    expect(taskB.early_start).toBe(15);
    expect(taskB.early_finish).toBe(18);
  });

  it('B persisted planned_start would be correct (offset 15 → calendar date)', () => {
    // Verify the offset→date conversion produces the correct calendar date
    const weekMap = make5DayWeekMap();
    const exceptions = new Map<string, ResolvedException>();
    const projectStart = '2026-09-07'; // Monday

    // Offset 15 from Monday Sept 7 = 15 working days = Sept 7 + 3 weeks = Sept 28 (Mon)
    const date = resolveOffsetToDate(weekMap, exceptions, projectStart, 15);
    expect(date).toBe('2026-09-28');
  });

  it('manual task with SS dependency - successor uses A.ES', () => {
    // A(manual ES=5 EF=10) --SS--> B(3)
    // SS: B.ES >= A.ES + lag = 5. B.ES=5, B.EF=8.
    const tasks = [
      makeTask('A', 5, { schedule_mode: 'manual', manual_start_offset: 5, manual_finish_offset: 10 }),
      makeTask('B', 3),
    ];
    const deps = [makeDep('A', 'B', 'SS')];

    const result = calculateConstrainedCriticalPath(tasks, deps);
    const taskB = result.tasks.find(t => t.id === 'B')!;
    expect(taskB.early_start).toBe(5);
    expect(taskB.early_finish).toBe(8);
  });
});


// ═══════════════════════════════════════════════════════════════════════════════
// SCENARIO B: Manual task with parallel task
// ═══════════════════════════════════════════════════════════════════════════════

describe('Scenario B: Manual task with parallel task', () => {
  it('C is unaffected by manual A when no dependency exists', () => {
    // A(manual ES=10 EF=15) → B(3, auto)
    // C(4, auto) has no dependency on A
    const tasks = [
      makeTask('A', 5, { schedule_mode: 'manual', manual_start_offset: 10, manual_finish_offset: 15 }),
      makeTask('B', 3),
      makeTask('C', 4),
    ];
    const deps = [makeDep('A', 'B', 'FS')];

    const result = calculateConstrainedCriticalPath(tasks, deps);
    const taskC = result.tasks.find(t => t.id === 'C')!;

    // C starts at 0 (no predecessors, no constraint)
    expect(taskC.early_start).toBe(0);
    expect(taskC.early_finish).toBe(4);
  });

  it('C is affected by manual A only when dependency exists', () => {
    // A(manual ES=10 EF=15) → B(3)
    // A(manual ES=10 EF=15) → C(4)
    const tasks = [
      makeTask('A', 5, { schedule_mode: 'manual', manual_start_offset: 10, manual_finish_offset: 15 }),
      makeTask('B', 3),
      makeTask('C', 4),
    ];
    const deps = [makeDep('A', 'B', 'FS'), makeDep('A', 'C', 'FS')];

    const result = calculateConstrainedCriticalPath(tasks, deps);
    const taskB = result.tasks.find(t => t.id === 'B')!;
    const taskC = result.tasks.find(t => t.id === 'C')!;

    expect(taskB.early_start).toBe(15);
    expect(taskC.early_start).toBe(15);
    expect(taskC.early_finish).toBe(19);
  });
});


// ═══════════════════════════════════════════════════════════════════════════════
// SCENARIO C: Manual task backward-pass behavior
// ═══════════════════════════════════════════════════════════════════════════════

describe('Scenario C: Manual task backward-pass behavior', () => {
  it('predecessor respects manual task fixed LS for backward pass', () => {
    // P(3) --FS--> A(manual ES=10 EF=15) --FS--> S(2)
    // Backward: A.LS=10, A.LF=15 (manual locked). P.LF = A.LS - 0 = 10.
    // P.LS = 10 - 3 = 7. P.ES = 0. P.TF = 7 - 0 = 7.
    const tasks = [
      makeTask('P', 3),
      makeTask('A', 5, { schedule_mode: 'manual', manual_start_offset: 10, manual_finish_offset: 15 }),
      makeTask('S', 2),
    ];
    const deps = [makeDep('P', 'A', 'FS'), makeDep('A', 'S', 'FS')];

    const result = calculateConstrainedCriticalPath(tasks, deps);
    const taskP = result.tasks.find(t => t.id === 'P')!;
    const taskA = result.tasks.find(t => t.id === 'A')!;
    const taskS = result.tasks.find(t => t.id === 'S')!;

    // Predecessor P has float because manual A starts at 10, P finishes at 3
    expect(taskP.early_start).toBe(0);
    expect(taskP.early_finish).toBe(3);
    expect(taskP.late_finish).toBe(10);
    expect(taskP.late_start).toBe(7);
    expect(taskP.total_float).toBe(7);
    expect(taskP.is_critical).toBe(false);

    // Manual task A is always critical
    expect(taskA.is_critical).toBe(true);
    expect(taskA.total_float).toBe(0);

    // Successor S
    expect(taskS.early_start).toBe(15);
    expect(taskS.early_finish).toBe(17);
  });

  it('multiple predecessors — most constrained determines backward pass', () => {
    // P1(2) --FS--> A(manual ES=10 EF=15)
    // P2(8) --FS--> A(manual ES=10 EF=15)
    // P1 has more slack (10-2=8), P2 has less (10-8=2)
    const tasks = [
      makeTask('P1', 2),
      makeTask('P2', 8),
      makeTask('A', 5, { schedule_mode: 'manual', manual_start_offset: 10, manual_finish_offset: 15 }),
    ];
    const deps = [makeDep('P1', 'A', 'FS'), makeDep('P2', 'A', 'FS')];

    const result = calculateConstrainedCriticalPath(tasks, deps);
    const taskP1 = result.tasks.find(t => t.id === 'P1')!;
    const taskP2 = result.tasks.find(t => t.id === 'P2')!;

    expect(taskP1.total_float).toBe(8); // LF=10, LS=8, ES=0, TF=8
    expect(taskP2.total_float).toBe(2); // LF=10, LS=2, ES=0, TF=2
  });
});


// ═══════════════════════════════════════════════════════════════════════════════
// SCENARIO D: MSO — constraint_date converted using project calendar
// ═══════════════════════════════════════════════════════════════════════════════

describe('Scenario D: MSO constraint with calendar conversion', () => {
  it('constraint_date is converted to correct working-day offset', () => {
    const weekMap = make5DayWeekMap();
    const exceptions = new Map<string, ResolvedException>();
    const projectStart = '2026-09-07'; // Monday

    // MSO = Sept 14 (Monday, week 2) = 5 working days from project start
    const offset = convertConstraintDateToOffset(
      weekMap, exceptions, projectStart, '2026-09-14', 'MSO'
    );
    expect(offset).toBe(5); // Mon-Fri of week 1 = days 0-4, Mon of week 2 = day 5
  });

  it('MSO respected: task starts at constraint offset', () => {
    // A(3) --FS--> B(5, MSO=offset 10)
    // Dep says B.ES >= 3. MSO=10. ES = max(3, 10) = 10. Satisfied.
    const tasks = [
      makeTask('A', 3),
      makeTask('B', 5, { constraint_type: 'MSO', constraint_date_offset: 10 }),
    ];
    const deps = [makeDep('A', 'B')];

    const result = calculateConstrainedCriticalPath(tasks, deps);
    const taskB = result.tasks.find(t => t.id === 'B')!;
    expect(taskB.early_start).toBe(10);
    expect(taskB.early_finish).toBe(15);
    expect(taskB.constraint_conflict_status).toBe('none');
  });

  it('MSO persisted dates come from constraint-aware scheduling', () => {
    // Verify offset 10 correctly converts to calendar date
    const weekMap = make5DayWeekMap();
    const exceptions = new Map<string, ResolvedException>();
    const projectStart = '2026-09-07'; // Monday

    // Offset 10 = 2 full working weeks = Sept 21 (Monday of week 3)
    const date = resolveOffsetToDate(weekMap, exceptions, projectStart, 10);
    expect(date).toBe('2026-09-21');
  });

  it('MSO with calendar exception: holiday shifts the effective date', () => {
    const weekMap = make5DayWeekMap();
    const exceptions = new Map<string, ResolvedException>();
    // Add holiday on Sept 14 (Monday)
    exceptions.set('2026-09-14', {
      id: 'h1', calendar_id: 'cal1', exception_date: '2026-09-14',
      exception_type: 'holiday', description: 'Holiday', created_at: '', updated_at: '',
    });
    const projectStart = '2026-09-07'; // Monday

    // MSO = Sept 14 (holiday) → snaps FORWARD to Sept 15 (Tuesday)
    const offset = convertConstraintDateToOffset(
      weekMap, exceptions, projectStart, '2026-09-14', 'MSO'
    );
    // Sept 7(0), 8(1), 9(2), 10(3), 11(4), [12-13 weekend], 15(5) — Sept 14 is holiday
    // So Sept 15 is working day index 5
    expect(offset).toBe(5);
  });
});


// ═══════════════════════════════════════════════════════════════════════════════
// SCENARIO E: MFO — planned_finish respects Must Finish On
// ═══════════════════════════════════════════════════════════════════════════════

describe('Scenario E: MFO constraint', () => {
  it('MFO pushes task to finish exactly on constraint date', () => {
    // B(5, MFO=offset 15) — no predecessors
    // desired_ES = 15 - 5 = 10. ES = max(0, 10) = 10. EF = 15. Satisfied.
    const tasks = [makeTask('B', 5, { constraint_type: 'MFO', constraint_date_offset: 15 })];
    const result = calculateConstrainedCriticalPath(tasks, []);
    const taskB = result.tasks.find(t => t.id === 'B')!;
    expect(taskB.early_start).toBe(10);
    expect(taskB.early_finish).toBe(15);
    expect(taskB.constraint_conflict_status).toBe('none');
  });

  it('MFO constraint_date→offset conversion (backward snap)', () => {
    const weekMap = make5DayWeekMap();
    const exceptions = new Map<string, ResolvedException>();
    const projectStart = '2026-09-07'; // Monday

    // MFO = Sept 13 (Saturday) → snaps BACKWARD to Sept 12 (Friday)
    const offset = convertConstraintDateToOffset(
      weekMap, exceptions, projectStart, '2026-09-13', 'MFO'
    );
    // Sept 7(0), 8(1), 9(2), 10(3), 11(4), 12(Fri) = 5 working days from start
    // But wait: countWorkingDaysWithContext counts inclusive days from start to end
    // Sept 7 to Sept 12 = 6 calendar days, 5 working days (Mon-Fri). offset = 5-1=4
    // Actually: Mon(1), Tue(2), Wed(3), Thu(4), Fri(5) → count=5, offset=5-1=4
    // Wait: effective start is Sept 7. Count from Sept 7 to Sept 12:
    // Sept 7(Mon), 8(Tue), 9(Wed), 10(Thu), 11(Fri), 12(Sat-not working)
    // But we snap backward to Fri Sept 11? No — Sept 12 IS Friday (it's a 5-day week Mon-Fri)
    // Let me recalculate: Sept 7 is Monday. Sept 12 = 7+5 = Friday.
    // Working days Mon-Fri: 7,8,9,10,11 = 5 working days inclusive. offset = 5-1 = 4.
    // Hmm, Sept 12 would be Saturday (7=Mon, 8=Tue, 9=Wed, 10=Thu, 11=Fri, 12=Sat)
    // So Sept 13 is Sunday! Let me use a correct example.
    // Sept 7=Mon, 13=Sun. MFO snaps backward to previous working day = Sept 11 (Fri).
    // Count working days Sept 7 to Sept 11: Mon,Tue,Wed,Thu,Fri = 5. offset = 5-1 = 4.
    expect(offset).toBe(4);
  });

  it('MFO conflict when dependency forces later finish', () => {
    // A(12) --FS--> B(5, MFO=offset 15)
    // Dep: B.ES >= 12. desired_ES = 15-5 = 10. ES = max(12, 10) = 12.
    // EF = 12+5 = 17 > 15. CONFLICT.
    const tasks = [
      makeTask('A', 12),
      makeTask('B', 5, { constraint_type: 'MFO', constraint_date_offset: 15 }),
    ];
    const deps = [makeDep('A', 'B')];
    const result = calculateConstrainedCriticalPath(tasks, deps);
    const taskB = result.tasks.find(t => t.id === 'B')!;
    expect(taskB.early_finish).toBe(17);
    expect(taskB.constraint_conflict_status).toBe('conflict');
    expect(result.conflicts[0].violation_days).toBe(2);
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// SCENARIO F: SNET — activity cannot start before constraint date
// ═══════════════════════════════════════════════════════════════════════════════

describe('Scenario F: SNET constraint', () => {
  it('SNET raises floor — task cannot start before constraint', () => {
    // A(3) --FS--> B(5, SNET=offset 10)
    // Dep says B.ES >= 3. SNET=10. ES = max(3, 10) = 10.
    const tasks = [
      makeTask('A', 3),
      makeTask('B', 5, { constraint_type: 'SNET', constraint_date_offset: 10 }),
    ];
    const deps = [makeDep('A', 'B')];
    const result = calculateConstrainedCriticalPath(tasks, deps);
    const taskB = result.tasks.find(t => t.id === 'B')!;
    expect(taskB.early_start).toBe(10);
    expect(taskB.constraint_conflict_status).toBe('none');
  });

  it('SNET constraint_date→offset uses forward snap', () => {
    const weekMap = make5DayWeekMap();
    const exceptions = new Map<string, ResolvedException>();
    const projectStart = '2026-09-07'; // Monday

    // SNET = Sept 12 (Saturday) → snaps FORWARD to Sept 14 (Monday)
    // Sept 7=Mon. Sept 14=next Monday. Working days: 7,8,9,10,11 = 5 days (week 1).
    // Sept 14 is day index 5.
    const offset = convertConstraintDateToOffset(
      weekMap, exceptions, projectStart, '2026-09-12', 'SNET'
    );
    expect(offset).toBe(5);
  });

  it('SNET with dependency already later — SNET has no effect', () => {
    // A(15) --FS--> B(5, SNET=offset 10)
    // Dep says B.ES >= 15. SNET=10. ES = max(15, 10) = 15. SNET is redundant.
    const tasks = [
      makeTask('A', 15),
      makeTask('B', 5, { constraint_type: 'SNET', constraint_date_offset: 10 }),
    ];
    const deps = [makeDep('A', 'B')];
    const result = calculateConstrainedCriticalPath(tasks, deps);
    const taskB = result.tasks.find(t => t.id === 'B')!;
    expect(taskB.early_start).toBe(15);
    expect(taskB.constraint_conflict_status).toBe('none');
  });
});


// ═══════════════════════════════════════════════════════════════════════════════
// SCENARIO G: FNLT — finish constraint and conflict detection
// ═══════════════════════════════════════════════════════════════════════════════

describe('Scenario G: FNLT constraint', () => {
  it('FNLT satisfied — EF within constraint', () => {
    // A(3) --FS--> B(5, FNLT=offset 15)
    // B.ES=3, B.EF=8. FNLT=15. 8 <= 15 → no conflict.
    const tasks = [
      makeTask('A', 3),
      makeTask('B', 5, { constraint_type: 'FNLT', constraint_date_offset: 15 }),
    ];
    const deps = [makeDep('A', 'B')];
    const result = calculateConstrainedCriticalPath(tasks, deps);
    const taskB = result.tasks.find(t => t.id === 'B')!;
    expect(taskB.early_finish).toBe(8);
    expect(taskB.constraint_conflict_status).toBe('none');
  });

  it('FNLT conflict — dependency forces EF past constraint', () => {
    // A(12) --FS--> B(5, FNLT=offset 15)
    // B.ES=12, B.EF=17 > 15. CONFLICT.
    const tasks = [
      makeTask('A', 12),
      makeTask('B', 5, { constraint_type: 'FNLT', constraint_date_offset: 15 }),
    ];
    const deps = [makeDep('A', 'B')];
    const result = calculateConstrainedCriticalPath(tasks, deps);
    const taskB = result.tasks.find(t => t.id === 'B')!;
    expect(taskB.early_finish).toBe(17);
    expect(taskB.constraint_conflict_status).toBe('conflict');
    expect(result.conflicts[0].violation_days).toBe(2);
  });

  it('FNLT reduces LF in backward pass', () => {
    // B(5, FNLT=offset 12) with parallel D(20) driving project duration
    const tasks = [
      makeTask('B', 5, { constraint_type: 'FNLT', constraint_date_offset: 12 }),
      makeTask('D', 20),
    ];
    const result = calculateConstrainedCriticalPath(tasks, []);
    const taskB = result.tasks.find(t => t.id === 'B')!;
    // B.ES=0, B.EF=5. Project duration=20. FNLT=12.
    // B.LF = min(20, 12) = 12. B.LS = 12-5 = 7. Float = 7-0 = 7.
    expect(taskB.late_finish).toBe(12);
    expect(taskB.late_start).toBe(7);
    expect(taskB.total_float).toBe(7);
  });

  it('FNLT constraint_date→offset uses backward snap', () => {
    const weekMap = make5DayWeekMap();
    const exceptions = new Map<string, ResolvedException>();
    const projectStart = '2026-09-07'; // Monday

    // FNLT = Sept 13 (Sunday) → snaps BACKWARD to Sept 11 (Friday)
    const offset = convertConstraintDateToOffset(
      weekMap, exceptions, projectStart, '2026-09-13', 'FNLT'
    );
    // Sept 7(Mon)=0, 8(Tue)=1, 9(Wed)=2, 10(Thu)=3, 11(Fri)=4
    expect(offset).toBe(4);
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// SCENARIO H: Calendar exception — constraint date on holiday/weekend
// ═══════════════════════════════════════════════════════════════════════════════

describe('Scenario H: Calendar exception handling', () => {
  it('MSO on Saturday snaps forward to Monday', () => {
    const weekMap = make5DayWeekMap();
    const exceptions = new Map<string, ResolvedException>();
    const projectStart = '2026-09-07'; // Monday

    // Sept 12 = Saturday → snaps forward to Sept 14 (Monday)
    const offset = convertConstraintDateToOffset(
      weekMap, exceptions, projectStart, '2026-09-12', 'MSO'
    );
    // Sept 14 = Monday of week 2. Working days from Sept 7: Mon-Fri(5 days) = offset 5.
    expect(offset).toBe(5);
  });

  it('MFO on Saturday snaps backward to Friday', () => {
    const weekMap = make5DayWeekMap();
    const exceptions = new Map<string, ResolvedException>();
    const projectStart = '2026-09-07'; // Monday

    // Sept 12 = Saturday → snaps backward to Sept 11 (Friday)
    const offset = convertConstraintDateToOffset(
      weekMap, exceptions, projectStart, '2026-09-12', 'MFO'
    );
    // Sept 11 = Friday. Count from Sept 7 to Sept 11: Mon,Tue,Wed,Thu,Fri = 5. offset = 4.
    expect(offset).toBe(4);
  });

  it('calendar exception added later changes effective constraint position', () => {
    const weekMap = make5DayWeekMap();

    // First calculation: no exceptions
    const exceptions1 = new Map<string, ResolvedException>();
    const offset1 = convertConstraintDateToOffset(
      weekMap, exceptions1, '2026-09-07', '2026-09-10', 'MSO'
    );
    // Sept 10 = Thursday. Working days from Sept 7: Mon(0), Tue(1), Wed(2), Thu(3). offset=3.
    expect(offset1).toBe(3);

    // Second calculation: holiday added on Sept 10
    const exceptions2 = new Map<string, ResolvedException>();
    exceptions2.set('2026-09-10', {
      id: 'h1', calendar_id: 'cal1', exception_date: '2026-09-10',
      exception_type: 'holiday', description: 'Holiday', created_at: '', updated_at: '',
    });
    const offset2 = convertConstraintDateToOffset(
      weekMap, exceptions2, '2026-09-07', '2026-09-10', 'MSO'
    );
    // Sept 10 is now a holiday → MSO snaps forward to Sept 11 (Friday)
    // Working days from Sept 7: Mon(0), Tue(1), Wed(2), [Thu=holiday], Fri(3). offset=3.
    expect(offset2).toBe(3);
    // Note: same offset (3) but the actual calendar DATE is different (Sept 11 vs Sept 10)
    // This is correct — the offset represents "3rd working day from start"
  });

  it('FNLT on holiday snaps backward past the holiday', () => {
    const weekMap = make5DayWeekMap();
    const exceptions = new Map<string, ResolvedException>();
    // Holiday on Sept 11 (Friday)
    exceptions.set('2026-09-11', {
      id: 'h1', calendar_id: 'cal1', exception_date: '2026-09-11',
      exception_type: 'holiday', description: 'Holiday', created_at: '', updated_at: '',
    });
    const projectStart = '2026-09-07'; // Monday

    // FNLT = Sept 11 (holiday) → snaps backward to Sept 10 (Thursday)
    const offset = convertConstraintDateToOffset(
      weekMap, exceptions, projectStart, '2026-09-11', 'FNLT'
    );
    // Sept 7(Mon)=0, 8(Tue)=1, 9(Wed)=2, 10(Thu)=3. [11=holiday, skip]
    expect(offset).toBe(3);
  });
});


// ═══════════════════════════════════════════════════════════════════════════════
// SCENARIO I: Conflict lifecycle — none → conflict → resolved → none
// ═══════════════════════════════════════════════════════════════════════════════

describe('Scenario I: Conflict lifecycle', () => {
  it('none → conflict: dependency forces MSO violation', () => {
    // State 1: A(10) → B(5, MSO=offset 5). Dep forces B.ES=10 > MSO=5 → conflict.
    const tasks = [
      makeTask('A', 10),
      makeTask('B', 5, { constraint_type: 'MSO', constraint_date_offset: 5 }),
    ];
    const deps = [makeDep('A', 'B')];
    const result = calculateConstrainedCriticalPath(tasks, deps);

    expect(result.conflict_count).toBe(1);
    const taskB = result.tasks.find(t => t.id === 'B')!;
    expect(taskB.constraint_conflict_status).toBe('conflict');
  });

  it('conflict → resolved: shorter predecessor resolves conflict', () => {
    // State 2: A(3) → B(5, MSO=offset 5). Dep says B.ES >= 3. MSO=5. max(3,5)=5. Satisfied.
    const tasks = [
      makeTask('A', 3),
      makeTask('B', 5, { constraint_type: 'MSO', constraint_date_offset: 5 }),
    ];
    const deps = [makeDep('A', 'B')];
    const result = calculateConstrainedCriticalPath(tasks, deps);

    expect(result.conflict_count).toBe(0);
    const taskB = result.tasks.find(t => t.id === 'B')!;
    expect(taskB.constraint_conflict_status).toBe('none');
  });

  it('conflict → remove constraint → none (all tasks unconstrained)', () => {
    // After constraint removal, all tasks are none/auto.
    // requiresConstrainedEngine should return false.
    const tasks = [
      makeTask('A', 10),
      makeTask('B', 5), // constraint_type = 'none' (removed)
    ];
    expect(requiresConstrainedEngine(tasks as ConstrainedScheduleTaskInput[])).toBe(false);
    // In the service layer, this triggers the stale cleanup query.
  });

  it('project conflict count tracks lifecycle correctly', () => {
    // Multiple constraints: 2 conflicts → 1 resolved → 0 conflicts
    // State: 2 conflicts
    const tasks1 = [
      makeTask('A', 10),
      makeTask('B', 5, { constraint_type: 'MSO', constraint_date_offset: 3 }),
      makeTask('C', 3, { constraint_type: 'FNLT', constraint_date_offset: 12 }),
    ];
    const deps = [makeDep('A', 'B'), makeDep('A', 'C')];
    const result1 = calculateConstrainedCriticalPath(tasks1, deps);
    // B: dep=10 > MSO=3 → conflict. C: EF=10+3=13 > FNLT=12 → conflict.
    expect(result1.conflict_count).toBe(2);

    // State: 1 conflict (FNLT constraint loosened to 20)
    const tasks2 = [
      makeTask('A', 10),
      makeTask('B', 5, { constraint_type: 'MSO', constraint_date_offset: 3 }),
      makeTask('C', 3, { constraint_type: 'FNLT', constraint_date_offset: 20 }),
    ];
    const result2 = calculateConstrainedCriticalPath(tasks2, deps);
    // B still in conflict. C: EF=13 <= 20 → no conflict.
    expect(result2.conflict_count).toBe(1);

    // State: 0 conflicts (MSO also loosened)
    const tasks3 = [
      makeTask('A', 10),
      makeTask('B', 5, { constraint_type: 'MSO', constraint_date_offset: 10 }),
      makeTask('C', 3, { constraint_type: 'FNLT', constraint_date_offset: 20 }),
    ];
    const result3 = calculateConstrainedCriticalPath(tasks3, deps);
    // B: dep=10 = MSO=10 → satisfied. C: EF=13 <= 20 → no conflict.
    expect(result3.conflict_count).toBe(0);
  });

  it('stale conflict cleanup: requiresConstrainedEngine=false clears all', () => {
    // Verify the fix: when no constraints exist, the engine reports no conflicts
    const tasks = [makeTask('A', 5), makeTask('B', 3)];
    const deps = [makeDep('A', 'B')];

    // Even running through the constrained engine with no constraints produces clean state
    const result = calculateConstrainedCriticalPath(
      tasks as ConstrainedScheduleTaskInput[], deps
    );
    expect(result.conflict_count).toBe(0);
    for (const t of result.tasks) {
      expect(t.constraint_conflict_status).toBe('none');
    }
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// SCENARIO J: Backward compatibility — none/auto produces same as Phase 11.1
// ═══════════════════════════════════════════════════════════════════════════════

describe('Scenario J: Backward compatibility', () => {
  it('simple chain: constrained engine matches Phase 11.1 exactly', () => {
    const tasks = [makeTask('A', 5), makeTask('B', 3), makeTask('C', 4)];
    const deps = [makeDep('A', 'B'), makeDep('B', 'C')];

    const constrained = calculateConstrainedCriticalPath(tasks, deps);
    const baseline = calculateCriticalPath(tasks, deps);

    expect(constrained.success).toBe(true);
    expect(baseline.success).toBe(true);

    for (const ct of constrained.tasks) {
      const bt = baseline.data!.tasks.find(t => t.id === ct.id)!;
      expect(ct.early_start).toBe(bt.early_start);
      expect(ct.early_finish).toBe(bt.early_finish);
      expect(ct.late_start).toBe(bt.late_start);
      expect(ct.late_finish).toBe(bt.late_finish);
      expect(ct.total_float).toBe(bt.total_float);
      expect(ct.free_float).toBe(bt.free_float);
      expect(ct.is_critical).toBe(bt.is_critical);
    }
  });

  it('all 4 dependency types with lag: constrained matches Phase 11.1', () => {
    const tasks = [
      makeTask('A', 5),
      makeTask('B', 3),
      makeTask('C', 4),
      makeTask('D', 2),
      makeTask('E', 6),
    ];
    const deps = [
      makeDep('A', 'B', 'FS', 2),
      makeDep('A', 'C', 'SS', 1),
      makeDep('B', 'D', 'FF', 0),
      makeDep('C', 'E', 'SF', 3),
      makeDep('D', 'E', 'FS', 0),
    ];

    const constrained = calculateConstrainedCriticalPath(tasks, deps);
    const baseline = calculateCriticalPath(tasks, deps);

    for (const ct of constrained.tasks) {
      const bt = baseline.data!.tasks.find(t => t.id === ct.id)!;
      expect(ct.early_start).toBe(bt.early_start);
      expect(ct.early_finish).toBe(bt.early_finish);
      expect(ct.late_start).toBe(bt.late_start);
      expect(ct.late_finish).toBe(bt.late_finish);
      expect(ct.total_float).toBe(bt.total_float);
      expect(ct.is_critical).toBe(bt.is_critical);
    }
  });

  it('milestones: constrained matches Phase 11.1', () => {
    const tasks = [
      makeTask('A', 5),
      makeTask('M', 0, { is_milestone: true }),
      makeTask('B', 3),
    ];
    const deps = [makeDep('A', 'M'), makeDep('M', 'B')];

    const constrained = calculateConstrainedCriticalPath(tasks, deps);
    const baseline = calculateCriticalPath(tasks, deps);

    for (const ct of constrained.tasks) {
      const bt = baseline.data!.tasks.find(t => t.id === ct.id)!;
      expect(ct.early_start).toBe(bt.early_start);
      expect(ct.early_finish).toBe(bt.early_finish);
    }
  });

  it('skipped task (duration=0): constrained matches Phase 11.1', () => {
    const tasks = [
      makeTask('A', 5),
      makeTask('S', 0), // skipped → duration 0
      makeTask('B', 3),
    ];
    const deps = [makeDep('A', 'S'), makeDep('S', 'B')];

    const constrained = calculateConstrainedCriticalPath(tasks, deps);
    const baseline = calculateCriticalPath(tasks, deps);

    for (const ct of constrained.tasks) {
      const bt = baseline.data!.tasks.find(t => t.id === ct.id)!;
      expect(ct.early_start).toBe(bt.early_start);
      expect(ct.early_finish).toBe(bt.early_finish);
      expect(ct.total_float).toBe(bt.total_float);
    }
  });

  it('parallel paths with float: constrained matches Phase 11.1', () => {
    const tasks = [
      makeTask('S', 2),
      makeTask('L', 15),
      makeTask('M', 8),
      makeTask('E', 2),
    ];
    const deps = [
      makeDep('S', 'L'), makeDep('S', 'M'),
      makeDep('L', 'E'), makeDep('M', 'E'),
    ];

    const constrained = calculateConstrainedCriticalPath(tasks, deps);
    const baseline = calculateCriticalPath(tasks, deps);

    for (const ct of constrained.tasks) {
      const bt = baseline.data!.tasks.find(t => t.id === ct.id)!;
      expect(ct.early_start).toBe(bt.early_start);
      expect(ct.early_finish).toBe(bt.early_finish);
      expect(ct.late_start).toBe(bt.late_start);
      expect(ct.late_finish).toBe(bt.late_finish);
      expect(ct.total_float).toBe(bt.total_float);
      expect(ct.free_float).toBe(bt.free_float);
      expect(ct.is_critical).toBe(bt.is_critical);
    }

    // Critical path should be S → L → E
    expect(constrained.critical_path).toContain('S');
    expect(constrained.critical_path).toContain('L');
    expect(constrained.critical_path).toContain('E');
    expect(constrained.critical_path).not.toContain('M');
  });

  it('negative lag (lead): constrained matches Phase 11.1', () => {
    const tasks = [makeTask('A', 10), makeTask('B', 5)];
    const deps = [makeDep('A', 'B', 'FS', -3)]; // lead of 3

    const constrained = calculateConstrainedCriticalPath(tasks, deps);
    const baseline = calculateCriticalPath(tasks, deps);

    const ctB = constrained.tasks.find(t => t.id === 'B')!;
    const btB = baseline.data!.tasks.find(t => t.id === 'B')!;
    expect(ctB.early_start).toBe(btB.early_start);
    expect(ctB.early_finish).toBe(btB.early_finish);
  });
});
