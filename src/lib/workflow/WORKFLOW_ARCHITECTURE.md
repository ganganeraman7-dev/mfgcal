# MfgCal RFQ Tracker — Workflow Engine Architecture v1.0

## 1. State Machine Diagram

```
                    ┌───────────────┐
                    │  RFQ Received │  Owner: BD
                    └───────┬───────┘
                            │ Assign Dev Engineer + Set Targets
                            ▼
                    ┌───────────────────┐
                    │  RFQ Preparation  │  Owner: Development
                    └───────┬───────────┘
                            │ Dev remarks + fields + attachments verified
                            ▼
              ┌─────────────────────────────────┐
              │       Department Reviews         │  Owner: Development
              │                                  │
              │  ┌──────────┐  ┌──────────────┐ │
              │  │ Mfg Eng  │  │ Tool Eng     │ │
              │  └──────────┘  └──────────────┘ │
              │  ┌──────────┐  ┌──────────────┐ │
              │  │ Material │  │ Sourcing     │ │
              │  └──────────┘  └──────────────┘ │
              │                                  │
              │  ALL tasks must = 'completed'    │
              └───────────────┬─────────────────┘
                              │
                              ▼
              ┌─────────────────────────────┐
              │  Development Consolidation   │  Owner: Development
              └─────────────┬───────────────┘
                            │ Consolidated report ready
                            ▼
              ┌─────────────────────┐
              │   Pricing Review    │  Owner: Customer Pricing
              └─────────┬───────────┘
                        │ All cost sections complete
                        ▼
              ┌─────────────────────┐
              │  Management Review  │  Owner: Management
              └─────────┬───────────┘
                        │
            ┌───────────┼──────────────┐
            │           │              │
            ▼           ▼              ▼
       [Approve]   [Reject]      [Rework]
            │           │              │
            ▼           └──────┬───────┘
  ┌──────────────────┐         │
  │ Quote Preparation│         ▼
  │  Owner: Pricing  │  ┌──────────────┐
  └────────┬─────────┘  │Pricing Review│ (loop back)
           │             └──────────────┘
           │ Quotation uploaded
           ▼
  ┌──────────────────┐
  │  Quote Submitted │  Owner: BD
  └────────┬─────────┘
           │
     ┌─────┼─────┬──────────┐
     ▼     ▼     ▼          ▼
  [Won]  [Lost] [Hold]  [Cancelled]
```

## 2. Workflow Rules Matrix

### RFQ Status Transitions

| From | To | Owner | Entry Conditions |
|------|----|----|------|
| rfq_received | rfq_preparation | BD | Customer assigned, RFQ number generated, received date set, due date set, development engineer assigned |
| rfq_preparation | department_reviews | DEV | Development remarks complete, mandatory fields complete, attachments verified, department targets set |
| department_reviews | development_consolidation | DEV | ALL mandatory department tasks status = 'completed' |
| development_consolidation | pricing_review | DEV | Consolidation report marked complete |
| pricing_review | management_review | PRICING | All costing sections completed (material, process, tool, BOP, packaging, logistics, overhead, profit, target) |
| management_review | quote_preparation | MGMT | Management action = 'approve' |
| management_review | pricing_review | MGMT | Management action = 'reject' or 'rework' (reason mandatory) |
| quote_preparation | quote_submitted | PRICING | Quotation document uploaded |
| quote_submitted | won | BD | Outcome recorded |
| quote_submitted | lost | BD | Outcome + loss reason recorded |
| quote_submitted | hold | BD | Reason recorded |
| quote_submitted | cancelled | BD | Reason recorded |
| hold | quote_submitted | MGMT | Reactivation approved |

### Department Task Transitions

| From | To | Conditions | System Actions |
|------|----|-----------|----------------|
| assigned | in_progress | User starts work | Record start_date |
| in_progress | completed | Remarks mandatory | Record completion_date, calculate SLA |
| in_progress | clarification_requested | Reason mandatory | Pause SLA, notify assigner |
| in_progress | rejected | Category + reason + remarks mandatory | Notify assigner, route back |
| clarification_requested | in_progress | Clarification provided | Resume SLA timer |
| overdue | in_progress | User resumes | Continue tracking |
| overdue | completed | Remarks mandatory | Record with delay |
| revision_pending | assigned | New revision inputs received | Reset task for rework |

