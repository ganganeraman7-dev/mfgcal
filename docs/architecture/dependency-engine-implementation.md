# Dependency Engine — Implementation Documentation

**Status:** In Progress  
**Date:** 2026-07-29  
**Author:** Raman Gangane  
**Phase:** Phase 4 — Dependency Engine  
**Architecture Version:** 1.0

---

## Overview

The Dependency Engine is a reusable platform service that models and validates task dependencies within project templates. It enables project templates to define relationships between milestones (tasks) using standard precedence network conventions.

**Key Principle:** This engine models dependencies ONLY. It does NOT calculate dates, schedule tasks, compute critical paths, or generate project instances.

---

## Architecture

### Module Location

```
src/lib/dependency/
├── types.ts              — Type definitions, enums, constants
├── dependency-graph.ts   — Pure graph algorithms (no DB, no IO)
└── dependency-service.ts — CRUD, validation, DB access, audit (delegates to graph module)
```

### Module Responsibilities

**dependency-graph.ts** — Pure graph algorithms:
- `buildGraphFromData(taskIds, dependencies)` — Graph construction from raw data
- `topologicalSort(graph)` — Kahn's algorithm for execution ordering
- `validateGraphData(graph)` — Structural validation (self-refs, missing tasks, cycles)
- `detectCycleInAdjacency(dependencies, proposedEdge?)` — Cycle detection on adjacency list
- `findCycleInSubgraph(nodes, adjacency)` — DFS cycle finder in subgraph
- `detectCycleDFS(startNode, adjacency, visited, recStack)` — Iterative DFS helper

These functions are pure: no database, no audit, no HTTP, no permissions. They operate only on data structures passed in as arguments.

**dependency-service.ts** — CRUD and orchestration:
- `createDependency()` — Full validation + cycle check + DB insert + audit
- `getDependency()` — Get by ID (company-scoped)
- `updateDependency()` — Update type/lag + audit
- `deleteDependency()` — Hard delete + audit
- `archiveDependency()` — Soft delete + audit
- `activateDependency()` — Restore with cycle re-check + audit
- `listDependencies()` — Filtered, paginated list
- `getPredecessors()` / `getSuccessors()` — Direct neighbor queries
- `buildDependencyGraph()` — Loads data from DB, delegates to `buildGraphFromData()`
- `topologicalSort()` — Pass-through to pure function (maintains export API)
- `validateGraph()` — Loads graph, delegates to `validateGraphData()`, audits result
- `hasCycle()` — Loads deps from DB, delegates to `detectCycleInAdjacency()`

### Import Structure

```
dependency-service.ts
       ↓ imports
dependency-graph.ts
       ↓ imports
    types.ts
```

No circular imports. The graph module has zero knowledge of the service layer.

### Scheduling Engine Integration (Future — Phase 3)

The Scheduling Engine will import directly from `dependency-graph.ts`:
```typescript
import { buildGraphFromData, topologicalSort } from '../dependency/dependency-graph';
```

This allows the scheduler to use graph algorithms without going through the service layer (which handles DB/audit concerns irrelevant to scheduling).

### API Endpoint

```
src/pages/workspace/api/template-dependencies.ts
```

### Database

```
migrations/086_project_template_task_dependencies.sql
```

### Tests

```
tests/dependency-engine.test.ts — 121 unit tests
```

### Platform Service Boundaries

The Dependency Engine:
- Lives in its own module directory (`src/lib/dependency/`)
- Has NO imports from scheduling, calendar, or project instance modules
- Is consumed by future modules (Scheduling Engine, Project Instance Generator)
- Uses only the shared Audit Engine (`src/lib/audit.ts`)
- Enforces company isolation on all operations

---

## Database Schema

### Table: `project_template_task_dependencies`

