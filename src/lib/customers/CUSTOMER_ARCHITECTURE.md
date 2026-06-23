# MfgCal — Customer Management & Intelligence Engine Architecture v1.0

## 1. Module Architecture

```
┌──────────────────────────────────────────────────────────────┐
│                    CUSTOMER MODULE                             │
├──────────────────────────────────────────────────────────────┤
│                                                                │
│  ┌─────────────┐  ┌──────────────┐  ┌─────────────────────┐ │
│  │ Customer    │  │ Intelligence │  │ Health Engine        │ │
│  │ CRUD        │  │ Service      │  │ (Cron: daily)        │ │
│  └─────────────┘  └──────────────┘  └─────────────────────┘ │
│                                                                │
│  ┌─────────────┐  ┌──────────────┐  ┌─────────────────────┐ │
│  │ Contacts    │  │ Documents    │  │ Alert Center         │ │
│  │ Manager     │  │ Manager      │  │                      │ │
│  └─────────────┘  └──────────────┘  └─────────────────────┘ │
│                                                                │
│  ┌─────────────────────────────────────────────────────────┐ │
│  │ Analytics: KPIs, Rankings, Trends, Forecasting           │ │
│  └─────────────────────────────────────────────────────────┘ │
└──────────────────────────────────────────────────────────────┘
```

## 2. Database Schema

### customers (enhanced)
| Column | Type | Purpose |
|--------|------|---------|
| id | TEXT PK | UUID |
| company_id | TEXT FK | Multi-tenancy |
| customer_code | TEXT | Unique per company |
| customer_name | TEXT | Display name |
| customer_type | TEXT | oem/tier1/tier2/other |
| industry | TEXT | Segment |
| gst_number | TEXT | Tax ID |
| pan_number | TEXT | PAN |
| address, city, state, country, postal_code | TEXT | Location |
| website | TEXT | URL |
| category | TEXT | oem/tier1/tier2/supplier/other |
| bd_owner_id | TEXT FK→users | Assigned BD |
| account_manager_id | TEXT FK→users | Account manager |
| preferred_currency | TEXT | INR/USD/EUR |
| payment_terms | TEXT | Net 30, etc. |
| incoterms | TEXT | FOB, CIF, etc. |
| delivery_terms | TEXT | Ex-works, etc. |
| health_status | TEXT | active/cooling/dormant/at_risk |
| health_score | INTEGER | 0-100 |
| last_rfq_date | TEXT | Cached for performance |
| days_since_last_rfq | INTEGER | Cached, updated by cron |
| status | TEXT | active/inactive |

### customer_contacts
| Column | Type |
|--------|------|
| id | TEXT PK |
| company_id | TEXT FK |
| customer_id | TEXT FK |
| contact_type | TEXT (primary/secondary/commercial/technical/quality/management) |
| name | TEXT |
| designation | TEXT |
| department | TEXT |
| email | TEXT |
| phone | TEXT |
| mobile | TEXT |

### customer_documents
| Column | Type |
|--------|------|
| id | TEXT PK |
| company_id | TEXT FK |
| customer_id | TEXT FK |
| document_type | TEXT (agreement/nda/contract/quality_requirement/commercial/other) |
| file_name | TEXT |
| storage_path | TEXT |
| file_size | INTEGER |
| uploaded_by | TEXT FK |

### customer_activity_logs
| Column | Type |
|--------|------|
| id | TEXT PK |
| company_id | TEXT FK |
| customer_id | TEXT FK |
| action_type | TEXT |
| old_value | TEXT (JSON) |
| new_value | TEXT (JSON) |
| performed_by | TEXT FK |

---

## 3. Customer Health Engine

### Status Rules
| Status | Condition | Visual |
|--------|-----------|--------|
| Active | RFQ within 30 days | 🟢 Green |
| Cooling | 31-90 days since last RFQ | 🟡 Yellow |
| Dormant | 91-180 days since last RFQ | 🟠 Orange |
| At Risk | 180+ days since last RFQ | 🔴 Red |

### Health Score (0-100)
| Factor | Weight | Scoring |
|--------|--------|---------|
| Recency | 30 pts | ≤7d: +30, ≤30d: +20, ≤60d: +10, ≤90d: 0, ≤180d: -15, >180d: -30 |
| RFQ Frequency | 20 pts | ≥12/yr: +20, ≥6/yr: +15, ≥3/yr: +10, ≥1/yr: +5 |
| Win Rate | 20 pts | winRate/5 (capped at 20) |
| Growth | 15 pts | >50%: +15, >20%: +10, >0%: +5, <-20%: -10 |
| Pipeline | 15 pts | >₹1Cr: +15, >₹50L: +10, >₹10L: +5 |

### Cron Update
- Runs daily
- Queries all active customers
- Recalculates `health_status`, `health_score`, `days_since_last_rfq`
- Updates `last_rfq_date` from MAX(rfq_received_date)

---

## 4. Customer Intelligence Metrics

### KPI Strip (10 metrics)
| KPI | Calculation |
|-----|-------------|
| Total Customers | COUNT active customers |
| Active Customers | COUNT WHERE health_status = 'active' |
| Cooling Customers | COUNT WHERE health_status = 'cooling' |
| Dormant Customers | COUNT WHERE health_status = 'dormant' |
| At Risk Customers | COUNT WHERE health_status = 'at_risk' |
| Total RFQs | COUNT all RFQs |
| Won RFQs | COUNT outcomes WHERE won |
| Lost RFQs | COUNT outcomes WHERE lost |
| Pipeline Value | SUM active RFQ business_potential |
| Potential Revenue | SUM won business_value |

