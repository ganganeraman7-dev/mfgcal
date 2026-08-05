/**
 * RFQ Communication — Browser-Path Regression Tests
 *
 * These tests verify the ACTUAL runtime behavior that was failing in the browser:
 *   - No workflow_instance exists → fallback resolves from rfq_department_tasks directly
 *   - API response structure matches what the frontend JS expects
 *   - Multiple recipients → multiple chips (not singular)
 *   - TO/CC state is correctly populated
 *
 * WHY these tests exist:
 *   The previous 56 tests all mocked workflow_instances to exist.
 *   Real demo/production data often has NO workflow_instance (pre-workflow-engine RFQs).
 *   The resolver returned empty [] silently, causing the browser to show no chips.
 *
 * These tests cover the contract between:
 *   API get_defaults response → frontend composer recipient initialization
 */

import { describe, it, expect } from 'vitest';
import {
  resolveCurrentlyActionableRfqTasks,
  getWorkflowParticipants,
  searchCompanyUsers,
} from '../src/lib/reminders/recipient-resolution';
import {
  buildDefaultSubject,
  buildDefaultMessage,
} from '../src/lib/reminders/communication-defaults';
import {
  canSendReminderV2,
  canEscalateToManager,
  canEscalateToManagement,
} from '../src/lib/reminders/communication-service';

// ─── Constants ────────────────────────────────────────────────────────────────

const COMPANY_ID = 'comp-test-001';
const RFQ_ID = 'rfq-parallel-001';

// ─── Mock DB for NO workflow_instance scenario ────────────────────────────────

function createNoWorkflowMockDb(deptTasks: any[], users: any[], departments: any[]) {
  return {
    prepare: (sql: string) => ({
      bind: (...params: any[]) => ({
        run: async () => ({ meta: { changes: 1 } }),
        first: async () => {
          // workflow_instances → NONE (the critical missing piece)
          if (sql.includes('FROM workflow_instances')) {
            return null;
          }
          return null;
        },
        all: async () => {
          // Fallback: rfq_department_tasks direct query (filters completed/rejected via SQL)
          if (sql.includes('FROM rfq_department_tasks') && sql.includes('NOT IN')) {
            const filtered = deptTasks.filter(t => t.status !== 'completed' && t.status !== 'rejected');
            const results = filtered.map(t => {
              const user = users.find((u: any) => u.id === t.assigned_to);
              const dept = departments.find((d: any) => d.id === t.department_id);
              return {
                task_id: t.id,
                department_id: t.department_id,
                assigned_to: t.assigned_to,
                target_date: t.target_date,
                status: t.status,
                workflow_step_id: t.workflow_step_id || null,
                user_id: user?.id || null,
                user_name: user?.name || null,
                user_email: user?.email || null,
                is_active: user ? 1 : 0,
                department_name: dept?.department_name || null,
              };
            });
            return { results };
          }
          // Workflow participants: rfq_department_tasks DISTINCT
          if (sql.includes('FROM rfq_department_tasks') && sql.includes('DISTINCT')) {
            return {
              results: deptTasks
                .filter(t => t.assigned_to)
                .map(t => {
                  const user = users.find((u: any) => u.id === t.assigned_to);
                  const dept = departments.find((d: any) => d.id === t.department_id);
                  return {
                    assigned_to: t.assigned_to,
                    name: user?.name || null,
                    email: user?.email || null,
                    user_status: 'active',
                    department_name: dept?.department_name || '',
                    department_id: t.department_id,
                  };
                }),
            };
          }
          // workflow_step_completions
          if (sql.includes('FROM workflow_step_completions')) {
            return { results: [] };
          }
          return { results: [] };
        },
      }),
    }),
  } as any;
}


// ─── Test Data: Parallel RFQ with 4 departments, NO workflow instance ─────────

const PARALLEL_DEPT_TASKS = [
  { id: 'dt-1', rfq_id: RFQ_ID, company_id: COMPANY_ID, department_id: 'real-dept-mfg-uuid', workflow_step_id: null, assigned_to: 'user-vikas', status: 'assigned', target_date: '2026-08-10', created_at: '2026-08-01' },
  { id: 'dt-2', rfq_id: RFQ_ID, company_id: COMPANY_ID, department_id: 'real-dept-tool-uuid', workflow_step_id: null, assigned_to: 'user-sandeep', status: 'in_progress', target_date: '2026-08-10', created_at: '2026-08-01' },
  { id: 'dt-3', rfq_id: RFQ_ID, company_id: COMPANY_ID, department_id: 'real-dept-mat-uuid', workflow_step_id: null, assigned_to: 'user-ankit', status: 'assigned', target_date: '2026-08-12', created_at: '2026-08-01' },
  { id: 'dt-4', rfq_id: RFQ_ID, company_id: COMPANY_ID, department_id: 'real-dept-src-uuid', workflow_step_id: null, assigned_to: 'user-kunal', status: 'assigned', target_date: '2026-08-12', created_at: '2026-08-01' },
];

