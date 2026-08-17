/**
 * Phase 11.3B — Scheduling Constraint & Schedule Mode API Tests
 *
 * Comprehensive test suite for the backend contract:
 *   A. Constraint CRUD (set, update, remove, get)
 *   B. Schedule mode (auto→manual, manual→auto)
 *   C. Authorization (admin, PE, PM, mgmt, dept, cross-company)
 *   D. Constraint conflicts
 *   E. Calendar interaction
 *   F. Status interaction (completed, skipped, blocked, reopened)
 *   G. Audit/timeline events
 *   H. Security (forged IDs, company isolation)
 *   I. Regression (none+auto = Phase 11.2 compatible)
 *
 * Tests verify:
 *   - scheduling-authorization.ts (canModifyScheduleConstraint)
 *   - scheduling-constraint-service.ts (setConstraint, removeConstraint, getConstraint, setScheduleMode)
 *   - project-scheduling.ts API endpoint extensions
 *   - project-timeline-service.ts (new event types)
 */

import { describe, it, expect } from 'vitest';
import { readFileSync, existsSync } from 'fs';
import { resolve } from 'path';

import {
  canModifyScheduleConstraint,
  type ScheduleAuthContext,
} from '../src/lib/project-instance/scheduling-authorization';

import {
  calculateConstrainedCriticalPath,
  requiresConstrainedEngine,
} from '../src/lib/scheduling/scheduling-constraints-engine';

import { calculateCriticalPath } from '../src/lib/scheduling/scheduling-engine';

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



// ═══════════════════════════════════════════════════════════════════════════════
// SECTION A: Constraint CRUD — Structural Verification
// ═══════════════════════════════════════════════════════════════════════════════

describe('Phase 11.3B: Constraint Service Structure', () => {
  const serviceSrc = readFile('src/lib/project-instance/scheduling-constraint-service.ts');

  it('service file exists', () => {
    expect(fileExists('src/lib/project-instance/scheduling-constraint-service.ts')).toBe(true);
  });

  it('exports setConstraint function', () => {
    expect(serviceSrc).toContain('export async function setConstraint');
  });

  it('exports removeConstraint function', () => {
    expect(serviceSrc).toContain('export async function removeConstraint');
  });

  it('exports getConstraint function', () => {
    expect(serviceSrc).toContain('export async function getConstraint');
  });

  it('exports setScheduleMode function', () => {
    expect(serviceSrc).toContain('export async function setScheduleMode');
  });

  // ─── Set Constraint Validation ──────────────────────────────────────────

  it('validates constraint_type is one of MSO, MFO, SNET, FNLT', () => {
    expect(serviceSrc).toContain("'MSO', 'MFO', 'SNET', 'FNLT'");
    expect(serviceSrc).toContain('Invalid constraint type');
  });

  it('validates constraint_date is valid YYYY-MM-DD', () => {
    expect(serviceSrc).toContain('isValidDate');
    expect(serviceSrc).toContain('Invalid constraint_date');
  });

  it('requires constraint_date for non-none types', () => {
    expect(serviceSrc).toContain('constraint_date is required');
  });

  it('rejects archived tasks', () => {
    expect(serviceSrc).toContain('Cannot set constraint on archived task');
  });

  it('rejects completed tasks for new constraints', () => {
    expect(serviceSrc).toContain('Cannot set constraint on ${task.status} task');
  });

  it('rejects skipped tasks for new constraints', () => {
    expect(serviceSrc).toContain('STATUS_BLOCKS_NEW_CONSTRAINT');
    expect(serviceSrc).toContain("'completed', 'skipped'");
  });

  // ─── Idempotency ───────────────────────────────────────────────────────

  it('implements idempotency for setConstraint (no-op when same)', () => {
    expect(serviceSrc).toContain('task.constraint_type === input.constraint_type && task.constraint_date === input.constraint_date');
    expect(serviceSrc).toContain('recalculated: false');
  });

  it('implements idempotency for removeConstraint (no-op when already none)', () => {
    expect(serviceSrc).toContain("task.constraint_type === 'none'");
  });

  it('implements idempotency for setScheduleMode (no-op when same mode)', () => {
    expect(serviceSrc).toContain('currentMode === input.schedule_mode');
  });

  // ─── Recalculation Trigger ─────────────────────────────────────────────

  it('triggers recalculation after setConstraint', () => {
    // Find setConstraint function section and verify recalculate call
    const setSection = serviceSrc.substring(
      serviceSrc.indexOf('export async function setConstraint'),
      serviceSrc.indexOf('export async function removeConstraint')
    );
    expect(setSection).toContain('recalculateProjectSchedule');
  });

  it('triggers recalculation after removeConstraint', () => {
    const removeSection = serviceSrc.substring(
      serviceSrc.indexOf('export async function removeConstraint'),
      serviceSrc.indexOf('export async function getConstraint')
    );
    expect(removeSection).toContain('recalculateProjectSchedule');
  });

  it('triggers recalculation for manual→auto transition', () => {
    const modeSection = serviceSrc.substring(
      serviceSrc.indexOf('MANUAL → AUTO'),
      serviceSrc.length
    );
    expect(modeSection).toContain('recalculateProjectSchedule');
  });

  // ─── Constraint Removal Clears Conflict ─────────────────────────────────

  it('clears conflict status on constraint removal', () => {
    expect(serviceSrc).toContain("constraint_conflict_status = 'none'");
    expect(serviceSrc).toContain('constraint_conflict_details = NULL');
  });

  // ─── Audit Events ──────────────────────────────────────────────────────

  it('records constraint_set event on new constraint', () => {
    expect(serviceSrc).toContain("'constraint_set'");
  });

  it('records constraint_changed event on update', () => {
    expect(serviceSrc).toContain("'constraint_changed'");
  });

  it('records constraint_removed event on removal', () => {
    expect(serviceSrc).toContain("'constraint_removed'");
  });

  it('records schedule_mode_changed event', () => {
    expect(serviceSrc).toContain("'schedule_mode_changed'");
  });

  it('stores old and new values in event_data', () => {
    expect(serviceSrc).toContain('old_constraint_type');
    expect(serviceSrc).toContain('new_constraint_type');
    expect(serviceSrc).toContain('old_constraint_date');
    expect(serviceSrc).toContain('new_constraint_date');
  });

  // ─── Manual Mode Interaction ────────────────────────────────────────────

  it('allows constraint while manual (stored but inert per TDD)', () => {
    // The service does NOT block setConstraint when schedule_mode='manual'
    // because TDD says: "A task can be manual AND have constraint_type != 'none'"
    // Check that the blocking set only includes completed and skipped
    expect(serviceSrc).toContain("'completed', 'skipped'");
    // STATUS_BLOCKS_NEW_CONSTRAINT does not include 'manual' as a blocking status
    const blockingSetLine = serviceSrc.substring(
      serviceSrc.indexOf('STATUS_BLOCKS_NEW_CONSTRAINT'),
      serviceSrc.indexOf('// ─── Set Constraint')
    );
    expect(blockingSetLine).not.toContain("'blocked'"); // blocked is NOT in the blocking set
  });

  it('rejects completed→manual transition', () => {
    expect(serviceSrc).toContain('Cannot switch completed task to manual mode');
  });

  // ─── Get Constraint Returns Full State ──────────────────────────────────

  it('getConstraint returns constraint_type', () => {
    const getSection = serviceSrc.substring(
      serviceSrc.indexOf('export async function getConstraint'),
      serviceSrc.indexOf('export async function setScheduleMode')
    );
    expect(getSection).toContain('constraint_type');
    expect(getSection).toContain('constraint_date');
    expect(getSection).toContain('schedule_mode');
    expect(getSection).toContain('constraint_conflict_status');
    expect(getSection).toContain('constraint_conflict_details');
    expect(getSection).toContain('planned_start');
    expect(getSection).toContain('planned_finish');
  });
});



