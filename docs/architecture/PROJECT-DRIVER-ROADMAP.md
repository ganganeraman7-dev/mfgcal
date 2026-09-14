# MfgCal — Configurable Project Driver + Project-Oriented Workspace Roadmap

Status: DESIGN-ONLY (no implementation). Grounded in existing Project-First model,
`project_team_mappings`, `role-model.ts` / migration 121, `my-work` generic workspace,
and the controlled "Start Project Execution" activation flow.

## Key Decisions
- Introduce a configurable **Project Driver** (Role + User — Option C). Role sourced from
  `company_roles` (migration 121); never hardcoded titles.
- Authoritative Driver lives on the **Project** (Project-First; many RFQs per project).
  The **RFQ holds only an OPTIONAL intended driver** as a suggestion.
- Project Driver is **separate from RFQ Owner** (BD commercial) — can be different users.
- **No change** to workflow templates or `access_type`. The dashboard is driven by
  "is this user the driver of any active project?" (a project-level assignment fact +
  widget selection), not a permission tier or workflow step.
- Driver does **NOT** auto-own activities. Sits **above** `project_team_mappings`
  (per-dept owners) and activity owners (per-activity). Driver = accountability / oversight / can-reassign.
- WON stays commercial-only (no auto-activation). Driver required + reconfirmed at
  "Start Project Execution".

## Roadmap Phases
- **Phase 0 — Foundation (data layer):** Add authoritative Project Driver (role+user, nullable)
  on Project; add optional intended driver on RFQ; reuse `company_roles` for role; reuse
  `activity_assignment_history` / `rfq_status_history` audit pattern for driver-change history
  (previous/new/date/changed_by/reason). No change to access_type, workflow templates, activity
  ownership. Backfill existing projects driver=NULL.
- **Phase 1 — RFQ capture (optional intent):** "Project Driver (Role+Person)" field on RFQ
  creation defaulting to Not Assigned; "Assign Project Driver" action anytime; informational only.
- **Phase 2 — Activation gate:** In existing "Start Project Execution" flow, pre-fill from RFQ
  intent, REQUIRE confirmation, block activation if unassigned, commit driver onto Project.
- **Phase 3 — Driver reassignment** with full audit; notify old + new driver.
- **Phase 4 — Generic workspace adapts:** detect "am I driver of any active project?";
  Driver composition (My Projects, Project Health, Milestones, Risks, Overall Progress,
  Department Performance, Overdue) vs Executor composition (Assigned Projects/Activities,
  Overdue/Blocked/Upcoming). Widget selection keyed on (role_category, department, project
  assignments, driver-of). No access_type change.
- **Phase 5 — Consolidate hardcoded dashboards** (BdDashboard, PdDashboard, PricingDashboard,
  MgmtDashboard, DeptReviewerDashboard) into the generic widget model; start with BD + PD.
- **Phase 6 — Portfolio & oversight polish:** driver portfolio rollups, management oversight,
  department-performance widget, scoped by driver-of-this-project or management (not title).

## Sequencing
0–2 mandatory core; 3 low-effort reuse; 4 = user-visible value; 5–6 incremental consolidation.

## NOT on roadmap
Editing workflow templates, changing access_type, driver auto-owning activities.
