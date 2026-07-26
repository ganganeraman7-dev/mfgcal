# Timezone Standardization Audit Report

**Date:** 2026-07-25  
**Auditor:** AI (Kiro)  
**Scope:** Entire RFQ Tracker workspace — database, application, UI, cron jobs, reports  
**Status:** AUDIT COMPLETE — No code changes made

---

## Executive Summary

The system uses a **partially-correct hybrid architecture**:

| Layer | Intended Timezone | Actual Implementation |
|-------|-------------------|-----------------------|
| Database (storage) | UTC | ✅ Consistent — `datetime('now')` = UTC |
| Application (business logic) | IST for date comparisons | ⚠️ Mixed — some modules use UTC |
| UI (display) | IST (Asia/Kolkata) | ✅ Consistent |
| Cron/Background | IST expected | ❌ Uses UTC — **BUG** |

**Critical finding:** The codebase has a well-designed IST-aware pattern (`todayIST()` + `DATE_NOW_IST`) in the primary `rfq-filters.ts` module that ~60% of the application uses correctly. However, 4 distinct subsystems bypass this pattern and use bare UTC comparisons, causing a **5.5-hour window each day** where overdue/reminder calculations are wrong.

---

## 1. Database Layer — How Timestamps Are Stored

### Storage Standard: UTC ✅

**All** `created_at`, `updated_at` defaults use `datetime('now')` which in SQLite returns UTC.

| Column Type | Storage Format | Timezone | Count |
|-------------|---------------|----------|-------|
| `created_at` DEFAULT | `datetime('now')` | UTC | ~198 occurrences across 51 files |
| `updated_at` DEFAULT | `datetime('now')` | UTC | Same |
| `expires_at` (sessions) | JS `new Date(Date.now()+...).toISOString()` | UTC | 4 occurrences |
| Target dates (`target_date`, `quote_submission_due_date`) | `YYYY-MM-DD` (date-only) | Timezone-neutral | N/A |
| `started_at`, `completed_at` (workflow) | `new Date().toISOString()` | UTC | 4 occurrences |

### Assessment

- **Storage is consistent and correct.** All timestamps in the DB are UTC.
- **Date-only fields** (target_date, quote_submission_due_date) are timezone-neutral `YYYY-MM-DD` strings. These are **always** interpreted relative to IST at the comparison layer, which is correct.
- **No IST timestamps are stored in the database.** The IST offset is applied only at read/compare time.

### Files Defining Schema

| File | Occurrences |
|------|-------------|
| `schema.sql` | 29 |
| `db/schema/001_full_schema.sql` | 22 |
| `migrations/022_ftg_portal.sql` | 12 |
| `migrations/008_costing_workflow.sql` | 7 |
| `migrations/036_saas_subscription.sql` | 7 |
| `migrations/033_document_management.sql` | 6 |
| `migrations/034_costing_quotation.sql` | 6 |
| (+ 20 more migration files) | ~100+ |

---

## 2. Application Layer — Timezone Helpers & Logic

### 2.1 Central IST Helper (CORRECT — Single Source of Truth)

**File:** `src/lib/rfq-filters.ts`

```typescript
// Line 180-183
export function todayIST(): string {
  const now = new Date(Date.now() + 5.5 * 3600_000);
  return now.toISOString().slice(0, 10);
}

// Line 254
export const DATE_NOW_IST = "date('now','+5 hours','+30 minutes')";
```

**Consumers (correctly using IST):**

| File | Usage |
|------|-------|
| `src/lib/work-queue.ts` | `todayIST()` for queue date comparisons |
| `src/pages/workspace/rfqs/index.astro` | `todayIST()` + `DATE_NOW_IST` for filters |
| `src/components/BdDashboard.astro` | `DATE_NOW_IST` for due date queries |
| `src/components/PdRfqMonitor.astro` | `DATE_NOW_IST` for overdue queries |
| `src/components/PricingDashboard.astro` | `DATE_NOW_IST` for due date queries |
| `src/components/DeptReviewerDashboard.astro` | `DATE_NOW_IST` for overdue tasks |
| `src/components/MgmtDashboard.astro` | `DATE_NOW_IST` for overdue sorting |
| `src/pages/workspace/rfqs/[id]/index.astro` | `todayIST()` for completed dates |
| `src/pages/workspace/analytics/index.astro` | `todayIST()` |
| `src/pages/workspace/customers/index.astro` | `todayIST()` |
| `src/pages/workspace/customers/compare.astro` | `todayIST()` + manual IST offset |
| `src/pages/workspace/rfqs/pipeline.astro` | `todayIST()` |
| `src/pages/workspace/rfqs/reviews.astro` | `todayIST()` |
| `src/components/RfqKpiCards.astro` | Manual `Date.now() + 5.5 * 3600_000` for year |

