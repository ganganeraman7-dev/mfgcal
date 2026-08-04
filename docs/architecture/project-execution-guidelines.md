# Project Execution — Development Guidelines

**Status:** Active  
**Date:** 2026-07-27  
**Author:** Raman Gangane  
**Purpose:** Mandatory rules for all future Project Execution development work. No exceptions.

---

## Preamble

This document defines how the Project Execution module must be developed. Every developer, every AI agent, and every code review must follow these rules. No exceptions.

These guidelines exist because:
- The system is template-driven by design. Hardcoding breaks multi-industry support.
- Engines are shared across modules. Duplication creates maintenance nightmares.
- Architecture must stay ahead of implementation. Building without a plan creates technical debt.
- Small, focused tasks are reviewable, testable, and reversible. Large tasks are none of these.
- Continuity across sessions is mandatory. The architecture is a living document, not disposable context.

---

## Mandatory Rules

### Rule 1: Always read architecture documents before starting work

Before writing ANY code for the Project Execution module, read these documents in full:

1. `/docs/architecture/multi-industry-refactor.md`
2. `/docs/architecture/project-execution-architecture.md`
3. `/docs/architecture/project-execution-roadmap.md`
4. `/docs/architecture/project-execution-guidelines.md` (this file)

No implementation without reading. No exceptions. This ensures context is loaded, decisions are respected, and continuity is maintained.

### Rule 2: Never restart the architecture

The architecture documents represent approved decisions. Do not:
- Redesign the engine structure
- Propose alternative architectures that contradict approved decisions
- Ignore or bypass recorded Architecture Decision Log entries
- Start from scratch

If a decision needs revisiting, document the reasoning, update the Architecture Decision Log with the change, and get approval before proceeding.

### Rule 3: Continue from the latest approved architecture

Every task picks up where the previous one left off. Check:
- Current phase status in the roadmap
- What has been completed
- What is in progress
- What the next deliverable is

Never duplicate completed work. Never re-implement something that already exists.

### Rule 4: One engine at a time

Build engines sequentially. Complete one engine before starting the next. Each engine must be:
- Fully implemented (all functions in its defined scope)
- Tested (unit tests passing)
- Documented (JSDoc on all exported functions)
- Committed (clean git history)

Then — and only then — move to the next engine.

### Rule 5: Never bypass the roadmap

Phases must be completed in dependency order as defined in the roadmap. Do not:
- Skip ahead to a later phase
- Implement Phase 7 UI before Phase 6 generator exists
- Build analytics (Phase 10+) before dashboards (Phase 9) exist
- Start any phase before its dependencies are complete

The roadmap exists for a reason. Follow it.

### Rule 6: Never introduce hardcoded business logic

❌ `if (milestone.name === 'Laser Cutting') { ... }`  
❌ `const MILESTONES = ['Design', 'Procurement', 'Production', 'QC'];`  
❌ `switch(department) { case 'manufacturing_engineering': ... }`  
❌ `const DEFAULT_DURATION = 5; // days for welding`  

✅ All milestone definitions come from templates  
✅ All durations come from template configuration  
✅ All department references come from template assignment  
✅ Engine logic operates on generic properties (duration, sequence, status, dependencies)  

If you're writing code that mentions a specific industry, milestone name, department name, or manufacturing process — stop. That belongs in a template, not in code.

### Rule 7: Prefer extending existing platform engines

Before building anything new, check if these engines already handle it:

| Need | Existing Engine | Action |
|------|----------------|--------|
| Status transitions | Workflow Engine | Extend, don't rebuild |
| User notifications | Notification Engine | Extend, don't rebuild |
| Event history | Timeline Engine | Extend, don't rebuild |
| Change tracking | Audit Engine | Extend, don't rebuild |
| Access control | Permission Engine | Extend, don't rebuild |
| File management | Document Engine | Extend, don't rebuild |

If the capability exists, extend the existing engine with project-specific event types or entity types. Do NOT create a parallel implementation.

### Rule 8: Keep everything template-driven

The template is the single source of truth for project structure:
- Milestones come from templates
- Dependencies come from templates
- Durations come from templates
- Department assignments come from templates
- Screen keys come from templates

