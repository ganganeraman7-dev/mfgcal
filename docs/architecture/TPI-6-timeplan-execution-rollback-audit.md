# TPI-6: Timeplan Execution + Rollback + Audit

## Architecture Documentation

**Phase:** TPI-6  
**Status:** Complete  
**Dependencies:** TPI-0 (Architecture), TPI-1 (Model), TPI-2 (Framework), TPI-3 (Adapters), TPI-4 (API/UI), TPI-5 (Transform/Validate/Preview)  
**Boundary:** TPI-7 (Reconciliation) NOT implemented here.

---

## 1. Execution Architecture

### Overview

TPI-6 is the production execution layer that takes a **confirmed CanonicalTimeplan** (from `transformed_snapshot`) and creates the corresponding MfgCal project data (tasks, hierarchy, dependencies, milestones).

### Pipeline Position

```
File Upload → Format Detection → Adapter Parse → CanonicalTimeplan
    → Transformation → Validation → Preview → User Confirm
    → [TPI-6] EXECUTION → Project Tasks + Dependencies
```

### Entry Point

```typescript
executeTimeplanImport(db, {
  importId, companyId, projectId, userId, userEmail, ipAddress
}): Promise<ServiceResult<ExecutionSummary>>
```

This is the **sole** API-level entry point for execution. It wraps the lower-level `executeImport()` function with:
- Precondition validation
- State transition (concurrency lock)
- Audit logging
- Failure handling

---

## 2. State Transitions

### Execution Lifecycle

```
preview_ready
    │ (user confirms)
    ▼
  ready
    │ (executeTimeplanImport called)
    │ ← atomic: WHERE status = 'ready'
    ▼
 importing
    │
    ├── success ──→ completed (terminal)
    │
    └── failure ──→ failed (terminal)
```

### Key Rules

| Rule | Implementation |
|------|---------------|
| Only `ready` can enter `importing` | State machine enforced in VALID_TRANSITIONS |
| `preview_ready` cannot execute directly | Must go through `ready` first |
| `completed` cannot execute again | Terminal state, no outbound transitions |
| `importing` cannot execute concurrently | Optimistic concurrency on state transition |
| `failed` leaves no partial data | db.batch() atomic rollback |

---

## 3. Transaction Boundary

### Strategy: D1 `db.batch()` Atomic Transaction

All core data writes occur in a **single** `db.batch()` call:

```
┌─────────────────────────────────────────────┐
│  db.batch([                                  │
│    ...taskInsertStatements,      // Phase A  │
│    ...dependencyInsertStatements, // Phase B │
│    ...milestoneInsertStatements,  // Phase C │
│  ])                                          │
└─────────────────────────────────────────────┘
```

**If any statement fails → entire batch rolls back → zero records written.**

### Non-Critical Follow-Up (Separate Batch)

After core writes succeed, a second batch handles:
- Project metadata updates (external_source, total_tasks)
- Timeline event creation
- Scheduling engine updates (planned dates)

Failure of this second batch produces **warnings** but does NOT roll back core data.

### Failure Matrix

| Failure Point | Result | Data State |
|--------------|--------|------------|
| Precondition check | Error returned, no state change | Clean |
| State transition (concurrency) | Error returned | Clean |
| Core batch (tasks/deps/milestones) | Atomic rollback, status → failed | Clean |
| Scheduling batch | Warning, core data intact | Tasks exist, scheduling incomplete |
| Metadata batch | Warning, core data intact | Tasks exist, metadata missing |

---

## 4. Task Mapping

### CanonicalTimeplanItem → project_tasks

| Canonical Field | project_tasks Column | Notes |
|----------------|---------------------|-------|
| name | task_name | Required |
| itemType = MILESTONE | is_milestone = 1 | |
| itemType = SUMMARY_TASK | duration = 0 | Roll-up only |
| startDate | planned_start | YYYY-MM-DD |
| finishDate | planned_finish | YYYY-MM-DD |
| durationDays | estimated_duration_days | 0 for milestones/summaries |
| percentComplete | progress_percentage | 0-100 |
| priority | priority | low/medium/high/critical |
| status | status | not_started/in_progress/completed/skipped/blocked |
| constraintType | constraint_type | none/MSO/MFO/SNET/FNLT |
| constraintDate | constraint_date | YYYY-MM-DD |
| baseline.baselineStart | baseline_start | |
| baseline.baselineFinish | baseline_finish | |
| baseline.baselineDurationDays | baseline_duration | |
| description | description | |
| category | category | |
| externalSource | external_source | Format provenance |
| externalTaskId | external_task_id | Source identity for TPI-7 |
| (options.importId) | import_id | Execution identity |
| (generated) | task_code | IMP-001, IMP-002, ... |
| (literal) | activity_source | 'imported' |

### Generated Fields

