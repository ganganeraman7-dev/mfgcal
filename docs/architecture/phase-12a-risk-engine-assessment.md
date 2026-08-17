# PHASE 12A — ARCHITECTURE ASSESSMENT

**Date:** 2026-08-17  
**Status:** Investigation Complete — Implementation NOT STARTED  
**Scope:** Project Risk & Dependency Engine — Foundation Assessment

---

## 1. EXISTING RISK-RELATED ARCHITECTURE

### 1.1 No Dedicated Risk Entity Exists

There is **no risk model, no risk table, no risk service, no risk types** in the codebase. The concept of "project risk" as a first-class entity does not exist.

### 1.2 Existing Risk-Adjacent Concepts

| Concept | Location | Description |
|---------|----------|-------------|
| `ProjectHealth` | `project-execution-service.ts` | `'on_track' \| 'at_risk' \| 'delayed' \| 'completed' \| 'on_hold'` — derived from overdue tasks, deadline proximity, on-time percentage |
| `schedule_health` | `project-scheduling-service.ts` | `'healthy' \| 'at_risk' \| 'critical' \| 'unscheduled'` — deadline-based comparison (planned_end vs deadline) |
| `ReadinessRiskIndicator` | `milestone-readiness-integration-service.ts` | milestones_at_risk, milestones_not_ready, total_blocking_requirements, highest_risk_milestone, lowest_readiness_percent |
| `SlaBadge` | `work-queue.ts` | `'At Risk'` badge when remaining_days ≤ 3 |
| `StrategicClass` / `DormancyStatus` | `customers/dashboard.ts` | Customer-level `'at_risk'` classification (unrelated to project risk) |
| `is_critical` | `project_tasks` table | Critical path flag from CPM (total_float = 0) |
| `total_float` / `free_float` | `project_tasks` table | Buffer available before delay impacts project |

### 1.3 Key Gap

The existing signals (`ProjectHealth`, `schedule_health`, `ReadinessRiskIndicator`) are:
- **Computed on-demand** (no persistence, no history)
- **Not traceable** to specific causes
- **Not propagated** through the dependency chain
- **Not explainable** (produce a status, not a reason)

Phase 12 needs to add: **persistence, traceability, causality, propagation, and explanation**.

---

## 2. EXISTING DEPENDENCY ARCHITECTURE

### 2.1 Files

| File | Responsibility | Frozen? |
|------|---------------|---------|
| `src/lib/dependency/types.ts` | Shared types (DependencyType, DependencyGraph, etc.) | YES |
| `src/lib/dependency/dependency-graph.ts` | Pure algorithms (build, topoSort, cycle detect) | YES |
| `src/lib/dependency/dependency-service.ts` | Template-level CRUD | YES |
| `src/lib/project-instance/project-dependency-service.ts` | Runtime CRUD + schedule recalc trigger | YES |

### 2.2 Key Capabilities

- **4 dependency types:** FS, SS, FF, SF  
- **Lag/Lead:** ±365 working days  
- **Cycle prevention:** Pre-insertion DFS via `detectCycleInAdjacency()`  
- **Topological sort:** Kahn's BFS for execution ordering  
- **Graph traversal:** `getSuccessors()` / `getPredecessors()` per task  
- **Runtime recalc:** Every dependency mutation triggers `recalculateProjectSchedule()`

### 2.3 Reuse for Phase 12

The dependency engine provides the **graph structure** needed for impact propagation:
- `buildGraphFromData()` constructs the traversable graph
- `topologicalSort()` provides execution order for forward propagation
- Successor/predecessor queries enable downstream impact tracing
- **No new dependency engine needed** — extend with impact analysis consuming existing graph

### 2.4 Gap for Phase 12

- No function to compute "downstream impact of a delay at task X"
- No function to compute "all tasks that would be affected if X is N days late"
- These are **new calculations on the existing graph**, not new architecture

---

## 3. EXISTING SCHEDULING ARCHITECTURE

### 3.1 Files

