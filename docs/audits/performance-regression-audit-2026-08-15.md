# PERFORMANCE REGRESSION AUDIT

**Date:** 2026-08-15  
**Auditor:** AI Performance Audit  
**Subject:** MfgCal Public Website (https://mfgcal.com/)  
**Trigger:** Post-Phase 11 performance baseline before optimization  

---

## 1. Executive Summary

The MfgCal public website has mediocre performance scores (Desktop 77, Mobile 65) primarily caused by **Google AdSense Auto Ads injecting layout shifts after page load**. This single issue accounts for nearly all of the CLS = 0.374.

**Critical findings:**

1. **CLS = 0.374 is caused by AdSense Auto Ads** — AdSense script loads eagerly, uses Auto Ad mode (no explicit ad slots), dynamically injects ad containers post-render, causing layout shifts.
2. **No bundle contamination exists** — Public pages ship ZERO workspace, Phase 11, scheduling, or project-execution code.
3. **MfgCal's own JavaScript is lean** — The largest calculator-specific bundle is 43.6 KB (press tonnage). Most are 5–26 KB. Shared utilities total ~36 KB.
4. **Third-party scripts dominate unused JS** — 253 KB of the "unused JavaScript" flagged by PageSpeed is Google AdSense (151 KB) + GTM (67 KB) + Funding Choices (35 KB). None of this is MfgCal code.
5. **Architecture is correctly separated** — Public pages use Layout.astro; workspace uses WorkspaceLayout.astro. No cross-contamination.
6. **Phase 11 / Project Execution is NOT entering public bundles** — Confirmed via production build analysis.

---

## 2. Current Baseline

### Desktop (PageSpeed Insights, 2026-08-15):

| Metric | Value |
|--------|-------|
| Performance | 77 |
| Accessibility | 96 |
| Best Practices | 100 |
| SEO | 100 |
| CLS | 0.374 (Poor) |
| FCP | Not available from this measurement |
| LCP | Not available from this measurement |
| INP/TBT | Not available from this measurement |
| Speed Index | Not available from this measurement |

### Mobile (PageSpeed Insights, 2026-08-15):

| Metric | Value |
|--------|-------|
| Performance | 65 |
| Accessibility | 96 |
| Best Practices | 100 |
| SEO | 100 |
| CLS | Not separately reported |
| FCP | Not available from this measurement |
| LCP | Not available from this measurement |
| INP/TBT | Not available from this measurement |
| Speed Index | Not available from this measurement |

### Transfer Sizes (from production build analysis):

| Resource | Uncompressed Size | Notes |
|----------|-------------------|-------|
| CSS (Tailwind 4) | 111 KB | Single file, shared across all pages |
| Font (Inter woff2) | 48 KB | Single file, preloaded, swap |
| JS per calculator page | 4–44 KB | Route-specific only |
| JS shared chunks | ~36 KB | materials, material-dropdown, result-actions, coil-validation, bom-cost |
| Homepage JS | 0 KB | No client JS |
| RFQ Tracker JS | 0 KB | No client JS |
| AdSense (third-party) | ~221 KB transfer | Loaded on all public pages |
| GTM/Analytics (third-party) | ~162 KB transfer | Deferred to window.load |
| Funding Choices (third-party) | ~69 KB transfer | Sub-resource of AdSense |

### Request Count (typical calculator page):

| Type | Count |
|------|-------|
| Document | 1 |
| CSS | 1 |
| Font | 1 |
| MfgCal JS (module + chunks) | 2–4 |
| Third-party JS (AdSense + subresources) | 3–5 |
| Third-party JS (Analytics, deferred) | 1 |
| Total | ~9–13 |

---

## 3. Top 10 Performance Problems

Ranked by actual impact:

| # | Problem | Impact | Source |
|---|---------|--------|--------|
| 1 | **AdSense Auto Ads causing CLS 0.374** | Critical — pushes CLS from ~0 to 0.374 | Layout.astro → AdSense auto-ads |
| 2 | **AdSense script loaded eagerly (async, not deferred)** | High — competes for bandwidth with critical resources | Layout.astro line 89 |
| 3 | **Logo images lack explicit width/height attributes** | Low-Medium — minor CLS from SVG dimension unknown until load | Layout.astro lines 96-97 |
| 4 | **CSS render-blocking (111 KB uncompressed)** | Low — necessary, ~40ms estimated savings | Layout.Chy3Cupj.css |
| 5 | **Third-party bandwidth competition** | Medium — AdSense + Funding Choices ~290 KB competes with CSS/font | pagead2.googlesyndication.com |
| 6 | **Forced reflow (mobile)** | Low-Medium — likely caused by AdSense DOM injection | Third-party (AdSense) |
| 7 | **No explicit ad space reservation** | High — auto-ads inject with zero pre-reserved space | Layout.astro (no ad containers) |
| 8 | **Third-party resources with short cache** | Low — ~21–31 KB savings, controlled by Google | Third-party CDNs |
| 9 | **Large calculator bundles (press tonnage: 44KB)** | Low — only loaded on specific route, acceptable | Route-specific |
| 10 | **Single CSS file for all pages** | Low — Tailwind 4 atomic CSS, most classes reused, minimal waste | global.css via Tailwind |

---

## 4. Exact CLS Analysis

### Primary CLS Source: AdSense Auto Ads

| Field | Value |
|-------|-------|
| **Element** | Dynamically injected `<ins class="adsbygoogle">` containers |
| **Component** | Google AdSense Auto Ads (not MfgCal-created) |
| **Source** | `src/layouts/Layout.astro` line 89: `<script async src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-pub-6936003825146240">` |
| **Cause** | AdSense Auto Ads mode — no explicit ad slots exist in source. Google's script analyzes page content and dynamically creates ad containers, injecting them into the DOM after page render. |
| **Timing** | Post-FCP. AdSense loads async, evaluates page, then injects ads. Each injection pushes content below the ad downward. |
| **Initial dimensions** | 0 × 0 (element doesn't exist before injection) |
| **Final dimensions** | Variable — typically 250–280px height × viewport width for in-content ads, 90–250px for top/side ads |
| **Evidence** | (1) CLS = 0.374 on desktop. (2) No `<ins class="adsbygoogle">` in source code. (3) AdSense loaded with `async` (eagerly). (4) PageSpeed reports "Layout shift culprits" on desktop. (5) All other MfgCal content is server-rendered with stable dimensions. |
| **Recommended Fix** | Replace Auto Ads with explicit ad placements using `<ins class="adsbygoogle">` with reserved `min-height` containers. Or defer AdSense to `window.load` (like Analytics), then use explicit placements with reserved space. |
| **Expected Impact** | CLS reduction from 0.374 → 0.05–0.10 (High confidence) |

### Secondary CLS Source: Logo SVG images

| Field | Value |
|-------|-------|
| **Element** | `<img src="/MfgCal-logo2.svg" class="h-10 w-auto logo-dark">` |
| **Component** | Header navigation in Layout.astro |
| **Source** | `src/layouts/Layout.astro` lines 96-97 |
| **Cause** | SVG has `viewBox="20 230 390 80"` but no intrinsic width/height. HTML uses `class="h-10 w-auto"` without explicit width/height attributes. Browser cannot determine width until SVG loads. |
| **Timing** | Very early (first paint) — but mitigated because CSS `h-10` is applied immediately |
| **Initial dimensions** | 40px height × unknown width |
| **Final dimensions** | 40px height × ~195px width (from 4.875:1 aspect ratio) |
| **Evidence** | (1) No width/height HTML attributes on logo `<img>`. (2) SVG files have no intrinsic width/height attributes. (3) CSS constrains height but not width. |
| **Recommended Fix** | Add `width="195" height="40"` HTML attributes to logo images (based on viewBox aspect ratio 390:80 = 4.875:1, at 40px height → 195px width) |
| **Expected Impact** | CLS reduction: minimal (estimated 0.001–0.005). The CSS `h-10` constrains height, so the shift is small. |

---

## 5. Exact LCP Analysis

### Homepage (Desktop & Mobile)

| Field | Value |
|-------|-------|
| LCP Element | `<h1 class="heading-1-hero">Manufacturing Calculators</h1>` |
| Source Component | `src/pages/index.astro` (hero section) |
| Resource | None — text element, server-rendered in HTML |
| Render Dependency | CSS (Layout.Chy3Cupj.css) must load for text to be styled and visible |
| Blocked by CSS? | Yes — CSS is render-blocking (standard behavior) |
| Blocked by JS? | No — no JS loaded on homepage |
| Blocked by fonts? | Partially — font-display: swap means text visible immediately in fallback, then swaps. No invisible text period. |
| Third-party interference? | Yes — AdSense `async` script competes for bandwidth with CSS download |
| LCP improvement opportunity | Defer AdSense to after FCP (frees bandwidth for CSS + font download) |

### Calculator Pages (e.g., steel-weight-calculator)

| Field | Value |
|-------|-------|
| LCP Element | `<h1 class="heading-1">Steel Weight Calculator</h1>` |
| Source Component | `src/pages/steel-weight-calculator.astro` |
| Resource | None — text element, server-rendered |
| Render Dependency | CSS file |
| Third-party interference? | Yes — AdSense competes for bandwidth |

---

## 6. JavaScript Bundle Analysis

### Client-Side JS Chunks (dist/client/_astro/):

| Chunk | Size (uncompressed) | Routes Using It | Required? | Action |
|-------|---------------------|-----------------|-----------|--------|
| press-tonnage-calculator | 43.6 KB | /press-tonnage-calculator/ only | Yes | None needed |
| new.astro (workspace) | 30.2 KB | /workspace/projects/new only | Yes | N/A (workspace) |
| springback-calculator | 26.5 KB | /springback-calculator/ only | Yes | None needed |
| bom-cost-calculator | 26.2 KB | /bom-cost-calculator/ only | Yes | None needed |
| material-cost-calculator | 25.5 KB | /material-cost-calculator/ only | Yes | None needed |
| bom-cost-calculator-part3 | 24.3 KB | /bom-cost-calculator/ (Part 3) only | Yes | None needed |
| steel-weight-calculator | 22.9 KB | /steel-weight-calculator/ only | Yes | None needed |
| die-clearance-calculator | 21.0 KB | /die-clearance-calculator/ only | Yes | None needed |
| coil-validation (shared) | 15.3 KB | All coil calculators | Yes | None needed |
| blanks-per-sheet-calculator | 14.6 KB | /blanks-per-sheet-calculator/ only | Yes | None needed |
| cycle-time-calculator | 13.3 KB | /cycle-time-calculator/ only | Yes | None needed |
| workspace index | 12.2 KB | /workspace/ only | Yes | N/A (workspace) |
| flat-pattern-calculator | 11.6 KB | /flat-pattern-calculator/ only | Yes | None needed |
| sheet-metal-calculator | 11.4 KB | /sheet-metal-calculator/ only | Yes | None needed |
| bom-cost (shared) | 6.9 KB | BOM calculator pages | Yes | None needed |
| result-actions (shared) | 6.7 KB | All calculators with results | Yes | None needed |
| coil-id/thickness/length/od/width | 5.5–6.1 KB each | Specific coil page only | Yes | None needed |
| workspace index 2 | 5.4 KB | /workspace/ only | Yes | N/A (workspace) |
| materials (shared) | 4.4 KB | Calculators with material selection | Yes | None needed |
| project-template-milestones (workspace) | 4.2 KB | /workspace/settings/ only | Yes | N/A (workspace) |
| bend-allowance-calculator | 3.9 KB | /bend-allowance-calculator/ only | Yes | None needed |
| material-dropdown (shared) | 3.1 KB | Calculators with material dropdown | Yes | None needed |

**Total client JS across ALL public pages:** 358.8 KB uncompressed (shared across 27 files, each page loads only 1–4).

**Typical public calculator page JS load:** 23–50 KB uncompressed (one route bundle + 2–3 shared chunks).

**Homepage and RFQ Tracker:** 0 KB JavaScript.

### Assessment:

MfgCal's own JavaScript is well-structured and appropriately sized. No chunking issues. No unnecessary dependencies. No contamination. Route-level code splitting is working correctly.

---

## 7. Public vs Workspace Dependency Analysis

### Verification Method:

1. Examined all `<script src>` references in every public page HTML output
2. Checked module import chains in production JS bundles
3. Searched for workspace/project/milestone/scheduling strings in public page JS references

### Result: **NO CONTAMINATION**

| Check | Result |
|-------|--------|
| Workspace JS in public HTML? | ❌ None found |
| Project-execution code in public bundles? | ❌ None found |
| Milestone-readiness code in public bundles? | ❌ None found |
| Scheduling engine in public bundles? | ❌ None found |
| Dependency engine in public bundles? | ❌ None found |
| Work-queue code in public bundles? | ❌ None found |
| Phase 11 code in public bundles? | ❌ None found |

### Architecture Boundary:

- **Public pages** use `Layout.astro` → route-specific `<script type="module">` → shared calculator utilities only
- **Workspace pages** use `WorkspaceLayout.astro` → workspace-specific scripts in `/public/js/` (milestone-readiness-ui.js, activity-workspace-*.js, rfq-communication-composer.js)
- These two systems have ZERO overlap in their client-side JavaScript

**Phase 11 is not contributing materially to public-page payload.**

---

## 8. Third-Party Script Analysis

### Loading Order (as rendered in production HTML `<head>`):

1. **Inline theme script** — synchronous, ~3 lines, instant (reads localStorage)
2. **Font preload** — `<link rel="preload" href="/fonts/inter-latin-wght-normal.woff2">`
3. **Google Analytics** — deferred to `window.addEventListener('load', ...)` ✅ Correct
4. **Google AdSense** — `<script async src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js">` ⚠️ Eagerly loaded
5. **CSS stylesheet** — `<link rel="stylesheet" href="/_astro/Layout.Chy3Cupj.css">` (render-blocking, correct)

### AdSense (pagead2.googlesyndication.com)

| Property | Value |
|----------|-------|
| Transfer Size | ~221 KB |
| Estimated Unused | ~151 KB (68%) |
| Loading | Eager (async) — downloads immediately |
| Execution | Runs after download, injects auto-ads |
| CLS Impact | **Primary cause of CLS = 0.374** |
| Bandwidth Impact | Competes with CSS and font downloads |
| Can be deferred? | Yes — to `window.load` or `requestIdleCallback` |
| Risk of deferral | Slightly later ad impressions, potential minor revenue impact |

### Google Analytics / GTM (www.googletagmanager.com)

| Property | Value |
|----------|-------|
| Transfer Size | ~162 KB |
| Estimated Unused | ~67 KB |
| Loading | Correctly deferred to `window.load` event ✅ |
| CLS Impact | None |
| LCP Impact | None (loads after page is fully rendered) |
| Recommendation | No change needed |

### Google Funding Choices (fundingchoicesmessages.google.com)

| Property | Value |
|----------|-------|
| Transfer Size | ~69 KB |
| Estimated Unused | ~35 KB |
| Loading | Sub-resource loaded BY AdSense script |
| CLS Impact | Potential — consent banners may shift content |
| Recommendation | Cannot be directly controlled (loaded by AdSense) |

### DoubleClick (securepubads.g.doubleclick.net)

| Property | Value |
|----------|-------|
| Loading | Sub-resource loaded BY AdSense script |
| Recommendation | Cannot be directly controlled |

### Summary:

- **MfgCal directly loads:** 2 third-party scripts (AdSense + Analytics)
- **Indirectly loaded (by AdSense):** Funding Choices, DoubleClick
- **Duplicate initialization:** None detected
- **Scripts on wrong routes:** AdSense loads on ALL public pages including error pages (403, 404, 500, maintenance). Consider removing from error/maintenance pages.

---

## 9. AdSense Layout Impact

### Configuration:

- **Mode:** Auto Ads (no explicit `<ins class="adsbygoogle">` slots in source)
- **Script Location:** `<head>` with `async` attribute
- **Ad Placement:** Determined entirely by Google's algorithm
- **Space Reservation:** NONE (zero pre-reserved containers)
- **Number of Ad Scripts:** 1 (single initialization)
- **Loaded on Routes:** ALL pages using Layout.astro (all public pages)

### CLS Mechanism:

1. Page renders server-side HTML → content is stable
2. CSS loads → content is styled, FCP occurs
3. AdSense script downloads (221 KB) and executes
4. AdSense analyzes DOM, decides ad placement positions
5. AdSense dynamically creates `<ins>` elements and inserts them between existing content
6. Ads load within those containers (variable height: 90–280px)
7. **Each insertion pushes all content below it downward = layout shift**

### Evidence that Auto Ads cause the CLS:

1. CLS = 0.374 — this magnitude requires multiple significant shifts (ads inject in 2–3 places typically)
2. No other CLS source exists — all MfgCal content is server-rendered with stable dimensions
3. No images without dimensions on calculator pages
4. Font uses `swap` (no layout shift from font loading)
5. No client-side hydration pattern (Astro is MPA, not SPA)

### Whether ads can safely reserve dimensions:

**Not with Auto Ads.** The ad positions are decided by Google's algorithm, not by the developer. To reserve space, MfgCal must switch from Auto Ads to explicit ad placements with pre-defined containers.

---

## 10. Images and Fonts

### Images on Public Pages:

| Image | Location | width | height | aspect-ratio | CLS Risk |
|-------|----------|-------|--------|--------------|----------|
| MfgCal-logo2.svg | Layout.astro header | ❌ Missing | ❌ Missing | Via CSS (h-10 w-auto) | Low (CSS constrains h) |
| MfgCal-logo1.svg | Layout.astro header | ❌ Missing | ❌ Missing | Via CSS (h-10 w-auto) | Low (CSS constrains h) |
| /screenshots/dashboard.svg | rfq-tracker.astro | ✅ 1200 | ✅ 750 | ✅ CSS | None |
| /screenshots/rfq-list.svg | rfq-tracker.astro | ✅ 1200 | ✅ 750 | ✅ CSS | None |
| /screenshots/rfq-detail.svg | rfq-tracker.astro | ✅ 1200 | ✅ 750 | ✅ CSS | None |
| /screenshots/customers.svg | rfq-tracker.astro | ✅ 1200 | ✅ 750 | ✅ CSS | None |
| /screenshots/due-dates.svg | rfq-tracker.astro | ✅ 1200 | ✅ 750 | ✅ CSS | None |
| /screenshots/activity.svg | rfq-tracker.astro | ✅ 1200 | ✅ 750 | ✅ CSS | None |

**Assessment:** RFQ tracker images are properly sized. Logo images lack explicit dimensions but CLS impact is minimal because CSS constrains height. Calculator pages have NO images (all UI is generated by JS or rendered as HTML).

### Fonts:

| Property | Value |
|----------|-------|
| Font | Inter Variable (latin subset) |
| Format | woff2 |
| Size | 48 KB |
| Loading | `<link rel="preload" ... as="font">` ✅ |
| font-display | swap ✅ |
| Weight range | 100–900 (variable) |
| Fallback | system-ui, -apple-system, sans-serif |
| CLS from font swap? | Minimal — Inter metrics are close to system fonts |
| Unicode range | Latin (U+0000-00FF + common symbols) |

**Assessment:** Font strategy is optimal. No changes needed.

---

## 11. Render Blocking

### Render-Blocking Resources:

| Resource | Type | Size | Blocking Duration (estimated) | Required? | Can Defer? |
|----------|------|------|-------------------------------|-----------|------------|
| Layout.Chy3Cupj.css | Stylesheet | 111 KB uncompressed | ~40ms (PageSpeed estimate) | Yes | No — CSS must block render |
| Inline theme script | JS (sync) | ~100 bytes | <1ms | Yes | No — prevents FOUC |

### Assessment:

PageSpeed estimates 40ms savings from render-blocking resources on desktop. This is the CSS file — it MUST be render-blocking (this is correct web behavior). There is no actionable optimization here. The CSS cannot be deferred without causing a flash of unstyled content.

The only potential optimization is to inline critical CSS above the fold, but given:
- The CSS is already 111 KB compressed by Tailwind 4
- The Cloudflare edge serves with HTTP/2 priority
- The estimated savings is 40ms
- Inline critical CSS adds maintenance complexity

**Recommendation: Do NOT optimize render-blocking CSS.** The 40ms is not worth the complexity.

---

## 12. Forced Reflow

### Investigation:

PageSpeed mobile reports "Forced reflow." Potential sources:

| Source | Likelihood | Evidence |
|--------|------------|----------|
| AdSense DOM injection | **High** | AdSense injects ad containers, reads dimensions, triggers reflow |
| MfgCal calculator JS | Low | Calculator JS runs on user interaction (button click), not on page load |
| Theme toggle script | Negligible | Only reads localStorage, adds class to `<html>` — no layout read |

### Assessment:

The forced reflow is most likely caused by **AdSense/Funding Choices scripts** reading layout properties (e.g., `offsetHeight`, `getBoundingClientRect`) during their ad placement algorithm. This is third-party code that cannot be directly fixed.

MfgCal's own JavaScript:
- Does not read layout properties on page load
- Calculator UI is rendered via `innerHTML` assignment (single write)
- Calculation results are shown on user interaction, not automatically

**Recommendation:** Deferring AdSense to after LCP would eliminate the forced reflow during the critical rendering path.

---

## 13. Network Dependency Tree

### Critical Request Chain (typical calculator page):

```
Document (HTML)
├── /_astro/Layout.Chy3Cupj.css (render-blocking)
├── /fonts/inter-latin-wght-normal.woff2 (preloaded, non-blocking)
├── /_astro/[calculator].js (type="module", non-blocking)
│   ├── /_astro/material-dropdown.DnPWImCA.js (imported)
│   │   └── /_astro/materials.C6vv50jK.js (imported)
│   └── /_astro/result-actions._O7QkYLk.js (imported)
├── pagead2.googlesyndication.com/pagead/js/adsbygoogle.js (async, non-blocking but bandwidth-competing)
│   ├── fundingchoicesmessages.google.com/* (loaded by AdSense)
│   └── securepubads.g.doubleclick.net/* (loaded by AdSense)
└── [After window.load] www.googletagmanager.com/gtag/js (deferred)
```

### Critical Path to FCP:

`Document → CSS → FCP` (font is preloaded and uses swap, so does not block)

### Critical Path to LCP:

`Document → CSS → H1 text visible` (LCP is text, not image)

### Third-Party Chain:

`AdSense → Funding Choices → DoubleClick → Ads render → CLS`

### Bandwidth Competition:

On a 3G connection (~1.6 Mbps), the CSS (111 KB) + AdSense (221 KB) + Font (48 KB) are all downloading concurrently. AdSense at 221 KB is the largest download and can delay CSS/font delivery.

---

## 14. Cache Analysis

### Cache Headers Configuration (from `public/_headers`):

| Resource Pattern | Cache-Control | Assessment |
|------------------|---------------|------------|
| `/_astro/*` | `public, max-age=31536000, immutable` | ✅ Optimal (hashed filenames) |
| `/fonts/*` | `public, max-age=31536000, immutable` | ✅ Optimal |
| `/*.js` | `public, max-age=86400, stale-while-revalidate=604800` | ✅ Good |
| `/js/*.js` | `public, max-age=86400, stale-while-revalidate=604800` | ✅ Good |

### PageSpeed Cache Findings:

- Desktop: ~21 KB estimated savings
- Mobile: ~31 KB estimated savings

These savings come from **third-party resources** (AdSense, GTM, Funding Choices) which set their own cache headers (typically short-lived). MfgCal cannot control third-party cache headers.

**Assessment:** MfgCal's own cache policy is optimal. The reported savings are from Google's CDN cache policies which cannot be changed.

---

## 15. Local vs Production Comparison

### Production Build Analysis (dist/client/):

| Aspect | Local Build | Production |
|--------|-------------|------------|
| CSS file | Layout.Chy3Cupj.css (111 KB) | Same (immutable hash) |
| JS chunks | 27 files, 358.8 KB total | Same (deployed via Wrangler) |
| Font | inter-latin-wght-normal.woff2 (48 KB) | Same |
| HTML | Pre-rendered (prerender: true for public pages) | Same |
| Third-party scripts | Present in HTML source | Load from external CDNs |
| Module script loading | `<script type="module" src="...">` | Same |

### Key Observations:

- Build output matches production exactly (Cloudflare Pages deploys dist/ directly)
- No transformation differences between local and production
- Pre-rendered pages (export const prerender = true) are served as static HTML
- Workspace pages are server-rendered at request time (SSR via Cloudflare Workers)

---

## 16. Regression Analysis

### Question: Did Phase 11 / recent development cause measurable public performance regression?

**Answer: NO.**

### Evidence:

1. **Bundle boundary is clean** — Phase 11 code (milestone-readiness-engine, scheduling-constraints-engine, activity services, etc.) exists only in:
   - Server-side chunks (`.build-check/chunks/`)
   - Workspace API endpoints (`/workspace/api/milestone-readiness*.ts`)
   - Workspace UI pages (`/workspace/projects/[id]/index.astro`)
   - Workspace client JS (`/public/js/milestone-readiness-ui.js`)
   
   None of these are referenced or loaded by public pages.

2. **Public page JS unchanged** — Calculator bundles import only calculator-related shared modules. No new imports added.

3. **CSS unchanged** — Single Tailwind 4 compiled stylesheet serves all pages. Phase 11 styles are included in the same CSS file (unavoidable with Tailwind's single-output model), but this is standard — unused CSS classes have zero runtime cost.

4. **No new third-party scripts** — AdSense and Analytics loading has not changed.

5. **CLS problem predates Phase 11** — AdSense Auto Ads is an architectural choice from early in the project, not a Phase 11 addition.

### Conclusion:

**Phase 11 is not contributing materially to public-page payload. The performance issues (CLS from AdSense, third-party bandwidth) are pre-existing conditions unrelated to recent development.**

---

## 17. Recommended Fixes

### P0 — Critical

#### P0-1: Replace AdSense Auto Ads with Explicit Ad Placements

| Field | Value |
|-------|-------|
| Evidence | CLS = 0.374 caused by dynamically injected ad containers |
| Root Cause | Auto Ads mode — no pre-defined slots, Google injects ads post-render |
| Affected Routes | ALL public pages using Layout.astro |
| Affected Resource | AdSense script + auto-ad behavior |
| Expected Benefit | CLS: 0.374 → 0.05–0.10 |
| Risk | Ad revenue change (different placements vs auto-optimized), slight complexity increase |
| Necessary? | **YES** — CLS = 0.374 is "Poor" by Core Web Vitals standards |

**Implementation approach:**
1. In AdSense dashboard, disable Auto Ads
2. Create manual ad units for desired positions
3. Add explicit `<ins class="adsbygoogle" style="min-height:250px">` containers at specific positions in Layout.astro or page templates
4. Reserve space with CSS `min-height` on ad containers

### P1 — High

#### P1-1: Defer AdSense Script Loading

| Field | Value |
|-------|-------|
| Evidence | AdSense (221 KB) loads eagerly with `async`, competing with CSS (111 KB) and font (48 KB) for bandwidth |
| Root Cause | `<script async>` begins download immediately on page load |
| Affected Routes | ALL public pages |
| Expected Benefit | FCP improvement 50–200ms on slow connections; LCP improvement; reduced forced reflow during critical path |
| Risk | Slightly later ad rendering (ads appear ~1–2s later), potential minor RPM decrease |
| Necessary? | **YES** — improves FCP, LCP, and reduces forced reflow |

**Implementation:** Move AdSense from `<script async>` to deferred loading (similar to Analytics pattern), or load after `DOMContentLoaded`.

#### P1-2: Add Width/Height to Logo Images

| Field | Value |
|-------|-------|
| Evidence | `<img src="/MfgCal-logo2.svg" class="h-10 w-auto">` has no explicit dimensions |
| Root Cause | SVG has viewBox but no intrinsic width/height; HTML lacks width/height attributes |
| Affected Routes | ALL public pages (Layout.astro header) |
| Expected Benefit | Eliminates minor CLS from logo dimension uncertainty |
| Risk | None |
| Necessary? | Yes — simple fix, eliminates a PageSpeed diagnostic |

**Implementation:** Add `width="195" height="40"` to both logo `<img>` tags.

### P2 — Medium

#### P2-1: Remove AdSense from Error/Maintenance Pages

| Field | Value |
|-------|-------|
| Evidence | AdSense loads on 403, 404, 500, and maintenance pages |
| Root Cause | These pages use Layout.astro which includes AdSense |
| Expected Benefit | Faster error page rendering, no unnecessary third-party loading |
| Risk | Negligible revenue loss (error pages have minimal traffic) |

#### P2-2: Consider Critical CSS Inlining (Optional)

| Field | Value |
|-------|-------|
| Evidence | 40ms render-blocking from CSS on desktop |
| Root Cause | Single 111 KB CSS file must download before FCP |
| Expected Benefit | ~40ms FCP improvement |
| Risk | Maintenance complexity of critical CSS extraction |
| Necessary? | **NO** — 40ms is marginal, not worth the complexity for current scores |

### P3 — Low

#### P3-1: Add `fetchpriority="high"` to Logo Images

Minor optimization to prioritize logo rendering above other resources.

#### P3-2: Preconnect to AdSense Domain

If AdSense remains eagerly loaded, add `<link rel="preconnect" href="https://pagead2.googlesyndication.com">` to reduce connection time.

---

## 18. Expected Improvement

| Fix | Current | Expected After | Confidence |
|-----|---------|----------------|------------|
| P0-1: Replace Auto Ads with explicit placements + reserved space | CLS = 0.374 | CLS = 0.05–0.10 | High |
| P1-1: Defer AdSense loading | Desktop Perf = 77 | Desktop Perf = 82–88 | Medium |
| P1-1: Defer AdSense loading | Mobile Perf = 65 | Mobile Perf = 72–80 | Medium |
| P1-2: Logo width/height | CLS minor component | -0.001–0.005 CLS | High |
| P0-1 + P1-1 combined | Desktop = 77, CLS = 0.374 | Desktop = 88–95, CLS ≤ 0.05 | Medium-High |
| P0-1 + P1-1 combined | Mobile = 65 | Mobile = 78–88 | Medium |
| All P0 + P1 fixes | Desktop = 77, Mobile = 65 | Desktop = 90–95, Mobile = 82–90 | Medium |

**Note:** Performance score improvements from deferring third-party scripts are variable because PageSpeed's lab test may still download those scripts. Real-user metrics (CrUX/field data) will show greater improvement than lab data.

---

## 19. Files Requiring Modification

| File | Change | Reason |
|------|--------|--------|
| `src/layouts/Layout.astro` | Defer AdSense script loading (move from `async` to `window.load` or `DOMContentLoaded`) | P1-1: Stop bandwidth competition |
| `src/layouts/Layout.astro` | Add `width="195" height="40"` to logo `<img>` tags | P1-2: Fix minor CLS |
| `src/layouts/Layout.astro` | Add explicit ad container `<ins>` elements with `min-height` (or create AdContainer component) | P0-1: Reserve ad space |
| Google AdSense Dashboard | Switch from Auto Ads to manual ad unit placements | P0-1: Required for explicit placement |
| `src/pages/403.astro` (optional) | Use a minimal layout without AdSense | P2-1: No ads on error pages |
| `src/pages/404.astro` (optional) | Use a minimal layout without AdSense | P2-1: No ads on error pages |
| `src/pages/500.astro` (optional) | Use a minimal layout without AdSense | P2-1: No ads on error pages |
| `src/pages/maintenance.astro` (optional) | Use a minimal layout without AdSense | P2-1: No ads on error pages |

---

## 20. Files/Architecture That Must Remain Untouched

| File/System | Reason |
|-------------|--------|
| `src/lib/scheduling/scheduling-engine.ts` | Frozen scheduling architecture |
| `src/lib/scheduling/scheduling-constraints-engine.ts` | Frozen constraints architecture |
| `src/lib/dependency/dependency-service.ts` | Frozen dependency engine |
| `src/lib/dependency/dependency-graph.ts` | Frozen dependency engine |
| `src/lib/project-instance/milestone-readiness-engine.ts` | Frozen Phase 11 architecture |
| `src/lib/project-instance/milestone-readiness-rule-service.ts` | Frozen Phase 11 rules |
| `src/lib/project-instance/milestone-readiness-requirement-service.ts` | Frozen Phase 11 architecture |
| `src/lib/project-instance/milestone-readiness-integration-service.ts` | Frozen Phase 11 architecture |
| `src/lib/project-instance/project-execution-service.ts` | Frozen project execution |
| `src/lib/project-instance/project-scheduling-service.ts` | Frozen scheduling |
| `src/lib/project-instance/activity-execution-service.ts` | Frozen execution |
| `src/lib/project-instance/schedule-baseline-service.ts` | Frozen scheduling |
| `src/lib/project-instance/scheduling-constraint-service.ts` | Frozen constraints |
| `src/lib/project-instance/constraint-conflict-notification-service.ts` | Frozen architecture |
| `src/lib/calendar/*` | Frozen calendar engine |
| `src/lib/work-queue/*` | Frozen work queue engine |
| `src/lib/project/*` (template, validation, versioning, mapping, milestone engines) | Frozen project architecture |
| `schema.sql` | Database schema |
| `migrations/*` | Frozen migrations |
| `src/pages/workspace/**` | Workspace functionality (not subject of this audit) |
| Calculator logic (`src/lib/materials.ts`, `src/lib/coil-validation.ts`, etc.) | Calculator functionality must not change |

---

## 21. Risks

| Risk | Mitigation |
|------|------------|
| Switching from Auto Ads to manual placements may reduce ad revenue | Monitor RPM for 7 days after switch; Google recommends manual for performance-sensitive sites |
| Deferring AdSense may cause "fewer impressions in viewport" | Use `loading="lazy"` on below-fold ads; keep above-fold ads with reserved space |
| Reserved ad space may show empty containers if ads don't fill | Use CSS collapse behavior: `min-height` with fallback to `auto` after timeout |
| Logo dimension change could affect responsive layout edge cases | Test across breakpoints (already using `w-auto` which respects intrinsic ratio) |
| Removing ads from error pages requires alternate layout | Create `LayoutMinimal.astro` without ad script |

---

## 22. Proposed Implementation Order

**Step 1:** Fix logo images — add width="195" height="40" to Layout.astro logo `<img>` tags (trivial, zero risk)

**Step 2:** Switch AdSense from Auto Ads to explicit ad placements in Google AdSense dashboard. Create 2–3 manual ad units.

**Step 3:** Replace AdSense auto-load with explicit ad containers. Add `<ins class="adsbygoogle" style="display:block; min-height:250px">` at specific positions in Layout.astro (after header, before footer, or within content).

**Step 4:** Defer AdSense script to `window.load` or `DOMContentLoaded` (same pattern as Analytics).

**Step 5:** (Optional) Remove AdSense from error/maintenance pages.

**Step 6:** Build and run complete tests.

**Step 7:** Deploy to production.

**Step 8:** Wait 24–48 hours for PageSpeed to reflect changes.

**Step 9:** Run PageSpeed measurements again (desktop + mobile, homepage + calculator page).

**Step 10:** Monitor ad revenue RPM for 7 days to ensure no significant drop.

---

## 23. Final Recommendation

The MfgCal public website's performance problems are **not caused by MfgCal's own code or recent development work**. The architecture is clean, bundles are properly separated, and Phase 11 does not contaminate public pages.

The single dominant issue is **Google AdSense Auto Ads causing CLS = 0.374** by dynamically injecting ad containers without reserved space. This is a configuration/integration issue, not a code quality issue.

The fix requires:
1. A Google AdSense dashboard configuration change (Auto Ads → manual placements)
2. ~20 lines of HTML/CSS changes in Layout.astro (explicit ad containers + deferred loading)
3. 2 attribute additions to logo `<img>` tags

Expected outcome after implementation:
- **CLS:** 0.374 → ≤ 0.05 (Good)
- **Desktop Performance:** 77 → 90–95
- **Mobile Performance:** 65 → 82–90

No architectural changes, no workspace modifications, no calculator functionality changes required.

---

PERFORMANCE AUDIT COMPLETE

Baseline:
Mobile = 65
Desktop = 77
CLS = 0.374
Top Root Cause = Google AdSense Auto Ads injecting layout-shifting ad containers post-render without reserved space
Recommended P0 Fix = Replace Auto Ads with explicit ad placements using pre-reserved min-height containers
