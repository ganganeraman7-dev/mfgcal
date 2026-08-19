# TPI-1: Canonical Timeplan Model — Architecture Documentation

**Status:** Complete  
**Date:** 2026-08-19  
**Module:** Project Execution → Timeplan Import → Canonical Model  
**Prerequisites:** TPI-0 (Architecture Assessment) Approved  
**Phase:** Foundation

---

## 1. Canonical Model Overview

The Canonical Timeplan Model is the **single intermediate representation** that ALL supported external timeplan formats produce. It sits between format-specific adapters and MfgCal's existing project execution infrastructure.

```
Excel (.xlsx/.xls) ─→ Excel Adapter ─────→┐
                                           │
MPP (.mpp) ────────→ MPP Adapter ─────────→├─→ CanonicalTimeplan ─→ MfgCal Project Model
                                           │
Project XML (.xml) → XML Adapter ─────────→┘
```

### Design Principles

1. **ONE canonical representation** — No format-specific task tables
2. **Strongly typed** — No `any`, no arbitrary JSON for core fields
3. **Reuses existing types** — DependencyType, ConstraintType, priority, status from existing codebase
4. **Required vs optional is explicit** — Missing data is `undefined`, never invented
5. **External identity preserved** — Enables reconciliation across re-imports
6. **Hierarchy is explicit** — Parent references + outline levels (no hidden assumptions)

---

## 2. Field Definitions

### CanonicalTimeplan (Top-Level)

| Field | Type | Required | Description |
|-------|------|----------|-------------|
| source | CanonicalSourceMetadata | ✅ | Import source metadata (file, format, import ID) |
| project | CanonicalTimeplanProject | ✅ | Project-level information from source |
| items | CanonicalTimeplanItem[] | ✅ | All tasks/summaries/milestones (flat list, hierarchy via references) |
| dependencies | CanonicalTimeplanDependency[] | ✅ | All dependencies between items |
| resources | CanonicalTimeplanResource[] | ✅ | Resources/owners from source |
| calendar | CanonicalCalendarInfo | ❌ | Calendar info (MPP/XML only, advisory in V1) |

### CanonicalSourceMetadata

| Field | Type | Required | Description |
|-------|------|----------|-------------|
| format | ImportSourceFormat | ✅ | 'excel' \| 'microsoft_project_mpp' \| 'microsoft_project_xml' |
| fileName | string | ✅ | Original file name |
| fileSize | number | ✅ | File size in bytes |
| importId | string | ✅ | Links to timeplan_imports table |
| sourceApplication | string | ❌ | Application version (e.g., "Microsoft Project 2021") |
| sourceLastModified | string | ❌ | Source file last modified (ISO 8601) |
| rawRecordCount | number | ✅ | Raw record count before filtering |

### CanonicalTimeplanProject

| Field | Type | Required | Description |
|-------|------|----------|-------------|
| externalSource | ImportSourceFormat | ✅ | Format identifier |
| externalProjectId | string | ❌ | Project ID from source (MPP GUID, XML GUID, Excel: derived) |
| projectName | string | ❌ | Project title |
| projectStart | string | ❌ | ISO 8601 date |
| projectFinish | string | ❌ | ISO 8601 date |
| manager | string | ❌ | Project manager/author |
| calendarName | string | ❌ | Calendar name from source |
| properties | Record<string, string> | ❌ | Additional metadata |

### CanonicalTimeplanItem