| File | Responsibility | Frozen? |
|------|---------------|---------|
| `src/lib/scheduling/types.ts` | Types (ScheduleTaskInput, ScheduledTask, CPMResult, etc.) | YES |
| `src/lib/scheduling/scheduling-engine.ts` | Full CPM: forward/backward pass, float, critical path | YES |
| `src/lib/scheduling/scheduling-constraints-engine.ts` | Constraint overlay (MSO/MFO/SNET/FNLT) | YES |
| `src/lib/scheduling/constraint-types.ts` | Constraint type definitions | YES |
| `src/lib/scheduling/schedule-validator.ts` | Pre-scheduling validation | YES |
| `src/lib/project-instance/project-scheduling-service.ts` | Orchestrator: load data, run engines, persist results | YES |

### 3.2 Key Capabilities

- **Full CPM:** Forward pass (ES/EF), Backward pass (LS/LF), Total Float, Free Float
- **Critical Path:** Tasks with total_float = 0
- **Calendar-aware:** Working day offsets converted via calendar engine
- **Constraint-aware:** MSO/MFO/SNET/FNLT with conflict detection
- **Schedule health:** Deterministic `healthy | at_risk | critical | unscheduled` based on planned_end vs deadline
- **Optimistic concurrency:** schedule_version prevents race conditions
- **Batch writes:** All task updates chunked for D1 limits (100 per batch)

### 3.3 Data Available for Risk Calculation (Per Task)

| Column | Type | Use for Risk |
|--------|------|-------------|
| `planned_start` | TEXT (date) | Compare to actual/today for delay detection |
| `planned_finish` | TEXT (date) | Compare to actual/today for overdue detection |
| `actual_start` | TEXT (date) | Actual vs planned variance |
| `actual_finish` | TEXT (date) | Completion tracking |
| `is_critical` | INTEGER | Critical path impact flag |
| `total_float` | INTEGER | Buffer before project impact |
| `free_float` | INTEGER | Buffer before successor impact |
| `status` | TEXT | blocked, not_started (past due?), in_progress |
| `estimated_duration_days` | INTEGER | Forecast calculation |
| `baseline_start` | TEXT | Baseline variance |
| `baseline_finish` | TEXT | Baseline variance |

### 3.4 Project-Level Schedule Data

| Column | Use for Risk |
|--------|-------------|
| `planned_end_date` | Project completion forecast |
| `deadline` | Hard constraint — risk if planned_end > deadline |
| `schedule_version` | Track recalculations |
| `progress_percentage` | Overall progress |
| `total_tasks` / `completed_tasks` | Progress math |

### 3.5 Reuse for Phase 12

- **Read CPM results** (float, critical path, offsets) to determine impact severity
- **Call `recalculateProjectSchedule()`** if forecasting updated dates
- **Do NOT duplicate** CPM logic — consume its outputs
- The schedule health logic in `getProjectScheduleSummary()` can be **replaced by** or **enriched with** Phase 12 risk classification (if architecturally appropriate — needs decision)

---

## 4. EXISTING MILESTONE/READINESS ARCHITECTURE (Phase 11)

### 4.1 Files (ALL FROZEN)

| File | Responsibility |
|------|---------------|
| `milestone-readiness-requirement-service.ts` | CRUD for readiness requirements |
| `milestone-readiness-engine.ts` | Deterministic calculation: evaluateRequirement → computeReadiness |
| `milestone-readiness-rule-service.ts` | Configurable rules (completion_policy, threshold, weights) |
| `milestone-readiness-integration-service.ts` | Orchestration: triggers, notifications, risk indicators |
| `migrations/107, 108, 109` | DB tables: milestone_readiness_requirements, milestone_readiness_rules, milestone_readiness_state |

### 4.2 Key Data for Phase 12

| From Phase 11 | Risk Relevance |
|---------------|----------------|
| `readiness_percent` | Milestone readiness as risk factor |
| `is_ready` | Binary gate — milestone can/cannot proceed |
| `blocking_requirements` | Specific tasks causing readiness blockage |
| `milestones_at_risk` | Count already computed |
| `lowest_readiness_percent` | Worst milestone identified |
| `highest_risk_milestone` | ID of most-at-risk milestone |

