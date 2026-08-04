# Phase 8 — Project Activity Notifications, Reminders, Escalations & Communication

**Status:** ✅ COMPLETE — Phase 8 FROZEN  
**Date:** 2026-08-04  
**Author:** Raman Gangane  
**Current Sub-Phase:** Phase 8.7 — COMPLETE ✅

---

## Overview

Phase 8 establishes the complete communication infrastructure for Project Activities, providing both automatic notifications (reminders, escalations) and manual communication actions (send reminder, escalate, send update) through a unified Activity Communication Layer.

### Conceptual Architecture

```
                  PROJECT ACTIVITY
                        │
          ┌─────────────┴─────────────┐
          │                           │
   AUTOMATIC ENGINE              MANUAL ACTION
          │                           │
   Due Reminder                 Send Reminder
   Overdue Escalation           Escalate
                                Send Update
          │                           │
          └─────────────┬─────────────┘
                        ↓
             Activity Communication Layer
                        ↓
              ┌─────────┴─────────┐
              ↓                   ↓
        In-App Notification    Email Queue
                                   ↓
                                 Brevo
                        ↓
              Communication History
```

---

## Sub-Phase Structure

---

### Phase 8.1 — Communication Foundation + Runtime Configuration + Idempotency

**Status:** ✅ COMPLETE (2026-08-03)

**Scope:**
- Runtime notification config columns on `project_tasks` (snapshot from template)
- `activity_communications` table — stores every communication event (automatic + manual)
- `activity_communication_recipients` table — TO/CC recipients with per-channel delivery tracking
- Idempotency system (deterministic deduplication for automatic events)
- Activity eligibility logic (completed/skipped excluded, blocked eligible)
- Automatic recipient resolution (reminder → assignee; escalation → assignee + dept owner)
- Working calendar integration for trigger date calculation
- Permission model (RBAC-based: reminder, escalate, update)
- Backward compatibility (existing activities unaffected, NULL = disabled)
- Template snapshot during project generation
- Comprehensive tests (51 tests)

**Deliverables:**
| File | Purpose |
|------|---------|
| `migrations/095_activity_communication.sql` | Schema: 3 ALTER TABLE + 2 CREATE TABLE |
| `src/lib/project-instance/activity-communication-service.ts` | Engine: 17 exported functions |
| `src/lib/project-instance/project-instance-service.ts` | Updated: notification config snapshot |
| `tests/activity-communication.test.ts` | 51 comprehensive tests |

---

### Phase 8.2 — Automatic Reminder Processor + Cron Integration

**Status:** ✅ COMPLETE (2026-08-03)

**Scope:**
- Extend existing notification cron to process project activity reminders
- Query activities where TODAY matches calculated reminder trigger date
- Check eligibility + idempotency before processing
- Create in-app notifications via existing `notifications` table
- Queue emails via existing `email_queue` table
- Update `delivery_status` on activity_communications
- Update recipient delivery statuses
- Handle schedule changes gracefully (recalculate trigger dates dynamically)
- No new cron — extend existing `processNotificationCron()`

**Dependencies:** Phase 8.1 ✅

---

### Phase 8.3 — Automatic Escalation Engine

**Status:** ✅ COMPLETE (2026-08-03)

**Scope:**
- Extend cron to process overdue escalations
- Query activities where TODAY matches calculated escalation trigger date
- Resolve escalation recipients (assignee + department primary owner)
- Apply idempotency (same overdue event only sent once per effective schedule)
- In-app notification + email queue for all escalation recipients
- Timeline event recording for audit trail
- Handle status changes (completed before escalation → cancel)

**Dependencies:** Phase 8.2

---

### Phase 8.4 — Brevo Email Templates + Delivery Integration

**Status:** ✅ COMPLETE (2026-08-03)

**Scope:**
- Activity-specific email templates for Brevo (reminder, escalation, update)
- Template variable rendering (activity name, project name, due date, overdue days, etc.)
- Delivery status tracking (queued → sent/failed via processEmailQueue)
- Email queue ↔ Activity Communication linkage (migration 096)
- Recovery of orphaned email queue items (pre-queue insertion failures)
- MfgCal-branded HTML email designs

