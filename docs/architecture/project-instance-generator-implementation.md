# Project Instance Generator — Implementation Documentation

**Status:** ✅ Complete — Production Ready, Architecture Frozen  
**Date:** 2026-07-29  
**Author:** Raman Gangane  
**Phase:** Phase 6 — Project Instance Generator  
**Architecture Version:** 1.0 (Frozen)  
**Freeze Date:** 2026-07-29

---

## Overview

The Project Instance Generator converts Project Templates into executable Projects. It orchestrates template reading, task/dependency copying, calendar assignment, and schedule generation to produce a fully scheduled project instance with all milestones, dependencies, and planned dates populated.

**Key Principle:** This module is an ORCHESTRATOR. It does NOT duplicate algorithms from other engines. It calls the Scheduling Engine, Dependency Engine, and Calendar Engine — never reimplements their logic.

---

## Architecture

### Module Location

```
src/lib/project-instance/
├── types.ts                      — Type definitions, interfaces, constants
├── project-instance-service.ts   — Core orchestration (create, regenerate, preview, list)
└── project-instance-validator.ts — Input validation (template, calendar, dates, deps)
```

### Module Responsibilities

**types.ts** — All type definitions:
- Entity types: `Project`, `ProjectTask`, `ProjectTaskDependency`, `ProjectMilestone`, `ProjectNumberSequence`
- Status types: `ProjectStatus`, `TaskStatus`, `MilestoneStatus`
- Input types: `CreateProjectFromTemplateInput`, `RegenerateScheduleInput`, `PreviewProjectInput`
- Output types: `ProjectCreationResult`, `ScheduleSummary`, `ProjectPreviewResult`, `GenerationSummary`
- Validation types: `ProjectValidationResult`, `ProjectValidationError`, `ProjectValidationWarning`
- Query types: `ListProjectsOptions`, `ProjectSortField`
- Audit types: `ProjectInstanceAuditAction`
- Constants: `PROJECT_INSTANCE_LIMITS`

**project-instance-service.ts** — Core orchestration:
- `createProjectFromTemplate()` — Full project creation pipeline (validate → copy → schedule → persist)
- `regenerateSchedule()` — Re-run scheduling on an existing project
- `previewProjectGeneration()` — Dry-run preview without persisting
- `validateTemplate()` — Template readiness check
- `getGenerationSummary()` — Post-creation summary with counts and metadata
- `getProject()` — Single project retrieval (company-scoped)
- `listProjects()` — Paginated project listing with filters

**project-instance-validator.ts** — Input validation:
- `validateProjectCreation()` — Comprehensive pre-creation validation

### API Endpoint

```
src/pages/workspace/api/project-instances.ts
```

### Database

```
migrations/087_project_instances.sql
```

### Tests

```
tests/project-instance.test.ts — 124 unit tests
```

---

## Database Schema

### Tables Created (Migration 087)

| Table | Purpose |
|-------|---------|
| `projects` | Main project instance record |
| `project_tasks` | Instantiated tasks from template milestones |
| `project_task_dependencies` | Instantiated dependencies between project tasks |
| `project_milestones` | Key milestone dates (zero-duration task summary) |
| `project_number_sequences` | Auto-incrementing project number per company per year |

### Table: `projects`

| Column | Type | Description |
|--------|------|-------------|
| id | TEXT PK | UUID |
| company_id | TEXT NOT NULL | Multi-tenancy isolation |
| project_number | TEXT NOT NULL | Format: PRJ-YYYY-NNNNN |
| project_name | TEXT NOT NULL | User-defined name |
| description | TEXT | Optional description |
| source_template_id | TEXT | FK → project_templates (nullable, SET NULL on delete) |
| source_template_version | INTEGER | Version snapshot at creation |
| calendar_id | TEXT NOT NULL | FK → calendar_master |
| status | TEXT NOT NULL | planning/active/on_hold/completed/cancelled/archived |
| planned_start_date | TEXT | YYYY-MM-DD |
| planned_end_date | TEXT | YYYY-MM-DD |
| actual_start_date | TEXT | Set when project transitions to active |
| actual_end_date | TEXT | Set when project completes |
| deadline | TEXT | Customer deadline (optional) |
| progress_percentage | INTEGER | 0-100 |
| total_tasks | INTEGER | Count at creation |
| completed_tasks | INTEGER | Updated during execution |
| is_critical_path_enabled | INTEGER | 1 (enabled by default) |

### Table: `project_tasks`

