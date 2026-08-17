# Phase 11 — Project Scheduling Engine: Technical Design Document

**Status:** Complete — Architecture Frozen  
**Date:** 2026-08-09  
**Author:** Raman Gangane  
**Phase:** 11.1 — Scheduling Architecture / TDD  
**Prerequisite Phases:** 3 (Scheduling Engine), 4 (Dependency Engine), 5 (Calendar Engine), 6 (Project Instance Generator), 7.4 (Timeline/Scheduling), 10.8 (Dependency-Ready Notifications)

---

## Executive Summary

**CRITICAL FINDING:** The scheduling engine described in Phase 11 requirements **already exists and is operational**. The system already implements:

- Full CPM scheduling with forward/backward passes
- All 4 dependency types (FS, SS, FF, SF) with lag/lead
- Working calendar integration with exceptions
- Persisted canonical schedule dates consumed by the Gantt
- Automatic recalculation on 6+ trigger events
- Pre-insertion cycle detection
- Dependency-ready notifications (Phase 10.8)

This TDD documents the **existing architecture as the canonical reference**, identifies **remaining gaps**, and defines the **contract** that future phases must respect.

---

## 1. Scheduling Engine Purpose

The Scheduling Engine is a **pure date calculator** that determines when project activities should start and finish based on:

- Activity durations
- Dependency relationships (predecessor/successor)
- Working calendar rules (holidays, exceptions, weekly patterns)
- Project start date and optional deadline

**It is NOT responsible for:**
- Activity lifecycle management (→ Activity Execution Service)
- Dependency-ready notifications (→ Phase 10.8 service)
- Work queue visibility (→ Work Queue Engine)
- Gantt rendering (→ Client-side JS)
- Activity assignment (→ Ownership Service)

---

## 2. Scheduling Engine Boundaries

### Module Structure (Existing)

```
src/lib/scheduling/           ← Pure scheduling algorithms
├── types.ts                  ← Input/output types, constants, limits
├── scheduling-engine.ts      ← CPM forward/backward passes, date conversion
└── schedule-validator.ts     ← Pre-generation validation

src/lib/dependency/           ← Pure graph algorithms
├── types.ts                  ← Dependency types, graph structures
├── dependency-graph.ts       ← Graph construction, topological sort, cycle detection
└── dependency-service.ts     ← Template dependency CRUD

src/lib/calendar/             ← Working day calculations
├── types.ts                  ← Calendar types
├── calendar-calculation-engine.ts  ← addWorkingDays, isWorkingDay, etc.
├── calendar-service.ts       ← Calendar CRUD
├── calendar-exception-service.ts   ← Holiday/exception management
└── seed.ts                   ← Default calendar provisioning

src/lib/project-instance/     ← Runtime project operations
├── project-scheduling-service.ts   ← Recalculation orchestrator
├── project-dependency-service.ts   ← Runtime dependency CRUD + cycle checks
├── activity-planning-service.ts    ← Activity creation/edit (triggers recalc)
├── activity-execution-service.ts   ← Status transitions (triggers recalc)
└── dependency-ready-notification-service.ts  ← Phase 10.8
```

### Import Direction (Enforced)

```
scheduling-engine.ts
    ↓ imports
dependency-graph.ts  (pure functions only)
calendar-calculation-engine.ts  (date arithmetic only)

project-scheduling-service.ts
    ↓ imports
scheduling-engine.ts  (generateSchedule)
    ↓ reads from
project_tasks, project_task_dependencies, projects  (D1 database)
```

**Rule:** The scheduling module NEVER imports from project-instance, workflow, RFQ, or any domain module.

---

## 3. Canonical Schedule Model

### Persisted Schedule (Single Source of Truth)

The canonical schedule is **persisted** in the `project_tasks` table. All consumers (Gantt, APIs, notifications, dashboards) read from this table.

**Per-task persisted fields:**

| Field | Type | Semantics |
|-------|------|-----------|
| `planned_start` | TEXT (YYYY-MM-DD) | Calculated earliest start date |
| `planned_finish` | TEXT (YYYY-MM-DD) | Calculated earliest finish date |
| `is_critical` | INTEGER (0/1) | On the critical path (total_float = 0) |
| `total_float` | INTEGER | Working days of schedule slack |
| `free_float` | INTEGER | Working days before affecting successor |
| `early_start_offset` | INTEGER | Working-day offset from project start |
| `early_finish_offset` | INTEGER | Working-day offset from project start |
| `late_start_offset` | INTEGER | Working-day offset (backward pass) |
| `late_finish_offset` | INTEGER | Working-day offset (backward pass) |

**Per-project persisted fields:**