**Deliverables:**
| File | Purpose |
|------|---------|
| `migrations/096_email_queue_communication_link.sql` | Schema: 3 ALTER TABLE (link columns + email_error) |
| `migrations/097_delivery_status_sent.sql` | Schema: Table recreation for CHECK constraint correction |
| `src/lib/project-instance/activity-email-delivery-service.ts` | Engine: delivery sync, aggregate recalculation, recovery, templates |
| `src/lib/notifications/cron.ts` | Updated: recovery + delivery status sync integration |
| `tests/activity-email-delivery.test.ts` | 74 comprehensive tests |

**Phase 8.4 Correctness Pass (2026-08-03):**

#### Correction 1: delivery_status 'delivered' → 'sent'

**Root Cause:** Original design used 'delivered' to mean "all channels processed successfully." This is semantically incorrect because Brevo API acceptance (HTTP 201) only means the email was SENT (provider accepted it for delivery). It does NOT confirm mailbox delivery. There are no Brevo delivery webhooks, bounce sync, or recipient confirmation.

**Previous State Model:**
```
pending → partial → delivered → failed
```

**Corrected State Model:**
```
pending → partial → sent → failed
```

**Definitions:**
| State | Meaning |
|-------|---------|
| `pending` | At least one requested channel is still pending/queued |
| `sent` | All requested channels completed successfully (Brevo accepted email; in-app notification created) |
| `partial` | At least one channel succeeded AND at least one reached terminal failure |
| `failed` | All requested channels reached terminal failure |
| `delivered` | **RESERVED** — future provider-confirmed delivery evidence only |

**Aggregation Algorithm:**
```
if any channel is pending/queued → 'pending'
else if all channels succeeded → 'sent'
else if all channels failed → 'failed'
else → 'partial'
```

**Migration 097:** Table recreation with `CHECK(delivery_status IN ('pending', 'partial', 'sent', 'failed'))`. Legacy 'delivered' rows converted to 'sent' via `CASE WHEN` in INSERT...SELECT.

#### Correction 2: Recovery Must Never Resurrect Terminal Emails

**Root Cause:** Original recovery query used `NOT EXISTS (... WHERE status NOT IN ('sent', 'failed'))` which only blocked recovery when an active/retrying queue row existed. If a terminal row existed (sent or failed), the filter excluded it from the subquery, NOT EXISTS returned TRUE, and recovery would create a duplicate queue row.

**Corrected Rule:** `NOT EXISTS (SELECT 1 FROM email_queue WHERE activity_communication_recipient_id = acr.id)` — ANY existing queue row (regardless of status) blocks recovery.

**Separation of Responsibility:**
- **Pre-queue failure** → Activity Email Recovery owns it (creates the missing queue row)
- **Post-queue failure** → Existing email_queue retry lifecycle owns it (3 retries then terminal)
- **Terminal queue failure** → Remains failed. No automatic resurrection.

**Recovery Invariant:** A recipient is recoverable ONLY when:
1. Email channel was requested
2. `recipient.email_status = 'queued'` (awaiting initial queueing)
3. NO email_queue row has EVER been created for that `activity_communication_recipient_id`

**Email Status Terminology:**
| Term | Meaning |
|------|---------|
| `queued` | Transport row created in email_queue, Brevo has NOT received it |
| `sent` | Brevo API accepted the email (provider accepted for delivery) |
| `delivered` | **RESERVED** — future provider-confirmed mailbox delivery |
| `failed` | Terminal transport failure after exhausting retries |

---

### Phase 8.5 — Assignment / Reassignment Notifications

**Status:** ✅ COMPLETE (2026-08-03)

**Scope:**
- Notification when an activity is assigned to a user
- Notification when an activity is reassigned
- Notification when a user is unassigned from an activity
- Uses existing notification dispatch pattern
- Timeline event integration
- Ownership state consistency across all mutation paths

**Dependencies:** Phase 8.1 ✅

**Deliverables:**
| File | Purpose |
|------|---------|
| `src/lib/project-instance/activity-assignment-notification-service.ts` | Notification dispatch: assignment, reassignment, unassignment |
| `src/lib/project-instance/activity-ownership-service.ts` | Fixed: assignment_status/action determination logic |
| `src/lib/project-instance/activity-execution-service.ts` | Fixed: updateActivityAssignment delegates to reassignActivity |
| `src/pages/workspace/api/project-activities.ts` | Fixed: permission parity (isOwnerOrAdmin for user changes) |
| `tests/activity-assignment-notifications.test.ts` | 77 notification tests |
| `tests/ownership-state-regression.test.ts` | 49 ownership-state regression tests (Cases A-R) |

