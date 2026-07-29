# Project Execution — Technical Architecture

**Status:** Approved (Phase 1 Complete)  
**Date:** 2026-07-27  
**Last Updated:** 2026-07-27  
**Author:** Raman Gangane  
**Module:** Project Execution  
**Prerequisites:** Multi-Industry Refactor (complete), RFQ Tracker (complete)  
**Architecture Version:** 1.0  
**Decisions Recorded:** 17

---

## Phase 1 Sign-off

| Field | Value |
|-------|-------|
| Phase | Phase 1 — Architecture |
| Status | ✅ Approved |
| Approval Date | 2026-07-27 |
| Architecture Version | 1.0 |
| Ready for Phase 2 | Yes — Project Template Engine |

### Approval Summary

Phase 1 (Architecture) has been reviewed and approved. The following are now frozen:

- **Product Vision** — Established and approved
- **Core Engine Architecture** — 4 new engines + 6 reused engines defined
- **16 Architecture Decisions** — Recorded and finalized
- **Project Lifecycle States** — planning, active, on_hold, completed, cancelled, archived
- **RFQ → Project Relationship** — 1:1, independent numbering, bidirectional navigation
- **Template Instantiation Pattern** — Copy on create, freeze on create (milestones, dependencies, team)
- **Deliverables Model** — Multiple deliverables per project, no sub-projects
- **Dispatch Model** — Manual trigger, system recommends "Ready for Dispatch"
- **Development Philosophy** — Architecture-first, engine-first, UI-last, dynamic by default

### Architecture Freeze Notice

This architecture is now frozen at version 1.0. Future implementation must follow this approved architecture. If implementation requires an architectural change, the architecture documents must be updated, reviewed, and approved before implementation continues. See Guidelines Rule 12.

---

## Product Vision

Transform Won RFQs into fully tracked manufacturing projects with template-driven milestones, intelligent scheduling, dependency management, and real-time progress visibility — across any industry, any company configuration, without hardcoded business logic.

Project Execution is NOT a separate application. It is the natural continuation of the RFQ lifecycle within the same MfgCal platform. When an RFQ reaches "Won" status, it becomes a Project. The same engines, permissions, templates, and routing patterns that power the RFQ pipeline will power the project pipeline.

---

## Business Objectives

1. **Close the Post-Quote Gap** — Today, once an RFQ is won, tracking moves to spreadsheets or verbal follow-up. Project Execution brings that into the platform.
2. **Template-Driven Flexibility** — Every company defines its own project structure. A sheet metal shop, a rubber manufacturer, and an automotive supplier each configure their own milestones. Zero code changes per company.
3. **Scheduling Intelligence** — Auto-calculate timelines from template definitions, working calendars, and dependency graphs. Replace manual date-setting with engine-driven scheduling.
4. **Real-Time Visibility** — Every stakeholder sees project health, upcoming work, and blockers — in dashboards, Gantt charts, and work queues.
5. **Manufacturing Intelligence** — Over time, learn from completed projects to predict timelines, identify bottlenecks, and suggest optimizations.
6. **Platform Leverage** — Maximize reuse of existing engines (Workflow, Notification, Timeline, Audit, Permission). Build less, deliver more.

---

## Scope

### In Scope

- Project creation from Won RFQs
- Template-driven milestone and stage definition
- Schedule calculation from templates + calendars + dependencies
- Progress tracking per milestone
- Project dashboards and reporting
- Timeline and Gantt visualization
- Resource assignment at project level
- Working calendar awareness (holidays, working days)
- Cross-project analytics
- Manufacturing intelligence and predictive planning

### Out of Scope

- Not a standalone application (lives within the same MfgCal codebase)
- Not a replacement for the RFQ module (RFQ remains the quoting phase)
- Not a full ERP (no inventory, no accounting, no HR)
- Not a project management tool like Jira/Asana (focused on manufacturing execution)
- Not a shop-floor control system (high-level tracking, not machine-level)
- Not financial accounting (no invoicing, payment tracking)

---

## RFQ → Project Relationship

### Lifecycle Flow

```
Lead
  ↓
RFQ
  ↓
Department Reviews
  ↓
Quotation
  ↓
Quote Submitted
  ↓
Won
  ↓
Project Execution
  ↓
Dispatch
  ↓
Completed
```

### Key Rules