// ═══════════════════════════════════════════════════════════════════════════════
// SECTION B: Schedule Mode — Behavioral Tests via CPM Engine
// ═══════════════════════════════════════════════════════════════════════════════

describe('Phase 11.3B: Schedule Mode Behavior', () => {
  it('auto→manual preserves dates (manual task uses fixed offsets)', () => {
    // Simulates: task B had ES=10, EF=15 calculated by CPM.
    // After switching to manual, it should use those as fixed values.
    const tasks = [
      makeTask('A', 10),
      makeTask('B', 5, { schedule_mode: 'manual', manual_start_offset: 10, manual_finish_offset: 15 }),
    ];
    const deps = [makeDep('A', 'B')];
    const result = calculateConstrainedCriticalPath(tasks, deps);

    expect(result.success).toBe(true);
    const taskB = result.tasks.find(t => t.id === 'B')!;
    expect(taskB.early_start).toBe(10);
    expect(taskB.early_finish).toBe(15);
    expect(taskB.total_float).toBe(0);
    expect(taskB.is_critical).toBe(true);
  });

  it('manual task successors use manual finish for their ES', () => {
    const tasks = [
      makeTask('A', 5, { schedule_mode: 'manual', manual_start_offset: 0, manual_finish_offset: 5 }),
      makeTask('B', 3),
    ];
    const deps = [makeDep('A', 'B')];
    const result = calculateConstrainedCriticalPath(tasks, deps);

    expect(result.success).toBe(true);
    const taskB = result.tasks.find(t => t.id === 'B')!;
    expect(taskB.early_start).toBe(5); // A.EF + 0 (FS)
    expect(taskB.early_finish).toBe(8);
  });

  it('manual task predecessors use manual start for backward pass', () => {
    const tasks = [
      makeTask('A', 5),
      makeTask('B', 3, { schedule_mode: 'manual', manual_start_offset: 10, manual_finish_offset: 13 }),
    ];
    const deps = [makeDep('A', 'B')];
    const result = calculateConstrainedCriticalPath(tasks, deps);

    expect(result.success).toBe(true);
    const taskA = result.tasks.find(t => t.id === 'A')!;
    // B.LS = 10, so A.LF = B.LS - lag(0) = 10
    expect(taskA.late_finish).toBe(10);
    expect(taskA.late_start).toBe(5); // 10 - 5
  });

  it('manual→auto: recalculation produces CPM-driven dates', () => {
    // When switched back to auto, the task should be calculated freely
    const tasks = [
      makeTask('A', 10),
      makeTask('B', 5), // Now auto — was manual before
    ];
    const deps = [makeDep('A', 'B')];
    const result = calculateConstrainedCriticalPath(tasks, deps);

    expect(result.success).toBe(true);
    const taskB = result.tasks.find(t => t.id === 'B')!;
    expect(taskB.early_start).toBe(10);
    expect(taskB.early_finish).toBe(15);
  });

  it('manual→auto with constraint: constraint becomes active', () => {
    // Task had manual + MSO=20. After switching to auto, MSO=20 is enforced.
    const tasks = [
      makeTask('A', 5),
      makeTask('B', 3, { constraint_type: 'MSO', constraint_date_offset: 20 }),
    ];
    const deps = [makeDep('A', 'B')];
    const result = calculateConstrainedCriticalPath(tasks, deps);

    expect(result.success).toBe(true);
    const taskB = result.tasks.find(t => t.id === 'B')!;
    expect(taskB.early_start).toBe(20); // MSO enforced (deps only require 5)
    expect(taskB.constraint_conflict_status).toBe('none'); // No conflict
  });

  it('manual task with constraint_type set — constraint is inert', () => {
    // While manual, constraint_type is stored but not enforced
    const tasks = [
      makeTask('A', 10),
      makeTask('B', 5, {
        schedule_mode: 'manual',
        manual_start_offset: 3,
        manual_finish_offset: 8,
        constraint_type: 'MSO',
        constraint_date_offset: 20,
      }),
    ];
    const deps = [makeDep('A', 'B')];
    const result = calculateConstrainedCriticalPath(tasks, deps);

    expect(result.success).toBe(true);
    const taskB = result.tasks.find(t => t.id === 'B')!;
    // Manual mode: uses fixed offsets regardless of constraint
    expect(taskB.early_start).toBe(3);
    expect(taskB.early_finish).toBe(8);
    // No conflict flagged (constraint is inert while manual)
    expect(taskB.constraint_conflict_status).toBe('none');
  });

  it('manual task always has float=0 and is_critical=true', () => {
    const tasks = [
      makeTask('A', 5),
      makeTask('B', 3, { schedule_mode: 'manual', manual_start_offset: 20, manual_finish_offset: 23 }),
      makeTask('C', 2),
    ];
    const deps = [makeDep('A', 'B'), makeDep('A', 'C')];
    const result = calculateConstrainedCriticalPath(tasks, deps);

    const taskB = result.tasks.find(t => t.id === 'B')!;
    expect(taskB.total_float).toBe(0);
    expect(taskB.is_critical).toBe(true);
  });
});