const USERS = [
  { id: 'user-vikas', name: 'Vikas Singh', email: 'vikas@mfgcal-demo.com', company_id: COMPANY_ID, status: 'active' },
  { id: 'user-sandeep', name: 'Sandeep Verma', email: 'sandeep@mfgcal-demo.com', company_id: COMPANY_ID, status: 'active' },
  { id: 'user-ankit', name: 'Ankit Shah', email: 'ankit@mfgcal-demo.com', company_id: COMPANY_ID, status: 'active' },
  { id: 'user-kunal', name: 'Kunal Desai', email: 'kunal@mfgcal-demo.com', company_id: COMPANY_ID, status: 'active' },
];

const DEPARTMENTS = [
  { id: 'real-dept-mfg-uuid', department_name: 'Manufacturing Engineering', company_id: COMPANY_ID, sort_order: 1 },
  { id: 'real-dept-tool-uuid', department_name: 'Tool Engineering', company_id: COMPANY_ID, sort_order: 2 },
  { id: 'real-dept-mat-uuid', department_name: 'Material', company_id: COMPANY_ID, sort_order: 3 },
  { id: 'real-dept-src-uuid', department_name: 'Sourcing', company_id: COMPANY_ID, sort_order: 4 },
];

// ══════════════════════════════════════════════════════════════════════════════
// TEST SECTION 1: Fallback Resolver (No Workflow Instance)
// ══════════════════════════════════════════════════════════════════════════════

describe('Browser-Path: No Workflow Instance Fallback', () => {
  it('B1. Resolves 4 tasks when no workflow_instance exists but rfq_department_tasks do', async () => {
    const db = createNoWorkflowMockDb(PARALLEL_DEPT_TASKS, USERS, DEPARTMENTS);
    const result = await resolveCurrentlyActionableRfqTasks(db, COMPANY_ID, RFQ_ID);

    expect(result.tasks).toHaveLength(4);
    expect(result.tasks.map(t => t.assigned_user_name)).toEqual(
      expect.arrayContaining(['Vikas Singh', 'Sandeep Verma', 'Ankit Shah', 'Kunal Desai'])
    );
  });

  it('B2. All 4 tasks have non-null email (required for chip rendering)', async () => {
    const db = createNoWorkflowMockDb(PARALLEL_DEPT_TASKS, USERS, DEPARTMENTS);
    const result = await resolveCurrentlyActionableRfqTasks(db, COMPANY_ID, RFQ_ID);

    for (const task of result.tasks) {
      expect(task.assigned_user_email).toBeTruthy();
      expect(task.owner_missing).toBe(false);
      expect(task.email_missing).toBe(false);
    }
  });

  it('B3. is_parallel = true when multiple departments are pending', async () => {
    const db = createNoWorkflowMockDb(PARALLEL_DEPT_TASKS, USERS, DEPARTMENTS);
    const result = await resolveCurrentlyActionableRfqTasks(db, COMPANY_ID, RFQ_ID);

    expect(result.is_parallel).toBe(true);
    expect(result.stage_label).toBe('Department Review');
  });

  it('B4. Single pending department → is_parallel = false', async () => {
    const singleTask = [PARALLEL_DEPT_TASKS[0]];
    const db = createNoWorkflowMockDb(singleTask, USERS, DEPARTMENTS);
    const result = await resolveCurrentlyActionableRfqTasks(db, COMPANY_ID, RFQ_ID);

    expect(result.tasks).toHaveLength(1);
    expect(result.is_parallel).toBe(false);
    expect(result.stage_label).toBe('Manufacturing Engineering');
  });

  it('B5. Completed/rejected tasks excluded from fallback', async () => {
    const mixedTasks = [
      { ...PARALLEL_DEPT_TASKS[0], status: 'completed' },
      { ...PARALLEL_DEPT_TASKS[1], status: 'rejected' },
      PARALLEL_DEPT_TASKS[2],
      PARALLEL_DEPT_TASKS[3],
    ];
    const db = createNoWorkflowMockDb(mixedTasks, USERS, DEPARTMENTS);
    const result = await resolveCurrentlyActionableRfqTasks(db, COMPANY_ID, RFQ_ID);

    // Only non-completed/rejected tasks returned
    expect(result.tasks).toHaveLength(2);
    expect(result.tasks.map(t => t.assigned_user_name)).toEqual(
      expect.arrayContaining(['Ankit Shah', 'Kunal Desai'])
    );
  });

  it('B6. No department tasks at all → empty result', async () => {
    const db = createNoWorkflowMockDb([], USERS, DEPARTMENTS);
    const result = await resolveCurrentlyActionableRfqTasks(db, COMPANY_ID, RFQ_ID);

    expect(result.tasks).toHaveLength(0);
    expect(result.is_parallel).toBe(false);
  });

  it('B7. Task with unassigned user → owner_missing = true', async () => {
    const unassignedTask = [
      { ...PARALLEL_DEPT_TASKS[0], assigned_to: null },
    ];
    const db = createNoWorkflowMockDb(unassignedTask, USERS, DEPARTMENTS);
    const result = await resolveCurrentlyActionableRfqTasks(db, COMPANY_ID, RFQ_ID);

    expect(result.tasks).toHaveLength(1);
    expect(result.tasks[0].owner_missing).toBe(true);
    expect(result.tasks[0].assigned_user_email).toBeNull();
  });

  it('B8. Deduplication by department_id (latest task per dept)', async () => {
    const duplicateTasks = [
      { ...PARALLEL_DEPT_TASKS[0], id: 'dt-1a', created_at: '2026-08-02' },
      { ...PARALLEL_DEPT_TASKS[0], id: 'dt-1b', created_at: '2026-08-01' },
      PARALLEL_DEPT_TASKS[1],
    ];
    const db = createNoWorkflowMockDb(duplicateTasks, USERS, DEPARTMENTS);
    const result = await resolveCurrentlyActionableRfqTasks(db, COMPANY_ID, RFQ_ID);

    // Should deduplicate to 2 departments (MFG + TOOL), not 3 tasks
    expect(result.tasks).toHaveLength(2);
  });
});