| Column | Type | Constraints | Description |
|--------|------|-------------|-------------|
| id | TEXT | PRIMARY KEY | UUID |
| company_id | TEXT | NOT NULL | Multi-tenancy isolation |
| project_template_id | TEXT | NOT NULL, FK → project_templates(id) CASCADE | Parent template |
| predecessor_task_id | TEXT | NOT NULL, FK → project_template_milestones(id) CASCADE | Source milestone |
| successor_task_id | TEXT | NOT NULL, FK → project_template_milestones(id) CASCADE | Target milestone |
| dependency_type | TEXT | NOT NULL, CHECK IN ('FS','SS','FF','SF') | Relationship type |
| lag_days | INTEGER | NOT NULL, DEFAULT 0, CHECK(-365..365) | Working-day offset |
| is_active | INTEGER | NOT NULL, DEFAULT 1 | Soft delete flag |
| created_by | TEXT | NOT NULL | User who created |
| updated_by | TEXT | NOT NULL | User who last modified |
| created_at | TEXT | NOT NULL, DEFAULT datetime('now') | Creation timestamp |
| updated_at | TEXT | NOT NULL, DEFAULT datetime('now') | Last update timestamp |

### Constraints

- **UNIQUE**(project_template_id, predecessor_task_id, successor_task_id) — No duplicate dependency pairs
- **CHECK**(predecessor_task_id != successor_task_id) — No self-dependency
- **CHECK**(lag_days >= -365 AND lag_days <= 365) — Reasonable bounds

### Indexes

| Index | Columns | Purpose |
|-------|---------|---------|
| idx_pttd_template | project_template_id | List all deps in a template |
| idx_pttd_company | company_id | Company-scoped queries |
| idx_pttd_predecessor | predecessor_task_id | Find successors of a task |
| idx_pttd_successor | successor_task_id | Find predecessors of a task |
| idx_pttd_template_active | project_template_id, is_active | Active deps in a template |
| idx_pttd_type | dependency_type | Filter by type |

---

## Dependency Types

| Type | Name | Meaning |
|------|------|---------|
| FS | Finish-to-Start | Successor cannot start until predecessor finishes |
| SS | Start-to-Start | Successor cannot start until predecessor starts |
| FF | Finish-to-Finish | Successor cannot finish until predecessor finishes |
| SF | Start-to-Finish | Successor cannot finish until predecessor starts |

### Lag/Lead

- **Positive lag** (e.g., `lag_days = 5`): Wait 5 working days after the dependency relationship
- **Negative lag / Lead** (e.g., `lag_days = -2`): Overlap by 2 working days
- **Zero lag** (default): No additional offset

Lag values are stored as working-day offsets. The Dependency Engine does NOT calculate resulting dates — that is the Scheduling Engine's responsibility (Phase 3).

---

## Validation Rules

| Rule | Description | Error Code |
|------|-------------|------------|
| Task exists | Both predecessor and successor must exist as active milestones | required |
| Same template | Both tasks must belong to the same project template | not_found |
| No self-dependency | predecessor_task_id ≠ successor_task_id | self_dependency |
| No duplicate | Same predecessor→successor pair cannot exist twice | duplicate |
| Valid type | dependency_type must be FS, SS, FF, or SF | invalid |
| Lag within limits | -365 ≤ lag_days ≤ 365 | min_value / max_value |
| Lag is integer | lag_days must be a whole number | integer |
| Company ownership | Template must belong to the requesting company | access_denied |
| No cycles | Adding the dependency must not create a circular path | cycle_detected |
| Max per template | Maximum 500 active dependencies per template | limit_exceeded |

---

## Graph Model

### Data Structures

```typescript
interface DependencyGraph {
  nodes: Map<string, DependencyGraphNode>;  // All tasks (including isolated)
  edges: DependencyEdge[];                   // All active dependencies
  taskIds: string[];                         // All task IDs in the template
}

interface DependencyGraphNode {
  taskId: string;
  predecessors: DependencyEdge[];  // Incoming edges
  successors: DependencyEdge[];    // Outgoing edges
}

interface DependencyEdge {
  from: string;         // Predecessor task ID
  to: string;           // Successor task ID
  type: DependencyType; // FS, SS, FF, SF
  lagDays: number;      // Working-day offset
  dependencyId: string; // Reference to DB record
}
```

