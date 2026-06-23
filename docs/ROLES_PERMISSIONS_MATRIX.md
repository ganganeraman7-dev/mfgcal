# MfgCal RFQ Tracker — Roles & Permissions Matrix

**Version:** 1.0  
**Date:** 2026-06-19  
**Module:** RFQ Tracker v2  
**Classification:** Internal — Architecture Document

---

## 1. Role Descriptions

### 1.1 Business Development (BD)

- Primary RFQ originator
- Creates all new RFQs in the system
- Manages customer relationships within the RFQ context
- Updates final RFQ outcomes (Won/Lost)
- Creates RFQ revisions when customer requirements change
- Owns the quotation submission lifecycle

### 1.2 Development

- Owns RFQ preparation after BD creates it
- Owns the consolidation phase after parallel reviews complete
- Receives department rejections and clarification requests
- Coordinates between parallel review departments
- Advances RFQ through development and consolidation stages

### 1.3 Manufacturing Engineering

- Completes manufacturing engineering review tasks assigned to them
- Provides manufacturing feasibility input
- Can only access RFQs and activities specifically assigned to them
- Cannot access other departments' review activities

### 1.4 Tool Engineering

- Completes tool engineering review tasks assigned to them
- Provides tooling feasibility and cost input
- Can only access RFQs and activities specifically assigned to them
- Cannot access other departments' review activities

### 1.5 Material

- Completes material review tasks assigned to them
- Provides material specification and availability input
- Can only access RFQs and activities specifically assigned to them
- Cannot access other departments' review activities

### 1.6 Sourcing

- Completes sourcing review tasks assigned to them
- Provides vendor and procurement input
- Can only access RFQs and activities specifically assigned to them
- Cannot access other departments' review activities

### 1.7 Customer Pricing

- Owns costing preparation and quotation document creation
- Consolidates all cost inputs into final pricing
- Prepares quotation documents for management approval
- Cannot approve their own pricing — must escalate to Management

### 1.8 Management