| Rule | Description |
|------|-------------|
| Origin | A Project is always created from a Won RFQ. No other entry point exists. |
| Cardinality | One RFQ produces exactly one Project (1:1 relationship). One order = one project. |
| RFQ Preservation | The RFQ record remains intact — it is the commercial/historical source of truth. |
| Project Role | The Project record is the operational/execution source of truth. |
| Inheritance | Projects carry forward: customer, line items, quantities, specifications, documents, pricing context. |
| Trigger | The transition from Won → Project Execution is a system event that triggers project creation. |
| Navigation | Users can always navigate: RFQ → Project AND Project → RFQ. Bidirectional links are mandatory. |
| Numbering | Projects have their own independent numbering: `PRJ-YYYY-NNNNN`. Separate from RFQ numbering (`RFQ-YYYY-NNNNN`). |
| Template Suggestion | The RFQ's workflow template suggests the matching project template. Users can override during creation. |

### Project Numbering

Projects and RFQs have independent numbering sequences:

```
RFQ:     RFQ-2027-00451
              ↓
Project: PRJ-2027-00125
```

- Project numbers are auto-generated at creation
- Year prefix aids chronological filtering
- Sequential within each company
- Every project stores its `source_rfq_id` for traceability
- Navigation works bidirectionally regardless of number gaps

### Template Suggestion During Project Creation

```
RFQ Workflow Template (used during RFQ creation)
  │
  │  Example: "Automotive Press Part"
  ↓
Suggested Project Template
  │
  │  Example: "Progressive Tool Development"
  ↓
User confirms OR overrides selection
  ↓
Project created with selected template
```

The mapping between RFQ workflow templates and project templates provides intelligent defaults. Users always have the option to select a different project template if the suggestion doesn't fit (e.g., a custom project for a specific customer requirement).

### Data Flow: Won RFQ → Project Creation

```
Won RFQ (rfq.status = 'won')
    │
    ▼
System Event: RFQ_WON
    │
    ▼
Project Instance Generator
    │
    ├── 1. Suggest project template (based on RFQ workflow template mapping)
    ├── 2. User confirms or overrides template selection
    ├── 3. Generate project number (PRJ-YYYY-NNNNN)
    ├── 4. Create project record (linked to rfq_id, customer_id, company_id)
    ├── 5. Instantiate milestones from template (with calculated dates)
    ├── 6. Instantiate dependencies from template
    ├── 7. Calculate schedule (Scheduling Engine + Working Calendar Engine)
    ├── 8. Copy team assignments from template into project (frozen)
    ├── 9. Record timeline event (Timeline Engine)
    ├── 10. Send notifications (Notification Engine)
    └── 11. Update RFQ status to 'project_execution'
```

---

## High-Level Architecture

```
┌─────────────────────────────────────────────────────────────────────────┐
│                            PRESENTATION LAYER                            │
│  Project Dashboard │ Project Detail │ Gantt View │ Calendar │ Analytics │
└─────────────────────────────┬───────────────────────────────────────────┘
                              │
┌─────────────────────────────▼───────────────────────────────────────────┐
│                             ENGINE LAYER                                  │
│                                                                          │
│  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐  ┌────────────┐  │
│  │   Project    │  │  Scheduling  │  │  Dependency  │  │  Working   │  │
│  │  Template    │  │   Engine     │  │   Engine     │  │  Calendar  │  │
│  │   Engine     │  │   (NEW)      │  │   (NEW)      │  │   Engine   │  │
│  │   (NEW)      │  │              │  │              │  │   (NEW)    │  │
│  └──────────────┘  └──────────────┘  └──────────────┘  └────────────┘  │
│                                                                          │
│  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐  ┌────────────┐  │
│  │  Workflow    │  │ Notification │  │  Timeline    │  │   Audit    │  │
│  │  Engine      │  │   Engine     │  │   Engine     │  │   Engine   │  │
│  │  (REUSED)    │  │  (REUSED)    │  │  (REUSED)    │  │  (REUSED)  │  │
│  └──────────────┘  └──────────────┘  └──────────────┘  └────────────┘  │
│                                                                          │
│  ┌──────────────┐  ┌──────────────┐                                     │
│  │ Permission   │  │  Document    │                                     │
│  │   Engine     │  │   Engine     │                                     │
│  │  (REUSED)    │  │  (REUSED)    │                                     │
│  └──────────────┘  └──────────────┘                                     │
└─────────────────────────────┬───────────────────────────────────────────┘
                              │
┌─────────────────────────────▼───────────────────────────────────────────┐
│                             DATA LAYER                                    │
│                                                                          │
│  D1 Database (Cloudflare)                                                │
│  ┌────────────────────────────────────────────────────────────────────┐  │
│  │ project_templates │ project_template_milestones │ projects         │  │
│  │ project_milestones │ project_template_dependencies │               │  │
│  │ project_dependencies │ calendar_master │ calendar_exceptions     │  │
│  │ project_assignments │ project_timeline_events │ project_deliverables│  │
│  │ project_number_sequences                                           │  │
│  └────────────────────────────────────────────────────────────────────┘  │
└─────────────────────────────────────────────────────────────────────────┘
```