### Graph Building

1. Load all active milestones for the template → create nodes
2. Load all active dependencies for the template → create edges
3. Populate each node's predecessor/successor lists from edges
4. Isolated nodes (no dependencies) are included in the graph

---

## Cycle Detection

### Algorithm: Iterative DFS with Recursion Stack

The cycle detection uses an iterative Depth-First Search that tracks:
- **visited**: Nodes that have been fully explored
- **recStack**: Nodes currently in the DFS path (recursion stack)

A **back edge** (edge to a node already in recStack) indicates a cycle.

### Why Iterative (Not Recursive)

- Handles arbitrary graph depth without call stack overflow
- Manufacturing templates can have 100+ milestones with complex dependencies
- Iterative approach uses explicit stack on the heap

### Cycle Prevention Strategy

Cycles are checked **before** insertion:
1. Build adjacency list from existing active dependencies
2. Add the proposed new edge to the adjacency list
3. Run DFS cycle detection on the combined graph
4. If cycle found → reject with clear error message showing the cycle path
5. If no cycle → allow the insertion

### Cycle Path Reporting

When a cycle is detected, the engine returns the cycle path as an array of task IDs:
```
["task-a", "task-b", "task-c", "task-a"]
```

This is rendered in the error message: `"Adding this dependency would create a circular dependency: task-a → task-b → task-c → task-a"`

---

## Public API

### REST Endpoint: `/workspace/api/template-dependencies`

#### GET — List / Query / Graph

| Parameter | Description |
|-----------|-------------|
| `?id=<dep_id>` | Get single dependency by ID |
| `?template_id=<id>` | List all dependencies for a template |
| `?query=predecessors&template_id=<id>&task_id=<id>` | Get predecessors of a task |
| `?query=successors&template_id=<id>&task_id=<id>` | Get successors of a task |
| `?graph=build&template_id=<id>` | Build and return dependency graph |
| `?graph=topological_sort&template_id=<id>` | Topological sort of all tasks |
| `?graph=validate&template_id=<id>` | Validate graph (cycles, missing refs) |

**Filters (for list):** `predecessor_task_id`, `successor_task_id`, `dependency_type`, `is_active`  
**Pagination:** `page`, `per_page`  
**Sorting:** `sort_by` (created_at, updated_at, dependency_type, lag_days), `sort_dir` (asc, desc)

#### POST — Create / Actions

**Create:**
```json
{
  "template_id": "...",
  "predecessor_task_id": "...",
  "successor_task_id": "...",
  "dependency_type": "FS",
  "lag_days": 2
}
```

**Actions:**
```json
{ "action": "archive", "dependency_id": "..." }
{ "action": "activate", "dependency_id": "..." }
{ "action": "validate", "template_id": "..." }
```

#### PUT — Update

```json
{
  "id": "...",
  "dependency_type": "SS",
  "lag_days": 5
}
```

#### DELETE — Remove

```json
{ "id": "..." }
```

---

## Service Functions (dependency-service.ts)

| Function | Description |
|----------|-------------|
| `createDependency` | Create with full validation + cycle check |
| `getDependency` | Get single by ID (company-scoped) |
| `updateDependency` | Update type and/or lag |
| `deleteDependency` | Hard delete |
| `archiveDependency` | Soft delete (is_active = 0) |
| `activateDependency` | Restore (is_active = 1) with cycle re-check |
| `listDependencies` | Filtered, sorted, paginated list |
| `getPredecessors` | Active deps where successor = taskId |
| `getSuccessors` | Active deps where predecessor = taskId |
| `buildDependencyGraph` | Load data from DB → delegate to graph module |
| `topologicalSort` | Pass-through to pure graph function |
| `validateGraph` | Load graph → delegate validation → audit |
| `hasCycle` | Load deps → delegate cycle detection |

## Graph Functions (dependency-graph.ts)

