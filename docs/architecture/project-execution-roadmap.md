# Project Execution — Implementation Roadmap

**Status:** Active  
**Date:** 2026-07-27  
**Last Updated:** 2026-07-27  
**Author:** Raman Gangane  
**Current Phase:** Phase 2 — Project Template Engine (Ready to Start)

---

## Development Philosophy

### Architecture First

Every feature begins with architecture documentation. No implementation without a documented design. The architecture document is updated before code is written. This prevents throwaway work and ensures every piece fits the whole.

### Engine First

Build the engines (data layer + business logic) before any UI. Engines must be testable and usable independently. A properly built engine can serve any UI — page, API, dashboard widget, or future mobile app.

### UI Last

User interfaces are the final layer. They consume engine APIs. Building UI first leads to tightly coupled code that's impossible to refactor. Build the engine, validate with tests, then wrap with UI.

### Small Incremental Tasks

One task = one clearly defined deliverable. Small tasks are reviewable, testable, and reversible. Large tasks are none of these. Each PR should be focused on a single engine function, a single migration, or a single UI component.

### Reuse Existing Engines

Before building anything new, check if an existing engine already provides the capability. Workflow, Notification, Timeline, Audit, Permission, and Document engines already exist. Extend them — never duplicate them.

### Dynamic by Default

Every feature must work with template-defined configuration. If you're writing an `if` statement that checks a specific milestone name, department name, or industry term — stop. That logic belongs in a template, not in code.

---

## Development Phases

---

### Phase 1 — Architecture

**Purpose:**  
Establish the complete architectural foundation for the Project Execution module. Define all engines, their boundaries, interactions, database concepts, and design principles before any implementation begins.

**Scope:**  
- Product Vision and Business Objectives
- RFQ → Project relationship design
- High-Level Architecture with engine boundaries
- Core Engine Architecture (4 new engines + 6 reused engines)
- Dynamic Design Philosophy documentation
- Multi-Industry Design validation
- Integration strategy with existing RFQ architecture
- Future Extensibility planning
- Architecture Decision Log initialization
- Open Questions documentation
- Development Guidelines and standard prompt

**Dependencies:**  
- Multi-Industry Refactor architecture (complete)
- RFQ Tracker module (complete)

**Deliverables:**  
- `/docs/architecture/project-execution-architecture.md`
- `/docs/architecture/project-execution-roadmap.md`
- `/docs/architecture/project-execution-guidelines.md`
- Architecture Decision Log (initial 8 entries)
- Open Questions list (8 items for resolution)

**Completion Criteria:**  
- All three architecture documents created and approved
- Architecture Decision Log has initial entries
- Open Questions documented with status
- No implementation code created
- No database migrations created
- Phase 2 prerequisites are clearly defined

**Status:** ✅ Completed (2026-07-27)

---

### Phase 2 — Project Template Engine

**Purpose:**  
Build the engine that defines, stores, and manages project templates. Templates are the blueprints from which project instances are created. This is the foundational engine — everything else builds upon it.

**Scope:**  
- Database schema for `project_templates` and `project_template_milestones`
- CRUD operations for project templates (create, read, update, delete)
- Template milestone management (add, remove, reorder milestones)
- Default duration per milestone (in working days)
- Department/role assignment per milestone
- Template activation/deactivation
- Template versioning concept (projects reference the version they were created from)
- Template validation (no orphan milestones, valid sequences, valid department references)
- Multiple templates per company (by product type, manufacturing process, complexity)
- Template selection rules (which template to use for which type of project)

**Dependencies:**  
- Phase 1 (Architecture) — complete and approved
- Existing `departments` table and department management system
- Existing company structure

**Deliverables:**  
- Migration files for project template tables
- `src/lib/project/template-engine.ts` — core template service
- `src/lib/project/types.ts` — shared type definitions
- API endpoints for template CRUD
- Template validation logic
- Unit tests for template engine
- Template seeding for demo/test companies