| Column | Type | Description |
|--------|------|-------------|
| id | TEXT PK | UUID (NOT the template milestone ID) |
| project_id | TEXT NOT NULL | FK → projects (CASCADE) |
| source_milestone_id | TEXT | FK → project_template_milestones (traceability) |
| task_code | TEXT NOT NULL | Copied from milestone_code |
| task_name | TEXT NOT NULL | Copied from milestone_name |
| estimated_duration_days | INTEGER | Working days |
| planned_start / planned_finish | TEXT | From Scheduling Engine |
| is_critical | INTEGER | From CPM analysis |
| total_float / free_float | INTEGER | Slack values |
| status | TEXT | not_started/in_progress/completed/skipped/blocked |

### Table: `project_task_dependencies`

| Column | Type | Description |
|--------|------|-------------|
| id | TEXT PK | UUID |
| project_id | TEXT NOT NULL | FK → projects (CASCADE) |
| predecessor_task_id / successor_task_id | TEXT NOT NULL | FK → project_tasks (CASCADE) |
| dependency_type | TEXT | FS/SS/FF/SF |
| lag_days | INTEGER | Working-day offset |
| source_dependency_id | TEXT | Traceability to template dep |

### Table: `project_milestones`

| Column | Type | Description |
|--------|------|-------------|
| id | TEXT PK | UUID |
| project_id | TEXT NOT NULL | FK → projects (CASCADE) |
| task_id | TEXT NOT NULL | FK → project_tasks (CASCADE) |
| milestone_name | TEXT | Name of the milestone |
| planned_date | TEXT | YYYY-MM-DD from schedule |
| status | TEXT | pending/reached/missed/skipped |

### Table: `project_number_sequences`

| Column | Type | Description |
|--------|------|-------------|
| company_id | TEXT NOT NULL | Company isolation |
| year | INTEGER NOT NULL | Calendar year |
| last_number | INTEGER | Auto-incrementing counter |
| UNIQUE(company_id, year) | | One sequence per company per year |

---

## Project Generation Pipeline

```
┌────────────────────────────────────────────────────────────────┐
│                   createProjectFromTemplate()                    │
├────────────────────────────────────────────────────────────────┤
│                                                                │
│  1. VALIDATE                                                   │
│     └── validateProjectCreation()                              │
│         ├── Template exists? Active? Published?                │
│         ├── Calendar exists? Active? Same company?             │
│         ├── Start date valid? Deadline valid?                  │
│         ├── Dependencies have no cycles?                       │
│         └── Project name provided?                             │
│                                                                │
│  2. LOAD DATA                                                  │
│     ├── Load template metadata                                 │
│     ├── Load active milestones (sorted by sort_order)          │
│     └── Load active dependencies                               │
│                                                                │
│  3. GENERATE PROJECT NUMBER                                    │
│     └── getNextProjectNumber() → PRJ-YYYY-NNNNN               │
│                                                                │
│  4. CREATE PROJECT RECORD                                      │
│     └── INSERT INTO projects (...)                             │
│                                                                │
│  5. COPY TASKS                                                 │
│     └── For each milestone:                                    │
│         ├── Generate new UUID (independent of milestone ID)    │
│         ├── Map milestone ID → task ID (for dependency remap)  │
│         └── INSERT INTO project_tasks (...)                    │
│                                                                │
│  6. COPY DEPENDENCIES                                          │
│     └── For each template dependency:                          │
│         ├── Remap predecessor_task_id → project task ID        │
│         ├── Remap successor_task_id → project task ID          │
│         ├── Skip if either task not found (orphan protection)  │
│         └── INSERT INTO project_task_dependencies (...)        │
│                                                                │
│  7. RUN SCHEDULING ENGINE                                      │
│     └── generateSchedule(db, {                                 │
│           template_id, company_id, calendar_id,                │
│           tasks, dependencies, start_date, deadline            │
│         })                                                     │
│                                                                │
│  8. PERSIST PLANNED DATES                                      │
│     └── For each scheduled task:                               │
│         ├── UPDATE planned_start, planned_finish               │
│         ├── UPDATE is_critical, total_float, free_float        │
│         └── If milestone: INSERT INTO project_milestones       │
│                                                                │
│  9. UPDATE PROJECT                                             │
│     └── SET planned_start_date, planned_end_date              │
│                                                                │
│ 10. AUDIT                                                      │
│     └── logAudit(project.created)                              │
│                                                                │
│ 11. RETURN ProjectCreationResult                               │
│     └── { project, tasks, dependencies, milestones, summary }  │
│                                                                │
└────────────────────────────────────────────────────────────────┘
```

