# Phase 10 — Technical Design Document

## Unified My Work

**Status:** FROZEN — Ready for Implementation  
**Date:** 2026-08-07  
**Author:** Raman Gangane + Kiro  
**Phase:** Phase 10  
**Prerequisites:** Phase 9 (Submission, Approval & Evidence) — COMPLETE ✅  
**Architecture Version:** 1.1 (Enhanced: Work Queue Engine separation)  
**Revision History:**  
- v1.0 (2026-08-07): Initial TDD  
- v1.1 (2026-08-07): Refactored to Work Queue Engine + Consumer pattern

---

## Table of Contents

1. [Current Architecture Review](#1-current-architecture-review)
2. [Gap Analysis](#2-gap-analysis)
3. [Database Impact](#3-database-impact)
4. [API Design](#4-api-design)
5. [Service Design](#5-service-design)
6. [UI Design](#6-ui-design)
7. [Query Strategy](#7-query-strategy)
8. [Performance Strategy](#8-performance-strategy)
9. [Security & Permissions](#9-security--permissions)
10. [Filters](#10-filters)
11. [Sorting](#11-sorting)
12. [Dashboard Integration](#12-dashboard-integration)
13. [Future Compatibility](#13-future-compatibility)
14. [Risks](#14-risks)
15. [Implementation Plan](#15-implementation-plan)

---

## Architectural Questions — Answered

Before the detailed design, these strategic decisions are recorded:

### Q1: Should My Work query directly from `project_tasks` or use a materialized `work_queue` table?

**Decision: Query directly from source tables. No materialized view.**

Rationale:
- `project_tasks` already has indexes on `(company_id, assigned_user_id, status)` and `(company_id, status, planned_finish)`
- `activity_approval_requests` has indexes on `(approver_user_id, status)` and `(approver_department_id, status)`
- The RFQ work queue already queries `rfqs` and `rfq_department_tasks` directly
- D1/SQLite does not support materialized views natively
- A materialized table introduces write-amplification (every status change must update two places)
- At 100K activities, indexed queries on a single table complete in <10ms on D1
- A unified service performs parallel queries and merges results in-memory

A materialized view would only be justified if query latency exceeds 200ms under load. This can be added as an optimization layer in a future phase without any schema or API changes.

### Q2: Should Pending Approvals come from `activity_approval_requests` directly or from a unified service?

**Decision: Unified service. The My Work service aggregates from ALL source tables through a single API.**

The existing `activity-approval-service.listPendingApprovals()` is consumed internally by the My Work service. The My Work service is the ONLY external-facing aggregation point. This avoids the UI needing to call N different services to build one screen.

### Q3: How should future Project Modules inject work into My Work?

**Decision: Project Modules create activities using `activity-planning-service.createManualActivity()`. Those activities are automatically visible in My Work because they exist in `project_tasks` with `assigned_user_id` set.**

No special injection mechanism needed. The My Work query already captures all `project_tasks` assigned to the current user. Future modules simply write to the same table.

Module-specific grouping will be enabled by the future `module_id` column on `project_tasks` (noted in Phase 9 §11.1 as a future addition). My Work will group/filter by module when that column exists.

### Q4: How should External Workspace appear in My Work?

**Decision: External users will have their own My Work view with the same service, filtered to activities they are assigned to.**

External users are assigned via `project_tasks.assigned_user_id`. The same unified query works — the only difference is that external users see a subset (their own assignments only, never RFQ queue items or approvals for internal departments).

This requires no Phase 10 schema changes. External Workspace (future phase) simply renders the My Work page with external-user permissions applied.

### Q5: Should My Work be a service or simply a page?

**Decision: Three layers. Engine → Consumer → Page.**

- **Engine** (`work-queue-engine.ts`): Generic, scope-aware, consumer-agnostic aggregation
- **Consumer** (`my-work.ts`): Thin wrapper that calls engine with `scope=user`
- **Page** (`/workspace/my-work/`): Renders the full view using the consumer
- **Widget** (`MyWorkWidget.astro`): Renders top-5 using the consumer

The engine serves ALL future consumers. My Work is just the first.

### Q6: Should My Work become the platform's universal work engine?

**Decision: REVISED in v1.1 — My Work is NOT the engine. The Work Queue Engine is a separate, generic, consumer-agnostic platform service. My Work is one consumer of that engine.**

Architecture:

```
┌─────────────────────────────────────────────────────────────────┐
│                    WORK QUEUE ENGINE                              │
│              (work-queue-engine.ts)                               │
│                                                                  │
│  - Generic read-only aggregation                                 │
│  - Accepts scope parameter (user/team/department/company)        │
│  - Returns UnifiedWorkItem[] (canonical read model)              │
│  - Zero knowledge of WHO is consuming or WHY                     │
│  - Zero execution logic                                          │
│  - Zero UI knowledge                                             │
└───────────────────────────┬─────────────────────────────────────┘
                            │
         ┌──────────────────┼──────────────────────────┐
         │                  │                          │
         ▼                  ▼                          ▼
┌─────────────────┐ ┌─────────────────┐ ┌─────────────────────┐
│   My Work       │ │  My Team Work   │ │  Dashboard Widget   │
│   (consumer)    │ │  (consumer)     │ │  (consumer)         │
│                 │ │                 │ │                     │
│ scope: user     │ │ scope: team     │ │ scope: user         │
│ page: full      │ │ page: full      │ │ limit: 5            │
│ filters: all    │ │ filters: dept   │ │ sort: urgency       │
└─────────────────┘ └─────────────────┘ └─────────────────────┘
         │                  │                          │
         ▼                  ▼                          ▼
  Future consumers: Department Work, Company Work, Mobile API,
  External Workspace, Notifications, Analytics
```

Execution remains in:
- `activity-execution-service.ts` (project activities)
- `activity-approval-service.ts` (approvals)
- `rfq-pipeline.ts` (RFQ status transitions)
- `work-queue.ts` (legacy RFQ queue logic — preserved for backward compatibility)

The Work Queue Engine is a VIEW over these engines. Zero execution logic lives in the engine.

---

## Work Queue Engine — Core Architecture

### Engine vs Consumer Separation

The most critical architectural decision in Phase 10 is the separation of the **engine** (generic, reusable) from its **consumers** (specific views with specific scopes).

| Concept | Name | File | Purpose |
|---------|------|------|---------|
| Engine | Work Queue Engine | `src/lib/work-queue-engine.ts` | Generic aggregation of all actionable work across the platform |
| Type | `UnifiedWorkItem` | `src/lib/work-queue-engine.ts` | Canonical read model — the ONE shape every consumer receives |
| Consumer 1 | My Work | `src/lib/my-work.ts` (thin wrapper) | Scope: current user's actionable items |
| Consumer 2 | My Team Work | Future | Scope: department head's team items |
| Consumer 3 | Department Work | Future | Scope: all items for a department |
| Consumer 4 | Company Work | Future (admin) | Scope: all items company-wide |
| Consumer 5 | Dashboard Widget | `src/components/MyWorkWidget.astro` | Scope: user, limit 5, sort urgency |
| Consumer 6 | Notifications | Future | Scope: overdue/escalation triggers |
| Consumer 7 | Mobile API | Future | Scope: user, optimized payload |
| Consumer 8 | External Workspace | Future | Scope: external user, restricted fields |

### Canonical Read Model: `UnifiedWorkItem`

`UnifiedWorkItem` is the platform's single canonical read model for work items. Every source of work in MfgCal — regardless of origin — is normalized into this type before being presented to any consumer.

**Invariant:** All work displayed anywhere in MfgCal — pages, widgets, dashboards, notifications, mobile apps, external workspace — MUST first be transformed into `UnifiedWorkItem` by the Work Queue Engine. No consumer ever directly reads `project_tasks`, `rfqs`, `activity_approval_requests`, Project Module records, or External Workspace records for work display purposes. The engine is the sole transformation boundary between source data and consumer-facing work items.

**Source normalization flow:**

```
┌──────────────────────┐
│ rfqs                 │──→ normalizeRfqItem()          ──→ UnifiedWorkItem
│ rfq_department_tasks │
│ workflow_instances   │
└──────────────────────┘

┌──────────────────────┐
│ project_tasks        │──→ normalizeActivityItem()     ──→ UnifiedWorkItem
│ projects             │
└──────────────────────┘

┌──────────────────────┐
│ activity_approval_   │──→ normalizeApprovalItem()     ──→ UnifiedWorkItem
│   requests           │
│ project_tasks (JOIN) │
│ projects (JOIN)      │
└──────────────────────┘

┌──────────────────────┐
│ Future: risk_items   │──→ normalizeRiskItem()         ──→ UnifiedWorkItem
└──────────────────────┘

┌──────────────────────┐
│ Future: module_tasks │──→ normalizeModuleItem()       ──→ UnifiedWorkItem
└──────────────────────┘
```

### Engine Scope Parameter

The engine accepts a `scope` parameter that determines WHAT items to return:

| Scope | Meaning | Who Uses It |
|-------|---------|-------------|
| `user` | Items assigned to `user.id` | My Work, Dashboard Widget, Mobile |
| `team` | Items assigned to any member of user's department | My Team Work |
| `department` | Items owned by a specific department | Department Work view |
| `company` | All active items in the company | Company Work (admin only) |
| `approver` | Items pending user's approval decision | Approval queue |
| `external` | Items assigned to an external user (restricted fields) | External Workspace |

The scope controls the WHERE clause in source queries. Everything else (normalization, sorting, filtering, pagination) is identical regardless of scope.

### Engine Contract

```typescript
/**
 * Work Queue Engine — Platform-level read-only aggregation service.
 *
 * This engine NEVER:
 *   - Owns data (no work_queue table)
 *   - Duplicates source tables
 *   - Executes mutations
 *   - Knows about UI rendering
 *   - Caches results (stateless per request)
 *
 * This engine ALWAYS:
 *   - Queries source tables directly (parallel execution)
 *   - Normalizes to UnifiedWorkItem (canonical read model)
 *   - Accepts scope + filters + sort + pagination
 *   - Returns the same type regardless of consumer
 */

// Primary entry point — all consumers call this
queryWorkItems(
  db: D1Database,
  context: WorkQueryContext,
  options: WorkQueryOptions
): Promise<WorkQueryResult>

// Lightweight counts — for badges and KPIs
queryWorkSummary(
  db: D1Database,
  context: WorkQueryContext
): Promise<WorkSummary>
```

### Engine Invariants (Architectural Laws)

These MUST NOT be violated by any future phase:

| # | Invariant | Rationale |
|---|-----------|-----------|
| 1 | The engine NEVER owns data | No `work_queue` table. Ever. Source tables are the single source of truth. |
| 2 | The engine NEVER duplicates `project_tasks` | Write amplification is unacceptable. |
| 3 | The engine NEVER executes mutations | Read-only. Actions navigate to domain services. |
| 4 | All consumers receive `UnifiedWorkItem[]` | One type. One contract. Zero per-consumer shapes. |
| 5 | New sources register via a provider interface | Plugin pattern. Adding a source NEVER modifies existing aggregation logic. |
| 6 | Scope determines visibility, not separate services | One engine, not N engines. |
| 7 | The engine has zero knowledge of UI | No HTML, no CSS classes, no component references. |
| 8 | The engine has zero knowledge of execution logic | No status transitions, no approval rules, no evidence validation. |
| 9 | Source queries execute in parallel | Performance invariant. Sequential is never acceptable. |
| 10 | Future modules inject items into existing tables | They do NOT create parallel queue tables. |
| 11 | ALL work displayed anywhere in MfgCal MUST be transformed into `UnifiedWorkItem` first | Consumers NEVER directly consume `project_tasks`, `rfqs`, `activity_approval_requests`, Project Module records, or External Workspace records for work display. The engine is the ONLY transformation boundary. |

### Consumer Pattern

Every consumer is a thin function that calls the engine with specific parameters:

```typescript
// My Work — thin consumer
export async function loadMyWork(db, user, options) {
  return queryWorkItems(db, { scope: 'user', user_id: user.id, company_id: user.company_id }, options);
}

// My Team Work — thin consumer
export async function loadTeamWork(db, user, options) {
  return queryWorkItems(db, { scope: 'team', user_id: user.id, department_id: user.department_id, company_id: user.company_id }, options);
}

// Dashboard Widget — thin consumer
export async function loadDashboardWork(db, user) {
  return queryWorkItems(db, { scope: 'user', user_id: user.id, company_id: user.company_id }, { per_page: 5, sort: 'urgency' });
}

// Company-wide (admin) — thin consumer
export async function loadCompanyWork(db, user, options) {
  return queryWorkItems(db, { scope: 'company', company_id: user.company_id }, options);
}
```

### Why Not Keep `my-work-service.ts` as the Engine?

The name `my-work-service` implies a single consumer ("my" work). This creates a naming problem when a department head wants "team work" — do they call `my-work-service` with different parameters? The name misleads.

`work-queue-engine.ts` is consumer-agnostic. It answers "give me work items matching these criteria" without implying WHO is asking or WHY.

The thin consumers (`loadMyWork`, `loadTeamWork`, etc.) can live in the same file or in separate files — but the ENGINE is the reusable core.

### Provider Interface (Source Registration)

New work sources register with the engine through a provider interface. Adding a source NEVER requires modifying the engine's core aggregation logic.

**Provider contract:**

```typescript
/**
 * A WorkSourceProvider supplies items from one data source.
 * Any module that produces actionable work implements this interface
 * and registers with the engine.
 */
export interface WorkSourceProvider {
  /** Unique source identifier (e.g., 'rfq', 'project_activity', 'approval', 'risk') */
  readonly source: WorkItemSource;

  /** Display label for UI grouping (e.g., "RFQ Items", "Project Activities") */
  readonly label: string;

  /**
   * Load raw items matching the given context (scope + company + user/dept).
   * The provider is responsible for its own SQL queries and scope handling.
   * Returns normalized UnifiedWorkItem[] — transformation happens HERE.
   */
  loadItems(db: D1Database, context: WorkQueryContext): Promise<UnifiedWorkItem[]>;

  /**
   * Return counts for summary badges.
   * Must be lightweight (COUNT queries only, no row data).
   */
  loadCounts(db: D1Database, context: WorkQueryContext): Promise<WorkSourceCounts>;
}

export interface WorkSourceCounts {
  total: number;
  overdue: number;
  due_today: number;
  blocked: number;
}
```

**Engine registration:**

```typescript
// Built-in providers (registered at module load)
const providers: WorkSourceProvider[] = [
  rfqProvider,           // src/lib/work-queue-engine/providers/rfq.ts
  activityProvider,      // src/lib/work-queue-engine/providers/activity.ts
  approvalProvider,      // src/lib/work-queue-engine/providers/approval.ts
];

// Future: risk provider registered by the Risk Engine module
// Future: external task provider registered by External Workspace module
// Adding a provider NEVER touches the core engine logic.

export function registerProvider(provider: WorkSourceProvider): void {
  providers.push(provider);
}
```

**How the engine uses providers:**

```typescript
async function queryWorkItems(db, context, options): Promise<WorkQueryResult> {
  // 1. Determine active providers (based on options.source filter)
  const active = options.source === 'all'
    ? providers
    : providers.filter(p => p.source === options.source);

  // 2. Execute ALL providers in parallel
  const results = await Promise.all(
    active.map(p => p.loadItems(db, context))
  );

  // 3. Merge, filter, sort, paginate (engine core — never changes)
  const merged = results.flat();
  // ... filter, sort, paginate ...
}
```

**Rules:**
1. Each provider owns its own queries and normalization — the engine never looks inside.
2. Adding a provider = creating a new file that implements `WorkSourceProvider`. Zero modifications to engine core.
3. Providers execute independently. One provider failing does NOT block others (graceful degradation with error logging).
4. The `WorkItemSource` type union is the ONLY engine-level change when adding a source (type safety for the discriminator).
5. Providers are stateless. They receive `db` + `context` per call and return items. No instance state.

---

## 1. Current Architecture Review

### 1.1 Existing Work Queue Infrastructure

#### `src/lib/work-queue.ts` — RFQ-Only Work Queue

| Aspect | Current State |
|--------|--------------|
| Scope | RFQ items ONLY |
| Data sources | `rfqs`, `rfq_department_tasks`, `workflow_instances` |
| Query strategy | Role-based routing (admin, sequential, parallel review) |
| Output type | `QueueItem` (RFQ-specific: rfq_number, part_name, customer_name) |
| Sorting | SLA urgency → Priority → Value → Age |
| Performance | LIMIT 100, single query per role path |

#### `src/components/WorkQueue.astro` — Dashboard Widget

| Aspect | Current State |
|--------|--------------|
| Displays | Top 5 RFQ items with priority, due status, quick action |
| Link | Points to `/workspace/queue/` for full list |
| Data | Receives pre-loaded `QueueItem[]` from page |

#### `/workspace/queue/index.astro` — Full Queue Page

| Aspect | Current State |
|--------|--------------|
| Layout | Desktop table + mobile cards |
| Columns | Priority, RFQ, Customer, Current Task, Age, Due Status, Action |
| Filtering | None (shows all items for user's role) |
| Pagination | Client-side via `data-paginated-table` |
| Refresh | Auto-refresh timer (60s), JSON endpoint at `/api/queue` |

#### `/workspace/api/queue.ts` — Queue API

| Aspect | Current State |
|--------|--------------|
| Method | GET only |
| Response | `{ items: QueueItem[], overdueCount, deptLabel, totalCount }` |
| Auth | Session-based, company-scoped |

### 1.2 Project Activity Infrastructure (Phase 9)

| Table/Service | Relevance to My Work |
|---------------|---------------------|
| `project_tasks` | Source for "My Activities" — activities assigned to user |
| `activity_approval_requests` | Source for "My Approvals" — pending approval decisions |
| `activity_evidence_requirements` | Context for activity items (evidence completion status) |
| `activity-execution-service.ts` | Status transition engine (not consumed, but triggered by actions from My Work) |
| `activity-approval-service.ts` | `listPendingApprovals()` already exists with the exact query pattern needed |
| `activity-evidence-service.ts` | `getEvidenceStatusBatch()` for evidence indicators |

### 1.3 Indexes Already Available

| Index | Table | Query Pattern |
|-------|-------|---------------|
| `idx_approval_requests_approver_status` | `activity_approval_requests` | WHERE approver_user_id = ? AND status = 'pending' |
| `idx_approval_requests_dept_status` | `activity_approval_requests` | WHERE approver_department_id = ? AND status = 'pending' |
| `idx_approval_requests_company_status` | `activity_approval_requests` | WHERE company_id = ? AND status = 'pending' |
| `idx_evidence_requirements_task` | `activity_evidence_requirements` | WHERE task_id = ? |
| `idx_evidence_requirements_project_status` | `activity_evidence_requirements` | WHERE project_id = ? AND is_required = ? AND is_satisfied = ? |

### 1.4 What Must Remain Unchanged

| Invariant | Reason |
|-----------|--------|
| `work-queue.ts` file | Still used by legacy dashboard widget and RFQ-specific pages |
| `QueueItem` type | RFQ queue consumers depend on it |
| `/workspace/queue/` page | May still be linked from RFQ-specific flows |
| `loadWorkQueue()` function | Called by dashboard and queue page |
| Phase 9 services and tables | FROZEN — no modifications |
| RBAC permission model | Security architecture |
| Company-scoped queries | Tenant isolation invariant |

---

## 2. Gap Analysis

### 2.1 Already Exists (Reuse Without Modification)

| Capability | Location | Notes |
|------------|----------|-------|
| RFQ work queue logic | `work-queue.ts` | `loadWorkQueue()` returns RFQ items |
| SLA computation | `work-queue.ts` | `computeSla()` reusable for any date-based urgency |
| Pending approvals query | `activity-approval-service.ts` | `listPendingApprovals()` with pagination |
| Evidence status batch | `activity-evidence-service.ts` | `getEvidenceStatusBatch()` for indicators |
| Activity status transitions | `activity-execution-service.ts` | Phase 9 complete |
| Template steps resolution | `workflow/template-service.ts` | `getTemplateSteps()` |
| RBAC resolution | `rbac.ts` | `resolveAccessType()`, `hasPermission()` |
| Department display labels | `work-queue.ts` | `getDepartmentDisplayLabel()` |

### 2.2 Needs New Service

| What | File | Purpose |
|------|------|---------|
| Work Queue Engine | `src/lib/work-queue-engine.ts` | Generic, scope-aware aggregation of all actionable work |
| My Work Consumer | `src/lib/my-work.ts` | Thin wrapper calling engine with `scope=user` |

### 2.3 Needs New API

| Endpoint | Purpose |
|----------|---------|
| `GET /api/my-work` | Paginated, filterable, sortable unified work items |
| `GET /api/my-work/summary` | Counts by category for dashboard badges |

### 2.4 Needs New Page

| Page | Purpose |
|------|---------|
| `/workspace/my-work/index.astro` | Full unified My Work page (replaces queue as primary post-login screen) |

### 2.5 Needs New Component

| Component | Purpose |
|-----------|---------|
| `MyWorkWidget.astro` | Dashboard widget (top-5 across all sources, replaces WorkQueue.astro on dashboard) |

### 2.6 Needs New Types

| Type | Location | Purpose |
|------|----------|---------|
| `UnifiedWorkItem` | `work-queue-engine.ts` | Platform's canonical read model for all work items |
| `WorkItemSource` | `work-queue-engine.ts` | Discriminator: `'rfq'` | `'project_activity'` | `'approval'` |
| `WorkQueryContext` | `work-queue-engine.ts` | Scope + identity for query (who is asking, what scope) |
| `WorkQueryOptions` | `work-queue-engine.ts` | Filters, sort, pagination |
| `WorkQueryResult` | `work-queue-engine.ts` | Items + pagination + summary |
| `WorkSummary` | `work-queue-engine.ts` | Counts per category for badges |

### 2.7 Needs New Index (Database)

| Index | Table | Purpose |
|-------|-------|---------|
| `idx_project_tasks_user_status` | `project_tasks` | WHERE assigned_user_id = ? AND status IN (...) |
| `idx_project_tasks_dept_status` | `project_tasks` | WHERE assigned_department_id = ? AND status IN (...) |
| `idx_project_tasks_company_due` | `project_tasks` | WHERE company_id = ? AND planned_finish <= ? (overdue/due-today) |

### 2.8 Does NOT Need

| What | Why Not |
|------|---------|
| Materialized work queue table | Direct queries sufficient at target scale (see Q1) |
| Modification to Phase 9 services | Frozen — consumed read-only |
| Modification to `work-queue.ts` | Preserved for backward compatibility |
| New execution logic | My Work is read-only aggregation |
| WebSocket/real-time push | SSR page with auto-refresh is sufficient for v1 |



---

## 3. Database Impact

### 3.1 Design Principle: No New Tables

Phase 10 does NOT create new tables. My Work is a read-only aggregation layer over existing data. The only database changes are performance indexes.

### 3.2 New Indexes (Migration 103)

```sql
-- Migration 103: Phase 10 — Unified My Work Performance Indexes
-- All indexes are additive. No table modifications.

-- ─── project_tasks: User assignment + active status lookup ────────────────────
-- Powers: "My Activities" query — tasks assigned to me that need action
CREATE INDEX IF NOT EXISTS idx_project_tasks_assigned_user_active
  ON project_tasks(company_id, assigned_user_id, status)
  WHERE status IN ('not_started', 'in_progress', 'submitted', 'blocked');

-- ─── project_tasks: Department assignment + active status lookup ──────────────
-- Powers: "Department Activities" query for department heads
CREATE INDEX IF NOT EXISTS idx_project_tasks_assigned_dept_active
  ON project_tasks(company_id, assigned_department_id, status)
  WHERE status IN ('not_started', 'in_progress', 'submitted', 'blocked');

-- ─── project_tasks: Due date lookup for overdue/due-today calculation ─────────
-- Powers: "Overdue" and "Due Today" badges across all users
CREATE INDEX IF NOT EXISTS idx_project_tasks_company_planned_finish
  ON project_tasks(company_id, planned_finish)
  WHERE status IN ('not_started', 'in_progress', 'submitted');

-- ─── project_tasks: Priority + status for sorting ─────────────────────────────
-- Powers: Priority-based sorting within My Work
CREATE INDEX IF NOT EXISTS idx_project_tasks_priority_status
  ON project_tasks(company_id, priority, status);
```

**Note on partial indexes:** SQLite supports partial indexes (`WHERE` clause on `CREATE INDEX`). These dramatically reduce index size since completed/skipped/archived tasks (majority of data over time) are excluded.

### 3.3 Why No Materialized Work Queue Table

| Factor | Assessment |
|--------|-----------|
| Write amplification | Every status change on `project_tasks`, `rfqs`, or `activity_approval_requests` would require updating the materialized table. At scale, this doubles write operations. |
| Consistency risk | Stale data if materialization trigger fails or is delayed. |
| D1 limitations | No triggers, no background workers for materialization. Would require application-level sync. |
| Query performance | Direct indexed queries on source tables return in <10ms for 100K rows (D1 benchmark). |
| Complexity | Adds a cache invalidation problem where none exists today. |
| Future upgrade path | If query latency exceeds 200ms, a materialized approach can be added as a transparent optimization behind the same service interface. Zero API/UI changes needed. |

### 3.4 Existing Indexes Leveraged (No Changes)

| Index | Table | Created In |
|-------|-------|------------|
| `idx_approval_requests_approver_status` | `activity_approval_requests` | Migration 102 |
| `idx_approval_requests_dept_status` | `activity_approval_requests` | Migration 102 |
| `idx_rfqs_company_status` | `rfqs` | Migration 030 |
| `idx_dept_tasks_assigned_status` | `rfq_department_tasks` | Existing |

### 3.5 Data Volume Projections

| Table | Expected Volume (Year 1) | Expected Volume (Year 3) | Active Items (queried) |
|-------|--------------------------|--------------------------|----------------------|
| `project_tasks` | 50,000 | 200,000+ | ~5,000 (active statuses only) |
| `activity_approval_requests` | 10,000 | 50,000+ | ~200 (pending only) |
| `rfqs` | 5,000 | 20,000+ | ~500 (active pipeline) |
| `rfq_department_tasks` | 15,000 | 60,000+ | ~1,000 (assigned/in_progress) |

**Key insight:** Partial indexes on active statuses mean the actual index size is 2-5% of total table size. This keeps index scans fast regardless of historical data growth.

### 3.6 Schema Diagram — Data Sources for My Work

```
┌─────────────────────────────────────────────────────────────────────┐
│                    MY WORK SERVICE (Read-Only)                        │
│                                                                      │
│  ┌───────────────────┐  ┌───────────────────┐  ┌─────────────────┐ │
│  │  RFQ Work Items   │  │ Project Activities │  │ Pending Approvals│ │
│  └────────┬──────────┘  └────────┬──────────┘  └────────┬────────┘ │
└───────────┼──────────────────────┼──────────────────────┼──────────┘
            │                      │                      │
            ▼                      ▼                      ▼
┌───────────────────┐  ┌───────────────────┐  ┌───────────────────────┐
│ rfqs              │  │ project_tasks     │  │ activity_approval_    │
│ rfq_department_   │  │ projects          │  │   requests            │
│   tasks           │  │                   │  │ project_tasks (JOIN)  │
│ workflow_instances│  │                   │  │ projects (JOIN)       │
│ customers         │  │                   │  │                       │
└───────────────────┘  └───────────────────┘  └───────────────────────┘
```



---

## 4. API Design

### 4.1 New API: `GET /api/my-work`

**File:** `src/pages/workspace/api/my-work.ts`

**Purpose:** Unified, paginated, filterable endpoint for all work items.

#### Request

```
GET /workspace/api/my-work?source=all&status=active&sort=urgency&page=1&per_page=25
```

#### Query Parameters

| Parameter | Type | Default | Description |
|-----------|------|---------|-------------|
| `source` | string | `'all'` | Filter by source: `all`, `rfq`, `project_activity`, `approval` |
| `status` | string | `'active'` | Filter group: `active` (actionable), `overdue`, `due_today`, `due_this_week`, `blocked`, `waiting`, `submitted` |
| `priority` | string | (none) | Filter by priority: `critical`, `high`, `medium`, `low` |
| `project_id` | string | (none) | Filter to specific project |
| `department_id` | string | (none) | Filter to specific department |
| `search` | string | (none) | Free-text search across item names, codes, numbers |
| `sort` | string | `'urgency'` | Sort strategy: `urgency`, `due_date`, `priority`, `age`, `project` |
| `sort_dir` | string | `'asc'` | Sort direction: `asc`, `desc` |
| `page` | number | `1` | Page number (1-indexed) |
| `per_page` | number | `25` | Items per page (max 100) |

#### Response (200 OK)

```json
{
  "items": [
    {
      "id": "work_rfq_abc123",
      "source": "rfq",
      "source_id": "abc123",
      "title": "RFQ-2026-00451",
      "subtitle": "Press Bracket Assembly",
      "description": "Start Product Development Review",
      "project_name": null,
      "project_number": null,
      "project_id": null,
      "customer_name": "Tata Motors",
      "department": "Product Development",
      "priority": "high",
      "status": "reviewing",
      "status_label": "Awaiting Review",
      "due_date": "2026-08-10",
      "remaining_days": 3,
      "sla": "At Risk",
      "age_days": 4,
      "requires_action": true,
      "action_label": "Start Review",
      "action_href": "/workspace/rfqs/abc123/",
      "indicators": {
        "has_attachments": true,
        "has_comments": false,
        "evidence_status": null,
        "approval_status": null
      },
      "metadata": {
        "rfq_number": "RFQ-2026-00451",
        "estimated_value": 850000,
        "currency_code": "INR"
      }
    },
    {
      "id": "work_activity_def456",
      "source": "project_activity",
      "source_id": "def456",
      "title": "Tool Design Review",
      "subtitle": "PRJ-2026-00125 · Progressive Tool Development",
      "description": "Complete design review and upload CAD files",
      "project_name": "Progressive Tool Development",
      "project_number": "PRJ-2026-00125",
      "project_id": "proj789",
      "customer_name": "Mahindra Auto",
      "department": "Tool Engineering",
      "priority": "critical",
      "status": "in_progress",
      "status_label": "In Progress",
      "due_date": "2026-08-08",
      "remaining_days": 1,
      "sla": "Due Tomorrow",
      "age_days": 7,
      "requires_action": true,
      "action_label": "Continue",
      "action_href": "/workspace/projects/proj789/#activity-def456",
      "indicators": {
        "has_attachments": false,
        "has_comments": true,
        "evidence_status": "incomplete",
        "approval_status": null
      },
      "metadata": {
        "task_code": "TASK-003",
        "progress_percentage": 60,
        "evidence_progress": "1/3"
      }
    },
    {
      "id": "work_approval_ghi012",
      "source": "approval",
      "source_id": "ghi012",
      "title": "Approve: First Article Inspection",
      "subtitle": "PRJ-2026-00098 · Sheet Metal Fabrication",
      "description": "Submitted by Amit Sharma · Quality check required",
      "project_name": "Sheet Metal Fabrication",
      "project_number": "PRJ-2026-00098",
      "project_id": "proj456",
      "customer_name": "Bajaj Auto",
      "department": "Quality",
      "priority": "high",
      "status": "pending",
      "status_label": "Awaiting Your Approval",
      "due_date": null,
      "remaining_days": null,
      "sla": "On Track",
      "age_days": 2,
      "requires_action": true,
      "action_label": "Review & Approve",
      "action_href": "/workspace/projects/proj456/#activity-task789",
      "indicators": {
        "has_attachments": true,
        "has_comments": false,
        "evidence_status": "complete",
        "approval_status": "pending"
      },
      "metadata": {
        "requested_by": "Amit Sharma",
        "requested_at": "2026-08-05T14:30:00Z",
        "task_code": "TASK-008"
      }
    }
  ],
  "pagination": {
    "page": 1,
    "per_page": 25,
    "total_items": 47,
    "total_pages": 2
  },
  "summary": {
    "total": 47,
    "by_source": {
      "rfq": 12,
      "project_activity": 28,
      "approval": 7
    },
    "overdue": 5,
    "due_today": 3,
    "blocked": 2
  }
}
```

#### Error Responses

| Status | Condition |
|--------|-----------|
| 401 | Not authenticated |
| 403 | No company_id (not part of a workspace) |
| 400 | Invalid filter/sort parameters |

### 4.2 New API: `GET /api/my-work/summary`

**File:** `src/pages/workspace/api/my-work.ts` (same file, different path match)

**Purpose:** Lightweight counts for dashboard badges and navigation indicators.

#### Request

```
GET /workspace/api/my-work/summary
```

#### Response (200 OK)

```json
{
  "total": 47,
  "overdue": 5,
  "due_today": 3,
  "due_this_week": 8,
  "blocked": 2,
  "pending_approvals": 7,
  "rfq_items": 12,
  "project_activities": 28,
  "submitted_awaiting": 4
}
```

**Use cases:**
- Sidebar badge: shows `total` count
- Dashboard KPI cards: show individual counts
- Header notification dot: shows `overdue` count > 0

### 4.3 Preserved API: `GET /api/queue`

**No changes.** The existing `/workspace/api/queue` endpoint continues to return RFQ-only items for backward compatibility. It is NOT deprecated — it serves the legacy queue page and the `WorkQueue.astro` component until they are replaced.

### 4.4 API Design Principles

| Principle | Implementation |
|-----------|---------------|
| Single endpoint | One URL serves all work types. Source discrimination via `source` parameter. |
| Predictable pagination | Standard `page`/`per_page` with `total_items`/`total_pages` in response. |
| Stable IDs | Work item IDs are prefixed with source type: `work_rfq_*`, `work_activity_*`, `work_approval_*`. Ensures global uniqueness without collisions. |
| Action-oriented | Every item includes `action_label` and `action_href` — the UI never needs to compute navigation logic. |
| Progressive loading | First load returns summary + page 1. Client can request additional pages without reloading summary. |
| Cache headers | `no-store, no-cache` — work queue must always be fresh. |



---

## 5. Service Design

### 5.1 Platform Service: `work-queue-engine.ts`

**Location:** `src/lib/work-queue-engine.ts`

**Note:** This is a PLATFORM-LEVEL engine. It lives at `src/lib/` (not inside any domain directory). It aggregates across ALL domains. No domain imports the engine — consumers import it.

**This file contains:**
- The engine core (`queryWorkItems`, `queryWorkSummary`)
- The canonical type (`UnifiedWorkItem`)
- Source adapters (`loadRfqSource`, `loadActivitySource`, `loadApprovalSource`)
- Normalization functions (`normalizeRfqItem`, `normalizeActivityItem`, `normalizeApprovalItem`)
- Sorting algorithms (`sortByUrgency`, `sortByDueDate`, etc.)
- Filtering logic
- Pagination logic

**Responsibilities:**
- Accept a `WorkQueryContext` (scope, user, company, department)
- Accept `WorkQueryOptions` (filters, sort, pagination)
- Execute source queries in parallel based on scope
- Normalize all results into `UnifiedWorkItem[]`
- Apply filters, sort, paginate
- Return `WorkQueryResult`

**Does NOT:**
- Execute any mutations (status changes, approvals, assignments)
- Cache or materialize data
- Know about any specific consumer (My Work page, dashboard, mobile app)
- Know about UI (no HTML, no CSS, no component references)
- Know about business rules (approval logic, evidence validation, dependency enforcement)

### 5.2 Consumer: `my-work.ts` (Thin Wrapper)

**Location:** `src/lib/my-work.ts`

**This file contains consumer-specific functions that call the engine:**

```typescript
import { queryWorkItems, queryWorkSummary, type WorkQueryContext, type WorkQueryOptions, type WorkQueryResult, type WorkSummary } from './work-queue-engine';

/**
 * Load current user's actionable work items.
 * Thin consumer — delegates entirely to the Work Queue Engine.
 */
export async function loadMyWork(
  db: D1Database,
  user: { id: string; company_id: string; department_id?: string | null },
  options?: Partial<WorkQueryOptions>
): Promise<WorkQueryResult> {
  const context: WorkQueryContext = {
    scope: 'user',
    user_id: user.id,
    company_id: user.company_id,
    department_id: user.department_id || undefined,
  };
  return queryWorkItems(db, context, options || {});
}

/**
 * Get summary counts for the current user's work (badges, KPIs).
 */
export async function getMyWorkSummary(
  db: D1Database,
  user: { id: string; company_id: string; department_id?: string | null }
): Promise<WorkSummary> {
  const context: WorkQueryContext = {
    scope: 'user',
    user_id: user.id,
    company_id: user.company_id,
    department_id: user.department_id || undefined,
  };
  return queryWorkSummary(db, context);
}

/**
 * Load top-N items for the dashboard widget.
 */
export async function loadMyWorkTop(
  db: D1Database,
  user: { id: string; company_id: string; department_id?: string | null },
  limit: number = 5
): Promise<WorkQueryResult> {
  const context: WorkQueryContext = {
    scope: 'user',
    user_id: user.id,
    company_id: user.company_id,
  };
  return queryWorkItems(db, context, { per_page: limit, sort: 'urgency' });
}
```

### 5.3 Engine Type Definitions

```typescript
// ─── Scope ────────────────────────────────────────────────────────────────────

export type WorkScope = 'user' | 'team' | 'department' | 'company' | 'approver' | 'external';

// ─── Query Context (WHO is asking) ───────────────────────────────────────────

export interface WorkQueryContext {
  /** What scope of items to return */
  scope: WorkScope;
  /** Company isolation (always required) */
  company_id: string;
  /** User ID (required for scope=user, scope=approver, scope=external) */
  user_id?: string;
  /** Department ID (required for scope=team, scope=department) */
  department_id?: string;
  /** Access type for RFQ routing (resolved from user) */
  access_type?: string;
}

// ─── Source Discriminator ─────────────────────────────────────────────────────

export type WorkItemSource = 'rfq' | 'project_activity' | 'approval';
// Future additions: | 'risk' | 'module' | 'external_task'

// ─── Canonical Read Model ─────────────────────────────────────────────────────

export interface UnifiedWorkItem {
  /** Globally unique: work_rfq_{id}, work_activity_{id}, work_approval_{id} */
  id: string;
  /** Source type for filtering and display logic */
  source: WorkItemSource;
  /** Original entity ID (rfq.id, project_tasks.id, approval_request.id) */
  source_id: string;
  /** Primary display text (RFQ number, task name, or "Approve: {task_name}") */
  title: string;
  /** Secondary text (part name, project name + number, submitted by) */
  subtitle: string;
  /** Action description (what the user should do) */
  description: string;
  /** Project context (null for standalone RFQs) */
  project_name: string | null;
  project_number: string | null;
  project_id: string | null;
  /** Customer name (from RFQ or project's source RFQ) */
  customer_name: string | null;
  /** Department responsible */
  department: string | null;
  /** Priority level */
  priority: 'critical' | 'high' | 'medium' | 'low';
  /** Raw status from source table */
  status: string;
  /** Human-readable status for display */
  status_label: string;
  /** Target/due date (planned_finish for activities, quote_submission_due_date for RFQs) */
  due_date: string | null;
  /** Days remaining until due (negative = overdue) */
  remaining_days: number | null;
  /** SLA badge (reuses existing SlaBadge type) */
  sla: SlaBadge;
  /** Days since item entered current state */
  age_days: number;
  /** Whether user needs to take action (vs waiting on others) */
  requires_action: boolean;
  /** Button text for primary action */
  action_label: string;
  /** Navigation URL for primary action */
  action_href: string;
  /** Visual indicators */
  indicators: WorkItemIndicators;
  /** Source-specific metadata (for display in expanded view) */
  metadata: Record<string, any>;
}

export interface WorkItemIndicators {
  has_attachments: boolean;
  has_comments: boolean;
  /** null = N/A, 'complete' | 'incomplete' for activities with evidence */
  evidence_status: 'complete' | 'incomplete' | null;
  /** null = N/A, 'pending' | 'approved' | 'rejected' for activities with approval */
  approval_status: 'pending' | 'approved' | 'rejected' | null;
}

// ─── Query Options (WHAT to return) ──────────────────────────────────────────

export interface WorkQueryOptions {
  source?: WorkItemSource | 'all';
  status?: WorkStatusFilter;
  priority?: string;
  project_id?: string;
  department_id?: string;
  search?: string;
  sort?: WorkSortField;
  sort_dir?: 'asc' | 'desc';
  page?: number;
  per_page?: number;
}

export type WorkStatusFilter =
  | 'active'       // not_started + in_progress + assigned (all actionable)
  | 'overdue'      // planned_finish < today
  | 'due_today'    // planned_finish = today
  | 'due_this_week'// planned_finish within 7 days
  | 'blocked'      // status = blocked
  | 'waiting'      // submitted/waiting_customer
  | 'submitted'    // status = submitted (awaiting approval)
  | 'all';         // no status filter

export type WorkSortField =
  | 'urgency'      // composite: SLA weight + priority + age
  | 'due_date'     // planned_finish ASC (nulls last)
  | 'priority'     // critical > high > medium > low
  | 'age'          // oldest first
  | 'project';     // group by project name

// ─── Output Types ─────────────────────────────────────────────────────────────

export interface WorkQueryResult {
  items: UnifiedWorkItem[];
  pagination: {
    page: number;
    per_page: number;
    total_items: number;
    total_pages: number;
  };
  summary: WorkSummary;
}

export interface WorkSummary {
  total: number;
  overdue: number;
  due_today: number;
  due_this_week: number;
  blocked: number;
  pending_approvals: number;
  rfq_items: number;
  project_activities: number;
  submitted_awaiting: number;
}
```

### 5.4 Engine Internal Architecture

```
queryWorkItems(db, context, options)
    │
    ├── 1. Validate context (scope, company_id, required IDs)
    │
    ├── 2. Determine which sources to query (based on options.source + scope)
    │
    ├── 3. Build scope-aware WHERE clause per source:
    │       scope=user     → WHERE assigned_user_id = ?
    │       scope=team     → WHERE assigned_department_id = ? (user's dept)
    │       scope=department → WHERE assigned_department_id = ? (specific dept)
    │       scope=company  → WHERE company_id = ? (no user filter)
    │       scope=approver → WHERE approver_user_id = ? OR approver_department_id = ?
    │       scope=external → WHERE assigned_user_id = ? (restricted fields)
    │
    ├── 4. Execute source queries IN PARALLEL:
    │       ├── loadRfqSource(db, context)           → raw rows
    │       ├── loadActivitySource(db, context)      → raw rows
    │       └── loadApprovalSource(db, context)      → raw rows
    │
    ├── 5. Normalize each source → UnifiedWorkItem[]:
    │       ├── normalizeRfqItem(row)        → UnifiedWorkItem
    │       ├── normalizeActivityItem(row)   → UnifiedWorkItem
    │       └── normalizeApprovalItem(row)   → UnifiedWorkItem
    │
    ├── 6. Enrich (evidence status batch query for activities)
    │
    ├── 7. Merge all items into single array
    │
    ├── 8. Apply filters (source, status, priority, project, dept, search)
    │
    ├── 9. Apply sort (urgency/due_date/priority/age/project)
    │
    ├── 10. Compute summary counts (from full filtered set, pre-pagination)
    │
    ├── 11. Paginate (slice for current page)
    │
    └── 12. Return { items, pagination, summary }
```

### 5.5 Source Adapters (Internal to Engine)

#### `loadRfqSource(db, context)` — RFQ Queue Items

For `scope=user`: Delegates to the existing `loadWorkQueue()` from `work-queue.ts`, then normalizes via `normalizeRfqItem()`.

For `scope=team`/`scope=department`/`scope=company`: Queries RFQs matching the scope's department or shows all active RFQs.

```typescript
// Normalization: QueueItem → UnifiedWorkItem
function normalizeRfqItem(item: QueueItem): UnifiedWorkItem {
  return {
    id: `work_rfq_${item.id}`,
    source: 'rfq',
    source_id: item.id,
    title: item.rfq_number,
    subtitle: item.part_name || item.project_name || '',
    description: item.action_required,
    project_name: item.project_name,
    project_number: null,
    project_id: null,
    customer_name: item.customer_name,
    department: null,
    priority: item.priority as any,
    status: item.status,
    status_label: item.action_required,
    due_date: item.target_date,
    remaining_days: item.remaining_days,
    sla: item.sla,
    age_days: item.days_in_department,
    requires_action: true,
    action_label: 'Open',
    action_href: `/workspace/rfqs/${item.id}/`,
    indicators: {
      has_attachments: item.has_attachments,
      has_comments: item.has_unread_comments,
      evidence_status: null,
      approval_status: null,
    },
    metadata: {
      rfq_number: item.rfq_number,
      estimated_value: item.estimated_value,
      currency_code: item.currency_code,
    },
  };
}
```

#### `loadActivitySource(db, context)` — Project Activity Items

Queries `project_tasks` with scope-aware WHERE clause:

```sql
-- Scope-aware WHERE clause:
--   scope=user:       AND pt.assigned_user_id = ?
--   scope=team:       AND pt.assigned_department_id = ?
--   scope=department: AND pt.assigned_department_id = ?
--   scope=company:    (no user/dept filter — all active)
--   scope=external:   AND pt.assigned_user_id = ?
SELECT pt.id, pt.task_code, pt.task_name, pt.description, pt.status,
       pt.priority, pt.planned_start, pt.planned_finish,
       pt.actual_start, pt.progress_percentage,
       pt.assigned_department_id, pt.requires_approval,
       p.id as project_id, p.project_name, p.project_number,
       p.customer_id
FROM project_tasks pt
JOIN projects p ON p.id = pt.project_id
WHERE pt.company_id = ?
  AND pt.assigned_user_id = ?  -- varies by scope
  AND pt.status IN ('not_started', 'in_progress', 'submitted', 'blocked')
ORDER BY pt.planned_finish ASC
LIMIT 200
```

Each row is mapped to a `UnifiedWorkItem` with:
- `source: 'project_activity'`
- `due_date` from `planned_finish`
- `sla` computed via existing `computeSla()` from `work-queue.ts`
- `action_href` pointing to project detail with activity anchor
- `evidence_status` populated via batch query against `activity_evidence_requirements`

#### `loadApprovalSource(db, context)` — Pending Approval Items

Queries `activity_approval_requests` with scope-aware WHERE clause:

```sql
-- Scope-aware WHERE clause:
--   scope=user/approver: AND (aar.approver_user_id = ? OR aar.approver_department_id = ?)
--   scope=team:          AND aar.approver_department_id = ?
--   scope=department:    AND aar.approver_department_id = ?
--   scope=company:       (no filter — all pending approvals)
--   scope=external:      EXCLUDED (external users cannot approve)
SELECT aar.id as approval_id, aar.task_id, aar.requested_by, aar.requested_at,
       aar.approver_user_id, aar.approver_department_id,
       pt.task_name, pt.task_code, pt.priority, pt.planned_finish,
       p.id as project_id, p.project_name, p.project_number,
       u.name as requested_by_name
FROM activity_approval_requests aar
JOIN project_tasks pt ON pt.id = aar.task_id
JOIN projects p ON p.id = aar.project_id
LEFT JOIN team_members u ON u.id = aar.requested_by
WHERE aar.company_id = ?
  AND aar.status = 'pending'
  AND (aar.approver_user_id = ? OR aar.approver_department_id = ?)
ORDER BY aar.requested_at ASC
LIMIT 100
```

Each row is mapped to a `UnifiedWorkItem` with:
- `source: 'approval'`
- `title: 'Approve: {task_name}'`
- `action_label: 'Review & Approve'`
- `due_date: null` (approvals don't have explicit due dates in v1)
- `age_days` computed from `requested_at`
- `indicators.approval_status: 'pending'`
- `indicators.evidence_status: 'complete'` (guaranteed — submission requires evidence)

### 5.6 Sorting Strategy

After merging all items, a unified sort is applied:

```typescript
const PRIORITY_WEIGHT: Record<string, number> = { critical: 4, high: 3, medium: 2, low: 1 };
const SLA_WEIGHT: Record<SlaBadge, number> = {
  'Critical': 7, 'Overdue': 6, 'Due Today': 5, 'Due Tomorrow': 4,
  'At Risk': 3, 'Blocked': 2, 'Waiting Customer': 1, 'Waiting Another Department': 1, 'On Track': 0,
};

function sortByUrgency(a: UnifiedWorkItem, b: UnifiedWorkItem): number {
  // 1. SLA weight (most urgent first)
  const slaD = (SLA_WEIGHT[b.sla] || 0) - (SLA_WEIGHT[a.sla] || 0);
  if (slaD !== 0) return slaD;
  // 2. Priority (highest first)
  const pD = (PRIORITY_WEIGHT[b.priority] || 0) - (PRIORITY_WEIGHT[a.priority] || 0);
  if (pD !== 0) return pD;
  // 3. Due date (earliest first, nulls last)
  if (a.due_date && b.due_date) {
    const dd = a.due_date.localeCompare(b.due_date);
    if (dd !== 0) return dd;
  }
  if (a.due_date && !b.due_date) return -1;
  if (!a.due_date && b.due_date) return 1;
  // 4. Age (oldest first)
  return b.age_days - a.age_days;
}
```

### 5.7 Interaction With Existing Services

| Existing Service | How the Engine Consumes It |
|------------------|--------------------------|
| `loadWorkQueue()` from `work-queue.ts` | Called for RFQ source (scope=user). Results normalized via `normalizeRfqItem()`. |
| `computeSla()` from `work-queue.ts` | Reused for SLA calculation on activity and approval items |
| `getEvidenceStatusBatch()` from `activity-evidence-service.ts` | Called with activity task IDs for evidence indicators |
| `resolveAccessType()` from `rbac.ts` | Used to determine user's role for RFQ queue routing |
| `getTemplateSteps()` from `workflow/template-service.ts` | Passed to `loadWorkQueue()` for efficient RFQ queue loading |

**Import direction:** `work-queue-engine.ts` → imports from existing services. No existing service imports from the engine. Consumers (`my-work.ts`) import from the engine only.



---

## 6. UI Design

### 6.1 Page: `/workspace/my-work/index.astro`

**This becomes the primary post-login landing page.**

#### Layout Structure

```
┌─────────────────────────────────────────────────────────────────────────────┐
│ HEADER                                                                       │
│ ┌─────────────────────────────────────────────────────────────────────────┐ │
│ │ My Work                                    [Search ____] [🔔 5 overdue] │ │
│ │ 47 items · Role: Product Development       [Refresh ↻] [Saved Views ▾] │ │
│ └─────────────────────────────────────────────────────────────────────────┘ │
├─────────────────────────────────────────────────────────────────────────────┤
│ SUMMARY STRIP                                                                │
│ ┌──────┐ ┌──────┐ ┌──────┐ ┌──────┐ ┌──────┐ ┌──────┐ ┌──────┐          │
│ │ All  │ │ Over │ │ Due  │ │ Due  │ │Block │ │ Wait │ │Appro │          │
│ │  47  │ │due 5 │ │Today │ │ Week │ │ed  2 │ │ing 4 │ │vals 7│          │
│ └──────┘ └──────┘ └──────┘ └──────┘ └──────┘ └──────┘ └──────┘          │
├─────────────────────────────────────────────────────────────────────────────┤
│ FILTER BAR                                                                   │
│ ┌─────────────────────────────────────────────────────────────────────────┐ │
│ │ Source: [All ▾]  Priority: [All ▾]  Project: [All ▾]  Dept: [All ▾]   │ │
│ │ Group by: [None ▾]         Sort: [Urgency ▾]  [↕ ASC]                  │ │
│ └─────────────────────────────────────────────────────────────────────────┘ │
├─────────────────────────────────────────────────────────────────────────────┤
│ WORK ITEMS TABLE (Desktop) / CARDS (Mobile)                                  │
│ ┌─────────────────────────────────────────────────────────────────────────┐ │
│ │ Pri │ Item          │ Project/RFQ   │ Source  │ Due     │ Age │ Action  │ │
│ │─────│───────────────│───────────────│─────────│─────────│─────│─────────│ │
│ │ 🔴  │ Tool Design   │ PRJ-2026-125  │ 🔧 Act  │ 🔴 2d ↑ │  7d │ [Open]  │ │
│ │ 🟠  │ RFQ-2026-451  │ —             │ 📋 RFQ  │ 🟡 Today│  4d │ [Review]│ │
│ │ 🟡  │ Approve: FAI  │ PRJ-2026-098  │ ✅ Appr │ —       │  2d │ [Decide]│ │
│ │ ...                                                                     │ │
│ └─────────────────────────────────────────────────────────────────────────┘ │
├─────────────────────────────────────────────────────────────────────────────┤
│ PAGINATION                                                                   │
│ ┌─────────────────────────────────────────────────────────────────────────┐ │
│ │ Showing 1-25 of 47 items          [← Prev] [1] [2] [Next →]            │ │
│ └─────────────────────────────────────────────────────────────────────────┘ │
└─────────────────────────────────────────────────────────────────────────────┘
```

### 6.2 Table Columns (Desktop)

| Column | Width | Content | Sortable |
|--------|-------|---------|----------|
| Priority | 60px | Color badge: 🔴 Critical, 🟠 High, 🟡 Medium, 🟢 Low | Yes |
| Item | flex | Title + subtitle (2-line cell) | No |
| Project / RFQ | 160px | Project number or RFQ number | Yes |
| Source | 70px | Icon: 📋 RFQ, 🔧 Activity, ✅ Approval | Yes (filter) |
| Department | 120px | Assigned department name | Yes |
| Due Status | 100px | SLA badge with color + remaining days | Yes |
| Age | 50px | Days in current state | Yes |
| Action | 90px | Primary action button | No |

### 6.3 Card Layout (Mobile < 1024px)

```
┌─────────────────────────────────────────────┐
│ 🔴 Critical  ·  🔧 Activity  ·  7d ago     │
│                                             │
│ Tool Design Review                          │
│ PRJ-2026-00125 · Progressive Tool Dev       │
│ Tool Engineering · Mahindra Auto            │
│                                             │
│ 📅 Due Tomorrow  ·  ⚠ Evidence: 1/3        │
│                                             │
│ [Open Activity →]                           │
└─────────────────────────────────────────────┘
```

### 6.4 Source Badges

| Source | Icon | Color | Label |
|--------|------|-------|-------|
| RFQ | 📋 | Blue | RFQ |
| Project Activity | 🔧 | Green | Activity |
| Pending Approval | ✅ | Amber | Approval |

### 6.5 Status Badges

| Status | Color | Label |
|--------|-------|-------|
| not_started | Gray | Not Started |
| in_progress | Blue | In Progress |
| submitted | Amber | Submitted |
| blocked | Purple | Blocked |
| assigned (RFQ dept task) | Blue | Assigned |
| pending (approval) | Amber | Pending Approval |

### 6.6 Summary Strip (Clickable Filter Chips)

Each chip in the summary strip is a clickable filter. Clicking sets the `status` filter and highlights the chip.

| Chip | Filter Applied | Count Source |
|------|---------------|--------------|
| All | `status=active` | `summary.total` |
| Overdue | `status=overdue` | `summary.overdue` |
| Due Today | `status=due_today` | `summary.due_today` |
| This Week | `status=due_this_week` | `summary.due_this_week` |
| Blocked | `status=blocked` | `summary.blocked` |
| Waiting | `status=waiting` | `summary.submitted_awaiting` |
| Approvals | `source=approval` | `summary.pending_approvals` |

### 6.7 Saved Views

Users can save filter + sort combinations as named views:

| Default Views (System) | Filters |
|------------------------|---------|
| All Work | source=all, status=active, sort=urgency |
| Overdue | source=all, status=overdue, sort=due_date |
| My Approvals | source=approval, sort=age desc |
| RFQ Queue | source=rfq, sort=urgency |
| Project Activities | source=project_activity, sort=due_date |

**Storage:** Saved views are stored in `localStorage` (client-side). No server-side persistence for v1.

**Future:** Server-side saved views (shared across devices) can be added without API changes — just add a `user_preferences` table.

### 6.8 Grouping

When "Group by" is selected, items are visually grouped with section headers:

| Group By | Section Header |
|----------|---------------|
| None | (flat list, default) |
| Source | "📋 RFQ Items (12)" / "🔧 Project Activities (28)" / "✅ Pending Approvals (7)" |
| Project | "PRJ-2026-00125 (8)" / "PRJ-2026-00098 (5)" / "RFQ Items (12)" |
| Priority | "🔴 Critical (3)" / "🟠 High (12)" / "🟡 Medium (25)" / "🟢 Low (7)" |
| Department | "Tool Engineering (8)" / "Quality (5)" / "Product Development (12)" |

### 6.9 Bulk Actions

When items are selected (via checkbox), a bulk action toolbar appears:

```
┌─────────────────────────────────────────────────────────────────┐
│ ☑ 3 selected   [Mark In Progress]  [Change Priority ▾]  [Clear]│
└─────────────────────────────────────────────────────────────────┘
```

| Bulk Action | Applies To | Effect |
|-------------|-----------|--------|
| Mark In Progress | Activities (not_started) | Calls `updateActivityStatus` per item |
| Change Priority | Activities, RFQs | Updates priority field |
| Clear Selection | All | Deselects all |

**Restrictions:**
- Approvals cannot be bulk-actioned (each requires individual decision + remarks)
- Status transitions that fail (dependency constraints, evidence checks) are reported per-item
- Maximum 10 items per bulk action (prevents accidental mass changes)

### 6.10 Search

The search box filters items client-side (for current page) AND server-side (for full result set):

- Client-side: instant filter on visible items by title, subtitle, project number
- Server-side: `?search=` parameter triggers `LIKE` query across:
  - `project_tasks.task_name`, `project_tasks.task_code`
  - `rfqs.rfq_number`, `rfqs.part_name`
  - `projects.project_name`, `projects.project_number`
  - `customers.company_name`

### 6.11 Empty State

```
┌─────────────────────────────────────────────┐
│                                             │
│        🎉 You're all caught up!             │
│                                             │
│   No items require your attention right now.│
│                                             │
│   Check back later or explore:              │
│   [View Projects] [View RFQs] [Analytics]   │
│                                             │
└─────────────────────────────────────────────┘
```

### 6.12 Auto-Refresh

- Timer: 60 seconds (configurable)
- Method: Fetch `/api/my-work` with current filters, diff against displayed items
- Visual: "Updated just now" timestamp in header
- Pause: Auto-refresh pauses when tab is hidden (Page Visibility API)
- Resume: Immediate refresh when tab becomes visible again

### 6.13 Dashboard Widget: `MyWorkWidget.astro`

Replaces `WorkQueue.astro` on the dashboard:

```
┌─────────────────────────────────────────────┐
│ 📋 My Work                    47 items      │
│                               [View All →]  │
├─────────────────────────────────────────────┤
│ 🔴 Tool Design Review    Due Tomorrow  [→]  │
│ 🟠 RFQ-2026-00451        Due Today     [→]  │
│ 🟡 Approve: FAI Report   2d pending    [→]  │
│ 🟢 Material Sourcing     3d left       [→]  │
│ 🟢 RFQ-2026-00389        5d left       [→]  │
├─────────────────────────────────────────────┤
│ 5 overdue · 7 approvals pending             │
└─────────────────────────────────────────────┘
```

**Key differences from current `WorkQueue.astro`:**
- Shows items from ALL sources (not just RFQs)
- Source icon beside each item (📋/🔧/✅)
- Footer shows overdue + approval counts
- "View All" links to `/workspace/my-work/` (not `/workspace/queue/`)



---

## 7. Query Strategy

### 7.1 Parallel Query Execution

The My Work service executes three independent queries simultaneously:

```typescript
const [rfqItems, activityItems, approvalItems] = await Promise.all([
  loadRfqWorkItems(db, user),
  loadActivityWorkItems(db, user),
  loadApprovalWorkItems(db, user),
]);
```

**Rationale:** Each query targets a different table set with different indexes. Running them sequentially would triple latency. D1 supports concurrent reads without lock contention.

### 7.2 Query 1: RFQ Work Items

Delegates to existing `loadWorkQueue(db, user, templateSteps)` which handles:
- Admin: all active RFQs
- Sequential departments: RFQs at their owned stage
- Parallel review departments: `rfq_department_tasks` assigned to user

**No new queries needed.** The existing function is called as-is.

### 7.3 Query 2: Project Activity Items

```sql
-- Primary query: activities assigned to user with active status
SELECT pt.id, pt.task_code, pt.task_name, pt.description, pt.status,
       pt.priority, pt.planned_start, pt.planned_finish,
       pt.actual_start, pt.progress_percentage, pt.category,
       pt.assigned_department_id, pt.requires_approval,
       pt.updated_at, pt.created_at,
       p.id as project_id, p.project_name, p.project_number, p.customer_id,
       c.company_name as customer_name,
       d.department_name
FROM project_tasks pt
JOIN projects p ON p.id = pt.project_id AND p.status = 'active'
LEFT JOIN customers c ON p.customer_id = c.id
LEFT JOIN departments d ON pt.assigned_department_id = d.id
WHERE pt.company_id = ?
  AND pt.assigned_user_id = ?
  AND pt.status IN ('not_started', 'in_progress', 'submitted', 'blocked')
ORDER BY
  CASE pt.status
    WHEN 'blocked' THEN 4
    WHEN 'submitted' THEN 3
    WHEN 'in_progress' THEN 1
    WHEN 'not_started' THEN 2
  END,
  pt.planned_finish ASC NULLS LAST
LIMIT 200
```

**Index used:** `idx_project_tasks_assigned_user_active` (new, from §3.2)

**Why LIMIT 200:** No user can realistically act on more than 200 activities. This caps memory usage while covering extreme cases. Pagination at the unified layer handles display.

### 7.4 Query 3: Pending Approval Items

```sql
-- Approvals where current user is the resolved approver OR belongs to approval department
SELECT aar.id as approval_id, aar.task_id, aar.requested_by, aar.requested_at,
       aar.approver_user_id, aar.approver_department_id,
       pt.task_name, pt.task_code, pt.priority, pt.category,
       pt.planned_finish,
       p.id as project_id, p.project_name, p.project_number, p.customer_id,
       c.company_name as customer_name,
       tm.name as requested_by_name
FROM activity_approval_requests aar
JOIN project_tasks pt ON pt.id = aar.task_id
JOIN projects p ON p.id = aar.project_id
LEFT JOIN customers c ON p.customer_id = c.id
LEFT JOIN team_members tm ON tm.id = aar.requested_by
WHERE aar.company_id = ?
  AND aar.status = 'pending'
  AND (
    aar.approver_user_id = ?
    OR aar.approver_department_id = ?
  )
ORDER BY aar.requested_at ASC
LIMIT 100
```

**Index used:** `idx_approval_requests_approver_status` + `idx_approval_requests_dept_status` (existing, from Migration 102)

### 7.5 Evidence Status Enrichment

After loading activity items, a batch query enriches evidence indicators:

```sql
-- Batch evidence status for all loaded activity task IDs
SELECT task_id,
       COUNT(*) as total,
       SUM(CASE WHEN is_required = 1 THEN 1 ELSE 0 END) as required_total,
       SUM(CASE WHEN is_required = 1 AND is_satisfied = 1 THEN 1 ELSE 0 END) as required_satisfied
FROM activity_evidence_requirements
WHERE task_id IN (?, ?, ?, ...)  -- up to 200 IDs
GROUP BY task_id
```

**Index used:** `idx_evidence_requirements_task` (existing, from Migration 102)

This is executed ONCE for all activity items (not per-item). Result is a `Map<task_id, EvidenceStatus>` used during normalization.

### 7.6 Summary Count Queries (for `getMyWorkSummary`)

Lightweight COUNT-only queries (no row data):

```sql
-- RFQ count (reuses loadWorkQueue logic, just counts)
-- Simplified: delegate to existing function and count results

-- Activity counts
SELECT
  COUNT(*) as total,
  SUM(CASE WHEN planned_finish < ? THEN 1 ELSE 0 END) as overdue,
  SUM(CASE WHEN planned_finish = ? THEN 1 ELSE 0 END) as due_today,
  SUM(CASE WHEN planned_finish BETWEEN ? AND ? THEN 1 ELSE 0 END) as due_this_week,
  SUM(CASE WHEN status = 'blocked' THEN 1 ELSE 0 END) as blocked,
  SUM(CASE WHEN status = 'submitted' THEN 1 ELSE 0 END) as submitted
FROM project_tasks
WHERE company_id = ? AND assigned_user_id = ?
  AND status IN ('not_started', 'in_progress', 'submitted', 'blocked');

-- Approval count
SELECT COUNT(*) as pending_approvals
FROM activity_approval_requests
WHERE company_id = ? AND status = 'pending'
  AND (approver_user_id = ? OR approver_department_id = ?);
```

### 7.7 Search Query Strategy

When `search` parameter is provided, an additional WHERE clause is applied:

```sql
-- For activities
AND (pt.task_name LIKE ? OR pt.task_code LIKE ? OR p.project_name LIKE ? OR p.project_number LIKE ?)

-- For RFQs (existing loadWorkQueue doesn't support search — filter in-memory)
-- Post-filter: items.filter(i => matches(i, searchTerm))

-- For approvals
AND (pt.task_name LIKE ? OR p.project_name LIKE ? OR p.project_number LIKE ?)
```

**Note:** For v1, search is a `LIKE '%term%'` pattern. This is acceptable at the expected query volume (max 200 rows per source). If search latency exceeds targets, FTS5 can be added in a future optimization phase.

---

## 8. Performance Strategy

### 8.1 Performance Targets

| Metric | Target | Measurement |
|--------|--------|-------------|
| Full page load (SSR) | < 300ms | Server-side time from request to HTML response |
| API response (`/api/my-work`) | < 150ms | Time from request to JSON response |
| Summary API (`/api/my-work/summary`) | < 50ms | COUNT queries only |
| Auto-refresh (client) | < 200ms | Fetch + DOM update |
| Perceived responsiveness | < 100ms | Filter chip click to visual update |

### 8.2 Performance Architecture

```
Request: GET /api/my-work?source=all&sort=urgency&page=1

    ┌─────────────────────────────────────────────────────────────┐
    │ 1. Parse & validate params                         (~1ms)    │
    │ 2. Resolve user context (access_type, dept)        (~2ms)    │
    │ 3. Execute 3 source queries IN PARALLEL            (~30ms)   │
    │    ├── RFQ query (existing, indexed)               (~20ms)   │
    │    ├── Activity query (new index)                  (~15ms)   │
    │    └── Approval query (existing index)             (~10ms)   │
    │ 4. Evidence batch enrichment                       (~10ms)   │
    │ 5. Normalize all items to UnifiedWorkItem[]        (~5ms)    │
    │ 6. Apply filters (in-memory)                       (~2ms)    │
    │ 7. Sort (in-memory)                                (~3ms)    │
    │ 8. Paginate (slice)                                (~1ms)    │
    │ 9. Compute summary counts                          (~2ms)    │
    │ 10. Serialize JSON response                        (~5ms)    │
    └─────────────────────────────────────────────────────────────┘
    Total: ~70ms (well within 150ms target)
```

### 8.3 Scaling Strategy (100K+ Activities)

| Scale Factor | Mitigation |
|--------------|-----------|
| 100K total activities, 5K active per company | Partial indexes filter out 95% of rows. Query touches only active items. |
| Thousands of users | Each user's query is scoped by `assigned_user_id`. Index makes this O(log n). |
| Hundreds of projects | JOIN with `projects` only fetches rows matching active tasks. Project table is small. |
| Concurrent users | D1 supports concurrent reads. No write contention on read-only service. |
| Large result sets (user with 200 activities) | Server-side pagination: client receives max 25-100 items per request. |

### 8.4 LIMIT Caps per Source

| Source | LIMIT | Rationale |
|--------|-------|-----------|
| RFQ items | 100 | Existing `loadWorkQueue()` cap |
| Activity items | 200 | Max reasonable workload per user |
| Approval items | 100 | Approvers rarely have 100+ pending |

**Total max items in memory:** 400 per request. At ~500 bytes per `UnifiedWorkItem`, this is ~200KB — well within D1 Worker memory limits.

### 8.5 Client-Side Performance

| Technique | Purpose |
|-----------|---------|
| SSR first load | Full HTML with data embedded — no client-side fetch for initial paint |
| Incremental refresh | Only fetch JSON on auto-refresh, diff against DOM |
| Filter chips update URL | Browser history state for back/forward |
| Debounced search | 300ms debounce before server-side search request |
| Skeleton loading | Show placeholders during filter/page transitions |

### 8.6 Performance Monitoring

| Metric | Alert Threshold | Action |
|--------|----------------|--------|
| P95 API latency | > 200ms | Investigate slow queries, add indexes |
| P99 API latency | > 500ms | Consider materialized view |
| Query count per request | > 6 | Consolidate queries |
| Memory per request | > 5MB | Reduce LIMIT caps |

### 8.7 Future Optimization Path (If Needed)

If performance targets are not met at scale:

1. **Phase 10.1:** Add server-side cursor-based pagination (replace offset pagination)
2. **Phase 10.2:** Pre-compute summary counts on status change (event-driven counter table)
3. **Phase 10.3:** Materialized work queue table with async refresh (last resort)

Each optimization is transparent to the API consumer — same request/response contract.



---

## 9. Security & Permissions

### 9.1 Access Control Model

| Rule | Implementation |
|------|---------------|
| Company isolation | ALL queries include `WHERE company_id = ?`. Non-negotiable. |
| User scoping | Activities: `assigned_user_id = ?`. Approvals: `approver_user_id = ? OR approver_department_id = ?`. RFQs: role-based (existing). |
| No cross-user visibility | Users see ONLY their own work items. No ability to view another user's queue. |
| Admin exception | Admin access_type sees all company items (existing behavior from `loadWorkQueue`). |
| Read-only surface | My Work performs NO mutations. Actions navigate to detail pages where mutation permissions are re-validated. |

### 9.2 Permission Requirements

| API Endpoint | Required Permission |
|-------------|-------------------|
| `GET /api/my-work` | Authenticated + has `company_id` (any role) |
| `GET /api/my-work/summary` | Authenticated + has `company_id` (any role) |

**No special permission needed** — every user has the right to see their own work queue. The query already scopes to their assignments.

### 9.3 Data Exposure Rules

| Data | Visible To |
|------|-----------|
| RFQ estimated_value, currency | Only if user has `rfqs:view` permission (existing check in `loadWorkQueue`) |
| Activity evidence details | Only activity assignee, department members, admin |
| Approval requester name | Visible to the approver (needed for context) |
| Customer name | Visible to all company members (existing behavior) |

### 9.4 Attack Surface Analysis

| Vector | Mitigation |
|--------|-----------|
| IDOR (viewing another user's queue) | Query is hardcoded to `user.id` from session. No user_id parameter accepted. |
| Parameter injection (sort, filter) | Allowlist validation on all query params. Invalid values return 400. |
| SQL injection | All queries use parameterized binds. No string interpolation. |
| Pagination abuse (page=999999) | Max `per_page=100`, empty result for out-of-range pages. |
| Denial of service (expensive queries) | LIMIT caps per source, partial indexes, no unbounded JOINs. |

### 9.5 Session Requirements

- Valid session token required (existing middleware)
- Session must have `company_id` set (user must be part of a workspace)
- No API key support for v1 (only session-based auth)

---

## 10. Filters

### 10.1 Filter Architecture

Filters are applied in a specific order to maximize query efficiency:

```
1. Source filter (determines which queries to skip entirely)
2. Status filter (applied in SQL WHERE clause)
3. Priority filter (applied in SQL WHERE clause)
4. Project filter (applied in SQL WHERE clause)
5. Department filter (applied in SQL WHERE clause)
6. Search filter (applied in SQL WHERE or post-filter)
```

### 10.2 Source Filter

| Value | Effect |
|-------|--------|
| `all` (default) | Execute all 3 source queries |
| `rfq` | Only execute RFQ query, skip activity + approval queries |
| `project_activity` | Only execute activity query, skip RFQ + approval queries |
| `approval` | Only execute approval query, skip RFQ + activity queries |

**Performance benefit:** Skipping queries entirely when filtered by source saves 20-30ms per skipped query.

### 10.3 Status Filter

| Value | SQL Condition (Activities) | SQL Condition (RFQs) | SQL Condition (Approvals) |
|-------|----------------------------|---------------------|--------------------------|
| `active` | `status IN ('not_started','in_progress','submitted','blocked')` | `status NOT IN ('won','lost','cancelled','archived')` | `status = 'pending'` |
| `overdue` | `planned_finish < today AND status IN ('not_started','in_progress')` | `quote_submission_due_date < today` | N/A (excluded) |
| `due_today` | `planned_finish = today` | `quote_submission_due_date = today` | N/A (excluded) |
| `due_this_week` | `planned_finish BETWEEN today AND today+7` | `quote_submission_due_date BETWEEN today AND today+7` | N/A (excluded) |
| `blocked` | `status = 'blocked'` | N/A (excluded) | N/A (excluded) |
| `waiting` | `status = 'submitted'` | `waiting_customer = true` (in-memory) | N/A (excluded) |
| `submitted` | `status = 'submitted'` | N/A (excluded) | N/A (excluded) |

### 10.4 Priority Filter

Applied as an additional `WHERE priority = ?` clause on activities and RFQs.

Approvals inherit priority from the linked `project_tasks.priority` — filtered in-memory after JOIN.

### 10.5 Project Filter

| Source | SQL Condition |
|--------|--------------|
| Activities | `AND pt.project_id = ?` |
| Approvals | `AND aar.project_id = ?` |
| RFQs | Excluded (RFQs don't belong to execution projects) |

### 10.6 Department Filter

| Source | SQL Condition |
|--------|--------------|
| Activities | `AND pt.assigned_department_id = ?` |
| Approvals | `AND aar.approver_department_id = ?` |
| RFQs | In-memory filter based on stage owner |

### 10.7 Search Filter

Text search across multiple fields. Applied as `LIKE '%term%'` on indexed columns:

| Source | Searchable Fields |
|--------|------------------|
| Activities | `task_name`, `task_code`, project `project_name`, `project_number` |
| Approvals | `task_name`, project `project_name`, `project_number`, `requested_by_name` |
| RFQs | `rfq_number`, `part_name`, `customer_name` (in-memory post-filter) |

### 10.8 Filter Persistence

- URL query parameters reflect current filter state
- Browser back/forward navigates between filter states
- "Reset Filters" button clears to defaults
- Saved Views (§6.7) restore a complete filter+sort combination

---

## 11. Sorting

### 11.1 Sort Strategies

| Sort | Algorithm | Direction |
|------|-----------|-----------|
| `urgency` (default) | Composite: SLA weight → Priority → Due date → Age | Always DESC (most urgent first) |
| `due_date` | `due_date` field, nulls last | ASC (earliest first) or DESC |
| `priority` | Priority weight (critical=4, high=3, medium=2, low=1) | DESC (highest first) or ASC |
| `age` | `age_days` field | DESC (oldest first) or ASC |
| `project` | `project_name` then `due_date` within project | ASC (alphabetical) or DESC |

### 11.2 Urgency Sort (Default)

The urgency sort is the primary sort for My Work. It answers: "What should I do next?"

```typescript
function urgencyScore(item: UnifiedWorkItem): number {
  // Higher score = more urgent = appears first
  let score = 0;

  // SLA weight (0-7)
  score += SLA_WEIGHT[item.sla] * 1000;

  // Priority weight (1-4)
  score += PRIORITY_WEIGHT[item.priority] * 100;

  // Approval bonus: pending approvals get +50 urgency
  // (they block other people's work)
  if (item.source === 'approval') score += 50;

  // Age bonus: older items get slight boost (max +30)
  score += Math.min(item.age_days, 30);

  return score;
}

items.sort((a, b) => urgencyScore(b) - urgencyScore(a));
```

### 11.3 Cross-Source Sort Fairness

When items from different sources have similar urgency, they are interleaved naturally:
- An overdue RFQ and an overdue activity both score high on SLA weight
- A pending approval for a critical activity scores higher than a low-priority activity

This ensures the "What should I do next?" question is answered correctly regardless of source.

### 11.4 Stable Sort

The sort is stable: items with identical scores maintain their original order (query order = creation time ASC). This prevents UI "jumping" on refresh.

---

## 12. Dashboard Integration

### 12.1 Current Dashboard Layout

The workspace dashboard (`/workspace/index.astro`) currently shows role-specific dashboards:
- `BdDashboard.astro` (Business Development)
- `PdDashboard.astro` (Product Development)
- `MgmtDashboard.astro` (Management)
- `DeptReviewerDashboard.astro` (Parallel review departments)
- `PricingDashboard.astro` (Customer Pricing)

Each dashboard includes the `WorkQueue.astro` component showing top-5 RFQ items.

### 12.2 Phase 10 Dashboard Changes

| Change | Description |
|--------|-------------|
| Replace `WorkQueue.astro` with `MyWorkWidget.astro` | New widget shows top-5 across ALL sources |
| Add "My Work" KPI strip | Overdue count, Due Today count, Pending Approvals count |
| Update sidebar navigation | "My Work Queue" link changes to point to `/workspace/my-work/` |
| Add badge to sidebar | Show total count badge on "My Work" nav item |

### 12.3 Sidebar Navigation Update

**Current:**
```
📊 Dashboard
📋 My Work Queue → /workspace/queue/
📂 RFQs
🏗️ Projects
...
```

**Phase 10:**
```
📊 Dashboard
⚡ My Work (47) → /workspace/my-work/
📂 RFQs
🏗️ Projects
...
```

- Rename "My Work Queue" to "My Work"
- Add count badge (from `getMyWorkSummary().total`)
- Point to new URL `/workspace/my-work/`
- Old `/workspace/queue/` remains accessible but not in primary nav

### 12.4 Post-Login Redirect

**Current:** After login, user lands on `/workspace/` (dashboard).

**Phase 10:** After login, user still lands on `/workspace/` (dashboard). The dashboard's My Work widget provides immediate visibility. Clicking "View All" navigates to the full page.

**Future consideration:** Making `/workspace/my-work/` the direct post-login landing is a UX decision that can be toggled without code changes (just update the redirect URL in auth flow).

### 12.5 Widget Data Loading

The `MyWorkWidget.astro` component calls `getMyWorkSummary()` and loads top-5 items server-side during page render:

```typescript
// In dashboard page (server-side)
const summary = await getMyWorkSummary(db, user);
const topItems = await loadMyWork(db, user, { per_page: 5, sort: 'urgency' });
```

This ensures the dashboard loads with data embedded in HTML (no client-side fetch needed for initial paint).



---

## 13. Future Compatibility

### 13.1 Adding New Work Sources

The Work Queue Engine is designed for extensibility. Adding a new source requires:

1. Create a new file implementing `WorkSourceProvider` (e.g., `providers/risk.ts`)
2. Implement `loadItems(db, context)` with scope-aware queries and normalization
3. Implement `loadCounts(db, context)` for summary badges
4. Register the provider via `registerProvider()`
5. Add the new source key to the `WorkItemSource` type union

**No engine core changes, no consumer changes, no UI changes, no database changes** — all consumers automatically see the new source because the engine iterates over registered providers.

### 13.2 Adding New Consumers

Adding a new consumer of the engine requires:

1. Create a thin wrapper function (e.g., `loadTeamWork(db, user, options)`)
2. Call `queryWorkItems(db, { scope: 'team', ... }, options)`
3. Optionally create an API endpoint for the consumer
4. Optionally create a UI page for the consumer

**No engine changes needed** — the scope parameter and existing filters handle all consumer variations.

### 13.3 Project Modules (Future)

When `module_id` is added to `project_tasks`:

```sql
-- Future query: activities for a specific module
WHERE pt.assigned_user_id = ? AND pt.module_id = ?
```

The engine will:
- Add a `module_id` filter to `WorkQueryOptions`
- Add module name to `UnifiedWorkItem.metadata`
- Support "Group by Module" in consumers that need it

**Critical rule:** Project Modules do NOT create their own queue tables. They create activities in `project_tasks` using the existing `activity-planning-service.createManualActivity()`. The engine automatically picks them up.

**Required changes:** Add filter parameter to engine. Zero schema changes to engine infrastructure.

### 13.4 External Workspace (Future)

External users (customers, suppliers) access work via the engine with `scope=external`:

| What They See | What They Don't See |
|---------------|-------------------|
| Activities assigned to them | Other users' activities |
| Evidence requirements for their activities | RFQ pipeline items |
| Activity status and due dates | Approval decisions |
| Project name (limited context) | Internal department info |

**How it works:** The engine applies `scope=external` which:
- Only queries `loadActivitySource` (RFQ and Approval sources excluded)
- Filters to `assigned_user_id = external_user.id`
- Strips internal metadata from `UnifiedWorkItem` responses

**Required changes:** Add `external` scope handling in activity source adapter. Same engine, restricted output.

### 13.5 Risk Tasks (Future)

The Risk Engine (future phase) registers a new provider:

```typescript
// src/lib/work-queue-engine/providers/risk.ts
export const riskProvider: WorkSourceProvider = {
  source: 'risk',
  label: 'Risk Items',
  async loadItems(db, context) { /* query + normalize */ },
  async loadCounts(db, context) { /* COUNT query */ },
};

// Registration (at module load)
registerProvider(riskProvider);

// Type union update
type WorkItemSource = 'rfq' | 'project_activity' | 'approval' | 'risk';
```

All consumers automatically see risk items without any consumer-side or engine-core changes.

### 13.6 Notifications Integration (Future)

Notifications query the SAME engine to determine urgency-based triggers:

```typescript
// Notification processor uses the engine
const overdueItems = await queryWorkItems(db,
  { scope: 'company', company_id },
  { status: 'overdue' }
);
// Generate notifications for each overdue item's assignee
```

My Work and Notifications are separate concerns but share the same engine:
- **Work Queue Engine:** "What items exist and their urgency?" (data)
- **My Work:** "What do I need to DO?" (user-facing view)
- **Notifications:** "What happened that I should know about?" (event-driven alerts)

Future integration:
- Notification badge on work items ("3 new comments on this activity")
- "Unread" indicator on items that have new activity since last viewed
- These are additive indicators on `UnifiedWorkItem` — no structural changes needed.

### 13.7 Team View (Future — Manager Role)

Department heads / project managers get a "My Team Work" consumer:

```typescript
// Thin consumer — same engine, different scope
export async function loadTeamWork(db, user, options) {
  return queryWorkItems(db, {
    scope: 'team',
    user_id: user.id,
    department_id: user.department_id,
    company_id: user.company_id,
  }, options);
}
```

This uses the existing `idx_project_tasks_assigned_dept_active` index (§3.2). No new queries, no new engine logic — just a different scope value.

### 13.8 Mobile API (Future)

A mobile app calls the same engine via the same API endpoint:

```
GET /api/my-work?per_page=20&sort=urgency
```

The response is already JSON (`WorkQueryResult`). Mobile clients:
- Consume `UnifiedWorkItem[]` directly
- Use `action_href` for deep linking
- Use `indicators` for badge display
- Use `summary` for notification counts

**No separate mobile API needed.** The engine's output is already platform-agnostic.

### 13.9 Cross-Project Analytics (Future)

My Work accumulates data that enables:
- "Average time to complete by activity type"
- "Approval turnaround time"
- "Most overdue department"
- "Workload distribution"

These are analytics queries against the same tables. My Work's query patterns establish the baseline; analytics adds GROUP BY and aggregation.

---

## 14. Risks

### 14.1 Architectural Risks

| Risk | Severity | Mitigation |
|------|----------|------------|
| In-memory merge of 400 items may be slow under extreme load | Low | 400 items × 500 bytes = 200KB. Array.sort on 400 items is <1ms. Well within Worker limits. |
| RFQ queue logic duplication | Low | No duplication — existing `loadWorkQueue()` is called directly. My Work wraps, doesn't rewrite. |
| Tight coupling to Phase 9 table structure | Low | My Work queries tables directly (no service dependency). If Phase 9 tables change (unlikely — frozen), only query SQL changes. |
| `UnifiedWorkItem` type becomes too generic | Medium | Metadata bag pattern allows source-specific data without polluting the core type. UI uses `source` discriminator to render appropriately. |
| Summary counts may diverge from full query | Low | Summary uses the same WHERE conditions as the full query. Tested via integration tests. |

### 14.2 Performance Risks

| Risk | Severity | Mitigation |
|------|----------|------------|
| Parallel query execution on D1 | Low | D1 supports concurrent reads. Tested in Phase 8 with similar patterns. |
| LIKE search on large tables | Medium | Search is optional, max 200 rows per source, search term must be 3+ characters. FTS5 available as future upgrade. |
| Evidence batch query with 200 IDs | Low | SQLite handles IN clauses up to 999 items. 200 is well within limits. Single query. |
| Auto-refresh every 60s for many concurrent users | Low | Each refresh is a single API call. D1 handles thousands of concurrent reads. No WebSocket overhead. |

### 14.3 UX Risks

| Risk | Severity | Mitigation |
|------|----------|------------|
| Information overload (too many items) | Medium | Default sort (urgency) surfaces most important items first. Summary strip provides at-a-glance counts. Filters reduce noise. |
| Context switching between RFQ and Project items | Medium | Clear source badges (📋/🔧/✅) provide instant visual differentiation. Grouping by source available. |
| Users confused by new page location | Low | Old `/workspace/queue/` still works (not removed). Sidebar label changes from "My Work Queue" to "My Work". |
| Saved Views in localStorage lost on device change | Low | Acceptable for v1. Server-side persistence is a straightforward future addition. |

### 14.4 Migration Risks

| Risk | Severity | Mitigation |
|------|----------|------------|
| New indexes on large `project_tasks` table | Low | CREATE INDEX is non-blocking in SQLite. Partial indexes are small. |
| Dashboard widget replacement | Low | `MyWorkWidget.astro` is a drop-in replacement — same slot in layout, different content. |
| Sidebar navigation change | Low | Single file change in `WorkspaceLayout.astro`. |

### 14.5 Backward Compatibility Risks

| Risk | Severity | Mitigation |
|------|----------|------------|
| Existing `/workspace/queue/` bookmarks | None | Page remains accessible. Not removed. |
| Existing `WorkQueue.astro` consumers | None | Component not deleted — just no longer used on dashboard. |
| Existing `/api/queue` consumers | None | Endpoint preserved with identical behavior. |
| Existing tests referencing queue page | None | Tests unchanged — old page still works. |

---

## 15. Implementation Plan

### 15.1 Sub-Phase Structure

Phase 10 is divided into 4 sequential sub-phases. Each is independently testable and deployable.

---

### Phase 10.1 — Database Indexes & Types

**Objective:** Add performance indexes and define the type system.

**Files Created:**
- `migrations/103_phase10_my_work_indexes.sql` — New indexes
- `src/lib/work-queue-engine.ts` — Engine + canonical types (`UnifiedWorkItem`, `WorkQueryContext`, `WorkQueryOptions`, etc.)

**Scope:**
1. Migration: CREATE INDEX for `project_tasks` (user+status, dept+status, due date)
2. Engine type definitions: `UnifiedWorkItem`, `WorkItemSource`, `WorkQueryContext`, `WorkQueryOptions`, `WorkQueryResult`, `WorkSummary`
3. Reexport `SlaBadge` and `computeSla` from `work-queue.ts`

**Tests:**
- Verify indexes are created successfully
- Verify type compilation

**Estimated effort:** Small (1 sub-phase)

---

### Phase 10.2 — Engine & Consumer Layer

**Objective:** Implement the Work Queue Engine and My Work consumer.

**Files Created:**
- `src/lib/work-queue-engine.ts` — Core engine (extends types from 10.1 with implementation)
- `src/lib/my-work.ts` — Thin consumer (calls engine with scope=user)

**Scope:**
1. Engine: `queryWorkItems()` — parallel source queries, normalization, filtering, sorting, pagination
2. Engine: `queryWorkSummary()` — lightweight count queries
3. Source adapters: `loadRfqSource()`, `loadActivitySource()`, `loadApprovalSource()`
4. Normalizers: `normalizeRfqItem()`, `normalizeActivityItem()`, `normalizeApprovalItem()`
5. Sorting: `sortByUrgency()`, `sortByDueDate()`, `sortByPriority()`, `sortByAge()`, `sortByProject()`
6. Filtering: source, status, priority, project, department, search
7. Consumer: `loadMyWork()`, `getMyWorkSummary()`, `loadMyWorkTop()`

**Tests:**
- Unit tests for normalization (each source → UnifiedWorkItem mapping)
- Unit tests for sorting (verify urgency algorithm)
- Unit tests for filtering (each filter parameter)
- Unit tests for scope-aware WHERE clause generation
- Integration tests for parallel query execution
- Integration tests for pagination (page boundaries, total counts)
- Integration tests for summary accuracy
- Integration tests for scope=user, scope=team, scope=company

**Estimated effort:** Medium (1 sub-phase)

---

### Phase 10.3 — API Layer

**Objective:** Expose the My Work consumer via HTTP API.

**Files Created:**
- `src/pages/workspace/api/my-work.ts` — API endpoint (calls `loadMyWork` consumer)

**Scope:**
1. `GET /workspace/api/my-work` — Full paginated query with all filter/sort params (scope=user)
2. `GET /workspace/api/my-work?summary=true` — Summary counts only (scope=user)
3. Parameter validation and sanitization
4. Error responses (401, 403, 400)
5. Cache headers (no-store)

**Tests:**
- API integration tests for all parameter combinations
- Permission tests (unauthenticated, no company, valid user)
- Pagination boundary tests
- Invalid parameter handling

**Estimated effort:** Small (1 sub-phase)

---

### Phase 10.4 — UI Layer

**Objective:** Build the My Work page and dashboard widget.

**Files Created:**
- `src/pages/workspace/my-work/index.astro` — Full page
- `src/components/MyWorkWidget.astro` — Dashboard widget (top-5)

**Files Modified:**
- `src/pages/workspace/index.astro` — Replace `WorkQueue.astro` with `MyWorkWidget.astro`
- `src/layouts/WorkspaceLayout.astro` — Update sidebar navigation (rename, re-link, add badge)

**Scope:**
1. Full page: header, summary strip, filter bar, table (desktop), cards (mobile), pagination
2. Filter chips (clickable summary counts)
3. Source badges, status badges, priority badges
4. Grouping (client-side)
5. Search (debounced, server-side query)
6. Auto-refresh (60s timer, Page Visibility API)
7. Saved Views (localStorage)
8. Bulk actions toolbar
9. Empty state
10. Dashboard widget (top-5 items, summary footer)
11. Sidebar navigation update

**Tests:**
- Visual regression: page renders correctly with mock data
- Filter interaction: clicking chips updates display
- Pagination: page navigation works
- Auto-refresh: timer fires and updates DOM
- Mobile layout: cards render correctly below 1024px
- Dashboard widget: shows top-5 across all sources

**Estimated effort:** Large (1 sub-phase)

---

### 15.2 Implementation Order

```
Phase 10.1 (Indexes + Types)
    ↓
Phase 10.2 (Service)
    ↓
Phase 10.3 (API)
    ↓
Phase 10.4 (UI)
```

Each sub-phase is independently deployable:
- 10.1: Indexes improve existing query performance even before My Work exists
- 10.2: Service can be tested via unit tests without API
- 10.3: API can be tested via HTTP without UI
- 10.4: UI consumes the API

### 15.3 Files Summary

| Sub-Phase | New Files | Modified Files |
|-----------|-----------|----------------|
| 10.1 | `migrations/103_...sql`, `src/lib/work-queue-engine.ts` (types only) | None |
| 10.2 | `src/lib/work-queue-engine.ts` (full implementation), `src/lib/my-work.ts` | None |
| 10.3 | `src/pages/workspace/api/my-work.ts` | None |
| 10.4 | `src/pages/workspace/my-work/index.astro`, `src/components/MyWorkWidget.astro` | `src/pages/workspace/index.astro`, `src/layouts/WorkspaceLayout.astro` |

### 15.4 What Is NOT Changed

| File/Component | Status |
|---------------|--------|
| `src/lib/work-queue.ts` | Preserved — consumed as RFQ source adapter by the engine |
| `src/components/WorkQueue.astro` | Preserved — no longer rendered on dashboard, but not deleted |
| `src/pages/workspace/queue/index.astro` | Preserved — accessible at old URL |
| `src/pages/workspace/api/queue.ts` | Preserved — backward compatible |
| ALL Phase 9 files | FROZEN — zero modifications |
| ALL existing tests | Unchanged — no regressions |

---

## Architecture Freeze Notice

This architecture is now frozen at version 1.1. Future implementation must follow this approved architecture. If implementation requires an architectural change, this document must be updated, reviewed, and approved before implementation continues.

**Key invariants:**
1. Work Queue Engine is a READ-ONLY aggregation service — zero execution logic
2. No materialized `work_queue` table — EVER
3. Direct queries on source tables with parallel execution
4. `UnifiedWorkItem` is the platform's CANONICAL read model for all work items
5. The engine is consumer-agnostic — scope parameter determines visibility
6. My Work is ONE consumer of the engine — not the engine itself
7. Existing services are consumed by the engine, never modified
8. Future sources are added via new normalizer functions — zero existing code changes
9. Future consumers call the SAME engine — they do NOT build parallel query paths
10. Phase 9 remains FROZEN

---

## Phase 10.5 — Enterprise Integration & Freeze

**Status:** COMPLETE ✅  
**Date:** 2026-08-07  
**Sub-phase:** 10.5 (Final)

### Objective

Validate, integrate and freeze the Universal Work Queue platform.

No new platform capabilities. No architecture redesign. No business logic changes.  
Only integration, verification and production hardening.

### Deliverables

| # | Deliverable | Status |
|---|-------------|--------|
| 1 | MyWorkWidget.astro — compact dashboard widget | ✅ Complete |
| 2 | Dashboard integration (all 5 role dashboards) | ✅ Complete |
| 3 | Migration 103 — performance indexes | ✅ Complete |
| 4 | Permission validation (tests) | ✅ Verified |
| 5 | API validation (tests) | ✅ Verified |
| 6 | Regression verification (tests) | ✅ Verified |
| 7 | Performance verification (tests) | ✅ Verified |
| 8 | Navigation & backward compat (tests) | ✅ Verified |
| 9 | Architecture compliance (tests) | ✅ Verified |
| 10 | Build verification | ✅ Passing (0 errors) |

### Files Changed (Phase 10.5)

| File | Change |
|------|--------|
| `src/components/MyWorkWidget.astro` | NEW — compact widget |
| `src/components/BdDashboard.astro` | MODIFIED — added MyWorkWidget |
| `src/components/PdDashboard.astro` | MODIFIED — added MyWorkWidget |
| `src/components/MgmtDashboard.astro` | MODIFIED — added MyWorkWidget |
| `src/components/DeptReviewerDashboard.astro` | MODIFIED — added MyWorkWidget |
| `src/components/PricingDashboard.astro` | MODIFIED — added MyWorkWidget |
| `migrations/103_phase10_my_work_indexes.sql` | NEW — 4 partial indexes |
| `tests/phase-10.5-enterprise-integration.test.ts` | NEW — 153 tests |

### Test Results

| Suite | Tests | Status |
|-------|-------|--------|
| Phase 10.5 Enterprise Integration | 153 | ✅ All pass |
| Work Queue Engine | 77 | ✅ All pass |
| Work Queue Providers | 64 | ✅ All pass |
| Work Queue API | 77 | ✅ All pass |
| My Work UI | 87 | ✅ All pass |
| **Total** | **458** | ✅ |

### Dashboard Integration Summary

Each role dashboard now displays:
1. **MyWorkWidget** — top-5 most urgent items across ALL sources (above existing WorkQueue)
2. **WorkQueue** — existing RFQ-only queue (preserved, unchanged)

Widget data is loaded server-side via the Work Queue Engine (no client-side fetch on initial paint). Graceful degradation via try/catch — if engine fails, widget shows empty state.

### Verification Summary

| Category | Verified |
|----------|----------|
| Authentication enforcement (401/403) | ✅ |
| Company isolation (mandatory WHERE clause) | ✅ |
| User scope isolation (assigned_user_id) | ✅ |
| Department isolation | ✅ |
| External visibility rules | ✅ |
| Parameter validation (allowlists) | ✅ |
| Single engine execution per request | ✅ |
| Parallel provider execution | ✅ |
| No duplicate API requests | ✅ |
| Pagination correctness | ✅ |
| Filtering correctness | ✅ |
| Sorting correctness | ✅ |
| No regressions (RFQ, Project, Activity, Evidence, Approval, Queue, Notifications) | ✅ |
| Backward compatibility (queue page, queue API, WorkQueue component) | ✅ |
| Architecture invariants (read-only, no mutations, no UI in engine) | ✅ |
| Decision #39 compliance (pages use API, not providers) | ✅ |
| Performance indexes deployed | ✅ |
| Build passes (0 errors) | ✅ |

---

## Phase 10 — FREEZE CHECKLIST

### ✅ PHASE 10 IS COMPLETE AND FROZEN

**Frozen Date:** 2026-08-07  
**Frozen By:** Kiro + Raman Gangane  
**Architecture Version:** 1.1

### What Is Frozen

| Component | File(s) | Status |
|-----------|---------|--------|
| Work Queue Engine | `src/lib/work-queue/work-queue-engine.ts` | 🔒 FROZEN |
| UnifiedWorkItem Type | `src/lib/work-queue/unified-work-item.ts` | 🔒 FROZEN |
| Provider Interface | `src/lib/work-queue/unified-work-item.ts` | 🔒 FROZEN |
| RFQ Provider | `src/lib/work-queue/providers/rfq-provider.ts` | 🔒 FROZEN |
| Project Provider | `src/lib/work-queue/providers/project-provider.ts` | 🔒 FROZEN |
| Barrel Export | `src/lib/work-queue/index.ts` | 🔒 FROZEN |
| API Endpoint | `src/pages/workspace/api/my-work.ts` | 🔒 FROZEN |
| My Work Page | `src/pages/workspace/my-work/index.astro` | 🔒 FROZEN |
| MyWorkWidget | `src/components/MyWorkWidget.astro` | 🔒 FROZEN |
| Migration 103 | `migrations/103_phase10_my_work_indexes.sql` | 🔒 FROZEN |

### Frozen Invariants

1. Work Queue Engine is READ-ONLY — zero execution logic
2. No materialized `work_queue` table — EVER
3. Direct queries on source tables with parallel execution
4. `UnifiedWorkItem` is the platform's CANONICAL read model
5. Engine is consumer-agnostic — scope parameter determines visibility
6. My Work is ONE consumer — not the engine itself
7. Existing services consumed by engine, never modified
8. Future sources added via new provider files — zero existing code changes
9. Future consumers call the SAME engine — no parallel query paths
10. Phase 9 remains FROZEN
11. All work displayed anywhere MUST be transformed to `UnifiedWorkItem` first

### What Is NOT Frozen (Future Phases Can Extend)

| Extension Point | How |
|-----------------|-----|
| New work sources | Create new provider file implementing `WorkSourceProvider`, register with engine |
| New consumers | Create thin function calling `engine.execute()` with specific scope |
| New scopes | Add to `WorkScope` type, implement in providers |
| New filters | Add to `WorkQueryOptions`, implement in engine filter logic |
| New sort strategies | Add to `WorkSortField`, implement sort function |
| Performance optimization | Add indexes, caching layer (transparent to API contract) |
| Materialized views | Only if latency exceeds 200ms (transparent to API) |

### Phase 11 Boundary

Phase 11 (Project Scheduling Engine) is a SEPARATE implementation.

Phase 11 MUST NOT:
- Modify the Work Queue Engine
- Modify UnifiedWorkItem type
- Modify existing providers
- Modify the API contract
- Bypass the engine for work display

Phase 11 MAY:
- Create a new provider (e.g., `scheduling-provider.ts`)
- Register the provider with the engine
- Add scheduling-specific metadata to items
- Create scheduling-specific consumers
