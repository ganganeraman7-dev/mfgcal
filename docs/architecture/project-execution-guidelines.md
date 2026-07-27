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
src/lib/project/
├── template-engine.ts      — Template CRUD and validation
├── scheduling-engine.ts    — Date calculation and scheduling
├── dependency-engine.ts    — Dependency management and resolution
├── calendar-engine.ts      — Working calendar operations
├── instance-generator.ts   — Project creation orchestrator
├── intelligence-engine.ts  — Historical analysis (Phase 10)
├── prediction-engine.ts    — Predictive planning (Phase 12)
└── types.ts                — Shared type definitions
```

### Database Conventions

- All project-specific tables prefixed with `project_`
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

## Summary

These guidelines are binding rules, not suggestions. Following them ensures:

1. **Multi-industry readiness** — Any company, any industry, works on day one without code changes.
2. **Long-term maintainability** — One codebase, shared engines, no duplication.
3. **Architectural integrity** — Documentation stays current, decisions are recorded, nothing drifts.
4. **Quality assurance** — Small tasks, focused PRs, comprehensive tests, type safety.
5. **Team continuity** — Any developer or AI agent can pick up exactly where another left off.

The architecture documents are living documents. They evolve with every phase. But they always lead implementation — never the other way around.