---

## Core Engine Architecture

### 1. Project Template Engine (NEW)

Defines the blueprint for how projects are structured. Companies create templates with milestones, dependencies, durations, and assignments. When a project is created, the template is instantiated into a concrete project.

**Responsibilities:**
- Store and manage project templates per company
- Define milestones with estimated durations, sequences, and ownership
- Define dependency relationships between template milestones
- Define department/role assignment per milestone
- Support multiple templates per company (by product type, manufacturing process, complexity)
- Template versioning (projects reference the template version they were created from)
- Template validation (no orphan milestones, valid sequences, no circular dependencies)

**Key Principle:** Templates are blueprints. They define WHAT a project looks like. The engine never interprets milestone names or makes industry-specific decisions.

### 2. Scheduling Engine (NEW)

Calculates project timelines from template definitions, dependencies, and working calendars.

**Responsibilities:**
- Forward scheduling (from start date, calculate all milestone end dates)
- Backward scheduling (from deadline, calculate required start dates)
- Critical path calculation
- Buffer/slack identification per milestone
- Re-scheduling on changes (milestone completion, delays, calendar changes)
- Estimated vs Actual tracking
- Cascade recalculation when upstream milestones change

**Key Principle:** The scheduling engine is a pure date calculator. It takes durations, dependencies, and calendar rules as input — it never knows what the milestones represent.

### 3. Dependency Engine (NEW)

Manages relationships between milestones. Determines which milestones can start, which are blocked, and what happens when one milestone is delayed or completed.

**Responsibilities:**
- All four dependency types: FS (Finish-to-Start), SS (Start-to-Start), FF (Finish-to-Finish), SF (Start-to-Finish)
- Lead time (overlap) and Lag time (gap) per dependency
- Circular dependency detection and prevention
- Dependency validation on template save
- Blocked/unblocked status resolution
- Cascade delay calculation (one milestone delayed → impact on all dependents)

**Key Principle:** Dependencies are mathematical relationships between nodes. The engine resolves order and blocking without knowing what the milestones do.

### 4. Working Calendar Engine (NEW — Platform Service)