| Field | Type | Semantics |
|-------|------|-----------|
| `planned_start_date` | TEXT | Earliest task start across project |
| `planned_end_date` | TEXT | Latest task finish across project |
| `schedule_version` | INTEGER | Incremented on every recalculation |
| `last_scheduled_at` | TEXT | Timestamp of last recalculation |
| `deadline` | TEXT | Target completion date (not moved by engine) |

### Read Model (API Response)

```typescript
interface TimelineData {
  project: {
    id: string;
    name: string;
    planned_start: string | null;
    planned_finish: string | null;
    status: string;
    schedule_version: number;
  };
  tasks: TimelineTask[];
  dependencies: TimelineDependency[];
  milestones: TimelineMilestone[];
  today: string;
}
```

This is the canonical read model consumed by the Gantt chart and any UI that displays schedule data.

---

## 4. Input Model

The scheduling engine accepts:

```typescript
interface GenerateScheduleInput {
  template_id: string;      // Used as project_id for runtime scheduling
  company_id: string;
  calendar_id: string;      // Working calendar reference
  tasks: ScheduleTaskInput[];
  dependencies: ScheduleDependencyInput[];
  start_date: string;       // Project start date (YYYY-MM-DD)
  deadline?: string;        // Optional project deadline
}

interface ScheduleTaskInput {
  id: string;
  name: string;
  duration: number;         // Working days
  is_milestone: boolean;    // Duration = 0 for milestones
}

interface ScheduleDependencyInput {
  id?: string;
  predecessor_id: string;
  successor_id: string;
  type: 'FS' | 'SS' | 'FF' | 'SF';
  lag_days: number;         // Positive = lag, negative = lead
}
```

### Input Loading (project-scheduling-service.ts)

1. Load `projects` row → extract `calendar_id`, `planned_start_date`, `deadline`
2. Load all `project_tasks` → map to `ScheduleTaskInput[]`
3. Load all active `project_task_dependencies` → map to `ScheduleDependencyInput[]`
4. Invoke `generateSchedule(db, input)`

---

## 5. Dependency Graph Model

### Graph Structure

```typescript
interface DependencyGraph {
  nodes: Map<string, DependencyGraphNode>;
  edges: DependencyEdge[];
  taskIds: string[];
}

interface DependencyGraphNode {
  taskId: string;
  predecessors: DependencyEdge[];
  successors: DependencyEdge[];
}

interface DependencyEdge {
  from: string;           // Predecessor task ID
  to: string;             // Successor task ID
  type: DependencyType;   // FS | SS | FF | SF
  lagDays: number;
  dependencyId: string;
}
```

### Graph Construction

`buildGraphFromData(taskIds: string[], dependencies: ProjectTemplateTaskDependency[]): DependencyGraph`

- Pure function (no DB access)
- Creates adjacency list representation
- Handles missing task references gracefully (node exists, edge skipped)
- Used by both the scheduling engine (CPM traversal) and the validation layer

---

## 6. Supported Dependency Types

All four standard dependency types are supported in both the database schema and the scheduling engine:

| Type | Name | Constraint |
|------|------|-----------|
| **FS** | Finish-to-Start | Successor ES ≥ Predecessor EF + lag |
| **SS** | Start-to-Start | Successor ES ≥ Predecessor ES + lag |
| **FF** | Finish-to-Finish | Successor EF ≥ Predecessor EF + lag |
| **SF** | Start-to-Finish | Successor EF ≥ Predecessor ES + lag |

### Lag/Lead Support

- `lag_days > 0` — Lag (delay after constraint)
- `lag_days < 0` — Lead (overlap before constraint)
- `lag_days = 0` — Immediate (default)
- Range: -365 to +365 days (enforced by CHECK constraint)

### Database Enforcement

```sql
CHECK(dependency_type IN ('FS','SS','FF','SF'))
CHECK(lag_days >= -365 AND lag_days <= 365)
CHECK(predecessor_task_id != successor_task_id)
UNIQUE(project_id, predecessor_task_id, successor_task_id)
```


---

## 7. Dependency Validation Rules

### Pre-Insertion Validations (Existing)

| Rule | Implementation | Location |
|------|---------------|----------|
| Self-dependency | `CHECK(predecessor_task_id != successor_task_id)` | DB + service |
| Circular dependency | `detectCycleInAdjacency()` with proposed edge | dependency-graph.ts |
| Missing predecessor | Task ID verified against project_tasks | project-dependency-service.ts |
| Missing successor | Task ID verified against project_tasks | project-dependency-service.ts |
| Duplicate dependency | `UNIQUE(project_id, predecessor_task_id, successor_task_id)` | DB constraint |
| Cross-project | Both tasks must belong to same project_id | project-dependency-service.ts |
| Max per template | 500 dependencies per template | dependency-service.ts |
| Max per task | 50 dependencies per task | DEPENDENCY_LIMITS constant |
| Invalid lag | -365 ≤ lag_days ≤ 365 | DB CHECK + service validation |