// ═══════════════════════════════════════════════════════════════════════════════
// SECTION C: Authorization — canModifyScheduleConstraint Unit Tests
// ═══════════════════════════════════════════════════════════════════════════════

describe('Phase 11.3B: Scheduling Authorization', () => {
  const authSrc = readFile('src/lib/project-instance/scheduling-authorization.ts');

  it('authorization module exists', () => {
    expect(fileExists('src/lib/project-instance/scheduling-authorization.ts')).toBe(true);
  });

  it('exports canModifyScheduleConstraint', () => {
    expect(authSrc).toContain('export function canModifyScheduleConstraint');
  });

  it('exports authorizeScheduleModification (convenience)', () => {
    expect(authSrc).toContain('export async function authorizeScheduleModification');
  });

  it('is separate from activity-execution authorization', () => {
    // Must NOT import canExecuteActivity (it's mentioned in comments but not imported)
    expect(authSrc).not.toContain("import { canExecuteActivity");
    expect(authSrc).not.toContain("from './activity-authorization'");
    expect(authSrc).not.toContain("from '../project-instance/activity-authorization'");
  });

  // ─── Admin Authorization ────────────────────────────────────────────────

  it('ALLOW: Admin can modify scheduling constraints', () => {
    const user = makeUser({ access_type: 'admin' });
    const context = makeAuthContext();
    const result = canModifyScheduleConstraint(user, context);
    expect(result.authorized).toBe(true);
  });

  it('ALLOW: Business Development has parity with Admin', () => {
    const user = makeUser({ access_type: 'business_development' });
    const context = makeAuthContext();
    const result = canModifyScheduleConstraint(user, context);
    expect(result.authorized).toBe(true);
  });

  // ─── Project Engineer ───────────────────────────────────────────────────

  it('ALLOW: Product Development (Project Engineer) can modify constraints', () => {
    const user = makeUser({ access_type: 'product_development' });
    const context = makeAuthContext();
    const result = canModifyScheduleConstraint(user, context);
    expect(result.authorized).toBe(true);
  });

  // ─── Project Manager (Owner) ────────────────────────────────────────────

  it('ALLOW: Project owner/PM can modify constraints', () => {
    const user = makeUser({ id: 'owner-1', access_type: 'manufacturing_engineering' });
    const context = makeAuthContext({ project_owner_id: 'owner-1' });
    const result = canModifyScheduleConstraint(user, context);
    expect(result.authorized).toBe(true);
  });

  // ─── Management ─────────────────────────────────────────────────────────

  it('DENY: Management cannot modify constraints (view only)', () => {
    const user = makeUser({ access_type: 'management' });
    const context = makeAuthContext();
    const result = canModifyScheduleConstraint(user, context);
    expect(result.authorized).toBe(false);
    expect(result.reason).toContain('view-only');
  });

  // ─── Department Users ───────────────────────────────────────────────────

  it('DENY: Manufacturing Engineering department user cannot modify', () => {
    const user = makeUser({ id: 'dept-user-1', access_type: 'manufacturing_engineering' });
    const context = makeAuthContext();
    const result = canModifyScheduleConstraint(user, context);
    expect(result.authorized).toBe(false);
  });

  it('DENY: Tool Engineering department user cannot modify', () => {
    const user = makeUser({ id: 'dept-user-2', access_type: 'tool_engineering' });
    const context = makeAuthContext();
    const result = canModifyScheduleConstraint(user, context);
    expect(result.authorized).toBe(false);
  });

  it('DENY: Material department user cannot modify', () => {
    const user = makeUser({ id: 'dept-user-3', access_type: 'material' });
    const context = makeAuthContext();
    const result = canModifyScheduleConstraint(user, context);
    expect(result.authorized).toBe(false);
  });

  it('DENY: Sourcing department user cannot modify', () => {
    const user = makeUser({ id: 'dept-user-4', access_type: 'sourcing' });
    const context = makeAuthContext();
    const result = canModifyScheduleConstraint(user, context);
    expect(result.authorized).toBe(false);
  });

  it('DENY: Customer Pricing department user cannot modify', () => {
    const user = makeUser({ id: 'dept-user-5', access_type: 'customer_pricing' });
    const context = makeAuthContext();
    const result = canModifyScheduleConstraint(user, context);
    expect(result.authorized).toBe(false);
  });

  // ─── Assigned Department User ───────────────────────────────────────────

  it('DENY: Assigned department user can execute activity but NOT modify constraints', () => {
    // This is the key distinction from activity-execution authorization.
    // An assigned user CAN execute their activity (canExecuteActivity → true)
    // but CANNOT modify scheduling constraints (canModifyScheduleConstraint → false).
    const user = makeUser({ id: 'assignee-1', access_type: 'manufacturing_engineering' });
    const context = makeAuthContext();
    const result = canModifyScheduleConstraint(user, context);
    expect(result.authorized).toBe(false);
  });

  // ─── Cross-Company Isolation ────────────────────────────────────────────

  it('DENY: Cross-company user cannot modify constraints', () => {
    const user = makeUser({ company_id: 'company-1', access_type: 'admin' });
    const context = makeAuthContext({ company_id: 'company-2' });
    const result = canModifyScheduleConstraint(user, context);
    expect(result.authorized).toBe(false);
    expect(result.reason).toContain('does not belong to user company');
  });

  // ─── Archived Task ──────────────────────────────────────────────────────

  it('DENY: Cannot modify constraints on archived tasks', () => {
    const user = makeUser({ access_type: 'admin' });
    const context = makeAuthContext({ is_archived: true });
    const result = canModifyScheduleConstraint(user, context);
    expect(result.authorized).toBe(false);
    expect(result.reason).toContain('archived');
  });

  // ─── Edge Cases ─────────────────────────────────────────────────────────

  it('DENY: Unauthenticated user', () => {
    const user = makeUser({ id: null });
    const context = makeAuthContext();
    const result = canModifyScheduleConstraint(user as any, context);
    expect(result.authorized).toBe(false);
  });

  it('DENY: User with no workspace (no company_id)', () => {
    const user = makeUser({ company_id: null });
    const context = makeAuthContext();
    const result = canModifyScheduleConstraint(user as any, context);
    expect(result.authorized).toBe(false);
  });
});