| Field | Type | Required | Description |
|-------|------|----------|-------------|
| canonicalId | string | ✅ | Unique ID within this timeplan (adapter-generated) |
| externalTaskId | string | ✅ | External ID from source (deterministic) |
| externalTaskIdSecondary | string | ❌ | Secondary ID (e.g., MPP ID vs UID) |
| externalSource | ImportSourceFormat | ✅ | Source format |
| wbs | string | ❌ | WBS code (e.g., "1.2.3") |
| outlineLevel | number | ✅ | Hierarchy depth (1 = top-level) |
| parentCanonicalId | string \| null | ✅ | Parent item reference (null = root) |
| itemType | CanonicalItemType | ✅ | TASK \| SUMMARY_TASK \| MILESTONE |
| name | string | ✅ | Task name (must not be empty) |
| description | string | ❌ | Notes/description |
| category | string | ❌ | Category/group |
| startDate | string | ❌ | Planned start (ISO 8601: YYYY-MM-DD) |
| finishDate | string | ❌ | Planned finish (ISO 8601: YYYY-MM-DD) |
| durationDays | number | ❌ | Duration in working days (normalized) |
| durationUnit | CanonicalDurationUnit | ❌ | Original unit for audit |
| percentComplete | number | ❌ | 0–100 integer |
| priority | CanonicalPriority | ❌ | low \| medium \| high \| critical |
| status | CanonicalTaskStatus | ❌ | not_started \| in_progress \| completed \| skipped \| blocked |
| constraintType | ConstraintType | ❌ | none \| MSO \| MFO \| SNET \| FNLT |
| constraintDate | string | ❌ | ISO 8601 date |
| departmentRaw | string | ❌ | Raw department name (resolved later) |
| ownerRaw | string | ❌ | Raw owner name (resolved later) |
| resourceAssignments | CanonicalResourceAssignment[] | ❌ | Resource assignments |
| baseline | CanonicalTimeplanBaseline | ❌ | Baseline schedule data |
| sourceRow | number | ❌ | Original position in source (1-based) |
| customFields | Record<string, unknown> | ❌ | Source-specific fields |

### CanonicalTimeplanDependency

| Field | Type | Required | Description |
|-------|------|----------|-------------|
| predecessorCanonicalId | string | ✅ | Predecessor item canonicalId |
| successorCanonicalId | string | ✅ | Successor item canonicalId |
| type | DependencyType | ✅ | FS \| SS \| FF \| SF |
| lagDays | number | ✅ | Lag in working days (+ = delay, - = lead) |
| lagUnit | CanonicalLagUnit | ❌ | Original unit for audit |

---

## 3. Type Definitions

All types are defined in `src/lib/timeplan-import/types.ts`.

### Reused Types (from existing MfgCal codebase)

| Type | Source | Values |
|------|--------|--------|
| DependencyType | `src/lib/dependency/types.ts` | 'FS' \| 'SS' \| 'FF' \| 'SF' |
| ConstraintType | `src/lib/scheduling/constraint-types.ts` | 'none' \| 'MSO' \| 'MFO' \| 'SNET' \| 'FNLT' |
| ServiceResult<T> | `src/lib/project/types.ts` | Standard success/error pattern |

### New Types (TPI-1)

| Type | Purpose |
|------|---------|
| ImportSourceFormat | Source format discriminator |
| CanonicalItemType | TASK \| SUMMARY_TASK \| MILESTONE |
| CanonicalDurationUnit | days \| hours \| weeks \| months |
| CanonicalLagUnit | days \| hours \| weeks \| percent |
| CanonicalPriority | low \| medium \| high \| critical |
| CanonicalTaskStatus | not_started \| in_progress \| completed \| skipped \| blocked |
| ImportJobStatus | Full state machine for import jobs |
| ExternalIdStrategy | source_uid \| row_based \| mapped_column |

---

## 4. External Identity Strategy

### Deterministic ID Requirements

External task IDs **must be deterministic**: the same source file imported multiple times produces identical external_task_id values.

### Strategy by Format

| Format | Strategy | ID Format | Stability |
|--------|----------|-----------|-----------|
| MPP (.mpp) | source_uid | `mpp-uid-{UID}` | Stable across saves in MS Project |
| Project XML (.xml) | source_uid | `xml-uid-{UID}` | Stable (same UID as MPP) |
| Excel (.xlsx/.xls) — no ID column | row_based | `excel-row-{dataRowIndex}` | Breaks if rows inserted/deleted |
| Excel (.xlsx/.xls) — mapped column | mapped_column | `excel-id-{value}` | Stable if mapped column is stable |

### Excel Limitations

Excel has **no inherent stable task ID**. Row-based IDs are deterministic for an unchanged file but break if rows are inserted or deleted between imports. Users should map a WBS or Task ID column for reconciliation scenarios.

### Configuration

```typescript
interface ExternalIdConfig {
  strategy: ExternalIdStrategy;    // How IDs are generated
  idColumnName?: string;           // For mapped_column strategy
  prefix: string;                  // Applied to all generated IDs
}
```

---

## 5. Hierarchy Model

### Representation

Hierarchy is expressed via two complementary mechanisms:

1. **`outlineLevel`** — Depth indicator (1 = top-level, 2 = child of 1, etc.)
2. **`parentCanonicalId`** — Direct parent reference (null = root)

Adapters construct parentCanonicalId from source hierarchy:
- **MPP/XML**: Explicit parent task references
- **Excel**: Derived from outline level column or indentation