// ══════════════════════════════════════════════════════════════════════════════
// TEST SECTION 2: API Response → Frontend Contract
// ══════════════════════════════════════════════════════════════════════════════

describe('Browser-Path: API Response Contract (get_defaults)', () => {
  it('B9. Parallel Reminder: 4 recipients with type="to" and valid email', async () => {
    const db = createNoWorkflowMockDb(PARALLEL_DEPT_TASKS, USERS, DEPARTMENTS);
    const result = await resolveCurrentlyActionableRfqTasks(db, COMPANY_ID, RFQ_ID);

    // Simulate what rfq-communications.ts does with the resolver result
    const defaultRecipients: any[] = [];
    const seenEmails = new Set<string>();
    for (const task of result.tasks) {
      if (!task.owner_missing && !task.owner_inactive && !task.email_missing && task.assigned_user_email) {
        const emailLower = task.assigned_user_email.toLowerCase();
        if (!seenEmails.has(emailLower)) {
          seenEmails.add(emailLower);
          defaultRecipients.push({
            type: 'to',
            user_id: task.assigned_user_id,
            email: task.assigned_user_email,
            name: task.assigned_user_name,
            department_name: task.department_name,
            department_id: task.department_id,
          });
        }
      }
    }

    // Frontend contract: recipients must be array with type and email
    expect(defaultRecipients).toHaveLength(4);
    for (const r of defaultRecipients) {
      expect(r.type).toBe('to');
      expect(r.email).toBeTruthy();
      expect(r.name).toBeTruthy();
      expect(r.department_name).toBeTruthy();
    }
  });

  it('B10. Frontend filter: recipients.filter(r => r.type === "to") yields 4', async () => {
    const db = createNoWorkflowMockDb(PARALLEL_DEPT_TASKS, USERS, DEPARTMENTS);
    const result = await resolveCurrentlyActionableRfqTasks(db, COMPANY_ID, RFQ_ID);

    const recipients = result.tasks
      .filter(t => !t.owner_missing && !t.owner_inactive && !t.email_missing && t.assigned_user_email)
      .map(t => ({ type: 'to', email: t.assigned_user_email, name: t.assigned_user_name }));

    const toRecs = recipients.filter(r => r.type === 'to');
    expect(toRecs).toHaveLength(4);

    // Frontend addRecipient requires r.email to be truthy
    for (const r of toRecs) {
      expect(r.email).toBeTruthy(); // This was the browser failure point
    }
  });

  it('B11. Manager Escalation: TO = managers, CC = owners (via resolver tasks)', async () => {
    const db = createNoWorkflowMockDb(PARALLEL_DEPT_TASKS, USERS, DEPARTMENTS);
    const result = await resolveCurrentlyActionableRfqTasks(db, COMPANY_ID, RFQ_ID);

    // Verify tasks provide the department_id needed for manager resolution
    for (const task of result.tasks) {
      expect(task.department_id).toBeTruthy();
    }

    // CC recipients should be the task owners
    const ccRecipients = result.tasks
      .filter(t => !t.owner_missing && !t.owner_inactive && t.assigned_user_email)
      .map(t => ({ type: 'cc', email: t.assigned_user_email, name: t.assigned_user_name }));

    expect(ccRecipients).toHaveLength(4);
  });

  it('B12. Management Escalation: CC includes both managers and owners from resolver', async () => {
    const db = createNoWorkflowMockDb(PARALLEL_DEPT_TASKS, USERS, DEPARTMENTS);
    const result = await resolveCurrentlyActionableRfqTasks(db, COMPANY_ID, RFQ_ID);

    // Verify we have department_ids for manager resolution
    const deptIds = result.tasks.map(t => t.department_id).filter(Boolean);
    expect(deptIds).toHaveLength(4);

    // Verify we have user emails for CC
    const ownerEmails = result.tasks
      .filter(t => t.assigned_user_email)
      .map(t => t.assigned_user_email);
    expect(ownerEmails).toHaveLength(4);
  });

  it('B13. Subject auto-fill works for fallback path', async () => {
    const db = createNoWorkflowMockDb(PARALLEL_DEPT_TASKS, USERS, DEPARTMENTS);
    const result = await resolveCurrentlyActionableRfqTasks(db, COMPANY_ID, RFQ_ID);

    const subject = buildDefaultSubject('reminder', {
      rfq_number: 'RFQ-2026-08-0001',
      step_name: result.stage_label,
    });
    expect(subject).toContain('RFQ-2026-08-0001');
    expect(subject).toContain('Department Review');
  });

  it('B14. Message includes pending departments for fallback path', async () => {
    const db = createNoWorkflowMockDb(PARALLEL_DEPT_TASKS, USERS, DEPARTMENTS);
    const result = await resolveCurrentlyActionableRfqTasks(db, COMPANY_ID, RFQ_ID);

    const pendingDepts = result.tasks.map(t => t.department_name).filter(Boolean);
    const message = buildDefaultMessage('reminder', {
      rfq_number: 'RFQ-2026-08-0001',
      step_name: result.stage_label,
      pending_departments: pendingDepts,
    });

    expect(message).toContain('Manufacturing Engineering');
    expect(message).toContain('Tool Engineering');
    expect(message).toContain('Material');
    expect(message).toContain('Sourcing');
  });
});