**Phase 8.5 Correctness Pass (2026-08-03):**

#### Architecture Invariant: Ownership State Consistency

**Fundamental Invariant:**

```
assigned_user_id IS NOT NULL
  → assignment_status IN ('assigned', 'reassigned')

assigned_user_id IS NULL
  → assignment_status = 'unassigned'
```

ALL runtime ownership mutation paths MUST maintain this invariant atomically.

**Canonical Field Semantics:**

| Field | Type | Values | Meaning |
|-------|------|--------|---------|
| `assignment_source` | TEXT | `'auto'`, `'manual'` | How the CURRENT assignment was established |
| `assignment_status` | TEXT | `'assigned'`, `'unassigned'`, `'reassigned'` | Current ownership state |

**assignment_status semantics:**

| Value | Condition |
|-------|-----------|
| `'assigned'` | User assigned for the first time (auto or first manual) |
| `'reassigned'` | User changed from one user to a different user (manual) |
| `'unassigned'` | No user currently assigned |

**assignment_source semantics:**

| Value | When Used |
|-------|-----------|
| `'auto'` | Auto-assignment during execution start, repair, or department auto-resolution |
| `'manual'` | Any manual ownership mutation (reassign, manual assign, unassign) |

**activity_assignment_history.action values:**

| Action | Trigger |
|--------|---------|
| `'auto_assigned'` | Auto-assignment engine or repair resolves ownership |
| `'manual_assigned'` | Manual first assignment (NULL → User) |
| `'reassigned'` | Manual user change (User A → User B) |
| `'unassigned'` | Manual removal of user (User → NULL) |
| `'department_changed'` | Department changed without user change |

#### Ownership Mutation Paths (All Five)

| # | Function | Location | Source | Status Logic |
|---|----------|----------|--------|-------------|
| 1 | `autoAssignActivities()` | activity-ownership-service.ts | `'auto'` | `'assigned'` or `'unassigned'` |
| 2 | `reassignActivity()` | activity-ownership-service.ts | `'manual'` | `'assigned'`/`'reassigned'`/`'unassigned'` |
| 3 | `repairProjectOwnership()` | activity-ownership-service.ts | `'auto'` | `'assigned'` |
| 4 | `createManualActivity()` | activity-planning-service.ts | `'auto'`/`'manual'` | `'assigned'`/`'unassigned'` |
| 5 | `updateActivityAssignment()` | activity-execution-service.ts | Delegates to #2 | Same as #2 |

#### Root Cause & Fix

**Root Cause:** `updateActivityAssignment()` used dynamic SQL (`SET ${updates.join(', ')}`) that only updated `assigned_user_id` and `assigned_department` without touching `assignment_source`, `assignment_status`, or `assigned_department_id`. This left stale ownership state after mutations through the execution interface.

**Fix:** `updateActivityAssignment()` now delegates ALL ownership mutations to `reassignActivity()` from the ownership service. This ensures:
1. All five ownership fields are updated atomically in a single SQL statement
2. Assignment history is recorded consistently
3. Notifications are dispatched once (not duplicated)
4. Permission checks are consistent (isOwnerOrAdmin required for user changes)
5. Same-user no-ops are correctly detected and produce no side effects

**Permission Parity:** Both `update_assignment` and `reassign_activity` API actions now require `isOwnerOrAdmin` authorization for user assignment changes.

---

### Phase 8.6 — Activity Drawer Communication Center

**Status:** ✅ COMPLETE (2026-08-04)

**Scope:**
- **Automatic Rules** section in Activity Drawer
  - Display current reminder/escalation config
  - Edit reminder days before due
  - Edit escalation days after due
  - Enable/disable notifications
- **Manual Actions** in Activity Drawer
  - Send Reminder button → opens composer
  - Escalate button → opens composer
  - Send Update button → opens composer
- **Composer UI**
  - Recipient selector (TO/CC with add/remove)
  - Editable subject (pre-filled from template)
  - Editable message (pre-filled with context)
  - Channel selection (In-App / Email checkboxes)
  - Explicit Send button (not immediate on open)
- **Communication History** panel
  - Chronological list of all communications for the activity
  - Distinguishes automatic vs manual
  - Shows sender, recipients, delivery status
  - Links to full message content

**Dependencies:** Phase 8.1 ✅, Phase 8.4

---

