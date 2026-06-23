# MfgCal RFQ Tracker — Master Build Blueprint v1.0

## Project Status: Implementation Complete (Service Layer)

**Platform**: Astro + Cloudflare Pages + D1 + R2 + KV  
**Build**: ✅ Passes (`astro build` — 3.2s)  
**Tests**: ✅ 44 tests passing  

---

## Architecture Overview

```
┌─────────────────────────────────────────────────────────────────────┐
│                        CLOUDFLARE PAGES                               │
│  Astro SSR + API Routes + Cron Workers                               │
├─────────────────────────────────────────────────────────────────────┤
│                                                                       │
│  ┌─────────────────────────────────────────────────────────────┐    │
│  │                     SERVICE LAYER                             │    │
│  │  workflow/  notifications/  analytics/  costing/              │    │
│  │  documents/  customers/  reporting/  subscription/  demo/    │    │
│  └─────────────────────────────────────────────────────────────┘    │
│                                                                       │
│  ┌───────────────┐  ┌──────────────┐  ┌────────────────────────┐   │
│  │  Auth (PBKDF2) │  │  RBAC Engine │  │  Workflow State Machine │   │
│  │  KV Sessions   │  │  9 Roles     │  │  12 States, Validated  │   │
│  └───────────────┘  └──────────────┘  └────────────────────────┘   │
│                                                                       │
├─────────────────────────────────────────────────────────────────────┤
│  ┌──────────┐  ┌──────────┐  ┌──────────┐  ┌──────────────────┐   │
│  │    D1    │  │    R2    │  │    KV    │  │  Brevo (Email)   │   │
│  │ (SQLite) │  │ (Files)  │  │(Sessions)│  │  SMTP API        │   │
│  └──────────┘  └──────────┘  └──────────┘  └──────────────────┘   │
└─────────────────────────────────────────────────────────────────────┘
```

---

## Build Phase Completion Status

| Phase | Module | Status | Files |
|-------|--------|--------|-------|
| 1 | Platform Foundation (Auth, RBAC, Multi-tenant, Audit) | ✅ Built | auth.ts, rbac.ts, audit.ts, middleware.ts |
| 2 | RFQ Core (Numbering, Pipeline, Revisions, Filters) | ✅ Built | rfq-pipeline.ts, rfq-filters.ts, rfqs/ pages |
| 3 | Department Workflow (State Machine, Tasks, Escalation) | ✅ Built | workflow/types.ts, validation.ts, service.ts |
| 4 | Document Management (R2, Versioning, Security) | ✅ Built | documents/service.ts, migration 033 |
| 5 | Notifications (25 types, Email, Reminders, Escalation) | ✅ Built | notifications/types.ts, service.ts, cron.ts, templates.ts |
| 6 | Costing & Quotation (8 sections, Formulas, Approval) | ✅ Built | costing/engine.ts, migration 034 |
| 7 | Customer Intelligence (Health, Scoring, Trends) | ✅ Built | customers/intelligence.ts, migration 032 |
| 8 | Analytics (46 KPIs, 16 query functions) | ✅ Built | analytics/types.ts, service.ts |
| 9 | Reporting (40 reports, Export, Scheduling) | ✅ Built | reporting/engine.ts, migration 035 |
| 10 | Administration (Workflow templates in costing-workflow.ts) | ✅ Built | costing-workflow.ts, settings pages |
| 11 | Demo System (300 RFQs, 50 customers, 12 users) | ✅ Built | demo/constants.ts, generator.ts |
| 12 | Commercial SaaS (4 plans, Gating, Usage, Billing) | ✅ Built | subscription/engine.ts, migration 036 |

---

## Complete Module Inventory

### Migrations (030-036: New RFQ Tracker Modules)

| # | File | Tables/Changes |
|---|------|----------------|
| 030 | rfq_workflow_evolution.sql | rfq_parallel_reviews, rfq_revisions, rfq_pricing, rfq_number_seq + new columns |
| 031 | email_queue_enhance.sql | retry_count, body_html on email_queue |
| 032 | customer_intelligence.sql | customer_contacts, customer_documents, customer_activity_logs + enhanced fields |
| 033 | document_management.sql | documents, document_versions, document_downloads, document_approvals, document_tags, document_activity_logs |
| 034 | costing_quotation.sql | cost_sheets, cost_materials, cost_processes, cost_tools, cost_bought_out, cost_indirect, commercial_reviews, quotations, quotation_number_seq |
| 035 | reporting_engine.sql | saved_reports, scheduled_reports, report_logs |
| 036 | saas_subscription.sql | subscription_plans, subscriptions, tenant_usage, invoices, payments, subscription_logs |

### Service Layer

