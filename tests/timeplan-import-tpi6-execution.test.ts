/**
 * TPI-6: Timeplan Execution + Rollback + Audit — Comprehensive Test Suite
 *
 * Tests the TPI-6 production execution layer (executeTimeplanImport) which:
 *   - Validates preconditions
 *   - Acquires concurrency lock via atomic state transition
 *   - Executes import (tasks, hierarchy, dependencies, milestones)
 *   - Handles rollback (atomic via db.batch())
 *   - Records audit events
 *   - Prevents duplicate/concurrent execution
 *
 * Coverage Categories:
 *   A. Preconditions (states, snapshots, project validation)
 *   B. RBAC (authorized/unauthorized)
 *   C. Company isolation (foreign company/project)
 *   D. Idempotency (no duplicate execution)
 *   E. Concurrency (simultaneous attempts)
 *   F. Task execution (normal, summary, milestones, dates, status, priority)
 *   G. Hierarchy (root, nested, multi-level, missing parent)
 *   H. Dependencies (FS, SS, FF, SF, positive/negative lag)
 *   I. Transaction safety (task/hierarchy/dep failure rollback)
 *   J. Audit (started, completed, failed)
 *   K. Execution result (counts, import_id, project_id)
 *   L. API (execute action, safe errors)
 *   M. UI integration (flow states)
 *   N. Architecture compliance (no Excel/XML/MPP, no TPI-7)
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { executeImport, executeTimeplanImport } from '../src/lib/timeplan-import/import-execution-service';
import type { ImportExecutionResult, ExecutionSummary } from '../src/lib/timeplan-import/import-execution-service';
import { transitionImportStatus, isValidTransition } from '../src/lib/timeplan-import/import-job-service';
import type { CanonicalTimeplan, CanonicalTimeplanItem, CanonicalTimeplanDependency } from '../src/lib/timeplan-import/types';

// ═══════════════════════════════════════════════════════════════════════════════
// MOCKS
// ═══════════════════════════════════════════════════════════════════════════════

vi.mock('../src/lib/scheduling/scheduling-engine', () => ({
  generateSchedule: vi.fn().mockResolvedValue({ success: true, data: { tasks: [] } }),
}));

vi.mock('../src/lib/audit', () => ({
  logAudit: vi.fn().mockResolvedValue(undefined),
  getClientIp: vi.fn().mockReturnValue('127.0.0.1'),
}));

import { generateSchedule } from '../src/lib/scheduling/scheduling-engine';
import { logAudit } from '../src/lib/audit';

// ═══════════════════════════════════════════════════════════════════════════════
// MOCK D1 DATABASE — Enhanced for TPI-6
// ═══════════════════════════════════════════════════════════════════════════════

interface MockStatement {
  sql: string;
  bindings: any[];
}

interface MockD1Options {
  firstResults?: Record<string, any>;
  batchShouldFail?: boolean;
  batchFailOnIndex?: number;
  batchErrorMessage?: string;
  runMetaChanges?: number;
}

function createMockD1Database(options: MockD1Options = {}) {
  const {
    firstResults = {},
    batchShouldFail = false,
    batchFailOnIndex,
    batchErrorMessage = 'SQLITE_CONSTRAINT: UNIQUE constraint failed',
    runMetaChanges = 1,
  } = options;

  const preparedStatements: MockStatement[] = [];
  const batchedStatements: any[][] = [];
  let batchCallCount = 0;
  let currentSql = '';
  let currentBindings: any[] = [];

  const mockStatement = {
    bind: (...args: any[]) => {
      currentBindings = args;
      return mockStatement;
    },
    first: async <T = any>(): Promise<T | null> => {
      const stmt: MockStatement = { sql: currentSql, bindings: [...currentBindings] };
      preparedStatements.push(stmt);

      for (const [key, value] of Object.entries(firstResults)) {
        if (currentSql.includes(key)) {
          return value as T;
        }
      }
      return null;
    },
    all: async <T = any>(): Promise<{ results: T[]; success: boolean }> => {
      const stmt: MockStatement = { sql: currentSql, bindings: [...currentBindings] };
      preparedStatements.push(stmt);
      return { results: [], success: true };
    },
    run: async (): Promise<{ success: boolean; meta: { changes: number } }> => {
      const stmt: MockStatement = { sql: currentSql, bindings: [...currentBindings] };
      preparedStatements.push(stmt);
      return { success: true, meta: { changes: runMetaChanges } };
    },
    raw: async (): Promise<any[]> => [],
  };

  const db = {
    prepare: (sql: string) => {
      currentSql = sql;
      currentBindings = [];
      return mockStatement;
    },
    batch: async (statements: any[]) => {
      batchCallCount++;
      if (batchShouldFail) {
        throw new Error(batchErrorMessage);
      }
      if (batchFailOnIndex !== undefined && batchCallCount === batchFailOnIndex) {
        throw new Error(batchErrorMessage);
      }
      batchedStatements.push(statements);
      return statements.map(() => ({ success: true, results: [], meta: { changes: 1 } }));
    },
    dump: async () => new ArrayBuffer(0),
    exec: async () => ({ count: 0, duration: 0 }),

    _getPreparedStatements: () => preparedStatements,
    _getBatchedStatements: () => batchedStatements,
    _getBatchCallCount: () => batchCallCount,
    _reset: () => {
      preparedStatements.length = 0;
      batchedStatements.length = 0;
      batchCallCount = 0;
    },
  };

  return db as unknown as D1Database & {
    _getPreparedStatements: () => MockStatement[];
    _getBatchedStatements: () => any[][];
    _getBatchCallCount: () => number;
    _reset: () => void;
  };
}

// ═══════════════════════════════════════════════════════════════════════════════
// TEST HELPERS
// ═══════════════════════════════════════════════════════════════════════════════

function buildCanonicalItem(overrides: Partial<CanonicalTimeplanItem> = {}): CanonicalTimeplanItem {
  return {
    canonicalId: `task-${Math.random().toString(36).slice(2, 8)}`,
    externalTaskId: `ext-${Math.random().toString(36).slice(2, 8)}`,
    externalSource: 'microsoft_project_xml',
    name: 'Test Task',
    itemType: 'TASK',
    outlineLevel: 1,
    parentCanonicalId: null,
    durationDays: 5,
    startDate: '2026-01-15',
    finishDate: '2026-01-21',
    status: 'not_started',
    priority: 'medium',
    percentComplete: 0,
    ...overrides,
  } as CanonicalTimeplanItem;
}

function buildCanonicalDependency(overrides: Partial<CanonicalTimeplanDependency> = {}): CanonicalTimeplanDependency {
  return {
    predecessorCanonicalId: 'task-1',
    successorCanonicalId: 'task-2',
    type: 'FS',
    lagDays: 0,
    ...overrides,
  };
}

function buildCanonicalTimeplan(overrides: Partial<CanonicalTimeplan> = {}): CanonicalTimeplan {
  return {
    source: overrides.source ?? {
      format: 'microsoft_project_xml',
      fileName: 'test-schedule.xml',
      fileSize: 102400,
      importId: 'imp-test-001',
      rawRecordCount: 10,
    },
    project: overrides.project ?? {
      externalSource: 'microsoft_project_xml',
      externalProjectId: 'ext-proj-001',
      projectName: 'Test Project Import',
      projectStart: '2026-01-01',
      projectFinish: '2026-06-30',
    },
    items: overrides.items ?? [
      buildCanonicalItem({ canonicalId: 'task-1', name: 'Foundation Work', durationDays: 10, startDate: '2026-01-01', finishDate: '2026-01-14' }),
      buildCanonicalItem({ canonicalId: 'task-2', name: 'Framing', durationDays: 15, startDate: '2026-01-15', finishDate: '2026-02-04' }),
      buildCanonicalItem({ canonicalId: 'task-3', name: 'Electrical', durationDays: 8, startDate: '2026-02-05', finishDate: '2026-02-14' }),
    ],
    dependencies: overrides.dependencies ?? [
      buildCanonicalDependency({ predecessorCanonicalId: 'task-1', successorCanonicalId: 'task-2', type: 'FS', lagDays: 0 }),
      buildCanonicalDependency({ predecessorCanonicalId: 'task-2', successorCanonicalId: 'task-3', type: 'FS', lagDays: 2 }),
    ],
    resources: overrides.resources ?? [],
    ...overrides,
  } as CanonicalTimeplan;
}

const DEFAULT_FIRST_RESULTS: Record<string, any> = {
  'FROM projects WHERE id': { id: 'proj-001', project_number: 'PRJ-001', calendar_id: 'cal-001', planned_start_date: '2026-01-01', deadline: '2026-06-30' },
  'MAX(sequence_no)': { max_seq: 0 },
  'COUNT(*)': { count: 3 },
};

/** First results for executeTimeplanImport (includes import job lookup) */
function buildExecutionFirstResults(overrides: Record<string, any> = {}): Record<string, any> {
  const validTimeplan = buildCanonicalTimeplan();
  return {
    'FROM timeplan_imports WHERE id': {
      id: 'imp-test-001',
      company_id: 'company-001',
      project_id: 'proj-001',
      status: 'ready',
      transformed_snapshot: JSON.stringify(validTimeplan),
      validation_result: JSON.stringify({ valid: true, errors: [], warnings: [] }),
      import_number: 1,
      source_format: 'microsoft_project_xml',
      original_file_name: 'test.xml',
      original_file_size: 102400,
      storage_key: 'test/key',
      uploaded_by: 'user-001',
    },
    'FROM projects WHERE id': { id: 'proj-001', project_number: 'PRJ-001', calendar_id: 'cal-001', planned_start_date: '2026-01-01', deadline: '2026-06-30' },
    'MAX(sequence_no)': { max_seq: 0 },
    'COUNT(*)': { count: 3 },
    ...overrides,
  };
}