### Item Types and Hierarchy

| Item Type | Can Be Parent | Can Be Child | Duration |
|-----------|:---:|:---:|----------|
| SUMMARY_TASK | ✅ | ✅ | Derived from children |
| TASK | ❌ | ✅ | Own duration |
| MILESTONE | ❌ | ✅ | Zero |

### Example

```
Level 1: Design (SUMMARY_TASK, parentCanonicalId: null)
  Level 2: Concept Design (TASK, parentCanonicalId: "design")
  Level 2: Detailed Design (TASK, parentCanonicalId: "design")
Level 1: Tooling (SUMMARY_TASK, parentCanonicalId: null)
  Level 2: Tool Design (TASK, parentCanonicalId: "tooling")
  Level 2: Tool Manufacturing (TASK, parentCanonicalId: "tooling")
Level 1: SOP (MILESTONE, parentCanonicalId: null)
```

---

## 6. Dependency Model

### Supported Types

All four standard dependency types are supported, reusing the existing `DependencyType` from `src/lib/dependency/types.ts`:

| Type | Name | Meaning |
|------|------|---------|
| FS | Finish-to-Start | Successor starts after predecessor finishes |
| SS | Start-to-Start | Both start together (with optional lag) |
| FF | Finish-to-Finish | Both finish together (with optional lag) |
| SF | Start-to-Finish | Successor finishes when predecessor starts |

### Lag

- Positive lag = delay/gap between linked activities
- Negative lag = lead/overlap (successor can start before normal trigger)
- All lag is normalized to **working days** regardless of source representation
- Original lag unit preserved in `lagUnit` for traceability

### Dependency Resolution

Canonical dependencies reference items by `canonicalId`. During import execution (TPI-2+), these are resolved to native MfgCal `project_tasks.id` values.

The existing Dependency Engine (`src/lib/dependency/`) handles:
- Cycle detection
- Topological sorting
- Graph validation

**The canonical model does NOT build a second dependency engine.**

---

## 7. Baseline Model

### Fields

| Field | Type | Maps To |
|-------|------|---------|
| baselineStart | string (ISO 8601) | project_tasks.baseline_start |
| baselineFinish | string (ISO 8601) | project_tasks.baseline_finish |
| baselineDurationDays | number | project_tasks.baseline_duration |

### Behavior

- Baseline is **optional** (not all sources provide it)
- Partial baselines are valid (e.g., only start available)
- Missing baseline fields are `undefined` (never invented)
- Baseline values map directly to existing columns from migration 106

---

## 8. Source Normalization

### Normalization Contracts

Adapters normalize source-specific representations into canonical values:

| Aspect | Excel | MPP/XML | Canonical |
|--------|-------|---------|-----------|
| Duration | "10 days", "2 weeks" | "PT80H0M0S" | `durationDays: 10` |
| Dates | 01/09/2026, 2026-09-01, 44805 (serial) | 2026-09-01T08:00:00 | `"2026-09-01"` (ISO 8601 YYYY-MM-DD) |
| Priority | High, H, 1, 500 | Priority field (0-1000) | `"high"` (low/medium/high/critical) |
| Status | Done, Complete, 100% | PercentComplete=100 + Status field | `"completed"` |
| Constraint | ASAP, SNET, etc. | ConstraintType field | `"SNET"` (none/MSO/MFO/SNET/FNLT) |
| Lag | "2d", "+2 days" | "PT16H0M0S" | `lagDays: 2` |

### What TPI-1 Defines (Contract)

TPI-1 defines the **target representation** for normalization. The actual parsing and normalization logic is implemented by adapters in TPI-2 (Excel), TPI-3 (MPP), and TPI-4 (Project XML).

---

## 9. MfgCal Mapping Boundary

### Canonical → project_tasks

| Canonical Field | → | project_tasks Column |
|-----------------|---|---------------------|
| name | → | task_name |
| description | → | description |
| itemType=MILESTONE | → | is_milestone = 1 |
| itemType=SUMMARY_TASK | → | parent with children, is_milestone = 0 |
| parentCanonicalId (resolved) | → | parent_task_id |
| startDate | → | planned_start |
| finishDate | → | planned_finish |
| durationDays | → | estimated_duration_days |
| percentComplete | → | progress_percentage |
| priority | → | priority |
| status | → | status |
| constraintType | → | constraint_type |
| constraintDate | → | constraint_date |
| departmentRaw (resolved) | → | assigned_department |
| ownerRaw (resolved) | → | assigned_user_id |
| category | → | category |
| externalSource | → | external_source (NEW) |
| externalTaskId | → | external_task_id (NEW) |
| source.importId | → | import_id (NEW) |
| baseline.baselineStart | → | baseline_start |
| baseline.baselineFinish | → | baseline_finish |
| baseline.baselineDurationDays | → | baseline_duration |
| (generated) | → | task_code |
| (calculated) | → | sequence_no, sort_order |
| 'imported' | → | activity_source |