### 2.2 RFQ Number & Quotation Number Generation (IST — CORRECT)

| File | Line | Pattern |
|------|------|---------|
| `src/lib/rfq-pipeline.ts` | 130 | `new Date(Date.now() + 5.5 * 3600_000)` |
| `src/lib/costing/engine.ts` | 134 | `new Date(Date.now() + 5.5 * 3600_000)` |

These use IST to determine the year-month for sequential numbering. Correct — an RFQ created at 11:30 PM IST should get the current IST month's sequence.

### 2.3 Workflow Engine Timestamps (UTC — ACCEPTABLE)

**File:** `src/lib/workflow/engine.ts`

```typescript
const now = new Date().toISOString(); // Lines 137, 356, 632, 667
```

These produce UTC timestamps stored in `workflow_instances.started_at`, `completed_at`, etc. Since **storage is UTC** and these are never compared to date-only IST fields, this is **correct and consistent**.

### 2.4 Generic Timestamp Writes (UTC — ACCEPTABLE)

Many endpoints write timestamps to `updated_at`, `created_at` via:
```typescript
const ts = new Date().toISOString().replace('T', ' ').slice(0, 19);
```

Found in:
| File | Occurrences |
|------|-------------|
| `src/pages/workspace/rfqs/[id]/index.astro` | 4 |
| `src/pages/workspace/rfqs/[id]/workflow.ts` | 6 |
| `src/pages/workspace/rfqs/new.astro` | 4 |
| `src/pages/workspace/tasks/index.astro` | 4 |
| `src/lib/reminders/service.ts` | 2 |
| `src/lib/rfq-pipeline.ts` | 3 |
| `src/lib/documents/department-handler.ts` | 3 |
| `src/lib/documents/stage-document-handler.ts` | 3 |

These are **all storing UTC**, which matches the DB schema defaults. **Correct.**

### 2.5 Timeline Calculation

**File:** `src/lib/workflow/timeline.ts` (line 21)

```typescript
function addDays(date: string, days: number): string {
  const d = new Date(date + 'T00:00:00'); // LOCAL time interpretation!
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}
```

⚠️ **Minor concern:** Uses `new Date(date + 'T00:00:00')` which interprets in local timezone of the runtime. On Cloudflare Workers, the runtime timezone is UTC. Since this operates on date-only strings and outputs date-only strings, and Workers run in UTC, this works correctly on the deployed platform. But would break if tested locally in IST.

---

## 3. UI Layer — Display Formatting

### 3.1 Client-Side JavaScript (Browser) — ALL USE Asia/Kolkata ✅

**Pattern A** (Intl-based — preferred):
```javascript
function fmtDate(dt) {
  const d = new Date(dt.includes('Z') ? dt : dt + 'Z');
  return d.toLocaleDateString('en-IN', { day:'2-digit', month:'short', year:'numeric', timeZone:'Asia/Kolkata' })
    + ' ' + d.toLocaleTimeString('en-IN', { hour:'2-digit', minute:'2-digit', timeZone:'Asia/Kolkata' });
}
```

Used in:
- `public/dept-review-ui.js`
- `public/management-review-ui.js`
- `public/quote-preparation-ui.js`
- `public/customer-pricing-ui.js`
- `src/pages/workspace/rfqs/[id]/index.astro` (inline script)

**Pattern B** (Manual UTC→IST offset):
```javascript
function fmtDate(dt) {
  const d = new Date(dt.includes('Z') ? dt : dt + 'Z');
  const ist = new Date(d.getTime() + 5.5*60*60*1000);
  // ... manual formatting using ist.getUTCDate(), etc.
}
```