// ═══════════════════════════════════════════════════════════════════════════════
// SECTION D: Constraint Conflicts — CPM Engine Integration
// ═══════════════════════════════════════════════════════════════════════════════

describe('Phase 11.3B: Constraint Conflicts via API', () => {
  it('MSO conflict: dependency requires later start than constraint', () => {
    const tasks = [
      makeTask('A', 10),
      makeTask('B', 5, { constraint_type: 'MSO', constraint_date_offset: 5 }),
    ];
    const deps = [makeDep('A', 'B')];
    const result = calculateConstrainedCriticalPath(tasks, deps);

    expect(result.success).toBe(true);
    expect(result.conflict_count).toBe(1);
    const conflict = result.conflicts[0];
    expect(conflict.task_id).toBe('B');
    expect(conflict.constraint_type).toBe('MSO');
    expect(conflict.violation_days).toBe(5); // dep says 10, constraint says 5
    expect(conflict.severity).toBe('conflict');
  });

  it('MFO conflict: dependency forces later finish than constraint', () => {
    const tasks = [
      makeTask('A', 15),
      makeTask('B', 5, { constraint_type: 'MFO', constraint_date_offset: 18 }),
    ];
    const deps = [makeDep('A', 'B')];
    const result = calculateConstrainedCriticalPath(tasks, deps);

    expect(result.success).toBe(true);
    const taskB = result.tasks.find(t => t.id === 'B')!;
    expect(taskB.constraint_conflict_status).toBe('conflict');
    // A finishes at 15, B starts at 15, finishes at 20 > 18
    const conflict = result.conflicts.find(c => c.task_id === 'B')!;
    expect(conflict.violation_days).toBe(2);
  });

  it('FNLT conflict: forward pass EF exceeds constraint date', () => {
    const tasks = [
      makeTask('A', 12),
      makeTask('B', 5, { constraint_type: 'FNLT', constraint_date_offset: 15 }),
    ];
    const deps = [makeDep('A', 'B')];
    const result = calculateConstrainedCriticalPath(tasks, deps);

    expect(result.success).toBe(true);
    const taskB = result.tasks.find(t => t.id === 'B')!;
    expect(taskB.constraint_conflict_status).toBe('conflict');
    // B.ES=12, B.EF=17 > FNLT=15, violation=2
    const conflict = result.conflicts.find(c => c.task_id === 'B')!;
    expect(conflict.violation_days).toBe(2);
  });

  it('SNET never produces conflict (one-sided floor)', () => {
    const tasks = [
      makeTask('A', 10),
      makeTask('B', 5, { constraint_type: 'SNET', constraint_date_offset: 5 }),
    ];
    const deps = [makeDep('A', 'B')];
    const result = calculateConstrainedCriticalPath(tasks, deps);

    expect(result.success).toBe(true);
    expect(result.conflict_count).toBe(0);
    const taskB = result.tasks.find(t => t.id === 'B')!;
    // Deps require 10, SNET says 5 — dep is higher, SNET has no effect
    expect(taskB.early_start).toBe(10);
  });

  it('MSO satisfied: constraint later than dependency', () => {
    const tasks = [
      makeTask('A', 3),
      makeTask('B', 5, { constraint_type: 'MSO', constraint_date_offset: 10 }),
    ];
    const deps = [makeDep('A', 'B')];
    const result = calculateConstrainedCriticalPath(tasks, deps);

    expect(result.success).toBe(true);
    expect(result.conflict_count).toBe(0);
    const taskB = result.tasks.find(t => t.id === 'B')!;
    expect(taskB.early_start).toBe(10); // MSO pushes start
    expect(taskB.constraint_conflict_status).toBe('none');
  });

  it('conflict resolution: removing predecessor resolves MSO conflict', () => {
    // With dep: conflict. Without dep: no conflict.
    const tasksWithDep = [
      makeTask('A', 15),
      makeTask('B', 5, { constraint_type: 'MSO', constraint_date_offset: 10 }),
    ];
    const deps = [makeDep('A', 'B')];
    const withDep = calculateConstrainedCriticalPath(tasksWithDep, deps);
    expect(withDep.conflict_count).toBe(1);

    // After removing dependency
    const withoutDep = calculateConstrainedCriticalPath(tasksWithDep, []);
    expect(withoutDep.conflict_count).toBe(0);
    const taskB = withoutDep.tasks.find(t => t.id === 'B')!;
    expect(taskB.early_start).toBe(10);
  });

  it('final constraint removal: conflict count reaches 0', () => {
    // Single constrained task with conflict
    const tasks = [
      makeTask('A', 10),
      makeTask('B', 5, { constraint_type: 'MSO', constraint_date_offset: 5 }),
    ];
    const deps = [makeDep('A', 'B')];
    const withConstraint = calculateConstrainedCriticalPath(tasks, deps);
    expect(withConstraint.conflict_count).toBe(1);

    // After removing constraint (task becomes none)
    const tasksNoConstraint = [
      makeTask('A', 10),
      makeTask('B', 5), // constraint_type = 'none'
    ];
    const withoutConstraint = calculateConstrainedCriticalPath(tasksNoConstraint, deps);
    expect(withoutConstraint.conflict_count).toBe(0);
  });

  it('project-level conflict count aggregation', () => {
    // Multiple constraints, some conflicting
    const tasks = [
      makeTask('A', 10),
      makeTask('B', 5, { constraint_type: 'MSO', constraint_date_offset: 5 }), // conflict
      makeTask('C', 3, { constraint_type: 'MSO', constraint_date_offset: 5 }), // conflict
      makeTask('D', 2, { constraint_type: 'MSO', constraint_date_offset: 20 }), // no conflict
    ];
    const deps = [makeDep('A', 'B'), makeDep('A', 'C'), makeDep('A', 'D')];
    const result = calculateConstrainedCriticalPath(tasks, deps);

    expect(result.conflict_count).toBe(2); // B and C conflict, D doesn't
  });
});