- `id`: Random 21-char alphanumeric
- `task_code`: `IMP-{sequenceNo padded to 3 digits}`
- `sequence_no`: Continues from existing project task max
- `sort_order`: `sequence_no * 10`

---

## 5. Hierarchy Mapping

### Two-Pass Strategy

**Phase A:** Create all task records. Build `canonicalId → database_task_id` map.

**Phase B:** Resolve `parentCanonicalId` using the map. Set `parent_task_id` in the INSERT.

Since items are processed in order and parents typically appear before children in a well-structured timeplan, parent resolution works in a single pass. If a parent has not been encountered yet (out-of-order items), a warning is produced and the task is placed at root level.

### Resolution Rules

| Scenario | Behavior |
|----------|----------|
| parentCanonicalId = null | Root task (parent_task_id = null) |
| parentCanonicalId found in map | parent_task_id = resolved DB ID |
| parentCanonicalId NOT found | Warning produced, placed at root |

---

## 6. Dependency Mapping

### CanonicalTimeplanDependency → project_task_dependencies

| Canonical Field | DB Column |
|----------------|-----------|
| predecessorCanonicalId → resolved | predecessor_task_id |
| successorCanonicalId → resolved | successor_task_id |
| type | dependency_type (FS/SS/FF/SF) |
| lagDays | lag_days (positive = delay, negative = lead) |

### Resolution

Dependencies are created **after** all tasks exist in the batch. Uses the same `canonicalId → database_task_id` map.

If predecessor or successor cannot be resolved → dependency is **skipped** (not failed), and a warning is added.

---

## 7. External ID Preservation (TPI-7 Foundation)

Every imported task retains:

| Field | Purpose |
|-------|---------|
| `import_id` | Links to timeplan_imports.id — identifies which execution created this task |
| `external_task_id` | Original ID from source file (MSP UID, Excel row ID, etc.) |
| `external_source` | Format of origin (excel, microsoft_project_xml) |
| `activity_source` = 'imported' | Distinguishes from template/manual tasks |

These fields enable TPI-7 reconciliation to:
1. Find all tasks from a specific import
2. Match imported tasks to their source counterparts
3. Determine which tasks need updating vs. creating

---

## 8. Idempotency

### Mechanism: Atomic State Transition

```sql
UPDATE timeplan_imports 
SET status = 'importing' 
WHERE id = ? AND company_id = ? AND status = 'ready'
```

This single atomic SQL statement is the idempotency guard:
- If `status` is already `importing` (another request won) → 0 rows affected → error returned
- If `status` is `completed` (already done) → rejected at precondition check
- If `status` is `ready` → transition succeeds → this request owns the execution

### What's Prevented

- Double-click creates duplicate tasks ❌
- Page refresh triggers re-execution ❌  
- Multiple tabs execute same import ❌
- Concurrent API requests both succeed ❌

---

## 9. Concurrency Protection

### Optimistic Concurrency in `transitionImportStatus()`

```typescript
const result = await db.prepare(`
  UPDATE timeplan_imports
  SET status = ?, ...
  WHERE id = ? AND company_id = ? AND status = ?  // ← guard
`).bind(newStatus, ..., currentStatus).run();

if (result.meta.changes === 0) {
  return { success: false, error: 'Concurrent modification detected' };
}
```

Only ONE request can successfully transition `ready → importing`. All others receive a structured error response.

---

## 10. Rollback

### Primary: D1 Batch Transaction Rollback

If `db.batch()` throws (any SQL constraint violation, disk error, etc.):
- **Zero records** are committed to the database
- The import is marked as `failed` with the error reason
- An audit event `execution_failed` is recorded

### Secondary: Import ID Tracking

Even in edge cases where the batch guarantee might not hold (theoretical), all created records carry the `import_id`. This enables:
- Identification of all records from a specific execution
- Manual cleanup if ever needed (not expected with batch guarantee)

### What Is NOT Implemented (Intentionally)

- ❌ Generic "delete all project tasks" endpoint
- ❌ Manual rollback API
- ❌ Partial rollback (remove some tasks, keep others)

Rollback is strictly scoped to the atomic batch transaction.

---

## 11. Audit Events

### TPI-6 Audit Actions

| Action | When | Key Context |
|--------|------|-------------|
| `timeplan_import.execution_started` | After state → `importing` | project_id, tasks_count, dependencies_count |
| `timeplan_import.execution_completed` | After state → `completed` | tasks_created, dependencies_created, milestones_created, duration_ms |
| `timeplan_import.execution_failed` | After state → `failed` | reason, duration_ms |

### Pre-Existing Audit Events (Used by TPI-6)

| Action | When |
|--------|------|
| `timeplan_import.confirmed` | Inside executeImport() before task creation |
| `timeplan_import.completed` | Inside executeImport() after task creation |
| `timeplan_import.ready_for_execution` | When user confirms (handleConfirmReady) |

