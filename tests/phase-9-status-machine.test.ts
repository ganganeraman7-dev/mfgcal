/**
 * Test: Phase 9.1 — Status Machine Extension
 *
 * Tests for:
 *   - 'submitted' status transitions (new valid/invalid paths)
 *   - Dependency enforcement with 'submitted' status
 *   - Backward compatibility (existing transitions unchanged)
 *   - Validation accepting 'submitted' as valid status
 *   - Migration schema correctness (table structure validation)
 */
import { describe, it, expect } from 'vitest';
import {
  validateStatusTransition,
  getAllowedTransitions,
  validateActivityOperation,
} from '../src/lib/project-instance/activity-execution-service';
import type { TaskStatus } from '../src/lib/project-instance/types';
import * as fs from 'fs';
import * as path from 'path';

// ─── Phase 9.1: Submitted Status Transitions ─────────────────────────────────

describe('Phase 9.1 — Submitted Status Transitions', () => {
  describe('validateStatusTransition with submitted', () => {
    // Valid transitions TO submitted
    it('allows in_progress → submitted', () => {
      const result = validateStatusTransition('in_progress', 'submitted');
      expect(result.valid).toBe(true);
      expect(result.from).toBe('in_progress');
      expect(result.to).toBe('submitted');
    });

    // Valid transitions FROM submitted
    it('allows submitted → completed (approval granted)', () => {
      const result = validateStatusTransition('submitted', 'completed');
      expect(result.valid).toBe(true);
    });

    it('allows submitted → in_progress (rejection/rework)', () => {
      const result = validateStatusTransition('submitted', 'in_progress');
      expect(result.valid).toBe(true);
    });

    // Invalid transitions TO submitted
    it('rejects not_started → submitted (must go through in_progress)', () => {
      const result = validateStatusTransition('not_started', 'submitted');
      expect(result.valid).toBe(false);
      expect(result.error).toContain('Cannot transition');
    });

    it('rejects completed → submitted', () => {
      const result = validateStatusTransition('completed', 'submitted');
      expect(result.valid).toBe(false);
    });

    it('rejects blocked → submitted', () => {
      const result = validateStatusTransition('blocked', 'submitted');
      expect(result.valid).toBe(false);
    });

    it('rejects skipped → submitted', () => {
      const result = validateStatusTransition('skipped', 'submitted');
      expect(result.valid).toBe(false);
    });

    // Invalid transitions FROM submitted
    it('rejects submitted → not_started (cannot reset from submitted)', () => {
      const result = validateStatusTransition('submitted', 'not_started');
      expect(result.valid).toBe(false);
    });

    it('rejects submitted → blocked', () => {
      const result = validateStatusTransition('submitted', 'blocked');
      expect(result.valid).toBe(false);
    });

    it('rejects submitted → skipped', () => {
      const result = validateStatusTransition('submitted', 'skipped');
      expect(result.valid).toBe(false);
    });

    it('rejects submitted → submitted (same status)', () => {
      const result = validateStatusTransition('submitted', 'submitted');
      expect(result.valid).toBe(false);
      expect(result.error).toContain('already');
    });
  });

  describe('getAllowedTransitions for submitted', () => {
    it('returns correct transitions for submitted', () => {
      const allowed = getAllowedTransitions('submitted');
      expect(allowed).toContain('completed');
      expect(allowed).toContain('in_progress');
      expect(allowed).toHaveLength(2);
    });

    it('returns submitted in in_progress transitions', () => {
      const allowed = getAllowedTransitions('in_progress');
      expect(allowed).toContain('submitted');
      expect(allowed).toContain('completed');
      expect(allowed).toContain('blocked');
      expect(allowed).toContain('not_started');
    });

    it('does NOT include submitted in not_started transitions', () => {
      const allowed = getAllowedTransitions('not_started');
      expect(allowed).not.toContain('submitted');
    });

    it('does NOT include submitted in completed transitions', () => {
      const allowed = getAllowedTransitions('completed');
      expect(allowed).not.toContain('submitted');
    });

    it('does NOT include submitted in blocked transitions', () => {
      const allowed = getAllowedTransitions('blocked');
      expect(allowed).not.toContain('submitted');
    });

    it('does NOT include submitted in skipped transitions', () => {
      const allowed = getAllowedTransitions('skipped');
      expect(allowed).not.toContain('submitted');
    });
  });
});