### Schedule-Level Validations (schedule-validator.ts)

| Rule | Severity | Condition |
|------|----------|-----------|
| No tasks | Error | Empty task array |
| Negative duration | Error | duration < 0 |
| Circular dependency | Error | topologicalSort fails |
| Self-dependency | Error | edge.from === edge.to |
| Missing predecessor/successor ref | Error | ID not in task set |
| Duplicate dependency | Error | Same pred+succ pair |
| Deadline before start | Error | deadline < start_date |
| Zero-duration non-milestone | Warning | duration=0, is_milestone=false |
| Excessive duration (>180 days) | Warning | Single task too long |
| No dependencies defined | Warning | Multiple tasks, 0 deps |
| Isolated task | Warning | No incoming AND no outgoing edges |
| Large lag (>60 days) | Warning | Unusual gap |
| Negative lag exceeds duration | Warning | Lead > predecessor duration (FS) |

---

## 8. Circular Dependency Detection

### Algorithm 1: Kahn's Algorithm (topologicalSort)

Used during schedule generation to establish processing order:

1. Compute in-degree for all nodes
2. Initialize queue with zero-in-degree nodes
3. BFS: dequeue → decrement successors' in-degree → enqueue new zero-in-degree nodes
4. If processed count < total nodes → **cycle exists**
5. Identify cycle path via `findCycleInSubgraph()` on remaining nodes

### Algorithm 2: DFS with Recursion Stack (detectCycleInAdjacency)

Used for **pre-insertion** validation (fast check before adding new edge):

1. Build adjacency list from existing dependencies
2. Add proposed new edge to adjacency
3. Iterative DFS from all unvisited nodes
4. Track current recursion stack (separate from visited set)
5. If a successor is already in recursion stack → **cycle detected**
6. Return cycle path for error message

### Where Each Is Used

| Algorithm | Use Case | Location |
|-----------|----------|----------|
| Kahn's | Schedule generation, graph validation | scheduling-engine.ts, dependency-graph.ts |
| DFS | Pre-insertion cycle check (real-time) | dependency-graph.ts → project-dependency-service.ts |

### Performance

