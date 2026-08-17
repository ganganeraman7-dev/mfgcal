# Phase 10.8 Audit — Project Activity Email/Notification Flow

**Date:** 2026-08-09
**Status:** AUDIT COMPLETE — Implementation NOT started
**Scope:** Inspect existing architecture, identify gaps, recommend trigger points

---

## 1. Existing Email/Notification Architecture

### Two Parallel Systems

| System | Scope | Tables | Service |
|--------|-------|--------|---------|
| **RFQ Notifications** | RFQ lifecycle (25 types) | `notifications`, `email_queue`, `rfq_communications` | `src/lib/notifications/` (service.ts, templates.ts, cron.ts, types.ts) |
| **Activity Communications** | Project activity lifecycle | `activity_communications`, `activity_communication_recipients`, `email_queue` | `src/lib/project-instance/activity-*-service.ts` |

Both systems share a single `email_queue` table for outbound email, processed by one cron worker via Brevo API.

### Email Queue Pipeline

```
Service → INSERT email_queue (status='pending')
    ↓
Cron (every cycle) → SELECT 50 pending/retrying
    ↓
Brevo API → success → status='sent' / failure → retry (max 3) → 'failed'
    ↓
Phase 8.4 sync → activity_communication_recipients.email_status updated
```

### Activity Communication Architecture (Phase 8.x)

| Phase | Feature | Service File |
|-------|---------|--------------|
| 8.1 | Communication foundation (tables, types) | `activity-communication-service.ts` |
| 8.2 | Reminders (cron-based, before due date) | `activity-reminder-processor.ts` |
| 8.3 | Escalations (cron-based, after due date) | `activity-escalation-processor.ts` |
| 8.4 | Email delivery status sync + recovery | `activity-email-delivery-service.ts` |
| 8.5 | Assignment/reassignment notifications | `activity-assignment-notification-service.ts` |

### Idempotency

Both systems use idempotency keys:
- RFQ: `rfq_communications.auto_event_key`
- Activity: `activity_communications.idempotency_key` (UNIQUE constraint)
- Format: `auto:{project_id}:{task_id}:{type}:{event_id}`

---

## 2. What Phase 10.7 Currently Supports

### Assignment Notification (Phase 8.5) — WORKS

When a user is assigned to an activity:
- **In-App notification** created with title + message + link
- **Email queued** with full HTML template via `email_queue`
- **Idempotent** via `assignment_history_id`
- **Tenant isolated** (company_id enforced)

### Assignment Email Includes

| Field | Included? |
|-------|-----------|
| Project name/number | ✅ |
| Activity name | ✅ |
| Department | ✅ |
| Planned Start | ✅ |
| Planned Finish (Target) | ✅ |
| Priority | ✅ |
| Status | ✅ |
| **Project Deadline** | ❌ NOT INCLUDED |
| **Dependencies** | ❌ NOT INCLUDED |
| **Direct Activity Workspace Link** | ❌ WRONG — links to `#activities` hash |

### Reassignment (Phase 8.5) — WORKS

- Old user: in-app only ("Activity Reassigned")
- New user: in-app + email (full details)
- Same-user reassignment: no-op (correct)

### Unassignment — WORKS

- Old user: in-app only ("Activity Unassigned")
- No email sent (correct)

---

## 3. What Is Missing

### CRITICAL: Dependency-Ready Notification — DOES NOT EXIST

**Scenario:** Engineering Review completes → Manufacturing Review becomes eligible.

**Current behavior:** After `updateActivityStatus()` sets status='completed':
1. `recalculateProjectProgress()` — recounts project completion %
2. `recalculateProjectSchedule()` — recalculates successor forecast dates
3. **NO successor notification** — the Manufacturing Review assignee is never told

**After `approveActivity()`:** Directly sets status='completed' via SQL UPDATE.
1. Recalculates project progress
2. **Does NOT call recalculateProjectSchedule()**
3. **No successor notification**

The function `checkActivityEligibility()` exists and correctly evaluates whether a task CAN start (checks all predecessors), but it is **read-only** — used for UI display only, never triggers notifications.

### Missing Notification Fields

