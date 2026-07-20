# Multi-Industry Refactor — Architecture Specification

**Status:** Approved  
**Date:** 2026-07-15  
**Author:** Raman Gangane  
**Objective:** Make the entire RFQ pipeline template-driven so any industry (rubber, plastics, automotive, etc.) can configure their own departments and workflow without code changes.

---

## Executive Summary

The workflow template UI already exists (`/workspace/settings/workflow-templates/`). Companies can create templates, add/remove departments, set parallel/sequential types, and configure groups. **But the backend ignores it** — all 5 core consumers still read from hardcoded constants in `rbac.ts` and `ownership-matrix.ts`.

This refactor wires those 5 consumers to read from the template table instead. No new UI needed. No new schema needed. Just make the existing template actually drive the system.

**Result:** Adding a department in the template UI automatically creates its review page, work queue entry, dashboard, permissions, and notifications — zero code changes per department.

---

## Key Decisions Made

| Decision | Choice | Rationale |
|----------|--------|-----------|
| Rewrite vs Refactor | Refactor | 60% of code is already industry-agnostic. Only the identity/routing layer needs change. |
| Separate app vs same codebase | Same codebase | Avoids double maintenance. Feature flag isolates new behavior. |
| Long-lived branch vs main | Main branch with feature flag | Short-lived feature branches merged frequently. No merge hell. |
| New schema vs use existing | Use existing template tables | Template UI + DB already built. Just wire consumers to it. |
| KPI per department name vs stage type | Stage type | 5 profiles (intake/technical/reviewer/pricing/approval) mapped by position in template, not name. |
| access_type storage | Keep as string code | Department code from template becomes the access_type. No migration needed for existing data. |
| Deployment strategy | Deploy daily, flag controls visibility | Flag OFF = old behavior. Flag ON = new behavior. Per-company switchover. |

---

## Current State (What Exists)

### Template UI (DONE)
- URL: `/workspace/settings/workflow-templates/`
- Create new templates with name, manufacturing process, description
- Add/remove department steps
- Set Sequential or Parallel type per step
- Set group numbers for parallel departments
- Configure sequence order
- Set default template
- Department dropdown per step

### Template DB Schema (DONE)
Tables already exist:
- `workflow_templates` — template metadata (id, company_id, name, is_default, etc.)
- `workflow_template_stages` — individual stages (template_id, department name, type, group, sequence)
- `departments` — company departments (id, company_id, department_code, department_name, etc.)

### What's Hardcoded (THE PROBLEM)

| File | What's hardcoded |
|------|-----------------|
| `src/lib/rbac.ts` | `AccessType` enum (10 fixed values), `ASSIGNABLE_ACCESS_TYPES`, `ACCESS_TYPE_LABELS` |
| `src/lib/workflow/ownership-matrix.ts` | `WORKFLOW_MATRIX` — stage→owner mapping, `STAGE_OWNER_ACCESS_TYPE_MAP` |
| `src/lib/workflow/permissions.ts` | Reads from `STAGE_OWNER_ACCESS_TYPE_MAP` to determine who can act |
| `src/lib/work-queue.ts` | `PARALLEL_REVIEW_ACCESS_TYPES = new Set([...4 strings...])` |
| `src/pages/workspace/index.astro` | if/else chain on access_type strings for dashboard routing |
| `src/pages/workspace/rfqs/[id]/index.astro` | 20+ hardcoded conditionals for section rendering |
| `src/pages/workspace/rfqs/[id]/documents/` | 12 separate endpoint files, one per department |
| `src/pages/workspace/settings/team.astro` | Dropdown from hardcoded `ASSIGNABLE_ACCESS_TYPES` array |
| `src/lib/departments.ts` | `DEFAULT_DEPARTMENTS` always seeds sheet metal set |

---

## Risk Map

### 🔴 CRITICAL — Will Break If Changed Without Replacement