- Both algorithms are O(V + E)
- DFS is preferred for pre-insertion (doesn't need full sort, just cycle detection)
- Both use iterative stacks (not recursive) to avoid call stack overflow on deep graphs

---

## 9. Schedule Calculation Rules

### CPM Algorithm (Forward Pass)

1. Build dependency graph from tasks + dependencies
2. Topological sort (establishes processing order)
3. For each task in topological order:
   - **ES** = max(forward constraint from all predecessors)
   - Tasks with no predecessors: ES = 0
   - **EF** = ES + duration (milestones: EF = ES)
4. **Project duration** = max(EF) across all tasks

### CPM Algorithm (Backward Pass)

5. For each task in reverse topological order:
   - **LF** = min(backward constraint from all successors)
   - Tasks with no successors: LF = project_duration
   - **LS** = LF - duration (milestones: LS = LF)
6. **Total Float** = LS - ES
7. **Is Critical** = (Total Float === 0)
8. **Free Float** = min(successor_ES - forward_constraint) for each successor, clamped ≥ 0

### Forward Constraint Formulas

| Type | Formula |
|------|---------|
| FS | successor_ES ≥ predecessor_EF + lag |
| SS | successor_ES ≥ predecessor_ES + lag |
| FF | successor_ES ≥ predecessor_EF + lag - successor_duration |
| SF | successor_ES ≥ predecessor_ES + lag - successor_duration |

### Date Conversion

After CPM produces working-day offsets, convert to calendar dates:

1. Ensure project start is a working day (via `getNextWorkingDay()`)
2. Use date cache (Map<offset, dateString>) for performance
3. For each task: resolve ES, EF, LS, LF offsets → YYYY-MM-DD via `addWorkingDays()`
4. Return `ScheduledTask[]` with actual calendar dates

---

## 10. Project Deadline Handling

### Current Behavior

| Scenario | System Behavior |
|----------|----------------|
| No deadline set | Forward pass only; schedule ends at latest EF |
| Deadline set | Forward + backward pass; late dates calculated from deadline |
| Schedule exceeds deadline | Health = 'at_risk' or 'critical'; NO automatic adjustment |
| Deadline < start_date | Validation error: 'impossible_schedule' |

### Schedule Health Determination

```typescript
// Current implementation (project-scheduling-service.ts)
const criticalRatio = criticalActivities / totalTasks;
if (criticalRatio > 0.7) scheduleHealth = 'critical';
else if (criticalRatio > 0.5) scheduleHealth = 'at_risk';
else scheduleHealth = 'healthy';
```

### Principles

1. The engine **NEVER** moves the project deadline
2. The engine **NEVER** silently compresses activity dates to fit
3. A deadline conflict is **explicitly reported** via schedule_health
4. The `deadline_met` boolean in schedule summary indicates fit/overrun
5. Users must manually adjust scope, dates, or deadline

### Gap Identified

The current health calculation is purely ratio-based (critical tasks / total). A more meaningful check would be: `calculated_finish > deadline`. This is a candidate for Phase 11.2 enhancement.

---

## 11. Activity Planned/Target Date Semantics

### Date Field Definitions

| Field | Table | Semantics | Set By |
|-------|-------|-----------|--------|
| `planned_start` | project_tasks | **Calculated** earliest start | Scheduling Engine |
| `planned_finish` | project_tasks | **Calculated** earliest finish | Scheduling Engine |
| `actual_start` | project_tasks | When work actually began | Activity Execution Service |
| `actual_finish` | project_tasks | When work actually completed | Activity Execution Service |
| `planned_start_date` | projects | Project-level calculated start | Scheduling Engine (min of all task starts) |
| `planned_end_date` | projects | Project-level calculated finish | Scheduling Engine (max of all task finishes) |
| `actual_start_date` | projects | When first activity actually started | Project Execution logic |
| `actual_end_date` | projects | When all activities completed | Project Execution logic |
| `deadline` | projects | **User-set** target completion | Manual (never moved by engine) |
| `estimated_duration_days` | project_tasks | Working days for the activity | Template or manual input |

### Key Semantic Rules

1. `planned_start` / `planned_finish` are **engine outputs** — overwritten on every recalculation
2. `actual_start` / `actual_finish` are **execution facts** — never touched by the engine
3. `deadline` is a **user constraint** — informs backward pass but never moved
4. `estimated_duration_days` is an **input** to the engine — drives EF = ES + duration
5. The engine uses the `exclude_task_ids` option to preserve manually-set dates on just-edited tasks during the same recalculation cycle

### No "Target Start/Finish" Fields

The current schema does NOT have separate target_start or target_finish fields on project_tasks. The `deadline` exists only at the project level. Individual activity targets are implicitly defined by their `planned_start` / `planned_finish` (which are engine-calculated canonical dates).


---

## 12. Recalculation Triggers

### Currently Implemented Triggers

| Trigger | Service | Condition |
|---------|---------|-----------|
| Activity completion | activity-execution-service.ts | `new_status === 'completed'` |
| Activity reopened | activity-execution-service.ts | Was completed, now not |
| Activity date change | activity-planning-service.ts | `updateActivityDates()` |
| Dependency added | project-dependency-service.ts | After successful insert |
| Dependency removed | project-dependency-service.ts | After successful delete |
| Dependency updated | project-dependency-service.ts | After type/lag change |
| Manual activity created (with dates/deps) | activity-planning-service.ts | If `planned_start` or dependency set |
| Activity archived | activity-planning-service.ts | After archive |
| Manual recalculate button | project-scheduling API | `action: "recalculate"` POST |

### NOT Currently Triggering Recalculation

| Event | Reason |
|-------|--------|
| Activity started (`not_started` → `in_progress`) | Does not change successor forecast |
| Activity blocked | Does not change successor dates |
| Activity skipped | Triggers notification but not recalc (gap?) |
| Project deadline changed | No listener (gap) |
| Duration change without date change | Must go through `updateActivityDates()` |
| Calendar exception added | No listener (gap) |

### Recalculation Flow

```
Trigger Event
    ↓
recalculateProjectSchedule(db, companyId, projectId, userId, options?)
    ↓
1. Load project (calendar_id, planned_start_date, deadline)
2. Load all project_tasks → ScheduleTaskInput[]
3. Load all active project_task_dependencies → ScheduleDependencyInput[]
4. Call generateSchedule(db, input)
    ↓ internally:
    a. Validate (schedule-validator.ts)
    b. Build dependency graph (dependency-graph.ts)
    c. Topological sort
    d. CPM forward pass (working-day offsets)
    e. CPM backward pass (if deadline)
    f. Convert offsets → calendar dates (calendar-calculation-engine.ts)
    ↓
5. Batch UPDATE project_tasks (planned_start, planned_finish, is_critical, floats)
6. UPDATE projects (planned_start_date, planned_end_date, schedule_version, last_scheduled_at)
7. Update project_milestones (planned_date from milestone tasks)
    ↓
Return ProjectScheduleResult
```

---

## 13. Persistence Strategy

### Decision: **Persist** (Option B — already implemented)

**Rationale:**

| Factor | Assessment |
|--------|-----------|
| Project size | Up to 1,000 tasks; CPM + calendar lookups too expensive for on-demand |
| Gantt performance | Client renders from persisted dates; no server round-trip per task |
| D1 limitations | Single-region SQLite; minimize read-time computation |
| Change frequency | Schedule changes only on specific events (not every page load) |
| Consistency | All consumers see identical dates from same schedule_version |
| Existing architecture | Already persists; Gantt reads `data-start` / `data-finish` attributes |

### What Is Persisted

- `project_tasks.planned_start` / `planned_finish` — Calendar dates (YYYY-MM-DD)
- `project_tasks.is_critical` / `total_float` / `free_float` — CPM outputs
- `project_tasks.early_start_offset` / `early_finish_offset` / `late_start_offset` / `late_finish_offset` — Working-day offsets
- `projects.planned_start_date` / `planned_end_date` — Project-level dates
- `projects.schedule_version` — Cache invalidation counter
- `project_milestones.planned_date` — Milestone schedule output

### What Is NOT Persisted (Calculated on Demand)

- Schedule health assessment (derived from critical ratio at query time)
- Schedule variance (derived from planned vs actual at query time)
- Days to deadline (calculated against current date)
- Velocity metrics (derived from timeline events)

### Batch Write Strategy

```typescript
// D1 supports up to 100 statements per batch
const BATCH_SIZE = 100;
for (let i = 0; i < statements.length; i += BATCH_SIZE) {
  await db.batch(statements.slice(i, i + BATCH_SIZE));
}
```

---

## 14. API Strategy

### Existing REST API (project-scheduling.ts)

**GET Endpoints:**

| Parameter | Response |
|-----------|----------|
| `schedule_summary=true` | ProjectScheduleSummary (health, dates, critical path count) |
| `critical_path=true` | CriticalPathInfo (ordered critical tasks) |
| `timeline_data=true` | TimelineData (full Gantt payload) |
| `timeline_events=true` | Paginated event history |
| `dependencies=true` | All project dependencies |
| `task_dependencies=true` | Per-task predecessor/successor list |

**POST Actions:**

| Action | Effect |
|--------|--------|
| `recalculate` | Full schedule recalculation + optional new_start_date |
| `add_dependency` | Insert + cycle check + recalculate |
| `update_dependency` | Modify type/lag + recalculate |
| `remove_dependency` | Soft-delete + recalculate |

### Authorization

- GET: requires `can('projects', 'view')`
- POST: requires `can('projects', 'edit')`
- All operations scoped by `company_id` (multi-tenant isolation)

### Response Contract

All responses follow `ServiceResult<T>`:

```typescript
interface ServiceResult<T> {
  success: boolean;
  data?: T;
  error?: string;
}
```

---

## 15. Gantt Consumption Model

### Architecture

```
[Scheduling Engine]
       ↓ writes
  [project_tasks]  (planned_start, planned_finish persisted)
       ↓ reads
  [project-scheduling-service.ts → getProjectTimelineData()]
       ↓ returns
  [TimelineData JSON]
       ↓ rendered by
  [Project Detail Page: src/pages/workspace/projects/[id]/index.astro]
       ↓ data-attributes
  [Client JS: Gantt bar positioning]
```

### How the Gantt Renders (No Independent Calculation)

1. Server loads `project_tasks` with persisted `planned_start` / `planned_finish`
2. Astro template renders `<div class="gantt-row">` per task with data attributes:
   - `data-start` = planned_start
   - `data-finish` = planned_finish
   - `data-critical` = is_critical
   - `data-milestone` = is_milestone
   - `data-progress` = progress_percentage
   - `data-status` = status
   - `data-float` = total_float
3. Client JavaScript reads data attributes and positions bars on a time axis
4. Gantt NEVER calculates dates — it is a pure visual consumer

### Gantt Update Flow

```
User edits activity date
    → POST /workspace/api/project-scheduling (action: recalculate)
    → Engine recalculates all tasks
    → Persists new dates
    → Page reload or AJAX fetch of updated TimelineData
    → Gantt re-renders with new data attributes
```

### Recalculate Button

The Gantt header includes a "Recalculate" button (visible to users with edit permissions) that triggers a manual full recalculation. This exists as a safety valve for any edge cases where automatic triggers may have been missed.

---

## 16. Concurrency Strategy

### Current Approach: Last-Write-Wins with Versioning

| Mechanism | Implementation |
|-----------|---------------|
| Schedule version | `projects.schedule_version` incremented on every recalculation |
| Batch atomicity | D1 `db.batch()` executes up to 100 statements atomically |
| No explicit locking | D1/SQLite provides single-writer semantics at the database level |

### Scenario Analysis

**User A edits Activity A, User B edits Activity B (simultaneous):**

1. User A's request arrives first → recalculates → persists version N+1
2. User B's request arrives → loads tasks (including A's updates already persisted) → recalculates → persists version N+2
3. Result: Final state is consistent (includes both edits)

