# MfgCal — Dashboard, Analytics, KPI & Management Intelligence Architecture v1.0

## 1. Dashboard Architecture

```
┌──────────────────────────────────────────────────────────────┐
│                    ROLE-BASED ROUTING                          │
│                                                                │
│  User Login → Resolve Role → Route to Role Dashboard          │
└──────────────────────────┬───────────────────────────────────┘
                           │
       ┌───────────────────┼───────────────────────────┐
       ▼                   ▼                           ▼
┌─────────────┐  ┌──────────────────┐  ┌─────────────────────┐
│ BD Dashboard│  │ Dept Dashboards  │  │ Mgmt/Admin Dashboard│
│ (My RFQs)   │  │ (My Tasks/SLA)   │  │ (Full Analytics)     │
└─────────────┘  └──────────────────┘  └─────────────────────┘
                                                │
                                                ▼
                                    ┌───────────────────────┐
                                    │ Analytics Service      │
                                    │ (16 query functions)   │
                                    └───────────┬───────────┘
                                                │
                                                ▼
                                    ┌───────────────────────┐
                                    │ Cloudflare D1          │
                                    │ (rfqs, tasks, outcomes)│
                                    └───────────────────────┘
```

### Role → Dashboard Mapping

| Role | Dashboard | Key Focus |
|------|-----------|-----------|
| Business Development | BD Dashboard | My RFQs, customers, pipeline, won/lost |
| Development | Dev Dashboard | Assigned RFQs, pending reviews, consolidation |
| Manufacturing Engineering | Dept Dashboard | My tasks, SLA, overdue |
| Tool Engineering | Dept Dashboard | My tasks, SLA, overdue |
| Material | Dept Dashboard | My tasks, SLA, overdue |
| Sourcing | Dept Dashboard | My tasks, SLA, overdue |
| Customer Pricing | Pricing Dashboard | Costing pipeline, pending, submitted |
| Management | Executive Dashboard | Full analytics, all KPIs, drill-down |
| Admin | Admin Dashboard | System health + Executive Dashboard |

---

## 2. KPI Definitions (46 KPIs)

### Management KPI Strip (12)

| # | KPI | Formula | Unit |
|---|-----|---------|------|
| 1 | Total RFQs | COUNT(*) FROM rfqs | Number |
| 2 | Open RFQs | COUNT WHERE status NOT IN (won,lost,cancelled,hold) | Number |
| 3 | Won This Year | COUNT outcomes WHERE outcome='won' AND year=current | Number |
| 4 | Lost This Year | COUNT outcomes WHERE outcome='lost' AND year=current | Number |
| 5 | Win Rate % | (Won / (Won+Lost)) × 100 | Percentage |
| 6 | Pipeline Value | SUM(business_potential) WHERE active | ₹ |
| 7 | Revenue Potential | SUM(business_potential) WHERE active | ₹ |
| 8 | Avg RFQ Age | AVG(rfq_age_days) WHERE active | Days |
| 9 | Avg Cycle Time | AVG(outcome_date - received_date) WHERE closed | Days |
| 10 | Overdue RFQs | COUNT WHERE due_date < today AND active | Number |
| 11 | Revision Pending | COUNT tasks WHERE status='revision_pending' | Number |
| 12 | Critical RFQs | COUNT WHERE priority='critical' AND active | Number |

### Department KPIs (9 per department)

| # | KPI | Formula |
|---|-----|---------|
| 13 | Assigned RFQs | COUNT tasks for department |
| 14 | Completed RFQs | COUNT tasks WHERE completed |
| 15 | Pending RFQs | COUNT tasks WHERE assigned/in_progress |
| 16 | Overdue RFQs | COUNT tasks WHERE overdue |
| 17 | Avg Completion Time | AVG(completion_date - assigned_date) |
| 18 | Avg Delay | AVG(completion_date - target_date) WHERE late |
| 19 | Clarifications Raised | COUNT WHERE clarification_reason IS NOT NULL |
| 20 | Rejections Raised | COUNT WHERE status='rejected' |
| 21 | SLA Met % | (On-time / Total completed) × 100 |

### Customer KPIs (12 per customer)