1. **Work Queue stops showing tasks** — `PARALLEL_REVIEW_ACCESS_TYPES` set in `work-queue.ts` (~line 153)
2. **Permissions returns empty actions** — `STAGE_OWNER_ACCESS_TYPE` in `permissions.ts` (~line 54)
3. **RFQ detail page sections disappear** — hardcoded `isDeptReviewer` checks in `rfqs/[id]/index.astro`
4. **Dashboard routing breaks** — if/else chain in `workspace/index.astro` (lines 26-55)

### 🟠 HIGH — Will Silently Malfunction

5. **Document access 403 errors** — 12 endpoints check specific access_type strings
6. **Work queue scoping wrong** — `STAGE_OWNER_ACCESS_TYPE_MAP` drives queue filtering
7. **"Waiting on" shows raw code** — hardcoded display-name map in RFQ detail page

### 🟡 MODERATE — Works But With Quirks

8. **Default departments wrong for new companies** — `ensureDefaultDepartments` always seeds sheet metal
9. **Demo seed creates irrelevant users** — hardcoded manufacturing roles
10. **Team settings shows fixed dropdown** — `ASSIGNABLE_ACCESS_TYPES` array

### 🟢 LOW — Won't Break

11. Workflow template creation — already generic
12. Timeline API — already reads template
13. Task creation in service.ts — reads department_id, doesn't check names
14. Task transitions — checks status only, no department awareness

---

## Feature Flag Design

### Flag: `use_dynamic_workflow`

**Storage:** Column on `companies` table (or a `company_settings` table).

```sql
ALTER TABLE companies ADD COLUMN use_dynamic_workflow INTEGER NOT NULL DEFAULT 0;
```

### Usage Pattern (every consumer):

```typescript
async function useDynamicWorkflow(db: D1Database, companyId: string): Promise<boolean> {
  const row = await db.prepare(
    `SELECT use_dynamic_workflow FROM companies WHERE id = ?`
  ).bind(companyId).first<{ use_dynamic_workflow: number }>();
  return row?.use_dynamic_workflow === 1;
}
```

### In each consumer:

```typescript
// Example: work-queue.ts
if (await useDynamicWorkflow(db, companyId)) {
  // NEW PATH: read from template
  const parallelDepts = await getParallelDepartmentsFromTemplate(db, companyId);
  if (parallelDepts.some(d => d.department_code === accessType)) {
    return loadParallelReviewQueue(db, user, accessType, today);
  }
} else {
  // OLD PATH: hardcoded (unchanged)
  const PARALLEL_REVIEW_ACCESS_TYPES = new Set([
    'manufacturing_engineering', 'tool_engineering', 'material', 'sourcing'
  ]);
  if (PARALLEL_REVIEW_ACCESS_TYPES.has(accessType)) {
    return loadParallelReviewQueue(db, user, accessType, today);
  }
}
```

### Rollout:

1. Deploy with flag OFF for all companies → zero impact
2. Flip ON for test company → validate
3. Flip ON per company one by one
4. When all ON and validated → remove flag + delete old paths (task #11)

### Rollback:

Flip flag OFF → instant revert to old behavior. No deploy needed.

---

## Architecture: Generic Department Endpoint

### Before (12 separate files):
```
documents/mfg-review.ts
documents/tool-eng-review.ts
documents/material-review.ts
documents/sourcing-review.ts
documents/customer-pricing.ts
documents/management-review.ts
documents/pd-consolidation.ts
... (12 total)
```

### After (1 generic file):
```
documents/[stage].ts
```

### Logic:
```typescript
// src/pages/workspace/rfqs/[id]/documents/[stage].ts

export async function POST({ params, request, locals }) {
  const { id: rfqId, stage } = params;
  const { user, db, companyId } = locals;

  // 1. Validate stage exists in this company's template
  const stageConfig = await getTemplateStage(db, companyId, stage);
  if (!stageConfig) return json({ error: 'Stage not found' }, 404);

  // 2. Check user owns this stage
  const userAccessType = resolveAccessType(user);
  if (userAccessType !== stageConfig.owner_access_type && userAccessType !== 'admin') {
    return json({ error: 'Forbidden' }, 403);
  }

  // 3. Handle upload/download/list (same logic for all departments)
  // ... generic document handling ...
}
```

---

## Architecture: Dynamic RFQ Detail Page

### Before:
```typescript
const isDeptReviewer = ['manufacturing_engineering', 'tool_engineering', 'material', 'sourcing'].includes(userAccessType);

// ... 500 lines later ...
if (userAccessType === 'customer_pricing') { /* render pricing section */ }
if (userAccessType === 'manufacturing_engineering') { /* render MFG section */ }
```

### After:
```typescript
// Get all stages from this RFQ's template
const templateStages = await getTemplateStages(db, companyId);
const parallelStages = templateStages.filter(s => s.type === 'parallel');
const userStage = templateStages.find(s => s.owner_access_type === userAccessType);

// Render sections dynamically
const isDeptReviewer = parallelStages.some(s => s.owner_access_type === userAccessType);

// Each section rendered in a loop:
for (const stage of templateStages) {
  if (stage.owner_access_type === userAccessType || userAccessType === 'admin') {
    // Render this stage's section (upload area, forms, submit button)
  }
}
```

---

## Architecture: KPI Profiles by Stage Type

### Profile Assignment Logic:

```typescript
function getKpiProfile(templateStages: TemplateStage[], userAccessType: string): KpiProfile {
  const userStage = templateStages.find(s => s.owner_access_type === userAccessType);
  if (!userStage) return 'generic';

  // First sequential stage = intake (BD equivalent)
  const sequentialStages = templateStages.filter(s => s.type === 'sequential');
  if (userStage === sequentialStages[0]) return 'intake';

  // Second sequential stage = technical (PD equivalent)
  if (userStage === sequentialStages[1]) return 'technical';

  // Parallel stages = reviewer
  if (userStage.type === 'parallel') return 'reviewer';

  // Sequential after parallel but before last = pricing
  const lastSeq = sequentialStages[sequentialStages.length - 1];
  const secondLastSeq = sequentialStages[sequentialStages.length - 2];
  if (userStage === secondLastSeq) return 'pricing';

  // Last sequential = approval
  if (userStage === lastSeq) return 'approval';

  return 'generic';
}
```

### KPI Queries per Profile:

| Profile | Metrics |
|---------|---------|
| `intake` | RFQs created, conversion rate, revenue won/lost, avg cycle time |
| `technical` | RFQs reviewed, avg review time, clarifications raised |
| `reviewer` | Tasks pending, avg completion time, rejection rate |
| `pricing` | Quotes prepared, avg pricing time, margin % |
| `approval` | Approvals pending, approval rate, avg decision time |
| `generic` | Basic counts (assigned, completed, pending) |

---

## Architecture: Dynamic Team Management Dropdown

### Before:
```typescript
const options = ASSIGNABLE_ACCESS_TYPES; // hardcoded 10 values from rbac.ts
```

### After:
```typescript
const systemRoles = ['admin', 'management', 'read_only']; // always available
const templateDepts = await getTemplateDepartments(db, companyId);
const options = [
  ...systemRoles,
  ...templateDepts.map(d => ({ code: d.department_code, label: d.department_name }))
];
```

---

## Template Service API (New Module)

**File:** `src/lib/workflow/template-service.ts`

```typescript
/** Get the company's default active template */
export async function getActiveTemplate(db: D1Database, companyId: string): Promise<Template | null>

/** Get all stages for a company's active template */
export async function getTemplateStages(db: D1Database, companyId: string): Promise<TemplateStage[]>

/** Get a specific stage by code */
export async function getTemplateStage(db: D1Database, companyId: string, stageCode: string): Promise<TemplateStage | null>

/** Get parallel departments from template */
export async function getParallelDepartments(db: D1Database, companyId: string): Promise<TemplateStage[]>

/** Check if an access_type corresponds to a parallel review department */
export async function isReviewDepartment(db: D1Database, companyId: string, accessType: string): Promise<boolean>

/** Get the owner access_type for a given stage */
export async function getStageOwner(db: D1Database, companyId: string, stageCode: string): Promise<string | null>

/** Get department display name from template */
export async function getDepartmentLabel(db: D1Database, companyId: string, accessType: string): Promise<string>

/** Get KPI profile for a user based on their position in template */
export async function getKpiProfile(db: D1Database, companyId: string, accessType: string): Promise<KpiProfile>

/** Check feature flag */
export async function useDynamicWorkflow(db: D1Database, companyId: string): Promise<boolean>
```

---

## Execution Order (Safest First)

| Order | Task # | What | Effort | Risk if broken |
|-------|--------|------|--------|----------------|
| 1st | #13 | Architecture spec (THIS DOCUMENT) | 1 day | None |
| 2nd | #14 | Feature flag + template-service.ts | 1 day | None (flag OFF) |
| 3rd | #1 | Generic `[department].ts` endpoint | 2-3 days | Only doc upload |
| 4th | #8 | Consolidate remaining doc endpoints | 2-3 days | Only doc upload |
| 5th | #6 | "Waiting on" labels from template | 0.5 day | Display only |
| 6th | #7 | Team Management dropdown dynamic | 0.5 day | Settings page only |
| 7th | #9 | ensureDefaultDepartments template-aware | 1 day | New signups only |
| 8th | #2 | Work queue reads from template | 1-2 days | Task visibility |
| 9th | #5 | RFQ detail page dynamic sections | 2-3 days | One page |
| 10th | #12 | KPI profiles by stage type | 1-2 days | Dashboard metrics |
| 11th | #4 | Dashboard routing from template | 1 day | Home page |
| 12th | #3 | Permissions from template | 1-2 days | ⚠️ ALL workflow actions |
| 13th | #10 | Testing + parallel run validation | 2-3 days | — |
| 14th | #11 | Cleanup: delete old code | 1 day | None (already validated) |
| 15th | #15 | Fully template-driven workflow engine (dynamic stage order) | 3-5 days | ⚠️ ALL workflow transitions |

**Total estimated effort: ~4 weeks**

---

## Git Strategy

- Work on **main branch** (or short-lived feature branches merged within 1-3 days)
- Branch naming: `feat/generic-department-endpoint`, `feat/dynamic-work-queue`, etc.
- Deploy daily — feature flag keeps changes invisible
- No long-lived branches
- Each task = one PR

---

## Backward Compatibility Guarantees

1. **Existing companies continue working identically** until flag is flipped ON
2. **No data migration required** — access_type strings stay the same
3. **Template seeded for existing companies** — their current setup is already in the template table
4. **Rollback is instant** — flip flag OFF, old path runs
5. **No breaking API changes** — same endpoints, same responses, just different internal logic

---

## Future Modules (Enabled After Refactor)

Once complete, the same template engine supports:
- **Engineering Change Requests (ECR)** — different stages, same engine
- **Vendor Approvals** — different departments, same engine
- **Tool Development Tracking** — different workflow, same engine
- **Project Tracking** — same permission/routing/queue patterns

Each module just needs its own template type. The engine, permissions, work queue, and dashboard all work automatically.

---

---

## Task #15 – Fully Template-Driven Workflow Engine

Replace the remaining hardcoded RFQ pipeline (`new → reviewing → parallel_review → consolidation → costing → management_review → quote_ready → quote_sent`) with a workflow engine that executes the ordered steps defined in the selected workflow template. Workflow templates become the single source of truth for stage sequence, parallel groups, approvals, ownership, and transitions while preserving backward compatibility for existing manufacturing workflows.

### Scope

- Pipeline status codes become dynamic (generated from template steps, not a fixed enum)
- `advanceWorkflow()` reads the next stage from the template instead of a hardcoded transition map
- Parallel groups execute based on template `is_parallel` + `parallel_group` configuration
- Approval gates (e.g. management review) are defined by template step properties
- Stage ownership is fully resolved from template sequence positions
- All status-dependent logic (guards, validations, auto-transitions) reads from template

### Prerequisite Tasks

Must be completed first: #3 (Permissions), #4 (Dashboard routing), #12 (KPI profiles), #10 (Testing)

### Risk

⚠️ **CRITICAL** — This touches every workflow transition in the system. Requires extensive parallel-run validation before flag-on for any company.

---

## Resume Instructions

If chat history is cleared, use this prompt:
```
Read /docs/architecture/multi-industry-refactor.md — this is the 
multi-industry refactor plan. Check task list status and continue 
where we left off.
```

To check what's done:
```
Check task list and tell me what's done and what's next.
```

To delete old code after validation:
```
All companies validated with flag ON. Do task #11: remove feature flag, 
delete old hardcoded paths, keep only template-driven code.
```


---

## Phase 1: Screen Key Architecture (Post Task #15)

**Date:** 2026-07-20
**Status:** Implementing

### Problem

After Task #15 (dynamic workflow engine), the same department can appear at different workflow stages requiring different UIs. Example: "Commercial" at step 5 (cost sheets) vs step 7 (quotation form). The engine sets `rfq.status = department_slug`, and `resolveEffectiveStatus` maps by department name — but when the same department appears twice, there's no way to distinguish which UI to render.

### Solution: `screen_key` on `workflow_template_steps`

Each workflow step declares WHAT screen/UI to render via a `screen_key` field. This separates:
- **WHO** performs the step → `department_id` / `department_name`
- **WHEN** it happens → `sequence`
- **WHAT** UI to render → `screen_key`

### Schema Change

```sql
ALTER TABLE workflow_template_steps ADD COLUMN screen_key TEXT NOT NULL DEFAULT 'document_review';
-- Also removes UNIQUE(template_id, department_id) to allow same dept multiple times.
```

### Built-in Screen Keys (Phase 1)

| screen_key | UI Rendered | Legacy effectiveStatus |
|---|---|---|
| `intake_form` | RFQ creation, customer assignment, target dates | `new` |
| `document_review` | Document upload, checklist, submit (generic) | `reviewing` |
| `consolidation` | Merged review summary, annotations, handoff | `consolidation` |
| `cost_entry` | Cost sheets, pricing docs, commercial data entry | `costing` |
| `quote_preparation` | Quote Value, Currency, Validity, Terms, PDF, Send | `quote_ready` |
| `management_approval` | View-only summary, Approve/Reject/Send-back | `management_review` |
| `submission` | Send to customer, email, finalize | `quote_sent` |

### Resolution Logic

`resolveEffectiveStatus(db, companyId, rawStatus, rfqId?)`:
1. If rawStatus is already a legacy status → return as-is
2. If rfqId provided → lookup `workflow_instances.current_step_id` → get step's `screen_key` → map via `SCREEN_KEY_TO_LEGACY_STATUS`
3. Fallback: match rawStatus against department names in template → use step's `screen_key`
4. Deprecated fallback: canonical access_type mapping + positional inference

### Example: Manufacturing Template (8-step)

| Seq | Department | screen_key |
|---|---|---|
| 1 | Business Development | `intake_form` |
| 2 | Product Development | `document_review` |
| 3 | Manufacturing Engineering | `document_review` |
| 3 | Mold Engineer | `document_review` |
| 4 | Product Development | `consolidation` |
| 5 | Commercial | `cost_entry` |
| 6 | Management | `management_approval` |
| 7 | Commercial | `quote_preparation` |
| 8 | Business Development | `submission` |

### Key Principles

1. **Engine is blind** — The workflow engine does NOT interpret `screen_key`. It only manages progression, sequence, and parallel groups.
2. **UI resolves from screen_key** — The rendering layer reads `screen_key` to determine which component/section to display.
3. **Same department, different screens** — Commercial at step 5 gets cost_entry form; Commercial at step 7 gets quotation form.
4. **Backward compatible** — Legacy workflows (flag OFF) ignore screen_key entirely. The `resolveEffectiveStatus` fallback chain handles pre-migration data.
5. **Extensible** — New screen_keys can be registered without engine changes.

### Migration Files

- `071_workflow_step_screen_key.sql` — Adds column, rebuilds table without UNIQUE(template_id, department_id)
- `072_seed_screen_keys.sql` — Seeds existing templates with correct screen_keys based on responsibility + position

### Future Evolution (NOT implemented now)

- **Phase 2:** Screen Templates with Action Profile, Validation Profile, Document Profile
- **Phase 3:** Admin-configurable Screen Templates (no-code form builder)