**User A edits Activity A, User B edits Activity A (conflict):**

1. Both load the same task state
2. First write persists dates
3. Second write recalculates using its own date input + whatever the first wrote for OTHER tasks
4. The second recalculation includes the second user's edit but may overwrite the first's dates on THIS task via recalculation
5. This is acceptable: recalculation always produces the correct schedule from current state

### D1/SQLite Single-Writer Guarantee

Cloudflare D1 uses SQLite which has a single-writer model:
- Only one write transaction executes at a time
- Concurrent write requests are serialized at the D1 layer
- No dirty reads or phantom reads possible
- Batch operations (`db.batch()`) execute as a single transaction

### Why No Application-Level Locking Is Needed

1. Each recalculation reads ALL current task/dependency state
2. Each recalculation produces a deterministic result from that state
3. D1's serialization ensures no concurrent writes corrupt data
4. `schedule_version` allows clients to detect stale data

### Future Consideration

If recalculation latency becomes a concern (>1s for 1000-task projects), consider:
- Debouncing rapid successive triggers (e.g., 500ms window)
- Queue-based recalculation with deduplication
- NOT needed today given current project sizes and D1 write serialization


---

## 17. Transaction Boundaries

### Recalculation Transaction

```
BEGIN (implicit via db.batch)
  UPDATE project_tasks SET planned_start, planned_finish, ... (batch of up to 100)
  UPDATE project_tasks SET ... (next batch of up to 100)
  ... (repeat for all tasks)
COMMIT (implicit)

-- Separate statement:
UPDATE projects SET planned_start_date, planned_end_date, schedule_version, ...
UPDATE project_milestones SET planned_date, ...
```