| Module | File | Functions |
|--------|------|-----------|
| **Workflow** | workflow/types.ts | RFQ_STATUSES (12), TASK_STATUSES (7), VALID_TRANSITIONS, STAGE_OWNER |
| | workflow/validation.ts | validateTransition, validateEntryConditions, validateTaskTransition, validateRevision |
| | workflow/service.ts | transitionRfqStatus, transitionTaskStatus, managementAction, createRevision, recordOutcome |
| | workflow/escalation.ts | calculateSla, processOverdueTasksAndEscalate, processOverdueRfqs |
| **Notifications** | notifications/types.ts | 25 types, 7 categories, channels, ESCALATION_MATRIX (5 levels), REMINDER_SCHEDULE |
| | notifications/templates.ts | renderTemplate (15 email templates) |
| | notifications/service.ts | dispatch, 14 typed notify functions, recipient resolvers |
| | notifications/cron.ts | processNotificationCron (reminders + escalations + email queue) |
| **Analytics** | analytics/types.ts | ManagementKpis, AgeingBucket, CustomerIntelligence, DeptPerformance, etc. |
| | analytics/service.ts | 16 query functions (KPIs, pipeline, cycle time, trends, comparisons, etc.) |
| **Costing** | costing/engine.ts | calcMaterialCost, calcProcessCost, createCostSheet, recalculateCostSheet, approval workflow, quotation engine |
| **Documents** | documents/service.ts | uploadDocument (auto-version), downloadDocument (audit), searchDocuments, lockRfqDocuments |
| **Customers** | customers/intelligence.ts | calculateHealthScore, getCustomerKpis, getCustomerDetail, getCustomerRankings, updateCustomerHealth |
| **Reporting** | reporting/engine.ts | 40 report definitions, generateReport, exportToCsv, exportToExcelXml, processScheduledReports |
| **Subscription** | subscription/engine.ts | hasFeature, canCreateRfq/User/Customer, canUploadFile, createTrialSubscription, upgradePlan |
| **Demo** | demo/generator.ts | seedDemoWorkspace (300 RFQs), resetDemoWorkspace |
| **Core** | rfq-pipeline.ts | 10 stages, canTransition, generateRfqNumber, areParallelReviewsComplete, initParallelReviews |
| | rbac.ts | RBAC matrix + WorkflowRole system (10 roles, canAdvanceStage, canCompleteParallelReview) |
| | rfq-filters.ts | IST date handling, computeMetrics, SQL builders, reminder classification |
| | audit.ts | logAudit, getClientIp |
| | auth.ts | hashPassword, verifyPassword, createSession, validateSession |
| | email.ts | sendEmail (Brevo API) |

### UI Components

| Component | File | Purpose |
|-----------|------|---------|
| RfqKpiStrip | components/RfqKpiStrip.astro | Scrollable KPI card strip |
| DeptActivityCard | components/DeptActivityCard.astro | Department review status card |
| RfqKpiCards | components/RfqKpiCards.astro | Context-aware dashboard KPIs |

### Pages (Existing, Updated)

| Page | Path | Updates Applied |
|------|------|----------------|
| RFQ List | /workspace/rfqs | New stages in filters, status colors, parallel review validation |
| RFQ Detail | /workspace/rfqs/[id] | Parallel reviews panel, revision history, new status colors |
| RFQ Create | /workspace/rfqs/new | customer_drawing_number, customer_part_number, industry fields |
| Pipeline | /workspace/rfqs/pipeline | 10-column kanban, updated transitions |
| Dashboard | /workspace | Existing dashboard (working) |
| Settings | /workspace/settings | Team, templates, audit logs |
| Customers | /workspace/customers | Existing (working) |

### Documentation

| Document | Location | Coverage |
|----------|----------|----------|
| Roles & Permissions Matrix | docs/ROLES_PERMISSIONS_MATRIX.md | 42 permissions × 9 roles = 378 cells |
| UI/UX Specification | docs/UI_UX_SPECIFICATION.md | Wireframes, components, responsive rules |
| Database Architecture | db/schema/DATABASE_ARCHITECTURE.md | ERD, enums, formulas, constraints |
| Full Schema DDL | db/schema/001_full_schema.sql | 16 tables (clean-room reference) |
| Workflow Architecture | src/lib/workflow/WORKFLOW_ARCHITECTURE.md | State machine, rules, API specs |
| Notification Architecture | src/lib/notifications/NOTIFICATION_ARCHITECTURE.md | 25 types, escalation, email |
| Analytics Architecture | src/lib/analytics/ANALYTICS_ARCHITECTURE.md | 46 KPIs, drill-down, exports |
| Customer Architecture | src/lib/customers/CUSTOMER_ARCHITECTURE.md | Health engine, rankings, alerts |
| Document Architecture | src/lib/documents/DOCUMENT_ARCHITECTURE.md | Versioning, security, R2 |
| Costing Architecture | src/lib/costing/COSTING_ARCHITECTURE.md | Formulas, approval, quotations |
| Reporting Architecture | src/lib/reporting/REPORTING_ARCHITECTURE.md | 40 reports, scheduling, exports |
| Demo Architecture | src/lib/demo/DEMO_ARCHITECTURE.md | 300 RFQs, sandbox, reset |
| SaaS Architecture | src/lib/subscription/SAAS_ARCHITECTURE.md | Plans, gating, billing |


---

## Remaining Work: UI Pages to Wire Services

The service layer is complete. What remains is connecting these services to Astro pages (API routes + SSR pages):

### Priority 1: API Routes (wire service functions to HTTP endpoints)