Used in:
- `public/quote-submitted-ui.js`

**Pattern C** (Date-only, no TZ conversion needed):
```javascript
function fmtDate(d) {
  return new Date(d.slice(0,10) + 'T00:00:00Z').toLocaleDateString('en-IN', {day:'2-digit', month:'short', year:'numeric'});
}
```

Used in:
- `src/pages/workspace/customers/[id]/index.astro`
- `src/pages/workspace/customers/compare.astro`
- `src/pages/workspace/customers/index.astro`

### 3.2 Server-Side (Astro SSR on Cloudflare Workers)

Server-side `fmtDate` in `.astro` files:

| File | Method | TZ |
|------|--------|----|
| `src/components/PdRfqMonitor.astro` | Manual string slice (date-only) | N/A |
| `src/pages/workspace/demo-tour.astro` | `new Date(d).toLocaleDateString('en-IN')` | Worker TZ (UTC) |

The `demo-tour.astro` formatter does NOT specify a timezone, so it uses the Worker runtime's default (UTC). Since it's only formatting a date-only string, the result is acceptable.

### 3.3 timeAgo / Relative Time Functions

| File | Implementation |
|------|---------------|
| `src/components/BdDashboard.astro` | `Date.now() - new Date(date).getTime()` |
| `src/components/DeptReviewerDashboard.astro` | Same |
| `src/components/MgmtDashboard.astro` | Same |
| `src/components/PricingDashboard.astro` | Same |
| `src/components/PersonalNotifications.astro` | Same |
| `src/layouts/WorkspaceLayout.astro` | Same (client-side) |
| `src/pages/workspace/index.astro` | Same |
| `public/quote-submitted-ui.js` (daysSince) | Same |

**Assessment:** These compute relative durations (minutes/hours/days ago) by comparing `Date.now()` to the stored UTC timestamp. Since both are in the same reference frame (UTC), the relative difference is timezone-independent. **Correct.**

---

## 4. Inconsistencies Found (BUGS)

### 🔴 CRITICAL — Affects Business Logic Daily

#### BUG #1: Notification Cron Uses UTC for Reminders

**File:** `src/lib/notifications/cron.ts`  
**Lines:** 51-52, 106

```sql
-- Reminders (line 51-52):
AND dt.target_date = date('now')          -- UTC! Should be IST
AND dt.target_date = date('now', '+3 days') -- UTC!

-- Escalations (line 106):
AND dt.target_date < date('now')          -- UTC! Should be IST
```

**Impact:** Between 00:00 UTC and 05:30 UTC (which is 05:30 IST to 11:00 IST), the cron:
- **Misses reminders** for tasks due "today" in IST (because UTC date is still yesterday)
- **Misses overdue detection** for tasks that became overdue at IST midnight
- This is a **5.5-hour blind spot every day**

**Severity:** 🔴 CRITICAL  
**Business impact:** Users don't receive reminders/escalations until 11:00 AM IST for tasks due that morning.

---

#### BUG #2: Workspace Dashboard Overdue Count Uses UTC

**File:** `src/pages/workspace/index.astro`  
**Lines:** 56, 79

```sql
-- PD dashboard overdue (line 56):
AND quote_submission_due_date < date('now')  -- UTC!

-- Dept reviewer overdue (line 79):
AND target_date < date('now')                -- UTC!
```

**Impact:** Same 5.5-hour window issue. PD and Dept Reviewer dashboards show **wrong overdue counts** between midnight IST and 5:30 AM IST.

**Severity:** 🔴 CRITICAL  
**Business impact:** Dashboard KPIs disagree with the RFQ list page (which uses `DATE_NOW_IST` correctly).

---

#### BUG #3: Tasks Page "Today" Uses UTC

**File:** `src/pages/workspace/tasks/index.astro`  
**Line:** 97

```typescript
const today = new Date().toISOString().split('T')[0]; // UTC date!
```

Then used for:
```typescript
if (t.target_date && t.target_date < today && ...) counts.overdue++;
```

