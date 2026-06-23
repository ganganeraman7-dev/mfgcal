# MfgCal — Email, Notification, Reminder & Escalation Engine Architecture v1.0

## 1. Notification Architecture

```
┌─────────────────────────────────────────────────────────────────┐
│                    WORKFLOW ENGINE                                │
│  (transitionRfqStatus, transitionTaskStatus, createRevision)     │
└──────────────────────────────┬──────────────────────────────────┘
                               │ Triggers notification event
                               ▼
┌─────────────────────────────────────────────────────────────────┐
│                    DISPATCH SERVICE                               │
│  dispatch(db, env, payload)                                      │
│  - Resolves recipients                                           │
│  - Creates in-app notification                                   │
│  - Queues email                                                  │
│  - Creates audit log                                             │
└─────────┬───────────────────────────┬───────────────────────────┘
          │                           │
          ▼                           ▼
┌─────────────────┐         ┌─────────────────────┐
│  notifications  │         │    email_queue       │
│  (in-app)       │         │    (pending)         │
└─────────────────┘         └──────────┬──────────┘
                                       │
                                       ▼ (Cron Worker)
                            ┌─────────────────────┐
                            │  Brevo SMTP API      │
                            │  (send email)        │
                            └──────────┬──────────┘
                                       │
                              ┌────────┼────────┐
                              ▼                 ▼
                          [sent]            [failed]
                                               │
                                          retry (max 3)
```

### Channel Architecture (Future-Ready)

```typescript
interface NotificationChannel {
  name: string;
  send(recipient: Recipient, subject: string, body: string): Promise<boolean>;
}

// Current: in_app, email
// Future: teams, slack, whatsapp, push
const ACTIVE_CHANNELS: NotificationChannel[] = ['in_app', 'email'];
```

Adding a new channel requires:
1. Implement the channel interface
2. Add to `ACTIVE_CHANNELS`
3. Add delivery logic in `dispatch()`

---

## 2. Email Queue Design

| Column | Type | Purpose |
|--------|------|---------|
| id | TEXT PK | Unique email ID |
| company_id | TEXT | Tenant isolation |
| rfq_id | TEXT | Associated RFQ |
| recipient_email | TEXT | Delivery address |
| email_type | TEXT | Notification type for categorization |
| subject | TEXT | Rendered subject line |
| body_html | TEXT | Rendered HTML body |
| status | TEXT | pending → sent/failed/retrying |
| retry_count | INTEGER | 0, 1, 2, 3 (max) |
| created_at | TEXT | Queue time |
| sent_at | TEXT | Delivery time |

### Processing Rules
- Cron picks 50 pending/retrying emails per cycle
- Each email attempted via Brevo API
- Success → status = 'sent', sent_at recorded
- Failure → retry_count++, if < 3 → 'retrying', else → 'failed'
- Failed emails visible in admin dashboard

---

## 3. Database Tables (Notification-Specific)

### notifications (in-app)
```sql
id TEXT PRIMARY KEY
company_id TEXT NOT NULL
user_id TEXT NOT NULL
rfq_id TEXT
notification_type TEXT NOT NULL  -- one of 25 types
title TEXT NOT NULL
message TEXT NOT NULL
is_read INTEGER DEFAULT 0
created_at TEXT
```

### email_queue
```sql
id TEXT PRIMARY KEY
company_id TEXT NOT NULL
rfq_id TEXT
recipient_email TEXT NOT NULL
email_type TEXT NOT NULL
subject TEXT NOT NULL
body_html TEXT
status TEXT DEFAULT 'pending'  -- pending/sent/failed/retrying
retry_count INTEGER DEFAULT 0
created_at TEXT
sent_at TEXT
```

---

## 4. Email Templates (15 templates)

| Template | Subject | Key Variables |
|----------|---------|--------------|
| rfq_created | New RFQ Created: {rfq_number} | rfq_number, customer_name, due_date, priority |
| rfq_assigned | RFQ Assigned: {rfq_number} — {department} | department, target_date |
| rfq_completed | Review Completed: {rfq_number} — {department} | completion_date, actual_days, delay_days |
| clarification_requested | Clarification Needed: {rfq_number} | department, clarification_reason |
| clarification_resolved | Clarification Resolved: {rfq_number} | remarks |
| rejected | Task Rejected: {rfq_number} — {department} | rejection_reason, remarks |
| revision_created | Revision Created: {rfq_number} — Rev {revision_number} | revision_number, remarks |
| overdue_warning | ⚠️ Overdue: {rfq_number} — {overdue_days} days | target_date, overdue_days |
| escalation_notice | 🚨 Escalation Level {level}: {rfq_number} | escalation_level, overdue_days |
| management_approval_required | Approval Required: {rfq_number} | customer_name, priority |
| management_approved | ✅ Approved: {rfq_number} | customer_name |
| management_rejected | ❌ Rejected: {rfq_number} | rejection_reason, remarks |
| quote_submitted | Quotation Submitted: {rfq_number} | customer_name, assigned_user |
| rfq_won | 🎉 RFQ Won: {rfq_number} | customer_name |
| rfq_lost | RFQ Lost: {rfq_number} | customer_name, rejection_reason |