The engine instantiates templates. It never invents structure. It never assumes structure. If it's not in the template, it doesn't exist.

### Rule 9: Keep everything company-configurable

Every behavioral aspect of the Project Execution module must be configurable per company:
- Project templates (milestone structure and sequence)
- Working calendars (holidays, working days pattern)
- Default durations per milestone type
- Assignment rules (who owns what by default)
- Notification preferences (what triggers alerts)
- Dashboard preferences (what's shown, what's hidden)

If it differs between companies, it belongs in configuration — not code. If two companies would want different behavior, that behavior must be configurable.

### Rule 10: Update architecture before implementation if design changes

When you discover during implementation that the architecture needs adjustment:

1. **Stop implementing**
2. Update the architecture document with the new concept
3. Record the decision in the Architecture Decision Log (with date, context, alternatives, rationale)
4. Then continue implementing

Architecture is always current. It is never a stale document from the past. Implementation never drifts from architecture without an explicit, documented architecture update.

### Rule 11: Record all major architecture decisions

Every significant decision must be recorded in the Architecture Decision Log in `project-execution-architecture.md`:

| Field | Required |
|-------|----------|
| Date | When the decision was made |
| Decision | What was decided |
| Context | Why was this decision needed? |
| Alternatives Considered | What other options existed? |
| Rationale | Why this choice over the alternatives? |

This prevents re-litigating settled decisions and provides history for future developers or AI agents.

### Rule 12: Approved architecture is frozen — changes require review

After a phase has been approved, its architecture becomes frozen. Future implementation must follow the approved architecture exactly.

If implementation requires an architectural change:

1. **Stop implementing**
2. Document the proposed change and rationale
3. Update the architecture documents with the change
4. Review the change for impact on other sections and decisions
5. Get approval for the architecture change
6. Only then continue implementation with the updated architecture

This rule exists because:
- Approved architecture represents reviewed, deliberate decisions
- Undocumented deviations create drift between docs and reality
- Other developers/agents rely on the architecture being accurate
- Changes may have cascading effects on other engines or phases

Architecture documents are living documents — they CAN be updated. But updates require the same rigor as the original design: documented, reviewed, approved.

---

## Implementation Standards

### Small, Focused Tasks

One task = one clearly defined deliverable. Examples of correctly scoped tasks:

✅ "Create project_templates migration"  
✅ "Implement forward scheduling function"  
✅ "Add working days calculation to calendar engine"  
✅ "Create milestone status transition API endpoint"  

Examples of incorrectly scoped tasks:

❌ "Build the scheduling system"  
❌ "Create the project module"  
❌ "Add all project features"  
❌ "Build the dashboard with all widgets"  

### TypeScript Standards

- All project engine code must be fully typed (no `any` types)
- Export interfaces for all public APIs
- Use JSDoc comments on all exported functions
- Follow existing MfgCal naming conventions
- Strict mode TypeScript

### File Organization

```
src/lib/calendar/                — Platform Service (Decision #21)
├── engine.ts               — Calendar CRUD + working day calculations
├── types.ts                — Calendar type definitions (own file)
└── seed.ts                 — Default calendar seeding

src/lib/project/
├── template-engine.ts      — Template CRUD and validation
├── scheduling-engine.ts    — Date calculation and scheduling (consumes calendar)
├── dependency-engine.ts    — Dependency management and resolution
├── instance-generator.ts   — Project creation orchestrator
├── intelligence-engine.ts  — Historical analysis (Phase 10)
├── prediction-engine.ts    — Predictive planning (Phase 12)
└── types.ts                — Project-specific type definitions
```

**Import Direction Rules:**
- `src/lib/calendar/` → imports NOTHING from `src/lib/project/`, `src/lib/workflow/`, or any domain module
- `src/lib/project/` → CAN import from `src/lib/calendar/` (consumer)
- `src/lib/workflow/` → CAN import from `src/lib/calendar/` (consumer)
- Any future module → CAN import from `src/lib/calendar/` without modifying it

### Database Conventions