| Function | Description |
|----------|-------------|
| `buildGraphFromData` | Pure graph construction from task IDs + dependency records |
| `topologicalSort` | Kahn's algorithm — returns order or cycle |
| `validateGraphData` | Structural validation (self-refs, missing tasks, cycles) |
| `detectCycleInAdjacency` | DFS cycle detection with optional proposed edge |
| `findCycleInSubgraph` | Find cycle in subset of nodes |
| `detectCycleDFS` | Iterative DFS from single start node |

---

## Testing

**File:** `tests/dependency-engine.test.ts`  
**Test Count:** 121

| Category | Tests |
|----------|-------|
| Create (CRUD) | 22 |
| Get | 3 |
| Update | 9 |
| Delete | 4 |
| Archive | 4 |
| Activate | 3 |
| List & Query | 11 |
| Graph Operations (build) | 7 |
| Topological Sort | 7 |
| Cycle Detection | 7 |
| Graph Validation | 4 |
| Company Isolation | 9 |
| Large Graphs | 3 |
| Dependency Types | 6 |
| Lag/Lead Boundaries | 8 |
| Regression & Edge Cases | 5 |
| Audit Trail | 6 |
| Pagination | 3 |
| Self-Review | 2 |

---

## What This Engine Does NOT Do

| Concern | Responsible Engine | Phase |
|---------|-------------------|-------|
| Calculate start/end dates | Scheduling Engine | Phase 3 |
| Determine critical path | Scheduling Engine | Phase 3 |
| Count working days for lag | Working Calendar Engine | Phase 5 ✅ |
| Create project instances | Project Instance Generator | Phase 6 |
| Determine blocked/unblocked status | Scheduling Engine | Phase 3 |
| Cascade delay calculations | Scheduling Engine | Phase 3 |

---

## Integration Points (Future)

When the Scheduling Engine (Phase 3) is implemented, it will:
1. Import directly from `dependency-graph.ts` (pure functions, no DB layer)
2. Call `buildGraphFromData()` with pre-loaded task and dependency data
3. Call `topologicalSort()` to determine execution order
4. Use dependency types and lag values to calculate actual dates
5. Use the Working Calendar Engine to resolve working-day offsets

The graph module's pure API is stable and ready for consumption without modification.


---

## Phase 4 Final Sign-off

**Date:** 2026-07-29  
**Reviewer:** Architecture Review (AI-assisted)  
**Status:** ✅ APPROVED — Production Ready  
**Architecture:** Frozen  
**Version:** v1.0

---

### Architecture Review Summary

The Dependency Engine has been reviewed across all 10 dimensions required for production readiness. No blocking issues were found. The implementation is complete, correct, and ready for downstream consumers.

| Dimension | Status | Summary |
|-----------|--------|---------|
| Architecture | ✅ Pass | Clean 3-file module structure. Service delegates to pure graph module. Types isolated. |
| Module Boundaries | ✅ Pass | No responsibility leaks. Service handles CRUD/DB/audit. Graph handles algorithms. Types define contracts. |
| Platform Isolation | ✅ Pass | Zero imports from scheduling, calendar, workflow, rfq, or manufacturing. Only shared dependency: Audit Engine. |
| Graph Algorithms | ✅ Pass | Kahn's topological sort, iterative DFS cycle detection, adjacency construction — all correct, deterministic, pure. |
| Public API | ✅ Pass | RESTful. Consistent HTTP status codes (200/201/400/401/403/404/422). Pagination, filtering, sorting. |
| Performance | ✅ Pass | Indexed queries (6 indexes), paginated list, batch loading (no N+1), max 500 deps enforced, O(V+E) graph ops. |
| Security | ✅ Pass | Company isolation on all operations, template ownership verification, admin-only API access, input validation, self-dep & duplicate protection. |
| Tests | ✅ Pass | 121 unit tests, all passing in 20ms. Covers CRUD, validation, graph, cycles, topo sort, isolation, large graphs, boundaries, regression, audit. |
| Documentation | ✅ Pass | dependency-engine-implementation.md accurately reflects implementation. All sections current. |
| Production Readiness | ✅ Pass | Stable architecture, stable API, stable schema, stable tests. No blocking issues. |

---

### Module Boundary Review