**Note:** The project-level update and milestone updates are separate from the task batch. This means a crash between task batch and project update could leave the project summary stale. The `schedule_version` bump in the project update acts as the "commit marker" — if it wasn't bumped, the schedule is considered potentially stale and can be re-triggered.

### Dependency Mutation Transaction

```
1. Validate (pre-insertion cycle check)
2. INSERT/UPDATE/DELETE on project_task_dependencies
3. Call recalculateProjectSchedule()  ← full recalculation
4. Record timeline event
```

Steps 2-4 are NOT wrapped in a single transaction. If recalculation fails after the dependency is already inserted, the dependency persists but dates may be stale. The manual "Recalculate" button serves as recovery.

### Acceptable Trade-off

Given D1's single-writer model and the existence of the manual recalculate button, the current non-atomic approach is acceptable. Full atomicity would require wrapping 100+ statements in a single batch, which exceeds D1's batch limit for large projects.

---

## 18. Performance Strategy

### Current Limits (Enforced)

```typescript
const SCHEDULING_LIMITS = {
  MAX_TASKS: 1000,
  MAX_DEPENDENCIES: 5000,
  MAX_DURATION_DAYS: 3650,
  MAX_LAG_DAYS: 365,
  MIN_LAG_DAYS: -365,
  EXCESSIVE_DURATION_DAYS: 180,
  LARGE_LAG_DAYS: 60,
};
```

### Performance Design Decisions

| Concern | Strategy |
|---------|----------|
| N+1 queries | Bulk-load ALL tasks and ALL dependencies in 2 queries |
| Per-day calendar lookups | Batch-load exceptions for estimated range upfront |
| CPM calculation | Pure in-memory computation (O(V+E) topological sort + passes) |
| Date conversion | Date cache (Map<offset, dateString>) avoids redundant calendar calls |
| Batch writes | D1 batch API (up to 100 per batch, multiple batches for large projects) |
| Calendar estimation | Pre-calculate range as `days × 3 + 30`, extend dynamically if needed |

### Performance Targets

| Project Size | Expected Recalculation Time | Status |
|--------------|---------------------------|--------|
| 100 tasks | < 500ms | ✅ Supported |
| 500 tasks | < 2s | ✅ Supported (5 write batches) |
| 1,000 tasks | < 5s | ✅ Supported (10 write batches) |
| > 1,000 tasks | Rejected by SCHEDULING_LIMITS | By design |

### Optimization Paths (Future, NOT implemented)

- **Incremental recalculation**: Only recalculate tasks downstream of the changed task (requires tracking affected subgraph)
- **Parallel batch writes**: D1 doesn't support this today
- **Caching calendar data**: Working week patterns rarely change; could cache per-request

---

## 19. Error Handling

### Validation Errors (Pre-Generation)

Returned by `validateSchedule()` before CPM runs:

| Error Type | User-Facing Message | Recovery |
|-----------|--------------------|---------| 
| `circular_dependency` | "Circular dependency detected" + cycle path | Remove one edge |
| `missing_predecessor` | "Dependency references missing activity" | Fix/remove dependency |
| `self_dependency` | "Activity cannot depend on itself" | Remove dependency |
| `no_tasks` | "No tasks found in project" | Add activities |
| `impossible_schedule` | "Deadline is before start date" | Fix deadline |

