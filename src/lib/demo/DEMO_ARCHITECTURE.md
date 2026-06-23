# MfgCal — Demo Workspace & Sandbox Architecture v1.0

## 1. Demo Workspace Architecture

```
┌──────────────────────────────────────────────────────────┐
│              DEMO SEED ENGINE                              │
│  seedDemoWorkspace(db) → 300 RFQs + full ecosystem       │
└──────────────────────────┬───────────────────────────────┘
                           │
              ┌────────────┼────────────────┐
              ▼            ▼                ▼
       ┌───────────┐ ┌────────────┐ ┌──────────────┐
       │ Company   │ │ 50 Customers│ │ 300 RFQs    │
       │ 9 Depts   │ │ 4 types    │ │ 3 years     │
       │ 12 Users  │ │ 6 industries│ │ 12 statuses │
       └───────────┘ └────────────┘ └──────────────┘
                                          │
                           ┌──────────────┼──────────────┐
                           ▼              ▼              ▼
                    ┌────────────┐ ┌────────────┐ ┌──────────┐
                    │ Tasks      │ │ Quotations │ │ Revisions│
                    │ (4 depts   │ │ (250)      │ │ (75 RFQs)│
                    │  per RFQ)  │ │            │ │          │
                    └────────────┘ └────────────┘ └──────────┘
```

## 2. Data Volume Summary

| Entity | Count | Coverage |
|--------|-------|----------|
| Company | 1 | MfgCal Manufacturing Solutions Pvt Ltd |
| Departments | 9 | BD, DEV, MFG_ENG, TOOL_ENG, MATERIAL, SOURCING, PRICING, MGMT, ADMIN |
| Users | 12 | 2 BD, 2 DEV, 1 each dept, 2 MGMT, 1 ADMIN |
| Customers | 50 | 15 OEM, 20 Tier-1, 15 Tier-2 |
| RFQs | 300 | 100 (2025) + 130 (2026) + 70 (2027) |
| Department Tasks | ~800+ | 4 reviews per applicable RFQ |
| Quotations | 250 | 80 won, 70 lost, 70 submitted, 30 draft |
| Revisions | ~150 | 75 RFQs × 1-3 revisions each |
| Activity Logs | 100 | Sample audit trail |
| Notifications | 50 | Mixed types |

## 3. Multi-Year Data Structure

| Year | RFQs | Purpose |
|------|------|---------|
| 2025 | 100 | Historical data for year comparison, trends |
| 2026 | 130 | Current year (primary demo year) |
| 2027 | 70 | Future pipeline, SOP dates, forecasting |

**Growth story**: 100 → 130 → 220 (projected) = 30% YoY growth demonstrated

## 4. Status Distribution

| Status | ~Count | Purpose |
|--------|--------|---------|
| rfq_received | 15 | New RFQs for BD to process |
| rfq_preparation | 10 | DEV working |
| department_reviews | 25 | Active parallel reviews (tasks visible) |
| development_consolidation | 8 | DEV consolidating |
| pricing_review | 12 | Pricing team active |
| management_review | 8 | Pending approvals |
| quote_preparation | 5 | Quotations being generated |
| quote_submitted | 20 | Awaiting customer decision |
| won | 120 | Won business (revenue data) |
| lost | 60 | Lost analysis data |
| hold | 10 | On-hold RFQs |
| cancelled | 7 | Cancelled |

## 5. Demo User Profiles

| User | Dept | Demo Purpose |
|------|------|-------------|
| Rahul Sharma | BD | Primary BD user — RFQ creation, pipeline view |
| Priya Patel | BD | Secondary BD — customer management |
| Amit Kumar | DEV | Development lead — review coordination |
| Neha Joshi | DEV | Development — consolidation |
| Vikas Singh | MFG_ENG | Manufacturing reviews |
| Sandeep Verma | TOOL_ENG | Tooling reviews |
| Ankit Shah | MATERIAL | Material reviews |
| Kunal Desai | SOURCING | Sourcing reviews |
| Rohit Mehta | PRICING | Cost sheets & quotations |
| Anil Kapoor | MGMT | Director — approvals, executive dashboard |
| Suresh Rao | MGMT | Plant Head — operations view |
| Admin User | ADMIN | System administration |

## 6. Pipeline Value Targets

| Metric | Target | How Generated |
|--------|--------|---------------|
| Active Pipeline | ₹50+ Crore | Sum of business_potential for active RFQs (₹50K-₹2.5Cr each) |
| Won Revenue | ₹15+ Crore | Sum of won outcomes |
| Lost Value | ₹10+ Crore | Sum of lost RFQ potentials |
| Avg RFQ Value | ₹5-8 Lakhs | Median of all business_potential |

## 7. Sandbox Environment Design

### Trial Flow
```
Prospect Signs Up → Clone Demo Data → Separate Sandbox → Trial Period → Delete
```

### Rules
- Sandbox is a **copy** of demo data with new company_id
- Prospect can modify their sandbox freely
- Master demo data is never affected
- After trial (14/30 days), sandbox auto-deleted
- Sandbox has same schema, same seed data

### Implementation
```typescript
async function createTrialWorkspace(db, trialCompanyId, trialUserEmail) {
  // 1. Clone demo company with new ID
  // 2. Clone departments, users (with trial user as admin)
  // 3. Clone customers, RFQs, tasks (all company_id = trialCompanyId)
  // 4. Set trial expiry
}
```

## 8. Reset Mechanism

### Admin Action: "Reset Demo Workspace"
1. Deletes all data WHERE company_id = demo_company
2. Re-runs `seedDemoWorkspace(db)`
3. Restores to original pristine state
4. Takes ~10-30 seconds for 300 RFQs

### Endpoint
```
POST /api/admin/reset-demo
Auth: Admin only
Response: { success, stats: { rfqs: 300, customers: 50, ... } }
```

## 9. Demo Security Rules

| Rule | Implementation |
|------|----------------|
| Demo data isolated | All demo data has company_id = 'demo_company' |
| Cannot affect production | company_id filter on every query |
| Demo users cannot access real data | Scoped by company_id |
| Real users cannot access demo | company_id mismatch blocks |
| Reset is non-destructive to other companies | DELETE WHERE company_id = X only |

## 10. Dashboard Population Guarantee

Every dashboard widget has data:

| Widget | Guaranteed Data |
|--------|----------------|
| Pipeline by status | 12 statuses populated |
| KPI strip | All 12 KPIs non-zero |
| Customer health | All 4 statuses have customers |
| Department performance | All 6 depts have tasks |
| Monthly trends | 12 months of data |
| Year comparison | 2025 vs 2026 available |
| Win/Loss analysis | 120 won + 60 lost |
| Ageing buckets | All 5 buckets populated |
| Critical monitor | High/critical priority RFQs exist |
| Overdue tasks | Realistic overdue cases present |

## 11. File Manifest

| File | Lines | Purpose |
|---|---|---|
| `src/lib/demo/constants.ts` | 112 | 50 customers, 12 users, 40 parts, processes, reasons |
| `src/lib/demo/generator.ts` | 176 | seedDemoWorkspace + resetDemoWorkspace |
| `src/lib/demo/DEMO_ARCHITECTURE.md` | — | This document |