**Completion Criteria:**  
- Templates can be created, read, updated, and deleted per company
- Milestones can be added, removed, and reordered within templates
- Each milestone has: name, duration, sequence, department assignment, screen_key
- Template validation prevents invalid configurations
- All operations scoped by `company_id`
- Unit tests pass for all template engine functions
- No hardcoded milestone names or industry references in engine code

**Status:** 🔵 Ready to Start (current phase)

---

#### Phase 2 Implementation Tasks

Phase 2 is divided into smaller, sequential implementation tasks. Each task is independently deliverable and testable.

---

#### Phase 2.1 — Project Template Foundation

**Purpose:**  
Build the reusable Project Template management foundation. This is the core data layer, service, API, and admin interface for managing project templates.

**Includes:**  
- Database migration for `project_templates` table
- CRUD operations (create, read, update, delete)
- Service layer (`src/lib/project/template-engine.ts`)
- Type definitions (`src/lib/project/types.ts`)
- Input validation
- Permission Engine integration
- Audit Engine integration
- Admin UI for template management

**Does NOT Include:**  
- Milestones
- RFQ Mapping
- Versioning
- Preview
- Scheduling
- Dependencies
- Project Creation

**Status:** ✅ Completed (2026-07-27)

---

#### Phase 2.2 — Milestone Template Engine

**Purpose:**  
Introduce reusable Milestone Templates within Project Templates.

**Includes:**  
- Database migration for `project_template_milestones` table
- Milestone CRUD (add, remove, update)
- Milestone ordering / sequencing
- Groups (logical grouping of milestones)
- Mandatory / Optional flag per milestone
- Hierarchy (parent / child milestones)
- Department / role assignment per milestone
- Default duration per milestone (in working days)
- `screen_key` assignment per milestone

**Does NOT Include:**  
- Scheduling
- Dependencies
- Calendar
- Execution / project instances

**Dependencies:**  
- Phase 2.1 (Project Template Foundation) — templates must exist before milestones can be added

**Status:** 🔵 Ready to Start

---

#### Phase 2.3 — RFQ ↔ Project Template Mapping

**Purpose:**  
Connect RFQ Workflow Templates with Project Templates. When an RFQ is won, the system should suggest (or auto-select) the appropriate Project Template based on the RFQ workflow that was used.

**Includes:**  
- Database migration for mapping table
- Mapping CRUD (link RFQ workflow template → project template)
- Auto-suggestion logic (given a won RFQ, suggest a project template)
- Override support (user can select a different template)
- Lookup service (query which project template maps to which RFQ workflow)

**Does NOT Include:**  
- Project creation / instantiation
- Scheduling

**Dependencies:**  
- Phase 2.1 (Project Template Foundation) — project templates must exist
- Existing RFQ Workflow Template system

**Status:** ⬜ Planned

---

#### Phase 2.4 — Project Template Versioning

**Purpose:**  
Implement template lifecycle management. Templates evolve over time, and projects created from older versions must retain their original configuration (freeze-on-create).

**Includes:**  
- Version history tracking
- Duplicate template (create new version from existing)
- Archive template
- Activate / Deactivate template
- Frozen copy strategy (project stores template snapshot at creation time)