### Canonical → project_task_dependencies

| Canonical Field | → | Column |
|-----------------|---|--------|
| predecessorCanonicalId (resolved) | → | predecessor_task_id |
| successorCanonicalId (resolved) | → | successor_task_id |
| type | → | dependency_type |
| lagDays | → | lag_days |

### Canonical → projects

| Canonical Field | → | Column |
|-----------------|---|--------|
| project.externalSource | → | external_source (NEW) |
| project.externalProjectId | → | external_project_id (NEW) |
| source.importId | → | import_id (NEW) |

---

## 10. Validation Contract

### Blocking Errors (Import Cannot Proceed)

| Code | Condition |
|------|-----------|
| MISSING_TASK_NAME | Item has empty/null name |
| INVALID_DATE_FORMAT | Date cannot be parsed as ISO 8601 |
| FINISH_BEFORE_START | finishDate < startDate |
| INVALID_HIERARCHY | parentCanonicalId references non-existent item |
| DUPLICATE_EXTERNAL_ID | Two items share the same externalTaskId |
| INVALID_DEPENDENCY_REFERENCE | Dependency references non-existent canonicalId |
| CIRCULAR_DEPENDENCY | Dependency graph contains a cycle |
| INVALID_PERCENT_COMPLETE | Value outside 0–100 range |
| INVALID_DURATION | Negative duration on a non-milestone |

### Warnings (Import Can Proceed with Acknowledgment)

| Code | Condition |
|------|-----------|
| UNKNOWN_DEPARTMENT | departmentRaw doesn't match company departments |
| UNKNOWN_OWNER | ownerRaw doesn't match company users |
| MISSING_DURATION | Task has no duration specified |
| MISSING_DATES | Task has neither start nor finish date |
| MISSING_DEPENDENCY | Task has no predecessors or successors |
| UNSUPPORTED_FEATURE | Source uses a feature not supported in V1 |
| ORPHANED_DEPENDENCY | Dependency type only partially resolves |
| SUMMARY_TASK_WITH_DURATION | Summary task has explicit duration (unusual) |

### Implementation Note

The full validation engine is implemented in **TPI-7**. TPI-1 defines the contract (error codes, severity, structure) that TPI-7 must satisfy.

---

## 11. Reconciliation Requirements

### For Future Re-Import (TPI-10)

The canonical model preserves all information needed for reconciliation:

1. **externalTaskId** — Match imported tasks across re-imports
2. **externalSource** — Identify task origin
3. **import_id** — Group tasks by import for rollback
4. **externalProjectId** — Match project across imports

### Reconciliation Strategy (Defined Now, Implemented Later)

When the same file is re-imported:
1. Match items by `external_source + external_task_id`
2. Determine: new / updated / deleted / unchanged
3. Apply user-selected merge strategy
4. Preserve audit trail of all changes

### Why Deterministic IDs Matter

If IDs change between imports, reconciliation becomes impossible. This is why TPI-1 mandates deterministic external ID generation (see Section 4).

---

## 12. Future Adapter Requirements

### Adapter Contract (Defined in TPI-1, Implemented in TPI-2+)

Each adapter must:
1. Accept a raw file buffer
2. Produce a `CanonicalTimeplan` with all available information
3. Generate deterministic external IDs
4. Normalize dates to ISO 8601 (YYYY-MM-DD)
5. Normalize durations to working days
6. Normalize priorities to low/medium/high/critical
7. Normalize statuses to not_started/in_progress/completed/skipped/blocked
8. Construct hierarchy (parentCanonicalId) from source structure
9. NOT access the database or external services (pure transformation)
10. NOT throw on missing optional data (use undefined)

### V1 Adapters Required

| Adapter | Formats | Phase |
|---------|---------|-------|
| Excel Adapter | .xlsx, .xls | TPI-2 |
| MPP Adapter | .mpp | TPI-3 |
| Project XML Adapter | .xml | TPI-4 |