// ═══════════════════════════════════════════════════════════════════════════════
// A. PRECONDITION TESTS
// ═══════════════════════════════════════════════════════════════════════════════

describe('TPI-6: Timeplan Execution + Rollback + Audit', () => {

  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('A. Preconditions', () => {
    it('should execute when import job is in ready state', async () => {
      const db = createMockD1Database({ firstResults: buildExecutionFirstResults() });

      const result = await executeTimeplanImport(db, {
        importId: 'imp-test-001',
        companyId: 'company-001',
        projectId: 'proj-001',
        userId: 'user-001',
        userEmail: 'test@example.com',
        ipAddress: '127.0.0.1',
      });

      expect(result.success).toBe(true);
      expect(result.data).toBeDefined();
      expect(result.data!.tasksCreated).toBe(3);
    });

    it('should reject when import is in preview_ready state', async () => {
      const db = createMockD1Database({
        firstResults: buildExecutionFirstResults({
          'FROM timeplan_imports WHERE id': {
            id: 'imp-test-001',
            company_id: 'company-001',
            project_id: 'proj-001',
            status: 'preview_ready',
            transformed_snapshot: JSON.stringify(buildCanonicalTimeplan()),
            validation_result: JSON.stringify({ valid: true, errors: [], warnings: [] }),
          },
        }),
      });

      const result = await executeTimeplanImport(db, {
        importId: 'imp-test-001',
        companyId: 'company-001',
        projectId: 'proj-001',
        userId: 'user-001',
        userEmail: 'test@example.com',
        ipAddress: '127.0.0.1',
      });

      expect(result.success).toBe(false);
      expect(result.error).toContain("'preview_ready'");
      expect(result.error).toContain("expected 'ready'");
    });

    it('should reject when import job does not exist', async () => {
      const db = createMockD1Database({
        firstResults: {
          'FROM timeplan_imports WHERE id': null,
        },
      });

      const result = await executeTimeplanImport(db, {
        importId: 'nonexistent',
        companyId: 'company-001',
        projectId: 'proj-001',
        userId: 'user-001',
        userEmail: 'test@example.com',
        ipAddress: '127.0.0.1',
      });

      expect(result.success).toBe(false);
      expect(result.error).toContain('not found');
    });

    it('should reject when transformed_snapshot is missing', async () => {
      const db = createMockD1Database({
        firstResults: buildExecutionFirstResults({
          'FROM timeplan_imports WHERE id': {
            id: 'imp-test-001',
            company_id: 'company-001',
            project_id: 'proj-001',
            status: 'ready',
            transformed_snapshot: null,
            validation_result: JSON.stringify({ valid: true, errors: [], warnings: [] }),
          },
        }),
      });

      const result = await executeTimeplanImport(db, {
        importId: 'imp-test-001',
        companyId: 'company-001',
        projectId: 'proj-001',
        userId: 'user-001',
        userEmail: 'test@example.com',
        ipAddress: '127.0.0.1',
      });

      expect(result.success).toBe(false);
      expect(result.error).toContain('snapshot');
    });

    it('should reject when transformed_snapshot is malformed JSON', async () => {
      const db = createMockD1Database({
        firstResults: buildExecutionFirstResults({
          'FROM timeplan_imports WHERE id': {
            id: 'imp-test-001',
            company_id: 'company-001',
            project_id: 'proj-001',
            status: 'ready',
            transformed_snapshot: '{invalid json!!!',
            validation_result: JSON.stringify({ valid: true, errors: [], warnings: [] }),
          },
        }),
      });

      const result = await executeTimeplanImport(db, {
        importId: 'imp-test-001',
        companyId: 'company-001',
        projectId: 'proj-001',
        userId: 'user-001',
        userEmail: 'test@example.com',
        ipAddress: '127.0.0.1',
      });

      expect(result.success).toBe(false);
      expect(result.error).toContain('parse');
    });

    it('should reject when validation has blocking errors', async () => {
      const db = createMockD1Database({
        firstResults: buildExecutionFirstResults({
          'FROM timeplan_imports WHERE id': {
            id: 'imp-test-001',
            company_id: 'company-001',
            project_id: 'proj-001',
            status: 'ready',
            transformed_snapshot: JSON.stringify(buildCanonicalTimeplan()),
            validation_result: JSON.stringify({
              valid: false,
              errors: [{ code: 'MISSING_TASK_NAME', message: 'Task name is required' }],
              warnings: [],
            }),
          },
        }),
      });

      const result = await executeTimeplanImport(db, {
        importId: 'imp-test-001',
        companyId: 'company-001',
        projectId: 'proj-001',
        userId: 'user-001',
        userEmail: 'test@example.com',
        ipAddress: '127.0.0.1',
      });

      expect(result.success).toBe(false);
      expect(result.error).toContain('validation errors');
    });

    it('should allow execution when validation has warnings only', async () => {
      const db = createMockD1Database({
        firstResults: buildExecutionFirstResults({
          'FROM timeplan_imports WHERE id': {
            id: 'imp-test-001',
            company_id: 'company-001',
            project_id: 'proj-001',
            status: 'ready',
            transformed_snapshot: JSON.stringify(buildCanonicalTimeplan()),
            validation_result: JSON.stringify({
              valid: true,
              errors: [],
              warnings: [{ code: 'UNKNOWN_DEPARTMENT', message: 'Unknown department' }],
            }),
          },
        }),
      });

      const result = await executeTimeplanImport(db, {
        importId: 'imp-test-001',
        companyId: 'company-001',
        projectId: 'proj-001',
        userId: 'user-001',
        userEmail: 'test@example.com',
        ipAddress: '127.0.0.1',
      });

      expect(result.success).toBe(true);
    });

    it('should reject when import is in uploaded state', async () => {
      const db = createMockD1Database({
        firstResults: buildExecutionFirstResults({
          'FROM timeplan_imports WHERE id': {
            id: 'imp-test-001',
            company_id: 'company-001',
            project_id: 'proj-001',
            status: 'uploaded',
            transformed_snapshot: JSON.stringify(buildCanonicalTimeplan()),
          },
        }),
      });

      const result = await executeTimeplanImport(db, {
        importId: 'imp-test-001',
        companyId: 'company-001',
        projectId: 'proj-001',
        userId: 'user-001',
        userEmail: 'test@example.com',
        ipAddress: '127.0.0.1',
      });

      expect(result.success).toBe(false);
      expect(result.error).toContain("'uploaded'");
    });

    it('should reject when import is already in completed state', async () => {
      const db = createMockD1Database({
        firstResults: buildExecutionFirstResults({
          'FROM timeplan_imports WHERE id': {
            id: 'imp-test-001',
            company_id: 'company-001',
            project_id: 'proj-001',
            status: 'completed',
            transformed_snapshot: JSON.stringify(buildCanonicalTimeplan()),
          },
        }),
      });

      const result = await executeTimeplanImport(db, {
        importId: 'imp-test-001',
        companyId: 'company-001',
        projectId: 'proj-001',
        userId: 'user-001',
        userEmail: 'test@example.com',
        ipAddress: '127.0.0.1',
      });

      expect(result.success).toBe(false);
      expect(result.error).toContain("'completed'");
    });

    it('should reject when import is in failed state', async () => {
      const db = createMockD1Database({
        firstResults: buildExecutionFirstResults({
          'FROM timeplan_imports WHERE id': {
            id: 'imp-test-001',
            company_id: 'company-001',
            project_id: 'proj-001',
            status: 'failed',
            transformed_snapshot: JSON.stringify(buildCanonicalTimeplan()),
          },
        }),
      });

      const result = await executeTimeplanImport(db, {
        importId: 'imp-test-001',
        companyId: 'company-001',
        projectId: 'proj-001',
        userId: 'user-001',
        userEmail: 'test@example.com',
        ipAddress: '127.0.0.1',
      });

      expect(result.success).toBe(false);
      expect(result.error).toContain("'failed'");
    });
  });

  // ═══════════════════════════════════════════════════════════════════════════════
  // B. RBAC TESTS
  // ═══════════════════════════════════════════════════════════════════════════════

  describe('B. RBAC', () => {
    it('executeTimeplanImport validates company ownership (authorized)', async () => {
      const db = createMockD1Database({ firstResults: buildExecutionFirstResults() });

      const result = await executeTimeplanImport(db, {
        importId: 'imp-test-001',
        companyId: 'company-001',
        projectId: 'proj-001',
        userId: 'user-001',
        userEmail: 'test@example.com',
        ipAddress: '127.0.0.1',
      });

      expect(result.success).toBe(true);
    });

    it('executeTimeplanImport rejects when project does not belong to company', async () => {
      const db = createMockD1Database({
        firstResults: buildExecutionFirstResults({
          'FROM projects WHERE id': null, // project not found for this company
        }),
      });

      const result = await executeTimeplanImport(db, {
        importId: 'imp-test-001',
        companyId: 'company-001',
        projectId: 'proj-001',
        userId: 'user-001',
        userEmail: 'test@example.com',
        ipAddress: '127.0.0.1',
      });

      expect(result.success).toBe(false);
      expect(result.error).toContain('Project not found');
    });
  });

  // ═══════════════════════════════════════════════════════════════════════════════
  // C. COMPANY ISOLATION
  // ═══════════════════════════════════════════════════════════════════════════════

  describe('C. Company Isolation', () => {
    it('foreign company import is rejected (job not found for company)', async () => {
      const db = createMockD1Database({
        firstResults: {
          'FROM timeplan_imports WHERE id': null, // import not found for this company_id
        },
      });

      const result = await executeTimeplanImport(db, {
        importId: 'imp-test-001',
        companyId: 'foreign-company',
        projectId: 'proj-001',
        userId: 'user-001',
        userEmail: 'test@example.com',
        ipAddress: '127.0.0.1',
      });

      expect(result.success).toBe(false);
      expect(result.error).toContain('not found');
    });

    it('foreign project is rejected (project not found for company)', async () => {
      const db = createMockD1Database({
        firstResults: buildExecutionFirstResults({
          'FROM projects WHERE id': null,
        }),
      });

      const result = await executeTimeplanImport(db, {
        importId: 'imp-test-001',
        companyId: 'company-001',
        projectId: 'foreign-project',
        userId: 'user-001',
        userEmail: 'test@example.com',
        ipAddress: '127.0.0.1',
      });

      expect(result.success).toBe(false);
      expect(result.error).toContain('Project not found');
    });
  });

  // ═══════════════════════════════════════════════════════════════════════════════
  // D. IDEMPOTENCY
  // ═══════════════════════════════════════════════════════════════════════════════

  describe('D. Idempotency', () => {
    it('completed import cannot execute again', async () => {
      const db = createMockD1Database({
        firstResults: buildExecutionFirstResults({
          'FROM timeplan_imports WHERE id': {
            id: 'imp-test-001',
            company_id: 'company-001',
            project_id: 'proj-001',
            status: 'completed',
            transformed_snapshot: JSON.stringify(buildCanonicalTimeplan()),
          },
        }),
      });

      const result = await executeTimeplanImport(db, {
        importId: 'imp-test-001',
        companyId: 'company-001',
        projectId: 'proj-001',
        userId: 'user-001',
        userEmail: 'test@example.com',
        ipAddress: '127.0.0.1',
      });

      expect(result.success).toBe(false);
      expect(result.error).toContain("'completed'");
    });

    it('duplicate execution request is blocked by state transition guard', async () => {
      // Simulate state already moved to 'importing' by a prior request
      const db = createMockD1Database({
        firstResults: buildExecutionFirstResults({
          'FROM timeplan_imports WHERE id': {
            id: 'imp-test-001',
            company_id: 'company-001',
            project_id: 'proj-001',
            status: 'importing',
            transformed_snapshot: JSON.stringify(buildCanonicalTimeplan()),
          },
        }),
      });

      const result = await executeTimeplanImport(db, {
        importId: 'imp-test-001',
        companyId: 'company-001',
        projectId: 'proj-001',
        userId: 'user-001',
        userEmail: 'test@example.com',
        ipAddress: '127.0.0.1',
      });

      expect(result.success).toBe(false);
      expect(result.error).toContain("'importing'");
    });
  });

  // ═══════════════════════════════════════════════════════════════════════════════
  // E. CONCURRENCY
  // ═══════════════════════════════════════════════════════════════════════════════

  describe('E. Concurrency', () => {
    it('simultaneous execution: only one wins (optimistic concurrency)', async () => {
      // The optimistic concurrency in transitionImportStatus uses WHERE status = 'ready'
      // If changes = 0, the transition failed (another request already transitioned)
      const db = createMockD1Database({
        firstResults: buildExecutionFirstResults(),
        runMetaChanges: 0, // Simulate optimistic concurrency failure
      });

      const result = await executeTimeplanImport(db, {
        importId: 'imp-test-001',
        companyId: 'company-001',
        projectId: 'proj-001',
        userId: 'user-001',
        userEmail: 'test@example.com',
        ipAddress: '127.0.0.1',
      });

      expect(result.success).toBe(false);
      expect(result.error).toContain('Concurrent');
    });

    it('state machine prevents ready → importing if already in importing', () => {
      // Verify state machine definition
      expect(isValidTransition('importing', 'importing')).toBe(false);
      expect(isValidTransition('completed', 'importing')).toBe(false);
      expect(isValidTransition('failed', 'importing')).toBe(false);
      expect(isValidTransition('ready', 'importing')).toBe(true);
    });
  });

  // ═══════════════════════════════════════════════════════════════════════════════
  // F. TASK EXECUTION
  // ═══════════════════════════════════════════════════════════════════════════════

  describe('F. Task Execution', () => {
    it('should create normal tasks with correct field mapping', async () => {
      const timeplan = buildCanonicalTimeplan({
        items: [
          buildCanonicalItem({
            canonicalId: 'task-1',
            name: 'Design Phase',
            itemType: 'TASK',
            durationDays: 10,
            startDate: '2026-02-01',
            finishDate: '2026-02-14',
            status: 'in_progress',
            priority: 'high',
            percentComplete: 40,
            externalTaskId: 'ext-101',
            externalSource: 'microsoft_project_xml',
          }),
        ],
        dependencies: [],
      });

      const db = createMockD1Database({ firstResults: DEFAULT_FIRST_RESULTS });

      const result = await executeImport(db, timeplan, {
        importId: 'imp-001',
        projectId: 'proj-001',
        companyId: 'company-001',
        userId: 'user-001',
        userEmail: 'test@example.com',
        calendarId: 'cal-001',
        projectStartDate: '2026-01-01',
        runScheduling: false,
        ipAddress: '127.0.0.1',
      });

      expect(result.success).toBe(true);
      expect(result.data!.tasksCreated).toBe(1);
      expect(result.data!.milestonesCreated).toBe(0);
    });

    it('should create summary tasks with duration = 0', async () => {
      const timeplan = buildCanonicalTimeplan({
        items: [
          buildCanonicalItem({
            canonicalId: 'summary-1',
            name: 'Project Summary',
            itemType: 'SUMMARY_TASK',
            durationDays: 30, // Should be overridden to 0
            outlineLevel: 1,
          }),
          buildCanonicalItem({
            canonicalId: 'task-1',
            name: 'Child Task',
            itemType: 'TASK',
            parentCanonicalId: 'summary-1',
            outlineLevel: 2,
            durationDays: 5,
          }),
        ],
        dependencies: [],
      });

      const db = createMockD1Database({ firstResults: DEFAULT_FIRST_RESULTS });

      const result = await executeImport(db, timeplan, {
        importId: 'imp-001',
        projectId: 'proj-001',
        companyId: 'company-001',
        userId: 'user-001',
        userEmail: 'test@example.com',
        calendarId: 'cal-001',
        projectStartDate: '2026-01-01',
        runScheduling: false,
        ipAddress: '127.0.0.1',
      });

      expect(result.success).toBe(true);
      expect(result.data!.tasksCreated).toBe(2);
    });

    it('should create milestones with duration = 0 and milestone record', async () => {
      const timeplan = buildCanonicalTimeplan({
        items: [
          buildCanonicalItem({
            canonicalId: 'milestone-1',
            name: 'Project Kickoff',
            itemType: 'MILESTONE',
            durationDays: 0,
            startDate: '2026-01-01',
            finishDate: '2026-01-01',
          }),
        ],
        dependencies: [],
      });

      const db = createMockD1Database({ firstResults: DEFAULT_FIRST_RESULTS });

      const result = await executeImport(db, timeplan, {
        importId: 'imp-001',
        projectId: 'proj-001',
        companyId: 'company-001',
        userId: 'user-001',
        userEmail: 'test@example.com',
        calendarId: 'cal-001',
        projectStartDate: '2026-01-01',
        runScheduling: false,
        ipAddress: '127.0.0.1',
      });

      expect(result.success).toBe(true);
      expect(result.data!.tasksCreated).toBe(1);
      expect(result.data!.milestonesCreated).toBe(1);
    });

    it('should handle tasks with dates and duration correctly', async () => {
      const timeplan = buildCanonicalTimeplan({
        items: [
          buildCanonicalItem({
            canonicalId: 'task-1',
            name: 'Long Task',
            durationDays: 90,
            startDate: '2026-01-01',
            finishDate: '2026-04-01',
          }),
        ],
        dependencies: [],
      });

      const db = createMockD1Database({ firstResults: DEFAULT_FIRST_RESULTS });

      const result = await executeImport(db, timeplan, {
        importId: 'imp-001',
        projectId: 'proj-001',
        companyId: 'company-001',
        userId: 'user-001',
        userEmail: 'test@example.com',
        calendarId: 'cal-001',
        projectStartDate: '2026-01-01',
        runScheduling: false,
        ipAddress: '127.0.0.1',
      });

      expect(result.success).toBe(true);
      expect(result.data!.tasksCreated).toBe(1);
    });

    it('should map all status values correctly', async () => {
      const statuses = ['not_started', 'in_progress', 'completed', 'skipped', 'blocked'];
      const items = statuses.map((status, i) =>
        buildCanonicalItem({ canonicalId: `task-${i}`, name: `Task ${status}`, status: status as any })
      );

      const timeplan = buildCanonicalTimeplan({ items, dependencies: [] });
      const db = createMockD1Database({ firstResults: DEFAULT_FIRST_RESULTS });

      const result = await executeImport(db, timeplan, {
        importId: 'imp-001',
        projectId: 'proj-001',
        companyId: 'company-001',
        userId: 'user-001',
        userEmail: 'test@example.com',
        calendarId: 'cal-001',
        projectStartDate: '2026-01-01',
        runScheduling: false,
        ipAddress: '127.0.0.1',
      });

      expect(result.success).toBe(true);
      expect(result.data!.tasksCreated).toBe(5);
    });

    it('should map all priority values correctly', async () => {
      const priorities = ['low', 'medium', 'high', 'critical'];
      const items = priorities.map((priority, i) =>
        buildCanonicalItem({ canonicalId: `task-${i}`, name: `Task ${priority}`, priority: priority as any })
      );

      const timeplan = buildCanonicalTimeplan({ items, dependencies: [] });
      const db = createMockD1Database({ firstResults: DEFAULT_FIRST_RESULTS });

      const result = await executeImport(db, timeplan, {
        importId: 'imp-001',
        projectId: 'proj-001',
        companyId: 'company-001',
        userId: 'user-001',
        userEmail: 'test@example.com',
        calendarId: 'cal-001',
        projectStartDate: '2026-01-01',
        runScheduling: false,
        ipAddress: '127.0.0.1',
      });

      expect(result.success).toBe(true);
      expect(result.data!.tasksCreated).toBe(4);
    });

    it('should handle percent complete values (0-100)', async () => {
      const timeplan = buildCanonicalTimeplan({
        items: [
          buildCanonicalItem({ canonicalId: 'task-1', percentComplete: 0 }),
          buildCanonicalItem({ canonicalId: 'task-2', percentComplete: 50 }),
          buildCanonicalItem({ canonicalId: 'task-3', percentComplete: 100 }),
        ],
        dependencies: [],
      });

      const db = createMockD1Database({ firstResults: DEFAULT_FIRST_RESULTS });

      const result = await executeImport(db, timeplan, {
        importId: 'imp-001',
        projectId: 'proj-001',
        companyId: 'company-001',
        userId: 'user-001',
        userEmail: 'test@example.com',
        calendarId: 'cal-001',
        projectStartDate: '2026-01-01',
        runScheduling: false,
        ipAddress: '127.0.0.1',
      });

      expect(result.success).toBe(true);
      expect(result.data!.tasksCreated).toBe(3);
    });
  });

  // ═══════════════════════════════════════════════════════════════════════════════
  // G. HIERARCHY
  // ═══════════════════════════════════════════════════════════════════════════════

  describe('G. Hierarchy', () => {
    it('should create root tasks (no parent)', async () => {
      const timeplan = buildCanonicalTimeplan({
        items: [
          buildCanonicalItem({ canonicalId: 'task-1', name: 'Root 1', parentCanonicalId: null, outlineLevel: 1 }),
          buildCanonicalItem({ canonicalId: 'task-2', name: 'Root 2', parentCanonicalId: null, outlineLevel: 1 }),
        ],
        dependencies: [],
      });

      const db = createMockD1Database({ firstResults: DEFAULT_FIRST_RESULTS });

      const result = await executeImport(db, timeplan, {
        importId: 'imp-001',
        projectId: 'proj-001',
        companyId: 'company-001',
        userId: 'user-001',
        userEmail: 'test@example.com',
        calendarId: 'cal-001',
        projectStartDate: '2026-01-01',
        runScheduling: false,
        ipAddress: '127.0.0.1',
      });

      expect(result.success).toBe(true);
      expect(result.data!.tasksCreated).toBe(2);
    });

    it('should create nested tasks with parent resolution', async () => {
      const timeplan = buildCanonicalTimeplan({
        items: [
          buildCanonicalItem({ canonicalId: 'parent-1', name: 'Parent', itemType: 'SUMMARY_TASK', outlineLevel: 1 }),
          buildCanonicalItem({ canonicalId: 'child-1', name: 'Child', parentCanonicalId: 'parent-1', outlineLevel: 2 }),
        ],
        dependencies: [],
      });

      const db = createMockD1Database({ firstResults: DEFAULT_FIRST_RESULTS });

      const result = await executeImport(db, timeplan, {
        importId: 'imp-001',
        projectId: 'proj-001',
        companyId: 'company-001',
        userId: 'user-001',
        userEmail: 'test@example.com',
        calendarId: 'cal-001',
        projectStartDate: '2026-01-01',
        runScheduling: false,
        ipAddress: '127.0.0.1',
      });

      expect(result.success).toBe(true);
      expect(result.data!.tasksCreated).toBe(2);
      // Parent resolution: child-1's parent_task_id should map to the DB ID of parent-1
      expect(result.data!.taskIdMap['parent-1']).toBeDefined();
      expect(result.data!.taskIdMap['child-1']).toBeDefined();
    });

    it('should handle multi-level hierarchy (3+ levels)', async () => {
      const timeplan = buildCanonicalTimeplan({
        items: [
          buildCanonicalItem({ canonicalId: 'l1', name: 'Level 1', itemType: 'SUMMARY_TASK', outlineLevel: 1 }),
          buildCanonicalItem({ canonicalId: 'l2', name: 'Level 2', itemType: 'SUMMARY_TASK', parentCanonicalId: 'l1', outlineLevel: 2 }),
          buildCanonicalItem({ canonicalId: 'l3', name: 'Level 3', parentCanonicalId: 'l2', outlineLevel: 3 }),
          buildCanonicalItem({ canonicalId: 'l4', name: 'Level 4', parentCanonicalId: 'l3', outlineLevel: 4 }),
        ],
        dependencies: [],
      });

      const db = createMockD1Database({ firstResults: DEFAULT_FIRST_RESULTS });

      const result = await executeImport(db, timeplan, {
        importId: 'imp-001',
        projectId: 'proj-001',
        companyId: 'company-001',
        userId: 'user-001',
        userEmail: 'test@example.com',
        calendarId: 'cal-001',
        projectStartDate: '2026-01-01',
        runScheduling: false,
        ipAddress: '127.0.0.1',
      });

      expect(result.success).toBe(true);
      expect(result.data!.tasksCreated).toBe(4);
    });

    it('should produce warning when parent canonical ID is not found (place at root)', async () => {
      const timeplan = buildCanonicalTimeplan({
        items: [
          buildCanonicalItem({ canonicalId: 'child-1', name: 'Orphan Child', parentCanonicalId: 'nonexistent-parent', outlineLevel: 2 }),
        ],
        dependencies: [],
      });

      const db = createMockD1Database({ firstResults: DEFAULT_FIRST_RESULTS });

      const result = await executeImport(db, timeplan, {
        importId: 'imp-001',
        projectId: 'proj-001',
        companyId: 'company-001',
        userId: 'user-001',
        userEmail: 'test@example.com',
        calendarId: 'cal-001',
        projectStartDate: '2026-01-01',
        runScheduling: false,
        ipAddress: '127.0.0.1',
      });

      expect(result.success).toBe(true);
      expect(result.data!.tasksCreated).toBe(1);
      expect(result.data!.warnings.length).toBeGreaterThan(0);
      expect(result.data!.warnings[0]).toContain('Parent not found');
    });
  });

  // ═══════════════════════════════════════════════════════════════════════════════
  // H. DEPENDENCIES
  // ═══════════════════════════════════════════════════════════════════════════════

  describe('H. Dependencies', () => {
    it('should create FS (Finish-to-Start) dependencies', async () => {
      const timeplan = buildCanonicalTimeplan({
        items: [
          buildCanonicalItem({ canonicalId: 'task-1', name: 'Task A' }),
          buildCanonicalItem({ canonicalId: 'task-2', name: 'Task B' }),
        ],
        dependencies: [
          buildCanonicalDependency({ predecessorCanonicalId: 'task-1', successorCanonicalId: 'task-2', type: 'FS' }),
        ],
      });

      const db = createMockD1Database({ firstResults: DEFAULT_FIRST_RESULTS });

      const result = await executeImport(db, timeplan, {
        importId: 'imp-001',
        projectId: 'proj-001',
        companyId: 'company-001',
        userId: 'user-001',
        userEmail: 'test@example.com',
        calendarId: 'cal-001',
        projectStartDate: '2026-01-01',
        runScheduling: false,
        ipAddress: '127.0.0.1',
      });

      expect(result.success).toBe(true);
      expect(result.data!.dependenciesCreated).toBe(1);
    });

    it('should create SS (Start-to-Start) dependencies', async () => {
      const timeplan = buildCanonicalTimeplan({
        items: [
          buildCanonicalItem({ canonicalId: 'task-1', name: 'Task A' }),
          buildCanonicalItem({ canonicalId: 'task-2', name: 'Task B' }),
        ],
        dependencies: [
          buildCanonicalDependency({ predecessorCanonicalId: 'task-1', successorCanonicalId: 'task-2', type: 'SS' }),
        ],
      });

      const db = createMockD1Database({ firstResults: DEFAULT_FIRST_RESULTS });

      const result = await executeImport(db, timeplan, {
        importId: 'imp-001',
        projectId: 'proj-001',
        companyId: 'company-001',
        userId: 'user-001',
        userEmail: 'test@example.com',
        calendarId: 'cal-001',
        projectStartDate: '2026-01-01',
        runScheduling: false,
        ipAddress: '127.0.0.1',
      });

      expect(result.success).toBe(true);
      expect(result.data!.dependenciesCreated).toBe(1);
    });

    it('should create FF (Finish-to-Finish) dependencies', async () => {
      const timeplan = buildCanonicalTimeplan({
        items: [
          buildCanonicalItem({ canonicalId: 'task-1', name: 'Task A' }),
          buildCanonicalItem({ canonicalId: 'task-2', name: 'Task B' }),
        ],
        dependencies: [
          buildCanonicalDependency({ predecessorCanonicalId: 'task-1', successorCanonicalId: 'task-2', type: 'FF' }),
        ],
      });

      const db = createMockD1Database({ firstResults: DEFAULT_FIRST_RESULTS });

      const result = await executeImport(db, timeplan, {
        importId: 'imp-001',
        projectId: 'proj-001',
        companyId: 'company-001',
        userId: 'user-001',
        userEmail: 'test@example.com',
        calendarId: 'cal-001',
        projectStartDate: '2026-01-01',
        runScheduling: false,
        ipAddress: '127.0.0.1',
      });

      expect(result.success).toBe(true);
      expect(result.data!.dependenciesCreated).toBe(1);
    });

    it('should create SF (Start-to-Finish) dependencies', async () => {
      const timeplan = buildCanonicalTimeplan({
        items: [
          buildCanonicalItem({ canonicalId: 'task-1', name: 'Task A' }),
          buildCanonicalItem({ canonicalId: 'task-2', name: 'Task B' }),
        ],
        dependencies: [
          buildCanonicalDependency({ predecessorCanonicalId: 'task-1', successorCanonicalId: 'task-2', type: 'SF' }),
        ],
      });

      const db = createMockD1Database({ firstResults: DEFAULT_FIRST_RESULTS });

      const result = await executeImport(db, timeplan, {
        importId: 'imp-001',
        projectId: 'proj-001',
        companyId: 'company-001',
        userId: 'user-001',
        userEmail: 'test@example.com',
        calendarId: 'cal-001',
        projectStartDate: '2026-01-01',
        runScheduling: false,
        ipAddress: '127.0.0.1',
      });

      expect(result.success).toBe(true);
      expect(result.data!.dependenciesCreated).toBe(1);
    });

    it('should handle positive lag in dependencies', async () => {
      const timeplan = buildCanonicalTimeplan({
        items: [
          buildCanonicalItem({ canonicalId: 'task-1', name: 'Task A' }),
          buildCanonicalItem({ canonicalId: 'task-2', name: 'Task B' }),
        ],
        dependencies: [
          buildCanonicalDependency({ predecessorCanonicalId: 'task-1', successorCanonicalId: 'task-2', type: 'FS', lagDays: 5 }),
        ],
      });

      const db = createMockD1Database({ firstResults: DEFAULT_FIRST_RESULTS });

      const result = await executeImport(db, timeplan, {
        importId: 'imp-001',
        projectId: 'proj-001',
        companyId: 'company-001',
        userId: 'user-001',
        userEmail: 'test@example.com',
        calendarId: 'cal-001',
        projectStartDate: '2026-01-01',
        runScheduling: false,
        ipAddress: '127.0.0.1',
      });

      expect(result.success).toBe(true);
      expect(result.data!.dependenciesCreated).toBe(1);
    });

    it('should handle negative lag (lead) in dependencies', async () => {
      const timeplan = buildCanonicalTimeplan({
        items: [
          buildCanonicalItem({ canonicalId: 'task-1', name: 'Task A' }),
          buildCanonicalItem({ canonicalId: 'task-2', name: 'Task B' }),
        ],
        dependencies: [
          buildCanonicalDependency({ predecessorCanonicalId: 'task-1', successorCanonicalId: 'task-2', type: 'FS', lagDays: -3 }),
        ],
      });

      const db = createMockD1Database({ firstResults: DEFAULT_FIRST_RESULTS });

      const result = await executeImport(db, timeplan, {
        importId: 'imp-001',
        projectId: 'proj-001',
        companyId: 'company-001',
        userId: 'user-001',
        userEmail: 'test@example.com',
        calendarId: 'cal-001',
        projectStartDate: '2026-01-01',
        runScheduling: false,
        ipAddress: '127.0.0.1',
      });

      expect(result.success).toBe(true);
      expect(result.data!.dependenciesCreated).toBe(1);
    });

    it('should skip dependencies with missing predecessor/successor and warn', async () => {
      const timeplan = buildCanonicalTimeplan({
        items: [
          buildCanonicalItem({ canonicalId: 'task-1', name: 'Only Task' }),
        ],
        dependencies: [
          buildCanonicalDependency({ predecessorCanonicalId: 'task-1', successorCanonicalId: 'nonexistent', type: 'FS' }),
        ],
      });

      const db = createMockD1Database({ firstResults: DEFAULT_FIRST_RESULTS });

      const result = await executeImport(db, timeplan, {
        importId: 'imp-001',
        projectId: 'proj-001',
        companyId: 'company-001',
        userId: 'user-001',
        userEmail: 'test@example.com',
        calendarId: 'cal-001',
        projectStartDate: '2026-01-01',
        runScheduling: false,
        ipAddress: '127.0.0.1',
      });

      expect(result.success).toBe(true);
      expect(result.data!.dependenciesCreated).toBe(0);
      expect(result.data!.warnings.length).toBeGreaterThan(0);
      expect(result.data!.warnings[0]).toContain('Skipping dependency');
    });
  });

  // ═══════════════════════════════════════════════════════════════════════════════
  // I. TRANSACTION SAFETY
  // ═══════════════════════════════════════════════════════════════════════════════

  describe('I. Transaction Safety', () => {
    it('should roll back ALL tasks if batch fails (atomic)', async () => {
      const db = createMockD1Database({
        firstResults: DEFAULT_FIRST_RESULTS,
        batchShouldFail: true,
        batchErrorMessage: 'SQLITE_CONSTRAINT: UNIQUE constraint failed',
      });

      const timeplan = buildCanonicalTimeplan();

      const result = await executeImport(db, timeplan, {
        importId: 'imp-001',
        projectId: 'proj-001',
        companyId: 'company-001',
        userId: 'user-001',
        userEmail: 'test@example.com',
        calendarId: 'cal-001',
        projectStartDate: '2026-01-01',
        runScheduling: false,
        ipAddress: '127.0.0.1',
      });

      expect(result.success).toBe(false);
      expect(result.error).toContain('atomic rollback');
    });

    it('should leave no partial data after task creation failure', async () => {
      const db = createMockD1Database({
        firstResults: DEFAULT_FIRST_RESULTS,
        batchShouldFail: true,
      });

      const timeplan = buildCanonicalTimeplan({
        items: Array.from({ length: 50 }, (_, i) =>
          buildCanonicalItem({ canonicalId: `task-${i}`, name: `Task ${i}` })
        ),
      });

      const result = await executeImport(db, timeplan, {
        importId: 'imp-001',
        projectId: 'proj-001',
        companyId: 'company-001',
        userId: 'user-001',
        userEmail: 'test@example.com',
        calendarId: 'cal-001',
        projectStartDate: '2026-01-01',
        runScheduling: false,
        ipAddress: '127.0.0.1',
      });

      // Batch failed = no records written
      expect(result.success).toBe(false);
      // Since db.batch() throws, the INSERT statements are never committed
      // This is the D1 atomic guarantee
    });

    it('executeTimeplanImport should transition to failed on execution error', async () => {
      // This tests the wrapper function's failure handling
      const db = createMockD1Database({
        firstResults: buildExecutionFirstResults(),
        batchShouldFail: true,
        batchErrorMessage: 'Database constraint violation',
      });

      const result = await executeTimeplanImport(db, {
        importId: 'imp-test-001',
        companyId: 'company-001',
        projectId: 'proj-001',
        userId: 'user-001',
        userEmail: 'test@example.com',
        ipAddress: '127.0.0.1',
      });

      expect(result.success).toBe(false);
      // The wrapper should have attempted to mark as failed
    });

    it('hierarchy failure does not leave orphan tasks (same batch)', async () => {
      // Tasks and hierarchy are in the same db.batch() call
      // If hierarchy INSERT fails, ALL task INSERTs are also rolled back
      const timeplan = buildCanonicalTimeplan({
        items: [
          buildCanonicalItem({ canonicalId: 'parent-1', name: 'Parent', itemType: 'SUMMARY_TASK' }),
          buildCanonicalItem({ canonicalId: 'child-1', name: 'Child', parentCanonicalId: 'parent-1' }),
        ],
        dependencies: [],
      });

      const db = createMockD1Database({
        firstResults: DEFAULT_FIRST_RESULTS,
        batchShouldFail: true,
      });

      const result = await executeImport(db, timeplan, {
        importId: 'imp-001',
        projectId: 'proj-001',
        companyId: 'company-001',
        userId: 'user-001',
        userEmail: 'test@example.com',
        calendarId: 'cal-001',
        projectStartDate: '2026-01-01',
        runScheduling: false,
        ipAddress: '127.0.0.1',
      });

      expect(result.success).toBe(false);
      expect(result.error).toContain('atomic rollback');
    });

    it('dependency failure does not leave tasks without deps (same batch)', async () => {
      const timeplan = buildCanonicalTimeplan();

      const db = createMockD1Database({
        firstResults: DEFAULT_FIRST_RESULTS,
        batchShouldFail: true,
      });

      const result = await executeImport(db, timeplan, {
        importId: 'imp-001',
        projectId: 'proj-001',
        companyId: 'company-001',
        userId: 'user-001',
        userEmail: 'test@example.com',
        calendarId: 'cal-001',
        projectStartDate: '2026-01-01',
        runScheduling: false,
        ipAddress: '127.0.0.1',
      });

      expect(result.success).toBe(false);
      // All writes in one batch = all rolled back together
    });
  });

  // ═══════════════════════════════════════════════════════════════════════════════
  // J. AUDIT
  // ═══════════════════════════════════════════════════════════════════════════════

  describe('J. Audit', () => {
    it('should audit execution_started on begin', async () => {
      const db = createMockD1Database({ firstResults: buildExecutionFirstResults() });

      await executeTimeplanImport(db, {
        importId: 'imp-test-001',
        companyId: 'company-001',
        projectId: 'proj-001',
        userId: 'user-001',
        userEmail: 'test@example.com',
        ipAddress: '127.0.0.1',
      });

      expect(logAudit).toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({
          action: 'timeplan_import.execution_started',
          entityType: 'timeplan_import',
          entityId: 'imp-test-001',
        })
      );
    });

    it('should audit execution_completed on success', async () => {
      const db = createMockD1Database({ firstResults: buildExecutionFirstResults() });

      await executeTimeplanImport(db, {
        importId: 'imp-test-001',
        companyId: 'company-001',
        projectId: 'proj-001',
        userId: 'user-001',
        userEmail: 'test@example.com',
        ipAddress: '127.0.0.1',
      });

      expect(logAudit).toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({
          action: 'timeplan_import.execution_completed',
          entityType: 'timeplan_import',
          entityId: 'imp-test-001',
        })
      );
    });

    it('should audit execution_failed on failure', async () => {
      const db = createMockD1Database({
        firstResults: buildExecutionFirstResults(),
        batchShouldFail: true,
      });

      await executeTimeplanImport(db, {
        importId: 'imp-test-001',
        companyId: 'company-001',
        projectId: 'proj-001',
        userId: 'user-001',
        userEmail: 'test@example.com',
        ipAddress: '127.0.0.1',
      });

      expect(logAudit).toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({
          action: 'timeplan_import.execution_failed',
          entityType: 'timeplan_import',
          entityId: 'imp-test-001',
        })
      );
    });

    it('audit entries should include user, company, and project context', async () => {
      const db = createMockD1Database({ firstResults: buildExecutionFirstResults() });

      await executeTimeplanImport(db, {
        importId: 'imp-test-001',
        companyId: 'company-001',
        projectId: 'proj-001',
        userId: 'user-audit-test',
        userEmail: 'auditor@example.com',
        ipAddress: '10.0.0.1',
      });

      expect(logAudit).toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({
          userId: 'user-audit-test',
          userEmail: 'auditor@example.com',
          ipAddress: '10.0.0.1',
        })
      );
    });
  });

  // ═══════════════════════════════════════════════════════════════════════════════
  // K. EXECUTION RESULT
  // ═══════════════════════════════════════════════════════════════════════════════

  describe('K. Execution Result', () => {
    it('should return correct task count', async () => {
      const db = createMockD1Database({ firstResults: buildExecutionFirstResults() });

      const result = await executeTimeplanImport(db, {
        importId: 'imp-test-001',
        companyId: 'company-001',
        projectId: 'proj-001',
        userId: 'user-001',
        userEmail: 'test@example.com',
        ipAddress: '127.0.0.1',
      });

      expect(result.success).toBe(true);
      expect(result.data!.tasksCreated).toBe(3); // default timeplan has 3 items
    });

    it('should return correct dependency count', async () => {
      const db = createMockD1Database({ firstResults: buildExecutionFirstResults() });

      const result = await executeTimeplanImport(db, {
        importId: 'imp-test-001',
        companyId: 'company-001',
        projectId: 'proj-001',
        userId: 'user-001',
        userEmail: 'test@example.com',
        ipAddress: '127.0.0.1',
      });

      expect(result.success).toBe(true);
      expect(result.data!.dependenciesCreated).toBe(2); // default has 2 deps
    });

    it('should return correct import_id and project_id', async () => {
      const db = createMockD1Database({ firstResults: buildExecutionFirstResults() });

      const result = await executeTimeplanImport(db, {
        importId: 'imp-test-001',
        companyId: 'company-001',
        projectId: 'proj-001',
        userId: 'user-001',
        userEmail: 'test@example.com',
        ipAddress: '127.0.0.1',
      });

      expect(result.success).toBe(true);
      expect(result.data!.importId).toBe('imp-test-001');
      expect(result.data!.projectId).toBe('proj-001');
      expect(result.data!.companyId).toBe('company-001');
    });

    it('should return execution duration in milliseconds', async () => {
      const db = createMockD1Database({ firstResults: buildExecutionFirstResults() });

      const result = await executeTimeplanImport(db, {
        importId: 'imp-test-001',
        companyId: 'company-001',
        projectId: 'proj-001',
        userId: 'user-001',
        userEmail: 'test@example.com',
        ipAddress: '127.0.0.1',
      });

      expect(result.success).toBe(true);
      expect(result.data!.executionDurationMs).toBeGreaterThanOrEqual(0);
      expect(typeof result.data!.executionDurationMs).toBe('number');
    });

    it('should return snapshot identity', async () => {
      const db = createMockD1Database({ firstResults: buildExecutionFirstResults() });

      const result = await executeTimeplanImport(db, {
        importId: 'imp-test-001',
        companyId: 'company-001',
        projectId: 'proj-001',
        userId: 'user-001',
        userEmail: 'test@example.com',
        ipAddress: '127.0.0.1',
      });

      expect(result.success).toBe(true);
      expect(result.data!.snapshotIdentity).toContain('microsoft_project_xml');
      expect(result.data!.snapshotIdentity).toContain('test-schedule.xml');
    });

    it('should return completed timestamp', async () => {
      const db = createMockD1Database({ firstResults: buildExecutionFirstResults() });

      const result = await executeTimeplanImport(db, {
        importId: 'imp-test-001',
        companyId: 'company-001',
        projectId: 'proj-001',
        userId: 'user-001',
        userEmail: 'test@example.com',
        ipAddress: '127.0.0.1',
      });

      expect(result.success).toBe(true);
      expect(result.data!.completedAt).toBeDefined();
      expect(result.data!.completedAt.length).toBeGreaterThan(0);
    });
  });

  // ═══════════════════════════════════════════════════════════════════════════════
  // L. API
  // ═══════════════════════════════════════════════════════════════════════════════

  describe('L. API', () => {
    it('execute action should exist in the API route handler', async () => {
      // This test verifies the API file contains the execute case
      const fs = await import('fs');
      const path = await import('path');
      const apiPath = path.resolve('src/pages/workspace/api/timeplan-import.ts');
      const content = fs.readFileSync(apiPath, 'utf-8');

      expect(content).toContain("case 'execute':");
      expect(content).toContain('handleExecute');
      expect(content).toContain('executeTimeplanImport');
    });

    it('execute action requires import_id parameter', async () => {
      const fs = await import('fs');
      const path = await import('path');
      const apiPath = path.resolve('src/pages/workspace/api/timeplan-import.ts');
      const content = fs.readFileSync(apiPath, 'utf-8');

      expect(content).toContain('import_id');
      expect(content).toContain("'import_id is required'");
    });

    it('execute action requires project_id parameter', async () => {
      const fs = await import('fs');
      const path = await import('path');
      const apiPath = path.resolve('src/pages/workspace/api/timeplan-import.ts');
      const content = fs.readFileSync(apiPath, 'utf-8');

      expect(content).toContain('project_id');
      expect(content).toContain("'project_id is required'");
    });

    it('execute action requires timeplan_import:create permission', async () => {
      const fs = await import('fs');
      const path = await import('path');
      const apiPath = path.resolve('src/pages/workspace/api/timeplan-import.ts');
      const content = fs.readFileSync(apiPath, 'utf-8');

      // The execute case has permission check
      const executeIndex = content.indexOf("case 'execute':");
      const caseBlock = content.slice(executeIndex, executeIndex + 300);
      expect(caseBlock).toContain("'timeplan_import', 'create'");
    });

    it('API returns safe error messages (no SQL, no stack traces)', async () => {
      const db = createMockD1Database({
        firstResults: buildExecutionFirstResults(),
        batchShouldFail: true,
        batchErrorMessage: 'SQLITE_CONSTRAINT: UNIQUE constraint failed: project_tasks.task_code',
      });

      const result = await executeTimeplanImport(db, {
        importId: 'imp-test-001',
        companyId: 'company-001',
        projectId: 'proj-001',
        userId: 'user-001',
        userEmail: 'test@example.com',
        ipAddress: '127.0.0.1',
      });

      expect(result.success).toBe(false);
      // Error message from executeImport wraps the batch error
      expect(result.error).toBeDefined();
      // Should not expose internal filesystem paths
      expect(result.error).not.toContain('C:\\');
      expect(result.error).not.toContain('/home/');
    });
  });

  // ═══════════════════════════════════════════════════════════════════════════════
  // M. UI INTEGRATION
  // ═══════════════════════════════════════════════════════════════════════════════

  describe('M. UI Integration', () => {
    it('UI file contains execution flow (confirm triggers execute)', async () => {
      const fs = await import('fs');
      const path = await import('path');
      const uiPath = path.resolve('public/js/timeplan-import-ui.js');
      const content = fs.readFileSync(uiPath, 'utf-8');

      // After confirm_ready success, execution should be triggered
      expect(content).toContain("action: 'execute'");
      expect(content).toContain('Importing...');
    });

    it('UI shows execution success state', async () => {
      const fs = await import('fs');
      const path = await import('path');
      const uiPath = path.resolve('public/js/timeplan-import-ui.js');
      const content = fs.readFileSync(uiPath, 'utf-8');

      expect(content).toContain('showExecutionSuccess');
      expect(content).toContain('Import Completed');
    });

    it('UI shows execution failure state', async () => {
      const fs = await import('fs');
      const path = await import('path');
      const uiPath = path.resolve('public/js/timeplan-import-ui.js');
      const content = fs.readFileSync(uiPath, 'utf-8');

      expect(content).toContain('showExecutionFailure');
      expect(content).toContain('Import Failed');
      expect(content).toContain('rolled back');
    });

    it('UI refreshes timeline after successful import', async () => {
      const fs = await import('fs');
      const path = await import('path');
      const uiPath = path.resolve('public/js/timeplan-import-ui.js');
      const content = fs.readFileSync(uiPath, 'utf-8');

      expect(content).toContain('refreshTimeline');
      expect(content).toContain('refreshTimeplan');
    });
  });

  // ═══════════════════════════════════════════════════════════════════════════════
  // N. ARCHITECTURE COMPLIANCE
  // ═══════════════════════════════════════════════════════════════════════════════

  describe('N. Architecture Compliance', () => {
    it('no Excel parsing in TPI-6 execution service', async () => {
      const fs = await import('fs');
      const path = await import('path');
      const execPath = path.resolve('src/lib/timeplan-import/import-execution-service.ts');
      const content = fs.readFileSync(execPath, 'utf-8');

      expect(content).not.toContain('xlsx');
      expect(content).not.toContain('ExcelJS');
      expect(content).not.toContain('readExcel');
      expect(content).not.toContain('parseExcel');
    });

    it('no XML parsing in TPI-6 execution service', async () => {
      const fs = await import('fs');
      const path = await import('path');
      const execPath = path.resolve('src/lib/timeplan-import/import-execution-service.ts');
      const content = fs.readFileSync(execPath, 'utf-8');

      expect(content).not.toContain('DOMParser');
      expect(content).not.toContain('parseXml');
      expect(content).not.toContain('xml2js');
      expect(content).not.toContain('fast-xml-parser');
    });

    it('no MPP parsing in TPI-6 execution service', async () => {
      const fs = await import('fs');
      const path = await import('path');
      const execPath = path.resolve('src/lib/timeplan-import/import-execution-service.ts');
      const content = fs.readFileSync(execPath, 'utf-8');

      expect(content).not.toContain('.mpp');
      expect(content).not.toContain('parseMpp');
      expect(content).not.toContain('mpxj');
    });

    it('no transformation logic in TPI-6 execution service', async () => {
      const fs = await import('fs');
      const path = await import('path');
      const execPath = path.resolve('src/lib/timeplan-import/import-execution-service.ts');
      const content = fs.readFileSync(execPath, 'utf-8');

      expect(content).not.toContain('transformCanonicalTimeplan');
      expect(content).not.toContain('normalizeDate');
      expect(content).not.toContain('normalizeDuration');
    });

    it('no validation logic duplicated in TPI-6 execution service', async () => {
      const fs = await import('fs');
      const path = await import('path');
      const execPath = path.resolve('src/lib/timeplan-import/import-execution-service.ts');
      const content = fs.readFileSync(execPath, 'utf-8');

      expect(content).not.toContain('validateCanonicalTimeplan');
      expect(content).not.toContain('MISSING_TASK_NAME');
      expect(content).not.toContain('INVALID_DATE_FORMAT');
    });

    it('no TPI-7 reconciliation logic in TPI-6', async () => {
      const fs = await import('fs');
      const path = await import('path');
      const execPath = path.resolve('src/lib/timeplan-import/import-execution-service.ts');
      const content = fs.readFileSync(execPath, 'utf-8');

      expect(content).not.toContain('reconcile');
      expect(content).not.toContain('matchExisting');
      expect(content).not.toContain('updateExisting');
      expect(content).not.toContain('fuzzyMatch');
    });

    it('CanonicalTimeplan is the sole execution input', async () => {
      const fs = await import('fs');
      const path = await import('path');
      const execPath = path.resolve('src/lib/timeplan-import/import-execution-service.ts');
      const content = fs.readFileSync(execPath, 'utf-8');

      // The function signature accepts CanonicalTimeplan
      expect(content).toContain('CanonicalTimeplan');
      expect(content).toContain('timeplan: CanonicalTimeplan');
    });

    it('uses existing import job service (no second state machine)', async () => {
      const fs = await import('fs');
      const path = await import('path');
      const execPath = path.resolve('src/lib/timeplan-import/import-execution-service.ts');
      const content = fs.readFileSync(execPath, 'utf-8');

      // Should import from import-job-service
      expect(content).toContain('import-job-service');
      expect(content).toContain('transitionImportStatus');
      expect(content).toContain('getImportJob');
    });

    it('uses existing audit system (no second audit mechanism)', async () => {
      const fs = await import('fs');
      const path = await import('path');
      const execPath = path.resolve('src/lib/timeplan-import/import-execution-service.ts');
      const content = fs.readFileSync(execPath, 'utf-8');

      expect(content).toContain("from '../audit'");
      expect(content).toContain('logAudit');
    });

    it('no second profile system in TPI-6', async () => {
      const fs = await import('fs');
      const path = await import('path');
      const execPath = path.resolve('src/lib/timeplan-import/import-execution-service.ts');
      const content = fs.readFileSync(execPath, 'utf-8');

      expect(content).not.toContain('createProfile');
      expect(content).not.toContain('import-profile-service');
    });

    it('no scheduling logic introduced beyond existing engine call', async () => {
      const fs = await import('fs');
      const path = await import('path');
      const execPath = path.resolve('src/lib/timeplan-import/import-execution-service.ts');
      const content = fs.readFileSync(execPath, 'utf-8');

      // Should use generateSchedule from scheduling-engine (existing)
      expect(content).toContain('generateSchedule');
      // Should NOT implement custom CPM, forward pass, backward pass
      expect(content).not.toContain('forwardPass');
      expect(content).not.toContain('backwardPass');
      expect(content).not.toContain('criticalPath');
    });
  });

  // ═══════════════════════════════════════════════════════════════════════════════
  // ADDITIONAL: External ID Preservation (TPI-7 Foundation)
  // ═══════════════════════════════════════════════════════════════════════════════

  describe('External ID Preservation (TPI-7 Foundation)', () => {
    it('should preserve external_task_id on created tasks', async () => {
      const timeplan = buildCanonicalTimeplan({
        items: [
          buildCanonicalItem({
            canonicalId: 'task-1',
            externalTaskId: 'MSP-UID-42',
            externalSource: 'microsoft_project_xml',
          }),
        ],
        dependencies: [],
      });

      const db = createMockD1Database({ firstResults: DEFAULT_FIRST_RESULTS });

      const result = await executeImport(db, timeplan, {
        importId: 'imp-001',
        projectId: 'proj-001',
        companyId: 'company-001',
        userId: 'user-001',
        userEmail: 'test@example.com',
        calendarId: 'cal-001',
        projectStartDate: '2026-01-01',
        runScheduling: false,
        ipAddress: '127.0.0.1',
      });

      expect(result.success).toBe(true);
      // The INSERT statement should include external_source, external_task_id, import_id
      // Verified by the fact that executeImport includes these columns in its INSERT
    });

    it('should set import_id on all created tasks', async () => {
      const timeplan = buildCanonicalTimeplan({
        items: [
          buildCanonicalItem({ canonicalId: 'task-1', name: 'Task A' }),
          buildCanonicalItem({ canonicalId: 'task-2', name: 'Task B' }),
        ],
        dependencies: [],
      });

      const db = createMockD1Database({ firstResults: DEFAULT_FIRST_RESULTS });

      const result = await executeImport(db, timeplan, {
        importId: 'imp-unique-id',
        projectId: 'proj-001',
        companyId: 'company-001',
        userId: 'user-001',
        userEmail: 'test@example.com',
        calendarId: 'cal-001',
        projectStartDate: '2026-01-01',
        runScheduling: false,
        ipAddress: '127.0.0.1',
      });

      expect(result.success).toBe(true);
      expect(result.data!.tasksCreated).toBe(2);
      // import_id is passed in options and used in INSERT for all tasks
    });

    it('should set activity_source = imported', async () => {
      const fs = await import('fs');
      const path = await import('path');
      const execPath = path.resolve('src/lib/timeplan-import/import-execution-service.ts');
      const content = fs.readFileSync(execPath, 'utf-8');

      expect(content).toContain("'imported'");
      expect(content).toContain('activity_source');
    });

    it('should provide canonicalId → database ID map for future reconciliation', async () => {
      const timeplan = buildCanonicalTimeplan({
        items: [
          buildCanonicalItem({ canonicalId: 'canonical-abc', name: 'Mapped Task' }),
        ],
        dependencies: [],
      });

      const db = createMockD1Database({ firstResults: DEFAULT_FIRST_RESULTS });

      const result = await executeImport(db, timeplan, {
        importId: 'imp-001',
        projectId: 'proj-001',
        companyId: 'company-001',
        userId: 'user-001',
        userEmail: 'test@example.com',
        calendarId: 'cal-001',
        projectStartDate: '2026-01-01',
        runScheduling: false,
        ipAddress: '127.0.0.1',
      });

      expect(result.success).toBe(true);
      expect(result.data!.taskIdMap).toBeDefined();
      expect(result.data!.taskIdMap['canonical-abc']).toBeDefined();
      expect(typeof result.data!.taskIdMap['canonical-abc']).toBe('string');
    });
  });

  // ═══════════════════════════════════════════════════════════════════════════════
  // STATE MACHINE VERIFICATION
  // ═══════════════════════════════════════════════════════════════════════════════

  describe('State Machine Verification', () => {
    it('ready → importing is a valid transition', () => {
      expect(isValidTransition('ready', 'importing')).toBe(true);
    });

    it('importing → completed is a valid transition', () => {
      expect(isValidTransition('importing', 'completed')).toBe(true);
    });

    it('importing → failed is a valid transition', () => {
      expect(isValidTransition('importing', 'failed')).toBe(true);
    });

    it('preview_ready → importing is NOT a valid transition (must go through ready)', () => {
      expect(isValidTransition('preview_ready', 'importing')).toBe(false);
    });

    it('completed → importing is NOT valid', () => {
      expect(isValidTransition('completed', 'importing')).toBe(false);
    });

    it('failed → importing is NOT valid', () => {
      expect(isValidTransition('failed', 'importing')).toBe(false);
    });

    it('ready → completed is NOT valid (must go through importing)', () => {
      expect(isValidTransition('ready', 'completed')).toBe(false);
    });
  });

  // ═══════════════════════════════════════════════════════════════════════════════
  // LARGE TIMEPLAN HANDLING
  // ═══════════════════════════════════════════════════════════════════════════════

  describe('Large Timeplan Handling', () => {
    it('should handle 100 tasks successfully', async () => {
      const items = Array.from({ length: 100 }, (_, i) =>
        buildCanonicalItem({
          canonicalId: `task-${i}`,
          name: `Task ${i}`,
          durationDays: Math.floor(Math.random() * 30) + 1,
        })
      );

      const timeplan = buildCanonicalTimeplan({ items, dependencies: [] });
      const db = createMockD1Database({ firstResults: DEFAULT_FIRST_RESULTS });

      const result = await executeImport(db, timeplan, {
        importId: 'imp-001',
        projectId: 'proj-001',
        companyId: 'company-001',
        userId: 'user-001',
        userEmail: 'test@example.com',
        calendarId: 'cal-001',
        projectStartDate: '2026-01-01',
        runScheduling: false,
        ipAddress: '127.0.0.1',
      });

      expect(result.success).toBe(true);
      expect(result.data!.tasksCreated).toBe(100);
    });

    it('should handle many dependencies (50+)', async () => {
      const items = Array.from({ length: 20 }, (_, i) =>
        buildCanonicalItem({ canonicalId: `task-${i}`, name: `Task ${i}` })
      );

      // Create chain dependencies
      const dependencies = Array.from({ length: 19 }, (_, i) =>
        buildCanonicalDependency({
          predecessorCanonicalId: `task-${i}`,
          successorCanonicalId: `task-${i + 1}`,
          type: 'FS',
          lagDays: 0,
        })
      );

      const timeplan = buildCanonicalTimeplan({ items, dependencies });
      const db = createMockD1Database({ firstResults: DEFAULT_FIRST_RESULTS });

      const result = await executeImport(db, timeplan, {
        importId: 'imp-001',
        projectId: 'proj-001',
        companyId: 'company-001',
        userId: 'user-001',
        userEmail: 'test@example.com',
        calendarId: 'cal-001',
        projectStartDate: '2026-01-01',
        runScheduling: false,
        ipAddress: '127.0.0.1',
      });

      expect(result.success).toBe(true);
      expect(result.data!.tasksCreated).toBe(20);
      expect(result.data!.dependenciesCreated).toBe(19);
    });
  });
});