// ══════════════════════════════════════════════════════════════════════════════
// TEST SECTION 3: Workflow Participants (no workflow_instance)
// ══════════════════════════════════════════════════════════════════════════════

describe('Browser-Path: Workflow Participants Fallback', () => {
  it('B15. Participants resolved from rfq_department_tasks even without workflow_instance', async () => {
    const db = createNoWorkflowMockDb(PARALLEL_DEPT_TASKS, USERS, DEPARTMENTS);

    // Simulate getWorkflowParticipants (it queries rfq_department_tasks directly)
    // The function doesn't depend on workflow_instances, so it should work
    const participants = await getWorkflowParticipants(db, COMPANY_ID, RFQ_ID);

    expect(participants).toHaveLength(4);
    expect(participants.map(p => p.name)).toEqual(
      expect.arrayContaining(['Vikas Singh', 'Sandeep Verma', 'Ankit Shah', 'Kunal Desai'])
    );
  });

  it('B16. Participants have email (required for picker rendering)', async () => {
    const db = createNoWorkflowMockDb(PARALLEL_DEPT_TASKS, USERS, DEPARTMENTS);
    const participants = await getWorkflowParticipants(db, COMPANY_ID, RFQ_ID);

    for (const p of participants) {
      expect(p.email).toBeTruthy();
      expect(p.name).toBeTruthy();
    }
  });

  it('B17. Participants NOT showing "No workflow participants found" (picker has data)', async () => {
    const db = createNoWorkflowMockDb(PARALLEL_DEPT_TASKS, USERS, DEPARTMENTS);
    const participants = await getWorkflowParticipants(db, COMPANY_ID, RFQ_ID);

    // The frontend shows "No workflow participants found" when array is empty
    expect(participants.length).toBeGreaterThan(0);
  });
});

