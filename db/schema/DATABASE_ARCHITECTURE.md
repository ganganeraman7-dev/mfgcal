# MfgCal RFQ Tracker — Database Architecture v1.0

## Entity Relationship Diagram (Text)

```
┌─────────────┐       ┌──────────────┐       ┌─────────────┐
│  companies  │───┐   │  departments │       │    roles    │
└─────────────┘   │   └──────────────┘       └─────────────┘
                  │          │                       │
                  │          │ department_id          │ role_id
                  │          ▼                       ▼
                  │   ┌─────────────┐
                  └──▶│    users    │
                      └─────────────┘
                            │
              ┌─────────────┼──────────────────────────────┐
              │             │                              │
              ▼             ▼                              ▼
       ┌───────────┐  ┌──────────────────┐    ┌──────────────────┐
       │ customers │  │      rfqs        │    │  notifications   │
       └───────────┘  └──────────────────┘    └──────────────────┘
              │             │
              │             │  rfq_id (1:N on all below)
              │             ├──────────────────────────────────┐
              │             │              │                    │
              ▼             ▼              ▼                    ▼
       ┌────────────┐ ┌───────────┐ ┌──────────────┐ ┌─────────────────┐
       │ rfq_       │ │ rfq_      │ │ rfq_dept_    │ │ rfq_dept_       │
       │ revisions  │ │ status_   │ │ targets      │ │ tasks           │
       └────────────┘ │ history   │ └──────────────┘ └─────────────────┘
                      └───────────┘
              │             │              │
              ▼             ▼              ▼
       ┌────────────┐ ┌───────────┐ ┌──────────────┐
       │ rfq_       │ │ rfq_      │ │ rfq_         │
       │ attachments│ │ comments  │ │ activity_logs│
       └────────────┘ └───────────┘ └──────────────┘
                                           │
                                           ▼
                                    ┌──────────────┐ ┌──────────────┐
                                    │ email_queue  │ │ rfq_outcomes │
                                    └──────────────┘ └──────────────┘
```

## Relationship Summary

| Parent | Child | Relationship | FK Column |
|--------|-------|-------------|-----------|
| companies | departments | 1:N | company_id |
| companies | roles | 1:N | company_id |
| companies | users | 1:N | company_id |
| companies | customers | 1:N | company_id |
| companies | rfqs | 1:N | company_id |
| departments | users | 1:N | department_id |
| roles | users | 1:N | role_id |
| customers | rfqs | 1:N | customer_id |
| users | rfqs | 1:N | rfq_owner_id, created_by |
| rfqs | rfq_revisions | 1:N | rfq_id |
| rfqs | rfq_department_targets | 1:N | rfq_id |
| rfqs | rfq_department_tasks | 1:N | rfq_id |
| rfqs | rfq_attachments | 1:N | rfq_id |
| rfqs | rfq_comments | 1:N | rfq_id |
| rfqs | rfq_activity_logs | 1:N | rfq_id |
| rfqs | rfq_status_history | 1:N | rfq_id |
| rfqs | rfq_outcomes | 1:1 | rfq_id (UNIQUE) |
| rfqs | notifications | 1:N | rfq_id |
| rfqs | email_queue | 1:N | rfq_id |

---

## Enum Definitions

### RFQ Priority
| Value | Display | Color | SLA Impact |
|-------|---------|-------|------------|
| low | Low | Gray | Standard SLA |
| normal | Normal | Blue | Standard SLA |
| high | High | Orange | SLA - 1 day |
| critical | Critical | Red | SLA - 2 days |

### RFQ Status (Pipeline)
| Value | Display | Owner | Next States |
|-------|---------|-------|-------------|
| new | RFQ Creation | Business Development | development |
| development | Development | Development Lead | parallel_review |
| parallel_review | Parallel Review | Mfg/Tool/Material/Sourcing | consolidation |
| consolidation | Consolidation | Development | customer_pricing |
| customer_pricing | Customer Pricing | Customer Pricing | management_review |
| management_review | Management Review | Management | quote_ready, customer_pricing (reject) |
| quote_ready | Quote Ready | BD | quote_sent |
| quote_sent | Quote Sent | BD | won, lost |
| won | Won | — (terminal) | — |
| lost | Lost | — (terminal) | — |
| hold | Hold | Management | any previous state |
| cancelled | Cancelled | Management | — (terminal) |

### Task Status
| Value | Display | Meaning |
|-------|---------|---------|
| assigned | Assigned | Task created, not yet started |
| in_progress | In Progress | User has started work |
| completed | Completed | Work done, submitted to assigner |
| clarification_requested | Clarification Requested | Needs input from assigning dept |
| rejected | Rejected | Output rejected, rework needed |
| overdue | Overdue | Past target_date, not completed |
| revision_pending | Revision Pending | Customer revision received, awaiting rework |

### Customer Type
| Value | Display |
|-------|---------|
| oem | OEM |
| tier1 | Tier-1 |
| tier2 | Tier-2 |
| other | Other |

