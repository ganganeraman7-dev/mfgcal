# MfgCal — Costing, Commercial Review & Quotation Engine Architecture v1.0

## 1. Costing Database Schema

### Tables (10)
| Table | Purpose | Key Fields |
|-------|---------|-----------|
| cost_sheets | Master cost record per RFQ version | total costs, margin, price, status, approval |
| cost_materials | Material line items | grade, weight, rate, scrap%, utilization% |
| cost_processes | Manufacturing process steps | process, cycle_time, machine_rate, labor_rate |
| cost_tools | Tooling breakdown | type, cost, development, tryout, validation |
| cost_bought_out | Purchased components | supplier, quote, MOQ, lead_time |
| cost_indirect | Packaging + logistics + overhead | per-part costs for each category |
| commercial_reviews | Commercial terms & competitor analysis | payment, incoterms, competitor price |
| quotations | Generated customer quotations | number, revision, price, status |
| quotation_number_seq | Auto-number for QUO-YYYY-MM-XXXX | sequence per company per month |
| rfq_outcomes (enhanced) | Win/loss capture with pricing detail | awarded_price, competitor, loss_category |

## 2. Costing Engine — Formula Library

### Material Cost
```
gross_weight = blank_weight / (utilization% / 100)
scrap_recovery = gross_weight × scrap% × rate × 0.30
material_cost_per_part = (gross_weight × rate) - scrap_recovery
```

### Process Cost
```
machine_cost = (cycle_time_sec / 3600) × machine_rate_per_hr
labor_cost = (cycle_time_sec / 3600) × labor_rate_per_hr
setup_per_part = setup_cost / batch_size
process_cost_per_part = machine_cost + labor_cost + setup_per_part
```

### Total Cost Per Part
```
total = material + process + bought_out + packaging + logistics + overhead
```

### Selling Price (from margin)
```
price = total_cost / (1 - margin% / 100)
```

### Margin (from price)
```
margin% = ((price - cost) / price) × 100
```

### Contribution
```
contribution = price - variable_cost
```

## 3. Commercial Review Module

### Fields
| Field | Purpose |
|-------|---------|
| payment_terms | Net 30, Net 60, etc. |
| credit_period | Days of credit |
| incoterms | FOB, CIF, EXW, FCA, etc. |
| delivery_terms | Ex-works, Delivered, etc. |
| tooling_terms | Upfront, amortized, customer-owned |
| warranty_terms | Duration and scope |
| penalty_clauses | Late delivery, quality, PPM |
| special_conditions | Customer-specific |
| competitor_price | Expected competitor quotation |
| target_market_price | Market benchmark |
| price_gap | Difference from target |

## 4. Quotation Engine

### Quotation Number Format
```
QUO-YYYY-MM-XXXX
```
Auto-generated per company per month.

### Revision Management
```
QUO-2026-06-0001-R0  (initial)
QUO-2026-06-0001-R1  (price revision)
QUO-2026-06-0001-R2  (commercial revision)
```

### Rules
- Never overwrite quotations
- Each revision is a separate record
- Previous revisions marked `status = 'revised'`
- New revision inherits quotation_number, increments revision
- Linked to approved cost_sheet

### Quotation Lifecycle
```
Draft → Approved → Submitted → Won/Lost
                              ↗ Revised (creates R+1)
```

## 5. Quote Comparison

Compare revisions side-by-side:
| Field | R0 | R1 | R2 | Delta |
|-------|----|----|----|----|
| Quoted Price | ₹85.50 | ₹82.00 | ₹80.00 | -6.4% |
| Margin % | 18% | 15% | 13% | -5pp |
| Material Cost | ₹42.00 | ₹42.00 | ₹41.50 | -1.2% |
| Process Cost | ₹18.50 | ₹18.50 | ₹18.50 | 0% |
| Tooling | ₹12L | ₹12L | ₹11.5L | -4.2% |

## 6. Approval Workflow