### Phase 8.7 — Phase 8 E2E / Performance / Production Hardening + Sign-off

**Status:** ✅ COMPLETE (2026-08-04)

**Scope:**
- End-to-end integration validation (complete lifecycle, all communication types)
- Performance benchmark verification (pagination, batch limits, bounded recovery)
- Security hardening (tenant isolation, RBAC, XSS/injection, input validation)
- Architecture compliance audit (18 invariants verified)
- Production hardening (URL audit, secret audit, CSS regression, build verification)
- Defect discovery and fix (defense-in-depth tenant predicates, stale comment)
- Phase 8 final sign-off and architecture freeze

**Dependencies:** Phase 8.1–8.6 all complete ✅

**Deliverables:**
| File | Purpose |
|------|---------|
| `tests/phase-8-7-validation.test.ts` | 224 comprehensive validation tests |
| `src/lib/project-instance/activity-communication-service.ts` | Fix: added company_id to project_team_mappings query |
| `src/lib/project-instance/manual-communication-service.ts` | Fix: added company_id to project_team_mappings query |
| `src/lib/project-instance/activity-email-delivery-service.ts` | Fix: corrected stale recovery comment |

**Defects Discovered & Fixed:**

#### Defect 1: Missing company_id predicate in resolveEscalationRecipients

**Location:** `activity-communication-service.ts`, `resolveEscalationRecipients()`
**Root Cause:** `project_team_mappings` query used `WHERE project_id = ? AND department_id = ?` without explicit `AND company_id = ?`. Although `project_id` is already company-scoped, the defense-in-depth principle requires explicit tenant predicates on all queries involving `project_team_mappings`.
**Fix:** Added `AND company_id = ?` with corresponding bind parameter.
**Why tests missed it:** The query was functionally correct (project_id scopes to company). The missing predicate was a defense-in-depth gap, not a functional bug. Existing tests verified correct behavior but not the explicit query structure.

#### Defect 2: Missing company_id predicate in getAvailableRecipients

**Location:** `manual-communication-service.ts`, `getAvailableRecipients()`
**Root Cause:** Same pattern — first `project_team_mappings` query (department primary owner lookup) missing explicit `company_id`.
**Fix:** Added `AND company_id = ?` with corresponding bind parameter.
**Why tests missed it:** Same reasoning as Defect 1.

#### Defect 3: Stale recovery comment

**Location:** `activity-email-delivery-service.ts`, `recoverMissingEmailQueueItems()`
**Root Cause:** Comment said "No corresponding non-terminal email_queue row exists" but actual SQL correctly checks for ANY queue row (regardless of status). The comment was left from a pre-correction version.
**Fix:** Changed comment to "No corresponding email_queue row exists (ANY status blocks recovery)".
**Why tests missed it:** Comments are not executable code — functional behavior was already correct.

**Phase 8.7 Validation Results:**