- Approves or rejects RFQs at the management review stage
- Has full view access to all RFQs, all stages, all departments
- Can download all attachments
- Cannot create RFQs (that is BD's exclusive responsibility)

### 1.9 Admin

- Full unrestricted access to every module, every function
- Manages users, roles, departments, workflow templates
- Manages company-wide settings and configurations
- System-level operational control

---

## 2. Permission Matrix — RFQ Module

| Permission | Business Development | Development | Manufacturing Engineering | Tool Engineering | Material | Sourcing | Customer Pricing | Management | Admin |
|---|---|---|---|---|---|---|---|---|---|
| **View** | ✅ All RFQs | ✅ All RFQs | ⚠️ Assigned RFQs only | ⚠️ Assigned RFQs only | ⚠️ Assigned RFQs only | ⚠️ Assigned RFQs only | ✅ All RFQs | ✅ All RFQs | ✅ All RFQs |
| **Create** | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ✅ |
| **Edit** | ✅ At rfq_creation stage only | ✅ At development and consolidation stages | ⚠️ Own assigned review fields only | ⚠️ Own assigned review fields only | ⚠️ Own assigned review fields only | ⚠️ Own assigned review fields only | ✅ At customer_pricing stage | ❌ | ✅ |
| **Delete** | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ✅ |
| **Assign** | ❌ | ✅ Assigns parallel reviewers | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ✅ |
| **Reassign** | ❌ | ✅ Reassigns parallel reviewers | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ✅ |
| **Archive** | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ✅ | ✅ |
| **Reopen** | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ✅ | ✅ |

### RFQ Permission Notes

- **Create** is exclusive to Business Development and Admin. No other role can create an RFQ under any circumstance.
- **Edit** is stage-gated: each role can only edit during the stage they own.
- **Delete** is restricted to Admin only. RFQs are never deleted by business users; they are archived.
- **Won/Lost** status update is exclusive to Business Development and Admin (subset of Edit at quotation_submission stage).


---

## 3. Permission Matrix — RFQ Revisions

| Permission | Business Development | Development | Manufacturing Engineering | Tool Engineering | Material | Sourcing | Customer Pricing | Management | Admin |
|---|---|---|---|---|---|---|---|---|---|
| **Create Revision** | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ✅ |
| **View Revision History** | ✅ | ✅ | ⚠️ Assigned RFQs only | ⚠️ Assigned RFQs only | ⚠️ Assigned RFQs only | ⚠️ Assigned RFQs only | ✅ | ✅ | ✅ |
| **Compare Revisions** | ✅ | ✅ | ⚠️ Assigned RFQs only | ⚠️ Assigned RFQs only | ⚠️ Assigned RFQs only | ⚠️ Assigned RFQs only | ✅ | ✅ | ✅ |
| **Reopen Tasks** | ❌ | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ | ✅ | ✅ |

### RFQ Revisions Permission Notes

- **Create Revision** is exclusive to Business Development (when customer changes requirements) and Admin.
- **Reopen Tasks** after a revision is limited to Development (who owns task coordination) and Management/Admin.
- Parallel review departments can view and compare revisions only for RFQs assigned to them.

---

## 4. Permission Matrix — Department Tasks

| Permission | Business Development | Development | Manufacturing Engineering | Tool Engineering | Material | Sourcing | Customer Pricing | Management | Admin |
|---|---|---|---|---|---|---|---|---|---|
| **View Own Tasks** | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| **View Other Department Tasks** | ❌ | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ | ✅ | ✅ |
| **Edit Own Tasks** | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ❌ | ✅ |
| **Edit Other Department Tasks** | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ✅ |
| **Complete Tasks** | ✅ Own BD tasks | ✅ Own development tasks | ✅ Own manufacturing tasks | ✅ Own tooling tasks | ✅ Own material tasks | ✅ Own sourcing tasks | ✅ Own pricing tasks | ❌ | ✅ |
| **Reject Tasks** | ❌ | ✅ Can reject back to reviewers | ❌ | ❌ | ❌ | ❌ | ❌ | ✅ | ✅ |
| **Request Clarification** | ❌ | ✅ To any department | ✅ To Development only | ✅ To Development only | ✅ To Development only | ✅ To Development only | ✅ To Development only | ✅ To any department | ✅ |

### Department Tasks Permission Notes

- **View Other Department Tasks**: Only Development (for coordination), Management (for oversight), and Admin can see across departments.
- **Edit Other Department Tasks**: Strictly Admin only. No department can modify another department's task data.
- **Reject Tasks**: Development rejects back to parallel reviewers. Management rejects at management_review stage. Parallel reviewers cannot reject — they request clarification to Development instead.
- **Request Clarification**: All parallel departments route clarifications to Development. Development routes clarifications to the specific department. Management can direct clarifications anywhere.

---

## 5. Permission Matrix — Attachments

| Permission | Business Development | Development | Manufacturing Engineering | Tool Engineering | Material | Sourcing | Customer Pricing | Management | Admin |
|---|---|---|---|---|---|---|---|---|---|
| **Upload** | ✅ At rfq_creation stage | ✅ At development/consolidation stages | ✅ Own review stage only | ✅ Own review stage only | ✅ Own review stage only | ✅ Own review stage only | ✅ At customer_pricing stage | ❌ | ✅ |
| **Preview** | ✅ File name + upload history only | ✅ File name + upload history only | ✅ File name + upload history only | ✅ File name + upload history only | ✅ File name + upload history only | ✅ File name + upload history only | ✅ File name + upload history only | ✅ Full preview | ✅ Full preview |
| **Download** | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ✅ | ✅ |
| **Delete** | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ✅ |

### Attachments Permission Notes

- **Download** is restricted exclusively to Management and Admin. This is a hard security rule.
- **Preview** for all non-Management/non-Admin roles is limited to: viewing file name, file type, file size, uploader name, and upload timestamp. They CANNOT open, render, or download the file content.
- **Upload** is stage-gated: each role can only upload during the stage they own.
- **Delete** is Admin-only. Once uploaded, files cannot be removed by any business user.


---

## 6. Permission Matrix — Comments

| Permission | Business Development | Development | Manufacturing Engineering | Tool Engineering | Material | Sourcing | Customer Pricing | Management | Admin |
|---|---|---|---|---|---|---|---|---|---|
| **Add** | ✅ On any RFQ | ✅ On any RFQ | ⚠️ Assigned RFQs only | ⚠️ Assigned RFQs only | ⚠️ Assigned RFQs only | ⚠️ Assigned RFQs only | ✅ On any RFQ | ✅ On any RFQ | ✅ |
| **Edit** | ✅ Own comments only | ✅ Own comments only | ✅ Own comments only | ✅ Own comments only | ✅ Own comments only | ✅ Own comments only | ✅ Own comments only | ✅ Own comments only | ✅ Any comment |
| **Delete** | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ✅ |

### Comments Permission Notes

- **Edit**: Every role can only edit their own comments. No role (except Admin) can modify another user's comment.
- **Delete**: Admin-only. Comments serve as audit trail and cannot be removed by business users.
- **Add**: Parallel review departments can only comment on RFQs assigned to them.

---

## 7. Permission Matrix — Customers

| Permission | Business Development | Development | Manufacturing Engineering | Tool Engineering | Material | Sourcing | Customer Pricing | Management | Admin |
|---|---|---|---|---|---|---|---|---|---|
| **View** | ✅ | ✅ | ❌ | ❌ | ❌ | ❌ | ✅ | ✅ | ✅ |
| **Create** | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ✅ |
| **Edit** | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ✅ |
| **Delete** | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ✅ |

### Customers Permission Notes

- **Create/Edit** is exclusive to Business Development (customer relationship owner) and Admin.
- **View**: Development and Customer Pricing can view customer data for context during their work. Parallel review roles (Manufacturing Engineering, Tool Engineering, Material, Sourcing) have no customer visibility — they work only with technical requirements.
- **Delete**: Admin-only. Customer records are never deleted by business users.

---

## 8. Permission Matrix — Pricing

| Permission | Business Development | Development | Manufacturing Engineering | Tool Engineering | Material | Sourcing | Customer Pricing | Management | Admin |
|---|---|---|---|---|---|---|---|---|---|
| **View Costing** | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ✅ | ✅ | ✅ |
| **Edit Costing** | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ✅ | ❌ | ✅ |
| **Approve Costing** | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ✅ | ✅ |

### Pricing Permission Notes

- **View Costing**: Strictly limited to Customer Pricing (preparer), Management (approver), and Admin. No other role can see pricing/costing data.
- **Edit Costing**: Only Customer Pricing and Admin. Customer Pricing cannot approve their own work.
- **Approve Costing**: Only Management and Admin. This enforces separation of duties — the preparer cannot approve.
- Business Development, Development, and all parallel review departments have zero visibility into pricing data.

---

## 9. Permission Matrix — Quotations

| Permission | Business Development | Development | Manufacturing Engineering | Tool Engineering | Material | Sourcing | Customer Pricing | Management | Admin |
|---|---|---|---|---|---|---|---|---|---|
| **Create** | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ✅ | ❌ | ✅ |
| **Edit** | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ✅ | ❌ | ✅ |
| **Submit** | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ✅ | ✅ |
| **Download** | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ✅ | ✅ |

### Quotations Permission Notes

- **Create/Edit**: Customer Pricing prepares the quotation document. Only they and Admin can modify it.
- **Submit**: Business Development submits the final quotation to the customer (after management approval). Management can also submit.
- **Download**: Quotation documents follow the same download restriction as attachments — Management and Admin only.
- This enforces a clear workflow: Customer Pricing prepares → Management approves → BD submits to customer.

---

## 10. Permission Matrix — Dashboards

| Permission | Business Development | Development | Manufacturing Engineering | Tool Engineering | Material | Sourcing | Customer Pricing | Management | Admin |
|---|---|---|---|---|---|---|---|---|---|
| **View Own Dashboard** | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| **View Department Dashboard** | ✅ BD metrics | ✅ All dept metrics | ❌ | ❌ | ❌ | ❌ | ✅ Pricing metrics | ✅ All dept metrics | ✅ |
| **View Management Dashboard** | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ✅ | ✅ |

### Dashboards Permission Notes

- **Own Dashboard**: Every role sees their own KPIs, pending tasks, and workload.
- **Department Dashboard**: BD sees BD-level metrics (pipeline, win rate). Development sees cross-department progress. Customer Pricing sees pricing pipeline. Parallel reviewers see only their own task queue — not department-wide metrics.
- **Management Dashboard**: Exclusively for Management and Admin. Shows company-wide KPIs, revenue pipeline, win/loss analysis, team performance, and cycle time analytics.

---

## 11. Permission Matrix — Reports

| Permission | Business Development | Development | Manufacturing Engineering | Tool Engineering | Material | Sourcing | Customer Pricing | Management | Admin |
|---|---|---|---|---|---|---|---|---|---|
| **View** | ✅ BD reports only | ✅ Development reports | ❌ | ❌ | ❌ | ❌ | ✅ Pricing reports | ✅ All reports | ✅ |
| **Export** | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ✅ | ✅ |

### Reports Permission Notes

- **View**: Each role can view reports scoped to their function. Parallel review departments have no report access.
- **Export** (CSV, PDF, Excel): Restricted to Management and Admin only. Exported data may contain sensitive pricing and customer information.


---

## 12. Permission Matrix — Administration

| Permission | Business Development | Development | Manufacturing Engineering | Tool Engineering | Material | Sourcing | Customer Pricing | Management | Admin |
|---|---|---|---|---|---|---|---|---|---|
| **Manage Users** | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ✅ |
| **Manage Roles** | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ✅ |
| **Manage Departments** | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ✅ |
| **Manage Workflow Templates** | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ✅ |
| **Manage Email Templates** | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ✅ |
| **Manage Company Settings** | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ✅ |

### Administration Permission Notes

- All administration functions are exclusive to Admin.
- Management cannot manage users, roles, or system settings — their authority is limited to business approvals.
- No self-service role elevation exists. Role assignment requires Admin action.

---

## 13. Visibility Rules

### 13.1 RFQ Visibility

| Role | RFQs Visible |
|---|---|
| Business Development | All RFQs in the company workspace |
| Development | All RFQs in the company workspace |
| Manufacturing Engineering | Only RFQs where they have an assigned review stage |
| Tool Engineering | Only RFQs where they have an assigned review stage |
| Material | Only RFQs where they have an assigned review stage |
| Sourcing | Only RFQs where they have an assigned review stage |
| Customer Pricing | All RFQs in the company workspace |
| Management | All RFQs in the company workspace |
| Admin | All RFQs in the company workspace |

### 13.2 Data Field Visibility

| Data Field | BD | Dev | Mfg Eng | Tool Eng | Material | Sourcing | Cust Pricing | Mgmt | Admin |
|---|---|---|---|---|---|---|---|---|---|
| Customer name/contact | ✅ | ✅ | ❌ | ❌ | ❌ | ❌ | ✅ | ✅ | ✅ |
| Customer RFQ number | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| Technical specs (drawing#, part#) | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| Pricing/costing data | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ✅ | ✅ | ✅ |
| Quotation documents | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ✅ | ✅ | ✅ |
| Business potential | ✅ | ✅ | ❌ | ❌ | ❌ | ❌ | ✅ | ✅ | ✅ |
| Win/Loss outcome | ✅ | ✅ | ❌ | ❌ | ❌ | ❌ | ✅ | ✅ | ✅ |
| Other department review remarks | ❌ | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ | ✅ | ✅ |
| Own department review remarks | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| Stage history/audit trail | ✅ | ✅ | ⚠️ Own actions only | ⚠️ Own actions only | ⚠️ Own actions only | ⚠️ Own actions only | ✅ | ✅ | ✅ |

### 13.3 Notification Visibility

| Event | BD | Dev | Mfg Eng | Tool Eng | Material | Sourcing | Cust Pricing | Mgmt | Admin |
|---|---|---|---|---|---|---|---|---|---|
| RFQ created | ❌ | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ |
| Review assigned | ❌ | ❌ | ✅ (if assigned) | ✅ (if assigned) | ✅ (if assigned) | ✅ (if assigned) | ❌ | ❌ | ❌ |
| Review completed | ❌ | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ |
| All reviews done | ❌ | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ |
| Pricing ready for approval | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ✅ | ❌ |
| Management approved | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ | ✅ | ❌ | ❌ |
| Management rejected | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ✅ | ❌ | ❌ |
| Quotation submitted | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ✅ | ❌ |
| RFQ overdue | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ |
| RFQ Won/Lost | ✅ | ✅ | ❌ | ❌ | ❌ | ❌ | ✅ | ✅ | ❌ |

---

## 14. Ownership Rules

### 14.1 Stage Ownership

| Stage | Owner Role | Owner Responsibilities |
|---|---|---|
| rfq_creation | Business Development | Creates RFQ, fills all required fields, attaches customer documents |
| development | Development | Reviews RFQ package completeness, assigns parallel reviewers, advances to parallel_review |
| parallel_review | Manufacturing Engineering, Tool Engineering, Material, Sourcing (parallel) | Each department completes their assigned review independently |
| consolidation | Development | Consolidates all review outputs, resolves conflicts, prepares for pricing |
| customer_pricing | Customer Pricing | Prepares costing breakdown and quotation document |
| management_review | Management | Approves or rejects the quotation with remarks |
| quotation_submission | Business Development | Submits approved quotation to customer |
| won / lost | Business Development | Records final customer decision |

### 14.2 Record Ownership

| Record Type | Owner | Ownership Rule |
|---|---|---|
| RFQ | Business Development (creator) | BD who created the RFQ remains its owner throughout lifecycle |
| Review Stage | Assigned engineer | The user assigned to a review stage owns that stage's data |
| Pricing Record | Customer Pricing (preparer) | The pricing user who created/last-edited owns the record |
| Quotation Document | Customer Pricing (creator) | Quotation is owned by Customer Pricing until submitted |
| Attachment | Uploader | The user who uploaded the file owns the record |
| Comment | Author | Each comment is owned by its author |

### 14.3 Reassignment Rules

| Action | Allowed By | Conditions |
|---|---|---|
| Reassign parallel review | Development, Admin | Only while RFQ is in parallel_review or earlier |
| Reassign RFQ owner | Admin | Any time (emergency override) |
| Reassign pricing preparer | Admin | Only while in customer_pricing stage |
| Self-reassignment | Not allowed | No user can reassign their own tasks to others |


---

## 15. Escalation Rules

### 15.1 Overdue Escalation Chain

| Trigger | Escalation Level 1 | Escalation Level 2 | Escalation Level 3 |
|---|---|---|---|
| Review overdue by 1 day | Assigned reviewer notified | Development notified | — |
| Review overdue by 3 days | Development notified | Management notified | — |
| RFQ quote due in 3 days (still in review) | Development notified | Management notified | — |
| RFQ quote due in 1 day (not yet submitted) | Business Development notified | Management notified | Admin notified |
| RFQ overdue (past quote_due_date) | Business Development notified | Management notified | Admin notified |

### 15.2 Rejection Escalation

| Rejection Source | Escalates To | Action Required |
|---|---|---|
| Management rejects pricing | Customer Pricing | Revise costing and resubmit |
| Development rejects review output | Assigned reviewer (specific department) | Rework and resubmit to Development |
| Development requests clarification | Specific parallel review department | Respond to clarification within SLA |
| Parallel reviewer requests clarification | Development | Respond with additional context or documents |

### 15.3 Deadlock Resolution

| Deadlock Scenario | Resolution Authority | Resolution Action |
|---|---|---|
| Review department unresponsive for 5+ days | Development | Escalate to Management |
| Development unresponsive for 3+ days | Management | Direct intervention or reassignment |
| Pricing repeatedly rejected (3+ times) | Management | Meeting with Customer Pricing, override approval, or cancel RFQ |
| Conflicting review outputs between departments | Development | Consolidation meeting, Development makes final call |

---

## 16. Security Rules

### 16.1 Attachment Download Restriction (CRITICAL)

**Rule**: Only Management and Admin can download attachments.

| Role | Can See File Name | Can See Upload History | Can Preview Content | Can Download File |
|---|---|---|---|---|
| Business Development | ✅ | ✅ | ❌ | ❌ |
| Development | ✅ | ✅ | ❌ | ❌ |
| Manufacturing Engineering | ✅ | ✅ | ❌ | ❌ |
| Tool Engineering | ✅ | ✅ | ❌ | ❌ |
| Material | ✅ | ✅ | ❌ | ❌ |
| Sourcing | ✅ | ✅ | ❌ | ❌ |
| Customer Pricing | ✅ | ✅ | ❌ | ❌ |
| Management | ✅ | ✅ | ✅ | ✅ |
| Admin | ✅ | ✅ | ✅ | ✅ |

### 16.2 Data Isolation Rules

| Rule | Enforcement |
|---|---|
| Company isolation | Every query scoped by company_id. No cross-company data access. |
| Department isolation | Parallel review roles see only their assigned RFQs and tasks. |
| Pricing isolation | Pricing data invisible to all roles except Customer Pricing, Management, Admin. |
| Customer data isolation | Customer contact details hidden from parallel review departments. |
| Audit immutability | No role (including Admin) can delete or modify audit log entries. |

### 16.3 Session & Authentication Security

| Rule | Detail |
|---|---|
| Session expiry | All sessions expire after 24 hours of inactivity |
| Concurrent sessions | Maximum 3 concurrent sessions per user |
| Password policy | Minimum 8 characters, enforced at application level |
| Role cannot self-elevate | No user can change their own role |
| Admin actions audited | All admin actions logged with IP address and timestamp |

### 16.4 API Security Rules

| Rule | Detail |
|---|---|
| Every API checks auth | No endpoint accessible without valid session |
| Every API checks company_id | All data queries scoped to user's company |
| Every mutation checks role | Write operations validate workflow role permissions |
| File access via signed URLs | R2 bucket has no public access; all file access mediated by Worker |
| Rate limiting | API endpoints rate-limited per user (100 requests/minute) |

---

## 17. Exceptions & Edge Cases

### 17.1 Admin Override

- Admin can perform any action regardless of stage gates or ownership rules.
- Admin actions are logged distinctly in audit trail with "admin_override" flag.
- Admin cannot bypass audit logging itself (audit is immutable).

### 17.2 RFQ Cancellation

- Only Management and Admin can cancel an active RFQ.
- Cancellation moves RFQ to "cancelled" status.
- Cancelled RFQs are read-only for all roles.
- Cancelled RFQs can be reopened by Management or Admin only.

### 17.3 Revision Impact on In-Progress Reviews

- When BD creates a revision while parallel reviews are in progress:
  - All incomplete reviews are reset to "pending" status.
  - Completed reviews remain as-is (reference the revision they were completed under).
  - Assigned reviewers are notified of the revision.
  - Development is responsible for determining if completed reviews need re-validation.

### 17.4 User Departure Handling

- If a user assigned to an active review leaves the company:
  - Admin deactivates the user account.
  - Development must reassign the review to another user.
  - If Development does not reassign within 2 days, Management is notified.

### 17.5 Multiple Roles Prohibition

- A single user cannot hold multiple workflow roles simultaneously.
- One user = one role. No dual-role assignments.
- Exception: Admin role inherently encompasses all permissions but is distinct from business roles.

---

## 18. Future Scalability Recommendations

### 18.1 Role Expansion

| Potential Future Role | Purpose | When to Add |
|---|---|---|
| Quality | Quality review during parallel review phase | When APQP/PPAP validation becomes a formal gate |
| Finance | Independent financial approval before management | When company size requires finance department sign-off |
| Logistics | Delivery and logistics review | When quotations include delivery commitments |
| Customer Portal (External) | Customer can view RFQ status | When self-service customer access is needed |
| Vendor Portal (External) | Vendors provide sub-component pricing | When sourcing involves external vendor quotations |

### 18.2 Permission Granularity Expansion

| Current Approach | Future Enhancement |
|---|---|
| Stage-gated edit access | Field-level permission control (specific fields editable per role) |
| Binary download yes/no | Watermarked downloads for specific roles (view but cannot redistribute) |
| Single approval gate | Multi-level approval chains (finance → management → director) |
| Role-based visibility | Project-based visibility (users see only projects they're assigned to) |

### 18.3 Audit & Compliance

| Current State | Future Enhancement |
|---|---|
| Action audit log | Full field-level change tracking (diff between old/new values) |
| IP-based audit | Device fingerprinting and geo-location audit |
| Manual export | Automated compliance reports (SOC2, ISO 27001 evidence) |

### 18.4 Integration Permissions

| Integration | Permission Model |
|---|---|
| ERP sync | Dedicated service account with read-only access to RFQ data |
| Email gateway | System account for sending notifications (no login capability) |
| API keys | Scoped API keys per integration with specific resource permissions |
| SSO/SAML | Role mapping from IdP groups to MfgCal workflow roles |

---

## Document End

**Total permissions defined:** 42 distinct permissions across 10 modules  
**Total role-permission combinations:** 42 × 9 = 378 cells (all explicitly defined)  
**Zero undefined permissions.**