```
Draft ──→ Management Approval ──→ Approved ──→ Quotation Generated
  ↑                    │
  │                    ▼
  └── Rework ←── Rejected (reason mandatory)
```

### Status Transitions
| From | To | Actor | Condition |
|------|----|-------|-----------|
| draft | management_approval | Pricing | All cost sections filled |
| management_approval | approved | Management | Approve action |
| management_approval | rework | Management | Reject with reason |
| rework | management_approval | Pricing | Revisions applied, resubmit |
| approved | — | — | Generates quotation |

## 7. Security Model

| Role | View Costs | Edit Costs | Approve | View Margin | View Price |
|------|-----------|-----------|---------|-------------|------------|
| Customer Pricing | ✅ | ✅ | ❌ | ✅ | ✅ |
| Management | ✅ | ❌ | ✅ | ✅ | ✅ |
| Admin | ✅ | ✅ | ✅ | ✅ | ✅ |
| Business Development | ❌ | ❌ | ❌ | ❌ | ✅ (quoted only) |
| All Other Departments | ❌ | ❌ | ❌ | ❌ | ❌ |

## 8. Commercial Dashboard KPIs

| KPI | Calculation |
|-----|-------------|
| Pipeline Value | SUM(annual_revenue) WHERE cost_sheet approved |
| Won Revenue | SUM(business_value) WHERE outcome=won |
| Lost Revenue | SUM(business_potential) WHERE outcome=lost |
| Avg Quote Value | AVG(final_price_per_part) WHERE approved |
| Avg Margin | AVG(final_margin_pct) WHERE approved |
| Quotes Submitted | COUNT WHERE status=submitted |
| Quotes Won | COUNT WHERE status=won |
| Win Rate | won / (won+lost) × 100 |

## 9. API Specifications

| Method | Endpoint | Purpose |
|--------|----------|---------|
| POST | /api/costing/sheets | Create cost sheet for RFQ |
| GET | /api/costing/sheets/:id | Get cost sheet with all sections |
| PUT | /api/costing/sheets/:id/materials | Update material costing |
| PUT | /api/costing/sheets/:id/processes | Update process costing |
| PUT | /api/costing/sheets/:id/tools | Update tool costing |
| PUT | /api/costing/sheets/:id/bop | Update bought-out parts |
| PUT | /api/costing/sheets/:id/indirect | Update packaging/logistics/overhead |
| PUT | /api/costing/sheets/:id/margin | Set margin percentages |
| POST | /api/costing/sheets/:id/recalculate | Recalculate all totals |
| POST | /api/costing/sheets/:id/submit | Submit for approval |
| POST | /api/costing/sheets/:id/approve | Management approve |
| POST | /api/costing/sheets/:id/reject | Management reject (reason) |
| POST | /api/costing/commercial/:csId | Save commercial review |
| POST | /api/quotations/generate | Generate from approved sheet |
| POST | /api/quotations/:id/submit | Submit to customer |
| GET | /api/quotations/compare/:rfqId | Compare revisions |
| GET | /api/costing/metrics | Dashboard KPIs |

## 10. PDF Generation

### Cost Sheet PDF
- Company header, RFQ details
- Material cost table
- Process cost table
- Tooling breakdown
- Indirect costs summary
- Total cost build-up
- Margin analysis
- Prepared by / Approved by signatures

### Quotation PDF
- Company letterhead
- Customer address
- Quotation number, date, validity
- Part details (name, number, description)
- Quoted price per part
- Tooling price
- Volume, delivery, payment terms
- Terms & conditions
- Authorized signatory

### Implementation
Generated client-side using `window.print()` with a print-optimized Astro page at `/workspace/rfqs/:id/quotation-pdf`.

## 11. File Manifest

| File | Lines | Purpose |
|---|---|---|
| `migrations/034_costing_quotation.sql` | 197 | Schema: 10 tables |
| `src/lib/costing/engine.ts` | 227 | Formulas, CRUD, approval, quotation lifecycle |
| `src/lib/costing/COSTING_ARCHITECTURE.md` | — | This document |