### 4.3 Integration Pattern

Phase 12 should **call** `calculateMilestoneReadiness()` and `getReadinessRiskIndicators()` — NOT re-implement readiness logic.

The `ReadinessRiskIndicator` interface already provides exactly the milestone risk signals needed for propagation upward to project level.

---

## 5. EXISTING MY WORK INTEGRATION POINTS

### 5.1 Files

| File | Role |
|------|------|
| `src/lib/work-queue/work-queue-engine.ts` | Aggregation engine (provider pattern) |
| `src/lib/work-queue/unified-work-item.ts` | Canonical `UnifiedWorkItem` type |
| `src/lib/work-queue/providers/project-provider.ts` | Project activity → work items |
| `src/lib/work-queue/providers/rfq-provider.ts` | RFQ → work items |

### 5.2 Extension Pattern

```typescript
// Register new provider to inject risk-related work items
WorkQueueEngine.registerProvider(riskProvider);
```

The `WorkItemSource` type already has a comment: `// Future additions: | 'risk' | 'module' | 'external_task'`

### 5.3 Integration Strategy

- **Option A:** Add a `risk` provider that surfaces "resolve risk" work items
- **Option B:** Enrich existing `project_activity` items with risk metadata (similar to `WorkItemReadinessContext`)
- **Recommendation:** Both — enrichment for existing items + new provider for risk-specific actions

---

## 6. EXISTING NOTIFICATION INTEGRATION POINTS

### 6.1 Files

| File | Role |
|------|------|
| `src/lib/notifications/types.ts` | 25 notification types, channels, escalation matrix |
| `src/lib/notifications/service.ts` | `dispatch()` + typed notify functions |
| `src/lib/notifications/templates.ts` | Email templates |
| Activity-level notifications | `activity-assignment-notification-service.ts`, `dependency-ready-notification-service.ts`, `constraint-conflict-notification-service.ts` |

### 6.2 Extension Pattern

1. Add new types to `NOTIFICATION_TYPES` array
2. Add new category if needed (e.g., `'risk'`)
3. Create typed `notifyRiskDetected()` / `notifyRiskEscalated()` / `notifyRiskResolved()` functions
4. Call existing `dispatch(db, env, payload)` — it handles in_app + email

### 6.3 Existing Project Notification Patterns

The `constraint-conflict-notification-service.ts` provides a close model:
- Detects transitions (conflict detected/resolved)
- Deduplicates (avoids repeat alerts)
- Sends via existing dispatch infrastructure

Phase 12 should follow this exact pattern.

---

## 7. EXISTING KPI/DASHBOARD INTEGRATION POINTS

### 7.1 Files

| File | Role |
|------|------|
| `src/lib/kpi/profile-queries.ts` | RFQ workflow KPIs (template-driven) |
| `src/lib/project-instance/project-dashboard-service.ts` | Project velocity, progress trend |
| `src/lib/project-instance/project-execution-service.ts` | `ProjectKpiSummary`, `ProjectHealth`, `ScheduleVarianceSummary` |

### 7.2 Existing Project KPIs

- `health`: on_track / at_risk / delayed / completed / on_hold
- `progress_percentage`, `total_tasks`, `completed_tasks`, `overdue_tasks`
- `on_time_percentage`, `critical_path_tasks`, `days_to_deadline`
- Velocity: completed_last_7/14/30_days, average_per_week, estimated_weeks_remaining
- Schedule variance: planned vs actual start/end, start_variance_days

### 7.3 Integration Strategy

Phase 12 risk output should **replace or extend** the existing `calculateHealth()` function with richer, traceable risk data. The existing `ProjectHealth` type could become the display layer consuming Phase 12 risk calculations.

---

## 8. EXISTING AUDIT/TIMELINE INTEGRATION POINTS

### 8.1 Files

| File | Role |
|------|------|
| `src/lib/audit.ts` | General `logAudit()` — 14 action types |
| `src/lib/project-instance/project-timeline-service.ts` | 35 project event types |