### Template Variables Available
`{{rfq_number}}` `{{customer_name}}` `{{customer_rfq_number}}` `{{department}}` `{{assigned_user}}` `{{due_date}}` `{{target_date}}` `{{status}}` `{{priority}}` `{{remarks}}` `{{revision_number}}` `{{rejection_reason}}` `{{clarification_reason}}` `{{rfq_link}}` `{{completion_date}}` `{{actual_days}}` `{{target_days}}` `{{delay_days}}` `{{overdue_days}}` `{{escalation_level}}`

---

## 5. Escalation Logic (5 Levels)

| Level | Day | Recipients | Urgency |
|-------|-----|-----------|---------|
| 1 | Day 1 | Assigned User | Normal |
| 2 | Day 3 | Assigned User + Department Head | High |
| 3 | Day 5 | + Development | High |
| 4 | Day 7 | + Business Development | Critical |
| 5 | Day 10 | + Management | Critical |

### Escalation runs only at exact thresholds (not daily for same level).

---

## 6. Reminder Engine

| Trigger | Days Before Due | Recipients |
|---------|----------------|-----------|
| Reminder | 7 days | Assigned User |
| Reminder | 3 days | Assigned User |
| Reminder | 1 day | Assigned User |
| Reminder | 0 (due today) | Assigned User |

### Implementation
- Cron queries tasks where `target_date = date('now', '+N days')`
- Creates in-app notification + queues email
- Runs once daily (no duplicate reminders for same day)


---

## 7. API Endpoints

### GET /api/notifications
Fetch user's notifications with filters.
```
Query: ?category=rfq&is_read=0&page=1&limit=20
Response: { notifications: [], unread_count: number, total: number }
```

### POST /api/notifications/read
Mark notification(s) as read.
```
Body: { id: string } | { action: 'mark_all_read' }
Response: { ok: true }
```

### GET /api/notifications/count
Unread count for badge.
```
Response: { unread: number }
```

### GET /api/admin/email-queue
Admin: view email queue.
```
Query: ?status=failed&page=1
Response: { emails: [], total: number }
```

### POST /api/admin/email-queue/resend
Admin: retry a failed email.
```
Body: { email_id: string }
Response: { ok: true }
```

---

## 8. TypeScript Services (File Manifest)

| File | Exports | Purpose |
|------|---------|---------|
| `types.ts` | 25 notification types, channels, escalation matrix, reminder schedule | Type definitions |
| `templates.ts` | `renderTemplate()` | 15 email templates with variable rendering |
| `service.ts` | `dispatch()`, 14 typed notify functions, recipient resolvers | Core dispatch + per-event functions |
| `cron.ts` | `processNotificationCron()` | Reminders, escalations, email queue processing |

---

## 9. Background Jobs (Cron Worker)

### Schedule: Every 1 hour (or daily at 6:00 AM IST)

### Execution Order:
1. **Reminders** — Check tasks with target_date matching reminder schedule
2. **Escalations** — Check overdue tasks against escalation matrix
3. **RFQ Overdue** — Check RFQs past quote_due_date
4. **Email Queue** — Process pending/retrying emails (batch of 50)
5. **RFQ Age Update** — Refresh rfq_age_days on all active RFQs

### Wrangler Cron Config:
```toml
[triggers]
crons = ["0 */1 * * *"]  # Every hour
```

---

## 10. Admin Controls

### Email Queue Management
- View all queued emails (filter by status)
- View failed emails with error details
- Resend individual failed emails
- Bulk retry all failed emails

### Template Management (Future)
- Edit email templates via admin UI
- Preview with sample data
- A/B test subject lines

### Escalation Configuration (Future)
- Customize escalation day thresholds per company
- Add/remove escalation levels
- Override recipients per department

### Notification Preferences
- Per-user email opt-in/opt-out by category
- Digest mode (daily summary instead of individual emails)

---

## 11. Audit Requirements

Every notification action is logged in `rfq_activity_logs`:

| Action | Logged Data |
|--------|-------------|
| notification.created | type, recipient user_id |
| email.sent | email_id, recipient |
| email.failed | email_id, recipient, error |
| reminder.sent | rfq_id, type, days_before |
| escalation.triggered | rfq_id, level, overdue_days |