| Gap | Impact |
|-----|--------|
| **Project Deadline** not in email | User cannot distinguish "my activity finishes Aug 15" from "project deadline Sep 30" |
| **Dependency info** not in email | User doesn't know WHY they're receiving the notification |
| **Wrong link target** | Links to `/workspace/projects/{id}#activities` (Project Overview) instead of `/workspace/projects/{id}/activities/{activityId}` (Activity Workspace) |

---

## 4. Exact Trigger Point for Assignment Notification

**Current trigger:** `activity-ownership-service.ts` → after successful ownership mutation

```
reassignActivity() / autoAssignActivities() / repairProjectAssignments()
    ↓
dispatchAssignmentNotification() or createBulkAssignmentNotifications()
    ↓
createAssignmentNotification() / createReassignmentNotification() / createUnassignmentNotification()
    ↓
activity_communications + activity_communication_recipients + email_queue
```

**Correct location:** The notification fires at the domain service layer (not UI). ✅

---

## 5. Exact Trigger Point for Dependency-Ready Notification

**Does not exist.** Must be added.

### Recommended Trigger Points (2 paths to 'completed'):

#### Path A: `updateActivityStatus()` in `activity-execution-service.ts`

After the status update succeeds and `recalculateProjectSchedule()` runs:
```
// PROPOSED insertion point (line ~857, after recalculateProjectSchedule)
if (input.new_status === 'completed' || input.new_status === 'skipped') {
  await notifyEligibleSuccessors(db, companyId, input.task_id, task.project_id);
}
```

#### Path B: `approveActivity()` in `activity-approval-service.ts`

After the task is set to 'completed':
```
// PROPOSED insertion point (after project progress recalculation)
await notifyEligibleSuccessors(db, companyId, approval.task_id, approval.project_id);
```

### Logic for `notifyEligibleSuccessors()`:

```
1. Query successor tasks: SELECT * FROM project_task_dependencies WHERE predecessor_task_id = {completed_task_id}
2. For each successor:
   a. Call checkActivityEligibility(successor_task_id)
   b. If can_start === true AND successor.status === 'not_started' AND successor.assigned_user_id IS NOT NULL:
      → Send dependency-ready notification to assigned_user_id
3. Idempotency key: auto:{project_id}:{successor_task_id}:dependency_ready:{predecessor_task_id}
```

---

## 6. Implementation Recommendation

### Should This Be Implemented Now?

| Item | Recommendation | Effort |
|------|---------------|--------|
| Fix link to Activity Workspace | ✅ **Implement now** (Phase 10.8) | Low — string change in 1 file |
| Add Project Deadline to assignment email | ✅ **Implement now** (Phase 10.8) | Low — query projects.deadline, add row |
| Dependency-Ready notification | ✅ **Implement now** (Phase 10.8) | Medium — new service function, 2 trigger points |
| Scheduling engine changes | ❌ Phase 11 | N/A — not part of notification |

**Rationale for implementing dependency-ready now:**
- The existing architecture (`activity-assignment-notification-service.ts`) already provides the pattern (communication + recipient + email_queue + idempotency)
- The existing `checkActivityEligibility()` already evaluates dependency state
- The trigger points are clear (2 paths to 'completed')
- The `activity_communications.communication_type` CHECK constraint needs one more value: `'dependency_ready'`
- No new tables, no new cron jobs, no new email systems needed
- Phase 11 (scheduling engine) does NOT overlap — it handles date recalculation, not notifications

---

## 7. Existing Templates/Services That Can Be Reused

| Reusable Asset | Location | How to Reuse |
|----------------|----------|--------------|
| `activity_communications` table | Migration 095/098 | Add `'dependency_ready'` to CHECK |
| `activity_communication_recipients` | Migration 095 | Same pattern |
| `email_queue` table | Shared table | Same INSERT pattern |
| `buildAssignmentEmailHtml()` pattern | `activity-assignment-notification-service.ts` | Copy pattern for new template |
| `queueAssignmentEmail()` helper | Same file | Reuse directly (or parameterize) |
| `createInAppNotification()` helper | Same file | Reuse directly |
| `loadAndValidateUser()` helper | Same file | Reuse directly |
| `checkActivityEligibility()` | `activity-execution-service.ts` | Call to determine successor readiness |
| `generateId()`, `nowISO()`, `escHtml()` | Shared across services | Reuse |
| Cron email processing | `src/lib/notifications/cron.ts` | Already handles all email_queue rows |
| Delivery status sync | `activity-email-delivery-service.ts` | Already handles activity emails |
| Recovery service | Same file | Already handles orphaned recipients |