### 8.2 Existing Timeline Event Types (Relevant)

Already defined: `project.created`, `task.started`, `task.completed`, `task.blocked`, `task.unblocked`, `schedule.recalculated`, `milestone.reached`, `milestone.missed`, `constraint.conflict_detected`, `constraint.conflict_resolved`

### 8.3 Extension Pattern

Add new `TimelineEventType` values:
- `'risk.detected'`
- `'risk.escalated'`
- `'risk.resolved'`
- `'risk.level_changed'`

Use existing `recordTimelineEvent()` function — no new infrastructure needed.

---

## 9. REUSABLE SERVICES/COMPONENTS

| Service | Reuse in Phase 12 | How |
|---------|-------------------|-----|
| `dependency-graph.ts` | Impact propagation | Call `buildGraphFromData()` + traverse successors |
| `project-dependency-service.ts` | Load runtime dependencies | Call `listProjectDependencies()`, `getTaskDependencies()` |
| `project-scheduling-service.ts` | Schedule data | Call `getProjectScheduleSummary()`, `getProjectCriticalPath()` |
| `scheduling-engine.ts` | Float/critical path data | Read persisted results from project_tasks |
| `milestone-readiness-engine.ts` | Readiness data | Call `calculateMilestoneReadiness()` |
| `milestone-readiness-integration-service.ts` | Risk indicators | Call `getReadinessRiskIndicators()` |
| `project-timeline-service.ts` | Audit trail | Call `recordTimelineEvent()` |
| `notifications/service.ts` | Alert dispatch | Call `dispatch()` |
| `work-queue-engine.ts` | My Work | Register new provider |
| `project-execution-service.ts` | Project KPIs | Extend `getProjectKpiSummary()` |
| `calendar-calculation-engine.ts` | Date math | Call `countWorkingDays()`, `addWorkingDays()` |

---

## 10. FILES THAT WOULD NEED MODIFICATION

| File | Modification | Risk Level |
|------|-------------|-----------|
| `src/lib/project-instance/types.ts` | Add risk-related types/interfaces | LOW — additive only |
| `src/lib/notifications/types.ts` | Add risk notification types to NOTIFICATION_TYPES | LOW — additive |
| `src/lib/project-instance/project-timeline-service.ts` | Add risk event types to TimelineEventType union | LOW — additive |
| `src/lib/work-queue/unified-work-item.ts` | Uncomment `'risk'` in WorkItemSource | LOW — additive |
| `src/lib/project-instance/project-execution-service.ts` | Enhance `calculateHealth()` to consume risk engine | MEDIUM — behavior change |
| `src/lib/project-instance/project-dashboard-service.ts` | Add risk summary to dashboard | LOW — additive |
| `src/pages/workspace/api/project-instances.ts` | Add risk API endpoints | LOW — additive |

### New Files to Create

| File | Purpose |
|------|---------|
| `src/lib/project-instance/risk-engine.ts` | Core risk calculation (deterministic) |
| `src/lib/project-instance/risk-propagation-engine.ts` | Dependency-based propagation |
| `src/lib/project-instance/risk-types.ts` | Risk-specific type definitions |
| `src/pages/workspace/api/project-risk.ts` | Risk API endpoints |
| `migrations/110_project_risk_engine.sql` | Risk state persistence table |
| `tests/phase-12a-risk-foundation.test.ts` | Foundation tests |

---

## 11. FILES THAT MUST REMAIN UNTOUCHED