| Endpoint | Service Function | Status |
|----------|-----------------|--------|
| POST /api/workflow/transition | workflow/service.transitionRfqStatus | Needs page |
| POST /api/workflow/task | workflow/service.transitionTaskStatus | Needs page |
| POST /api/workflow/management-action | workflow/service.managementAction | Needs page |
| POST /api/workflow/revision | workflow/service.createRevision | Needs page |
| POST /api/documents/upload | documents/service.uploadDocument | Needs page |
| GET /api/documents/download/:id | documents/service.downloadDocument | Needs page |
| GET /api/analytics/:report | analytics/service.* | Needs page |
| POST /api/costing/sheets | costing/engine.createCostSheet | Needs page |
| POST /api/costing/quotation | costing/engine.createQuotation | Needs page |
| GET /api/subscription | subscription/engine.getSubscriptionInfo | Needs page |
| POST /api/reports/generate | reporting/engine.generateReport | Needs page |
| POST /api/demo/seed | demo/generator.seedDemoWorkspace | Needs page |

### Priority 2: New UI Pages

| Page | Purpose | Key Service |
|------|---------|-------------|
| /workspace/tasks | Department task list (my tasks) | workflow/service |
| /workspace/tasks/:id | Task detail with actions | workflow/service |
| /workspace/costing/:rfqId | Cost sheet editor (8 sections) | costing/engine |
| /workspace/quotations/:id | Quotation view + submit | costing/engine |
| /workspace/documents | Document dashboard | documents/service |
| /workspace/analytics | Management analytics | analytics/service |
| /workspace/reports | Report center | reporting/engine |
| /workspace/admin/subscription | Plan & usage | subscription/engine |

---

## Deployment Steps

### 1. Apply Migrations
```bash
wrangler d1 execute mfgcal-workspace --file=migrations/030_rfq_workflow_evolution.sql
wrangler d1 execute mfgcal-workspace --file=migrations/031_email_queue_enhance.sql
wrangler d1 execute mfgcal-workspace --file=migrations/032_customer_intelligence.sql
wrangler d1 execute mfgcal-workspace --file=migrations/033_document_management.sql
wrangler d1 execute mfgcal-workspace --file=migrations/034_costing_quotation.sql
wrangler d1 execute mfgcal-workspace --file=migrations/035_reporting_engine.sql
wrangler d1 execute mfgcal-workspace --file=migrations/036_saas_subscription.sql
```

### 2. Build & Deploy
```bash
npm run deploy
```

### 3. Seed Demo Data
Hit the seed endpoint after deployment (admin only):
```
POST https://mfgcal.com/api/demo/seed
```

---

## Security Enforcement Summary

| Rule | Implementation |
|------|----------------|
| Multi-tenant isolation | company_id on every query (middleware + service) |
| RFQ creation restricted to BD | canCreateRfqWorkflow() in rbac.ts |
| Stage advancement validated | VALID_TRANSITIONS + STAGE_OWNER in workflow/types.ts |
| Download restricted to Mgmt/Admin | canDownload() in documents/service.ts |
| Costing hidden from depts | hasFeature() + role checks |
| Audit immutable | No DELETE/UPDATE on activity_logs |
| Session-based auth | KV sessions, 30-day expiry |
| Password security | PBKDF2-SHA256, 100K iterations |
| File access mediated | R2 bucket private, Worker-only access |
| Feature gating | hasFeature(db, companyId, feature) per plan |
| License enforcement | canCreateRfq/User/Customer before every create |

---

## Performance Design

| Requirement | Implementation |
|-------------|---------------|
| 100K+ RFQs | Compound indexes on (company_id, status), (company_id, quote_due_date) |
| 10K+ Customers | Indexed customer_code, customer_name, health_status |
| 1M+ Attachments | R2 unlimited storage, D1 metadata only |
| <2s response | Server-side rendering, no client JS frameworks, D1 edge queries |
| Dashboard speed | Denormalized rfq_age_days (cron-updated), precomputed health_score |

---

## Testing Checklist

| Category | Tests | Location |
|----------|-------|----------|
| Filter logic | 44 tests | tests/rfq-filters.test.ts |
| Workflow transitions | To add | tests/workflow.test.ts |
| RBAC permissions | To add | tests/rbac.test.ts |
| Costing formulas | To add | tests/costing.test.ts |
| Customer health | To add | tests/customer-health.test.ts |

---

## Total Codebase (New Modules Only)

| Category | Files | Lines |
|----------|-------|-------|
| Migrations (030-036) | 7 | ~530 |
| Service Layer | 14 | ~3,200 |
| Architecture Docs | 9 | ~2,800 |
| UI Components | 2 | ~115 |
| Updated Pages | 4 | ~350 changes |
| Reference Schema | 3 | ~770 |
| **Total New** | **39 files** | **~7,765 lines** |

---

## Build Verification

```
✅ astro build — Complete (3.2s)
✅ vitest run — 44 tests passing
✅ No TypeScript errors in build
✅ All service files compile cleanly
✅ All migrations are valid SQLite DDL
```

---

*This blueprint represents the complete implementation state of MfgCal RFQ Tracker as of 2026-06-19.*