---

## 8. Tests and Current Coverage

### Existing Test Coverage

| Test File | Phase | Covers |
|-----------|-------|--------|
| `activity-assignment-notifications.test.ts` | 8.5 | Assignment/reassignment/unassignment, idempotency, tenant isolation, email templates, recovery |
| `activity-email-delivery.test.ts` | 8.4 | Brevo acceptance → status sync, terminal failure handling |
| `activity-reminder-processor.test.ts` | 8.2 | Cron integration, dedup, email queue |
| `activity-escalation-processor.test.ts` | 8.3 | Escalation levels, recipient resolution, email queue |
| `phase-8-7-validation.test.ts` | 8.7 | Cross-phase validation, delivery service |

### Coverage Gaps (Against Required Tests from Audit Brief)

| # | Required Test | Status |
|---|--------------|--------|
| 1 | Assignment sends notification to assigned user | ✅ Covered |
| 2 | Assignment includes planned start date | ✅ Covered |
| 3 | Assignment includes target/finish date | ✅ Covered |
| 4 | Assignment includes project deadline | ❌ **NOT TESTED** — not implemented |
| 5 | Assignment includes Activity Workspace link | ❌ **WRONG** — tests verify `#activities` hash |
| 6 | Dependency predecessor incomplete → no "ready" notification | ❌ **NOT TESTED** — not implemented |
| 7 | Dependency predecessor completed → responsible user notified | ❌ **NOT TESTED** — not implemented |
| 8 | Only the assigned user receives the notification | ✅ Covered (single recipient) |
| 9 | Reassignment changes the recipient | ✅ Covered |
| 10 | Repeated dependency completion does not duplicate notification | ❌ **NOT TESTED** — not implemented (but idempotency pattern exists) |
| 11 | Cross-company isolation is preserved | ✅ Covered |
| 12 | Existing RFQ email behavior does not regress | ✅ Separate system, no changes |
| 13 | Existing notification behavior does not regress | ✅ Separate system, no changes |

---

## Summary of Findings

### ✅ What Works

1. Assignment notification architecture is solid (Phase 8.5)
2. Email queue + Brevo delivery pipeline is mature
3. Idempotency prevents duplicate notifications
4. Tenant isolation is enforced at every layer
5. Reassignment correctly changes the recipient
6. Notification is event-driven from domain service (not UI)
7. Communication failure never rolls back ownership mutations

### ❌ What's Missing

1. **Dependency-Ready notification** — completely absent
2. **Project Deadline** — not included in any activity email
3. **Activity Workspace deep link** — emails link to project overview, not the execution workspace
4. **Dependency context** — no predecessor info in any notification
5. **`approveActivity()` bypasses `updateActivityStatus()`** — any post-completion hooks added to updateActivityStatus won't fire for approved activities

### 📐 Architecture Constraints

- Activity communication types are enum-constrained: `CHECK(communication_type IN ('reminder', 'escalation', 'update', 'assignment', 'reassignment', 'unassignment'))`
- Adding `'dependency_ready'` requires another table recreation migration (same pattern as 098)
- Phase 9 services are frozen — no changes to status machine, evidence, or approval logic internals (only hook AFTER those operations)
- The `email_type` field in `email_queue` needs a new value: `'project_activity_dependency_ready'`

---

## Implementation Scope (If Approved)

### Changes Required:

1. **Migration 104:** Extend CHECK to include `'dependency_ready'`
2. **New function:** `notifyEligibleSuccessors()` in a new or existing service
3. **New email template:** `buildDependencyReadyEmailHtml()` with deadline + predecessor info
4. **Trigger insertion:** After completion in `updateActivityStatus()` AND `approveActivity()`
5. **Fix link:** Change `#activities` → `/activities/${taskId}` in assignment + dependency notifications
6. **Add deadline:** Query `projects.deadline` and include in all activity emails
7. **Tests:** 10+ new tests for dependency-ready flow + 3 fixes for existing gaps

### Does NOT Require:

- New tables
- New cron jobs
- New email service/provider
- Changes to scheduling engine
- Changes to RFQ notification system
- Changes to Phase 9 status machine/evidence/approval internals