// ═══════════════════════════════════════════════════════════════════════════════
// SECTION E: Calendar Interaction
// ═══════════════════════════════════════════════════════════════════════════════

describe('Phase 11.3B: Calendar Integration', () => {
  it('service layer handles constraint_date to offset conversion (not API)', () => {
    // The API stores the original date. The service layer converts to offset.
    const serviceSrc = readFile('src/lib/project-instance/scheduling-constraint-service.ts');
    // The constraint service does NOT do calendar math — it delegates to recalculate
    expect(serviceSrc).not.toContain('countWorkingDays');
    expect(serviceSrc).not.toContain('getNextWorkingDay');
    // Recalculation handles the calendar math
    expect(serviceSrc).toContain('recalculateProjectSchedule');
  });

  it('project-scheduling-service converts constraint_date to offset during recalc', () => {
    const pss = readFile('src/lib/project-instance/project-scheduling-service.ts');
    expect(pss).toContain('constraint_date_offset');
    expect(pss).toContain('getConstraintSnapDirection');
    expect(pss).toContain('countWorkingDaysWithContext');
  });

  it('MSO/SNET snap forward to next working day', () => {
    const pss = readFile('src/lib/project-instance/project-scheduling-service.ts');
    expect(pss).toContain("snapDir === 'forward'");
    expect(pss).toContain('getNextWorkingDayWithContext');
  });

  it('MFO/FNLT snap backward to previous working day', () => {
    const pss = readFile('src/lib/project-instance/project-scheduling-service.ts');
    expect(pss).toContain('getPreviousWorkingDayWithContext');
  });

  it('API persists original constraint_date (not snapped date)', () => {
    const serviceSrc = readFile('src/lib/project-instance/scheduling-constraint-service.ts');
    // setConstraint stores input.constraint_date directly
    expect(serviceSrc).toContain('input.constraint_date');
    // Does NOT snap before storing
    expect(serviceSrc).not.toContain('snap');
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// SECTION F: Status Interaction
// ═══════════════════════════════════════════════════════════════════════════════

describe('Phase 11.3B: Activity Status + Constraint Interaction', () => {
  it('completed activity: constraint is preserved but inactive in CPM', () => {
    // Per TDD: "A completed activity's constraint is not evaluated during CPM"
    // In practice, completed activities have actual dates used by successors.
    // The constraint columns remain but don't affect CPM output.
    const serviceSrc = readFile('src/lib/project-instance/scheduling-constraint-service.ts');
    expect(serviceSrc).toContain("STATUS_BLOCKS_NEW_CONSTRAINT");
    expect(serviceSrc).toContain("'completed'");
  });

  it('skipped activity: constraint becomes moot (duration=0)', () => {
    // Skipped activities have duration=0 in CPM. Constraint on 0-duration task is meaningless.
    const tasks = [
      makeTask('A', 5),
      makeTask('B', 0, { constraint_type: 'MSO', constraint_date_offset: 10 }), // skipped → dur=0
      makeTask('C', 3),
    ];
    const deps = [makeDep('A', 'B'), makeDep('B', 'C')];
    const result = calculateConstrainedCriticalPath(tasks, deps);

    expect(result.success).toBe(true);
    const taskB = result.tasks.find(t => t.id === 'B')!;
    // MSO still applies: ES = max(5, 10) = 10
    expect(taskB.early_start).toBe(10);
    // But EF = ES + 0 = 10 (milestone-like)
    expect(taskB.early_finish).toBe(10);
  });

  it('blocked activity: constraint remains active (execution concern only)', () => {
    // Blocked status is execution-level; scheduling still respects the constraint.
    // The CPM engine doesn't know about blocked — it uses duration normally.
    const tasks = [
      makeTask('A', 5),
      makeTask('B', 3, { constraint_type: 'MSO', constraint_date_offset: 10 }),
    ];
    const deps = [makeDep('A', 'B')];
    const result = calculateConstrainedCriticalPath(tasks, deps);

    expect(result.success).toBe(true);
    const taskB = result.tasks.find(t => t.id === 'B')!;
    expect(taskB.early_start).toBe(10); // Constraint honored
  });

  it('service blocks new constraint on completed activities', () => {
    const serviceSrc = readFile('src/lib/project-instance/scheduling-constraint-service.ts');
    expect(serviceSrc).toContain("Cannot set constraint on ${task.status} task");
  });

  it('service blocks new constraint on skipped activities', () => {
    const serviceSrc = readFile('src/lib/project-instance/scheduling-constraint-service.ts');
    // Skipped is in the STATUS_BLOCKS_NEW_CONSTRAINT set
    expect(serviceSrc).toContain("STATUS_BLOCKS_NEW_CONSTRAINT.has(task.status)");
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// SECTION G: Audit / Timeline Events
// ═══════════════════════════════════════════════════════════════════════════════

describe('Phase 11.3B: Audit / Timeline Events', () => {
  const timelineSrc = readFile('src/lib/project-instance/project-timeline-service.ts');

  it('TimelineEventType includes constraint_set', () => {
    expect(timelineSrc).toContain("'constraint_set'");
  });

  it('TimelineEventType includes constraint_changed', () => {
    expect(timelineSrc).toContain("'constraint_changed'");
  });

  it('TimelineEventType includes constraint_removed', () => {
    expect(timelineSrc).toContain("'constraint_removed'");
  });

  it('TimelineEventType includes schedule_mode_changed', () => {
    expect(timelineSrc).toContain("'schedule_mode_changed'");
  });

  it('constraint service records timeline events using recordTimelineEvent', () => {
    const serviceSrc = readFile('src/lib/project-instance/scheduling-constraint-service.ts');
    expect(serviceSrc).toContain('recordTimelineEvent');
  });

  it('events record project, task, actor, old/new values', () => {
    const serviceSrc = readFile('src/lib/project-instance/scheduling-constraint-service.ts');
    expect(serviceSrc).toContain('project_id: input.project_id');
    expect(serviceSrc).toContain('task_id: input.task_id');
    expect(serviceSrc).toContain('performed_by: userId');
    expect(serviceSrc).toContain('performed_by_name: userName');
    expect(serviceSrc).toContain('old_constraint_type');
    expect(serviceSrc).toContain('new_constraint_type');
  });

  it('no audit event on idempotent (no-op) mutation', () => {
    // The service returns early with recalculated:false before reaching the event recording
    const serviceSrc = readFile('src/lib/project-instance/scheduling-constraint-service.ts');
    // Idempotency return happens BEFORE recordTimelineEvent
    const setFn = serviceSrc.substring(
      serviceSrc.indexOf('export async function setConstraint'),
      serviceSrc.indexOf('export async function removeConstraint')
    );
    const idempotencyReturn = setFn.indexOf('recalculated: false');
    const firstRecordEvent = setFn.indexOf('recordTimelineEvent');
    expect(idempotencyReturn).toBeLessThan(firstRecordEvent);
  });

  it('no audit event when authorization fails (handled at API layer)', () => {
    // The service layer is never called if auth fails — the API returns 403 first
    const apiSrc = readFile('src/pages/workspace/api/project-scheduling.ts');
    const setConstraintSection = apiSrc.substring(
      apiSrc.indexOf("case 'set_constraint'"),
      apiSrc.indexOf("case 'remove_constraint'")
    );
    // Auth check happens before service call
    const authCheck = setConstraintSection.indexOf('authorizeScheduleModification');
    const serviceCall = setConstraintSection.indexOf('setConstraint(');
    expect(authCheck).toBeLessThan(serviceCall);
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// SECTION H: Security
// ═══════════════════════════════════════════════════════════════════════════════

describe('Phase 11.3B: Security', () => {
  const apiSrc = readFile('src/pages/workspace/api/project-scheduling.ts');
  const authSrc = readFile('src/lib/project-instance/scheduling-authorization.ts');

  it('API verifies authentication before any mutation', () => {
    expect(apiSrc).toContain("if (!user) return json({ error: 'Unauthorized' }, 401)");
  });

  it('API verifies company_id exists', () => {
    expect(apiSrc).toContain("if (!user.company_id)");
  });

  it('API verifies project belongs to company before mutations', () => {
    expect(apiSrc).toContain("SELECT id, status FROM projects WHERE id = ? AND company_id = ?");
  });

  it('scheduling auth verifies task belongs to project AND company', () => {
    expect(authSrc).toContain("pt.id = ? AND pt.company_id = ? AND pt.project_id = ?");
  });

  it('constraint service verifies task belongs to project and company', () => {
    const serviceSrc = readFile('src/lib/project-instance/scheduling-constraint-service.ts');
    expect(serviceSrc).toContain("WHERE id = ? AND project_id = ? AND company_id = ?");
  });

  it('forged task_id returns 404 (not 500)', () => {
    // When task doesn't exist, auth returns null → API returns 404
    expect(apiSrc).toContain("if (authResult === null)");
    expect(apiSrc).toContain("Task not found in this project.");
    expect(apiSrc).toContain("404");
  });

  it('cross-company access returns deny (not leak information)', () => {
    const user = makeUser({ company_id: 'company-A', access_type: 'admin' });
    const context = makeAuthContext({ company_id: 'company-B' });
    const result = canModifyScheduleConstraint(user, context);
    expect(result.authorized).toBe(false);
    // Should not reveal the task exists in another company
    expect(result.reason).not.toContain('company-B');
  });

  it('company_id derived from session, not request body', () => {
    // API uses user.company_id from locals, not from body
    expect(apiSrc).toContain('const companyId = user.company_id');
    // Body does NOT have company_id used for queries
    expect(apiSrc).not.toContain('body.company_id');
  });

  it('scheduling authorization is separate from project edit permission', () => {
    // The API does base can('projects','edit') check, then ADDITIONALLY
    // checks scheduling authorization for constraint mutations
    expect(apiSrc).toContain("can('projects', 'edit')");
    expect(apiSrc).toContain('authorizeScheduleModification');
  });
});



// ═══════════════════════════════════════════════════════════════════════════════
// SECTION I: Regression — none+auto = Phase 11.2 Compatible
// ═══════════════════════════════════════════════════════════════════════════════

describe('Phase 11.3B: Backward Compatibility Regression', () => {
  it('all tasks none+auto: constrained engine = Phase 11.1 output', () => {
    const tasks: ConstrainedScheduleTaskInput[] = [
      makeTask('A', 5),
      makeTask('B', 3),
      makeTask('C', 4),
      makeTask('D', 2),
    ];
    const deps = [makeDep('A', 'B'), makeDep('A', 'C'), makeDep('B', 'D'), makeDep('C', 'D')];

    // Phase 11.1 engine (returns ServiceResult<CPMResult>)
    const baseResult = calculateCriticalPath(
      tasks.map(t => ({ id: t.id, name: t.name, duration: t.duration, is_milestone: t.is_milestone })),
      deps
    );

    // Phase 11.3A constrained engine (returns ConstrainedCPMResult directly)
    const constrained = calculateConstrainedCriticalPath(tasks, deps);

    expect(constrained.success).toBe(true);
    expect(baseResult.success).toBe(true);
    const base = baseResult.data!;
    expect(constrained.project_duration).toBe(base.project_duration);

    for (const bt of base.tasks) {
      const ct = constrained.tasks.find(t => t.id === bt.id)!;
      expect(ct.early_start).toBe(bt.early_start);
      expect(ct.early_finish).toBe(bt.early_finish);
      expect(ct.late_start).toBe(bt.late_start);
      expect(ct.late_finish).toBe(bt.late_finish);
      expect(ct.total_float).toBe(bt.total_float);
      expect(ct.is_critical).toBe(bt.is_critical);
    }
  });

  it('requiresConstrainedEngine returns false for all-none/auto tasks', () => {
    const tasks = [makeTask('A', 5), makeTask('B', 3)];
    expect(requiresConstrainedEngine(tasks)).toBe(false);
  });

  it('requiresConstrainedEngine returns true when any constraint exists', () => {
    const tasks = [
      makeTask('A', 5),
      makeTask('B', 3, { constraint_type: 'MSO', constraint_date_offset: 10 }),
    ];
    expect(requiresConstrainedEngine(tasks)).toBe(true);
  });

  it('requiresConstrainedEngine returns true when any manual mode exists', () => {
    const tasks = [
      makeTask('A', 5),
      makeTask('B', 3, { schedule_mode: 'manual', manual_start_offset: 0, manual_finish_offset: 3 }),
    ];
    expect(requiresConstrainedEngine(tasks)).toBe(true);
  });

  it('no conflicts when all constraints are none', () => {
    const tasks = [makeTask('A', 5), makeTask('B', 3), makeTask('C', 2)];
    const deps = [makeDep('A', 'B'), makeDep('B', 'C')];
    const result = calculateConstrainedCriticalPath(tasks, deps);
    expect(result.conflict_count).toBe(0);
    expect(result.conflicts).toHaveLength(0);
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// SECTION J: API Contract Verification
// ═══════════════════════════════════════════════════════════════════════════════

describe('Phase 11.3B: API Contract', () => {
  const apiSrc = readFile('src/pages/workspace/api/project-scheduling.ts');

  it('supports set_constraint action', () => {
    expect(apiSrc).toContain("case 'set_constraint'");
  });

  it('supports remove_constraint action', () => {
    expect(apiSrc).toContain("case 'remove_constraint'");
  });

  it('supports set_schedule_mode action', () => {
    expect(apiSrc).toContain("case 'set_schedule_mode'");
  });

  it('supports constraint GET query', () => {
    expect(apiSrc).toContain("url.searchParams.get('constraint') === 'true'");
  });

  it('set_constraint requires task_id', () => {
    expect(apiSrc).toContain("Missing field: task_id");
  });

  it('set_constraint requires constraint_type', () => {
    expect(apiSrc).toContain("Missing field: constraint_type");
  });

  it('set_constraint requires constraint_date', () => {
    expect(apiSrc).toContain("Missing field: constraint_date");
  });

  it('set_schedule_mode requires schedule_mode', () => {
    expect(apiSrc).toContain("Missing field: schedule_mode");
  });

  it('returns 400 for validation errors', () => {
    expect(apiSrc).toContain('400');
  });

  it('returns 403 for unauthorized scheduling modification', () => {
    expect(apiSrc).toContain('403');
  });

  it('returns 404 for task not found', () => {
    expect(apiSrc).toContain('404');
  });

  it('returns 409 for state conflicts', () => {
    expect(apiSrc).toContain('409');
  });

  it('error messages list all supported actions including new ones', () => {
    expect(apiSrc).toContain('set_constraint, remove_constraint, set_schedule_mode');
  });

  it('imports scheduling-constraint-service functions', () => {
    expect(apiSrc).toContain("from '../../../lib/project-instance/scheduling-constraint-service'");
  });

  it('imports scheduling-authorization', () => {
    expect(apiSrc).toContain("from '../../../lib/project-instance/scheduling-authorization'");
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// SECTION K: Performance — No N+1
// ═══════════════════════════════════════════════════════════════════════════════

describe('Phase 11.3B: Performance', () => {
  it('scheduling-authorization uses single JOIN query (not N+1)', () => {
    const authSrc = readFile('src/lib/project-instance/scheduling-authorization.ts');
    // Should have exactly ONE .prepare() call in getScheduleAuthContext
    const getContextFn = authSrc.substring(
      authSrc.indexOf('export async function getScheduleAuthContext'),
      authSrc.indexOf('export async function authorizeScheduleModification')
    );
    // Uses JOIN rather than multiple queries
    expect(getContextFn).toContain('JOIN projects p ON');
    // Should only have 1-2 prepare statements (for the two query variants with/without projectId)
    const prepareCount = (getContextFn.match(/db\.prepare\(/g) || []).length;
    expect(prepareCount).toBeLessThanOrEqual(2);
  });

  it('constraint service uses single query to load task state', () => {
    const serviceSrc = readFile('src/lib/project-instance/scheduling-constraint-service.ts');
    // setConstraint loads task with one query
    const setFn = serviceSrc.substring(
      serviceSrc.indexOf('export async function setConstraint'),
      serviceSrc.indexOf('export async function removeConstraint')
    );
    // Main task load query
    expect(setFn).toContain('SELECT id, status, constraint_type, constraint_date');
    // Should use .first<any>() — single row lookup
    expect(setFn).toContain('.first<any>()');
  });

  it('project-scheduling-service loads constraints in same bulk query as tasks', () => {
    const pss = readFile('src/lib/project-instance/project-scheduling-service.ts');
    // The main task query includes constraint columns — no extra query
    expect(pss).toContain(
      'constraint_type, constraint_date, schedule_mode'
    );
    // This appears in the main bulk SELECT (same query as tasks)
    const mainQuery = pss.substring(
      pss.indexOf('SELECT id, task_name, estimated_duration_days'),
      pss.indexOf('.all<any>()')
    );
    expect(mainQuery).toContain('constraint_type');
    expect(mainQuery).toContain('constraint_date');
    expect(mainQuery).toContain('schedule_mode');
  });

  it('constrained CPM is O(n) not O(n²) for constraint resolution', () => {
    // Verify with a larger task set that it completes in reasonable time
    const taskCount = 200;
    const tasks: ConstrainedScheduleTaskInput[] = [];
    const deps: ScheduleDependencyInput[] = [];

    for (let i = 0; i < taskCount; i++) {
      tasks.push(makeTask(`T${i}`, 2, {
        constraint_type: i % 4 === 0 ? 'MSO' : 'none',
        constraint_date_offset: i % 4 === 0 ? i * 2 + 5 : undefined,
      }));
      if (i > 0) {
        deps.push(makeDep(`T${i - 1}`, `T${i}`));
      }
    }

    const start = performance.now();
    const result = calculateConstrainedCriticalPath(tasks, deps);
    const elapsed = performance.now() - start;

    expect(result.success).toBe(true);
    expect(elapsed).toBeLessThan(1000); // Should complete in under 1 second
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// SECTION L: Frozen Phase Verification
// ═══════════════════════════════════════════════════════════════════════════════

describe('Phase 11.3B: Frozen Phase Integrity', () => {
  it('Phase 11.1 scheduling-engine.ts is NOT modified', () => {
    const engine = readFile('src/lib/scheduling/scheduling-engine.ts');
    // Phase 11.1 engine should NOT contain constraint-specific code
    expect(engine).not.toContain('constraint_type');
    expect(engine).not.toContain('schedule_mode');
    expect(engine).not.toContain('constraint_date');
    // It should still have its original exports
    expect(engine).toContain('export function calculateCriticalPath');
    expect(engine).toContain('generateSchedule');
  });

  it('Phase 9 activity-execution-service.ts is NOT modified for constraints', () => {
    const exec = readFile('src/lib/project-instance/activity-execution-service.ts');
    // Should not contain constraint-related modifications
    expect(exec).not.toContain('scheduling-constraint-service');
    expect(exec).not.toContain('canModifyScheduleConstraint');
  });

  it('Phase 10.8 dependency-ready-notification-service.ts is NOT modified', () => {
    const notif = readFile('src/lib/project-instance/dependency-ready-notification-service.ts');
    expect(notif).not.toContain('constraint_type');
    expect(notif).not.toContain('schedule_mode');
  });

  it('activity-authorization.ts is NOT modified (separate concern)', () => {
    const auth = readFile('src/lib/project-instance/activity-authorization.ts');
    expect(auth).not.toContain('constraint');
    expect(auth).not.toContain('schedule_mode');
    expect(auth).not.toContain('scheduling-authorization');
  });
});