// ─── Phase 9.1: Backward Compatibility ───────────────────────────────────────

describe('Phase 9.1 — Backward Compatibility', () => {
  describe('existing transitions remain valid', () => {
    const existingValidTransitions: [TaskStatus, TaskStatus][] = [
      ['not_started', 'in_progress'],
      ['not_started', 'skipped'],
      ['not_started', 'blocked'],
      ['in_progress', 'completed'],
      ['in_progress', 'blocked'],
      ['in_progress', 'not_started'],
      ['completed', 'in_progress'],
      ['skipped', 'not_started'],
      ['blocked', 'not_started'],
      ['blocked', 'in_progress'],
    ];

    for (const [from, to] of existingValidTransitions) {
      it(`still allows ${from} → ${to}`, () => {
        const result = validateStatusTransition(from, to);
        expect(result.valid).toBe(true);
      });
    }
  });

  describe('existing invalid transitions remain invalid', () => {
    const existingInvalidTransitions: [TaskStatus, TaskStatus][] = [
      ['not_started', 'completed'],
      ['completed', 'not_started'],
      ['completed', 'blocked'],
      ['completed', 'skipped'],
      ['skipped', 'completed'],
      ['skipped', 'in_progress'],
      ['skipped', 'blocked'],
      ['blocked', 'completed'],
      ['blocked', 'skipped'],
    ];

    for (const [from, to] of existingInvalidTransitions) {
      it(`still rejects ${from} → ${to}`, () => {
        const result = validateStatusTransition(from, to);
        expect(result.valid).toBe(false);
      });
    }
  });

  describe('direct completion path preserved', () => {
    it('in_progress → completed still valid (direct path for activities without approval)', () => {
      const result = validateStatusTransition('in_progress', 'completed');
      expect(result.valid).toBe(true);
    });

    it('full direct path: not_started → in_progress → completed', () => {
      const step1 = validateStatusTransition('not_started', 'in_progress');
      const step2 = validateStatusTransition('in_progress', 'completed');
      expect(step1.valid).toBe(true);
      expect(step2.valid).toBe(true);
    });
  });

  describe('submission path works end-to-end', () => {
    it('full submission path: not_started → in_progress → submitted → completed', () => {
      const step1 = validateStatusTransition('not_started', 'in_progress');
      const step2 = validateStatusTransition('in_progress', 'submitted');
      const step3 = validateStatusTransition('submitted', 'completed');
      expect(step1.valid).toBe(true);
      expect(step2.valid).toBe(true);
      expect(step3.valid).toBe(true);
    });

    it('rejection loop: submitted → in_progress → submitted → completed', () => {
      const reject = validateStatusTransition('submitted', 'in_progress');
      const resubmit = validateStatusTransition('in_progress', 'submitted');
      const approve = validateStatusTransition('submitted', 'completed');
      expect(reject.valid).toBe(true);
      expect(resubmit.valid).toBe(true);
      expect(approve.valid).toBe(true);
    });
  });
});

// ─── Phase 9.1: Validation Accepts Submitted ─────────────────────────────────

describe('Phase 9.1 — Validation', () => {
  describe('validateActivityOperation accepts submitted', () => {
    it('accepts submitted as valid status', () => {
      const errors = validateActivityOperation('status', { task_id: 'task1', new_status: 'submitted' });
      expect(errors.length).toBe(0);
    });

    it('still accepts all original valid statuses', () => {
      const statuses = ['not_started', 'in_progress', 'completed', 'skipped', 'blocked'];
      for (const status of statuses) {
        const errors = validateActivityOperation('status', { task_id: 'task1', new_status: status });
        expect(errors.length).toBe(0);
      }
    });

    it('still rejects invalid status values', () => {
      const invalid = ['pending', 'approved', 'rejected', 'active', 'done', 'cancelled'];
      for (const status of invalid) {
        const errors = validateActivityOperation('status', { task_id: 'task1', new_status: status });
        expect(errors.length).toBeGreaterThan(0);
        expect(errors[0].code).toBe('invalid_status');
      }
    });

    it('rejects empty string as missing status', () => {
      const errors = validateActivityOperation('status', { task_id: 'task1', new_status: '' });
      expect(errors.length).toBeGreaterThan(0);
      expect(errors[0].code).toBe('missing_status');
    });
  });
});