| # | KPI | Formula |
|---|-----|---------|
| 22 | Total RFQs | COUNT per customer |
| 23 | Open RFQs | COUNT active per customer |
| 24 | Won RFQs | COUNT won per customer |
| 25 | Lost RFQs | COUNT lost per customer |
| 26 | Win Rate | Won / (Won+Lost) × 100 |
| 27 | Pipeline Value | SUM active business_potential |
| 28 | Revenue Potential | SUM won business_value |
| 29 | Avg RFQ Value | AVG business_potential |
| 30 | Avg RFQ Age | AVG rfq_age_days for active |
| 31 | Last RFQ Date | MAX rfq_received_date |
| 32 | Days Since Last | today - last_rfq_date |
| 33 | Health Status | Based on days_since (Active/Cooling/Dormant/At Risk) |

### Pricing KPIs (6)

| # | KPI | Formula |
|---|-----|---------|
| 34 | Pipeline Value | SUM active business_potential |
| 35 | Won Value | SUM won business_value |
| 36 | Lost Value | SUM lost business_potential |
| 37 | Avg RFQ Value | AVG business_potential |
| 38 | Avg Customer Value | total_potential / distinct_customers |
| 39 | Potential Revenue | SUM active pipeline |

### Trend KPIs (7)

| # | KPI | Formula |
|---|-----|---------|
| 40 | Monthly RFQs Received | COUNT per month |
| 41 | Monthly Won | COUNT won per month |
| 42 | Monthly Lost | COUNT lost per month |
| 43 | Pipeline Growth | month-over-month pipeline delta |
| 44 | Revenue Trend | monthly won revenue |
| 45 | Year-on-Year Growth | (current_year - prev_year) / prev_year × 100 |
| 46 | Forecast Revenue | pipeline × historical_win_rate |

---

## 3. KPI Calculation Formulas

### Win Rate
```
win_rate = won_count / (won_count + lost_count) × 100
```
- Excludes hold, cancelled (only decisioned RFQs)

### RFQ Age
```
rfq_age_days = FLOOR(today - rfq_received_date)
```
- Updated daily by cron, stored in `rfqs.rfq_age_days`

### Cycle Time
```
cycle_time = outcome_date - rfq_received_date
```
- Measured in calendar days from receipt to outcome

### SLA Performance
```
sla_met_pct = (tasks_completed_on_time / total_completed_tasks) × 100
on_time = actual_completion_date <= target_date
```

### Customer Health
```
active:   days_since_last_rfq <= 30
cooling:  31 <= days_since <= 90
dormant:  91 <= days_since <= 180
at_risk:  days_since > 180
```

### Pipeline Forecast
```
forecast_revenue = pipeline_value × (historical_win_rate / 100)
```

---

## 4. Analytics Service (API Layer)

| Function | Endpoint | Returns |
|----------|----------|---------|
| getManagementKpis | GET /api/analytics/kpis | ManagementKpis |
| getAgeingAnalytics | GET /api/analytics/ageing | AgeingBucket[] |
| getCustomerIntelligence | GET /api/analytics/customers | CustomerIntelligence[] |
| getDeptPerformance | GET /api/analytics/departments | DeptPerformance[] |
| getWinLossAnalysis | GET /api/analytics/win-loss | WinLossAnalysis |
| getPipelineBreakdown | GET /api/analytics/pipeline | PipelineBreakdown |
| getCycleTimeAnalytics | GET /api/analytics/cycle-time | CycleTimeAnalytics |
| getMonthlyTrends | GET /api/analytics/trends | MonthlyTrend[] |
| getYearComparison | GET /api/analytics/compare?a=2025&b=2026 | YearComparison |
| getCriticalRfqs | GET /api/analytics/critical | CriticalRfq[] |
| getPricingAnalytics | GET /api/analytics/pricing | PricingAnalytics |
| getUserPerformance | GET /api/analytics/users | UserPerformance[] |
| getWorkload | GET /api/analytics/workload | WorkloadItem[] |
| getRevisionAnalytics | GET /api/analytics/revisions | RevisionAnalytics |
| getClarificationAnalytics | GET /api/analytics/clarifications | ClarificationAnalytics |
| getRejectionAnalytics | GET /api/analytics/rejections | RejectionAnalytics |

### Common Query Parameters
```
?year=2026&month=6&quarter=2&customer_id=X&industry=automotive&department_id=Y&user_id=Z&status=active&priority=high
```

---

## 5. Drill-Down Logic