- **Project-specific tables** prefixed with `project_` (e.g., `project_templates`, `project_template_milestones`)
- **Platform service tables** use their own namespace without module prefix (e.g., `calendar_master`, `calendar_working_days`, `calendar_exceptions`) — these are shared across all domain modules
- All tables include `company_id` for multi-tenancy isolation
- All tables include `created_at` and `updated_at` timestamps
- Foreign keys reference UUIDs (consistent with existing schema)
- Migrations numbered sequentially (continuing from existing sequence)
- Every query scoped by `company_id` — no cross-company data access

### Testing Requirements

- Every engine function has unit tests
- Integration tests for engine interactions (e.g., generator calls scheduler + calendar + dependency)
- Test with multiple template configurations (not just one industry setup)
- Test edge cases: empty templates, single milestone, circular dependencies, zero-duration milestones, holidays-only periods
- Tests must not reference specific industry names or milestone names

---

## Anti-Patterns to Avoid

| Anti-Pattern | Why It's Wrong | What To Do Instead |
|---|---|---|
| Hardcoded milestone names | Breaks for any company with different processes | Read from template |
| Department-specific `if` statements | Only works for one company's department structure | Use template position/role/assignment |
| Copying engine logic from existing engines | Creates maintenance burden and drift | Import and extend existing engine |
| Building UI before engine is complete | Leads to tightly coupled throwaway code | Build engine, test it, then add UI |
| Large multi-feature PRs | Unreviewable, untestable, hard to revert | One focused deliverable per PR |
| Implementing without architecture update | Creates drift between docs and reality | Update docs first, then implement |
| Skipping tests | Unverifiable correctness | Every function gets a test |
| Company-specific logic in shared code | Breaks multi-tenancy | Configuration tables, not code branches |
| Assuming phase dependencies are met | Builds on unstable foundation | Verify prerequisite phases are complete |
| Re-debating settled decisions | Wastes time, creates confusion | Check Architecture Decision Log first |

---

## Completion Checklist

Before marking ANY Project Execution task as complete, verify ALL of the following:

- [ ] Architecture documents are current (updated if any design changes were made)
- [ ] No hardcoded milestones, departments, or industry terms in code
- [ ] Existing engines reused where applicable (not duplicated)
- [ ] Code is fully typed (TypeScript strict mode, no `any`)
- [ ] Unit tests written and passing
- [ ] JSDoc comments on all exported/public functions
- [ ] Migration files numbered correctly (continuing existing sequence)
- [ ] `company_id` scoping on ALL database queries
- [ ] Roadmap updated if a phase is completed (status + changelog)
- [ ] Architecture Decision Log updated if any decisions were made
- [ ] No references to specific industries, milestone names, or department names in engine code

---

## Standard Prompt for Every Future Task

Every future task related to Project Execution must begin with this preamble:

```
Read:
  /docs/architecture/multi-industry-refactor.md
  /docs/architecture/project-execution-architecture.md
  /docs/architecture/project-execution-roadmap.md
  /docs/architecture/project-execution-guidelines.md

Continue from the current architecture.
Do not restart the design.
Continue from the latest approved architecture.
```

This ensures:
- Full context is loaded before any work begins
- No accidental redesign of already-decided architecture
- Continuity across chat sessions (no context loss)
- Decisions are respected, not re-debated
- The roadmap is followed, not bypassed

---

---

## Large Phase Implementation Strategy

Large roadmap phases shall be implemented as sequential sub-phases. This is an implementation strategy for maintainability and review quality.

### Rules

1. Splitting a phase is only an implementation strategy for maintainability.
2. Splitting implementation must NEVER reduce the approved scope.
3. Every approved roadmap feature MUST be implemented.
4. No approved feature may be skipped, removed, silently simplified, or postponed without an approved architecture review.
5. Before implementation begins, create a Feature Mapping.
6. Every approved feature must belong to exactly one implementation sub-phase.
7. Verify that no feature has been omitted.
8. Every implementation sub-phase must include:
   - Database verification
   - Implementation
   - Testing
   - Documentation updates
   - Self Review
9. Stop after each sub-phase.
10. Wait for approval before beginning the next sub-phase.
11. Final Architecture Sign-off occurs only after every implementation sub-phase has been completed.

