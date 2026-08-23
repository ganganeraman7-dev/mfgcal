# TPI-5: Transformation + Validation + Preview — Architecture

**Status:** Complete  
**Date:** 2026-08-20  
**Module:** Project Execution → Timeplan Import → TPI-5  
**Prerequisites:** TPI-0 through TPI-4 Complete  

---

## 1. Overview

TPI-5 implements the complete format-neutral pipeline between adapter output and execution readiness:

```
CanonicalTimeplan (from TPI-4)
        ↓
  TRANSFORMATION (normalize)
        ↓
  VALIDATION (check integrity)
        ↓
  PREVIEW (user confirmation)
        ↓
  READY FOR EXECUTION (TPI-6 boundary)
```

TPI-5 does NOT execute project changes. It ends at `ready` state.

---

## 2. Architecture Decisions

| Decision | Rationale |
|----------|-----------|
| Extend existing engines (not replace) | Validation and Preview engines from TPI-2 were extended |
| New Transformation Engine | No pre-existing normalization layer existed |
| Extend state machine (not rebuild) | Added `transforming` and `preview_ready` states |
| Store transformed_snapshot | Guarantees preview and TPI-6 use same data |
| Reuse existing audit mechanism | `logAudit()` with new action types |
| No format-specific logic | TPI-5 consumes only CanonicalTimeplan |
| Deterministic transformation | Same input always produces same output |

---

## 3. Pipeline Components

### 3.1 Transformation Engine

**File:** `src/lib/timeplan-import/import-transformation-engine.ts`

**Function:** `transformCanonicalTimeplan(timeplan) → TransformationResult`

Normalizations performed:
- Name trimming (whitespace)
- Date normalization (datetime → date-only YYYY-MM-DD)
- Duration normalization (milestone → 0, NaN → undefined)
- Percent complete clamping (0-100, rounding)
- Priority defaulting (invalid → 'medium')
- Status defaulting (invalid → 'not_started')
- Item type validation (invalid → 'TASK')
- Outline level fixing (< 1 → 1)
- Parent reference normalization ('' → null)
- Dependency deduplication (same pred/succ/type → keep first)
- Resource deduplication (same externalResourceId → keep first)

**Properties:**
- Deterministic: same input → same output
- Pure function: no DB access, no side effects
- Format-neutral: no Excel/XML logic

### 3.2 Validation Engine (Extended)

**File:** `src/lib/timeplan-import/import-validation-engine.ts`

**Function:** `validateCanonicalTimeplan(timeplan, options?) → CanonicalValidationResult`

TPI-5 additions:
- `EMPTY_TIMEPLAN` — no items (blocking)
- Self-parent detection (blocking)
- Circular parent detection via chain-walk (blocking)
- Invalid item type check (blocking)
- Self-dependency detection (blocking)
- Duplicate dependency detection (warning)
- Invalid dependency type check (blocking)
- Invalid lag detection (warning)
- Invalid outline level (warning)
- Invalid priority (warning)

### 3.3 Preview Engine (Extended)

**File:** `src/lib/timeplan-import/import-preview-engine.ts`

**Function:** `generateFullImportPreview(timeplan, validationResult, transformResult?) → FullImportPreview`

TPI-5 additions:
- Full task list (all items, not just samples)
- Full dependency list with resolved names
- ValidationStatus enum (`VALID` / `VALID_WITH_WARNINGS` / `INVALID`)
- Per-task error/warning attribution
- Transformation summary
- `determineValidationStatus()` helper

**Consistency Rule:** Preview is generated from the same transformed/validated representation that TPI-6 will consume.

---

## 4. State Machine Extension

```
uploaded → analyzing → mapping_required → transforming → validating → preview_ready → ready
                    ↘                  ↗                           ↗
                     transforming ────────────────────────────────
```

New states:
- `transforming` — normalization in progress
- `preview_ready` — validated, waiting for user confirmation

Transition rules:
```
analyzing      → mapping_required, transforming, validating, failed
mapping_required → transforming, validating, failed
transforming   → validating, failed
validating     → preview_ready, ready, failed
preview_ready  → ready, failed
```

---

## 5. API Actions (TPI-5)

| Action | Permission | Purpose |
|--------|-----------|---------|
| `validate` | `timeplan_import:create` | Run transformation + validation pipeline |
| `get_preview` | `timeplan_import:view` | Retrieve stored preview |
| `confirm_ready` | `timeplan_import:create` | Confirm preview, transition to `ready` |

---

## 6. Database Changes

**Migration:** `112_timeplan_import_tpi5.sql`

| Change | Type |
|--------|------|
| `validation_result TEXT` | New column on `timeplan_imports` |
| `transformed_snapshot TEXT` | New column on `timeplan_imports` |
| Status triggers | Allow `transforming` and `preview_ready` values |

---

## 7. Security Boundaries

- All TPI-5 operations use existing RBAC (`timeplan_import` resource)
- Company isolation enforced via `company_id` on all queries
- No `company_id` accepted from client payload
- Import ownership verified on every action
- No stack traces exposed in API responses
- Validation errors contain only user-friendly messages

---

## 8. Audit Events

| Event | When |
|-------|------|
| `timeplan_import.transformation_completed` | After successful transformation |
| `timeplan_import.validation_completed` | After validation passes |
| `timeplan_import.validation_failed` | After validation produces blocking errors |
| `timeplan_import.preview_generated` | After preview is generated |
| `timeplan_import.ready_for_execution` | After user confirms import |

---

## 9. Execution Boundary

**HARD STOP:** TPI-5 does NOT:
- Insert into `project_tasks`
- Create dependencies
- Assign users or departments
- Run scheduling
- Modify project data

The final TPI-5 state is `ready`. Execution belongs exclusively to TPI-6.

---

## 10. Testing

**File:** `tests/timeplan-import-tpi5-transformation-validation-preview.test.ts`

188 tests across 6 categories:
- Transformation (47 tests)
- Validation (55 tests)
- Preview (29 tests)
- State Machine (38 tests)
- Integration (5 tests)
- Format Neutrality (6 tests)

---

## 11. Deferred Work (TPI-6+)

- Actual import execution (`project_tasks` writes)
- Rollback mechanism
- Scheduling recalculation after import
- Resource/department resolution during execution
- Reconciliation with existing tasks (TPI-7)
- MPP binary format support (TPI-8)