**Does NOT Include:**  
- Project creation (that's Phase 6)
- Diff / comparison between versions

**Dependencies:**  
- Phase 2.1 (Project Template Foundation)
- Phase 2.2 (Milestone Template Engine) — versioning must capture milestones

**Status:** ⬜ Planned

---

#### Phase 2.5 — Template Validation & Preview

**Purpose:**  
Validate template completeness before use. Ensure templates are correctly configured and provide a preview of what a project created from this template would look like.

**Includes:**  
- Validation engine (check template completeness, required fields, valid references)
- Preview screen (render what a project from this template would contain)
- Usage statistics (how many projects use this template)
- Completeness check (percentage complete, missing items)

**Does NOT Include:**  
- Scheduling preview (no date calculations)
- Dependency validation (that's Phase 4)

**Dependencies:**  
- Phase 2.1 (Project Template Foundation)
- Phase 2.2 (Milestone Template Engine)

**Status:** ⬜ Planned

---

#### Phase 2.6 — Phase 2 Sign-off

**Purpose:**  
Review the complete Phase 2 implementation. Resolve outstanding issues. Update documentation. Freeze the implementation. Approve Phase 2 and prepare for Phase 3.

**Includes:**  
- Full implementation review
- Bug fixes and edge cases
- Documentation update (architecture docs, inline docs, API docs)
- Test coverage verification
- Performance validation
- Phase 2 freeze
- Phase 3 readiness assessment

**Dependencies:**  
- Phase 2.1, 2.2, 2.3, 2.4, 2.5 — all complete

**Status:** ⬜ Planned

---

### Phase 3 — Scheduling Engine

**Purpose:**  
Calculate project timelines from template durations, start dates, dependencies, and working calendars. The scheduling engine takes a template's milestone durations and produces concrete dates for each milestone.

**Scope:**  
- Forward scheduling algorithm (start date → calculate all milestone end dates)
- Backward scheduling algorithm (deadline → calculate required start dates)
- Critical path identification
- Slack/float calculation per milestone
- Re-scheduling on milestone completion (actual vs planned drift)
- Re-scheduling on delay (push downstream milestones automatically)
- Estimated completion date calculation for the overall project
- Schedule validation (no impossible dates, no past-date scheduling)

**Dependencies:**  
- Phase 2 (Project Template Engine) — milestone durations defined in templates
- Phase 5 (Working Calendar Engine) — working days calculation needed for date math

**Deliverables:**  
- `src/lib/project/scheduling-engine.ts`
- Forward scheduling function
- Backward scheduling function
- Critical path calculation function
- Slack/float calculation function
- Re-scheduling function (on change propagation)
- Unit tests with various template configurations and edge cases

**Completion Criteria:**  
- Given a template with milestones + durations + dependencies + calendar, produces a complete date schedule
- Forward and backward scheduling both produce valid results
- Critical path correctly identified
- Slack values correctly calculated for all non-critical milestones
- Re-scheduling correctly cascades changes to downstream milestones
- Engine works with any template structure (not hardcoded to any industry)
- Unit tests cover: simple linear, parallel paths, complex dependency graphs, zero-duration milestones

**Status:** ⬜ Not Started

---

### Phase 4 — Dependency Engine

**Purpose:**  
Manage relationships between milestones. Determines which milestones can start, which are blocked, and what happens when one milestone is delayed or completed early.

**Scope:**  
- Dependency types: FS (Finish-to-Start), SS (Start-to-Start), FF (Finish-to-Finish), SF (Start-to-Finish)
- Lead time (overlap — start before predecessor finishes) per dependency
- Lag time (gap — wait after predecessor finishes) per dependency
- Circular dependency detection and prevention
- Dependency validation on template save
- Blocked/unblocked status resolution for milestones
- Cascade delay calculation (one milestone delayed → impact on all dependents)
- Dependency graph builder (topological sort)
- Database schema for `project_template_dependencies` and `project_dependencies`

**Dependencies:**  
- Phase 2 (Project Template Engine) — milestones must exist before dependencies can reference them

**Deliverables:**  
- Migration files for dependency tables
- `src/lib/project/dependency-engine.ts`
- Dependency CRUD operations
- Circular dependency detection algorithm
- Topological sort for execution order
- Cascade impact calculator
- Dependency graph builder
- Unit tests

**Completion Criteria:**  
- All four dependency types (FS, SS, FF, SF) correctly implemented
- Lead and lag time correctly applied to date calculations
- Circular dependencies detected and rejected before save
- Cascade impact correctly calculates the full downstream effect of a delay
- Topological sort produces valid execution order
- Engine works with any dependency graph structure
- Unit tests cover: linear chains, parallel branches, complex DAGs, cycle detection, lead/lag combinations

**Status:** ⬜ Not Started

---

### Phase 5 — Working Calendar Engine

**Purpose:**  
Define and calculate working days for scheduling. Different companies (and potentially different departments) may have different working patterns, holidays, and non-working days.

**Scope:**  
- Company-level working calendar (default working days pattern, e.g., Mon-Sat)
- Holiday management (add/remove holidays per year)
- Calendar exception handling (special working days that override the pattern)
- Working days calculation: "given start date and N working days, what is the end date?"
- Working days between two dates: "how many working days between date A and date B?"
- Is-working-day check: "is this specific date a working day?"
- Database schema for `working_calendars` and `calendar_exceptions`
- Default calendar seeding for new companies

**Dependencies:**  
- Phase 1 (Architecture) — calendar concepts defined
- No dependency on other engines (calendar is standalone)

**Deliverables:**  
- Migration files for calendar tables
- `src/lib/project/calendar-engine.ts`
- Calendar CRUD operations
- Working day calculation functions (add days, count days, is-working-day)
- Holiday management API
- Default calendar seeding for new companies
- Unit tests

**Completion Criteria:**  
- Can define a company's working day pattern (which days of week are working days)
- Can add/remove holidays and exceptions
- "Start date + N working days = end date" correctly skips non-working days and holidays
- "Days between A and B" correctly counts only working days
- Calendar is company-scoped (each company has its own)
- Default calendar created when a new company signs up
- Unit tests cover: standard 5-day week, 6-day week, holidays spanning weekends, consecutive holidays, edge cases around year boundaries

**Status:** ⬜ Not Started

---

### Phase 6 — Project Instance Generator

**Purpose:**  
The orchestrator that creates a complete project instance from a Won RFQ. It reads the template, invokes the Scheduling Engine, Dependency Engine, and Calendar Engine to produce a fully scheduled project with all milestones, dependencies, and assignments populated.

**Scope:**  
- Listen for / respond to RFQ "Won" event
- Select appropriate project template (by manufacturing process, product type, or default)
- Create `projects` record linked to RFQ, customer, and company
- Instantiate all milestones from template (copy with calculated dates)
- Instantiate all dependencies from template
- Calculate full schedule using Scheduling Engine + Calendar Engine + Dependency Engine
- Assign default owners from template configuration
- Record project creation event in Timeline Engine
- Send notifications via Notification Engine (project created, assignments made)
- Update RFQ status to `project_execution`
- Provide bidirectional navigation links (RFQ ↔ Project)

**Dependencies:**  
- Phase 2 (Project Template Engine) — templates must exist to instantiate
- Phase 3 (Scheduling Engine) — for date calculation
- Phase 4 (Dependency Engine) — for dependency instantiation
- Phase 5 (Working Calendar Engine) — for working day awareness
- Existing Timeline Engine
- Existing Notification Engine

**Deliverables:**  
- Database migrations for `projects` and `project_milestones` tables
- `src/lib/project/instance-generator.ts` — project creation orchestrator
- Template selection logic
- Milestone instantiation logic
- Schedule calculation integration
- Dependency instantiation logic
- Timeline event recording
- Notification triggering
- RFQ status update to `project_execution`
- Integration tests (full flow: Won RFQ → complete project with schedule)

**Completion Criteria:**  
- A Won RFQ triggers project creation
- Project record correctly linked to source RFQ (bidirectional)
- All milestones from template instantiated with calculated dates
- All dependencies from template instantiated
- Schedule correctly calculated respecting calendar and dependencies
- Default owners assigned per milestone
- Timeline event recorded
- Notifications sent to assigned users
- RFQ status updated to `project_execution`
- Integration test proves full flow works end-to-end

**Status:** ⬜ Not Started

---

### Phase 7 — Project Detail Page

**Purpose:**  
The primary UI for viewing and managing a single project. Displays milestones, schedule, progress, assignments, and provides actions for updating milestone status and progress.

**Scope:**  
- Project header (customer name, RFQ reference, project dates, overall status, progress percentage)
- Milestone list with status indicators (not started, in progress, completed)
- Progress tracking per milestone (percentage and/or status)
- Milestone status transitions (not_started → in_progress → completed)
- Assignment display (who owns each milestone)
- Schedule display (planned start, planned end, actual start, actual end)
- Overdue milestone highlighting
- Actions: update progress, complete milestone, add notes
- Permission-gated actions (only assigned users can update their milestones, admins can update all)
- Navigation back to source RFQ
- Integration with Timeline Engine (show project history feed)
- Responsive design

**Dependencies:**  
- Phase 6 (Project Instance Generator) — projects must exist to display
- Permission Engine — access control for actions
- Timeline Engine — history display

**Deliverables:**  
- `/src/pages/workspace/projects/[id]/index.astro` — project detail page
- Project detail page components (header, milestone list, timeline)
- Milestone progress update API endpoint
- Milestone status transition API endpoint
- Dynamic rendering based on user role (screen_key pattern)
- Responsive design for mobile/tablet

**Completion Criteria:**  
- Project detail page renders all milestones with correct status and dates
- Users can update milestone progress (if they have permission)
- Users can transition milestone status (not_started → in_progress → completed)
- Overdue milestones are visually highlighted
- Navigation to source RFQ works
- Permission checks enforce correct access
- Page works on desktop and mobile
- Timeline shows project history events

**Status:** ⬜ Not Started

---

### Phase 8 — Timeline & Gantt

**Purpose:**  
Visual timeline and Gantt chart representation of project schedules. Provides at-a-glance understanding of project progress, critical path, dependencies, and upcoming work.

**Scope:**  
- Gantt chart component (milestones as horizontal bars on a timeline)
- Dependency arrows between milestone bars
- Critical path highlighting (different color/style for critical milestones)
- Today marker and progress fill on bars
- Planned vs Actual date comparison (visual overlay)
- Overdue milestone highlighting (bars extending past planned end)
- Zoom levels (day, week, month views)
- Timeline event view (chronological list of project events)
- Print/export capability (PDF or image)

**Dependencies:**  
- Phase 7 (Project Detail Page) — page structure to embed Gantt within
- Phase 3 (Scheduling Engine) — dates and critical path data
- Phase 4 (Dependency Engine) — dependency arrows between milestones

**Deliverables:**  
- Gantt chart component (client-side rendered, no heavy library dependency)
- Timeline event view component
- Critical path visual highlighting
- Dependency arrow rendering
- Date range navigation (scroll/pan through timeline)
- Zoom controls
- Responsive design (collapse to milestone list on mobile)

**Completion Criteria:**  
- Gantt chart correctly renders all milestones as bars with correct start/end positions
- Dependency arrows correctly connect related milestones
- Critical path milestones are visually distinct
- Today marker shows current date position
- Progress fill shows completed portion of each milestone
- Overdue milestones are visually flagged
- Zoom in/out works correctly
- Usable on desktop (full Gantt) and mobile (simplified list view)

**Status:** ⬜ Not Started

---

### Phase 9 — Project Dashboard

**Purpose:**  
Overview dashboard showing all active projects, their health status, progress, upcoming milestones, and alerts. The entry point for project managers and department heads to monitor their portfolio.

**Scope:**  
- Active projects list with overall progress indicators
- Project health status calculation (on track, at risk, delayed)
- Upcoming milestones (next 7 days, next 30 days across all projects)
- Overdue milestones alert section
- Department workload view (milestones assigned per department)
- Quick filters (by status, by customer, by department, by date range)
- Role-based views (admin sees all projects, department head sees their milestones)
- KPI widgets (projects on time %, average delay days, throughput per month)
- Work queue integration (project milestones appear as work items in existing work queue)

**Dependencies:**  
- Phase 7 (Project Detail Page) — detail page for drill-down navigation
- Phase 6 (Project Instance Generator) — projects must exist
- Permission Engine — role-based visibility and filtering

**Deliverables:**  
- `/src/pages/workspace/projects/index.astro` — project dashboard page
- Dashboard API endpoints (project summary, health calculation, upcoming milestones)
- Health status calculation logic (on_track / at_risk / delayed)
- Filter and search functionality
- Work queue integration for project milestones
- KPI calculation service
- Role-based view rendering

**Completion Criteria:**  
- Dashboard shows all projects the user has access to
- Health status correctly calculated based on milestone schedule adherence
- Upcoming milestones section shows next 7/30 day milestones
- Overdue section correctly identifies past-due milestones
- Filters work correctly (status, customer, department)
- KPI widgets show accurate metrics
- Drill-down to project detail page works
- Role-based filtering correctly limits visibility

**Status:** ⬜ Not Started

---

### Phase 10 — Manufacturing Intelligence

**Purpose:**  
Learn from completed projects to provide insights, identify patterns, and improve future project planning. The system starts understanding the company's actual manufacturing performance vs planned performance.

**Scope:**  
- Historical project data analysis (completed projects)
- Average milestone duration by type (planned vs actual)
- Common delay patterns (which milestone types are frequently late?)
- Department performance metrics (consistency, speed, reliability)
- Seasonal patterns (do projects take longer in certain months?)
- Template effectiveness scoring (which templates produce on-time projects?)
- Duration recommendation: "Based on history, this milestone type typically takes X days"
- Bottleneck identification (which milestone types cause cascading delays?)

**Dependencies:**  
- Phase 9 (Project Dashboard) — sufficient completed project data exists
- Multiple completed projects required (minimum meaningful dataset)

**Deliverables:**  
- `src/lib/project/intelligence-engine.ts`
- Historical analysis queries and aggregation functions
- Duration statistics per milestone type (average, median, p90)
- Delay pattern identification logic
- Department performance calculations
- Template effectiveness scoring
- Intelligence dashboard widgets
- Recommendation API (suggested durations for new templates)

**Completion Criteria:**  
- Given N completed projects, correctly calculates average/median/p90 duration per milestone type
- Identifies milestone types that are consistently over/under estimated
- Identifies departments that are consistently early/late
- Template effectiveness scores are meaningful and actionable
- Duration recommendations are based on actual historical data
- All analytics scoped by company_id
- Works with any template structure (not hardcoded to specific milestone names)

**Status:** ⬜ Not Started

---

### Phase 11 — Manufacturing DNA

**Purpose:**  
Build a company-specific knowledge base of manufacturing capabilities, constraints, and process relationships. This becomes the foundation for intelligent planning and capacity awareness.

**Scope:**  
- Capability registry (what processes/operations can each department handle?)
- Constraint definitions (maximum parallel jobs, typical setup time, equipment limitations)
- Material-process relationships (which materials require which processes?)
- Historical performance profiles per process type (from Phase 10 data)
- Capacity indicators (current load vs typical throughput — awareness, not full resource planning)
- Knowledge graph: departments → capabilities → constraints → historical performance

**Dependencies:**  
- Phase 10 (Manufacturing Intelligence) — historical data provides the knowledge foundation
- Existing department management system

**Deliverables:**  
- Capability definition schema and API
- Constraint management interface
- Process-material relationship mapping
- Capacity indicator calculations
- DNA dashboard (company capability overview)
- Integration with template engine (capability-aware template suggestions)

**Completion Criteria:**  
- Companies can define capabilities per department
- Constraints can be recorded (max parallel, setup time, etc.)
- Material-process relationships can be configured
- Capacity indicators calculated from current active milestones vs historical throughput
- DNA information is usable by other engines (scheduling can consider capacity)
- All data company-scoped and template-driven

**Status:** ⬜ Not Started

---

### Phase 12 — Predictive Planning

**Purpose:**  
Use historical intelligence (Phase 10) and manufacturing DNA (Phase 11) to predict project outcomes, suggest optimal schedules, and proactively identify risks before they materialize.

**Scope:**  
- Duration prediction per milestone (based on historical data + complexity factors)
- Risk scoring at project creation (likelihood of delay based on similar past projects)
- Proactive alerts: "Based on current load and history, milestone X will likely be N days late"
- Optimal start date suggestion (considering current workload and historical patterns)
- What-if simulation: "If we start this project on date X, here's the predicted timeline"
- Confidence intervals on predicted dates (optimistic, likely, pessimistic)

**Dependencies:**  
- Phase 10 (Manufacturing Intelligence) — historical analysis data
- Phase 11 (Manufacturing DNA) — capability and constraint awareness
- Sufficient historical data (minimum 20-30 completed projects for meaningful predictions)

**Deliverables:**  
- `src/lib/project/prediction-engine.ts`
- Duration prediction algorithm (statistical model)
- Risk scoring model (project-level and milestone-level)
- Proactive alert service (integrates with Notification Engine)
- What-if simulation API
- Prediction accuracy tracking (compare predictions to actuals for calibration)
- Prediction widgets for project creation and dashboard

**Completion Criteria:**  
- Duration predictions are based on relevant historical data (same template, same department)
- Risk scores are meaningful (correlate with actual outcomes over time)
- Proactive alerts trigger before deadlines are missed
- What-if simulation produces realistic timelines
- Prediction accuracy is tracked and improves over time
- System degrades gracefully with insufficient historical data (shows "insufficient data" not wrong predictions)

**Status:** ⬜ Not Started

---

### Phase 13 — Cross-Project Analytics

**Purpose:**  
Portfolio-level visibility across all projects. Understand resource utilization, identify systemic bottlenecks, optimize project scheduling at the company level, and provide strategic insights for leadership.

**Scope:**  
- Portfolio dashboard (all projects, all statuses, all departments — bird's eye view)
- Resource utilization heatmap (which departments are overloaded vs underutilized?)
- Systemic bottleneck identification (which milestone type causes the most delays across ALL projects?)
- Throughput analytics (projects completed per month, average project duration trend)
- Customer analytics (which customers' projects are most complex or most delayed?)
- Capacity planning (can we take on more work given current project load?)
- Revenue correlation (project efficiency vs margin — which project types are most profitable to execute?)
- Trend analysis (are we getting faster or slower over time?)

**Dependencies:**  
- Phase 9 (Project Dashboard) — individual project data and health metrics
- Phase 10 (Manufacturing Intelligence) — pattern analysis and historical data
- Multiple concurrent and completed projects (sufficient data for meaningful analytics)

**Deliverables:**  
- Portfolio analytics dashboard page
- Resource utilization calculations and visualizations
- Bottleneck analysis queries and reports
- Throughput reporting (projects/month, trend lines)
- Customer analytics view
- Capacity forecasting model
- Executive summary views (high-level KPIs for leadership)

**Completion Criteria:**  
- Portfolio dashboard shows complete picture across all active/completed projects
- Resource utilization correctly identifies over/under-loaded departments
- Bottleneck analysis correctly identifies systemic patterns (not one-off issues)
- Throughput metrics are accurate and show meaningful trends
- Customer analytics are useful for business decisions
- All analytics scoped by company_id
- Dashboard is usable by leadership (clear, non-technical, actionable)

**Status:** ⬜ Not Started

---

## Phase Summary

| Phase | Name | Status | Dependencies |
|-------|------|--------|--------------|
| 1 | Architecture | ✅ Completed (2026-07-27) | None |
| **2** | **Project Template Engine** | **🔵 In Progress** | **Phase 1 ✅** |
| 2.1 | Project Template Foundation | ✅ Completed (2026-07-27) | Phase 1 ✅ |
| 2.2 | Milestone Template Engine | 🔵 Ready to Start | Phase 2.1 ✅ |
| 2.3 | RFQ ↔ Project Template Mapping | ⬜ Planned | Phase 2.1 |
| 2.4 | Project Template Versioning | ⬜ Planned | Phase 2.1, 2.2 |
| 2.5 | Template Validation & Preview | ⬜ Planned | Phase 2.1, 2.2 |
| 2.6 | Phase 2 Sign-off | ⬜ Planned | Phase 2.1–2.5 |
| 3 | Scheduling Engine | ⬜ Not Started | Phase 2, Phase 5 |
| 4 | Dependency Engine | ⬜ Not Started | Phase 2 |
| 5 | Working Calendar Engine | 🔵 Ready to Start | Phase 1 ✅ |
| 6 | Project Instance Generator | ⬜ Not Started | Phase 2, 3, 4, 5 |
| 7 | Project Detail Page | ⬜ Not Started | Phase 6 |
| 8 | Timeline & Gantt | ⬜ Not Started | Phase 7, 3, 4 |
| 9 | Project Dashboard | ⬜ Not Started | Phase 7 |
| 10 | Manufacturing Intelligence | ⬜ Not Started | Phase 9 |
| 11 | Manufacturing DNA | ⬜ Not Started | Phase 10 |
| 12 | Predictive Planning | ⬜ Not Started | Phase 10, 11 |
| 13 | Cross-Project Analytics | ⬜ Not Started | Phase 9, 10 |

---

## Dependency Graph

```
Phase 1 (Architecture) ✅
  │
  ├── Phase 2 (Project Template Engine)
  │     │
  │     ├── Phase 2.1 (Template Foundation) ✅ Completed
  │     │     │
  │     │     ├── Phase 2.2 (Milestone Template Engine) ← Ready to Start
  │     │     │     │
  │     │     │     ├── Phase 2.4 (Template Versioning) ← also needs 2.1
  │     │     │     └── Phase 2.5 (Validation & Preview) ← also needs 2.1
  │     │     │
  │     │     └── Phase 2.3 (RFQ ↔ Template Mapping)
  │     │
  │     └── Phase 2.6 (Sign-off) ← needs 2.1 + 2.2 + 2.3 + 2.4 + 2.5
  │
  │     Phase 2 (complete) feeds into:
  │     ├── Phase 4 (Dependency Engine)
  │     └── Phase 3 (Scheduling Engine) ←── Phase 5 (Calendar Engine)
  │
  └── Phase 5 (Working Calendar Engine)

Phase 2 + 3 + 4 + 5 → Phase 6 (Instance Generator)
Phase 6 → Phase 7 (Detail Page)
Phase 7 → Phase 8 (Timeline & Gantt)
Phase 7 → Phase 9 (Dashboard)
Phase 9 → Phase 10 (Manufacturing Intelligence)
Phase 10 → Phase 11 (Manufacturing DNA)
Phase 10 + 11 → Phase 12 (Predictive Planning)
Phase 9 + 10 → Phase 13 (Cross-Project Analytics)
```

---

## Changelog

| Date | Change | Phase |
|------|--------|-------|
| 2026-07-27 | Initial architecture documents created. Phase 1 officially started. | Phase 1 |
| 2026-07-27 | 8 architectural decisions resolved (Decisions 9-16). All critical open questions answered. | Phase 1 |
| 2026-07-27 | Phase 1 Architecture reviewed, approved, and marked COMPLETE. Architecture frozen at v1.0. | Phase 1 |
| 2026-07-27 | Phase 2 broken into 6 implementation tasks (2.1–2.6). Roadmap refined, no architecture change. Phase 2.1 marked Ready to Start. | Phase 2 |
| 2026-07-27 | Phase 2.1 (Project Template Foundation) implemented and reviewed. Migration, service, API, UI, tests created. 60 unit tests passing, 501 total tests passing. Phase 2.1 marked COMPLETE. Phase 2.2 marked Ready to Start. | Phase 2.1 |