| # | Category | Result |
|---|----------|--------|
| 1 | Complete E2E Lifecycle | ✅ PASS |
| 2 | Automatic Reminder E2E | ✅ PASS |
| 3 | Zero-Day Reminder | ✅ PASS |
| 4 | Automatic Escalation E2E | ✅ PASS |
| 5 | Zero-Day Escalation | ✅ PASS |
| 6 | Assignment E2E | ✅ PASS |
| 7 | Reassignment E2E | ✅ PASS |
| 8 | Unassignment E2E | ✅ PASS |
| 9 | Manual Assignment & Repair | ✅ PASS |
| 10 | Manual Reminder E2E | ✅ PASS |
| 11 | Manual Escalation E2E | ✅ PASS |
| 12 | Request Idempotency E2E | ✅ PASS |
| 13 | Email Success Lifecycle | ✅ PASS |
| 14 | Partial Delivery | ✅ PASS |
| 15 | Complete Failure | ✅ PASS |
| 16 | Pre-Queue Recovery | ✅ PASS |
| 17 | Post-Queue Ownership | ✅ PASS |
| 18 | Terminal Failure | ✅ PASS |
| 19 | In-App Only | ✅ PASS |
| 20 | Email Only | ✅ PASS |
| 21 | Both Channels | ✅ PASS |
| 22 | Terminal Activity | ✅ PASS |
| 23 | Terminal Project | ✅ PASS |
| 24 | notify_assignee Semantics | ✅ PASS |
| 25 | Schedule Change | ✅ PASS |
| 26 | Working Calendar | ✅ PASS |
| 27 | Timezone | ✅ PASS (IST UTC+5:30, date-only semantics) |
| 28 | Tenant Isolation | ✅ PASS |
| 29 | Defense-in-Depth | ✅ PASS (fixed) |
| 30 | RBAC Enforcement | ✅ PASS |
| 31 | XSS/Injection | ✅ PASS |
| 32 | Input Validation | ✅ PASS |
| 33 | History Performance | ✅ PASS (paginated, LIMIT/OFFSET) |
| 34 | Bulk Start Performance | ✅ PASS (batch notifications) |
| 35 | Reminder Performance | ✅ PASS (MAX_CANDIDATES_PER_CYCLE=500) |
| 36 | Escalation Performance | ✅ PASS (MAX_CANDIDATES_PER_CYCLE=500) |
| 37 | Recovery Performance | ✅ PASS (LIMIT 200) |
| 38 | Query Audit | ✅ PASS |
| 39 | Index Coverage | ✅ PASS |
| 40 | Email Queue Centralization | ✅ PASS |
| 41 | No Direct Brevo | ✅ PASS |
| 42 | Notification Audit | ✅ PASS |
| 43 | Delivered Terminology | ✅ PASS (none in runtime) |
| 44 | Communication Immutability | ✅ PASS |
| 45 | Cron Reentrancy | ✅ PASS |
| 46 | Failure Isolation | ✅ PASS |
| 47 | Observability | ✅ PASS |
| 48 | Secret/Config | ✅ PASS |
| 49 | Production URL | ✅ PASS |
| 50 | CSS Regression | ✅ PASS (5/5) |
| 51 | Production Build | ✅ PASS |
| 52 | Full Test Suite | ✅ PASS (3,309 tests, 0 failures) |

**Architecture Invariants (18/18 PASS):**

| # | Invariant | Status |
|---|-----------|--------|
| 1 | One Activity Communication system | ✅ PASS |
| 2 | One recipient system | ✅ PASS |
| 3 | One notification system | ✅ PASS |
| 4 | One email queue | ✅ PASS |
| 5 | One email processor | ✅ PASS |
| 6 | Automatic event idempotency deterministic | ✅ PASS |
| 7 | Manual event idempotency request-based | ✅ PASS |
| 8 | Email recovery handles pre-queue only | ✅ PASS |
| 9 | Queue owns post-insertion retry | ✅ PASS |
| 10 | Terminal failure not resurrected | ✅ PASS |
| 11 | Assignment ownership single authority | ✅ PASS |
| 12 | Communication never corrupts business state | ✅ PASS |
| 13 | Tenant isolation enforced | ✅ PASS |
| 14 | Working calendar used for business-day rules | ✅ PASS |
| 15 | Manual escalation allowed before overdue | ✅ PASS |
| 16 | Communication history immutable | ✅ PASS |
| 17 | Sent ≠ Delivered | ✅ PASS |
| 18 | Phase 8 does not directly send provider email | ✅ PASS |

**Performance Characteristics:**

| Benchmark | Limit | Approach |
|-----------|-------|----------|
| Communication History | 20 per page (default) | LIMIT/OFFSET pagination |
| Reminder Processor | 500 candidates/cycle | Single batch SQL query |
| Escalation Processor | 500 candidates/cycle | Single batch SQL query |
| Email Recovery | 200 orphans/cycle | Bounded batch with double-check |
| Bulk Assignment | Batch dispatch | createBulkAssignmentNotifications |

**Timezone Behavior:**
- All deadline date calculations use IST (UTC+5:30)
- `getCurrentBusinessDate()` converts server UTC → IST before extracting YYYY-MM-DD
- Idempotency keys use date-only strings (no time component)
- Consistent between reminder and escalation processors
- No timezone defect found

**Non-Blocking Known Limitations:**
1. `manual-communication-service.ts` immediate send section imports `sendEmail` for user-perceived instant delivery — this is acceptable (emails go through queue first, then immediate processing attempted)
2. Notification inserts are direct (not via a central dispatch function) — intentional per existing architecture
3. No delivery webhooks from Brevo — "sent" means provider accepted, not mailbox delivery confirmed

**Confirmation:**
- ✅ No feature creep added
- ✅ Phase 8.1–8.6 architecture remains FROZEN
- ✅ No new tables, columns, or schema changes
- ✅ No new cron jobs or queue systems
- ✅ No delivered terminology in runtime
- ✅ No direct Brevo API calls from Phase 8 feature code