**Impact:** Task overdue counts are wrong during the 5.5-hour UTC/IST date mismatch window.

**Severity:** 🔴 CRITICAL  
**Business impact:** Tasks page shows different overdue count than Dashboard and RFQ list.

---

### 🟠 HIGH — Affects Reports & Analytics

#### BUG #4: Reporting Engine Ageing Uses UTC

**File:** `src/lib/reporting/engine.ts`  
**Lines:** 130, 150-155

```sql
CAST(julianday('now') - julianday(created_at) AS INTEGER)    -- UTC!
ROUND(julianday('now') - julianday(r.quote_submission_due_date))  -- UTC!
date('now') -- in rfq_delay report (line 155)
```

**Impact:** Ageing calculations and overdue delay reports are off by 1 day during the 5.5-hour window.

**Severity:** 🟠 HIGH  
**Business impact:** Reports downloaded between midnight and 5:30 AM IST show wrong age values.

---

#### BUG #5: Analytics Service Overdue & Ageing Uses UTC

**File:** `src/lib/analytics/service.ts`  
**Lines:** 21, 25, 59-60, 84, 125, 302

```sql
quote_submission_due_date < date('now')          -- UTC! (line 21)
julianday('now') - julianday(created_at)         -- UTC! (line 25, 59, 84)
julianday('now') - julianday(r.created_at)       -- UTC! (line 302)
```

**Impact:** Analytics dashboard shows wrong overdue count and wrong average age during the 5.5-hour window.

**Severity:** 🟠 HIGH  
**Business impact:** Analytics KPIs (overdue count, avg age, ageing buckets) disagree with main RFQ list page.

---

### 🟡 MODERATE — Edge Cases

#### BUG #6: Cron Overdue Days Calculation

**File:** `src/lib/notifications/cron.ts`  
**Line:** 110

```typescript
const overdueDays = Math.floor((Date.now() - new Date(task.target_date).getTime()) / 86400000);
```

**Issue:** `task.target_date` is a date-only string (`2026-07-20`). `new Date('2026-07-20')` interprets this as midnight UTC. `Date.now()` is also UTC. So the relative difference is correct (both in same frame). However, conceptually the target_date is an IST business date, so overdue should begin at midnight IST, not midnight UTC.

**Impact:** Escalation thresholds (1, 3, 5, 7, 10 days) trigger 5.5 hours early.

**Severity:** 🟡 MODERATE  
**Business impact:** Escalation emails arrive slightly earlier than expected (not a business-critical issue).

---

#### BUG #7: Subscription Trial Expiry Uses UTC

**File:** `src/lib/subscription/engine.ts`  
**Line:** 191

```sql
WHERE status = 'trial' AND trial_end_date < datetime('now')
```

**Impact:** Trial expires at midnight UTC rather than midnight IST. Users lose access 5.5 hours before their "day" ends.

**Severity:** 🟡 MODERATE  
**Business impact:** Trials expire slightly early for IST users.

---

### 🟢 LOW — Cosmetic / Non-Impacting

#### ITEM #8: timeAgo Without TZ Consideration

All `timeAgo()` functions use `Date.now() - new Date(date).getTime()`. Since both sides are UTC, the relative duration is correct regardless of timezone. **Not a bug.**

#### ITEM #9: Multiple fmtDate Implementations

6+ different `fmtDate` implementations exist across client-side JS files. All consistently use `Asia/Kolkata` or manual +5.5h offset. **Consistent behavior, but code duplication.**

#### ITEM #10: Timeline addDays Uses Local Time

`src/lib/workflow/timeline.ts` uses `new Date(date + 'T00:00:00')` (local time). On Workers (UTC runtime), this is correct. **Not a production bug, but fragile for local testing.**

---

## 5. Summary of All Timezone Implementations