| File | Reason |
|------|--------|
| `src/lib/dependency/dependency-graph.ts` | FROZEN — Phase 4 pure algorithms |
| `src/lib/dependency/dependency-service.ts` | FROZEN — template dependency CRUD |
| `src/lib/scheduling/scheduling-engine.ts` | FROZEN — Phase 11.1 CPM |
| `src/lib/scheduling/scheduling-constraints-engine.ts` | FROZEN — Phase 11.3 constraints |
| `src/lib/scheduling/constraint-types.ts` | FROZEN — constraint definitions |
| `src/lib/scheduling/schedule-validator.ts` | FROZEN — validation |
| `src/lib/project-instance/milestone-readiness-engine.ts` | FROZEN — Phase 11B |
| `src/lib/project-instance/milestone-readiness-requirement-service.ts` | FROZEN — Phase 11A |
| `src/lib/project-instance/milestone-readiness-rule-service.ts` | FROZEN — Phase 11C |
| `src/lib/project-instance/milestone-readiness-integration-service.ts` | FROZEN — Phase 11E |
| `src/lib/project-instance/project-scheduling-service.ts` | FROZEN — Phase 11.2/11.3 |
| `src/lib/project-instance/project-dependency-service.ts` | FROZEN — Phase 7.4 |
| All calendar engine files | FROZEN — platform service |

---

## 12. POTENTIAL ARCHITECTURAL CONFLICTS

### 12.1 ProjectHealth vs Phase 12 Risk Classification

**Conflict:** `project-execution-service.ts` already has `calculateHealth()` returning `ProjectHealth` (`on_track | at_risk | delayed | completed | on_hold`). Phase 12 introduces a formal risk system that supersedes this.

**Resolution:** Phase 12 risk calculation should eventually REPLACE the logic inside `calculateHealth()`, but maintain the same `ProjectHealth` output type for backward compatibility. The health function becomes a consumer of risk engine output rather than an independent calculator.

**Risk Level:** MEDIUM — requires careful transition to avoid breaking existing UI that reads `ProjectHealth`.

### 12.2 schedule_health vs Phase 12 Risk Level

**Conflict:** `getProjectScheduleSummary()` returns `schedule_health: 'healthy' | 'at_risk' | 'critical' | 'unscheduled'`. This is a rudimentary risk classification.

**Resolution:** Phase 12 risk should be a SUPERSET of schedule_health. The scheduling service's health output remains as-is (frozen). Phase 12 reads it as one input signal among many (schedule health + task overdue + dependency impact + readiness). Do NOT modify the scheduling service.

**Risk Level:** LOW — Phase 12 consumes, does not replace.

### 12.3 ReadinessRiskIndicator Overlap

**Conflict:** Phase 11 already computes `milestones_at_risk` and related indicators. Phase 12 will also assess milestone risk.

**Resolution:** Phase 12 CALLS `getReadinessRiskIndicators()` as an input. Phase 12 adds scheduling + dependency context on top. No duplication — Phase 11 answers "is the milestone ready?", Phase 12 answers "will the milestone BE ready in time?"

**Risk Level:** LOW — clear separation of concerns.

### 12.4 WorkItemSource Extension

**Conflict:** Adding `'risk'` to `WorkItemSource` union modifies a shared type.

**Resolution:** The type already has a comment anticipating this: `// Future additions: | 'risk'`. This is a planned extension point.

**Risk Level:** NONE — designed for this.

---

## 13. PROPOSED 12A IMPLEMENTATION

### 13.1 Data Model — `project_risk_assessments` Table

```sql
CREATE TABLE IF NOT EXISTS project_risk_assessments (
    id TEXT PRIMARY KEY,
    company_id TEXT NOT NULL,
    project_id TEXT NOT NULL,
    entity_type TEXT NOT NULL CHECK(entity_type IN ('task', 'deliverable', 'milestone', 'project')),
    entity_id TEXT NOT NULL,
    risk_level TEXT NOT NULL CHECK(risk_level IN ('none', 'low', 'medium', 'high', 'critical')),
    risk_source TEXT NOT NULL,
    risk_reason TEXT NOT NULL,
    impact_description TEXT,
    forecast_impact_days INTEGER,
    detected_at TEXT NOT NULL DEFAULT (datetime('now')),
    resolved_at TEXT,
    is_active INTEGER NOT NULL DEFAULT 1,
    assessed_by TEXT NOT NULL DEFAULT 'system',
    assessment_data TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE
);

CREATE INDEX idx_risk_company ON project_risk_assessments(company_id);
CREATE INDEX idx_risk_project ON project_risk_assessments(project_id, is_active);
CREATE INDEX idx_risk_entity ON project_risk_assessments(entity_type, entity_id, is_active);
CREATE INDEX idx_risk_level ON project_risk_assessments(company_id, project_id, risk_level, is_active);
```