### Immutability
- Notification records are append-only (no DELETE, no UPDATE except is_read)
- Email queue records never deleted (historical audit)
- Activity logs never deleted or modified

---

## 12. Reporting Metrics

| Metric | Query |
|--------|-------|
| Total notifications sent | COUNT(*) FROM notifications |
| Unread rate | COUNT(is_read=0) / COUNT(*) |
| Email delivery rate | COUNT(status='sent') / COUNT(*) FROM email_queue |
| Failed email count | COUNT(status='failed') FROM email_queue |
| Avg time to read | AVG(read_at - created_at) where is_read=1 |
| Escalations triggered | COUNT(notification_type='escalation_notice') |
| Reminder effectiveness | Tasks completed within 1 day of reminder |
| Dept response time | AVG(actual_completion_date - assigned_date) GROUP BY department |

---

## 13. Dashboard Alerts (In-App Notification Center)

### Features
- **Unread count** badge in header
- **Mark as read** (individual + mark all)
- **Category filters**: RFQ, Revision, Approval, Rejection, Clarification, Escalation, System
- **Search** by RFQ number or title
- **Grouped** by date (Today, Yesterday, This Week, Older)

### Alert Categories for Dashboard Cards
| Alert | Query |
|-------|-------|
| My Pending RFQs | Tasks WHERE assigned_to = me AND status IN ('assigned','in_progress') |
| My Overdue RFQs | Tasks WHERE assigned_to = me AND status = 'overdue' |
| RFQs Due Today | Tasks WHERE target_date = date('now') AND status != 'completed' |
| RFQs Due This Week | Tasks WHERE target_date BETWEEN now AND +7 days |
| Pending Approvals | RFQs WHERE status = 'management_review' (MGMT role) |
| Pending Clarifications | Tasks WHERE status = 'clarification_requested' AND assigned_by = me |
| Pending Rejections | Tasks WHERE status = 'rejected' AND assigned_by = me |
| Revision Pending | Tasks WHERE status = 'revision_pending' AND assigned_to = me |

---

## 14. Failure Handling

```
Email Send Attempt
       │
       ├── Success → status = 'sent', sent_at = now
       │
       └── Failure → retry_count++
                       │
                       ├── retry_count < 3 → status = 'retrying' (next cycle)
                       │
                       └── retry_count = 3 → status = 'failed'
                                               │
                                               ├── Admin notification created
                                               └── Visible in admin email queue
```

---

## Complete Notification Coverage (25 types × recipients)

| # | Type | Trigger | Recipients |
|---|------|---------|-----------|
| 1 | rfq_created | BD creates RFQ | Dev Lead + Dev Dept Head |
| 2 | rfq_assigned | Task created | Assigned User + Dept Head |
| 3 | rfq_accepted | User accepts (future) | BD + Dev |
| 4 | rfq_started | Status → in_progress | BD + Dev |
| 5 | rfq_completed | Task → completed | Dev + BD |
| 6 | clarification_requested | Dept requests info | Previous Owner + BD + Dev |
| 7 | clarification_resolved | Owner responds | Requesting Dept |
| 8 | rejected | Dept rejects | Assigning Dept + BD + Dev |
| 9 | rejection_resolved | Rework accepted (future) | Rejecting Dept |
| 10 | revision_created | BD creates revision | All Affected Depts + Dev + Pricing + Mgmt |
| 11 | revision_assigned | Revision tasks generated | Assigned Users + Dept Heads |
| 12 | revision_completed | All affected depts done | Dev + BD |
| 13 | overdue_warning | Reminder/overdue trigger | Per escalation level |
| 14 | escalation_notice | Overdue threshold hit | Per escalation matrix |
| 15 | pricing_completed | Pricing done | Management |
| 16 | management_approval_required | Pricing → mgmt_review | Management |
| 17 | management_approved | Mgmt approves | Pricing + BD |
| 18 | management_rejected | Mgmt rejects | Pricing + BD |
| 19 | quote_ready | Quotation prepared (future) | BD |
| 20 | quote_submitted | Quote sent | BD + Management |
| 21 | rfq_won | BD marks won | Mgmt + Pricing + Dev + All Participants |
| 22 | rfq_lost | BD marks lost | Mgmt + Pricing + Dev + All Participants |
| 23 | rfq_hold | BD marks hold | Mgmt + Pricing + Dev + All Participants |
| 24 | rfq_cancelled | BD cancels | Mgmt + Pricing + Dev + All Participants |
| 25 | system_announcement | Admin broadcast | All active users in company |

**Zero undefined notification scenarios.**