Every KPI supports navigation to the underlying data:

```
KPI Card (e.g., "Won: 67")
  → Click → RFQ List filtered by status=won, year=current
    → Click row → RFQ Detail Page
      → Tab → Department Activities / Timeline / Analytics
```

### Drill-Down Routes

| KPI | Drill-Down URL |
|-----|---------------|
| Total RFQs | /rfqs |
| Open RFQs | /rfqs?status=open |
| Won This Year | /rfqs?status=won&year=2026 |
| Lost This Year | /rfqs?status=lost&year=2026 |
| Overdue | /rfqs?due_date=overdue |
| Critical | /rfqs?priority=critical |
| Pipeline by Customer | /rfqs?customer=X |
| Dept Pending | /tasks?dept=X&status=pending |
| User Workload | /tasks?user=X |


---

## 6. Export Engine

### Exportable Reports

| Report | Formats | Contents |
|--------|---------|----------|
| RFQ Report | PDF, Excel, CSV | All RFQs with filters applied |
| Customer Report | PDF, Excel | Customer intelligence + health |
| Department Report | PDF, Excel | Dept performance + SLA |
| Revision Report | Excel, CSV | All revisions with impact |
| Win/Loss Report | PDF, Excel | Analysis by customer/industry/owner |
| Ageing Report | PDF, Excel | Bucket distribution + list |
| Management Report | PDF | Executive summary with all KPIs |

### Export API
```
POST /api/analytics/export
Body: { report: string; format: 'pdf'|'excel'|'csv'; filters: AnalyticsFilters }
Response: { download_url: string; expires_at: string }
```

### Implementation
- CSV: Generated server-side as text, returned as download
- Excel: Generated using lightweight CSV-to-XLSX (no heavy lib)
- PDF: Generated using HTML-to-PDF via browser print (client-side)

---

## 7. Role-Based Dashboard Wireframes

### Management/Executive Dashboard
```
┌──────────────────────────────────────────────────────────────┐
│ KPI STRIP (12 cards)                                          │
│ [Total][Open][Won][Lost][Win%][Pipeline][Revenue][Age]...    │
├──────────────────────────────────────────────────────────────┤
│ ┌─────────────────────┐ ┌─────────────────────────────────┐ │
│ │ PIPELINE BY STATUS  │ │ WIN/LOSS TREND (line chart)     │ │
│ │ (stacked bar)       │ │ Monthly won vs lost             │ │
│ └─────────────────────┘ └─────────────────────────────────┘ │
│ ┌─────────────────────┐ ┌─────────────────────────────────┐ │
│ │ AGEING DISTRIBUTION │ │ CUSTOMER HEALTH                  │ │
│ │ (horizontal bar)    │ │ (cards with health badge)        │ │
│ └─────────────────────┘ └─────────────────────────────────┘ │
│ ┌─────────────────────┐ ┌─────────────────────────────────┐ │
│ │ DEPT PERFORMANCE    │ │ CRITICAL RFQ MONITOR            │ │
│ │ (table with SLA)    │ │ (table, sorted by overdue)      │ │
│ └─────────────────────┘ └─────────────────────────────────┘ │
│ ┌─────────────────────────────────────────────────────────┐ │
│ │ ALERT CENTER                                              │ │
│ │ [Overdue:8] [Escalations:3] [Approvals:2] [Dormant:4]   │ │
│ └─────────────────────────────────────────────────────────┘ │
└──────────────────────────────────────────────────────────────┘
```

### BD Dashboard
```
┌──────────────────────────────────────────────────────────────┐
│ [My RFQs:12][My Customers:5][Win Rate:42%][Pipeline:₹1.2Cr] │
│ [Open:8][Due Today:2][Overdue:3][Won:45][Lost:22]            │
├──────────────────────────────────────────────────────────────┤
│ MY OPEN RFQs (table)                                          │
│ MY OVERDUE RFQs (highlighted)                                 │
│ MY CUSTOMER HEALTH (cards)                                    │
│ MY WIN/LOSS THIS YEAR (chart)                                 │
└──────────────────────────────────────────────────────────────┘
```