| Pattern | Timezone | Where Used | Count |
|---------|----------|------------|-------|
| `datetime('now')` | UTC | Schema defaults (storage) | ~198 |
| `new Date().toISOString()` | UTC | Writes to created_at/updated_at fields | ~97 |
| `todayIST()` / `Date.now() + 5.5*3600_000` | IST | Business date comparisons (correct) | ~40 |
| `DATE_NOW_IST` / `date('now','+5 hours','+30 minutes')` | IST | SQL overdue/due comparisons (correct) | ~23 |
| `date('now')` (bare) | UTC | Cron, analytics, reports, some dashboards | ~9 |
| `julianday('now')` (bare) | UTC | Ageing calculations in reports/analytics | ~12 |
| `toLocaleDateString('en-IN', {timeZone:'Asia/Kolkata'})` | IST | UI display | ~15 |
| Manual `d.getTime() + 5.5*60*60*1000` | IST | quote-submitted-ui.js display | 2 |

---

## 6. Affected Files — Complete List

### Files with UTC bugs (need IST fix):

| # | File | Bug | Fix |
|---|------|-----|-----|
| 1 | `src/lib/notifications/cron.ts` | Lines 51-52, 106 use `date('now')` | Replace with `date('now','+5 hours','+30 minutes')` |
| 2 | `src/pages/workspace/index.astro` | Lines 56, 79 use `date('now')` | Replace with `${DATE_NOW_IST}` |
| 3 | `src/pages/workspace/tasks/index.astro` | Line 97 uses `new Date().toISOString().split('T')[0]` | Replace with `todayIST()` |
| 4 | `src/lib/reporting/engine.ts` | Lines 130, 150-155 use `julianday('now')` and `date('now')` | Replace with `julianday('now','+5 hours','+30 minutes')` and `date('now','+5 hours','+30 minutes')` |
| 5 | `src/lib/analytics/service.ts` | Lines 21, 25, 59-60, 84, 125, 302 use `date('now')` and `julianday('now')` | Replace with IST variants |
| 6 | `src/lib/notifications/cron.ts` | Line 110 `Date.now()` comparison with target_date | Convert target_date to IST midnight before comparing |
| 7 | `src/lib/subscription/engine.ts` | Line 191 uses `datetime('now')` for trial expiry | Replace with `datetime('now','+5 hours','+30 minutes')` |

### Files that are CORRECT (no changes needed):

| File | Reason |
|------|--------|
| `src/lib/rfq-filters.ts` | Central IST helpers — source of truth |
| `src/lib/work-queue.ts` | Uses `todayIST()` |
| `src/lib/rfq-pipeline.ts` | Uses IST for number generation |
| `src/lib/costing/engine.ts` | Uses IST for number generation |
| `src/lib/workflow/engine.ts` | Uses UTC for storage (correct) |
| `src/pages/workspace/rfqs/index.astro` | Uses `DATE_NOW_IST` + `todayIST()` |
| `src/components/BdDashboard.astro` | Uses `DATE_NOW_IST` |
| `src/components/PdRfqMonitor.astro` | Uses `DATE_NOW_IST` |
| `src/components/PricingDashboard.astro` | Uses `DATE_NOW_IST` |
| `src/components/DeptReviewerDashboard.astro` | Uses `DATE_NOW_IST` |
| `src/components/MgmtDashboard.astro` | Uses `DATE_NOW_IST` |
| All `public/*.js` UI files | Use `Asia/Kolkata` for display |
| All schema/migration files | Use UTC for storage (correct) |

---

## 7. Recommended Architecture

### Current Architecture (keep it — just fix the gaps):

```
┌─────────────────────────────────────────────────┐
│ DATABASE LAYER                                  │
│ Storage: UTC (datetime('now'))                  │
│ Date-only fields: YYYY-MM-DD (tz-neutral)      │
│ ✅ Correct. Do not change.                     │
├─────────────────────────────────────────────────┤
│ APPLICATION LAYER                               │
│ Timestamp writes: UTC (new Date().toISOString())│
│ Date comparisons: IST via DATE_NOW_IST          │
│ Today calculations: IST via todayIST()          │
│ ✅ Pattern is correct. Fix modules that bypass. │
├─────────────────────────────────────────────────┤
│ UI LAYER                                        │
│ Display: Asia/Kolkata via Intl or manual offset │
│ ✅ Correct. Do not change.                     │
└─────────────────────────────────────────────────┘
```

### Why NOT "everything UTC"?