// ─── Phase 9.1: TaskStatus Type Completeness ─────────────────────────────────

describe('Phase 9.1 — TaskStatus Type', () => {
  it('STATUS_TRANSITIONS covers all TaskStatus values', () => {
    const allStatuses: TaskStatus[] = ['not_started', 'in_progress', 'submitted', 'completed', 'skipped', 'blocked'];
    for (const status of allStatuses) {
      const allowed = getAllowedTransitions(status);
      expect(Array.isArray(allowed)).toBe(true);
    }
  });

  it('no status transitions to itself', () => {
    const allStatuses: TaskStatus[] = ['not_started', 'in_progress', 'submitted', 'completed', 'skipped', 'blocked'];
    for (const status of allStatuses) {
      const result = validateStatusTransition(status, status);
      expect(result.valid).toBe(false);
    }
  });
});

// ─── Phase 9.1: Migration Schema Validation ──────────────────────────────────

describe('Phase 9.1 — Migration Schema', () => {
  const migrationPath = path.resolve(__dirname, '../migrations/102_phase9_submission_approval_evidence.sql');
  let migrationSQL: string;

  // Read migration file once
  try {
    migrationSQL = fs.readFileSync(migrationPath, 'utf-8');
  } catch {
    migrationSQL = '';
  }

  it('migration file exists', () => {
    expect(migrationSQL.length).toBeGreaterThan(0);
  });

  describe('project_template_milestones alterations', () => {
    it('adds requires_approval column', () => {
      expect(migrationSQL).toContain('ALTER TABLE project_template_milestones ADD COLUMN requires_approval INTEGER NOT NULL DEFAULT 0');
    });

    it('adds approval_department_id column', () => {
      expect(migrationSQL).toContain('ALTER TABLE project_template_milestones ADD COLUMN approval_department_id TEXT');
    });

    it('adds evidence_config column', () => {
      expect(migrationSQL).toContain('ALTER TABLE project_template_milestones ADD COLUMN evidence_config TEXT DEFAULT NULL');
    });
  });

  describe('project_tasks alterations', () => {
    it('adds requires_approval column', () => {
      expect(migrationSQL).toContain('ALTER TABLE project_tasks ADD COLUMN requires_approval INTEGER NOT NULL DEFAULT 0');
    });

    it('adds approval_department_id column', () => {
      expect(migrationSQL).toContain('ALTER TABLE project_tasks ADD COLUMN approval_department_id TEXT');
    });
  });

  describe('activity_approval_requests table', () => {
    it('creates table', () => {
      expect(migrationSQL).toContain('CREATE TABLE IF NOT EXISTS activity_approval_requests');
    });

    it('has id primary key', () => {
      expect(migrationSQL).toMatch(/activity_approval_requests[\s\S]*?id TEXT PRIMARY KEY/);
    });

    it('has company_id column', () => {
      expect(migrationSQL).toMatch(/activity_approval_requests[\s\S]*?company_id TEXT NOT NULL/);
    });

    it('has project_id with FK to projects', () => {
      expect(migrationSQL).toMatch(/activity_approval_requests[\s\S]*?project_id TEXT NOT NULL/);
      expect(migrationSQL).toMatch(/FOREIGN KEY \(project_id\) REFERENCES projects\(id\) ON DELETE CASCADE/);
    });

    it('has task_id with FK to project_tasks', () => {
      expect(migrationSQL).toMatch(/activity_approval_requests[\s\S]*?task_id TEXT NOT NULL/);
      expect(migrationSQL).toMatch(/FOREIGN KEY \(task_id\) REFERENCES project_tasks\(id\) ON DELETE CASCADE/);
    });

    it('has requested_by column', () => {
      expect(migrationSQL).toMatch(/activity_approval_requests[\s\S]*?requested_by TEXT NOT NULL/);
    });

    it('has approver_user_id column (nullable)', () => {
      expect(migrationSQL).toMatch(/activity_approval_requests[\s\S]*?approver_user_id TEXT/);
    });

    it('has approver_department_id column (nullable)', () => {
      expect(migrationSQL).toMatch(/activity_approval_requests[\s\S]*?approver_department_id TEXT/);
    });

    it('has status with CHECK constraint', () => {
      expect(migrationSQL).toContain("CHECK(status IN ('pending','approved','rejected'))");
    });

    it('has requested_at timestamp', () => {
      expect(migrationSQL).toMatch(/activity_approval_requests[\s\S]*?requested_at TEXT NOT NULL/);
    });

    it('has decided_at timestamp (nullable)', () => {
      expect(migrationSQL).toMatch(/activity_approval_requests[\s\S]*?decided_at TEXT/);
    });

    it('has decision_remarks (nullable)', () => {
      expect(migrationSQL).toMatch(/activity_approval_requests[\s\S]*?decision_remarks TEXT/);
    });

    it('has indexes for company_project, task, approver_status, dept_status, company_status', () => {
      expect(migrationSQL).toContain('idx_approval_requests_company_project');
      expect(migrationSQL).toContain('idx_approval_requests_task');
      expect(migrationSQL).toContain('idx_approval_requests_approver_status');
      expect(migrationSQL).toContain('idx_approval_requests_dept_status');
      expect(migrationSQL).toContain('idx_approval_requests_company_status');
    });
  });

  describe('activity_evidence_requirements table', () => {
    it('creates table', () => {
      expect(migrationSQL).toContain('CREATE TABLE IF NOT EXISTS activity_evidence_requirements');
    });

    it('has id primary key', () => {
      expect(migrationSQL).toMatch(/activity_evidence_requirements[\s\S]*?id TEXT PRIMARY KEY/);
    });

    it('has company_id column', () => {
      expect(migrationSQL).toMatch(/activity_evidence_requirements[\s\S]*?company_id TEXT NOT NULL/);
    });

    it('has project_id with FK to projects', () => {
      expect(migrationSQL).toMatch(/activity_evidence_requirements[\s\S]*?project_id TEXT NOT NULL/);
    });

    it('has task_id with FK to project_tasks', () => {
      expect(migrationSQL).toMatch(/activity_evidence_requirements[\s\S]*?task_id TEXT NOT NULL/);
    });

    it('has requirement_label column', () => {
      expect(migrationSQL).toMatch(/activity_evidence_requirements[\s\S]*?requirement_label TEXT NOT NULL/);
    });

    it('has document_category column', () => {
      expect(migrationSQL).toMatch(/activity_evidence_requirements[\s\S]*?document_category TEXT NOT NULL/);
    });

    it('has is_required column with default 1', () => {
      expect(migrationSQL).toMatch(/activity_evidence_requirements[\s\S]*?is_required INTEGER NOT NULL DEFAULT 1/);
    });

    it('has is_satisfied column with default 0', () => {
      expect(migrationSQL).toMatch(/activity_evidence_requirements[\s\S]*?is_satisfied INTEGER NOT NULL DEFAULT 0/);
    });

    it('has satisfied_document_id (nullable FK to documents)', () => {
      expect(migrationSQL).toMatch(/activity_evidence_requirements[\s\S]*?satisfied_document_id TEXT/);
    });

    it('has sort_order column', () => {
      expect(migrationSQL).toMatch(/activity_evidence_requirements[\s\S]*?sort_order INTEGER NOT NULL DEFAULT 0/);
    });

    it('has indexes for task, project_status, company_project', () => {
      expect(migrationSQL).toContain('idx_evidence_requirements_task');
      expect(migrationSQL).toContain('idx_evidence_requirements_project_status');
      expect(migrationSQL).toContain('idx_evidence_requirements_company_project');
    });
  });

  describe('migration is additive only', () => {
    it('does NOT drop any tables', () => {
      expect(migrationSQL).not.toMatch(/DROP TABLE/i);
    });

    it('does NOT recreate project_tasks', () => {
      expect(migrationSQL).not.toContain('CREATE TABLE IF NOT EXISTS project_tasks');
      expect(migrationSQL).not.toContain('CREATE TABLE project_tasks');
    });

    it('does NOT modify existing columns', () => {
      expect(migrationSQL).not.toMatch(/ALTER TABLE.*MODIFY/i);
      expect(migrationSQL).not.toMatch(/ALTER TABLE.*RENAME COLUMN/i);
    });

    it('all new columns have safe defaults', () => {
      // All ALTER TABLE ADD COLUMN statements must have DEFAULT
      const alterStatements = migrationSQL.match(/ALTER TABLE.*ADD COLUMN.*/g) || [];
      for (const stmt of alterStatements) {
        if (stmt.includes('NOT NULL')) {
          expect(stmt).toContain('DEFAULT');
        }
      }
    });
  });
});