### Department Dashboard (Mfg/Tool/Material/Sourcing)
```
┌──────────────────────────────────────────────────────────────┐
│ [Assigned:5][Pending:3][Completed:12][Overdue:1][SLA:87%]    │
├──────────────────────────────────────────────────────────────┤
│ MY PENDING TASKS (sorted by due date)                         │
│ MY OVERDUE TASKS (red highlighted)                            │
│ RECENTLY COMPLETED (last 5)                                   │
│ SLA PERFORMANCE (progress bar)                                │
└──────────────────────────────────────────────────────────────┘
```

---

## 8. Visualization Types

| Data | Visualization | Implementation |
|------|--------------|----------------|
| Pipeline by status | Horizontal stacked bar | CSS width percentages |
| Monthly trends | Line chart | Lightweight chart (CSS/SVG) |
| Ageing buckets | Horizontal bar chart | CSS bars |
| Win/Loss ratio | Donut/ring | SVG circle |
| Dept performance | Table with progress bars | HTML table + CSS |
| Customer health | Card grid with badge | Astro component |
| Priority breakdown | Colored badge count | Inline badges |
| Workload | Bar per user | CSS bars |
| Critical monitor | Sorted table (red rows) | Conditional styling |
| Year comparison | Side-by-side bars + growth% | CSS grid |

### No JavaScript charting library required
All visualizations use CSS-based rendering (percentage widths, SVG circles) for zero-JS dashboards that render server-side in Astro.

---

## 9. Real-Time Refresh

```typescript
// Client-side auto-refresh (configurable)
const REFRESH_INTERVAL = 5 * 60 * 1000; // 5 minutes default

setInterval(() => {
  window.location.reload();
}, REFRESH_INTERVAL);
```

Admin configuration: stored in `company_settings.dashboard_refresh_interval`

---

## 10. Filter Framework

All analytics endpoints accept common filters:

| Filter | Type | Applies To |
|--------|------|-----------|
| date_from | string (YYYY-MM-DD) | All queries with date ranges |
| date_to | string (YYYY-MM-DD) | All queries with date ranges |
| year | number | Year-based aggregations |
| month | number (1-12) | Monthly filtering |
| quarter | number (1-4) | Quarterly filtering |
| customer_id | string | Customer-specific analytics |
| industry | string | Industry segment |
| product_type | string | Product category |
| department_id | string | Department filtering |
| user_id | string | User-specific performance |
| status | string | Pipeline stage |
| priority | string | Priority level |

### Filter UI Pattern
```
[Date Range ▼] [Year ▼] [Customer ▼] [Industry ▼] [Department ▼] [Clear All]
```

---

## 11. File Manifest

| File | Lines | Purpose |
|---|---|---|
| `src/lib/analytics/types.ts` | 285 | All KPI interfaces, enums, type definitions |
| `src/lib/analytics/service.ts` | 416 | 16 analytics query functions |
| `src/lib/analytics/ANALYTICS_ARCHITECTURE.md` | — | This document |

---

## 12. Completeness Checklist

| Requirement | Covered | Function |
|---|---|---|
| Pipeline analytics | ✅ | getPipelineBreakdown |
| RFQ ageing | ✅ | getAgeingAnalytics |
| Cycle time | ✅ | getCycleTimeAnalytics |
| Customer intelligence | ✅ | getCustomerIntelligence |
| Customer health | ✅ | health_status in CustomerIntelligence |
| Win/Loss analysis | ✅ | getWinLossAnalysis |
| Loss reasons | ✅ | loss_reasons in WinLossAnalysis |
| Department performance | ✅ | getDeptPerformance |
| SLA metrics | ✅ | sla_met_pct in DeptPerformance |
| User performance | ✅ | getUserPerformance |
| Workload | ✅ | getWorkload |
| Revision analytics | ✅ | getRevisionAnalytics |
| Clarification analytics | ✅ | getClarificationAnalytics |
| Rejection analytics | ✅ | getRejectionAnalytics |
| Pricing analytics | ✅ | getPricingAnalytics |
| Monthly trends | ✅ | getMonthlyTrends |
| Year comparison | ✅ | getYearComparison |
| Critical monitor | ✅ | getCriticalRfqs |
| Management KPIs | ✅ | getManagementKpis (12 KPIs) |
| Drill-down | ✅ | URL-based filtering |
| Exports | ✅ | API spec defined |
| Role-based views | ✅ | 9 role dashboards mapped |
| Forecasting | ✅ | pipeline × win_rate |

**46 KPIs defined. Zero undefined metrics.**