### NOT in V1

- CSV
- Primavera P6
- Generic XML
- Any AI/ML-based parsing

---

## 13. Database Impact

### New Tables (Migration 111)

| Table | Purpose | Rows Expected |
|-------|---------|---------------|
| timeplan_imports | Import job tracking (state machine) | 10s per project |
| timeplan_import_errors | Per-item errors/warnings per import | 0–100s per import |
| timeplan_import_profiles | Reusable column mapping profiles | 1–10 per company |
| timeplan_import_profile_mappings | Field mappings within a profile | 5–20 per profile |

### Column Additions

| Table | Column | Type | Purpose |
|-------|--------|------|---------|
| project_tasks | external_source | TEXT (nullable) | Source format identifier |
| project_tasks | external_task_id | TEXT (nullable) | External identifier for reconciliation |
| project_tasks | import_id | TEXT (nullable, FK) | Links to timeplan_imports |
| projects | external_source | TEXT (nullable) | Source format identifier |
| projects | external_project_id | TEXT (nullable) | External project identifier |
| projects | import_id | TEXT (nullable, FK) | Links to timeplan_imports |

### Constraint Extension

| Table | Column | Change |
|-------|--------|--------|
| project_tasks | activity_source | Extended to accept 'imported' via validation triggers |

### Indexes Added

- `idx_project_tasks_external` — Compound index for reconciliation queries
- `idx_project_tasks_import` — Find all tasks from a specific import
- `idx_projects_external` — Find projects by external identity
- `idx_projects_import` — Find projects by import

All indexes are partial (WHERE IS NOT NULL) to avoid bloating the index for non-imported data.

---

## 14. Testing Strategy

### Test File

`tests/timeplan-import-canonical-model.test.ts` — 88 tests covering:

| Category | Tests | Coverage |
|----------|-------|----------|
| Constants & valid values | 7 | All enums, limits, extensions |
| Basic task | 5 | Minimal task, schedule fields, assignment, custom fields |
| Summary task | 3 | itemType, parent-child, non-ordinary |
| Milestone | 3 | Zero duration, distinctness, hierarchy participation |
| Nested hierarchy | 3 | Spec example, deep nesting, WBS codes |
| FS dependency | 2 | Basic, compatibility with existing engine |
| SS dependency | 2 | Basic, with lag |
| FF dependency | 2 | Basic, negative lag |
| SF dependency | 1 | Basic |
| Dependency lag | 5 | Positive, negative, zero, unit preservation, normalization |
| Baseline | 4 | Full, optional, partial, column alignment |
| Constraints | 6 | MSO, MFO, SNET, FNLT, none, type alignment |
| Percent complete | 5 | 0%, 50%, 100%, optional, column alignment |
| External identity | 5 | Task identity, source metadata, project, provenance struct, traceable |
| Missing optionals | 5 | Minimal task, no invention, minimal project, minimal source, empty arrays |
| Multi-format | 4 | Excel=MPP structure, XML structure, duration normalization, date normalization |
| Deterministic IDs | 6 | MPP, XML, Excel row, Excel mapped, same-file, config |
| Invalid structures | 10 | All error/warning codes, validation result structure |
| Complete timeplan | 2 | Manufacturing project (7 items, 4 deps, resources, calendar), resource assignments |
| MfgCal mapping | 4 | Field mapping, dependency mapping, not-replace, activity_source |
| Import status | 3 | All states, initial state, terminal states |

### Backward Compatibility Verification

Full test suite: **115 files, 7,749 tests, 0 failures**.

No existing tests modified. No existing behavior changed.

---

## Architecture Decisions

| Decision | Rationale |
|----------|-----------|
| Single canonical model (not per-format) | Prevents N×M complexity; one mapping boundary |
| Items in flat list with parent references | Matches project_tasks pattern; simpler than nested tree |
| Reuse DependencyType, ConstraintType | No competing type definitions; direct compatibility |
| Readonly interfaces | Canonical model is immutable after adapter produces it |
| No DB access in canonical model | Pure data structure; separation of concerns |
| Deterministic external IDs | Required for reconciliation (TPI-10) |
| Optional fields as `undefined` | Never invent data; explicit about what source provides |
| Triggers for activity_source extension | SQLite doesn't support ALTER COLUMN; triggers are safe |
| Partial indexes for new columns | Zero performance impact on non-imported data |