---

## Project Detail Workspace

The Project Detail Workspace is the primary UI for viewing and managing a single project. It shall include:

- **Project Overview** — Header, project metadata, customer info, source RFQ link
- **KPI Summary** — Key performance indicators (on-time %, progress, health)
- **Planned vs Actual Summary** — Schedule variance visibility
- **Progress Summary** — Overall project completion status
- **Milestones** — Key milestone dates and status
- **Project Documents** — Project-level document management
- **Activities Grid** — All project activities with status, dates, assignments
- **Activity Timeline** — Chronological view of activity history
- **Comments** — Project-level collaboration and notes
- **Dashboard Widgets** — Configurable summary widgets for the project

---

## Project Documents

Project Documents belong to the entire project. They are optional.

### Display

Project Documents appear in the Project Overview as:

📎 XX Documents

### Buttons

- **View Documents** — Opens the document list
- **Upload Document** — Uploads a new document to the project

### Supported Actions

- Upload
- Preview
- Download
- Delete (permission-based)

### Viewing

Viewing documents opens a side drawer or modal.

### Separation Rule

Project Documents must remain separate from Activity Documents. These are distinct document collections with different ownership scope.

### Implementation Rule

Reuse the existing Document Engine (platform service). Do not create separate storage systems.

---

## Activity Documents

Every activity contains a Documents column.

### Display Examples

- 📎 0
- 📎 3
- 📎 10

### Requirements

- Do NOT place an Upload button in every activity row.
- Clicking the document count opens an Activity Documents drawer.
- Documents are optional.
- Unlimited documents per activity.
- Future sub-activities inherit the same behaviour.
- Activities may be completed without documents unless a future template explicitly requires documents.

### Implementation Rules

- Reuse the existing Document Engine (platform service).
- Do not create separate storage systems.
- Activity Documents are scoped to individual activities, not the project.

---

## Phase Completion Rule

A roadmap phase cannot be marked COMPLETE until:

1. Every approved feature has been implemented.
2. Documentation has been updated.
3. Tests pass.
4. Self Review is complete.
5. Final Architecture Sign-off is complete.

Only then may the roadmap status become:

- **COMPLETE**
- **Production Ready**
- **Architecture Frozen**

No phase may claim these statuses without satisfying all five criteria above.

---

## Activity Ownership

Activity Ownership is a foundational architecture enhancement implemented as a prerequisite before Phase 7.4 (Timeline & Milestones).

### Business Requirement

Every activity in a Project Template must have an owner. Ownership is department-driven. When Project Execution starts, activities are automatically assigned to team members based on their department.

### Assignment Flow

```
Project Template
    ↓
Activity (project_template_milestones.responsible_department_id)
    ↓
Project Team Mapping (project_team_mappings.department_id → primary_owner_id)
    ↓
Assigned User (project_tasks.assigned_user_id)
```

### Auto-Assignment Rules

1. Read `responsible_department_id` from the template milestone
2. Check `auto_assign` flag (skip if disabled)
3. Find matching `project_team_mapping` for that department in this project
4. Assign `primary_owner_id` as the `assigned_user_id`
5. Set `assignment_source = 'auto'`, `assignment_status = 'assigned'`
6. If no match: set `assignment_status = 'unassigned'`, leave user null
7. Record history entry for each assignment

### Manual Reassignment Rules

- Only Project Managers (admin/owner roles) may reassign activities
- Reassignment records full audit history (from/to department, from/to user, reason, timestamp)
- Reassigned tasks get `assignment_source = 'manual'`, `assignment_status = 'reassigned'`

### Backward Compatibility

- Existing templates without `responsible_department_id` continue working
- Auto-assign skips tasks without department configuration (does not fail)
- Legacy tasks with NULL assignment columns remain functional
- `start_execution` response includes assignment summary

### Files