### 13.2 Type Definitions — `risk-types.ts`

```typescript
export type RiskLevel = 'none' | 'low' | 'medium' | 'high' | 'critical';
export type RiskEntityType = 'task' | 'deliverable' | 'milestone' | 'project';
export type RiskSource = 
  | 'overdue_task'
  | 'overdue_deliverable'
  | 'dependency_delay'
  | 'blocked_task'
  | 'milestone_readiness'
  | 'schedule_overrun'
  | 'critical_path_delay'
  | 'forecast_variance';

export interface RiskAssessment {
  id: string;
  company_id: string;
  project_id: string;
  entity_type: RiskEntityType;
  entity_id: string;
  risk_level: RiskLevel;
  risk_source: RiskSource;
  risk_reason: string;           // Human-readable explanation
  impact_description: string | null;
  forecast_impact_days: number | null;
  detected_at: string;
  resolved_at: string | null;
  is_active: number;
  assessed_by: string;
  assessment_data: string | null; // JSON with calculation details
}

export interface RiskEvaluation {
  entity_type: RiskEntityType;
  entity_id: string;
  risk_level: RiskLevel;
  risks: RiskDetail[];
  highest_risk: RiskDetail | null;
}

export interface RiskDetail {
  source: RiskSource;
  level: RiskLevel;
  reason: string;
  impact_description: string | null;
  forecast_impact_days: number | null;
}

export interface ProjectRiskSummary {
  project_id: string;
  overall_risk_level: RiskLevel;
  tasks_at_risk: number;
  milestones_at_risk: number;
  critical_risks: number;
  high_risks: number;
  medium_risks: number;
  low_risks: number;
  top_risks: RiskDetail[];
}
```

### 13.3 Core Service — `risk-engine.ts`

**Architecture:** Pure calculation engine (like scheduling-engine.ts pattern).

```
Inputs: project_tasks data, dependencies, schedule data, readiness data, current date
Output: RiskEvaluation[] for all entities
```

**Phase 12A scope (foundation only):**
1. Task-level risk detection:
   - Overdue: `status != 'completed' AND planned_finish < today`
   - Blocked: `status = 'blocked'`
   - Critical path + low float: `is_critical = 1 AND status != 'completed'`
2. Persistence of detected risks
3. Resolution tracking (risk auto-resolves when condition clears)
4. API endpoints: GET risk summary, GET entity risks

**NOT in 12A:** Propagation, dependency impact, milestone aggregation, notifications — those are 12B-12F.

### 13.4 API Design

```
GET  /api/project-risk?project_id={id}          → ProjectRiskSummary
GET  /api/project-risk/tasks?project_id={id}    → RiskEvaluation[] (task-level)
GET  /api/project-risk/entity?entity_id={id}    → RiskEvaluation (single entity)
POST /api/project-risk/evaluate?project_id={id} → Trigger re-evaluation
```

### 13.5 Integration Approach

Phase 12A will:
- Import from `types.ts` (frozen types for reading)
- Import from `project-execution-service.ts` (read project data)
- Query `project_tasks` directly (read-only) for task states
- NOT modify any frozen service
- NOT trigger schedule recalculation
- NOT send notifications (deferred to 12E)

---

## 14. TEST STRATEGY

### 14.1 Test File

`tests/phase-12a-risk-foundation.test.ts`

### 14.2 Test Categories

| Category | Tests |
|----------|-------|
| Task risk detection | Overdue → risk, not overdue → no risk, completed → no risk |
| Task risk levels | Slightly overdue → low, moderately → medium, very → high, critical path → elevated |
| Blocked task detection | Blocked status → risk detected |
| Critical path risk | Critical + in_progress + approaching deadline → risk |
| Risk persistence | Create, read, update, resolve lifecycle |
| Risk resolution | Completed task → auto-resolve existing risk |
| Company isolation | Company A risks invisible to Company B |
| Project isolation | Project A risks not mixed with Project B |
| No false positives | Healthy task → no risk created |
| Deterministic output | Same inputs → same risk assessment |
| Performance | 100 tasks evaluated in <200ms |
| API endpoints | GET summary, GET by entity, POST evaluate |
| Backward compatibility | Existing ProjectHealth unaffected until explicit integration |