### Audit Record Contents

Every audit entry includes: `userId`, `userEmail`, `action`, `entityType` (timeplan_import), `entityId` (import_id), `newValue` (structured context JSON), `ipAddress`.

---

## 12. Security

### Enforced at Every Level

| Check | Location |
|-------|----------|
| Authentication | API middleware (locals.user) |
| RBAC (timeplan_import:create) | API handler switch case |
| Company isolation (job) | getImportJob(db, **companyId**, importId) |
| Company isolation (project) | WHERE company_id = ? on project lookup |
| State validation | Precondition checks in executeTimeplanImport |
| No client-controlled company_id | Derived from authenticated session |

### What's Never Trusted from Client

- company_id (always from session)
- Status assertions (always verified server-side)
- Snapshot content (read from database, not from request)

---

## 13. Failure Behavior

### User-Facing Error Messages

All error messages are user-safe:
- "Import not found"
- "Import is in 'X' state, expected 'ready'"
- "Project not found or does not belong to this company"
- "No transformed snapshot available"
- "Failed to parse transformed snapshot"
- "Import has validation errors"
- "Concurrent execution detected"
- "Import execution failed"

### Internal Logging

Technical details (SQL errors, stack traces) are logged to `console.error` with `[TPI-6]` prefix for debugging. Never exposed to client.

---

## 14. TPI-7 Boundary

### What TPI-6 Provides for TPI-7

- `external_task_id` on every imported task
- `external_source` identifying format origin
- `import_id` linking tasks to their import job
- `activity_source = 'imported'` distinguishing imported tasks
- Index: `idx_project_tasks_external(company_id, external_source, external_task_id)`
- Index: `idx_project_tasks_import(import_id)`

### What TPI-6 Does NOT Implement

- ❌ Matching imported tasks to existing tasks
- ❌ Update/reconciliation logic
- ❌ Fuzzy name matching
- ❌ Conflict resolution strategies
- ❌ Merge/overwrite policies
- ❌ Re-import detection

---

## 15. Known Limitations

1. **Scheduling warnings are non-blocking**: If the scheduling engine fails after task creation, tasks exist without computed dates. This is acceptable — scheduling can be re-triggered.

2. **Parent resolution is order-dependent**: If a child appears before its parent in the canonical items array, the parent won't be found. The transformation engine (TPI-5) should ensure proper ordering.

3. **No resource assignment**: Resources in CanonicalTimeplan are preserved in the snapshot but not written to any database table (MfgCal doesn't have a resource assignment schema matching external formats).

4. **Task code format**: Generated as `IMP-001`, `IMP-002`, etc. sequential within the project. If a project already has IMP-prefixed codes from a prior import, codes will still be unique due to the sequence counter.

5. **Single-project scope**: Each execution targets exactly one project. Bulk cross-project import is not supported.

---

## 16. API Reference

### POST /workspace/api/timeplan-import

#### Execute Action

```json
{
  "action": "execute",
  "import_id": "string (required)",
  "project_id": "string (required)"
}
```

#### Success Response (200)

```json
{
  "success": true,
  "data": {
    "id": "import_id",
    "status": "completed",
    "execution_summary": {
      "importId": "string",
      "projectId": "string",
      "companyId": "string",
      "tasksCreated": 42,
      "summaryTasksCreated": 5,
      "milestonesCreated": 8,
      "dependenciesCreated": 35,
      "resourceCount": 0,
      "executionDurationMs": 1234,
      "snapshotIdentity": "microsoft_project_xml:schedule.xml",
      "completedAt": "2026-01-15T10:30:00.000Z",
      "schedulingCompleted": true,
      "warnings": []
    },
    "message": "Timeplan imported successfully: 42 tasks, 35 dependencies, 8 milestones created."
  }
}
```

#### Error Response (409)

```json
{
  "success": false,
  "error": "Import is in 'importing' state, expected 'ready'. Cannot execute."
}
```

---

## 17. File Inventory

### Modified Files

| File | Change |
|------|--------|
| `src/lib/audit.ts` | Added 4 execution lifecycle audit actions |
| `src/lib/timeplan-import/import-execution-service.ts` | Added ExecutionSummary, executeTimeplanImport() wrapper |
| `src/pages/workspace/api/timeplan-import.ts` | Added 'execute' action + handleExecute() |
| `public/js/timeplan-import-ui.js` | Execution flow after confirm, success/failure display |

### New Files

| File | Purpose |
|------|---------|
| `tests/timeplan-import-tpi6-execution.test.ts` | Comprehensive TPI-6 test suite (70+ tests) |
| `docs/architecture/TPI-6-timeplan-execution-rollback-audit.md` | This document |

### No New Migrations

TPI-6 uses existing schema. All required columns (`external_source`, `external_task_id`, `import_id`, `activity_source`) were added in Migration 111.