| Module | Responsibility | Verified |
|--------|---------------|----------|
| `types.ts` | Type definitions, enums, constants, interfaces | ✅ Zero imports. Pure contracts. |
| `dependency-graph.ts` | Pure graph algorithms (build, sort, validate, cycle detect) | ✅ Imports only from `./types`. No DB, no IO, no side effects. |
| `dependency-service.ts` | CRUD, validation, DB access, audit delegation, graph orchestration | ✅ Imports from `./types` and `../audit` only. Delegates all graph logic to graph module. |
| `template-dependencies.ts` | REST API endpoint, auth, request/response handling | ✅ Imports from service and types. Handles HTTP concerns only. |

No responsibility leaks detected. Each module has a single, well-defined concern.

---

### Platform Dependency Review

**Verified:** The Dependency Engine has NO imports from:
- ❌ Scheduling Engine (Phase 3)
- ❌ Working Calendar Engine (Phase 5)
- ❌ Project Instance Generator (Phase 6)
- ❌ Workflow Engine
- ❌ RFQ Module
- ❌ Manufacturing modules

**Only external dependency:** `logAudit` from `../audit` (shared platform Audit Engine).

**Import direction:** One-way. Future modules import FROM the Dependency Engine — never the reverse.

---

### Graph Algorithm Review

| Algorithm | Implementation | Correctness |
|-----------|---------------|-------------|
| Graph Construction | `buildGraphFromData()` — adjacency list from edge list + node initialization | ✅ Correct. Includes isolated nodes. |
| Topological Sort | `topologicalSort()` — Kahn's algorithm (BFS, in-degree tracking) | ✅ Correct. Detects remaining nodes as cycle indicators. |
| Cycle Detection | `detectCycleInAdjacency()` — iterative DFS with recursion stack | ✅ Correct. Reports cycle path. |
| Subgraph Cycle Finding | `findCycleInSubgraph()` — iterative DFS on filtered node set | ✅ Correct. Used as fallback for topo sort cycle reporting. |
| Graph Validation | `validateGraphData()` — self-refs, missing tasks, cycles | ✅ Correct. Comprehensive structural checks. |

**Critical Properties:**
- All algorithms are **iterative** (explicit stack on heap) — no recursion overflow risk
- All graph functions are **pure** — no side effects, no mutation of input data
- All outputs are **deterministic** — same input always produces same output
- No infinite loop risk — every DFS/BFS iteration progresses (visited set monotonically grows)

---

### Public API Review

| Method | Status Code | Use Case |
|--------|-------------|----------|
| GET `?id=` | 200 / 404 | Single dependency lookup |
| GET `?template_id=` | 200 | Paginated list with filters |
| GET `?query=predecessors` | 200 | Predecessor query |
| GET `?query=successors` | 200 | Successor query |
| GET `?graph=build` | 200 / 400 | Build dependency graph |
| GET `?graph=topological_sort` | 200 / 400 | Execution order |
| GET `?graph=validate` | 200 / 400 | Graph structural validation |
| POST (create) | 201 / 400 / 422 | Create dependency |
| POST `action=archive` | 200 / 400 | Soft delete |
| POST `action=activate` | 200 / 400 | Restore |
| POST `action=validate` | 200 / 400 | Trigger validation |
| PUT | 200 / 400 / 422 | Update type/lag |
| DELETE | 200 / 400 | Hard delete |

**Consistency:** Follows the same RESTful pattern as `/workspace/api/calendars.ts` (Phase 5). Consistent with platform conventions.

---

### Performance Review

| Concern | Mitigation |
|---------|-----------|
| Database queries | 6 indexed columns. All queries use indexed paths. |
| N+1 queries | Graph build uses 2 batch queries (milestones + dependencies), not per-node queries. |
| Large graphs | Max 500 dependencies per template enforced at creation. |
| Graph traversal | O(V+E) for all algorithms. No duplicated traversal. |
| Pagination | Default 25, max 100 per page. Count query + data query pattern. |
| Sort safety | Sort field whitelist prevents SQL injection via dynamic column names. |