| File | Purpose |
|------|---------|
| `migrations/092_activity_ownership.sql` | Schema: ownership columns + history table |
| `src/lib/project-instance/activity-ownership-service.ts` | Engine: auto-assign, reassign, history, summary |
| `src/lib/project/milestone-engine.ts` | Extended: ownership fields in create/update |
| `src/lib/project/types.ts` | Extended: ownership fields in Input interfaces |
| `src/pages/workspace/api/project-activities.ts` | API: reassignment + ownership endpoints |
| `src/pages/workspace/api/project-instances.ts` | Replaced inline auto-assign with service import |
| `src/pages/workspace/settings/project-template-milestones.astro` | UI: ownership fields in admin forms |
| `src/pages/workspace/projects/[id]/index.astro` | UI: assignment columns + status in drawer |
| `tests/activity-ownership.test.ts` | 75 comprehensive tests |

---

## Project Timeline & Scheduling

Project Timeline & Scheduling is a core execution capability implemented in Phase 7.4. It provides CPM-based scheduling, dependency management, timeline event tracking, critical path analysis, and a visual Timeline/Gantt interface for each project.

### Scheduling Engine

The scheduling engine implements the Critical Path Method (CPM) for project task scheduling:

1. **Forward Pass** — Calculates Early Start (ES) and Early Finish (EF) for all tasks based on dependencies and durations
2. **Backward Pass** — Calculates Late Start (LS) and Late Finish (LF) from the project deadline or latest task
3. **Float Calculation** — Total Float = LS − ES (or LF − EF). Tasks with zero float are on the critical path
4. **Critical Path** — The longest path through the dependency graph; any delay on critical tasks delays the project

Performance target: 1000-task CPM computation in under 5ms (achieved: 4ms).

### Dependency Model

Dependencies define execution order between project tasks:

| Type | Meaning | Example |
|------|---------|---------|
| FS (Finish-to-Start) | B starts after A finishes | Default dependency type |
| SS (Start-to-Start) | B starts when A starts | Parallel work with shared start |
| FF (Finish-to-Finish) | B finishes when A finishes | Parallel work with shared end |
| SF (Start-to-Finish) | B finishes when A starts | Rare; handoff scenarios |

Each dependency supports:
- **Lag** (positive offset) — wait N days after the relationship is satisfied
- **Lead** (negative lag) — overlap by N days before the relationship requires
- **is_active** flag — soft-disable a dependency without deletion

Circular dependency detection uses iterative DFS before save.

### Timeline Events

Timeline events record the full history of scheduling-related actions on a project:

| Event Type | Trigger |
|------------|---------|
| `schedule_calculated` | Initial schedule generation or recalculation |
| `dependency_added` | New dependency created |
| `dependency_updated` | Dependency type/lag modified |
| `dependency_removed` | Dependency deleted |
| `duration_changed` | Task duration updated |
| `critical_path_changed` | Critical path composition changed |
| `milestone_reached` | Milestone date achieved |
| `schedule_drift` | Actual dates diverge from planned |

Events support filtering by type, date range, and pagination.

### Auto-Recalculation Rules

The schedule is automatically recalculated when:

1. A dependency is added, updated, or removed (CRUD triggers)
2. A project transitions to active status (`start_execution`)
3. A task duration is changed
4. The user clicks "Recalculate" manually

Each recalculation increments `schedule_version` on the project and updates `last_scheduled_at`.

### Critical Path & Float

- **Critical Path tasks**: Float = 0. Any delay directly delays project completion.
- **Non-critical tasks**: Float > 0. Can be delayed by up to their float value without impacting the project end date.
- The UI highlights critical path tasks with distinct styling and provides a toggle to show/hide the critical path overlay.

### UI Components

The Timeline/Gantt tab on the Project Detail page includes:

- **Activity bars** — Horizontal bars representing task start/end with progress fill
- **Milestones** — Diamond markers for milestone dates
- **Today marker** — Vertical line showing current date position
- **Zoom controls** — Day, Week, Month granularity
- **Critical path toggle** — Highlight/dim critical vs non-critical tasks
- **Recalculate button** — Manual schedule recalculation trigger
- **Timeline events section** — Chronological event feed with pagination and type filtering
- **Dependency arrows** — Visual connections between dependent tasks

### Database Schema (Migration 093)

