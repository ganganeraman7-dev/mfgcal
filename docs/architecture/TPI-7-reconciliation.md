# TPI-7: Reconciliation / Update Existing Timeplans — Architecture

## Purpose

TPI-7 adds deterministic reconciliation of a newly imported/validated timeplan against an EXISTING MfgCal project timeplan. It enables incremental updates without destroying manually-made changes.

## Architecture

```
Existing MfgCal Timeplan (CURRENT)
        +
Previous Import Snapshot (BASELINE)
        +
New Validated CanonicalTimeplan (INCOMING)
        ↓
TPI-7 Reconciliation Engine
        ↓
Deterministic Change Set (ReconciliationResult)
        ↓
User Review (Preview UI)
        ↓
Explicit Confirmation
        ↓
Atomic Apply (db.batch())
        ↓
Audit Trail
        ↓
Updated MfgCal Timeplan
```

## Identity Strategy

**Primary matching key:** `external_source` + `external_task_id`

These values are established during TPI-6 execution (first import) and stored on `project_tasks`.

- **Excel:** `external_source = 'excel'`, `external_task_id = 'excel-id-{value}'`
- **MS Project XML:** `external_source = 'microsoft_project_xml'`, `external_task_id = 'xml-uid-{UID}'`

### Rules
- NO fuzzy matching
- NO task name matching
- Tasks without external identity → classified as `UNMATCHED`
- Duplicate external identities → generate warnings

## Three-Way Comparison

```
BASELINE (previous import's transformed_snapshot)
    vs
CURRENT (live project_tasks at reconciliation time)
    vs
INCOMING (new import's transformed_snapshot)
```

### Decision Matrix

| BASELINE | CURRENT | INCOMING | Decision |
|----------|---------|----------|----------|
| A | A | B | Safe UPDATE (only source changed) |
| A | B | A | UNCHANGED (only local changed, keep it) |
| A | B | C | CONFLICT (both changed) |
| A | A | A | UNCHANGED (nothing changed) |

If no BASELINE available (first reconciliation), falls back to two-way (CURRENT vs INCOMING) which is less safe but documented.

## Change Categories

| Action | Description |
|--------|-------------|
| `CREATE` | New task, no existing match by external identity |
| `UPDATE` | Matched task with field differences |
| `UNCHANGED` | Matched task, all reconcilable fields equivalent |
| `REMOVE` | Existing imported task absent from new source |
| `UNMATCHED` | Cannot be safely matched (missing identity) |
| `CONFLICT` | Identity collision or manual-change conflict |

## Hierarchy Reconciliation

1. Build complete canonicalId → existing task ID map first
2. Then resolve hierarchy updates
3. Detect: parent unchanged, parent changed, newly parented, task becoming root
4. Prevent: self-parenting, circular references, invalid parent references

## Dependency Reconciliation

Dependencies are reconciled separately from task records:

- Only compares dependencies between imported tasks (same source)
- Detects: added, removed, modified (type change, lag change), unchanged
- Supports: FS, SS, FF, SF dependency types
- Preserves lag semantics
- No duplicate dependencies created
- No unrelated dependencies deleted

## Deletion / Removal Safety

**Only** tasks meeting ALL criteria are removal candidates:
- `activity_source = 'imported'`
- `external_source` matches the incoming source
- `external_task_id` is not null
- Not present in the new incoming source

**NEVER removed:**
- Manually-created tasks (`activity_source = 'manual'`)
- Template tasks (`activity_source = 'template'`)
- Tasks from a different import source
- Tasks with null external identity

## Conflict Handling

Conflicts block application. The UI shows:
- Which tasks have conflicts
- The specific fields in conflict
- The baseline, current, and incoming values
- Requires resolution before "Apply" is enabled

## Transaction Strategy

All reconciliation changes are applied in a **single `db.batch()` call**:
- Task creates
- Task updates
- Task removals (with FK cleanup)
- Dependency adds/updates/removes
- Milestone creates/removes

If ANY statement fails, D1 rolls back the entire batch — zero partial state.

## Concurrency Strategy

1. **State machine guard:** Optimistic `WHERE status = 'reconciliation_confirmed'` on the state transition to `'updating'`
2. **Second request fails:** If another tab/user attempts to apply simultaneously, the state transition returns 0 rows affected → error
3. **Idempotency:** `update_completed` state blocks re-application. Second apply attempt returns error.

## Audit Strategy

Reuses `src/lib/audit.ts` with 5 new actions:

| Action | When |
|--------|------|
| `timeplan_import.reconciliation_started` | Reconciliation computation begins |
| `timeplan_import.reconciliation_generated` | Result computed and persisted |
| `timeplan_import.reconciliation_confirmed` | User confirms the change set |
| `timeplan_import.reconciliation_applied` | Changes applied (or started) |
| `timeplan_import.reconciliation_failed` | Computation or application failed |

## Security

- Every operation derives `company_id` from authenticated session
- `import.company_id = session.company_id` verified
- `project.company_id = session.company_id` verified
- `import.project_id = requested project` verified
- RBAC: `timeplan_import:create` for mutations, `timeplan_import:view` for reads
- No new permissions introduced (existing permissions sufficient)
- No cross-company task lookup
- No cross-project task update

## API

Extends `POST /workspace/api/timeplan-import` with 4 new actions:

| Action | Purpose | Permission |
|--------|---------|------------|
| `reconcile` | Run reconciliation against project | `timeplan_import:create` |
| `get_reconciliation` | Retrieve stored result | `timeplan_import:view` |
| `confirm_reconciliation` | Confirm proposed changes | `timeplan_import:create` |
| `apply_reconciliation` | Atomically apply changes | `timeplan_import:create` |

## UI

Extends the existing import UI with:
- Reconciliation trigger from completed import history
- Reconciliation preview (summary + detailed changes)
- Change category visualization (new/modified/removed/conflicts)
- Dependency change display
- Explicit confirmation gate (blocks on conflicts)
- Apply progress indicator
- Success/failure result display

## State Machine Extension

```
completed → reconciling → reconciliation_ready → reconciliation_confirmed → updating → update_completed
                                              ↓                                        ↓
                                           reconciling (re-run)                   update_failed → reconciling (retry)
```

New states added to `timeplan_imports.status`:
- `reconciling`
- `reconciliation_ready`
- `reconciliation_confirmed`
- `updating`
- `update_completed`
- `update_failed`

## Database Migration (113)

New columns on `timeplan_imports`:
- `reconciliation_snapshot` (TEXT/JSON) — full reconciliation result
- `reconciliation_summary` (TEXT/JSON) — summary counts
- `reconciliation_status` (TEXT) — reconciliation lifecycle
- `reconciliation_confirmed_at` (TEXT) — confirmation timestamp
- `reconciliation_applied_at` (TEXT) — application timestamp

## Limitations

1. **Three-way requires previous import:** First reconciliation against a project with only manually-created tasks uses two-way comparison (less safe)
2. **No conflict auto-resolution:** Conflicts require manual resolution outside the system (re-export from source with correct data)
3. **No partial apply:** Cannot apply only some changes from the reconciliation (all or nothing)
4. **Row-based Excel IDs fragile:** Excel imports using row-based IDs break if rows are inserted/deleted between imports
5. **No scheduling re-run:** After reconciliation apply, the scheduling engine is not automatically re-run (separate operation)
6. **No resource reconciliation:** Resource/assignment changes are not reconciled (beyond department/owner raw fields)

## Deferred Work (TPI-8)

The following are explicitly NOT implemented in TPI-7:
- MPP binary parser / .mpp support
- AI/fuzzy matching
- Conflict auto-resolution UI
- Resource management subsystem
- New scheduling algorithm
- Production rollout automation
- UAT framework
- Partial reconciliation (cherry-pick changes)
- Scheduling engine re-run after reconciliation

## Files

### New Files
- `src/lib/timeplan-import/reconciliation-types.ts` — Type definitions
- `src/lib/timeplan-import/reconciliation-engine.ts` — Pure deterministic engine
- `src/lib/timeplan-import/reconciliation-apply-service.ts` — Atomic apply
- `src/lib/timeplan-import/reconciliation-service.ts` — Orchestration layer
- `migrations/113_timeplan_import_tpi7_reconciliation.sql` — Schema extension
- `public/js/timeplan-reconciliation-ui.js` — Preview/confirm UI
- `tests/timeplan-import-tpi7-reconciliation.test.ts` — Test suite (42 tests)

### Modified Files
- `src/lib/audit.ts` — 5 new audit actions
- `src/lib/timeplan-import/types.ts` — 6 new status values
- `src/lib/timeplan-import/import-job-service.ts` — Extended state machine
- `src/lib/timeplan-import/index.ts` — New module exports
- `src/pages/workspace/api/timeplan-import.ts` — 4 new API actions
