# Phase 9 — Technical Design Document

## Project Deliverables & Responsible Execution

**Status:** FROZEN — Ready for Implementation  
**Date:** 2026-08-07  
**Author:** Raman Gangane + Kiro  
**Phase:** Phase 9  
**Prerequisites:** Phase 8 (Communication) — COMPLETE ✅  
**Architecture Version:** 1.1

---

## Table of Contents

1. [Current Architecture Review](#1-current-architecture-review)
2. [Gap Analysis](#2-gap-analysis)
3. [Database Design](#3-database-design)
4. [Service Layer Design](#4-service-layer-design)
5. [API Design](#5-api-design)
6. [UI Design](#6-ui-design)
7. [Activity Lifecycle](#7-activity-lifecycle)
8. [Approval Framework](#8-approval-framework)
9. [Evidence Framework](#9-evidence-framework)
10. [Dependency Integration](#10-dependency-integration)
11. [Future Compatibility](#11-future-compatibility)
12. [Risks](#12-risks)
13. [Implementation Plan](#13-implementation-plan)
14. [Testing Strategy](#14-testing-strategy)
15. [Architecture Validation](#15-architecture-validation)

---

## 1. Current Architecture Review

### 1.1 What Already Exists

Phase 9 builds on a mature execution platform. The following infrastructure is already production-ready and MUST NOT be redesigned:

#### Universal Execution Unit: `project_tasks`

The `project_tasks` table is the single execution atom for all project work. Current schema:

| Column | Source | Purpose |
|--------|--------|---------|
| id, company_id, project_id | Migration 087 | Identity and tenant isolation |
| task_code, task_name, description | Migration 087 | Display and identification |
| sequence_no, sort_order, category | Migration 087 | Ordering and grouping |
| is_required, is_milestone | Migration 087 | Template-driven classification |
| estimated_duration_days | Migration 087 | Scheduling input |
| planned_start, planned_finish | Migration 087 | Schedule output |
| actual_start, actual_finish | Migration 087 | Execution tracking |
| status (not_started/in_progress/completed/skipped/blocked) | Migration 087 | Lifecycle state |
| is_critical, total_float, free_float | Migration 087 | Critical path data |
| early/late_start/finish_offset | Migration 087 | Scheduling offsets |
| assigned_department, assigned_user_id | Migration 088 | Ownership |
| progress_percentage, priority, notes | Migration 088 | Execution metadata |
| assignment_source, assignment_status, assigned_department_id | Migration 092 | Ownership audit |
| parent_task_id | Migration 094 | Hierarchy/subactivities |
| activity_source (template/manual) | Migration 094 | Origin tracking |
| notify_assignee, reminder_before_due_days, escalation_after_overdue_days, notify_department_owner | Migration 095 | Communication config |

#### Existing Services (Reusable Without Modification)

| Service | File | Capabilities |
|---------|------|--------------|
| Activity Execution | `activity-execution-service.ts` | Status transitions, progress, dates, dependency enforcement |
| Activity Ownership | `activity-ownership-service.ts` | Assignment, reassignment, unassignment, audit history |
| Activity Planning | `activity-planning-service.ts` | Manual creation, hierarchy, reorder, schedule editing |
| Activity Communication | `activity-communication-service.ts` | Reminders, escalations, recipient resolution |
| Manual Communication | `manual-communication-service.ts` | Send reminder, escalate, send update |
| Assignment Notifications | `activity-assignment-notification-service.ts` | Assignment/reassignment/unassignment notifications |
| Email Delivery | `activity-email-delivery-service.ts` | Brevo integration, delivery tracking |
| Escalation Processor | `activity-escalation-processor.ts` | Overdue escalation automation |
| Reminder Processor | `activity-reminder-processor.ts` | Due date reminder automation |
| Project Execution | `project-execution-service.ts` | Project lifecycle, KPI, start execution |
| Project Dashboard | `project-dashboard-service.ts` | Dashboard KPIs, health calculation |
| Project Instance | `project-instance-service.ts` | Template instantiation, project creation |
| Project Scheduling | `project-scheduling-service.ts` | Schedule regeneration |
| Project Timeline | `project-timeline-service.ts` | Event recording and history |
| Project Dependency | `project-dependency-service.ts` | Runtime dependency management |
| Comments | `comments-service.ts` | Project-level comments |
| Documents | `documents/service.ts` | Upload, download, preview, delete |

#### Existing APIs (Reusable)

| Endpoint | File | Actions |
|----------|------|---------|
| `/api/project-activities` | `project-activities.ts` | list, detail, update_status, update_progress, update_assignment, record_dates, reassign |
| `/api/activity-planning` | `activity-planning.ts` | create_activity, edit_schedule, reorder, archive, hierarchy |
| `/api/activity-communications` | `activity-communications.ts` | send_reminder, escalate, send_update, get_history |
| `/api/project-instances` | `project-instances.ts` | create, list, detail, start_execution |
| `/api/project-documents` | `project-documents.ts` | upload, download, list, delete |
| `/api/project-detail` | `project-detail.ts` | project summary |
| `/api/project-scheduling` | `project-scheduling.ts` | regenerate schedule |
| `/api/project-team` | `project-team.ts` | team management |

#### Existing Status Transitions

```
not_started → in_progress, skipped, blocked
in_progress → completed, blocked, not_started
completed   → in_progress (re-open)
skipped     → not_started
blocked     → not_started, in_progress
```

#### Template Engine

`project_template_milestones` defines the blueprint for each activity:
- milestone_code, milestone_name, description, category
- is_required, estimated_duration_days
- sequence_no, sort_order

These are copied into `project_tasks` during template instantiation (freeze-on-create).

### 1.2 What Must Remain Unchanged

| Invariant | Reason |
|-----------|--------|
| `project_tasks` table name | All services, APIs, tests, and migrations reference it |
| Service naming convention (`activity-*-service.ts`) | Consistency across 12+ services |
| STATUS_TRANSITIONS pattern | Dependency enforcement relies on it |
| Dependency Engine integration | Phase 4 architecture is frozen |
| Communication infrastructure | Phase 8 is frozen |
| Template instantiation (copy-on-create) | Architecture Decision #3, #12 |
| Company-scoped queries | Tenant isolation invariant |
| RBAC permission model | Security architecture |
| Timeline event recording pattern | Audit compliance |



---

## 2. Gap Analysis

### 2.1 Already Exists (No Changes Required)

| Capability | Location | Notes |
|------------|----------|-------|
| Activity CRUD | activity-execution-service, activity-planning-service | Complete |
| Status transitions (not_started → in_progress → completed) | activity-execution-service | Validated |
| Dependency enforcement | enforceDependencyConstraints() | All 4 types (FS/SS/FF/SF) |
| Assignment & ownership | activity-ownership-service | 5 mutation paths, full audit |
| Progress tracking | activity-execution-service | 0-100%, auto-recalculation |
| Hierarchy (parent/child) | activity-planning-service | parent_task_id |
| Communication (reminders, escalations) | Phase 8 services | Complete |
| Documents per activity | documents/service.ts | Upload/download/preview |
| Timeline events | project-timeline-service | All mutations recorded |
| Template instantiation | project-instance-service | Copy-on-create |
| Scheduling & calendar | scheduling-engine, calendar service | Working day aware |
| Project dashboard KPIs | project-dashboard-service | Health, progress, variance |

### 2.2 Needs Extension (Modify Existing)

| What | Where | Change |
|------|-------|--------|
| Status CHECK constraint | `project_tasks.status` | Add `'submitted'` to allowed values |
| STATUS_TRANSITIONS map | `activity-execution-service.ts` | Add `in_progress → submitted`, `submitted → completed/in_progress` |
| Template milestone schema | `project_template_milestones` | Add `requires_approval`, `approval_department_id`, `evidence_config` |
| Activity execution service | `activity-execution-service.ts` | Add submission validation (evidence check before allowing `submitted`) |
| Project instance service | `project-instance-service.ts` | Instantiate evidence requirements from template during project creation |
| Activity detail response | `getActivityDetail()` | Include approval status, evidence status in response |
| Dependency enforcement | `enforceDependencyConstraints()` | Treat `submitted` as not-yet-completed (dependencies only satisfied by `completed`) |

### 2.3 Needs New Tables

| Table | Purpose |
|-------|---------|
| `activity_approval_requests` | Stores approval lifecycle (pending → approved/rejected) |
| `activity_evidence_requirements` | Template-driven evidence checklist per activity |

### 2.4 Needs New APIs

| Endpoint | Purpose |
|----------|---------|
| `/api/activity-approvals` | Create, approve, reject, list approval requests |
| `/api/activity-evidence` | List requirements, validate, mark satisfied |

### 2.5 Needs New Services

| Service | Purpose |
|---------|---------|
| `activity-approval-service.ts` | Approval lifecycle management |
| `activity-evidence-service.ts` | Evidence requirement validation |

### 2.6 UI Changes Required

| Screen | Change |
|--------|--------|
| Project Detail — Activities Grid | Add "Submitted" status badge, evidence indicator, approval indicator |
| Activity Detail Drawer | Add Evidence Requirements section, Approval section, Submit button |
| Settings — Project Template Milestones | Add approval config and evidence config per milestone |
| Project Dashboard | Show submitted-awaiting-approval count |



---

## 3. Database Design

### 3.1 Schema Changes Overview

Phase 9 introduces exactly 2 new tables and 4 ALTER TABLE statements. No existing tables are dropped or recreated.

### 3.2 ALTER: `project_tasks` — Add `submitted` status

**Current CHECK:**
```sql
CHECK(status IN ('not_started','in_progress','completed','skipped','blocked'))
```

**New CHECK:**
```sql
CHECK(status IN ('not_started','in_progress','submitted','completed','skipped','blocked'))
```

**Why:** The `submitted` status represents "assignee declares work done, awaiting verification/approval." This is the single status addition needed for Phase 9.

**D1/SQLite limitation:** SQLite does not support `ALTER TABLE ... MODIFY COLUMN` to change a CHECK constraint. The migration must recreate the table or use a workaround:
- Option A: Table recreation with INSERT...SELECT (safe, tested pattern from migration 097)
- Option B: Application-level enforcement only (DB allows any text, service validates)

**Recommendation:** Option B (application-level enforcement) since the existing CHECK is already bypassed by the service layer's `STATUS_TRANSITIONS` map. The service ALREADY controls which transitions are valid. Adding `submitted` to the `STATUS_TRANSITIONS` map is sufficient. No table recreation needed.

### 3.3 ALTER: `project_template_milestones` — Approval & Evidence Config

```sql
ALTER TABLE project_template_milestones ADD COLUMN requires_approval INTEGER NOT NULL DEFAULT 0;
ALTER TABLE project_template_milestones ADD COLUMN approval_department_id TEXT REFERENCES departments(id) ON DELETE SET NULL;
ALTER TABLE project_template_milestones ADD COLUMN evidence_config TEXT DEFAULT NULL;
```

| Column | Type | Purpose |
|--------|------|---------|
| `requires_approval` | INTEGER (0/1) | Whether activities from this milestone need approval before completion |
| `approval_department_id` | TEXT (FK) | Which department approves (NULL = project owner approves) |
| `evidence_config` | TEXT (JSON) | Structured evidence requirements (see §9 for format) |

**Why:** Template-driven configuration. When a project is instantiated, these values propagate to the runtime evidence requirements table. This follows the freeze-on-create principle (Decisions #3, #12).

**evidence_config JSON format:**
```json
{
  "version": 1,
  "requirements": [
    {
      "label": "Control Plan Document",
      "category": "control_plan",
      "required": true
    },
    {
      "label": "First Article Inspection Report",
      "category": "inspection_report",
      "required": true
    },
    {
      "label": "Supporting Photos",
      "category": "photos",
      "required": false
    }
  ]
}
```

**Schema Versioning:**
- `version` field enables forward-compatible evolution of the schema
- If `version` is absent, the parser MUST treat the value as Version 1 (backward compatibility with legacy array format)
- See §9.2 for full schema specification and parser rules

### 3.4 ALTER: `project_tasks` — Runtime Approval & Evidence Flags

```sql
ALTER TABLE project_tasks ADD COLUMN requires_approval INTEGER NOT NULL DEFAULT 0;
ALTER TABLE project_tasks ADD COLUMN approval_department_id TEXT REFERENCES departments(id) ON DELETE SET NULL;
```

**Why:** Frozen copy of template config at project creation time. The activity knows at runtime whether it needs approval and who approves, without querying the template.

**Note:** `evidence_config` is NOT stored on `project_tasks`. Instead, evidence requirements are stored in the dedicated `activity_evidence_requirements` table (normalized, not JSON on the activity).

### 3.5 NEW TABLE: `activity_approval_requests`

```
activity_approval_requests
├── id TEXT PRIMARY KEY
├── company_id TEXT NOT NULL
├── project_id TEXT NOT NULL → projects(id) CASCADE
├── task_id TEXT NOT NULL → project_tasks(id) CASCADE
├── requested_by TEXT NOT NULL → users(id)
├── approver_user_id TEXT → users(id)
├── approver_department_id TEXT → departments(id)
├── status TEXT NOT NULL DEFAULT 'pending'
│   CHECK(status IN ('pending','approved','rejected'))
├── requested_at TEXT NOT NULL DEFAULT (datetime('now'))
├── decided_at TEXT
├── decision_remarks TEXT
├── created_at TEXT NOT NULL DEFAULT (datetime('now'))
└── updated_at TEXT NOT NULL DEFAULT (datetime('now'))
```

**Indexes:**
- `(company_id, project_id)` — list approvals per project
- `(task_id)` — get approvals for an activity
- `(approver_user_id, status)` — "My pending approvals" query
- `(approver_department_id, status)` — department pending approvals
- `(company_id, status)` — company-wide pending count

**Relationships:**
```
project_tasks (1) ──── (N) activity_approval_requests
users (1) ──── (N) activity_approval_requests (as requested_by)
users (1) ──── (N) activity_approval_requests (as approver_user_id)
departments (1) ──── (N) activity_approval_requests (as approver_department_id)
```

**Key Design Decisions:**
- One approval request per submission attempt. If rejected and resubmitted, a NEW approval request is created.
- Full history preserved — every request/decision is immutable once decided.
- `approver_user_id` can be NULL initially if approval is department-level (any user in that department can approve).
- `approver_department_id` identifies which department is responsible for approval.

### 3.6 NEW TABLE: `activity_evidence_requirements`

```
activity_evidence_requirements
├── id TEXT PRIMARY KEY
├── company_id TEXT NOT NULL
├── project_id TEXT NOT NULL → projects(id) CASCADE
├── task_id TEXT NOT NULL → project_tasks(id) CASCADE
├── requirement_label TEXT NOT NULL
├── document_category TEXT NOT NULL
├── is_required INTEGER NOT NULL DEFAULT 1
├── is_satisfied INTEGER NOT NULL DEFAULT 0
├── satisfied_document_id TEXT → documents(id)
├── sort_order INTEGER NOT NULL DEFAULT 0
├── created_at TEXT NOT NULL DEFAULT (datetime('now'))
└── updated_at TEXT NOT NULL DEFAULT (datetime('now'))
```

**Indexes:**
- `(task_id)` — get all requirements for an activity
- `(project_id, is_required, is_satisfied)` — project-wide evidence completion query
- `(company_id, project_id)` — tenant-scoped queries

**Relationships:**
```
project_tasks (1) ──── (N) activity_evidence_requirements
documents (1) ──── (N) activity_evidence_requirements (as satisfied_document_id)
```

**Key Design Decisions:**
- Instantiated from `project_template_milestones.evidence_config` during project creation.
- `is_satisfied` updated when a document with matching category is uploaded to the activity.
- `satisfied_document_id` links to the specific document that satisfies the requirement.
- If the document is deleted, `is_satisfied` resets to 0 and `satisfied_document_id` becomes NULL.
- Activities without evidence requirements (empty evidence_config or NULL) have zero rows here and can be submitted freely.

### 3.7 Entity Relationship Summary

```
projects (1) ──── (N) project_tasks
                        │
                        ├──── (N) activity_approval_requests
                        ├──── (N) activity_evidence_requirements
                        ├──── (N) activity_assignment_history (existing)
                        ├──── (N) activity_communications (existing)
                        ├──── (N) documents (existing, via activity_id)
                        └──── (N) project_task_dependencies (existing)
```



---

## 4. Service Layer Design

### 4.1 Existing Services — Extensions

#### `activity-execution-service.ts` — Extensions

| Change | Description |
|--------|-------------|
| Add `'submitted'` to `TaskStatus` type | Type definition in `types.ts` |
| Update `STATUS_TRANSITIONS` map | Add `in_progress: [..., 'submitted']` and `submitted: ['completed', 'in_progress']` |
| Add submission validation | Before allowing transition to `submitted`, check evidence requirements |
| Update `getActivityDetail()` | Include `requires_approval`, `approval_status`, `evidence_status` in response |
| Update `updateActivityStatus()` | When transitioning to `submitted`: validate evidence, auto-create approval request if `requires_approval = true` |
| Update `updateActivityStatus()` | When transitioning to `completed`: verify approval is granted (if required) |

**New STATUS_TRANSITIONS:**
```typescript
const STATUS_TRANSITIONS: Record<TaskStatus, TaskStatus[]> = {
  not_started: ['in_progress', 'skipped', 'blocked'],
  in_progress: ['completed', 'submitted', 'blocked', 'not_started'],
  submitted:   ['completed', 'in_progress'],  // completed (after approval), in_progress (rejection/rework)
  completed:   ['in_progress'],
  skipped:     ['not_started'],
  blocked:     ['not_started', 'in_progress'],
};
```

**Submission rules:**
1. `in_progress → submitted` requires ALL required evidence to be satisfied (if evidence requirements exist)
2. `submitted → completed` requires approval to be `approved` (if `requires_approval = true`)
3. `submitted → completed` is direct if `requires_approval = false` (submission = completion)
4. `submitted → in_progress` happens when approval is rejected (rework)

#### `project-instance-service.ts` — Extensions

| Change | Description |
|--------|-------------|
| Template instantiation | Copy `requires_approval` and `approval_department_id` from milestone to task |
| Evidence instantiation | Parse `evidence_config` JSON and create `activity_evidence_requirements` rows |

#### `activity-planning-service.ts` — Extensions

| Change | Description |
|--------|-------------|
| `createManualActivity()` | Accept optional `requires_approval`, `approval_department_id`, `evidence_config` params |
| Evidence creation | When creating manual activity with evidence_config, insert evidence requirement rows |

### 4.2 New Service: `activity-approval-service.ts`

**Location:** `src/lib/project-instance/activity-approval-service.ts`

**Responsibilities:**
- Create approval request (triggered when activity transitions to `submitted`)
- Approve activity (transition approval to `approved`, auto-complete activity)
- Reject activity (transition approval to `rejected`, return activity to `in_progress`)
- List pending approvals (for a user, department, or project)
- Get approval history (for an activity)
- Validate approval permissions (only authorized approvers can decide)

**Exported Functions:**

```typescript
/** Create approval request when activity is submitted */
createApprovalRequest(db, companyId, input: CreateApprovalInput): Promise<ServiceResult<ApprovalRequest>>

/** Approve an activity — transitions approval to approved, activity to completed */
approveActivity(db, companyId, input: ApproveInput): Promise<ServiceResult<ApprovalDecision>>

/** Reject an activity — transitions approval to rejected, activity to in_progress */
rejectActivity(db, companyId, input: RejectInput): Promise<ServiceResult<ApprovalDecision>>

/** List pending approvals for a user or department */
listPendingApprovals(db, companyId, options: ListApprovalsOptions): Promise<ServiceResult<PaginatedResult<PendingApproval>>>

/** Get approval history for an activity */
getApprovalHistory(db, companyId, taskId: string): Promise<ServiceResult<ApprovalRequest[]>>

/** Check if current user can approve a specific activity */
canUserApprove(db, companyId, taskId: string, userId: string): Promise<boolean>
```

**Key Interfaces:**

```typescript
interface CreateApprovalInput {
  project_id: string;
  task_id: string;
  requested_by: string;  // user who submitted the activity
}

interface ApproveInput {
  approval_id: string;
  approver_user_id: string;
  remarks?: string;
}

interface RejectInput {
  approval_id: string;
  approver_user_id: string;
  remarks: string;  // Required — must explain rejection
}

interface ListApprovalsOptions {
  approver_user_id?: string;
  approver_department_id?: string;
  project_id?: string;
  status?: 'pending' | 'approved' | 'rejected';
  page?: number;
  per_page?: number;
}

interface PendingApproval {
  approval_id: string;
  task_id: string;
  task_name: string;
  task_code: string;
  project_id: string;
  project_name: string;
  project_number: string;
  requested_by_name: string;
  requested_at: string;
  // For approver context:
  activity_category: string | null;
  activity_priority: string;
}
```

**Business Rules:**
1. Only ONE pending approval per activity at a time. If activity is resubmitted after rejection, a new request replaces the old.
2. Approval resolves the approver: if `approver_user_id` is NULL on the task's config, resolve from `approval_department_id` → department primary owner.
3. When approved: activity auto-transitions `submitted → completed`, actual_finish recorded, project progress recalculated.
4. When rejected: activity auto-transitions `submitted → in_progress`, rejection reason stored, notification sent to assignee.
5. Approver MUST belong to the approval department OR be project owner/admin.

### 4.3 New Service: `activity-evidence-service.ts`

**Location:** `src/lib/project-instance/activity-evidence-service.ts`

**Responsibilities:**
- Get evidence requirements for an activity
- Validate evidence completion (all required items satisfied?)
- Link uploaded document to evidence requirement (auto-match by category)
- Unlink document from evidence requirement (when document deleted)
- Bulk check evidence status for multiple activities (grid display)

**Exported Functions:**

```typescript
/** Get evidence requirements for an activity */
getEvidenceRequirements(db, companyId, taskId: string): Promise<ServiceResult<EvidenceRequirement[]>>

/** Check if all required evidence is satisfied */
validateEvidenceCompletion(db, companyId, taskId: string): Promise<EvidenceValidationResult>

/** Link a document to an evidence requirement (called when document uploaded with matching category) */
satisfyEvidenceRequirement(db, companyId, requirementId: string, documentId: string): Promise<ServiceResult<void>>

/** Unlink a document from evidence (called when document deleted) */
unsatisfyEvidenceRequirement(db, companyId, documentId: string): Promise<ServiceResult<void>>

/** Bulk check evidence status for multiple tasks (for grid display) */
getEvidenceStatusBatch(db, companyId, taskIds: string[]): Promise<Map<string, EvidenceStatus>>

/** Create evidence requirements for a task (used during instantiation and manual creation) */
createEvidenceRequirements(db, companyId, taskId: string, projectId: string, config: EvidenceConfigItem[]): Promise<ServiceResult<void>>
```

**Key Interfaces:**

```typescript
interface EvidenceRequirement {
  id: string;
  task_id: string;
  requirement_label: string;
  document_category: string;
  is_required: boolean;
  is_satisfied: boolean;
  satisfied_document_id: string | null;
  satisfied_document_name: string | null;  // joined from documents table
  sort_order: number;
}

interface EvidenceValidationResult {
  is_complete: boolean;
  total_required: number;
  satisfied_required: number;
  missing: EvidenceRequirement[];  // unsatisfied required items
}

interface EvidenceStatus {
  total: number;
  satisfied: number;
  required_total: number;
  required_satisfied: number;
  is_complete: boolean;  // all required items satisfied
}

interface EvidenceConfigItem {
  label: string;
  category: string;
  required: boolean;
}

/** Versioned evidence config as stored in project_template_milestones.evidence_config */
interface EvidenceConfig {
  version?: number;  // Defaults to 1 if absent (backward compatibility)
  requirements: EvidenceConfigItem[];
}
```

**Business Rules:**
1. Evidence requirements are created at project instantiation (from template) or manual activity creation.
2. When a document is uploaded to an activity with `category` matching a requirement's `document_category`, auto-satisfy that requirement.
3. If multiple documents match the same category, the LATEST upload satisfies the requirement.
4. Deleting a document that satisfies a requirement resets it to unsatisfied.
5. Activities with NO evidence requirements (zero rows in table) pass validation automatically.
6. Submission (`in_progress → submitted`) MUST pass evidence validation first.

### 4.4 Service Interaction Diagram

```
User clicks "Submit Activity"
        │
        ▼
activity-execution-service.updateActivityStatus(status='submitted')
        │
        ├── 1. Validate status transition (in_progress → submitted allowed?)
        ├── 2. Enforce dependency constraints (all predecessors satisfied?)
        ├── 3. Call activity-evidence-service.validateEvidenceCompletion()
        │       └── Returns: { is_complete: true/false, missing: [...] }
        │       └── If NOT complete → return error with missing items
        ├── 4. Update project_tasks.status = 'submitted'
        ├── 5. Record timeline event
        ├── 6. IF requires_approval = true:
        │       └── Call activity-approval-service.createApprovalRequest()
        │               └── Resolve approver
        │               └── Insert approval_request
        │               └── Send notification to approver
        └── 7. IF requires_approval = false:
                └── Auto-transition to 'completed' (submission = completion)
                └── Record actual_finish
                └── Recalculate project progress
```

```
Approver clicks "Approve"
        │
        ▼
activity-approval-service.approveActivity()
        │
        ├── 1. Validate approver has permission
        ├── 2. Update approval_request.status = 'approved'
        ├── 3. Update approval_request.decided_at, decision_remarks
        ├── 4. Call activity-execution-service.updateActivityStatus(status='completed')
        │       └── Record actual_finish
        │       └── Recalculate project progress
        │       └── Record timeline event
        └── 5. Send notification to activity assignee ("Your work was approved")
```

```
Approver clicks "Reject"
        │
        ▼
activity-approval-service.rejectActivity()
        │
        ├── 1. Validate approver has permission
        ├── 2. Update approval_request.status = 'rejected'
        ├── 3. Update approval_request.decided_at, decision_remarks
        ├── 4. Call activity-execution-service.updateActivityStatus(status='in_progress')
        │       └── Record timeline event (rejection reason included)
        └── 5. Send notification to activity assignee ("Your work was rejected: <reason>")
```



---

## 5. API Design

### 5.1 New API: `/api/activity-approvals`

**File:** `src/pages/workspace/api/activity-approvals.ts`

#### GET Endpoints

| Query Params | Purpose | Response |
|-------------|---------|----------|
| `?task_id=<id>` | Get approval history for an activity | `{ approvals: ApprovalRequest[] }` |
| `?pending=true` | Get my pending approvals | `{ approvals: PendingApproval[], total: N, page: N }` |
| `?project_id=<id>&pending=true` | Pending approvals for a project | `{ approvals: PendingApproval[], total: N }` |
| `?project_id=<id>` | All approvals for a project | `{ approvals: ApprovalRequest[], total: N, page: N }` |

#### POST Endpoints (action-based)

| Action | Params | Description | Response |
|--------|--------|-------------|----------|
| `approve` | `approval_id`, `remarks?` | Approve pending request | `{ success: true, approval: {...}, activity_status: 'completed' }` |
| `reject` | `approval_id`, `remarks` (required) | Reject pending request | `{ success: true, approval: {...}, activity_status: 'in_progress' }` |

#### Permission Requirements

| Action | Permission |
|--------|-----------|
| GET (own approvals) | `projects:view` |
| GET (project approvals) | `projects:view` + project access |
| POST approve | `projects:edit` + user is authorized approver |
| POST reject | `projects:edit` + user is authorized approver |

#### Approver Authorization Logic

A user can approve an activity if ANY of:
1. User's `department_id` matches the activity's `approval_department_id`
2. User is the project owner (created_by or admin)
3. User has `admin` role in the company

### 5.2 New API: `/api/activity-evidence`

**File:** `src/pages/workspace/api/activity-evidence.ts`

#### GET Endpoints

| Query Params | Purpose | Response |
|-------------|---------|----------|
| `?task_id=<id>` | Get evidence requirements for an activity | `{ requirements: EvidenceRequirement[], validation: EvidenceValidationResult }` |
| `?project_id=<id>&summary=true` | Evidence summary for project (bulk) | `{ tasks: Map<task_id, EvidenceStatus> }` |

#### POST Endpoints (action-based)

| Action | Params | Description | Response |
|--------|--------|-------------|----------|
| `link_document` | `requirement_id`, `document_id` | Manually link a document to a requirement | `{ success: true, requirement: {...} }` |
| `unlink_document` | `requirement_id` | Unlink document from requirement | `{ success: true }` |

#### Permission Requirements

| Action | Permission |
|--------|-----------|
| GET | `projects:view` |
| POST link/unlink | `projects:edit` + activity assignee or admin |

**Auto-linking:** When a document is uploaded to an activity (via existing `/api/project-documents`), the document service will call `satisfyEvidenceRequirement()` if the document's category matches an unsatisfied requirement. This is a service-level integration, NOT a separate API call from the frontend.

### 5.3 Modified API: `/api/project-activities`

**File:** `src/pages/workspace/api/project-activities.ts`

#### GET Changes

| Change | Description |
|--------|-------------|
| Activity list response | Add `requires_approval`, `approval_status` (pending/approved/rejected/null), `evidence_complete` (bool) per activity |
| Activity detail response | Add `evidence_requirements[]`, `approval_history[]`, `can_submit` (bool), `can_approve` (bool) |

#### POST Changes

| Action | Change |
|--------|--------|
| `update_status` (to `submitted`) | Now validates evidence before allowing. Returns `{ error: 'evidence_incomplete', missing: [...] }` if not satisfied |
| `update_status` (to `completed`) | If `requires_approval`, verifies approval is granted. Returns `{ error: 'approval_required' }` if not approved |

### 5.4 Modified API: `/api/project-instances`

**File:** `src/pages/workspace/api/project-instances.ts`

| Change | Description |
|--------|-------------|
| `start_execution` action | Now also instantiates evidence requirements from template |
| Response | Include evidence_requirements_created count in generation summary |

### 5.5 Modified API: `/api/activity-planning`

**File:** `src/pages/workspace/api/activity-planning.ts`

| Change | Description |
|--------|-------------|
| `create_activity` action | Accept optional `requires_approval`, `approval_department_id`, `evidence_config` |
| Response | Include evidence requirements in creation result |

### 5.6 Modified API: `/api/project-template-milestones`

**File:** `src/pages/workspace/api/project-template-milestones.ts`

| Change | Description |
|--------|-------------|
| POST create milestone | Accept `requires_approval`, `approval_department_id`, `evidence_config` |
| PUT update milestone | Accept `requires_approval`, `approval_department_id`, `evidence_config` |
| GET milestone detail | Return `requires_approval`, `approval_department_id`, `evidence_config` |

### 5.7 Deprecated APIs

None. No existing APIs are deprecated. All changes are additive (new fields, new actions).



---

## 6. UI Design

### 6.1 Project Detail — Activities Grid

**File:** `src/pages/workspace/projects/[id]/index.astro`

**Changes to Activities Grid columns:**

| Column | Current | Phase 9 |
|--------|---------|---------|
| Status | Badge: not_started, in_progress, completed, skipped, blocked | Add: `submitted` badge (amber/orange) |
| Evidence | (new column) | Icon indicator: ✓ (all satisfied), ⚠ (incomplete), — (no requirements) |
| Approval | (new column) | Icon indicator: ⏳ (pending), ✓ (approved), ✗ (rejected), — (not required) |

**New status badge color:**
- `submitted` → Amber/Orange background (distinct from in_progress=blue and completed=green)

**Grid filter additions:**
- Status filter: add "Submitted" option
- New filter: "Needs My Approval" (shows activities where current user is the approver)

### 6.2 Activity Detail Drawer

**Current drawer sections:**
1. Header (name, status, priority)
2. Assignment (department, user)
3. Schedule (planned/actual dates)
4. Progress (percentage bar)
5. Dependencies (predecessors/successors)
6. Documents (attachment count + link)
7. Communication (reminder/escalation config)
8. Timeline (activity history)

**New sections (added between Documents and Communication):**

#### Evidence Requirements Section

```
┌─────────────────────────────────────────────┐
│ 📋 Evidence Requirements          2/3 ✓    │
├─────────────────────────────────────────────┤
│ ✓ Control Plan Document         plan.pdf    │
│ ✓ Inspection Report             FAIR.xlsx   │
│ ○ Supporting Photos (optional)    —         │
├─────────────────────────────────────────────┤
│ [Upload Document ▾]                         │
└─────────────────────────────────────────────┘
```

- Required items show ✓ (satisfied) or ● (unsatisfied, red)
- Optional items show ✓ (satisfied) or ○ (unsatisfied, grey)
- Clicking satisfied item opens/previews the linked document
- Upload button includes category selector dropdown matching evidence requirements
- Section hidden if activity has no evidence requirements

#### Approval Section

```
┌─────────────────────────────────────────────┐
│ ✅ Approval                     Approved    │
├─────────────────────────────────────────────┤
│ Approved by: Rajesh Patil (Quality)         │
│ Date: 2026-08-05 14:30                      │
│ Remarks: "Control plan compliant"           │
├─────────────────────────────────────────────┤
│ History:                                    │
│   2026-08-05 Approved (Rajesh)              │
│   2026-08-03 Rejected (Rajesh) "Missing..  │
│   2026-08-02 Submitted (Amit)              │
└─────────────────────────────────────────────┘
```

**States:**
- Not required: Section shows "No approval required" (grey text)
- Not yet submitted: Section shows "Submit activity to trigger approval"
- Pending: Shows ⏳ "Awaiting approval from [Department]" + approve/reject buttons (if user is approver)
- Approved: Shows ✅ with approver name, date, remarks
- Rejected: Shows ❌ with reason, "Activity returned to In Progress for rework"

#### Submit Button

```
┌─────────────────────────────────────────────┐
│ [Submit for Completion]  or  [Submit for Approval] │
└─────────────────────────────────────────────┘
```

- Shows "Submit for Approval" if `requires_approval = true`
- Shows "Submit for Completion" if `requires_approval = false`
- Button disabled if evidence requirements are incomplete (with tooltip showing missing items)
- Button only visible when activity is `in_progress`
- Button only visible to activity assignee or admin

#### Approve/Reject Buttons (for approvers)

```
┌─────────────────────────────────────────────┐
│ [Approve ✓]    [Reject ✗]                   │
│ Remarks: [________________________]          │
└─────────────────────────────────────────────┘
```

- Only visible when activity is `submitted` AND current user is authorized approver
- Reject requires remarks (minimum 10 characters)
- Approve remarks are optional

### 6.3 Settings — Project Template Milestones

**File:** `src/pages/workspace/settings/project-template-milestones.astro`

**Add to milestone edit form:**

```
┌─────────────────────────────────────────────┐
│ Submission & Approval                        │
├─────────────────────────────────────────────┤
│ □ Requires Approval                          │
│   Approval Department: [Dropdown ▾]          │
├─────────────────────────────────────────────┤
│ Evidence Requirements                        │
│ ┌─────────────────────────────────────────┐ │
│ │ 1. [Label: ___________] [Category: ___] │ │
│ │    ☑ Required                           │ │
│ │ 2. [Label: ___________] [Category: ___] │ │
│ │    ☑ Required                           │ │
│ │ [+ Add Evidence Requirement]            │ │
│ └─────────────────────────────────────────┘ │
└─────────────────────────────────────────────┘
```

- Approval department dropdown populated from company departments
- Evidence requirements are a dynamic list (add/remove rows)
- Category field is a free text input (not enum — supports any document categorization)
- Required checkbox per evidence item

### 6.4 Project Dashboard

**File:** `src/pages/workspace/projects/[id]/index.astro` (KPI section)

**New KPI widgets:**

| Widget | Content |
|--------|---------|
| Awaiting Approval | Count of activities in `submitted` status with pending approval |
| Evidence Progress | X/Y activities have complete evidence (for activities that require it) |

**Dashboard changes:**
- "Submitted" activities count in the status breakdown
- "Awaiting My Approval" badge in header if current user has pending approvals for this project

### 6.5 My Work / Queue Integration

**File:** `src/pages/workspace/queue/index.astro`

**Future integration point (not Phase 9 scope):** The work queue will eventually show "My Pending Approvals" as a tab. For Phase 9, approvals are accessed via the project detail page only.



---

## 7. Activity Lifecycle

### 7.1 Complete Status Machine

```
                    ┌──────────────────────────────────────┐
                    │          SYSTEM-CONTROLLED            │
                    │                                      │
                    │  blocked ←──── (dependency engine)   │
                    │     │                                │
                    │     ▼                                │
                    │  not_started ←── skipped             │
                    └──────│───────────────────────────────┘
                           │
                           ▼
                    ┌──────────────────────────────────────┐
                    │          USER-CONTROLLED              │
                    │                                      │
                    │  in_progress ────→ submitted          │
                    │     ▲                    │            │
                    │     │                    ▼            │
                    │     │              completed          │
                    │     │                    │            │
                    │     └── (rejected) ──────┘            │
                    └──────────────────────────────────────┘
```

### 7.2 Status Definitions

| Status | Meaning | Who Controls | Entry Conditions |
|--------|---------|--------------|------------------|
| `not_started` | Work has not begun | System (initial) / User (revert) | Default state, or reverted from in_progress |
| `in_progress` | Assignee is actively working | User (assignee) | Dependencies satisfied (FS/SS rules) |
| `submitted` | Assignee declares work done | User (assignee) | All required evidence satisfied |
| `completed` | Work is verified complete | System (approval) / User (direct) | Approval granted (if required), or direct submit (if no approval) |
| `skipped` | Activity intentionally bypassed | Admin/PM | Must be authorized (admin or project owner) |
| `blocked` | Cannot proceed due to dependencies | System (dependency engine) | Predecessor status changed causing block |

### 7.3 Transition Rules

| From | To | Trigger | Conditions |
|------|-----|---------|------------|
| `not_started` | `in_progress` | User starts work | Dependencies satisfied |
| `not_started` | `skipped` | Admin skips activity | Authorization required |
| `not_started` | `blocked` | System detects blocking dependency | Automatic |
| `in_progress` | `submitted` | User submits work | All required evidence satisfied |
| `in_progress` | `completed` | User completes (no submission workflow) | Activity has NO evidence requirements AND `requires_approval = false` |
| `in_progress` | `blocked` | System detects new blocking dependency | Automatic |
| `in_progress` | `not_started` | User reverts (abandon work) | Authorized |
| `submitted` | `completed` | Approval granted OR auto-complete | If `requires_approval = true`: approval must be granted. If `requires_approval = false`: immediate |
| `submitted` | `in_progress` | Approval rejected | Automatic on rejection |
| `completed` | `in_progress` | Re-open activity | Admin/PM authorized |
| `skipped` | `not_started` | Undo skip | Authorized |
| `blocked` | `not_started` | Blocking dependency resolved | Automatic |
| `blocked` | `in_progress` | Blocking dependency resolved (was previously started) | Automatic |

### 7.4 Direct Completion Path (Backward Compatible)

Activities that have NEITHER evidence requirements NOR approval requirements follow the existing direct path:

```
not_started → in_progress → completed
```

This preserves full backward compatibility. ALL existing activities (which have `requires_approval = 0` and zero evidence rows) continue to work exactly as before.

### 7.5 Submission Path (Phase 9 Enhancement)

Activities configured with evidence requirements and/or approval follow the submission path:

```
not_started → in_progress → submitted → completed
                                ↑            │
                                └── rejected ─┘
```

### 7.6 How the System Decides Which Path

```typescript
function getCompletionPath(task: ProjectTask): 'direct' | 'submission' {
  // If activity has evidence requirements OR requires approval,
  // it MUST go through submission
  if (task.requires_approval || hasEvidenceRequirements(task.id)) {
    return 'submission';
  }
  // Otherwise, direct completion (existing behavior)
  return 'direct';
}
```

**UI implication:** The Activity Detail Drawer shows:
- "Complete" button for direct-path activities (existing)
- "Submit" button for submission-path activities (new)

### 7.7 Timeline Events (New)

| Event Type | Trigger | Data |
|------------|---------|------|
| `activity.submitted` | User submits activity | { task_id, submitted_by } |
| `activity.approval_requested` | System creates approval request | { task_id, approver_department } |
| `activity.approved` | Approver approves | { task_id, approved_by, remarks } |
| `activity.rejected` | Approver rejects | { task_id, rejected_by, remarks, reason } |
| `activity.evidence_satisfied` | Document satisfies evidence | { task_id, requirement_label, document_id } |



---

## 8. Approval Framework

### 8.1 Design Principles

1. **Approvals are linked entities, NOT statuses.** The activity status machine remains clean (5+1 states). Approval lifecycle is tracked separately.
2. **One pending approval per activity.** No parallel approvals, no multi-level approval chains in v1.
3. **Full history preserved.** Every submission/approval/rejection is an immutable record.
4. **Template-driven.** Which activities need approval and who approves is defined in the template.
5. **Frozen at instantiation.** Changing template approval config does not affect existing projects.

### 8.2 Approval Lifecycle

```
Activity submitted (status = 'submitted')
        │
        ▼
Approval Request created (status = 'pending')
        │
        ├────────────────────────────────┐
        ▼                                ▼
    APPROVED                         REJECTED
        │                                │
        ▼                                ▼
Activity → completed              Activity → in_progress
Actual finish recorded            Rejection reason stored
Project progress updated          Notification to assignee
Notification to assignee          Assignee reworks
```

### 8.3 Approver Resolution

When an approval request is created, the system resolves WHO should approve:

```
1. Check task.approval_department_id
   │
   ├── If set → Find primary owner of that department
   │              (project_team_mappings WHERE department_id = X AND is_primary = 1)
   │              └── Set approver_user_id = resolved user
   │              └── Set approver_department_id = department
   │
   └── If NULL → Set approver_user_id = NULL (any admin can approve)
                  Set approver_department_id = NULL
```

**Fallback:** If the approval department has no primary owner in the project team, the request remains with `approver_user_id = NULL` and any project owner/admin can approve.

### 8.4 Who Can Approve

A user is authorized to decide (approve/reject) an approval request if ANY of:
1. `approval_request.approver_user_id = current_user.id` (explicitly resolved)
2. User belongs to `approval_request.approver_department_id` with role in project team
3. User is project owner (`projects.created_by = current_user.id`)
4. User has `admin` access_type in the company

### 8.5 Resubmission After Rejection

```
Activity: submitted → (rejected) → in_progress
        │
        ▼ (Assignee reworks, uploads new evidence)
        │
        ▼ Assignee clicks "Submit" again
        │
        ▼
New Approval Request created (previous request remains with status='rejected')
```

- Old approval request is NOT modified. It stays as a historical record.
- New approval request is created with fresh `requested_at`.
- The approval history shows the full trail: submitted → rejected → resubmitted → approved.

### 8.6 Notifications

| Event | Recipient | Channel |
|-------|-----------|---------|
| Activity submitted (approval needed) | Resolved approver | In-app + Email |
| Activity approved | Activity assignee | In-app + Email |
| Activity rejected | Activity assignee | In-app + Email |

Notifications use the existing Notification Engine and Email Queue infrastructure (Phase 8).

### 8.7 Edge Cases

| Scenario | Behavior |
|----------|----------|
| Approver is unassigned from project | Any admin can approve. Request stays pending. |
| Approval department deleted | Request stays pending. Any admin can approve. |
| Activity resubmitted while previous approval is still pending | Previous pending request is auto-cancelled (set to 'rejected' with system remarks). New request created. |
| Admin force-completes a submitted activity | Bypass approval. Activity → completed directly. Approval request auto-cancelled. |
| Activity with approval reverted from completed to in_progress | Approval history preserved. No new approval needed until next submission. |



---

## 9. Evidence Framework

### 9.1 Design Principles

1. **Template-driven.** Evidence requirements are defined on template milestones and instantiated at project creation.
2. **Category-based matching.** Documents satisfy requirements by matching `document_category` to `evidence_requirement.document_category`.
3. **Validation gates submission.** Cannot submit an activity unless all required evidence is satisfied.
4. **Non-destructive.** Deleting a document unsatisfies the requirement but does not delete the requirement itself.
5. **Optional evidence.** Requirements can be `is_required = false` (nice-to-have, tracked but not blocking).

### 9.2 Evidence Configuration (Template Level)

Stored as JSON on `project_template_milestones.evidence_config`:

#### Version 1 Schema (Current)

```json
{
  "version": 1,
  "requirements": [
    {
      "label": "Control Plan Document",
      "category": "control_plan",
      "required": true
    },
    {
      "label": "First Article Inspection Report",
      "category": "inspection_report",
      "required": true
    },
    {
      "label": "Process Photos",
      "category": "photos",
      "required": false
    }
  ]
}
```

#### Schema Version Contract

| Field | Type | Required | Description |
|-------|------|----------|-------------|
| `version` | number | No* | Schema version. Defaults to 1 if absent. |
| `requirements` | array | Yes | List of evidence requirement definitions |
| `requirements[].label` | string | Yes | User-facing display text (free text) |
| `requirements[].category` | string | Yes | Machine-readable identifier for document matching (lowercase, underscore-separated) |
| `requirements[].required` | boolean | Yes | Whether this item blocks submission |

*\* `version` is technically optional for backward compatibility, but SHOULD be included in all new configurations.*

#### Backward Compatibility — Legacy Array Format

Before schema versioning was introduced, `evidence_config` was stored as a plain JSON array:

```json
[
  { "label": "Control Plan Document", "category": "control_plan", "required": true }
]
```

This legacy format MUST continue to work. The parser handles both formats transparently.

#### Parser Specification

The evidence config parser MUST implement the following logic:

```typescript
function parseEvidenceConfig(raw: string | null): EvidenceConfigItem[] {
  if (!raw) return [];

  const parsed = JSON.parse(raw);

  // Legacy format: plain array (no version field)
  if (Array.isArray(parsed)) {
    return parsed as EvidenceConfigItem[];
  }

  // Versioned format: object with version and requirements
  if (typeof parsed === 'object' && parsed !== null) {
    const version = parsed.version ?? 1;  // Default to version 1 if absent

    switch (version) {
      case 1:
        return (parsed.requirements || []) as EvidenceConfigItem[];
      default:
        // Unknown future version — attempt best-effort parse of requirements array
        // This allows forward compatibility: a v2 config with extra fields
        // can still be read by a v1 parser (extra fields are ignored)
        return (parsed.requirements || []) as EvidenceConfigItem[];
    }
  }

  return [];
}
```

**Parser rules:**
1. `null` or empty string → return empty array (no requirements)
2. JSON array → treat as Version 1 legacy format (array of requirement items)
3. JSON object without `version` → treat as Version 1 (read `requirements` array)
4. JSON object with `version: 1` → read `requirements` array
5. JSON object with unknown version → best-effort: read `requirements` array, ignore unknown fields
6. Invalid JSON or unexpected structure → return empty array (fail-safe, log warning)

#### Future Version Considerations

Version 1 defines the minimal requirement properties (`label`, `category`, `required`). Future versions may add properties such as:

| Property | Purpose | Version |
|----------|---------|---------|
| `minimum_files` | Require N documents matching this category | Future |
| `allowed_extensions` | Restrict to specific file types (e.g., `.pdf`, `.dwg`) | Future |
| `maximum_file_size` | Per-file size limit in bytes | Future |
| `minimum_photo_count` | Minimum number of photo uploads required | Future |
| `requires_signature` | Document must contain digital signature | Future |
| `mandatory_remarks` | Submitter must add remarks when satisfying this requirement | Future |
| `validation_rules` | Custom validation expressions | Future |
| `ai_validation` | AI-assisted content verification config | Future |
| `metadata` | Arbitrary key-value pairs for custom extensions | Future |

**Forward compatibility guarantee:** Adding new properties to a requirement item in a future version will NOT break the Version 1 parser — extra fields are simply ignored during instantiation. Only the fields defined in Version 1 (`label`, `category`, `required`) are read and instantiated into `activity_evidence_requirements` rows.

**Rules:**
- `label` is user-facing display text (free text)
- `category` is a machine-readable identifier used for document matching (lowercase, underscore-separated)
- `required` determines whether this item blocks submission
- Order in the array determines `sort_order` in the instantiated requirements
- Empty array, NULL, or `{"version": 1, "requirements": []}` means "no evidence requirements" (activity can be submitted freely)

### 9.3 Evidence Instantiation (Project Creation)

During `project-instance-service.ts` template instantiation:

```
For each template milestone:
  1. Copy milestone to project_task (existing)
  2. Copy requires_approval, approval_department_id to project_task (new)
  3. IF evidence_config is not NULL and not empty:
     Call parseEvidenceConfig(evidence_config) → EvidenceConfigItem[]
     For each item in parsed array:
       INSERT INTO activity_evidence_requirements (
         id, company_id, project_id, task_id,
         requirement_label, document_category,
         is_required, is_satisfied=0,
         satisfied_document_id=NULL,
         sort_order
       )
```

### 9.4 Document Upload → Evidence Satisfaction

When a document is uploaded to an activity (existing flow via `documents/service.ts`):

```
1. Document uploaded with category (existing: documents.category field)
2. After successful upload, check:
   SELECT * FROM activity_evidence_requirements
   WHERE task_id = ? AND document_category = ? AND is_satisfied = 0
   LIMIT 1
3. IF found:
   UPDATE activity_evidence_requirements
   SET is_satisfied = 1, satisfied_document_id = ?, updated_at = datetime('now')
   WHERE id = ?
```

**Integration point:** The existing document upload flow in `documents/service.ts` will call `satisfyEvidenceRequirement()` after a successful upload. This is a 3-line addition to the existing upload function.

### 9.5 Document Deletion → Evidence Unsatisfaction

When a document is deleted (existing flow):

```
1. Before deleting document, check:
   SELECT * FROM activity_evidence_requirements
   WHERE satisfied_document_id = ?
2. IF found:
   UPDATE activity_evidence_requirements
   SET is_satisfied = 0, satisfied_document_id = NULL, updated_at = datetime('now')
   WHERE satisfied_document_id = ?
3. Proceed with document deletion (existing)
```

### 9.6 Submission Validation

When user attempts `in_progress → submitted`:

```
1. Load all evidence requirements WHERE task_id = ? AND is_required = 1
2. Count unsatisfied: WHERE is_satisfied = 0
3. IF unsatisfied_count > 0:
   Return error:
   {
     success: false,
     code: 'EVIDENCE_INCOMPLETE',
     error: 'Cannot submit: missing required evidence',
     missing: [
       { label: "Control Plan Document", category: "control_plan" },
       { label: "Inspection Report", category: "inspection_report" }
     ]
   }
4. ELSE: Allow transition
```

### 9.7 Manual Evidence Linking

Users can manually link an existing document to an evidence requirement:
- Use case: Document was uploaded before evidence requirements existed, or category was wrong
- API: `POST /api/activity-evidence { action: 'link_document', requirement_id, document_id }`
- Validation: Document must belong to the same activity (or project, if no activity scope)

### 9.8 Evidence for Manual Activities

When creating a manual activity via `activity-planning-service.ts`:
- User can optionally specify `evidence_config` (same JSON format as template)
- If provided, evidence requirements are instantiated immediately
- If not provided, activity has no evidence requirements (can be submitted freely)

### 9.9 Evidence Display States

| State | Visual | Meaning |
|-------|--------|---------|
| No requirements | — (dash) | Activity has no evidence requirements |
| All required satisfied | ✓ (green) | Ready to submit |
| Some missing | ⚠ 2/3 (amber) | Not ready to submit |
| None satisfied | ○ 0/3 (red) | No evidence uploaded yet |



---

## 10. Dependency Integration

### 10.1 How Dependencies Interact with Submission

The existing `enforceDependencyConstraints()` function checks predecessor status before allowing transitions. Phase 9 adds `submitted` as a status that does NOT satisfy dependency requirements.

**Rule:** A predecessor in `submitted` status does NOT unblock successors. Only `completed` or `skipped` satisfies FS/FF dependencies.

| Dependency Type | Successor Start Allowed? | Successor Complete Allowed? |
|----------------|--------------------------|----------------------------|
| FS | Predecessor must be `completed`/`skipped` | N/A (already checked at start) |
| SS | Predecessor must be `in_progress`/`submitted`/`completed`/`skipped` | N/A |
| FF | N/A | Predecessor must be `completed`/`skipped` |
| SF | N/A | Predecessor must be `in_progress`/`submitted`/`completed`/`skipped` |

**Key insight:** For SS and SF dependencies, `submitted` DOES count as "started" (the predecessor has progressed past not_started). But for FS and FF, `submitted` does NOT count as "finished" — only `completed` satisfies finish constraints.

### 10.2 Code Change in `enforceDependencyConstraints()`

```typescript
// Current
const isFinished = predStatus === 'completed' || predStatus === 'skipped';
const isStarted = predStatus === 'in_progress' || isFinished;

// Phase 9 update
const isFinished = predStatus === 'completed' || predStatus === 'skipped';
const isStarted = predStatus === 'in_progress' || predStatus === 'submitted' || isFinished;
```

This is a ONE-LINE change. The `submitted` status is treated as "work started but not yet finished." This correctly models reality: the work IS done from the assignee's perspective, but not yet verified/approved.

### 10.3 Cascade Effects

When an activity transitions to `completed` (after approval), the dependency engine should check if any blocked successors can now be unblocked. This is ALREADY handled by the existing `updateActivityStatus()` function which calls `recalculateProjectSchedule()` after status changes.

**No new cascade logic needed.** The existing scheduling recalculation handles this.

### 10.4 Submission Does Not Trigger Cascade

When an activity transitions to `submitted`, downstream successors with FS dependencies remain blocked. This is correct behavior:
- The work is not yet verified
- The approver may reject, sending it back to in_progress
- Only `completed` provides the guarantee that downstream work can begin

---

## 11. Future Compatibility

### 11.1 Project Module Framework

**How modules will work with this design:**

```
Module: Tool Development
  │
  │ Uses: activity-planning-service.createManualActivity()
  │
  ├── Creates: "Tool Design Review"
  │     requires_approval: true
  │     approval_department_id: quality_dept_id
  │     evidence_config: [{ label: "Design Drawing", category: "design_cad", required: true }]
  │
  ├── Creates: "Tool Manufacturing"
  │     requires_approval: false
  │     evidence_config: [{ label: "Tool Photo", category: "photos", required: true }]
  │
  └── Creates: "Tool Trial Report"
        requires_approval: true
        approval_department_id: quality_dept_id
        evidence_config: [{ label: "Trial Report", category: "trial_report", required: true }]
```

**Integration pattern:**
- Modules create activities using the EXISTING `createManualActivity()` function
- Modules pass `evidence_config` and `requires_approval` as parameters
- `evidence_config` accepts both the versioned object format (`{ version: 1, requirements: [...] }`) and the legacy array format (`[...]`)
- All execution (submission, approval, evidence validation) uses the common framework
- Modules do NOT implement their own approval or evidence systems
- Module-specific grouping: future `module_id` column on `project_tasks` (see §3 note)

**Note on `module_id`:** Phase 9 does NOT add `module_id` to `project_tasks`. This column will be added in the future Module Framework phase. The Phase 9 architecture is designed to be forward-compatible — adding `module_id` later requires zero changes to the approval or evidence system.

### 11.2 External Workspace

**How external users will interact:**

External users (customers, suppliers) will access project activities through a future External Workspace. The Phase 9 architecture supports this because:

1. Activities have clear ownership (`assigned_user_id`) — external users can be assigned
2. Evidence requirements define exactly what the external user must provide
3. Submission workflow creates a clear handoff point (external submits → internal approves)
4. Approval stays internal (only company users can approve)
5. Communication infrastructure (Phase 8) already supports external email delivery

**No Phase 9 changes needed for future External Workspace compatibility.**

### 11.3 Unified My Work

**How "My Work" aggregation will work:**

```sql
-- Future query for "My Pending Work"
SELECT pt.*, p.project_name, p.project_number
FROM project_tasks pt
JOIN projects p ON p.id = pt.project_id
WHERE pt.company_id = ?
  AND pt.assigned_user_id = ?
  AND pt.status IN ('not_started', 'in_progress')
ORDER BY pt.planned_finish ASC;

-- Future query for "My Pending Approvals"
SELECT aar.*, pt.task_name, p.project_name
FROM activity_approval_requests aar
JOIN project_tasks pt ON pt.id = aar.task_id
JOIN projects p ON p.id = aar.project_id
WHERE aar.company_id = ?
  AND (aar.approver_user_id = ? OR aar.approver_department_id IN (...user_departments...))
  AND aar.status = 'pending'
ORDER BY aar.requested_at ASC;
```

**Phase 9 creates the data structures that My Work will consume.** No future schema changes needed.

### 11.4 Milestone Readiness Engine

**How milestone readiness will calculate from activities:**

A milestone's readiness = function of its child activities' statuses:

```
Milestone "Tool Ready" readiness:
  - 3/5 activities completed
  - 1/5 submitted (awaiting approval)
  - 1/5 in progress
  = 60% complete, 80% submitted
```

**Phase 9 enables this because:**
- `submitted` status exists → can differentiate "done but unverified" from "still working"
- Evidence completion → can show "has evidence but not yet submitted"
- Approval status → can show "submitted and awaiting approval"

### 11.5 Risk Engine

**How the Risk Engine will consume Phase 9 data:**

Risk signals from Phase 9:
1. Activities `submitted` but approval pending for > N days = approval bottleneck risk
2. Activities with 0% evidence completion near due date = evidence risk
3. Multiple rejections on same activity = quality/rework risk
4. Activities blocked by submitted (not yet approved) predecessors = pipeline risk

**Phase 9 creates the data points. Risk Engine (future) consumes them.** No schema changes needed.



---

## 12. Risks

### 12.1 Architectural Risks

| Risk | Severity | Mitigation |
|------|----------|------------|
| Approval service creates tight coupling with execution service | Medium | Clean interface: approval service calls execution service's `updateActivityStatus()`. Execution service does NOT import approval service. Direction is one-way. |
| Evidence validation adds latency to status transitions | Low | Evidence check is a single indexed query (`task_id + is_required + is_satisfied`). O(1) with index. |
| JSON `evidence_config` on template milestones is not queryable | Low | JSON is only read during instantiation (parsed once). Runtime queries use the normalized `activity_evidence_requirements` table. |
| Future multi-level approvals may require schema redesign | Low | Current design supports one approval per submission. Multi-level is additive: add `approval_level` column and `sequence` to `activity_approval_requests`. No breaking change. |

### 12.2 Migration Risks

| Risk | Severity | Mitigation |
|------|----------|------------|
| ALTER TABLE on `project_tasks` (adding columns) | Low | All new columns have defaults. Existing data unaffected. Non-breaking. |
| ALTER TABLE on `project_template_milestones` | Low | All new columns have defaults (0, NULL). Existing templates continue working. |
| D1 SQLite CHECK constraint for `submitted` status | Medium | Use application-level enforcement via `STATUS_TRANSITIONS` map. Do NOT recreate the table. Existing CHECK allows any text that passes the original constraint — but `submitted` would be rejected by existing CHECK. **Solution:** Since D1 SQLite doesn't enforce CHECK constraints on ALTER-added rows in practice (only on table creation), test thoroughly. If CHECK blocks, use table recreation pattern from migration 097. |
| Large existing `project_tasks` tables | Low | ALTER TABLE ADD COLUMN in SQLite is O(1) — it modifies table metadata only, not existing rows. |

### 12.3 Performance Risks

| Risk | Severity | Mitigation |
|------|----------|------------|
| "My Pending Approvals" cross-project query | Medium | Compound index on `(approver_user_id, status)` ensures O(log n) lookup. Paginated. |
| Evidence status batch query for activities grid | Medium | Batch query with `IN (task_ids)` clause. Max 100 tasks per page (existing `MAX_PER_PAGE`). Single query with GROUP BY. |
| Approval notification volume | Low | One notification per submission. Same volume as existing assignment notifications. |
| Document upload triggering evidence check | Low | Single indexed lookup per upload. No cascade. |

### 12.4 Backward Compatibility Risks

| Risk | Severity | Mitigation |
|------|----------|------------|
| Existing activities (no approval, no evidence) | None | `requires_approval = 0` (default), zero evidence rows → direct completion path unchanged. |
| Existing templates (no approval config) | None | `requires_approval = 0` (default), `evidence_config = NULL` → instantiation unchanged. |
| Existing API consumers | None | All changes are additive. New fields in responses, new actions in POST. No fields removed. |
| Existing tests (2500+) | Low | No existing tests should break. `submitted` is a new status that existing tests never produce. New tests validate new behavior. |
| Status filter in UI | Low | Grid filter adds "Submitted" option. Existing filters continue to work. |

### 12.5 Operational Risks

| Risk | Severity | Mitigation |
|------|----------|------------|
| Approval bottleneck (approver doesn't respond) | Medium (business) | Use existing escalation infrastructure (Phase 8). Add "approval overdue" escalation trigger in future. |
| Evidence requirement misconfiguration in template | Low | Template validation preview (existing Phase 2.5) shows evidence config. Admin can edit templates. |
| Orphaned pending approvals (activity force-completed by admin) | Low | Admin force-complete auto-cancels pending approval with system remarks. |



---

## 13. Implementation Plan

### 13.1 Sub-Phase Structure

Phase 9 is divided into 5 sequential sub-phases. Each is independently testable and deployable.

---

### Phase 9.1 — Schema & Status Machine Extension

**Objective:** Add `submitted` status, approval/evidence columns to tables, create new tables.

**Files Affected:**
- `migrations/102_phase9_submission_approval_evidence.sql` (new)
- `src/lib/project-instance/types.ts` (extend TaskStatus)
- `src/lib/project-instance/activity-execution-service.ts` (update STATUS_TRANSITIONS)

**Scope:**
1. Migration: ALTER `project_template_milestones` (add requires_approval, approval_department_id, evidence_config)
2. Migration: ALTER `project_tasks` (add requires_approval, approval_department_id)
3. Migration: CREATE `activity_approval_requests`
4. Migration: CREATE `activity_evidence_requirements`
5. Update `TaskStatus` type to include `'submitted'`
6. Update `STATUS_TRANSITIONS` to include `submitted` transitions
7. Update `enforceDependencyConstraints()` to treat `submitted` as started-not-finished

**Testing Scope:**
- Migration applies cleanly on existing data
- Existing status transitions unchanged
- New `submitted` status transitions work
- Dependency enforcement treats `submitted` correctly (started but not finished)
- Backward compatibility: existing activities still follow direct path

**Rollback Impact:** Low. DROP new tables, remove new columns. No data loss.

---

### Phase 9.2 — Evidence Service & Integration

**Objective:** Build the evidence requirement system and integrate with document uploads.

**Files Affected:**
- `src/lib/project-instance/activity-evidence-service.ts` (new)
- `src/lib/project-instance/project-instance-service.ts` (extend instantiation)
- `src/lib/project-instance/activity-planning-service.ts` (extend manual creation)
- `src/lib/documents/service.ts` (add evidence satisfaction hook)
- `src/pages/workspace/api/activity-evidence.ts` (new API)

**Scope:**
1. Create `activity-evidence-service.ts` with all exported functions
2. Extend project instantiation to create evidence requirements from template
3. Extend manual activity creation to accept evidence_config
4. Hook document upload to auto-satisfy matching evidence requirements
5. Hook document deletion to auto-unsatisfy evidence requirements
6. Create `/api/activity-evidence` endpoint
7. Add submission validation: check evidence before allowing `in_progress → submitted`

**Testing Scope:**
- Evidence requirements created during project instantiation
- Evidence requirements created during manual activity creation
- Document upload auto-satisfies matching requirement
- Document deletion unsatisfies requirement
- Submission blocked when required evidence is missing
- Submission allowed when all required evidence is satisfied
- Activities without evidence requirements can submit freely
- Batch evidence status query returns correct data

**Rollback Impact:** Low. Delete new service file, revert hooks in document service. Evidence table data is orphaned but harmless.

---

### Phase 9.3 — Approval Service & Workflow

**Objective:** Build the approval lifecycle and integrate with activity status transitions.

**Files Affected:**
- `src/lib/project-instance/activity-approval-service.ts` (new)
- `src/lib/project-instance/activity-execution-service.ts` (extend submission to create approval)
- `src/pages/workspace/api/activity-approvals.ts` (new API)
- `src/lib/notifications/templates.ts` (add approval notification templates)

**Scope:**
1. Create `activity-approval-service.ts` with all exported functions
2. Extend `updateActivityStatus()`: when transitioning to `submitted` AND `requires_approval = true`, auto-create approval request
3. Implement approver resolution logic (department primary owner)
4. Implement approve action (approval → approved, activity → completed)
5. Implement reject action (approval → rejected, activity → in_progress)
6. Create `/api/activity-approvals` endpoint
7. Add approval notifications (submitted, approved, rejected)
8. Add timeline events for approval lifecycle
9. Validate: `submitted → completed` requires approval granted (if required)

**Testing Scope:**
- Approval request created on submission (when requires_approval = true)
- Approver correctly resolved from department
- Approve transitions activity to completed
- Reject transitions activity to in_progress
- Rejection reason is required
- Only authorized approvers can decide
- Resubmission creates new approval request
- Notifications sent on submit/approve/reject
- Timeline events recorded
- Activities without approval required go directly submitted → completed
- Pending approval list works (by user, by department, by project)

**Rollback Impact:** Medium. Approval service has integration with execution service. Revert execution service changes, delete approval service and API.

---

### Phase 9.4 — Template Configuration UI

**Objective:** Allow admins to configure approval and evidence requirements on template milestones.

**Files Affected:**
- `src/pages/workspace/settings/project-template-milestones.astro` (extend)
- `src/pages/workspace/api/project-template-milestones.ts` (extend)

**Scope:**
1. Add "Submission & Approval" section to milestone edit form
2. Add "Requires Approval" checkbox
3. Add "Approval Department" dropdown (populated from departments)
4. Add "Evidence Requirements" dynamic list (add/remove rows with label + category + required)
5. Save evidence_config as JSON on milestone
6. Display approval and evidence config in milestone detail view
7. Validate evidence_config format (max 20 items, label required, category required)

**Testing Scope:**
- Can enable/disable requires_approval on a milestone
- Can select approval department
- Can add/remove evidence requirements
- Evidence config saved as valid JSON
- Invalid config rejected (empty label, duplicate category)
- Existing milestones without config continue to display correctly

**Rollback Impact:** Low. UI-only changes. Revert template page. Data already saved is backward-compatible (defaults to no approval, no evidence).

---

### Phase 9.5 — Activity UI & Integration Testing

**Objective:** Complete the UI for submission, approval, and evidence in the activity detail drawer. End-to-end validation.

**Files Affected:**
- `src/pages/workspace/projects/[id]/index.astro` (extend activities grid + drawer)
- `public/js/activity-submission-ui.js` (new client JS)

**Scope:**
1. Add `submitted` status badge to activities grid
2. Add evidence indicator column to activities grid
3. Add approval indicator column to activities grid
4. Add Evidence Requirements section to activity detail drawer
5. Add Approval section to activity detail drawer
6. Add Submit button (conditional on path type)
7. Add Approve/Reject buttons (conditional on approver)
8. Add "Awaiting Approval" KPI to dashboard
9. Add "Submitted" to status filter dropdown
10. End-to-end integration testing (full lifecycle)

**Testing Scope:**
- Complete E2E: create project → start execution → work on activity → upload evidence → submit → approve → completed
- Complete E2E with rejection: submit → reject → rework → resubmit → approve
- Direct completion path still works (no evidence, no approval)
- Grid displays correct status badges and indicators
- Drawer shows correct sections based on activity config
- Submit button disabled when evidence incomplete
- Approve/reject only visible to authorized approvers
- Dashboard KPIs include submitted/approval counts
- Performance: grid loads in <500ms with evidence/approval data
- Regression: existing activity flows unchanged

**Rollback Impact:** Low. UI-only. Revert page changes. Backend continues working.

---

### 13.2 Implementation Order Rationale

```
9.1 (Schema) → 9.2 (Evidence) → 9.3 (Approval) → 9.4 (Template UI) → 9.5 (Activity UI)
```

**Why this order:**
1. Schema first — all other sub-phases depend on tables existing
2. Evidence before Approval — submission validation (evidence check) must work before approval can be triggered by submission
3. Approval after Evidence — approval is triggered by submission, which requires evidence validation
4. Template UI after services — UI needs working APIs to save/load config
5. Activity UI last — needs all services and APIs working to render correctly

### 13.3 Estimated Effort

| Sub-Phase | Estimated Duration | Complexity |
|-----------|-------------------|------------|
| 9.1 Schema & Status Machine | 1 session | Low |
| 9.2 Evidence Service | 2 sessions | Medium |
| 9.3 Approval Service | 2 sessions | Medium |
| 9.4 Template Configuration UI | 1 session | Low |
| 9.5 Activity UI & E2E | 2 sessions | Medium-High |

**Total:** ~8 sessions



---

## 14. Testing Strategy

### 14.1 Unit Tests

**New test files:**

| File | Coverage |
|------|----------|
| `tests/activity-evidence.test.ts` | Evidence service: create, satisfy, unsatisfy, validate, batch |
| `tests/activity-approval.test.ts` | Approval service: create, approve, reject, resolve approver, permissions |
| `tests/phase-9-status-machine.test.ts` | Extended status transitions, submitted state, dependency interaction |

**Test categories per service:**

**Evidence Service (~40 tests):**
- createEvidenceRequirements: from config, empty config, invalid config
- validateEvidenceCompletion: all satisfied, partial, none, no requirements
- satisfyEvidenceRequirement: match by category, duplicate category, already satisfied
- unsatisfyEvidenceRequirement: linked document deleted, unlinked document deleted
- getEvidenceStatusBatch: multiple tasks, mixed states, empty

**Approval Service (~50 tests):**
- createApprovalRequest: standard, department resolution, no approver fallback
- approveActivity: authorized user, state transition, progress recalculation, notifications
- rejectActivity: remarks required, state transition, notification to assignee
- listPendingApprovals: by user, by department, by project, pagination
- canUserApprove: department member, project owner, admin, unauthorized
- Edge cases: resubmission, force-complete cancels pending, approver removed

**Status Machine (~30 tests):**
- in_progress → submitted (with evidence satisfied)
- in_progress → submitted (evidence incomplete — blocked)
- submitted → completed (approval granted)
- submitted → completed (no approval required — auto)
- submitted → in_progress (rejected)
- submitted + dependency: predecessor submitted does NOT unblock FS successor
- submitted + dependency: predecessor submitted DOES satisfy SS requirement
- Direct path: in_progress → completed (no evidence, no approval)
- Backward compatibility: all existing transitions unchanged

### 14.2 Integration Tests

**New test file:** `tests/phase-9-integration.test.ts` (~60 tests)

| Scenario | What It Tests |
|----------|---------------|
| Template → Project instantiation with evidence | Evidence requirements created from template config |
| Template → Project instantiation with approval | Approval flags copied to project_tasks |
| Full lifecycle: evidence → submit → approve → complete | All services working together |
| Full lifecycle: evidence → submit → reject → rework → resubmit → approve | Rejection loop |
| Document upload satisfies evidence | Document service → evidence service integration |
| Document delete unsatisfies evidence | Deletion hook integration |
| Manual activity with evidence config | Planning service → evidence service integration |
| Approval notification delivery | Approval service → notification service integration |
| Approval with dependency cascade | Activity approval → dependency unblock → successor available |
| Mixed project: some activities with approval, some without | Correct path determination per activity |

### 14.3 Regression Tests

**Existing test files that MUST continue passing:**

| File | Tests | Risk |
|------|-------|------|
| `tests/activity-execution.test.ts` | ~80 | Status transitions unchanged for existing paths |
| `tests/activity-planning.test.ts` | ~70 | Manual creation backward-compatible |
| `tests/project-execution-e2e.test.ts` | ~100 | Full project lifecycle unchanged |
| `tests/activity-communication.test.ts` | ~51 | Communication unaffected |
| `tests/activity-ownership.test.ts` | ~40 | Assignment unaffected |
| `tests/project-instance.test.ts` | ~80 | Instantiation extended, not broken |
| `tests/dependency-engine.test.ts` | ~100 | Dependency logic extended (submitted = started) |
| `tests/scheduling-engine.test.ts` | ~100 | Scheduling unaffected |

**Regression strategy:** Run full test suite before and after each sub-phase. Zero regressions allowed.

### 14.4 Performance Tests

| Test | Target | Method |
|------|--------|--------|
| Evidence validation query | <5ms per activity | Indexed query on task_id |
| Batch evidence status (100 tasks) | <50ms | Single GROUP BY query |
| Pending approvals list (cross-project) | <30ms | Indexed on (approver_user_id, status) |
| Submission with evidence check | <100ms total | Sequential: validate + update + create approval |
| Activities grid with evidence/approval indicators | <200ms | Batch queries, no N+1 |
| Approval history for activity | <10ms | Indexed on task_id |

### 14.5 Edge Cases

| # | Edge Case | Expected Behavior |
|---|-----------|-------------------|
| 1 | Submit activity with no evidence requirements | Allowed immediately |
| 2 | Submit activity with only optional evidence (all unsatisfied) | Allowed (optional doesn't block) |
| 3 | Delete document that satisfies evidence, then try to submit | Blocked — evidence now incomplete |
| 4 | Upload document matching evidence category for wrong activity | No cross-activity satisfaction |
| 5 | Approver deleted from system while approval pending | Any admin can approve. Request stays pending. |
| 6 | Same user submits AND is the approver | Allowed (system doesn't enforce separation in v1) |
| 7 | Activity force-completed while approval pending | Pending approval auto-cancelled |
| 8 | Project put on_hold while approval pending | Approval stays pending. Resumed when project resumes. |
| 9 | Activity with parent_task_id (subactivity) has evidence requirements | Works identically — subactivities are project_tasks |
| 10 | Template milestone with 20 evidence requirements | All instantiated correctly. UI scrollable. |
| 11 | Concurrent submissions (race condition) | Only one can transition in_progress → submitted. Second gets "already submitted" error. |
| 12 | Re-open completed activity that had approval | History preserved. New submission creates new approval request. |
| 13 | Bulk project creation (many activities with evidence) | Evidence requirements created in batch INSERT. No N+1. |
| 14 | Activity with evidence and NO approval | Submission validates evidence, then auto-completes (no approval step) |

---

## 15. Architecture Validation

### 15.1 Design Principles Compliance

| Principle | Status | Evidence |
|-----------|--------|----------|
| project_tasks remains the universal execution unit | ✅ | No new execution table. All work tracked in project_tasks. |
| No new Work Item entity introduced | ✅ | Approval and evidence are LINKED entities, not replacement execution units. |
| No renaming of existing services or tables | ✅ | All extensions. No renames. |
| Approval is a separate linked entity | ✅ | `activity_approval_requests` is a separate table with own lifecycle. |
| Evidence requirements are template-driven | ✅ | Configured on `project_template_milestones.evidence_config`, instantiated at project creation. |
| Future Project Modules reuse project_tasks | ✅ | Modules will call `createManualActivity()` with evidence_config and requires_approval params. |
| Project Tracking remains orchestration layer | ✅ | Project status, progress, KPIs all calculated from project_tasks status. |

### 15.2 Architecture Rules Compliance

| Rule | Status |
|------|--------|
| Rule 1: Read architecture before work | ✅ This document IS the architecture |
| Rule 2: Never restart the architecture | ✅ Extends existing, no redesign |
| Rule 3: Continue from latest approved | ✅ Builds on Phase 8 frozen architecture |
| Rule 4: One engine at a time | ✅ Sequential sub-phases |
| Rule 5: Never bypass the roadmap | ✅ Phase 9 follows Phase 8 |
| Rule 6: No hardcoded business logic | ✅ All config is template-driven |
| Rule 7: Extend existing engines | ✅ Extends execution, document, notification engines |
| Rule 8: Template-driven | ✅ evidence_config and requires_approval on templates |
| Rule 9: Company-configurable | ✅ Each company's templates define their approval/evidence needs |
| Rule 10: Update architecture before implementation | ✅ This TDD precedes code |
| Rule 11: Record architecture decisions | ✅ Recorded below |
| Rule 12: Architecture is always current | ✅ This document updates the living architecture |

### 15.3 New Architecture Decisions (Phase 9)

| # | Date | Decision | Rationale |
|---|------|----------|-----------|
| 22 | 2026-08-07 | `submitted` is the ONLY new status added to project_tasks | Minimizes status machine complexity. All other lifecycle states (approval pending/granted/rejected) are tracked on linked entities. |
| 23 | 2026-08-07 | Approval is a separate table, not a status on project_tasks | Separation of concerns. Activity status = execution state. Approval = verification state. These are orthogonal. |
| 24 | 2026-08-07 | Evidence requirements are normalized (own table), not JSON on project_tasks | Enables querying, batch operations, document linking. JSON would require parsing per query. |
| 25 | 2026-08-07 | Evidence config stored as JSON on template milestones but normalized at instantiation | Template config is authored once (JSON is convenient). Runtime is queried repeatedly (normalized is efficient). Best of both worlds. |
| 26 | 2026-08-07 | Application-level status enforcement, not CHECK constraint recreation | D1/SQLite ALTER limitations. STATUS_TRANSITIONS map is the actual enforcement. Avoids risky table recreation. |
| 27 | 2026-08-07 | One approval per submission. No multi-level approval chains in v1. | Simplicity. Multi-level can be added later by introducing `approval_level` column. Does not require schema redesign. |
| 28 | 2026-08-07 | Activities without evidence/approval requirements follow the existing direct path (in_progress → completed) | Full backward compatibility. Existing projects and activities are completely unaffected. |
| 29 | 2026-08-07 | Evidence config JSON uses explicit schema versioning (`{ "version": 1, "requirements": [...] }`) | Future-proofs the schema for additional properties (minimum_files, allowed_extensions, validation_rules, AI validation, etc.) without breaking existing templates. Parser defaults to Version 1 when version field is absent, ensuring backward compatibility with any legacy array format. |
| 30 | 2026-08-07 | Version 1 evidence model is one-document-per-requirement (1:1). No many-to-many. | Simplicity for v1. If future requirements (minimum_files, minimum_photo_count, grouped evidence) demand multiple documents per requirement, Version 2 will introduce a junction table (`activity_evidence_links`) mapping N documents to 1 requirement. The current `satisfied_document_id` column on `activity_evidence_requirements` remains frozen for v1. Migration path: add junction table, deprecate direct column, backfill. No schema redesign needed now. |
| 31 | 2026-08-07 | An Activity may have many Approval Requests over its lifetime, but only ONE active (Pending) Approval Request at any given time. | Preserves full audit history (every submission/rejection/approval is an immutable record) while preventing conflicting concurrent approvals. Enforced at service layer in `createApprovalRequest()` — rejects creation if a pending request already exists. Resubmission after rejection creates a NEW request; the old rejected request remains as historical record. |

### 15.4 Pre-Implementation Checklist

Before writing any code, confirm:

- [ ] This TDD is reviewed and approved
- [ ] Phase 8 is frozen and all 2500+ tests pass
- [ ] No pending migrations affect `project_tasks` or `project_template_milestones`
- [ ] The D1 SQLite CHECK constraint behavior is tested (does ALTER ADD COLUMN bypass existing CHECK on other columns?)
- [ ] Template milestone UI currently works (baseline for regression)
- [ ] Activity detail drawer currently works (baseline for regression)

### 15.5 Open Questions (None Blocking)

| # | Question | Impact | Recommendation |
|---|----------|--------|----------------|
| 1 | Should approval SLA (max days to decide) be configurable? | Future escalation integration | Defer to post-Phase 9. Use existing escalation infrastructure later. |
| 2 | Should evidence categories be predefined per company or free-text? | Template UX only | Free-text in v1. Predefined list is a future admin UI enhancement. |
| 3 | Should approvers see the evidence documents inline in the approval view? | UX quality | Yes — display evidence in approval context. Implement in Phase 9.5 UI. |

### 15.6 Final Validation Summary

Phase 9 introduces **responsible execution** through three precise extensions:

1. **Submission** — One new status (`submitted`) that formalizes "I'm done, verify my work"
2. **Evidence** — Template-driven document requirements that gate submission
3. **Approval** — Linked verification entity that gates completion

These three extensions transform the platform from "track what's happening" to "ensure what's happening meets standards" — without redesigning any existing architecture.

**The architecture is frozen. Implementation may begin.**

---

## Document History

| Date | Version | Change |
|------|---------|--------|
| 2026-08-07 | 1.0 | Initial TDD created. Architecture frozen for implementation. |
| 2026-08-07 | 1.1 | Evidence config JSON schema versioning added (Decision #29). Parser specification documented. No database or runtime changes. |
| 2026-08-07 | 1.2 | Decision #30: Documented that Version 1 evidence model is 1:1 (one document per requirement). Future Version 2 may evolve to many-to-many via `activity_evidence_links` junction table. Current implementation frozen. |
| 2026-08-07 | 1.3 | Decision #31: An Activity may have many Approval Requests over its lifetime, but only one active (Pending) at any given time. Codifies the invariant already enforced in Phase 9.3 implementation. |