| Table/Column | Purpose |
|--------------|---------|
| `project_timeline_events` | Stores all scheduling-related events per project |
| `projects.schedule_version` | Incremented on each recalculation |
| `projects.last_scheduled_at` | Timestamp of most recent schedule computation |
| `project_task_dependencies.is_active` | Soft-disable flag for dependencies |

### Files

| File | Purpose |
|------|---------|
| `migrations/093_project_timeline_scheduling.sql` | Schema: timeline events table, scheduling columns |
| `src/lib/project-instance/project-scheduling-service.ts` | Engine: CPM scheduling, forward/backward pass, float, recalculation |
| `src/lib/project-instance/project-dependency-service.ts` | Engine: dependency CRUD, validation, circular detection, cascade |
| `src/lib/project-instance/project-timeline-service.ts` | Engine: timeline event recording, retrieval, filtering, counts |
| `src/pages/workspace/api/project-scheduling.ts` | API: GET/POST scheduling, dependencies, timeline endpoints |
| `src/pages/workspace/projects/[id]/index.astro` | UI: Timeline/Gantt tab, activity bars, milestones, controls |
| `tests/project-scheduling.test.ts` | 56 comprehensive tests |

---

## Summary

These guidelines are binding rules, not suggestions. Following them ensures:

1. **Multi-industry readiness** — Any company, any industry, works on day one without code changes.
2. **Long-term maintainability** — One codebase, shared engines, no duplication.
3. **Architectural integrity** — Documentation stays current, decisions are recorded, nothing drifts.
4. **Quality assurance** — Small tasks, focused PRs, comprehensive tests, type safety.
5. **Team continuity** — Any developer or AI agent can pick up exactly where another left off.

The architecture documents are living documents. They evolve with every phase. But they always lead implementation — never the other way around.

---

## Project Workspace — Tab Navigation

The Project Detail page (`src/pages/workspace/projects/[id]/index.astro`) is organized as a tabbed workspace. This is the central place where users manage every aspect of a project.

### Tab Structure

| # | Tab | Purpose | Status |
|---|-----|---------|--------|
| 1 | **Overview** | High-level project summary: KPI cards, Planned vs Actual, Progress Summary, Milestones, Project Info | Default tab |
| 2 | **RFQs** | Linked RFQs table with status, values, links to RFQ detail | Active |
| 3 | **Activities** | Full Activities Grid with filtering, search, status updates, detail drawer | Execution only |
| 4 | **Timeline** | Gantt chart, zoom controls, critical path toggle, today marker, timeline events | Execution only |
| 5 | **Documents** | Project documents management (upload/preview/download/delete), Comments section | Execution only |
| 6 | **Team** | Project team management via project_team_mappings (add/remove/edit members) | Active |
| 7 | **Dashboard** | Placeholder — "Coming in Phase 7.5" | Placeholder |

### Tab Navigation Requirements

- Sticky tab bar directly below the Project Header
- Only one tab panel visible at a time (CSS display toggling)
- URL hash routing: `#overview`, `#rfqs`, `#activities`, `#timeline`, `#documents`, `#team`, `#dashboard`
- Browser Back/Forward preserves tab state (via `pushState` + `popstate`)
- Page refresh preserves active tab (reads hash on load)
- Keyboard accessible: arrow keys navigate tabs, Enter/Space activates
- Responsive: horizontal scroll on mobile (overflow-x-auto)
- No page reload on tab switch
- No additional API calls on tab switch (all data pre-loaded, except Team which lazy-loads)

### Planning vs Execution Tabs

When `project.status === 'planning'`:
- **Overview** and **RFQs** show full content
- **Team** shows full content (team can be configured during planning)
- **Activities**, **Timeline**, **Documents**, **Dashboard** show placeholder message: "Start project execution to access this section."

This prevents users from interacting with execution-only features before the project is activated.

### Performance Rules

- All data is fetched once during SSR page load
- Tab switching only toggles `display: none/block` on panels
- No DOM destruction/recreation on tab switch
- Gantt chart, activities grid, comments, timeline events all retain their state across tab switches
- Team tab uses lazy loading: data fetched only on first activation

### Fixed Overlays