### 14.3 Regression Strategy

- Run full existing test suite before and after implementation
- Ensure NO modification to Phase 11 test outputs
- Ensure NO change to scheduling engine behavior
- Ensure NO change to dependency engine behavior

---

## 15. AMBIGUITY REQUIRING DECISION

### 15.1 Risk Level Thresholds

**Question:** What defines LOW vs MEDIUM vs HIGH vs CRITICAL for an overdue task?

**Proposal (to be validated):**
- `LOW`: 1-2 days overdue, non-critical path
- `MEDIUM`: 3-5 days overdue, OR 1-2 days overdue on critical path
- `HIGH`: 5+ days overdue, OR 3+ days on critical path
- `CRITICAL`: 10+ days overdue on critical path, OR project deadline breach imminent

**Alternative:** Use float-based classification (overdue > total_float → immediate project impact → HIGH/CRITICAL).

**Recommendation:** Float-based is more architecturally sound — it's deterministic and uses existing CPM data. A task overdue by 2 days with 10 days of float is LOW risk. A task overdue by 1 day with 0 float is HIGH risk.

### 15.2 Relationship Between `ProjectHealth` and Phase 12 Risk

**Question:** Should Phase 12 risk REPLACE `calculateHealth()` or COMPLEMENT it?

**Recommendation:** COMPLEMENT in 12A, REPLACE in 12E. During 12A-12D, both exist independently. In 12E integration phase, `calculateHealth()` delegates to the risk engine for a richer result while maintaining the same `ProjectHealth` return type.

### 15.3 Deliverable Risk

**Question:** The schema has no explicit `deliverables` table. Projects have tasks and milestones.

**Finding:** The architecture document mentions deliverables as a concept (what to deliver), but the actual DB has `project_tasks` with `is_milestone` flag. There's no separate deliverable entity.

**Resolution:** For 12A, focus on:
- Task-level risk (any `project_task`)
- Milestone-level risk (`project_task` where `is_milestone = 1`)
- Project-level risk (aggregate)

If a formal deliverable model is needed, it would be introduced in a future phase. For now, milestones serve as the deliverable proxy (they represent delivery gates).

### 15.4 Risk Evaluation Trigger

**Question:** When is risk evaluated?

**Options:**
- A) On-demand only (API call triggers evaluation)
- B) After every task status change (event-driven)
- C) Cron-based periodic evaluation
- D) Hybrid: event-driven + daily cron for time-based risks (overdue detection)

**Recommendation:** D (Hybrid). Event-driven for status changes (task completed → resolve risk). Daily cron for time-based detection (new day → check for newly overdue tasks). This follows the same pattern as `activity-reminder-processor.ts`.

### 15.5 Risk History vs Current State

**Question:** Should we persist full risk history or only current active risks?

**Recommendation:** Persist all assessments with `is_active` flag + `resolved_at` timestamp. This provides audit trail without a separate history table. Active risks are queryable via index on `(project_id, is_active)`.

---

## PHASE 12A ARCHITECTURE ASSESSMENT COMPLETE

**Implementation Status:** NOT STARTED

**Recommended Next Step:**  
Implement Phase 12A foundation in this order:
1. Create `migrations/110_project_risk_engine.sql` — risk assessment table
2. Create `src/lib/project-instance/risk-types.ts` — type definitions
3. Create `src/lib/project-instance/risk-engine.ts` — core detection (task-level only)
4. Add risk API endpoint to `src/pages/workspace/api/project-risk.ts`
5. Write `tests/phase-12a-risk-foundation.test.ts`
6. Verify production build passes
7. Verify all existing tests still pass

**Do NOT proceed to 12B (dependency impact) until 12A is verified and tested.**