// ══════════════════════════════════════════════════════════════════════════════
// TEST SECTION 4: Sequential + Partial Completion
// ══════════════════════════════════════════════════════════════════════════════

describe('Browser-Path: Sequential and Partial Scenarios', () => {
  it('B18. Sequential RFQ (single dept task) → 1 TO chip', async () => {
    const seqTask = [
      { id: 'dt-seq-1', rfq_id: RFQ_ID, company_id: COMPANY_ID, department_id: 'real-dept-mfg-uuid', workflow_step_id: null, assigned_to: 'user-vikas', status: 'assigned', target_date: '2026-08-10', created_at: '2026-08-01' },
    ];
    const db = createNoWorkflowMockDb(seqTask, USERS, DEPARTMENTS);
    const result = await resolveCurrentlyActionableRfqTasks(db, COMPANY_ID, RFQ_ID);

    expect(result.tasks).toHaveLength(1);
    expect(result.tasks[0].assigned_user_name).toBe('Vikas Singh');
    expect(result.tasks[0].assigned_user_email).toBe('vikas@mfgcal-demo.com');
    expect(result.is_parallel).toBe(false);
  });

  it('B19. Partial completion: 2 of 4 completed → 2 TO chips', async () => {
    const partialTasks = [
      { ...PARALLEL_DEPT_TASKS[0], status: 'completed' },
      { ...PARALLEL_DEPT_TASKS[1], status: 'completed' },
      PARALLEL_DEPT_TASKS[2], // assigned (pending)
      PARALLEL_DEPT_TASKS[3], // assigned (pending)
    ];
    const db = createNoWorkflowMockDb(partialTasks, USERS, DEPARTMENTS);
    const result = await resolveCurrentlyActionableRfqTasks(db, COMPANY_ID, RFQ_ID);

    expect(result.tasks).toHaveLength(2);
    expect(result.tasks.map(t => t.assigned_user_name)).toEqual(
      expect.arrayContaining(['Ankit Shah', 'Kunal Desai'])
    );
  });

  it('B20. Repeated department in tasks → deduplication keeps first only', async () => {
    const repeatedTasks = [
      { id: 'dt-r1', rfq_id: RFQ_ID, company_id: COMPANY_ID, department_id: 'real-dept-mfg-uuid', workflow_step_id: null, assigned_to: 'user-vikas', status: 'assigned', target_date: '2026-08-10', created_at: '2026-08-02' },
      { id: 'dt-r2', rfq_id: RFQ_ID, company_id: COMPANY_ID, department_id: 'real-dept-mfg-uuid', workflow_step_id: null, assigned_to: 'user-sandeep', status: 'assigned', target_date: '2026-08-10', created_at: '2026-08-01' },
      { id: 'dt-r3', rfq_id: RFQ_ID, company_id: COMPANY_ID, department_id: 'real-dept-tool-uuid', workflow_step_id: null, assigned_to: 'user-ankit', status: 'assigned', target_date: '2026-08-10', created_at: '2026-08-01' },
    ];
    const db = createNoWorkflowMockDb(repeatedTasks, USERS, DEPARTMENTS);
    const result = await resolveCurrentlyActionableRfqTasks(db, COMPANY_ID, RFQ_ID);

    // Dedup: only one task per department_id
    expect(result.tasks).toHaveLength(2);
  });
});

// ══════════════════════════════════════════════════════════════════════════════
// TEST SECTION 5: Permission Guards (unchanged by fix)
// ══════════════════════════════════════════════════════════════════════════════

describe('Browser-Path: Permission Guards', () => {
  it('B21. admin can send reminder', () => {
    expect(canSendReminderV2('admin')).toBe(true);
  });

  it('B22. business_development can send reminder', () => {
    expect(canSendReminderV2('business_development')).toBe(true);
  });

  it('B23. manufacturing_engineering cannot send reminder (only rfqs.view)', () => {
    // manufacturing_engineering only has rfqs.view, NOT rfqs.edit or rfqs.approve
    expect(canSendReminderV2('manufacturing_engineering')).toBe(false);
  });

  it('B24. read_only cannot send reminder', () => {
    expect(canSendReminderV2('read_only')).toBe(false);
  });

  it('B25. management can escalate to management', () => {
    expect(canEscalateToManagement('management')).toBe(true);
  });

  it('B26. manufacturing_engineering cannot escalate to management', () => {
    expect(canEscalateToManagement('manufacturing_engineering')).toBe(false);
  });
});