### Manufacturing Process
| Value | Display |
|-------|---------|
| press_parts | Press Parts / Sheet Metal |
| injection_molding | Injection Molding |
| machining | Machining |
| fabrication | Fabrication |
| casting | Casting |
| tool_manufacturing | Tool Manufacturing |
| assembly | Assembly |
| other | Other |

### Attachment Category
| Value | Display | Uploaded By |
|-------|---------|-------------|
| customer_rfq | Customer RFQ | Business Development |
| 2d_drawing | 2D Drawing | Business Development |
| 3d_model | 3D Model | Business Development |
| step_file | STEP File | Business Development |
| process_feasibility | Process Feasibility | Manufacturing Engineering |
| tool_feasibility | Tool Feasibility | Tool Engineering |
| material_feasibility | Material Feasibility | Material |
| supplier_quote | Supplier Quote | Sourcing |
| cost_sheet | Cost Sheet | Customer Pricing |
| management_approval | Management Approval | Management |
| quotation | Quotation | Customer Pricing |
| general | General | Any |

---

## Multi-Tenancy Architecture

Every data table contains `company_id` as a mandatory non-null foreign key to `companies.id`.

**Enforcement rules:**
1. Every SELECT query MUST include `WHERE company_id = ?`
2. No cross-company JOINs permitted
3. UNIQUE constraints are scoped: `UNIQUE(company_id, field)` — not global uniqueness
4. Indexes include company_id as prefix for query optimization
5. CASCADE DELETE from companies propagates to all child data

**Data isolation guarantee:** A user in Company A can never see, modify, or reference data belonging to Company B, regardless of direct URL access or API manipulation.

---

## RFQ Number Generation

**Format:** `RFQ-YYYY-MM-XXXX`

**Algorithm:**
1. Read current month sequence from `rfq_number_sequence` table
2. Increment `last_seq` atomically
3. Format: `RFQ-{year}-{month}-{seq zero-padded to 4 digits}`
4. Store in `rfqs.internal_rfq_number` with UNIQUE constraint

**Rules:**
- Cannot be edited after creation
- Scoped per company per month
- Resets sequence per new month (January = 0001 again)
- Maximum 9999 RFQs per company per month

---

## RFQ Revision System

**Trigger:** Customer changes specification (e.g., L1 → L2)

**Process:**
1. BD creates revision record in `rfq_revisions`
2. `rfqs.revision_count` incremented
3. `rfqs.customer_revision` updated (e.g., 'L2')
4. Affected department tasks marked `revision_pending`
5. New tasks created for affected departments
6. Previous revision data preserved (never overwritten)
7. `affected_departments` stores JSON array of department IDs

**Immutability:** Previous revisions are read-only. History is append-only.

---

## RFQ Age Calculation

**Formula:** `rfq_age_days = TODAY - rfq_received_date`

**Implementation:** Computed at query time using SQLite:
```sql
CAST(julianday('now') - julianday(rfq_received_date) AS INTEGER)
```

The `rfq_age_days` column is denormalized for index/filter performance and updated by a daily cron job:
```sql
UPDATE rfqs SET rfq_age_days = CAST(julianday('now') - julianday(rfq_received_date) AS INTEGER)
WHERE current_status NOT IN ('won', 'lost', 'cancelled');
```


---

## Attachment Security Model

**Download restriction:** Only Management and Admin roles can download files.

**All other roles see:**
- File name
- File size
- Upload timestamp
- Uploader name
- Attachment category

**They CANNOT:**
- Download the file
- Preview file content
- Access the R2 storage URL

**Implementation:**
- R2 bucket has NO public access
- File access is mediated by a Worker endpoint
- Worker checks `user.role_id` against Management/Admin roles
- Download attempts by unauthorized users return 403
- `download_count` incremented only on successful downloads

---

## Department Rejection Flow

**When a department rejects a task:**
1. Task status → `rejected`
2. `rejection_reason` recorded
3. Notification sent to `assigned_by` user (Development)
4. Activity log entry created
5. Development user sees rejection in their dashboard
6. Development can reassign or send back with clarification

**Routing rule:** Rejection always routes back to the user/department that assigned the task.

---

## Clarification Flow

**When a department requests clarification:**
1. Task status → `clarification_requested`
2. `clarification_reason` recorded
3. Notification sent to `assigned_by` user (previous owner)
4. Previous owner responds via comment
5. Task status returns to `in_progress` after clarification provided

**Routing rule:** Clarification routes to the previous owner — the person who assigned the task.

---

## Audit Trail Architecture

`rfq_activity_logs` captures every meaningful state change:

| Action | Trigger | old_value | new_value |
|--------|---------|-----------|-----------|
| rfq.created | RFQ inserted | null | JSON of key fields |
| rfq.updated | Any field change | JSON of old fields | JSON of new fields |
| rfq.status_changed | Pipeline transition | {"status":"old"} | {"status":"new"} |
| rfq.archived | RFQ archived | {"is_archived":0} | {"is_archived":1} |
| rfq.revision_created | New revision | null | {"revision":N} |
| task.assigned | Task created | null | {"dept":"X","user":"Y"} |
| task.status_changed | Task status change | {"status":"old"} | {"status":"new"} |
| task.completed | Task marked complete | null | {"completed_at":"..."} |
| task.rejected | Task rejected | null | {"reason":"..."} |
| attachment.uploaded | File uploaded | null | {"file":"name","category":"X"} |
| attachment.downloaded | File downloaded | null | {"user":"X"} |
| comment.added | Comment created | null | {"text":"..."} |
| outcome.recorded | Won/Lost recorded | null | {"outcome":"won","value":N} |