---

## FINAL PHASE 8 STATUS

**Phase 8 — Project Activity Communication Architecture: ✅ COMPLETE & FROZEN**

| Sub-Phase | Status | Date |
|-----------|--------|------|
| 8.1 — Communication Foundation | ✅ FROZEN | 2026-08-03 |
| 8.2 — Automatic Reminder Processor | ✅ FROZEN | 2026-08-03 |
| 8.3 — Automatic Escalation Engine | ✅ FROZEN | 2026-08-03 |
| 8.4 — Email Delivery Integration | ✅ FROZEN | 2026-08-03 |
| 8.5 — Assignment Notifications | ✅ FROZEN | 2026-08-03 |
| 8.6 — Manual Communication Center | ✅ FROZEN | 2026-08-04 |
| 8.7 — E2E Validation & Sign-Off | ✅ COMPLETE | 2026-08-04 |

**Final Metrics:**
- 55 test files
- 3,309 tests passing
- 0 tests failing
- 2 defects discovered and fixed (defense-in-depth)
- 224 new Phase 8.7 validation tests
- 18/18 architecture invariants PASS
- Production build clean
- CSS regression 5/5

**Recommended Next Phase:** Phase 9 (scope TBD by product owner — suggested: Project Dashboard Analytics, Customer Portal, or Multi-Industry Templates)

---

## Dependency Graph

```
Phase 8.1 (Foundation) ─────┬──→ Phase 8.2 (Reminder Cron) ──→ Phase 8.3 (Escalation)
                            │                                         │
                            │                                         ↓
                            ├──→ Phase 8.5 (Assignment Notif)    Phase 8.4 (Email Templates)
                            │                                         │
                            └──→ Phase 8.6 (UI) ←─────────────────────┘
                                      │
                                      ↓
                               Phase 8.7 (Sign-off)
```

---

## Reused Infrastructure (No Duplication)

| Capability | Existing Engine | How Reused |
|------------|----------------|------------|
| In-app notifications | `notifications` table + `dispatch()` | Extended for project domain |
| Email delivery | `email_queue` → Brevo via `sendEmail()` | Same queue, same cron processor |
| Working calendar | `calendar-calculation-engine.ts` | `subtractWorkingDays` / `addWorkingDays` |
| Timeline audit | `project_timeline_events` via `recordTimelineEvent()` | Communication events recorded |
| Permission control | `rbac.ts` → `can(accessType, 'projects', perm)` | Leveraged for send/escalate |
| Team ownership | `project_team_mappings` | Escalation recipient resolution |
| Activity assignment | `activity-ownership-service.ts` | Assigned user = reminder target |

---

## Architecture Decisions (Phase 8)

### ADL-13: Dedicated Activity Communication Table (2026-08-03)

**Decision:** Create `activity_communications` + `activity_communication_recipients` tables rather than extending existing `rfq_reminders` or `notifications`.

**Context:** The existing `rfq_reminders` table is RFQ-specific (stores rfq_id, not project activity references). The `notifications` table is for in-app delivery only and lacks subject/message/recipient composition. Activity communications need composed messages with TO/CC, subject, full text, and dual-channel tracking.

**Alternatives Considered:**
1. Extend `rfq_reminders` with project columns → rejected (would pollute RFQ-specific table with unrelated domain)
2. Extend `notifications` table → rejected (notifications are individual delivery records, not composed communications)
3. New dedicated tables → **selected** (clean domain separation, correct relational model)

**Rationale:** Keeps RFQ and Project domains cleanly separated. Communication history requires subject + message + recipients (a "composed message" concept), which is fundamentally different from a single-recipient notification delivery record.

### ADL-14: Idempotency Key Format (2026-08-03)

**Decision:** Format: `auto:{projectId}:{taskId}:{communicationType}:{effectiveDueDate}`

**Context:** Automatic communications are processed by a cron that runs repeatedly. Must prevent duplicate sends while allowing re-sends after schedule changes.

**Alternatives Considered:**
1. UUID per send attempt → rejected (no deduplication possible)
2. Counter-based (e.g., "reminder_1", "reminder_2") → rejected (cannot detect schedule changes)
3. Deterministic composite key including effective date → **selected**