### Runtime Errors

| Error | Source | Handling |
|-------|--------|----------|
| Project not found | recalculateProjectSchedule | Return `{ success: false, error: '...' }` |
| No start date | recalculateProjectSchedule | Return error; cannot schedule without start |
| No calendar | recalculateProjectSchedule | Return error; cannot calculate working days |
| Calendar has no working days in range | calendar-calculation-engine | Safety limit (days×7+365 iterations) |

### Error Isolation

| Component | Failure Impact |
|-----------|---------------|
| Scheduling engine fails | Dates remain at previous values; no silent corruption |
| Dependency-ready notification fails | Completion succeeds; notification lost (logged) |
| Timeline event recording fails | Operation succeeds; audit trail gap (logged) |
| Milestone update fails | Task dates correct; milestone dates stale |

### Recovery Mechanisms

1. **Manual Recalculate button** — Forces full recalculation regardless of state
2. **Schedule version** — Clients can detect staleness
3. **Idempotent recalculation** — Same inputs always produce same outputs; safe to retry

---

## 20. Security Boundaries

### Authentication & Authorization

| Operation | Requirement |
|-----------|-------------|
| View schedule/timeline | Authenticated + `can('projects', 'view')` |
| Recalculate schedule | Authenticated + `can('projects', 'edit')` |
| Add/update/remove dependency | Authenticated + `can('projects', 'edit')` |
| View critical path | Authenticated + `can('projects', 'view')` |

### Company Isolation

Every query includes `AND company_id = ?` — enforced at the service layer, not just the API layer. The scheduling engine itself receives `company_id` as a parameter and passes it through to all DB operations.

### Role-Based Access

| Role | View Schedule | Edit Schedule | Recalculate |
|------|:---:|:---:|:---:|
| Admin | ✅ | ✅ | ✅ |
| Project Manager | ✅ | ✅ | ✅ |
| Project Engineer | ✅ | ✅ | ✅ |
| Management | ✅ | ❌ | ❌ |
| BD (after Won) | ✅ | ❌ | ❌ |
| Activity Assignee | ✅ (own project) | ❌ | ❌ |

### Data Boundary Rules

1. Scheduling engine NEVER reads data outside the project's company_id
2. Cross-project dependencies are NOT supported (both tasks must be in same project)
3. Cross-company dependencies are structurally impossible (company_id scoping)
4. Activity assignees can execute activities but cannot modify the schedule
5. The scheduling API endpoint enforces RBAC before calling any service

---

## 21. Future Compatibility

### Designed For Extension (NOT implemented now)

| Capability | How Current Design Supports It |
|-----------|-------------------------------|
| Resource leveling | Float values already calculated; can prioritize resource-constrained tasks by float |
| Baseline management | `schedule_version` + `project_timeline_events` provide audit trail; formal baseline snapshots would need a new table |
| Multi-calendar support | Engine already accepts `calendar_id` per project; per-task calendars would require schema extension |
| Partial recalculation | Dependency graph + topological sort naturally identify downstream tasks; prune non-affected branches |
| Capacity planning | `assigned_department_id` + `assigned_user_id` on tasks provide resource data |
| Earned value | `progress_percentage` + actual vs planned dates already stored |
| Deadline per activity | Would require new column; engine forward constraint model supports it |
| What-if analysis | Engine is pure function — call with modified inputs without persisting |

### Extension Points

1. **New dependency types** — Add to DependencyType union + forward/backward constraint functions
2. **New trigger events** — Add `recalculateProjectSchedule()` call at new event point
3. **New schedule outputs** — Add columns to project_tasks + extend ScheduledTask type
4. **New validation rules** — Add to schedule-validator.ts validateSchedule() function
5. **New API endpoints** — Add to project-scheduling.ts GET/POST handlers

### What MUST NOT Change

- `planned_start` / `planned_finish` remain the canonical schedule output
- Gantt must remain a pure consumer (no independent calculation)
- Recalculation must remain deterministic (same inputs → same outputs)
- Company isolation must be enforced at service layer

---

## 22. Testing Strategy

### Existing Test Coverage