**Immutability:** Audit logs cannot be deleted or modified. No DELETE/UPDATE on `rfq_activity_logs` at application level.

---

## Email Notification System

`email_queue` is a persistent job queue processed by a Cloudflare Cron Worker.

**Processing flow:**
1. Business logic inserts row with `status = 'pending'`
2. Cron worker picks `pending` emails (batch of 50)
3. Sends via Brevo API
4. Updates `status = 'sent'` and `sent_at`
5. On failure: `status = 'failed'` (retried next cycle, max 3 attempts)

**Email triggers:**
| email_type | Trigger | Recipients |
|---|---|---|
| rfq_created | BD creates RFQ | Development team |
| task_assigned | Task assigned | Assigned user |
| task_overdue | Task past target_date | Assigned user + assigner |
| review_completed | Dept completes task | Development |
| all_reviews_done | All 4 depts complete | Development |
| pricing_submitted | Pricing complete | Management |
| mgmt_approved | Management approves | BD + Pricing |
| mgmt_rejected | Management rejects | Pricing |
| quote_submitted | Quote sent to customer | Management + BD |
| rfq_overdue | Past quote_due_date | BD + assigned user |
| rfq_won | Outcome = won | All stakeholders |
| rfq_lost | Outcome = lost | All stakeholders |

---

## Index Strategy

**Primary access patterns and supporting indexes:**

| Query Pattern | Index Used |
|---|---|
| List RFQs by company + status | `idx_rfqs_status(company_id, current_status)` |
| List RFQs by due date (overdue check) | `idx_rfqs_due_date(company_id, quote_due_date)` |
| List tasks by user | `idx_rfq_dept_tasks_assigned(assigned_to)` |
| List tasks by department + status | `idx_rfq_dept_tasks_dept(company_id, department_id)` |
| Overdue tasks by date | `idx_rfq_dept_tasks_target(company_id, target_date)` |
| Unread notifications | `idx_notifications_user(user_id, is_read)` |
| Pending emails | `idx_email_queue_status(status)` |
| Activity log timeline | `idx_rfq_activity_logs_performed_at(company_id, performed_at)` |
| Customer lookup | `idx_customers_code(company_id, customer_code)` |
| RFQ search by number | `idx_rfqs_number(company_id, internal_rfq_number)` |

---

## Constraints Summary

| Table | Constraint | Type |
|---|---|---|
| companies | company_code | UNIQUE |
| departments | (company_id, department_code) | UNIQUE |
| roles | (company_id, role_name) | UNIQUE |
| users | email | UNIQUE (global) |
| users | (company_id, employee_code) | INDEX (soft unique) |
| customers | (company_id, customer_code) | UNIQUE |
| rfqs | (company_id, internal_rfq_number) | UNIQUE |
| rfq_revisions | (rfq_id, revision_number) | UNIQUE |
| rfq_department_targets | (rfq_id, department_id) | UNIQUE |
| rfq_outcomes | rfq_id | UNIQUE (1:1) |
| rfq_number_sequence | (company_id, year_month) | PRIMARY KEY |

---

## Foreign Key Cascade Strategy

| Parent Delete | Child Action | Rationale |
|---|---|---|
| companies DELETE | CASCADE all | Company removal removes all data |
| customers DELETE | RESTRICT | Cannot delete customer with RFQs |
| users DELETE | RESTRICT (on rfqs) | Cannot delete user who owns RFQs |
| users DELETE | SET NULL (on tasks) | Deactivated user's optional references cleared |
| users DELETE | CASCADE (notifications) | User's notifications deleted |
| rfqs DELETE | CASCADE | RFQ removal cascades to all child records |
| departments DELETE | RESTRICT | Cannot delete department with active tasks |
| revisions DELETE | SET NULL (on attachments) | Attachment remains even if revision removed |

---

## Performance Considerations

1. **Denormalized `rfq_age_days`** — Avoids computed column on every list query
2. **Denormalized `attachment_count` on tasks** — Avoids COUNT subquery in task lists
3. **Denormalized `revision_count` on rfqs** — Fast display without JOIN
4. **Compound indexes** — company_id first for tenant isolation, then filter column
5. **No JOINs across company boundaries** — Query planner benefits from company_id prefix
6. **Batch operations** — `db.batch()` for atomic multi-statement writes (D1 specific)

---

## File Locations

| File | Purpose |
|---|---|
| `db/schema/001_full_schema.sql` | Complete DDL (16 tables, indexes, constraints) |
| `db/schema/002_seed_data.sql` | Demo data for development/testing |
| `db/schema/types.ts` | TypeScript interfaces and enum types |
| `db/schema/DATABASE_ARCHITECTURE.md` | This document |