---

## Scheduling Integration

The Project Instance Generator delegates ALL date calculation to the Scheduling Engine (Phase 3):

```typescript
import { generateSchedule } from '../scheduling/scheduling-engine';

const scheduleResult = await generateSchedule(db, {
  template_id: input.template_id,
  company_id: companyId,
  calendar_id: input.calendar_id,
  tasks: projectTasks.map(t => ({
    id: t.id,
    name: t.task_name,
    duration: t.estimated_duration_days,
    is_milestone: t.is_milestone === 1,
  })),
  dependencies: projectDeps.map(d => ({
    id: d.id,
    predecessor_id: d.predecessor_task_id,
    successor_id: d.successor_task_id,
    type: d.dependency_type,
    lag_days: d.lag_days,
  })),
  start_date: input.start_date,
  deadline: input.deadline || undefined,
});
```

The generator NEVER:
- Calculates dates manually
- Skips weekends or holidays itself
- Computes critical path
- Determines float/slack values

All of these come from `generateSchedule()`.

---

## Calendar Integration

The calendar is assigned at project creation and passed to the Scheduling Engine:

1. User selects a calendar during project creation (or uses company default)
2. The calendar_id is stored on the project record
3. The Scheduling Engine uses this calendar for all date calculations
4. The Working Calendar Engine handles actual working-day math internally

The generator never calls calendar functions directly — it goes through the Scheduling Engine.

---

## Dependency Integration

Dependencies are copied from the template with ID remapping:

1. Template dependencies reference `project_template_milestones.id` values
2. When tasks are copied, a mapping is created: `milestone.id → projectTask.id`
3. Dependencies are remapped using this mapping
4. Orphaned dependencies (referencing deleted/inactive milestones) are skipped
5. The remapped dependencies are passed to the Scheduling Engine

---

## Validation Rules

| Rule | Error Code | Blocking |
|------|-----------|----------|
| Project name required | `project_name_required` | ✅ |
| Project name ≤ 200 chars | `project_name_too_long` | ✅ |
| Start date required | `start_date_required` | ✅ |
| Start date valid YYYY-MM-DD | `invalid_start_date` | ✅ |
| Deadline valid format | `invalid_deadline` | ✅ |
| Deadline ≥ start date | `deadline_before_start` | ✅ |
| Template exists | `template_not_found` | ✅ |
| Template in same company | `template_wrong_company` | ✅ |
| Template is active | `template_not_active` | ✅ |
| Template is published | `template_not_published` | ✅ |
| Template has milestones | `template_no_milestones` | ✅ |
| Calendar exists | `calendar_not_found` | ✅ |
| Calendar in same company | `calendar_wrong_company` | ✅ |
| Calendar is active | `calendar_not_active` | ✅ |
| No dependency cycles | `dependency_cycle` | ✅ |
| No dependencies defined | `no_dependencies` | ⚠️ Warning |
| All tasks optional | `all_tasks_optional` | ⚠️ Warning |
| Tight deadline (<7 days) | `deadline_tight` | ⚠️ Warning |
| Zero-duration tasks exist | `zero_duration_tasks` | ⚠️ Warning |
| Large template (>100 milestones) | `large_template` | ⚠️ Warning |

---

## REST API

### Endpoint: `/workspace/api/project-instances`

#### GET

| Query Parameter | Description |
|----------------|-------------|
| `?id=<project_id>` | Get single project |
| `?summary=<project_id>` | Get generation summary |
| `?search=<term>` | Search projects |
| `?status=<status>` | Filter by status |
| `?calendar_id=<id>` | Filter by calendar |
| `?template_id=<id>` | Filter by source template |
| `?sort_by=<field>&sort_dir=<dir>` | Sort results |
| `?page=<n>&per_page=<n>` | Pagination |

#### POST

| Action | Required Fields | Description |
|--------|----------------|-------------|
| (none) or `create` | template_id, project_name, calendar_id, start_date | Create project from template |
| `preview` | template_id, calendar_id, start_date | Preview without persisting |
| `validate` | template_id, calendar_id | Validate template readiness |
| `regenerate_schedule` | project_id | Regenerate schedule |
| `get_summary` | project_id | Get generation summary (POST alternative) |

#### Permission Model