A domain-agnostic platform service that provides reusable working-day calculations. Lives at `src/lib/calendar/` (platform-level, NOT inside `src/lib/project/`). Has zero knowledge of what consumes it — Projects, RFQs, Workflows, Dispatch, and any future module all use the same calendar functions without modification. (See Decision #21.)

**Responsibilities:**
- Define working days per company (Mon-Fri, Mon-Sat, custom patterns)
- Holiday management (national, company-specific, department-specific)
- Calendar exception handling (special working days, half-days)
- Working days calculation: "given start date + N working days → end date"
- Working days between two dates calculation
- Support multiple calendars per company (company-level + department overrides)

**Key Principle:** Calendars are data, not code. No hardcoded holidays, no hardcoded work weeks. Everything from configuration.

**Platform Service Rules (Decision #21):**
- Location: `src/lib/calendar/` (own module directory, own types file)
- Import direction: Domain modules → Calendar. Never Calendar → Domain modules.
- API namespace: `/api/calendars/` (no domain prefix)
- Tables: `calendar_master`, `calendar_working_days`, `calendar_exceptions` (no module prefix)
- The engine answers generic questions (is this a working day? add N days) — it never asks WHY.

### 5. Workflow Engine (REUSED — existing)

The existing template-driven workflow engine from the RFQ module. Reused for project milestone status transitions, approval gates, and routing.

### 6. Notification Engine (REUSED — existing)

Extended to support project events: milestone due, milestone overdue, milestone completed, dependency unblocked, project on-hold, project resumed.

### 7. Timeline Engine (REUSED — existing)

Extended to record project events: project created, milestone started, milestone completed, project rescheduled, project on-hold, project resumed, project dispatched, project completed.

### 8. Audit Engine (REUSED — existing)

Extended to track project changes: schedule changes, assignment changes, status overrides, calendar modifications.

### 9. Permission Engine (REUSED — existing)

Extended to support project-level permissions: who can view projects, who can update milestones, who can reschedule, who can change assignments.

### 10. Document Engine (REUSED — existing)

Extended to support project-level and milestone-level document attachments.

---

## Module Boundaries

### Project Execution owns:
- Project lifecycle management (planning → active → on_hold → completed → cancelled → archived)
- Project template definition and instantiation
- Milestone management and progress tracking
- Schedule calculation and recalculation
- Dependency resolution
- Working calendar management
- Project deliverables management
- Project-level dashboards and analytics

### Project Execution shares with RFQ:
- Workflow Engine (status transitions)
- Permission Engine (access control)
- Notification Engine (alerts and reminders)
- Timeline Engine (event history)
- Audit Engine (change tracking)
- Document Engine (file management)
- Company structure and team mapping
- Customer data

### Project Execution does NOT own:
- RFQ creation or quoting (belongs to RFQ module)
- User authentication (belongs to Auth module)
- Company settings (belongs to Settings module)
- Department management (belongs to Company module)
- Financial records (out of scope)

---

## Project Deliverables (Decision 10)

A single Project can produce multiple Deliverables. This supports partial deliveries without introducing sub-project complexity.

### Structure

```
Project (PRJ-2027-00125)
  │
  ├── Deliverable 1 — "Phase 1: Prototype samples (50 pcs)"
  ├── Deliverable 2 — "Phase 2: Pre-production batch (5,000 pcs)"
  └── Deliverable 3 — "Phase 3: Full production (95,000 pcs)"
```

### Key Principles

- A Project has one or more Deliverables
- Deliverables are defined during project planning
- Each Deliverable can be dispatched independently
- Milestones may be associated with specific Deliverables (or apply to the project overall)
- Dispatch Tracking (future module) manages actual shipment against Deliverables
- No sub-project hierarchy — Deliverables are a flat list within a Project

### Relationship to Dispatch

```
Project (execution record)
  └── Deliverables (what needs to be delivered)
        └── Dispatches (actual shipments — handled by Dispatch Tracking module)
```

Project Execution defines WHAT must be delivered (Deliverables).  
Dispatch Tracking manages HOW and WHEN it is shipped (Dispatches).  
These are separate concerns handled by separate modules.

---

## Dynamic Design Philosophy

The same philosophy that drives the multi-industry RFQ workflow engine drives Project Execution:

### 1. Templates Define Structure

Companies configure their project milestones, dependencies, and assignments through templates. Developers never hardcode project structure.

### 2. Engine is Blind

The scheduling engine calculates dates without knowing what milestones represent. The dependency engine resolves order without knowing what tasks do. The calendar engine counts working days without knowing what industry it serves.

### 3. screen_key Pattern Extends

Project milestones will use `screen_key` to determine what UI to render — the same pattern used in RFQ workflow steps. A milestone with `screen_key = 'quality_checklist'` renders differently from one with `screen_key = 'document_upload'`, but the engine treats them identically.

### 4. No Business Logic in Engine Code

The engine code executes template instructions. It never makes assumptions about:
- What milestones mean
- What industries exist
- What departments are called
- What order things should happen in
- How long things should take

All of this comes from templates and configuration.

### 5. Configuration Over Code

Adding a new milestone type = template change (admin UI).  
Adding a new industry = new template (admin UI).  
Adding a new dependency = template configuration (admin UI).  
None of these require code changes.

### Template Instantiation Pattern

```
Template (Blueprint)                    Project (Instance)
─────────────────────                   ──────────────────
project_templates           →           projects
project_template_milestones →           project_milestones
project_template_dependencies →         project_dependencies
project_team_mapping        →           project_assignments
```

When a project is created:
1. Suggest project template based on RFQ workflow template (user confirms or overrides)
2. Read the selected template
3. Copy all template milestones into project milestones (with calculated dates)
4. Copy all template dependencies into project dependencies
5. Apply working calendar to calculate actual dates
6. Copy team assignments from template defaults into project assignments
7. Generate project number (PRJ-YYYY-NNNNN)
8. Link to source RFQ (bidirectional)

### Freeze-on-Create Principle (Decisions 12, 16)

Once a project is created, it is **fully independent** of its source template:

| What's frozen | Meaning |
|---------------|---------|
| Milestones | Template milestone changes do NOT affect existing projects |
| Dependencies | Template dependency changes do NOT affect existing projects |
| Team assignments | Template team mapping changes do NOT affect existing projects |
| Durations | Template duration changes do NOT affect existing projects |

Only an **authorised user** can manually modify an existing project's milestones, team, or schedule. This ensures stability for in-progress work.

Future template edits only affect **newly created** projects.

---

## Multi-Industry Design

| Industry | Example Project Template |
|----------|--------------------------|
| Sheet Metal | Design Review → Material Procurement → Laser Cutting → Bending → Welding → Surface Treatment → Assembly → QC → Dispatch |
| Rubber Products | Mold Design → Mold Manufacturing → Raw Material → Mixing → Molding → Curing → Trimming → Testing → Dispatch |
| Automotive (APQP) | Planning → Design FMEA → Process FMEA → Tooling → Trial Run → PPAP Submission → Mass Production → Delivery |
| General Manufacturing | Engineering → Procurement → Production → Quality → Packaging → Shipping |
| Electronics | PCB Design → Component Sourcing → SMT Assembly → Testing → Firmware Flash → Packaging → Shipping |
| Textiles | Pattern Design → Fabric Sourcing → Cutting → Stitching → Finishing → QC → Packaging |

All of these are template configurations. The engine code is identical for all. A company can create multiple templates (one per product type, one per customer complexity, etc.) and select the appropriate template when a project is created.

---

## Integration with Existing RFQ Architecture

### Shared Infrastructure

| Component | How Project Execution Uses It |
|-----------|-------------------------------|
| `workflow_templates` / `workflow_template_steps` | Same pattern extended for project templates (separate template type) |
| `template-service.ts` | Extended to serve project templates alongside RFQ workflow templates |
| Permission Engine / `access_type` | Same role system for project access control |
| Work Queue | Project milestones appear as tasks in department work queues |
| Notification Engine | Project events trigger notifications through the same channels |
| Timeline Engine | Project history recorded with the same event structure |
| Audit Engine | Project changes audited with the same mechanism |
| Feature flag pattern | `use_project_execution` flag for gradual per-company rollout |
| `screen_key` pattern | Project milestones use screen_keys for UI resolution |
| Document Engine | Project documents managed through the same upload/download/list system |
| Company structure | Same `companies`, `departments`, `company_users` tables |

### Navigation Architecture

```
┌──────────────────┐         ┌──────────────────┐
│ RFQ-2027-00451   │ ──────► │ PRJ-2027-00125   │
│ (Won)            │         │ (Active)         │
│                  │ ◄────── │                  │
└──────────────────┘         └──────────────────┘
```

- RFQ detail page shows a "View Project" link when status = `project_execution`
- Project detail page shows "Source RFQ" link with RFQ reference number
- Both links are always visible and always work
- Numbers are independent — RFQ-451 might produce PRJ-125 (no correlation required)

### Status Continuity

The RFQ status progression extends naturally:

```
RFQ Statuses:          new → reviewing → ... → won → project_execution
Project Statuses:      planning → active → on_hold → completed → archived
```

The `project_execution` RFQ status indicates "this RFQ has become a project." The project's own lifecycle takes over from there. Project starts in `planning` status immediately upon creation.

---

## Project Lifecycle States

Project status represents overall execution health. It does NOT depend on milestone names or milestone completion state. Status and milestones are independent concepts:
- **Status** = Where is the project overall? (health/state)
- **Milestones** = What work is being done? (execution)

```
┌──────────┬──────────┬──────────┬──────────┬───────────┬──────────┐
│ Planning │ Active   │ On Hold  │Completed │ Cancelled │ Archived │
└──────────┴──────────┴──────────┴──────────┴───────────┴──────────┘
```

| Status | Description | Transitions To |
|--------|-------------|----------------|
| `planning` | Project created from Won RFQ. Template applied. Team assigned. Schedule calculated. Awaiting kickoff. | `active`, `on_hold`, `cancelled` |
| `active` | Work in progress. Milestones being completed. Progress tracked. | `on_hold`, `completed`, `cancelled` |
| `on_hold` | Paused (customer request, material delay, commercial hold, etc.). Scheduling clock stops. | `active` (resume), `cancelled` |
| `completed` | All milestones done AND dispatch complete. Project closed. Data available for analytics. | `archived` |
| `cancelled` | Project terminated before completion (customer cancellation, commercial failure, etc.). | `archived` |
| `archived` | Historical record. Read-only. Used for intelligence and analytics. | Terminal state |

### Status Transition Rules

- A newly created project starts in `planning`
- Only `planning` → `active` starts the execution clock
- `on_hold` pauses all scheduling calculations (clock stops)
- Resuming from `on_hold` → `active` recalculates remaining schedule
- `completed` requires: all required milestones done + dispatch confirmed
- `cancelled` is available from any non-terminal state
- `archived` is the final resting state for both completed and cancelled projects

### Dispatch as an Action, Not a Status (Decision 13)

Dispatch is NOT a project status. It is an action that happens when the project reaches readiness:

```
active (all required milestones complete)
  ↓
System displays: "Project Ready for Dispatch"
  ↓
Recommended action: "Create Dispatch"
  ↓
User decides WHEN to initiate Dispatch
  ↓
User creates Dispatch (separate Dispatch Tracking module)
  ↓
Dispatch confirmed / completed
  ↓
Project → completed
```

### Why Manual, Not Automatic

Projects may have all milestones complete but still NOT be ready for dispatch due to:

- Customer Hold (customer requests delay)
- Commercial Hold (payment or PO issues)
- PPAP Approval pending (automotive quality gate)
- Engineering Change in process
- Management Approval required
- Regulatory/compliance clearance

The system provides the **recommendation** ("Ready for Dispatch") but never **forces** the transition. The user retains full control over when dispatch happens.

---

## Future Extensibility

### Near-Term (Phases 1–9)
- Core project tracking with template-driven milestones
- Intelligent scheduling with dependency resolution and calendar awareness
- Visual timeline and Gantt charts
- Department-scoped project dashboards and work queues

### Mid-Term (Phases 10–11)
- Manufacturing Intelligence — learn from historical projects to identify patterns
- Manufacturing DNA — company-specific knowledge base of capabilities and constraints

### Long-Term (Phases 12–13)
- Predictive Planning — AI-assisted timeline estimation based on historical data
- Cross-Project Analytics — portfolio-level insights, resource utilization, bottleneck identification

### Platform Extensions (Beyond Phase 13)
- Customer Portal — external visibility into project progress for customers
- Supplier Integration — track vendor milestones within the project timeline
- Mobile App — shop-floor progress updates from the floor
- IoT Integration — machine-level status feeding into milestone progress
- Multi-site Projects — projects spanning multiple manufacturing locations
- Batch/Lot Tracking — connect project milestones to production batches

---

## Architecture Decision Log

| # | Date | Decision | Context | Alternatives Considered | Rationale |
|---|------|----------|---------|-------------------------|-----------|
| 1 | 2026-07-27 | Evolve existing Projects module into Project Execution | Avoid creating a parallel module with migration and navigation complexity | Create new standalone module; Replace module entirely | Same codebase, shared engines, no data migration, seamless UX |
| 2 | 2026-07-27 | 1:1 RFQ-to-Project relationship | Simplest model for v1. Most manufacturing RFQs naturally produce one project. | 1:N (one RFQ, multiple project phases); N:1 (multiple RFQs combined into one project) | Simpler reasoning, simpler navigation, simpler queries. Can revisit later if needed. |
| 3 | 2026-07-27 | Template instantiation = copy on create | Projects need a stable structure even if the template is later modified. In-progress projects must not be affected by template edits. | Live reference (always read latest template); Versioned reference with migration path | Safest for data integrity. Projects are independent once created. |
| 4 | 2026-07-27 | Reuse all existing platform engines | Consistent behavior across RFQ and Project modules, reduced maintenance, faster development. | Build project-specific engines; Fork existing engines for project use | No duplication. Users experience a unified platform. |
| 5 | 2026-07-27 | Day-level scheduling granularity for v1 | Manufacturing planning typically works in days. Simpler calendar math. Avoids shift complexity. | Hour-level (too granular for v1, needs shift engine); Week-level (too coarse for manufacturing) | Good balance of precision and simplicity. Hours can be added later. |
| 6 | 2026-07-27 | Support all four dependency types from day one | Industry standard (FS, SS, FF, SF). Avoids schema migration later when users need non-FS dependencies. | Start with FS only and add others in a later phase | Schema cost is minimal. Engine logic for all four is well-understood. |
| 7 | 2026-07-27 | Architecture-first, engine-first, UI-last development approach | Prevents throwaway work. Ensures solid foundation before visual layer. | UI-first prototyping; Vertical slice approach | Engines are reusable. UI built on bad engines gets thrown away. |
| 8 | 2026-07-27 | Feature flag per company (`use_project_execution`) | Same pattern as `use_dynamic_workflow`. Allows gradual rollout and instant rollback per company. | Global flag; No flag (big-bang release) | Per-company control. Zero-risk deployment. Instant rollback. |
| 9 | 2026-07-27 | Project template auto-suggested from RFQ workflow template, user can override | RFQ workflow template indicates the manufacturing process. The matching project template is the intelligent default, but users may need a different template for special customer requirements or project complexity. | Fully automatic (no override); Fully manual (no suggestion); Hard-link (1:1 forced mapping) | Intelligent defaults reduce friction. Override preserves flexibility for edge cases. |
| 10 | 2026-07-27 | No sub-projects in v1. Support multiple Deliverables within a single Project. | Partial deliveries are common in manufacturing. But sub-project hierarchies add complexity without proportional value in v1. | Sub-projects per delivery batch; Separate project per batch; No partial delivery concept at all | Simpler architecture. Deliverables provide flexibility without deep nesting. Dispatch Tracking handles actual shipment batches later. |
| 11 | 2026-07-27 | One customer order = one Project regardless of quantity. No splitting by production batch. | An RFQ for 100,000 parts produces one project. Production batches are a Dispatch concern, not a Project Execution concern. | Split into multiple projects by batch; Sub-projects per production run | Project Execution manages programme execution. Dispatch manages production fulfilment. Clean separation of concerns. |
| 12 | 2026-07-27 | Project templates frozen at project creation. Template edits never modify existing projects. | Running projects must remain stable. A template edit mid-project could invalidate schedules, break dependencies, or confuse assigned teams. | Allow opt-in template updates; Auto-sync template changes to active projects | Stability over flexibility for in-progress work. Only newly created projects get template changes. Reinforces Decision #3. |
| 13 | 2026-07-27 | Dispatch is NOT auto-triggered. User manually initiates dispatch when all milestones complete. System shows "Ready for Dispatch" recommendation. | Projects may be complete but waiting on customer hold, commercial hold, PPAP approval, engineering change, or management sign-off before dispatch. | Auto-transition when all milestones complete; Require explicit milestone named "Dispatch Gate" | Manual control prevents premature dispatch. System provides clear recommendation without forcing action. |
| 14 | 2026-07-27 | Projects have independent numbering sequence (PRJ-YYYY-NNNNN), separate from RFQ numbering. | Projects are independent entities that need their own identity for tracking, communication, and reporting. RFQ numbers identify the commercial record; Project numbers identify the execution record. | Share RFQ number with suffix (RFQ-123-P1); Use internal-only IDs; Sequential without year | Independent numbering supports clear communication. Year prefix aids filtering. Bidirectional links maintain traceability. |
| 15 | 2026-07-27 | Project status model: planning, active, on_hold, completed, cancelled, archived. Status does NOT depend on milestone names. | Project status represents overall execution health, independent of what milestones exist. Status must work for any template in any industry. | Status derived from milestone completion %; Status per milestone only (no project-level); Include "dispatch" as a status | Clean separation: status = project health, milestones = execution work. Dispatch is a separate concept (see Decision 13). |
| 16 | 2026-07-27 | Project team frozen at project creation. Template/team mapping changes do not auto-modify existing projects. | Project ownership must remain stable. Mid-project team changes via template edits could reassign milestones unexpectedly. | Auto-sync team from template; No default team (always manual); Team linked live to template | Stability for in-progress work. Authorised users can manually reassign if needed. Consistent with Decision #12 (template freeze). |
| 17 | 2026-07-27 | Phase 1 Architecture approved and frozen at version 1.0. | All critical decisions resolved (16 total). All blocking open questions answered. Architecture reviewed and signed off. | Continue iterating on architecture indefinitely; Partial approval with caveats | Architecture is complete enough to begin implementation. Remaining open questions (4-6) are Phase 2 schema-level details that don't block approval. Freezing provides a stable foundation for implementation. |
| 18 | 2026-07-28 | Template versioning uses immutable version records within `project_templates` table. Published versions are permanently read-only. | Templates evolve over time. Projects must reference the exact version used at creation. Editing a published template must NEVER modify it. | Separate `project_template_versions` table; Copy-on-write with version suffix in code; Mutable templates with snapshot at project creation | Single table is simpler (no joins for basic queries). Versioning columns + parent_template_id creates a linked family. Published versions are frozen by business rule enforcement in the service layer. |
| 19 | 2026-07-28 | Only one published version per template family at a time. Publishing a new version auto-archives the previous. | Multiple published versions would create ambiguity about which version to use for new projects. Clear single active version simplifies template selection. | Allow multiple published (user selects); No auto-archive (manual management); Latest-wins without explicit publish action | One active version eliminates confusion. Auto-archive ensures clean state. Projects reference exact version_number so historical traceability is preserved regardless. |
| 20 | 2026-07-28 | Version lifecycle: draft → published → archived/deprecated. Deprecated is terminal. Archived can be restored to draft. | Need clear lifecycle states for template governance. Deprecated signals "do not use" without deleting historical data. Archived allows re-editing if needed. | Two states only (draft/published); Four states with "retired"; Allow direct draft→deprecated | Four states (draft/published/archived/deprecated) cover all governance needs. Terminal deprecated prevents accidental re-publication of obsolete templates. Restore path (archived→draft) provides flexibility. |
| 21 | 2026-07-28 | Working Calendar Engine is a Platform Service, not a Project-owned engine. Lives at `src/lib/calendar/` with zero imports from project, workflow, or any domain module. | The calendar engine provides generic working-day calculations consumed by multiple modules (Scheduling, RFQ Target Dates, Workflow Due Dates, Dispatch Planning, Capacity Planning). Placing it inside `src/lib/project/` would create false coupling — every consumer would import from a "project" directory despite having no dependency on the project module. | Place inside src/lib/project/ (original plan); Create as standalone package; Place at src/lib/ root level as single file | Platform-level directory (`src/lib/calendar/`) follows the same pattern as `src/lib/workflow/`, `src/lib/notifications/`, `src/lib/documents/`. Own types file prevents coupling. Generic API namespace (`/api/calendars`) prevents domain assumption. Tables use no module prefix (`calendar_master`, not `project_calendar_master`). Dependency direction is one-way: domain modules import calendar, calendar never imports domain modules. |

---

## Open Questions

### Resolved Questions (moved to Architecture Decision Log)

| Original # | Question | Resolution | Decision # |
|---|----------|------------|------------|
| 1 | Should project templates be auto-linked to RFQ workflow templates? | Auto-suggested from RFQ template, user can override | Decision 9 |
| 2 | How to handle partial deliveries? | No sub-projects. Multiple Deliverables within one Project. | Decision 10 |
| 3 | Multi-quantity project splitting? | One order = one project. Batches handled by Dispatch. | Decision 11 |
| 4 | Project template versioning strategy? | Frozen at creation. Template edits never modify existing projects. | Decision 12 |
| 8 | What triggers dispatch? | Manual. System recommends "Ready for Dispatch" when milestones complete. | Decision 13 |

### Remaining Open Questions

| # | Question | Context | Impact | Status |
|---|----------|---------|--------|--------|
| 1 | Project-level cost tracking? | Should the module track actual cost vs quoted cost per milestone? Or is that out of scope for v1? | Affects schema design and dashboard | Deferred to post-Phase 9 |
| 2 | Resource capacity awareness? | Should the system track resource availability, or just assignment? | Affects scheduling engine complexity | Deferred to Phase 10+ |
| 3 | Integration with external ERP/systems? | Will projects need to sync with external ERPs, customer portals, or supplier systems? | Affects API design | Deferred |
| 4 | Deliverable structure within a project? | How are deliverables defined — as a grouping of milestones? Separate entity with its own milestones? Flat list with dispatch linkage? | Affects schema for `project_deliverables` table and milestone assignment | Open — resolve during Phase 2 |
| 5 | RFQ-to-Project template mapping storage? | Where is the association between an RFQ workflow template and its suggested project template stored? A mapping table? A field on the workflow template? | Affects template engine schema | Resolved — Phase 2.3 |
| 6 | Project cancellation rules? | What happens to milestones, assignments, and timeline when a project is cancelled? Soft-delete? Status change only? | Affects lifecycle engine | Open — resolve during Phase 2 |

---

## Resume Instructions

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