The Activity Detail Drawer and Document Drawer are `position: fixed` overlays placed OUTSIDE all tab panels. They work regardless of which tab is active.

### Files

| File | Purpose |
|------|---------|
| `src/pages/workspace/projects/[id]/index.astro` | Full tabbed workspace UI (single file, ~2360 lines) |
| `src/pages/workspace/api/project-team.ts` | Team management REST API (GET list/available, POST add/remove/update) |

---

## Project Team Management

The Team tab provides a management interface for the existing `project_team_mappings` table.

### Data Model (Existing — No Changes)

```sql
CREATE TABLE project_team_mappings (
  id TEXT PRIMARY KEY,
  company_id TEXT NOT NULL,
  project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  department_id TEXT NOT NULL REFERENCES departments(id) ON DELETE CASCADE,
  primary_owner_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  backup_owner_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE(project_id, department_id)
);
```

### API Endpoint

`/workspace/api/project-team`

**GET:**
- `?project_id=<id>` — List team members (JOIN users + departments for display names, emails, phone, role, status)
- `?project_id=<id>&available=true` — Get available users and departments for form selects

**POST:**
- `{ action: "add_member", project_id, department_id, primary_owner_id, backup_owner_id? }` — Add mapping (validates no duplicate department)
- `{ action: "remove_member", id }` — Remove mapping by ID
- `{ action: "update_member", id, primary_owner_id?, backup_owner_id?, department_id? }` — Update mapping

### UI Features

- Table display: Department, Primary Owner, Backup Owner, Email, Phone, Role, Status, Actions
- Add Team Member: inline form with department/user selects, loaded lazily
- Edit Member: reuses same form with pre-populated values
- Remove Member: confirmation dialog before deletion
- Empty state when no members configured
- Loading state during API calls
- Permission-gated: edit/remove buttons only shown if user has `projects.edit` permission

### Integration with Activity Ownership

When a team member is added or changed, the Activity Ownership Service (`activity-ownership-service.ts`) uses these mappings during project execution start to auto-assign activities to users based on department. The Team tab allows managing these assignments BEFORE execution begins.


---

## Project Dashboard (Phase 7.5)

The Project Dashboard provides an executive summary view for a single project. It is the seventh tab in the Project Detail Workspace.

### Architecture

```
Project Dashboard UI (tab-panel-dashboard)
        ↓ (lazy-load on tab activation)
Dashboard API (project-dashboard.ts)
        ↓
Project Dashboard Service (project-dashboard-service.ts)
        ↓ (aggregation — calls in parallel)
┌─────────────────────────────────────────────────┐
│ calculateProjectKpis()       (Phase 7.1)        │
│ calculateScheduleVariance()  (Phase 7.1)        │
│ calculateProgressSummary()   (Phase 7.1)        │
│ getMilestoneOverview()       (Phase 7.1)        │
│ getActivitiesSummary()       (Phase 7.2)        │
│ getDepartmentMetrics()       (NEW - aggregate)  │
│ getAttentionItems()          (NEW - UNION ALL)  │
│ getProgressTrend()           (NEW - timeline)   │
│ getVelocityMetrics()         (NEW - timeline)   │
└─────────────────────────────────────────────────┘
```

### Data Sources

| Data | Source Table | Notes |
|------|-------------|-------|
| KPIs, Status, Progress | `project_tasks` | Existing service functions |
| Milestones | `project_milestones` | Existing service function |
| Department Metrics | `project_tasks` (GROUP BY assigned_department_id) | Single aggregate query |
| Attention Items | `project_tasks` | UNION ALL: overdue + blocked + unassigned + critical_at_risk |
| Progress Trend | `project_timeline_events` (event_type = 'task_completed') | Cumulative by date |
| Velocity | `project_timeline_events` | 7/14/30 day windows + weekly average |

### Charts

All charts use native HTML5 Canvas API. No external chart library is introduced.

| Chart | Type | Answers |
|-------|------|--------|
| Progress Trend | Line chart with area fill | How fast is the project completing? |
| Schedule Variance | Horizontal stacked bar | Are tasks finishing early, on time, or late? |
| Activity Status | Horizontal percentage bars | What is the distribution of task states? |
| Department Performance | Progress bars per department | Which departments are on track? |