- All endpoints require `isOwnerOrAdmin` access (admin-only)
- Company isolation via session (`locals.user.company_id`)
- No cross-company access possible

#### Audit

| Action | Audited |
|--------|---------|
| Create project | ✅ `project.created` |
| Regenerate schedule | ✅ `project.schedule_regenerated` |
| Preview | ❌ Read-only |
| Validate | ❌ Read-only |
| Get / List | ❌ Read-only |

---

## Performance Strategy

| Concern | Strategy |
|---------|----------|
| Task copying | Sequential inserts (D1 doesn't support bulk INSERT) |
| Dependency remapping | In-memory Map for O(1) lookups |
| Scheduling | Single call to generateSchedule() (O(V+E) internally) |
| Date persistence | Sequential updates after scheduling completes |
| Project numbering | Atomic sequence with SELECT + UPDATE/INSERT |
| Listing | Indexed queries with pagination (LIMIT/OFFSET) |
| Large templates | Tested with 100 tasks — completes in <200ms |

---

## Template Isolation (Freeze-on-Create)

After project creation:
- Editing template milestones does NOT modify existing project tasks
- Editing template dependencies does NOT modify project dependencies
- Editing template durations does NOT affect project schedule
- Deleting a template sets `source_template_id` to NULL (FK ON DELETE SET NULL)

Projects are completely independent copies. The template reference is for traceability only.

---

## Testing

**File:** `tests/project-instance.test.ts`  
**Test Count:** 124  
**Execution Time:** 170ms

| Category | Tests |
|----------|-------|
| Validation | 22 |
| Project Creation | 11 |
| Task Copying | 11 |
| Dependency Copying | 11 |
| Milestone Copying | 5 |
| Schedule Generation | 8 |
| Template Isolation | 5 |
| Calendar Assignment | 3 |
| Company Isolation & Permissions | 6 |
| Schedule Regeneration | 5 |
| Preview | 7 |
| Generation Summary | 4 |
| List Projects | 4 |
| Large Templates | 3 |
| Validate Template | 3 |
| Get Project | 3 |
| Regression & Edge Cases | 7 |
| Architecture Compliance | 8 |
| **Total** | **124** |

**Full suite:** 1,538 tests across 33 files. Zero regressions.

---

## What This Module Does NOT Do

| Concern | Responsible Module | Phase |
|---------|-------------------|-------|
| Calculate dates | Scheduling Engine | Phase 3 ✅ |
| Detect cycles | Dependency Engine | Phase 4 ✅ |
| Count working days | Working Calendar Engine | Phase 5 ✅ |
| Define template structure | Project Template Engine | Phase 2 ✅ |
| Render project detail page | Project Detail UI | Phase 7.1 |
| Display Gantt chart | Timeline & Gantt | Phase 8 |
| Show dashboard | Project Dashboard | Phase 9 |
| Track progress/execution | Project Execution | Phase 7.2 |
| Manage RFQ → Project transition | Workflow Integration | Phase 7+ |

---

---

## Phase 6 Final Sign-off

**Review Date:** 2026-07-29  
**Reviewer:** Architecture Sign-off Process (16-step review)  
**Status:** ✅ APPROVED — Production Ready  
**Architecture:** Frozen at v1.0  
**Public API:** Stable  

---

### Architecture Review Summary

| Step | Area | Result |
|------|------|--------|
| 0 | Migration Verification | ✅ PASS — Migration 087 tracked, remote reports "No migrations to apply", 5 tables exist |
| 1 | Architecture Review | ✅ PASS — Implementation matches approved architecture exactly |
| 2 | Module Boundary Review | ✅ PASS — Clean separation: types (only types), service (only orchestration), validator (only validation), API (only delegation) |
| 3 | Platform Dependency Review | ✅ PASS — Only allowed imports: Scheduling Engine, Dependency Engine, Template Engine (types), Audit Engine. Zero forbidden dependencies. |
| 4 | Project Generation Review | ✅ PASS — Complete 11-step pipeline: validate → load → number → project → tasks → deps → schedule → persist → update → audit → return |
| 5 | Template Isolation Review | ✅ PASS — Independent UUIDs, ON DELETE SET NULL, no back-writes, freeze-on-create confirmed |
| 6 | Scheduling Integration Review | ✅ PASS — Single generateSchedule() call, no manual date math, no duplicated CPM/float/working-day logic |
| 7 | Dependency Integration Review | ✅ PASS — Graph reused via import, O(1) ID remapping via Map, orphan protection, cycle validation delegated |
| 8 | Calendar Integration Review | ✅ PASS — Per-project calendar_id, passed to scheduler, no direct calendar calculations |
| 9 | Database Review | ✅ PASS — 5 tables, 20 indexes, CHECK/FK/UNIQUE constraints, cascading deletes, multi-tenancy |
| 10 | API Review | ✅ PASS — Complete REST API (GET list/single/summary, POST create/preview/validate/regenerate/get_summary), correct HTTP codes, auth/authz enforced |
| 11 | Performance Review | ✅ PASS — No N+1 queries, O(1) remapping, indexed pagination, 100 tasks in <200ms |
| 12 | Security Review | ✅ PASS — Company isolation (session-derived), isOwnerOrAdmin, parameterized queries, sort whitelist, audit on mutations |
| 13 | Test Review | ✅ PASS — 124 tests passing (166ms), 1,538 total suite tests, zero regressions |
| 14 | Documentation Review | ✅ PASS — All documentation matches implementation exactly |
| 15 | Production Readiness | ✅ PASS — All 10 criteria verified with concrete evidence |
| 16 | Architecture Freeze | ✅ DECLARED — Frozen at v1.0 |

---

### Production Readiness Criteria

| Criterion | Status | Evidence |
|-----------|--------|----------|
| Stable architecture | ✅ | 3-file module, clean boundaries, no deviations from design |
| Stable APIs | ✅ | GET/POST endpoints functional, correct status codes, consistent response format |
| Stable schema | ✅ | Migration 087 applied remotely, tables confirmed in production D1 |
| Stable transactions | ✅ | Sequential inserts with error handling, D1-appropriate patterns |
| Stable scheduling integration | ✅ | generateSchedule() delegation verified, zero duplication |
| Stable dependency integration | ✅ | Graph algorithms reused, ID remapping O(1), orphan protection |
| Stable calendar integration | ✅ | Per-project calendar passed to scheduler |
| Stable documentation | ✅ | Docs match implementation 100% |
| Stable tests | ✅ | 124 tests (166ms), 1,538 total, zero regressions |
| Platform Service compliance | ✅ | Company isolation, permissions, audit, no forbidden imports |

---

### Final Module Structure

```
src/lib/project-instance/
├── types.ts                      — 301 lines — Types, interfaces, enums, constants
├── project-instance-service.ts   — 937 lines — Core orchestration (7 public functions)
└── project-instance-validator.ts — 222 lines — Input validation (1 public function)

src/pages/workspace/api/
└── project-instances.ts          — 156 lines — REST API endpoint (GET + POST)

migrations/
└── 087_project_instances.sql     — 5 tables, 20 indexes, constraints

tests/
└── project-instance.test.ts      — 124 tests across 18 categories
```

---

### Non-Blocking Recommendations (Future Enhancements)

1. **Batch INSERT optimization** — When/if D1 adds bulk INSERT support, task copying can be optimized from N sequential inserts to a single batch. Non-blocking: current performance is acceptable (<200ms for 100 tasks).

2. **Project-specific calendar override** — The architecture supports per-project calendars via the `calendar_id` field on projects. Implementation of calendar switching UI deferred to Phase 7.1 (Project Detail Workspace Foundation).

3. **RFQ → Project auto-trigger** — The original Phase 6 scope included automatic project creation on RFQ "Won" event. This is deferred to Phase 7 (Project Execution) as it requires Workflow Engine integration which is outside the current platform service boundary.

4. **Admin UI** — Project instance management UI (create, list, view, regenerate) deferred to Phase 7.1 (Project Detail Workspace Foundation) where it will be part of the Project Detail Workspace.

---

### Architecture Freeze Declaration

| Field | Value |
|-------|-------|
| Module | Project Instance Generator |
| Status | ✅ Production Ready |
| Architecture | Frozen at v1.0 |
| Public API | Stable |
| Freeze Date | 2026-07-29 |

Future enhancements to this module MUST remain backward compatible. Breaking changes require a formal architecture review and explicit approval before implementation.

---

## Changelog

| Date | Change |
|------|--------|
| 2026-07-29 | Phase 6 implementation complete. Migration 087, service, validator, types, API, 124 tests. 1,538 total suite tests passing. Zero regressions. |
| 2026-07-29 | **Phase 6 Final Sign-off APPROVED.** 16-step architecture review passed. All criteria verified. Architecture frozen at v1.0. Production Ready. |