---

## 3. Validation Rules

### Stage Skip Prevention
- Every transition is validated against `VALID_TRANSITIONS` map
- No direct jump from `rfq_received` to `pricing_review` (must traverse all intermediate stages)
- Terminal states (`won`, `lost`, `cancelled`) have no outgoing transitions

### Owner Enforcement
- Each stage has exactly one owning department (`STAGE_OWNER` map)
- Only the owning department (or ADMIN) can advance the RFQ from that stage
- Wrong-department attempts are rejected with explicit error message

### Entry Condition Gates
- `buildRfqContext()` queries the database for real-time condition data
- Conditions are checked BEFORE the transition executes
- Failed conditions return specific error messages listing what's missing

### Immutability Rules
- Completed revisions cannot be edited
- Submitted quotations cannot be modified
- Audit logs cannot be deleted or updated
- Status history is append-only

---

## 4. Escalation Rules

| Overdue Days | Action | Recipient |
|---|---|---|
| 1 | Email notification | Assigned user |
| 3 | Email notification | Department head (assigned_by) |
| 5 | Email notification | Management department |
| 7 | Critical escalation | Management + Admin + all stakeholders |

### Escalation Implementation
- Cloudflare Cron Worker runs daily
- Queries `rfq_department_tasks WHERE target_date < now() AND status NOT IN ('completed', 'rejected', 'revision_pending')`
- Calculates overdue_days per task
- Applies highest matching escalation rule
- Creates notification + queues email
- Updates task status to 'overdue' if not already


---

## 5. SLA Logic

### Metrics Calculated

| Metric | Formula | Stored |
|--------|---------|--------|
| Task Age | today - assigned_date | Computed at query time |
| RFQ Age | today - rfq_received_date | `rfqs.rfq_age_days` (updated by cron) |
| Overdue Days | today - target_date (if not completed) | Computed at query time |
| Completion Time | actual_completion_date - assigned_date | Computed on completion |
| Department Delay | actual_completion_date - target_date (if late) | Computed on completion |
| Cycle Time | outcome_date - rfq_received_date | Computed for won/lost RFQs |

### SLA Timer Behavior

| Event | Timer |
|-------|-------|
| Task assigned | Timer starts |
| Task in_progress | Timer continues |
| Clarification requested | Timer **pauses** |
| Clarification resolved | Timer **resumes** |
| Task completed | Timer stops |
| Revision pending | Timer **pauses** |
| Revision inputs received | Timer **resets** (new cycle) |

---

## 6. Rejection Logic

### Flow
```
Department User → Rejects Task → Routes to assigned_by (Development)
                                        │
                                        ▼
                                Development reviews rejection
                                        │
                         ┌──────────────┼──────────────┐
                         ▼              ▼              ▼
                    Reassign       Request more    Accept rejection
                    to same        info from       (escalate to BD)
                    dept           customer
```

### Mandatory Fields for Rejection
1. `rejection_category` (from predefined list)
2. `rejection_reason` (free text, non-empty)
3. `remarks` (detailed explanation)

### Rejection Categories
| Value | Display |
|-------|---------|
| technical_not_feasible | Technical Not Feasible |
| capacity_not_available | Capacity Not Available |
| material_not_available | Material Not Available |
| supplier_not_available | Supplier Not Available |
| customer_information_missing | Customer Information Missing |
| commercially_not_viable | Commercially Not Viable |
| other | Other |

### System Actions on Rejection
1. Task status → `rejected`
2. Notification created for `assigned_by` user
3. Email queued for `assigned_by` user
4. Activity log entry created
5. RFQ cannot advance until rejection is resolved

---

## 7. Clarification Logic

### Flow
```
Department User → Requests Clarification → Routes to assigned_by
                                                    │
                                                    ▼
                                           Assigner provides info
                                           (via comment or document)
                                                    │
                                                    ▼
                                           Task returns to in_progress
```

### Rules
- SLA timer pauses when clarification is requested
- SLA timer resumes when task moves back to in_progress
- Clarification reason is mandatory
- Previous owner is notified immediately
- Clarification thread tracked via `rfq_comments`

---

## 8. Revision Logic

### Trigger
Customer issues new revision (L1→L2, Rev A→Rev B)

### Who Can Create
Only Business Development (or Admin)