---

### Security Review

| Concern | Implementation |
|---------|---------------|
| Company isolation | `company_id` checked on EVERY query (read, write, delete, graph ops) |
| Template ownership | `verifyTemplateOwnership()` confirms template belongs to requesting company |
| Task ownership | `verifyTaskBelongsToTemplate()` confirms tasks belong to the correct template and company |
| Admin-only access | `isOwnerOrAdmin()` check at API layer — non-admin users get 403 |
| Input validation | Type, range, format, and relationship validation with error codes |
| Self-dependency | Rejected at validation layer AND enforced by DB CHECK constraint |
| Duplicate protection | Rejected at service layer AND enforced by DB UNIQUE constraint |
| Cycle prevention | Validated before insertion — rejected with clear error path |
| No privilege escalation | Company B cannot read/write/delete Company A data (verified in 9 isolation tests) |

---

### Test Summary

| Category | Count | Status |
|----------|-------|--------|
| Create (CRUD) | 22 | ✅ |
| Get | 3 | ✅ |
| Update | 9 | ✅ |
| Delete | 4 | ✅ |
| Archive | 4 | ✅ |
| Activate | 3 | ✅ |
| List & Query | 11 | ✅ |
| Graph Operations | 7 | ✅ |
| Topological Sort | 7 | ✅ |
| Cycle Detection | 7 | ✅ |
| Graph Validation | 4 | ✅ |
| Company Isolation | 9 | ✅ |
| Large Graphs | 3 | ✅ |
| Dependency Types | 6 | ✅ |
| Lag/Lead Boundaries | 8 | ✅ |
| Regression & Edge Cases | 5 | ✅ |
| Audit Trail | 6 | ✅ |
| Pagination | 3 | ✅ |
| Self-Review Assertions | 2 | ✅ |
| **Total** | **121** | **✅ All passing (20ms)** |

---

### Production Readiness Assessment

| Criterion | Status |
|-----------|--------|
| Architecture stable — no design changes needed | ✅ |
| Public API stable — no endpoint changes needed | ✅ |
| Database schema stable — no migration changes needed | ✅ |
| Validation rules stable — no logic changes needed | ✅ |
| Graph engine stable — algorithms correct and performant | ✅ |
| Documentation aligned with implementation | ✅ |
| Test suite comprehensive and passing | ✅ |
| Platform service boundaries compliant | ✅ |
| No blocking issues remaining | ✅ |

---

### Final Module Structure

```
src/lib/dependency/
├── types.ts              — 18 type definitions, enums, constants (0 imports)
├── dependency-graph.ts   — 6 pure graph functions (imports: ./types only)
└── dependency-service.ts — 13 exported service functions (imports: ./types, ../audit)

src/pages/workspace/api/
└── template-dependencies.ts — REST API (GET/POST/PUT/DELETE, admin-only)

migrations/
└── 086_project_template_task_dependencies.sql — Table, constraints, 6 indexes

tests/
└── dependency-engine.test.ts — 121 unit tests (20ms execution)
```

---

### Remaining Recommendations (Non-blocking)

1. **Future: Admin UI** — A template dependency management UI can be added in a future phase when needed for Phase 6 or later. Not required for engine operation.
2. **Future: Batch operations** — Bulk create/delete dependencies could be added if template editing UX requires it. The current single-operation API is correct and sufficient.
3. **Future: Export/Import** — Template dependency export/import for template sharing between environments could be added without engine changes.

None of these recommendations block production use or downstream consumption.

---

### Architecture Freeze Declaration

| Field | Value |
|-------|-------|
| Module | Dependency Engine |
| Status | ✅ Production Ready |
| Architecture | Frozen |
| Public API | Stable |
| Version | v1.0 |
| Freeze Date | 2026-07-29 |

Future enhancements to the Dependency Engine must remain **backward compatible** unless an architecture review explicitly approves breaking changes.

The Dependency Engine is now a stable platform service ready for consumption by the Scheduling Engine (Phase 3) and Project Instance Generator (Phase 6).