The system compares `quote_submission_due_date` (a business date like `2026-07-25`) against "today". "Today" must be **today in India** because:
- An RFQ due on July 25 should be marked overdue starting at midnight IST July 26
- If we used UTC "today", it would be marked overdue 5.5 hours early (at 6:30 PM IST July 25)
- All users are in IST; the business operates in IST

The existing architecture of **store UTC, compare in IST, display in IST** is correct. Only the inconsistent modules need fixing.

---

## 8. Implementation Plan

### Phase 1: Critical Fixes (1 hour)

| # | File | Change | Risk |
|---|------|--------|------|
| 1 | `src/lib/notifications/cron.ts` | Replace `date('now')` with `date('now','+5 hours','+30 minutes')` on lines 51-52, 106 | Low — cron only |
| 2 | `src/pages/workspace/index.astro` | Replace `date('now')` with `${DATE_NOW_IST}` on lines 56, 79 (import DATE_NOW_IST) | Low — display |
| 3 | `src/pages/workspace/tasks/index.astro` | Replace `new Date().toISOString().split('T')[0]` with `todayIST()` (import from rfq-filters) | Low — display |

### Phase 2: Report/Analytics Fixes (1-2 hours)

| # | File | Change | Risk |
|---|------|--------|------|
| 4 | `src/lib/reporting/engine.ts` | Replace `julianday('now')` with `julianday('now','+5 hours','+30 minutes')` and `date('now')` with `date('now','+5 hours','+30 minutes')` | Low — reports only |
| 5 | `src/lib/analytics/service.ts` | Same pattern — replace bare `date('now')` and `julianday('now')` with IST variants | Low — analytics |

### Phase 3: Edge Case Fixes (30 min)

| # | File | Change | Risk |
|---|------|--------|------|
| 6 | `src/lib/notifications/cron.ts` | Fix overdueDays calculation to use IST midnight as reference | Very low |
| 7 | `src/lib/subscription/engine.ts` | Replace trial expiry comparison with IST-adjusted datetime | Low — subscription |

### Phase 4: Code Quality (Optional — not fixing bugs)

| # | Action | Benefit |
|---|--------|---------|
| 8 | Extract a shared `JULIAN_NOW_IST` constant alongside `DATE_NOW_IST` | Prevents future regression |
| 9 | Add ESLint rule or code comment pattern to flag bare `date('now')` / `julianday('now')` usage | Prevention |
| 10 | Consolidate client-side `fmtDate` into a shared utility | DRY (6+ implementations) |

---

## 9. Testing Strategy

After implementing fixes:

1. **Unit test** `todayIST()` at UTC 23:30 (should return tomorrow's IST date)
2. **Mock** cron at UTC 00:00 — verify reminders fire for IST-today tasks
3. **Compare** workspace dashboard overdue count vs RFQ list overdue count (should match)
4. **Compare** tasks page overdue count vs dashboard (should match)
5. **Run** ageing report at UTC 23:00 and verify age = same as RFQ list page

---

## 10. Risk Assessment

| Change | Blast Radius | Rollback |
|--------|-------------|----------|
| Cron fix | Background job only | Revert 1 file |
| Dashboard fix | 1 page (index) | Revert 1 file |
| Tasks fix | 1 page (tasks) | Revert 1 file |
| Reports fix | Report downloads | Revert 1 file |
| Analytics fix | Analytics page | Revert 1 file |

**Overall risk: LOW.** All changes are additive SQL modifier additions. No schema changes. No data migration. No API changes. Each fix is a 1-line change (adding `'+5 hours','+30 minutes'` to existing SQLite expressions or importing `todayIST()`).

---

## Appendix: Verification Queries

To verify the fix works, run at any UTC hour:

```sql
-- Before fix (BUG): These return different dates between 00:00-05:30 UTC
SELECT date('now') as utc_today, date('now','+5 hours','+30 minutes') as ist_today;

-- After fix: All overdue queries should use the IST variant
-- Expected: At 01:00 UTC on July 26, utc_today='2026-07-26', ist_today='2026-07-26'
-- Expected: At 20:00 UTC on July 25, utc_today='2026-07-25', ist_today='2026-07-26'
```