### Required Fields
1. Customer revision reference (e.g., "L2")
2. Revision reason (free text)
3. Affected departments (multi-select)
4. Revision documents (attached)

### System Actions
1. Create `rfq_revisions` record with `revision_status = 'pending'`
2. Increment `rfqs.revision_count`
3. Update `rfqs.customer_revision`
4. Mark affected department tasks → `revision_pending`
5. Unaffected department tasks remain `completed`
6. Create audit log entry
7. Notify all affected department users

### Immutability
- Previous revision data is NEVER overwritten
- Each revision is a separate record
- Historical task completions are preserved (reference which revision they were done under)

---

## 9. Database Relationships (Workflow-Specific)

```
rfqs.current_status ←── enforced by state machine (VALID_TRANSITIONS)
     │
     ├── rfq_status_history (append-only log of every status change)
     │
     ├── rfq_department_targets (SLA targets per department)
     │        │
     │        └── rfq_department_tasks (actual work items)
     │                 │
     │                 ├── status transitions (VALID_TASK_TRANSITIONS)
     │                 ├── notifications (on assign, reject, clarify, overdue)
     │                 └── email_queue (on assign, escalation)
     │
     ├── rfq_revisions (append-only revision history)
     │
     ├── rfq_activity_logs (every action logged)
     │
     └── rfq_outcomes (1:1, terminal state data)
```

---

## 10. API Specifications

### POST /api/rfq/transition
Advance RFQ to next status.
```typescript
Request: { rfq_id: string; to_status: RfqStatus; reason?: string }
Response: { success: boolean; errors: string[] }
```
Validates: transition legality, department ownership, entry conditions.

### POST /api/rfq/task/transition
Change task status.
```typescript
Request: { task_id: string; to_status: TaskStatus; remarks?: string; rejection_category?: string; rejection_reason?: string; clarification_reason?: string }
Response: { success: boolean; errors: string[] }
```
Validates: task transition legality, required fields per target status.

### POST /api/rfq/management-action
Management approve/reject/rework.
```typescript
Request: { rfq_id: string; action: 'approve' | 'reject' | 'rework'; reason?: string }
Response: { success: boolean; errors: string[] }
```
Validates: RFQ must be in management_review. Reason mandatory for reject/rework.

### POST /api/rfq/revision
Create customer revision.
```typescript
Request: { rfq_id: string; customer_revision: string; revision_reason: string; affected_departments: DepartmentCode[]; has_documents: boolean }
Response: { success: boolean; errors: string[]; revision_number?: number }
```
Validates: BD only, all fields required, at least one affected department.

### POST /api/rfq/outcome
Record won/lost/hold/cancelled.
```typescript
Request: { rfq_id: string; outcome: 'won'|'lost'|'hold'|'cancelled'; loss_reason?: string; business_value?: number }
Response: { success: boolean; errors: string[] }
```
Validates: RFQ must be in quote_submitted. BD only.

---

## 11. File Manifest

| File | Purpose |
|---|---|
| `src/lib/workflow/types.ts` | State machine definitions, valid transitions, enums |
| `src/lib/workflow/validation.ts` | All validation rules (transition, entry conditions, task, revision) |
| `src/lib/workflow/service.ts` | Execution layer (transition + audit + side effects) |
| `src/lib/workflow/escalation.ts` | SLA calculation + escalation cron logic |
| `src/lib/workflow/WORKFLOW_ARCHITECTURE.md` | This document |

---

## 12. Enforcement Guarantees

| Rule | Enforcement |
|---|---|
| No stage skipping | `VALID_TRANSITIONS` map checked before every transition |
| No manual status changes | Status only changes via `transitionRfqStatus()` service function |
| No deleting workflow history | No DELETE endpoints on status_history or activity_logs |
| No editing completed revisions | Revision records are insert-only, no UPDATE |
| No editing submitted quotations | Attachment with category='quotation' immutable after quote_submitted |
| No deleting audit records | No DELETE on rfq_activity_logs at any application layer |
| Department ownership enforced | `STAGE_OWNER` checked on every transition attempt |
| Entry conditions enforced | `validateEntryConditions()` checked before execution |
| Task field requirements enforced | `validateTaskTransition()` checks mandatory fields per status |
| Revision creation restricted | Only BD department can invoke `createRevision()` |