| Test File | Coverage Area | Lines |
|-----------|--------------|-------|
| `scheduling-engine.test.ts` | CPM algorithm, forward/backward pass, all dependency types | 106,609 |
| `dependency-engine.test.ts` | Graph construction, cycle detection, validation | 85,767 |
| `calendar-engine.test.ts` | Working day calculations, exceptions | 50,269 |
| `calendar-calculation.test.ts` | addWorkingDays, countWorkingDays, edge cases | 52,989 |
| `calendar-exceptions.test.ts` | Recurring holidays, exception priority | 47,062 |
| `calendar-seed.test.ts` | Calendar provisioning | 58,225 |
| `calendar-api-integration.test.ts` | Calendar REST API | 39,377 |
| `project-instance.test.ts` | Project creation, scheduling integration | 96,700 |
| `phase-7-4-timeline-scheduling.test.ts` | Timeline API, recalculation triggers | 56,329 |
| `activity-planning.test.ts` | Activity CRUD + schedule propagation | 76,792 |
| `phase-10.8-dependency-ready-notifications.test.ts` | Dependency notifications | 41,489 |

### Phase 11.1 Validation Tests (New)

Tests to confirm the TDD assertions are correct and the existing system behaves as documented:

1. **Dependency graph construction** — All 4 types build correctly
2. **Dependency validation** — Self-dep, cycle, missing ref, duplicate all caught
3. **Circular dependency detection** — Both algorithms (Kahn's + DFS) detect correctly
4. **Missing dependency handling** — Graceful skip for orphan edges
5. **Canonical schedule model** — Persisted dates match engine output
6. **Project deadline conflict** — Health correctly reports at_risk/critical
7. **Gantt consumption model** — TimelineData matches persisted task data
8. **Recalculation triggers** — Each trigger produces correct recalculation
9. **Security boundaries** — Company isolation, role enforcement
10. **Performance assumptions** — 100/500/1000 task schedules within limits

---

## Appendix A: Identified Gaps

| Gap | Severity | Recommendation |
|-----|----------|---------------|
| Activity skip does not trigger recalc | Low | Skipped tasks should trigger recalc if they have successors |
| Project deadline change has no recalc listener | Medium | Add trigger in project update API |
| Calendar exception change has no project recalc | Low | Calendar changes rarely affect in-flight projects |
| Schedule health uses ratio, not deadline comparison | Medium | Add `calculated_finish > deadline` check |
| No debouncing for rapid successive triggers | Low | Acceptable for current project sizes |
| Milestone updates not in same batch as task updates | Low | Acceptable; manual recalculate recovers |
| `early_start_offset` etc. columns store total_float instead of actual offsets | Bug | Values stored incorrectly in persist step; should store actual ES/EF/LS/LF offsets |

---

## Appendix B: Relationship to Other Systems

### Activity Execution Service

```
Scheduling Engine:
  - Determines planned dates
  - Determines critical path
  - Determines float

Activity Execution Service:
  - Manages status transitions
  - Enforces dependency constraints at execution time
  - Records actual dates
  - Triggers recalculation on completion
```

### Work Queue Engine

```
Work Queue Engine:
  - Reads project_tasks directly (not through scheduling engine)
  - Shows activities by status (not_started, in_progress, submitted, blocked)
  - Does NOT determine dependency readiness (that's the notification service)
  - Is a read-only aggregation layer
```

### Phase 10.8 Dependency-Ready Notifications

```
Activity Completes/Skips
    ↓
notifyEligibleSuccessors()
    ↓
For each successor of completed task:
    Load ALL predecessors of that successor
    If ALL predecessors completed/skipped:
        AND successor has assigned user
        AND successor not in terminal state
        → Create notification (activity_communications + email_queue + in-app)
```

**Relationship to scheduling:** The notification service operates INDEPENDENTLY of the scheduling engine. It checks predecessor STATUS (completed/skipped), not schedule dates. This is correct — notifications are about "readiness to execute", not "when the engine says you should start."

### Gantt (Timeline)

```
Gantt is a PURE CONSUMER:
  1. Server loads project_tasks (persisted planned_start/planned_finish)
  2. Passes as data-attributes to HTML divs
  3. Client JS positions bars on time axis
  4. NO schedule calculation in the Gantt
  5. Recalculate button triggers server-side recalculation
  6. Page reload/fetch shows updated data
```

---

## Appendix C: Architecture Decision Record

| Decision | Choice | Rationale |
|----------|--------|-----------|
| Persist vs. calculate on demand | Persist | Gantt performance; D1 single-region latency; 1000-task projects |
| CPM vs. simpler algorithm | CPM | Industry standard; supports all 4 dep types; produces float/critical path |
| Single engine vs. per-project | Single reusable engine | Pure function; any project, any industry |
| Recalculate all vs. incremental | Recalculate all | Simpler, deterministic, correct; fast enough for limits |
| Calendar per-project vs. per-task | Per-project | Simpler; sufficient for current requirements |
| Immediate recalc vs. queued | Immediate | D1 serialization handles concurrency; latency acceptable |
| Full topological sort vs. partial | Full | Required for correct CPM; identifies all affected tasks |

---

**END OF PHASE 11.1 TDD**

**Architecture Status:** FROZEN  
**Next Phase:** 11.2 (NOT started; requires explicit approval)
