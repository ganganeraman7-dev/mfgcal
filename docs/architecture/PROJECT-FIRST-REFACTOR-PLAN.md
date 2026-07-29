# Architecture Refactor Plan: Project-First Hierarchy

**Status:** ✅ IMPLEMENTED  
**Date:** 2026-07-29  
**Author:** Kiro (Architecture Investigation)  
**Requested By:** Raman Gangane  
**Scope:** Correct the RFQ→Project assumption to Project→RFQ throughout the platform  
**Implementation Date:** 2026-07-29  

---

## Executive Summary

**Good news:** The data model and service layer are 90% correct already.

The existing `rfqs.project_id → projects(id)` foreign key IS the correct direction. All services (timeline, pipeline, workflow, reminders, notifications) already resolve team ownership via `rfqs.project_id → project_team_mappings`. No schema inversion is needed.

The refactor is primarily:
1. Making `project_id` REQUIRED on RFQs (currently optional)
2. Adding `customer_id` to the projects table (currently missing)
3. Updating UI flow and text to reflect "Project First" lifecycle
4. Removing the `source_rfq_id` concept (projects don't come from RFQs)
5. Adding an "RFQs" tab to the Project detail page

**Estimated effort:** Low-to-Medium. No destructive schema changes. No service logic rewrites.

---

## 1. Current Hierarchy

```
Customer (independent)
    ↓
RFQ created (project_id = OPTIONAL)
    ↓
RFQ Workflow (team resolved from project_team_mappings IF project_id set)
    ↓
Won
    ↓
[PLANNED but never implemented] Create Project from Won RFQ
    ↓
Project Execution (separate workspace)
```

**Current assumptions baked into the codebase:**
- "A Project is always created from a Won RFQ. No other entry point exists." (architecture doc)
- RFQ creation UI says "Link to Project" with "No project" as default option
- Settings pages say "When an RFQ is won, suggest Project Template for project creation"
- `source_rfq_id` in service interface (hardcoded `null`, never implemented)
- Demo seed creates projects independently and randomly assigns ~60% of RFQs to them

**What already works correctly:**
- `rfqs.project_id` FK points TO projects (correct direction)
- All services resolve team from `project_team_mappings` via `rfqs.project_id`
- Project creation is fully independent (no RFQ dependency)
- Project has its own workspace with KPIs, milestones, activities, documents, comments
- Navigation: RFQ → Project link works, Project → RFQ link is missing

---

## 2. Required Hierarchy

```
Customer
    ↓
Create Project (with customer_id, team, calendar)
    ↓
Project = Planning Workspace
    ↓
Create RFQ under the Project (project_id REQUIRED)
    ↓
RFQ Workflow (team auto-resolved from project)
    ↓
Won
    ↓
Start Project Execution (transition planning → active)
    ↓
Project = Execution Workspace
```

**Project has two phases:**

| Phase | Status | Contains |
|-------|--------|----------|
| Planning | `planning` | Project Info, Customer, Team, Documents, Comments, RFQs, Notes |
| Execution | `active` | All planning data PLUS: Milestones, Activities, Scheduling, KPIs, Progress |

**Key rules:**
- A Project MUST exist before an RFQ is created
- A Project always has a customer (`customer_id` NOT NULL)
- An RFQ always belongs to a Project (`project_id` NOT NULL)
- Multiple RFQs can belong to one Project
- "Won" triggers transition from Planning → Execution (not project creation)
- Team mapping is per-project (already implemented correctly)

---

## 3. Database Changes

### 3.1 Add `customer_id` to projects table

```sql
-- Migration 091: Project-First Architecture — Add customer_id to projects
ALTER TABLE projects ADD COLUMN customer_id TEXT REFERENCES customers(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS idx_projects_customer ON projects(customer_id);
```

**Impact:** Low. New column, nullable initially for backward compatibility with existing demo data.

### 3.2 Make `rfqs.project_id` NOT NULL (enforced at application level)

The SQLite `project_id` column already exists. D1 doesn't support `ALTER COLUMN ... SET NOT NULL`. 

**Strategy:** Enforce at the application layer. The DB column remains nullable for existing data, but all creation paths will REQUIRE it.

```sql
-- Migration 091: Add check for new RFQs (application-enforced, not DB-enforced)
-- No schema change needed. The rfqs.project_id column already exists.
-- Enforcement is done in:
--   1. src/pages/workspace/rfqs/new.astro (validation)
--   2. API endpoints that create RFQs
```

### 3.3 Add `project_id` to notifications table (optional, for future project-level events)

```sql
ALTER TABLE notifications ADD COLUMN project_id TEXT REFERENCES projects(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS idx_notifications_project ON notifications(project_id);
```

### 3.4 Remove `source_rfq_id` concept

No DB change needed — it was never added to the schema. Only exists in the TypeScript interface.

### 3.5 Backfill existing data

```sql
-- Backfill customer_id on projects from their linked RFQs
UPDATE projects SET customer_id = (
  SELECT DISTINCT r.customer_id FROM rfqs r 
  WHERE r.project_id = projects.id AND r.customer_id IS NOT NULL 
  LIMIT 1
) WHERE customer_id IS NULL;
```

---

## 4. API Changes

### 4.1 Timeline API (`src/pages/workspace/api/timeline.ts`)

| Change | Impact |
|--------|--------|
| Remove fallback "find default project" logic (lines 32-37) | Low — project_id will always be provided |
| `action: 'calculate'` — project_id becomes REQUIRED parameter | Low |

**Current:** Falls back to first project in company if no project_id provided.  
**After:** Returns error if project_id is missing.

### 4.2 Project Instances API (`src/pages/workspace/api/project-instances.ts`)

| Change | Impact |
|--------|--------|
| `createProjectFromTemplate` — accept `customer_id` parameter | Low |
| Remove any "from RFQ" creation path (doesn't exist yet) | None |

### 4.3 Project Detail API (`src/pages/workspace/api/project-detail.ts`)

| Change | Impact |
|--------|--------|
| Return linked RFQs in project detail response | Low — add new query |
| Remove `source_rfq_id` from response interface | Low |

### 4.4 RFQ Project Template Mapping API

| Change | Impact |
|--------|--------|
| Rename concept: "When Won, suggest template" → "Project template determines execution structure" | Text only |
| Keep the mapping table as-is (it maps workflow templates to project templates) | None |

### 4.5 No changes needed

- `rfq-pipeline.ts` — Already reads `rfqs.project_id` correctly ✓
- `workflow/service.ts` — Already resolves from `rfqs.project_id` ✓  
- `reminders/service.ts` — Already reads `rfqs.project_id` for escalation ✓
- `work-queue.ts` — Already JOINs `rfqs.project_id` to projects ✓
- `project-documents.ts` — Already uses `project_id` directly ✓

---

## 5. UI Changes

### 5.1 RFQ Creation (`src/pages/workspace/rfqs/new.astro`)

| # | Change | Effort |
|---|--------|--------|
| 1 | Change "Link to Project" label → "Project *" (required) | Trivial |
| 2 | Remove `<option value="">No project</option>` | Trivial |
| 3 | Add validation: `if (!project_id) errors.project_id = 'Project is required'` | Trivial |
| 4 | When project is selected, auto-populate customer from project's customer_id | Low |
| 5 | Disable customer selector (inherited from project) or validate match | Low |

### 5.2 Project Creation (`src/pages/workspace/projects/new.astro`)

| # | Change | Effort |
|---|--------|--------|
| 1 | Add "Customer *" required selector (Step 1) | Low |
| 2 | Save customer_id on project creation | Trivial |
| 3 | Update description text to reflect "planning workspace" concept | Trivial |

### 5.3 Project Detail (`src/pages/workspace/projects/[id]/index.astro`)

| # | Change | Effort |
|---|--------|--------|
| 1 | Add "RFQs" tab showing all RFQs linked to this project | Medium |
| 2 | Add "New RFQ" button (links to `/workspace/rfqs/new/?project_id=X`) | Trivial |
| 3 | Show customer name in project header | Trivial |
| 4 | Remove "View RFQ" button that uses `source_rfq_id` (line 163-164) | Trivial |
| 5 | Show project phase indicator: "Planning" vs "Execution" | Low |

### 5.4 Project List (`src/pages/workspace/projects/index.astro`)

| # | Change | Effort |
|---|--------|--------|
| 1 | Add customer_name column to project cards | Low |
| 2 | Add RFQ count badge per project | Low |

### 5.5 Settings Pages

| # | File | Change |
|---|------|--------|
| 1 | `settings/index.astro` | "Templates are used to create projects from Won RFQs" → "Templates define project execution structure" |
| 2 | `settings/rfq-project-mapping.astro` | "When an RFQ is won" → "When a project transitions to execution, the workflow template determines the execution structure" |
| 3 | `settings/project-templates.astro` | "create projects from Won RFQs" → "define execution structure for projects" |

### 5.6 Navigation Flow

**Current flow:** Dashboard → RFQs → New RFQ (optionally pick project)  
**New flow:** Dashboard → Projects → Project Detail → New RFQ (project pre-selected)

The RFQ creation page should also support direct access with `?project_id=X` query parameter to pre-select the project.

---

## 6. Service Changes

### 6.1 `src/lib/project-instance/project-execution-service.ts`

| Change | Lines | Impact |
|--------|-------|--------|
| Remove `source_rfq_id` from `ProjectDetailData` interface | 152 | Low |
| Replace with `rfqs: { id, rfq_number, status }[]` (list of linked RFQs) | — | Low |
| Add query: `SELECT id, rfq_number, status FROM rfqs WHERE project_id = ? AND company_id = ?` | — | Low |

### 6.2 `src/lib/project-instance/project-instance-service.ts`

| Change | Impact |
|--------|--------|
| `createProjectFromTemplate()` — accept and save `customer_id` | Low |
| Ensure project creation does NOT require an RFQ to exist first | Already works ✓ |

### 6.3 `src/lib/rfq-pipeline.ts`

| Change | Impact |
|--------|--------|
| "Won" transition: Instead of triggering project creation, trigger project status change `planning → active` | Medium |
| Remove any planned `source_rfq_id` assignment logic | Low |

### 6.4 `src/lib/demo-seed.ts`

| Change | Impact |
|--------|--------|
| Assign ALL RFQs to a project (not ~60%) | Low |
| Ensure projects have customer_id set | Low |

### 6.5 `src/lib/project/validation-engine.ts`

| Change | Impact |
|--------|--------|
| Message "will not be auto-suggested when creating projects from RFQs" → updated text | Trivial |

---

## 7. Migration Strategy

### Phase A: Schema (Non-Breaking)

1. Create migration 091 adding `customer_id` to projects table
2. Add `project_id` to notifications table  
3. Backfill `customer_id` from linked RFQs
4. No data loss, no breaking changes

### Phase B: Application Layer Enforcement

1. Make `project_id` required in RFQ creation form (new.astro validation)
2. Add `customer_id` required field to project creation form
3. Update project creation INSERT to include customer_id
4. Update getProjectDetail to return linked RFQs instead of source_rfq_id

### Phase C: UI Text & Navigation

1. Update settings page text (3 pages)
2. Add "RFQs" tab to project detail page
3. Update RFQ creation label and remove "No project" option
4. Add "New RFQ" button to project detail page
5. Add customer display to project pages

### Phase D: Workflow Integration

1. "Won" RFQ triggers project `planning → active` transition (if not already active)
2. Remove source_rfq_id from TypeScript interfaces
3. Update architecture documentation to reflect new hierarchy
4. Update demo-seed to assign all RFQs to projects

---

## 8. Impact Analysis

### Files Requiring Changes

| File | Change Type | Effort |
|------|-------------|--------|
| `migrations/091_*.sql` | NEW | Low |
| `src/pages/workspace/rfqs/new.astro` | Modify (validation + UI) | Low |
| `src/pages/workspace/projects/new.astro` | Modify (add customer) | Low |
| `src/pages/workspace/projects/[id]/index.astro` | Modify (add RFQs tab) | Medium |
| `src/pages/workspace/projects/index.astro` | Modify (add customer column) | Low |
| `src/pages/workspace/settings/index.astro` | Modify (text) | Trivial |
| `src/pages/workspace/settings/rfq-project-mapping.astro` | Modify (text) | Trivial |
| `src/pages/workspace/settings/project-templates.astro` | Modify (text) | Trivial |
| `src/lib/project-instance/project-execution-service.ts` | Modify (interface + query) | Low |
| `src/lib/project-instance/project-instance-service.ts` | Modify (accept customer_id) | Low |
| `src/lib/rfq-pipeline.ts` | Modify (Won transition logic) | Medium |
| `src/lib/demo-seed.ts` | Modify (assign all RFQs to projects) | Low |
| `src/lib/project/validation-engine.ts` | Modify (message text) | Trivial |
| `src/pages/workspace/api/timeline.ts` | Modify (remove fallback) | Low |
| `docs/architecture/project-execution-architecture.md` | Rewrite section | Medium |

### Files NOT Requiring Changes

| File | Reason |
|------|--------|
| `src/lib/workflow/service.ts` | Already reads project_id from rfqs correctly |
| `src/lib/reminders/service.ts` | Already resolves via rfqs.project_id |
| `src/lib/work-queue.ts` | Already JOINs rfqs.project_id to projects |
| `src/pages/workspace/api/project-documents.ts` | Uses project_id directly |
| `src/lib/project-instance/comments-service.ts` | Uses project_id directly |
| `src/lib/project-instance/activity-execution-service.ts` | Uses project_id directly |
| `src/pages/workspace/api/project-activities.ts` | Uses project_id directly |
| `src/pages/workspace/api/project-detail.ts` | Route/permission unchanged |
| `src/pages/workspace/api/project-instances.ts` | Route unchanged |
| `src/lib/rbac.ts` | Permissions already correct |
| `src/lib/workspaces.ts` | Navigation already includes Projects |
| `src/pages/workspace/rfqs/[id]/index.astro` | Already shows project link |
| `src/pages/workspace/queue/index.astro` | Already shows project_name |
| All calendar/scheduling/dependency engines | Operate on project_id directly |

### Estimated Total Files Changed: 15
### Estimated Total Files Unchanged: 20+

---

## 9. Backward Compatibility

### Existing Data

| Concern | Resolution |
|---------|-----------|
| Existing RFQs with `project_id = NULL` | Remain valid. New constraint is application-level only, not DB-level. Old data works fine. |
| Existing projects without `customer_id` | Backfill from linked RFQs. Allow NULL for legacy data. |
| Demo seed data | Will be regenerated with all RFQs assigned to projects |
| Existing project_team_mappings | No change. Already linked to projects correctly. |
| Workflow engine | No change. Already reads project_id from rfqs table. |
| RFQ pipeline stages | No change. All transitions work as before. |
| Saved calculations with project_id | No change. FK relationship preserved. |

### API Compatibility

| Endpoint | Breaking? | Notes |
|----------|-----------|-------|
| POST rfqs/new | No | `project_id` was already accepted, now validated as required for new submissions |
| GET project-detail | No | Returns additional `rfqs[]` array, `source_rfq_id` becomes `null` (already was) |
| POST project-instances | No | Accepts new optional `customer_id` parameter |
| POST timeline calculate | Soft-break | Returns error if `project_id` missing (was silently falling back) |

### User-Facing Behavior

| Before | After |
|--------|-------|
| Can create RFQ without a project | Must select a project first |
| "Link to Project" (optional) | "Project" (required) |
| "Won RFQ → Create Project" | "Won RFQ → Start Project Execution" |
| Project created from Won RFQ | Project created independently |
| Project has no customer | Project has a customer |
| No RFQs tab on project page | RFQs tab lists all linked RFQs |

---

## 10. Recommended Implementation Order

### Step 1: Migration (Non-Breaking Schema) — 15 min
- Create `migrations/091_project_first_architecture.sql`
- Add `customer_id` to projects
- Add `project_id` to notifications  
- Backfill customer_id from linked RFQs
- Run migration

### Step 2: Project Creation — Customer Field — 30 min
- Add customer selector to `projects/new.astro`
- Save customer_id on INSERT
- Update project list to show customer name

### Step 3: RFQ Creation — Require Project — 30 min
- Make project_id required in `rfqs/new.astro`
- Remove "No project" option
- Auto-populate customer from selected project
- Add URL parameter support: `?project_id=X`

### Step 4: Project Detail — RFQs Tab — 45 min
- Query linked RFQs in project detail page
- Add "RFQs" tab UI with list/status/links
- Add "New RFQ" button → `/workspace/rfqs/new/?project_id=X`
- Remove source_rfq_id display
- Show customer in header

### Step 5: Won Transition — Project Activation — 30 min
- When RFQ reaches "Won", check if project is still in "planning"
- If yes, suggest (or auto-transition) project status to "active"
- No new project creation logic needed

### Step 6: Text & Documentation Updates — 20 min
- Update settings/index.astro descriptions
- Update settings/rfq-project-mapping.astro text
- Update settings/project-templates.astro text
- Update project-execution-architecture.md

### Step 7: Cleanup — 15 min
- Remove `source_rfq_id` from ProjectDetailData interface
- Remove source_rfq_id display from project detail page
- Remove timeline fallback "find default project" logic
- Update validation-engine messages
- Update demo-seed to assign all RFQs to projects

### Step 8: Tests — 30 min
- Update existing tests that create RFQs without project_id
- Add test: RFQ creation fails without project_id
- Add test: Project creation with customer_id
- Add test: Won RFQ triggers project activation
- Add test: Project detail includes linked RFQs

---

## Summary

This refactor is architecturally simple because the foreign key direction (`rfqs.project_id → projects`) was already correct. The codebase accidentally implemented 90% of the "Project First" pattern while documenting and labeling it as "RFQ First."

**Total estimated implementation time: ~3.5 hours**

The refactor requires NO:
- Table drops or recreations
- Service logic inversions  
- Permission changes
- Route restructuring
- New engines or services

It requires:
- 1 new column on projects (customer_id)
- 1 new column on notifications (project_id)
- Application-level enforcement of project_id on RFQs
- UI text/flow updates
- 1 new tab on project detail page (RFQs)

---

## Approval Required

This plan has been **approved and implemented** on 2026-07-29.

**Decisions made:**
1. Plan approved as-is ✅
2. Lifecycle: Planning → Active (user-confirmed) → Completed. Planning → Archived allowed.
3. Existing RFQs with NULL project_id: Left as-is (application-level enforcement only for new RFQs)
4. "Won" transition: Does NOT auto-activate. User must click "Start Project Execution" ✅

## Implementation Summary

### Migration
- `091_project_first_architecture.sql` — customer_id on projects, responsible_department fields on template milestones, project_id on notifications

### Files Modified (14 total)
- `src/lib/project-instance/types.ts` — Added customer_id to Project interface
- `src/lib/project/types.ts` — Added responsible_department fields to ProjectTemplateMilestone
- `src/lib/project-instance/project-execution-service.ts` — LinkedRfqSummary, customer info, lifecycle enforcement
- `src/pages/workspace/projects/new.astro` — Customer required field, planning-only status
- `src/pages/workspace/rfqs/new.astro` — Project required, customer auto-inherit
- `src/pages/workspace/projects/[id]/index.astro` — RFQs tab, Planning Workspace, Start Execution button
- `src/pages/workspace/projects/index.astro` — Customer column, RFQ count badge
- `src/pages/workspace/api/project-instances.ts` — start_execution action, autoAssignActivities()
- `src/pages/workspace/settings/index.astro` — Updated text
- `src/pages/workspace/settings/project-templates.astro` — Updated text
- `src/pages/workspace/settings/rfq-project-mapping.astro` — Updated text
- `src/lib/demo-seed.ts` — All RFQs assigned to projects, new schema

### Tests
- `tests/project-first-architecture.test.ts` — 47 tests, all passing

### Post-Implementation Progress
- **Phase 7.4 (Timeline, Scheduling, Dependencies, Milestones, Critical Path): COMPLETE (2026-07-29).** The project-first architecture supports full CPM scheduling with auto-recalculation triggers tied to the project lifecycle (start_execution, dependency CRUD, duration changes). Migration 093 adds schedule_version and last_scheduled_at to the projects table, confirming the project as the scheduling authority.