**Rationale:** Including `effectiveDueDate` in the key means:
- Same schedule → same key → blocked (deduplication)
- Changed schedule → different key → new event eligible (correct behavior)
- Manual sends → NULL key → always allowed (SQLite UNIQUE ignores NULLs)

---

## Notes

- Phase 8.1 is FOUNDATION ONLY — no automatic sending occurs yet
- Automatic processing begins in Phase 8.2 (cron extension)
- The UI composer is deferred to Phase 8.6
- DO NOT start Phase 8.2 without explicit approval

---

## Phase 8.1 Corrections (2026-08-03)

### Correction 1: notify_assignee Snapshot Semantics

**Previous behavior:** `milestone.notify_assignee ?? 0` — nullish coalescing converted NULL to 0 during snapshot.

**Corrected behavior:** `milestone.notify_assignee` — direct pass-through with no normalization.

**Rationale:** Although the template column (`project_template_milestones.notify_assignee`) is `INTEGER NOT NULL DEFAULT 0` (so never actually NULL), the runtime column (`project_tasks.notify_assignee`) is `INTEGER DEFAULT NULL` which supports three states:

| Value | Semantic | Behavior |
|-------|----------|----------|
| `NULL` | Not configured / unconfigured | Feature disabled — no automatic notifications |
| `0` | Explicitly disabled | Deliberate decision to not notify — no automatic notifications |
| `1` | Enabled | Assignee receives automatic reminders and escalations |

The `?? 0` normalization was removed to:
1. Preserve semantic clarity between "unconfigured" and "explicitly disabled"
2. Future-proof against template schema changes
3. Ensure the code documents its intent clearly

For eligibility, only `notify_assignee === 1` enables automatic communications. Both `NULL` and `0` disable them, but they represent different user intents.

### Correction 2: Zero-Day Escalation Semantics

**Previous behavior:** `escalation_after_due_days = 0` → escalate ON the planned_finish date (same day).

**Corrected behavior:** `escalation_after_due_days = 0` → escalate on the first working day AFTER planned_finish.

**Fundamental invariant:** AUTOMATIC ESCALATION MUST NEVER OCCUR BEFORE THE ACTIVITY IS ACTUALLY OVERDUE.

An activity is NOT overdue on its planned_finish date. The assignee has the entire planned_finish working day to complete it. An activity becomes overdue starting the first working day AFTER planned_finish.

**Corrected semantics table:**

| Field | Value | Trigger Date | Justification |
|-------|-------|-------------|---------------|
| `reminder_before_due_days` | 0 | ON `planned_finish` | Same-day reminder — activity is due TODAY, not overdue |
| `reminder_before_due_days` | 3 | 3 working days before `planned_finish` | Advance warning |
| `escalation_after_due_days` | 0 | First working day AFTER `planned_finish` | Escalate immediately when overdue (no grace) |
| `escalation_after_due_days` | 1 | Second working day AFTER `planned_finish` | 1 grace day, then escalate |
| `escalation_after_due_days` | N | (N+1)th working day AFTER `planned_finish` | N grace days, then escalate |

**Implementation formula:**
```typescript
// Reminder: subtractWorkingDays(plannedFinish, reminderDaysBefore)
//   Special case: reminderDaysBefore === 0 → return plannedFinish directly

// Escalation: addWorkingDays(plannedFinish, escalationDaysAfter + 1)
//   Always adds at least 1 working day past planned_finish
//   Minimum possible trigger date = first working day after due date
```

**Working Calendar Examples:**

| Scenario | planned_finish | escalation_after_due_days | Calendar | Trigger Date |
|----------|---------------|--------------------------|----------|-------------|
| Normal weekday | Mon 2026-08-10 | 0 | Mon-Fri | Tue 2026-08-11 |
| Friday due date | Fri 2026-08-14 | 0 | Mon-Fri | Mon 2026-08-17 |
| Before holiday | Wed 2026-08-19 | 0 | Thu is holiday | Fri 2026-08-21 |
| Friday + holiday Monday | Fri 2026-08-14 | 0 | Mon is holiday | Tue 2026-08-18 |
| Normal with grace | Mon 2026-08-10 | 2 | Mon-Fri | Thu 2026-08-13 |

**Key properties:**
- Weekends are automatically skipped (working calendar)
- Company holidays (calendar exceptions) are automatically skipped
- The `+ 1` offset guarantees escalation NEVER fires on the due date
- `addWorkingDays(date, N)` for N≥1 always returns a date strictly after `date`