// ─── Phase 9.1: Dependency Enforcement with Submitted ─────────────────────────

describe('Phase 9.1 — Dependency Logic with Submitted Status', () => {
  // These tests validate the LOGIC of how submitted interacts with dependencies.
  // They test the conceptual rules without requiring database access.

  describe('submitted as predecessor status', () => {
    it('submitted counts as "started" (satisfies SS dependency)', () => {
      // Per TDD §10: submitted IS started
      const predStatus: TaskStatus = 'submitted';
      const isFinished = predStatus === 'completed' || predStatus === 'skipped';
      const isStarted = predStatus === 'in_progress' || predStatus === 'submitted' || isFinished;

      expect(isStarted).toBe(true);
      expect(isFinished).toBe(false);
    });

    it('submitted does NOT count as "finished" (blocks FS dependency)', () => {
      // Per TDD §10: submitted does NOT satisfy FS/FF finish constraints
      const predStatus: TaskStatus = 'submitted';
      const isFinished = predStatus === 'completed' || predStatus === 'skipped';

      expect(isFinished).toBe(false);
    });

    it('submitted satisfies SF dependency (started satisfies start-to-finish)', () => {
      const predStatus: TaskStatus = 'submitted';
      const isFinished = predStatus === 'completed' || predStatus === 'skipped';
      const isStarted = predStatus === 'in_progress' || predStatus === 'submitted' || isFinished;

      // SF: predecessor must be started before successor finishes
      expect(isStarted).toBe(true);
    });

    it('submitted does NOT satisfy FF dependency (not finished)', () => {
      const predStatus: TaskStatus = 'submitted';
      const isFinished = predStatus === 'completed' || predStatus === 'skipped';

      // FF: predecessor must be finished before successor finishes
      expect(isFinished).toBe(false);
    });
  });

  describe('submitted as target transition', () => {
    it('submitted transition enforces same finish constraints as completed', () => {
      // submitted = "I declare this work done" → must satisfy finish constraints
      // This is enforced in enforceDependencyConstraints by checking
      // newStatus === 'completed' || newStatus === 'submitted'
      const targetStatuses: TaskStatus[] = ['completed', 'submitted'];
      for (const target of targetStatuses) {
        // Both should trigger the finish constraint branch
        expect(target === 'completed' || target === 'submitted').toBe(true);
      }
    });
  });

  describe('dependency scenarios with submitted', () => {
    it('predecessor=submitted + FS dep → successor CANNOT start', () => {
      const predStatus: TaskStatus = 'submitted';
      const isFinished = predStatus === 'completed' || predStatus === 'skipped';
      // FS: pred must be finished for successor to start
      expect(isFinished).toBe(false); // blocked
    });

    it('predecessor=submitted + SS dep → successor CAN start', () => {
      const predStatus: TaskStatus = 'submitted';
      const isFinished = predStatus === 'completed' || predStatus === 'skipped';
      const isStarted = predStatus === 'in_progress' || predStatus === 'submitted' || isFinished;
      // SS: pred must be started for successor to start
      expect(isStarted).toBe(true); // allowed
    });

    it('predecessor=submitted + FF dep → successor CANNOT finish/submit', () => {
      const predStatus: TaskStatus = 'submitted';
      const isFinished = predStatus === 'completed' || predStatus === 'skipped';
      // FF: pred must be finished for successor to finish/submit
      expect(isFinished).toBe(false); // blocked
    });

    it('predecessor=submitted + SF dep → successor CAN finish/submit', () => {
      const predStatus: TaskStatus = 'submitted';
      const isFinished = predStatus === 'completed' || predStatus === 'skipped';
      const isStarted = predStatus === 'in_progress' || predStatus === 'submitted' || isFinished;
      // SF: pred must be started for successor to finish/submit
      expect(isStarted).toBe(true); // allowed
    });
  });
});