### Per-Customer Detail (15 metrics)
| Metric | Formula |
|--------|---------|
| Total RFQs | COUNT per customer |
| Open RFQs | COUNT active per customer |
| Won RFQs | COUNT won per customer |
| Lost RFQs | COUNT lost per customer |
| Win Rate | won / (won+lost) × 100 |
| Pipeline Value | SUM active business_potential |
| Revenue Potential | SUM won business_value |
| Avg RFQ Value | AVG business_potential |
| Avg Cycle Time | AVG(outcome_date - received_date) |
| Avg RFQ Age | AVG rfq_age_days |
| Last RFQ Date | MAX rfq_received_date |
| Days Since Last | today - last_rfq_date |
| Current Year RFQs | COUNT WHERE year = current |
| Previous Year RFQs | COUNT WHERE year = current-1 |
| RFQ Growth % | (current - previous) / previous × 100 |


---

## 5. Customer Rankings

| Ranking | Query | Display |
|---------|-------|---------|
| By RFQ Count | COUNT(rfqs) DESC | Top 10 by volume |
| By Pipeline Value | SUM(business_potential) DESC | Top 10 by active pipeline |
| By Revenue | SUM(won business_value) DESC | Top 10 by revenue earned |
| By Win Rate | won/(won+lost) DESC (min 3 RFQs) | Top 10 conversion |
| By Growth | (current_year - prev_year) DESC | Top 10 growing customers |

---

## 6. Customer Alert Center

| Alert | Condition | Severity |
|-------|-----------|----------|
| No RFQ 30 days | days_since > 30 & ≤ 60 | ⚠️ Warning |
| No RFQ 60 days | days_since > 60 & ≤ 90 | ⚠️ Warning |
| No RFQ 90 days | days_since > 90 & ≤ 180 | 🚨 Critical |
| At Risk | days_since > 180 | 🚨 Critical |
| Lost Major Opp | Lost RFQ with business_potential > ₹50L | 🚨 Critical |
| Pipeline Decline | Current year pipeline < 50% of previous | ⚠️ Warning |
| Win Rate Drop | Current year win rate < previous by >20% | ⚠️ Warning |

---

## 7. API Specifications

| Method | Endpoint | Purpose |
|--------|----------|---------|
| GET | /api/customers | List with filters, pagination |
| POST | /api/customers | Create customer |
| GET | /api/customers/:id | Detail with intelligence |
| PUT | /api/customers/:id | Update customer |
| DELETE | /api/customers/:id | Archive (soft delete) |
| GET | /api/customers/:id/contacts | List contacts |
| POST | /api/customers/:id/contacts | Add contact |
| PUT | /api/customers/:id/contacts/:cid | Update contact |
| GET | /api/customers/:id/documents | List documents |
| POST | /api/customers/:id/documents | Upload document |
| GET | /api/customers/:id/rfqs | Customer's RFQ list |
| GET | /api/customers/:id/intelligence | Full intelligence report |
| GET | /api/customers/:id/timeline | Activity timeline |
| GET | /api/customers/kpis | Module KPI strip |
| GET | /api/customers/rankings?by=revenue | Customer rankings |
| GET | /api/customers/alerts | Alert center |
| GET | /api/customers/health-summary | Health distribution |
| POST | /api/customers/export | Generate export |

### Query Parameters (List)
```
?search=&type=oem&industry=automotive&status=active&health=at_risk&bd_owner=user_id&country=India&page=1&limit=20&sort=pipeline_value
```

---

## 8. Export Engine

| Report | Format | Contents |
|--------|--------|----------|
| Customer Profile | PDF | Single customer full profile |
| Customer Report | Excel | All customers with KPIs |
| RFQ History | CSV | Customer's RFQ list |
| Customer Analytics | PDF | Intelligence report with charts |
| Customer Performance | Excel | Win/loss, pipeline, trends |

---

## 9. Security Model

| Role | Access Level |
|------|-------------|
| Business Development | View/edit assigned customers only |
| Development | View customer name only (via RFQ) |
| Manufacturing/Tool/Material/Sourcing | No customer access |
| Customer Pricing | View customer name + commercial info |
| Management | View all customers, all data |
| Admin | Full CRUD access |

### Data Visibility Matrix
| Field | BD | Pricing | Management | Admin |
|-------|-----|---------|------------|-------|
| Customer name | ✅ | ✅ | ✅ | ✅ |
| Contact details | ✅ | ❌ | ✅ | ✅ |
| Commercial terms | ✅ | ✅ | ✅ | ✅ |
| Pipeline value | ✅ | ✅ | ✅ | ✅ |
| Health score | ✅ | ❌ | ✅ | ✅ |
| Documents | ✅ | ❌ | ✅ | ✅ |

---

## 10. Audit Trail

| Action | Logged Data |
|--------|-------------|
| customer.created | All initial field values |
| customer.updated | Changed fields (old → new) |
| customer.archived | Reason, performed_by |
| contact.added | Contact details |
| contact.updated | Changed fields |
| contact.removed | Contact details |
| document.uploaded | File name, type, uploader |
| ownership.changed | Old owner → new owner |

---

## 11. File Manifest

| File | Lines | Purpose |
|---|---|---|
| `migrations/032_customer_intelligence.sql` | 76 | Schema: enhanced fields, contacts, documents, activity logs |
| `src/lib/customers/intelligence.ts` | 283 | Health engine, KPIs, detail, rankings, alerts, cron |
| `src/lib/customers/CUSTOMER_ARCHITECTURE.md` | — | This document |