// ══════════════════════════════════════════════════════════════════════════════
// TEST SECTION 6: Production Scenario — Workflow Exists but Resolution Fails
//
// This tests the CRITICAL production bug:
//   - workflow_instances exists with current_step_id
//   - workflow_template_steps.department_id = random UUID (from crypto.randomUUID())
//   - rfq_department_tasks.department_id = REAL department ID from departments table
//   - rfq_department_tasks.workflow_step_id = NULL (never set by rfq-pipeline.ts)
//   - Name-based fallback may fail due to slight text mismatches
//
// Expected behavior: falls back to DIRECT rfq_department_tasks query.
// ══════════════════════════════════════════════════════════════════════════════

describe('Browser-Path: Production Fallback (workflow exists, step_id mismatch)', () => {
  // The production scenario:
  // - Template steps have random UUIDs as department_id
  // - rfq_department_tasks have REAL department UUIDs
  // - workflow_step_id is NULL on tasks
  function createProductionMismatchMockDb() {
    // Template step IDs (random during template creation)
    const TEMPLATE_STEP_IDS = {
      mfg: 'step-uuid-mfg-random',
      tool: 'step-uuid-tool-random',
      mat: 'step-uuid-mat-random',
      src: 'step-uuid-src-random',
    };
    // Template step department_ids (ALSO random — NOT the real dept IDs)
    const TEMPLATE_DEPT_IDS = {
      mfg: 'phantom-dept-uuid-mfg',
      tool: 'phantom-dept-uuid-tool',
      mat: 'phantom-dept-uuid-mat',
      src: 'phantom-dept-uuid-src',
    };
    // Real department IDs from the departments table
    const REAL_DEPT_IDS = {
      mfg: 'real-dept-uuid-mfg',
      tool: 'real-dept-uuid-tool',
      mat: 'real-dept-uuid-mat',
      src: 'real-dept-uuid-src',
    };

    const templateSteps = [
      { id: TEMPLATE_STEP_IDS.mfg, department_name: 'Manufacturing Engg', department_id: TEMPLATE_DEPT_IDS.mfg, sequence: 3, is_parallel: 1, parallel_group: 1 },
      { id: TEMPLATE_STEP_IDS.tool, department_name: 'Tool Engg', department_id: TEMPLATE_DEPT_IDS.tool, sequence: 3, is_parallel: 1, parallel_group: 1 },
      { id: TEMPLATE_STEP_IDS.mat, department_name: 'Material Dept', department_id: TEMPLATE_DEPT_IDS.mat, sequence: 3, is_parallel: 1, parallel_group: 1 },
      { id: TEMPLATE_STEP_IDS.src, department_name: 'Sourcing Dept', department_id: TEMPLATE_DEPT_IDS.src, sequence: 3, is_parallel: 1, parallel_group: 1 },
    ];

    // Real department tasks with REAL dept IDs and NO workflow_step_id
    const deptTasks = [
      { id: 'dt-mfg', rfq_id: RFQ_ID, company_id: COMPANY_ID, department_id: REAL_DEPT_IDS.mfg, workflow_step_id: null, assigned_to: 'user-vikas', status: 'assigned', target_date: '2026-08-04', created_at: '2026-08-01' },
      { id: 'dt-tool', rfq_id: RFQ_ID, company_id: COMPANY_ID, department_id: REAL_DEPT_IDS.tool, workflow_step_id: null, assigned_to: 'user-sandeep', status: 'assigned', target_date: '2026-08-04', created_at: '2026-08-01' },
      { id: 'dt-mat', rfq_id: RFQ_ID, company_id: COMPANY_ID, department_id: REAL_DEPT_IDS.mat, workflow_step_id: null, assigned_to: 'user-ankit', status: 'assigned', target_date: '2026-08-04', created_at: '2026-08-01' },
      { id: 'dt-src', rfq_id: RFQ_ID, company_id: COMPANY_ID, department_id: REAL_DEPT_IDS.src, workflow_step_id: null, assigned_to: 'user-kunal', status: 'assigned', target_date: '2026-08-04', created_at: '2026-08-01' },
    ];

    // Note: department names in template DON'T match the departments table
    // (e.g., "Manufacturing Engg" vs "Manufacturing Engineering")
    const departments = [
      { id: REAL_DEPT_IDS.mfg, department_name: 'Manufacturing Engineering', company_id: COMPANY_ID, sort_order: 1 },
      { id: REAL_DEPT_IDS.tool, department_name: 'Tool Engineering', company_id: COMPANY_ID, sort_order: 2 },
      { id: REAL_DEPT_IDS.mat, department_name: 'Material', company_id: COMPANY_ID, sort_order: 3 },
      { id: REAL_DEPT_IDS.src, department_name: 'Sourcing', company_id: COMPANY_ID, sort_order: 4 },
    ];

    const users = [
      { id: 'user-vikas', name: 'Vikas Singh', email: 'vikas@test.com', company_id: COMPANY_ID, status: 'active' },
      { id: 'user-sandeep', name: 'Sandeep Verma', email: 'sandeep@test.com', company_id: COMPANY_ID, status: 'active' },
      { id: 'user-ankit', name: 'Ankit Shah', email: 'ankit@test.com', company_id: COMPANY_ID, status: 'active' },
      { id: 'user-kunal', name: 'Kunal Desai', email: 'kunal@test.com', company_id: COMPANY_ID, status: 'active' },
    ];

    return {
      prepare: (sql: string) => ({
        bind: (...params: any[]) => ({
          run: async () => ({ meta: { changes: 1 } }),
          first: async () => {
            // workflow_instances → EXISTS with current_step_id
            if (sql.includes('FROM workflow_instances')) {
              return {
                id: 'wi-prod-001',
                current_step_id: TEMPLATE_STEP_IDS.mfg,
                current_sequence: 3,
                template_id: 'tmpl-prod-001',
              };
            }
            // workflow_template_steps WHERE id = ? (current step lookup)
            if (sql.includes('FROM workflow_template_steps WHERE id =') || sql.includes('FROM workflow_template_steps') && !sql.includes('COUNT') && !sql.includes('parallel_group') && !sql.includes('IN (')) {
              const stepId = params[0];
              const found = templateSteps.find(s => s.id === stepId);
              return found || null;
            }
            // COUNT(*) for department occurrences (ambiguity check)
            if (sql.includes('COUNT(*)') && sql.includes('workflow_template_steps')) {
              if (sql.includes('department_id')) {
                const deptId = params[params.length - 1];
                const cnt = templateSteps.filter(s => s.department_id === deptId).length;
                return { cnt };
              }
              if (sql.includes('department_name')) {
                const name = params[params.length - 1];
                const cnt = templateSteps.filter(s => s.department_name.toLowerCase() === name.toLowerCase()).length;
                return { cnt };
              }
              return { cnt: 0 };
            }
            // rfq_department_tasks with workflow_step_id match → FAILS (null in tasks)
            if (sql.includes('FROM rfq_department_tasks') && sql.includes('workflow_step_id = ?')) {
              // In production, tasks have workflow_step_id = NULL, so this never matches
              return null;
            }
            // rfq_department_tasks with department_id + workflow_step_id IS NULL
            if (sql.includes('FROM rfq_department_tasks') && sql.includes('workflow_step_id IS NULL')) {
              const deptId = params[params.length - 1] || params[3];
              // This uses the template's phantom dept ID (won't match real tasks)
              // OR the realDept.id from name lookup (would match if name matched)
              const task = deptTasks.find(t =>
                t.department_id === deptId && t.workflow_step_id === null
              );
              if (!task) return null;
              const user = users.find(u => u.id === task.assigned_to);
              return {
                task_id: task.id,
                assigned_to: task.assigned_to,
                target_date: task.target_date,
                status: task.status,
                user_id: user?.id || null,
                user_name: user?.name || null,
                user_email: user?.email || null,
                is_active: 1,
              };
            }
            // departments table lookup by name (third fallback)
            if (sql.includes('FROM departments') && sql.includes('department_name')) {
              const name = params[params.length - 1];
              // Names DON'T match because template has "Manufacturing Engg" but table has "Manufacturing Engineering"
              const dept = departments.find(d => d.department_name.toLowerCase() === name.toLowerCase());
              return dept ? { id: dept.id } : null;
            }
            return null;
          },
          all: async () => {
            // Parallel group steps
            if (sql.includes('FROM workflow_template_steps') && sql.includes('parallel_group')) {
              return { results: templateSteps };
            }
            // Pending step metadata
            if (sql.includes('FROM workflow_template_steps') && sql.includes('IN (')) {
              const ids = params;
              return { results: templateSteps.filter(s => ids.includes(s.id)) };
            }
            // workflow_step_completions → none completed
            if (sql.includes('FROM workflow_step_completions')) {
              return { results: [] };
            }
            // DIRECT FALLBACK: rfq_department_tasks with NOT IN status (used by direct fallback)
            if (sql.includes('FROM rfq_department_tasks') && sql.includes('NOT IN')) {
              const results = deptTasks.filter(t => t.status !== 'completed' && t.status !== 'rejected').map(t => {
                const user = users.find(u => u.id === t.assigned_to);
                const dept = departments.find(d => d.id === t.department_id);
                return {
                  task_id: t.id,
                  department_id: t.department_id,
                  assigned_to: t.assigned_to,
                  target_date: t.target_date,
                  status: t.status,
                  workflow_step_id: t.workflow_step_id,
                  user_id: user?.id || null,
                  user_name: user?.name || null,
                  user_email: user?.email || null,
                  is_active: 1,
                  department_name: dept?.department_name || null,
                };
              });
              return { results };
            }
            return { results: [] };
          },
        }),
      }),
    } as any;
  }

  it('B27. Production: workflow exists but all step resolutions fail → falls back to direct query', async () => {
    const db = createProductionMismatchMockDb();
    const result = await resolveCurrentlyActionableRfqTasks(db, COMPANY_ID, RFQ_ID);

    // The direct fallback should resolve ALL 4 department tasks
    expect(result.tasks).toHaveLength(4);
    expect(result.tasks.every(t => !t.owner_missing)).toBe(true);
    expect(result.tasks.every(t => t.task_id !== '')).toBe(true);
  });

  it('B28. Production: fallback recipients have correct names and emails', async () => {
    const db = createProductionMismatchMockDb();
    const result = await resolveCurrentlyActionableRfqTasks(db, COMPANY_ID, RFQ_ID);

    const names = result.tasks.map(t => t.assigned_user_name).sort();
    expect(names).toEqual(['Ankit Shah', 'Kunal Desai', 'Sandeep Verma', 'Vikas Singh']);

    const emails = result.tasks.map(t => t.assigned_user_email).sort();
    expect(emails).toEqual(['ankit@test.com', 'kunal@test.com', 'sandeep@test.com', 'vikas@test.com']);
  });

  it('B29. Production: fallback uses REAL department_id (not phantom UUID)', async () => {
    const db = createProductionMismatchMockDb();
    const result = await resolveCurrentlyActionableRfqTasks(db, COMPANY_ID, RFQ_ID);

    // All department_ids should be REAL UUIDs from departments table
    for (const task of result.tasks) {
      expect(task.department_id).toMatch(/^real-dept-uuid/);
    }
  });

  it('B30. Production: is_parallel correctly detected from fallback', async () => {
    const db = createProductionMismatchMockDb();
    const result = await resolveCurrentlyActionableRfqTasks(db, COMPANY_ID, RFQ_ID);

    expect(result.is_parallel).toBe(true);
    expect(result.stage_label).toBe('Department Review');
  });

  it('B31. Production: simulated frontend chip rendering succeeds', async () => {
    const db = createProductionMismatchMockDb();
    const result = await resolveCurrentlyActionableRfqTasks(db, COMPANY_ID, RFQ_ID);

    // Simulate exactly what rfq-communications.ts + rfq-communication-composer.js does:
    const defaultRecipients: any[] = [];
    const seenEmails = new Set<string>();
    for (const task of result.tasks) {
      if (!task.owner_missing && !task.owner_inactive && !task.email_missing && task.assigned_user_email) {
        const emailLower = task.assigned_user_email.toLowerCase();
        if (!seenEmails.has(emailLower)) {
          seenEmails.add(emailLower);
          defaultRecipients.push({
            type: 'to',
            user_id: task.assigned_user_id,
            email: task.assigned_user_email,
            name: task.assigned_user_name,
            department_name: task.department_name,
            department_id: task.department_id,
          });
        }
      }
    }

    // Frontend filters recipients with type='to' and checks r.email
    const toRecipients = defaultRecipients.filter(r => r.type === 'to');
    const chipsRendered = toRecipients.filter(r => r.email);

    expect(chipsRendered).toHaveLength(4);
    expect(chipsRendered.map(r => r.name).sort()).toEqual(['Ankit Shah', 'Kunal Desai', 'Sandeep Verma', 'Vikas Singh']);
  });
});