### Live Refresh

Dashboard data becomes stale after activity execution mutations. The refresh mechanism:

1. `dashboardDirty` flag set when activity mutations are detected
2. Activity mutations detected via fetch interception (POST to project-activities API)
3. Custom `activity-mutated` event dispatched on mutation detection
4. Dashboard re-fetches when:
   - Dashboard tab becomes visible while dirty
   - `visibilitychange` event fires (user returns to browser tab)
   - User clicks manual Refresh button
5. No polling — event-driven only

### Attention Required

Operational section showing items needing immediate action:

| Type | Condition | Severity |
|------|-----------|----------|
| Overdue | planned_finish < today AND status ∉ (completed, skipped) | High |
| Blocked | status = 'blocked' | High |
| Unassigned | no department AND no user AND status ∉ (completed, skipped) | Medium |
| Critical At Risk | is_critical = 1 AND due within 3 days AND not completed | High |

Each item links to the Activity Drawer for immediate action.

### Planning Projects

When `project.status === 'planning'`, the Dashboard tab shows: "Start project execution to access this section." No fake execution KPIs are displayed.

### Files

| File | Purpose |
|------|--------|
| `src/lib/project-instance/project-dashboard-service.ts` | Aggregation service (5 exported functions) |
| `src/pages/workspace/api/project-dashboard.ts` | REST API endpoint (GET + section routing) |
| `src/pages/workspace/projects/[id]/index.astro` | Dashboard tab UI (KPIs, charts, attention, refresh) |
| `tests/project-dashboard.test.ts` | 102 tests (architecture, compliance, UI structure) |

---

## Activity Planning & Schedule Management (Pre-Phase 7.6 Enhancement)

Provides live schedule editing, manual activity creation, subactivities, drag reorder, and schedule propagation for project activities.

### Architecture Principle

```
Project Template (Default Duration)
        ↓ snapshot at execution start
Project Activity (Independent Live Schedule)
        ↓
Runtime Source of Truth
```

- **Template Duration** = Default/Baseline. Used only during generation.
- **Project Activity Duration** = Runtime project value. Editable independently.
- Editing a project activity NEVER modifies the template.
- Manual activities NEVER modify the template.
- Actual dates are NEVER overwritten by replanning.

### Schedule Editing Rules (Deterministic)

| Case | User Provides | System Calculates |
|------|---------------|-------------------|
| A | Start + Duration | Finish (via working calendar) |
| B | Start + Finish | Duration (working days between) |
| C | Duration only | Finish (keep Start, recalculate) |
| D | Finish only | Duration (keep Start, recalculate) |

All three cannot be specified simultaneously. Server-side validation is mandatory.

### Parent Rollup Rule

```
Parent Progress = Σ(child_progress × child_duration) / Σ(child_duration)
```

If all children have 0 duration, uses simple average. This is documented, deterministic behavior.

### Files

| File | Purpose |
|------|---------|
| `migrations/094_activity_planning.sql` | Schema: parent_task_id + activity_source (nullable, additive) |
| `src/lib/project-instance/activity-planning-service.ts` | Engine: schedule editing, manual creation, hierarchy, reorder, rollup, archive |
| `src/pages/workspace/api/activity-planning.ts` | API: GET hierarchy/rollup, POST edit_schedule/create_*/reorder/archive/rollup |
| `src/pages/workspace/projects/[id]/index.astro` | UI: Edit Schedule drawer, + Add Activity, ☰ drag reorder |
| `tests/activity-planning.test.ts` | 117 comprehensive tests |

### Key Constraints

- Drag/reorder changes ONLY sort_order — NEVER creates/removes dependencies
- Schedule propagation uses existing `recalculateProjectSchedule()` (CPM)
- Subactivities use `parent_task_id` FK on same `project_tasks` table — no separate table
- Manual activities set `activity_source = 'manual'`, `source_milestone_id = NULL`
- Archiving uses `status = 'skipped'` (soft-delete) — no hard DELETE
- Existing projects unaffected: NULL parent_task_id = root, NULL activity_source = inferrable
