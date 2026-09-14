/**
 * My Work — Composition Boundary (Personal Action Workspace)
 * ==========================================================
 *
 * Enforces the product principle:
 *   MY WORK        = "What requires action from ME?"
 *   DASHBOARD/RFQ  = "What is happening across the business / RFQ pipeline?"
 *
 * The reviewer RFQ portfolio composition (personal review KPIs, technical RFQ
 * status overview, parallel department review roll-up, and the "My RFQs" company
 * count) was REMOVED from My Work — those are RFQ portfolio/dashboard metrics,
 * not personal action items.
 *
 * These are file-source assertions (same style as my-work-ui.test.ts /
 * dashboard-consolidation-phase5-ui.test.ts): they verify the My Work page
 * MARKUP no longer renders the removed sections, and STILL renders the retained
 * personal-action sections. This proves the composition boundary at the UI layer
 * — the unauthorized portfolio metrics are not even wired into the page.
 *
 * NOTE: the reviewer backend (reviewer-workspace-service + the my-work-reviewer
 * API route) is INTENTIONALLY retained for any future dashboard surface; this
 * test asserts the FILES still exist while My Work no longer consumes them.
 */
import { describe, it, expect } from 'vitest';
import { readFileSync, existsSync } from 'fs';
import { resolve } from 'path';

function readFile(rel: string): string {
  return readFileSync(resolve(__dirname, '..', rel), 'utf-8');
}

const MY_WORK = 'src/pages/workspace/my-work/index.astro';
const src = readFile(MY_WORK);

describe('My Work — REMOVED reviewer/RFQ-portfolio composition', () => {
  it('does NOT render the "My Review Work" personal reviewer KPI block', () => {
    expect(src).not.toContain('My Review Work');
    expect(src).not.toContain('id="mw-rev-section"');
    expect(src).not.toContain('id="mw-rev-tasks"');
  });

  it('does NOT render the reviewer company-wide RFQ count ("My RFQs" = total_authorized_rfqs) that showed 359', () => {
    // The REMOVED reviewer card bound the company-wide authorized RFQ total
    // (total_authorized_rfqs) under a personal "My RFQs" label. That binding is
    // gone from My Work. (The Commercial Overview — BD/Admin/Management only —
    // has its OWN "My RFQs" card bound to m.my_active, the user's own open RFQs;
    // that is a legitimate personal metric and is NOT the reviewer company count.)
    expect(src).not.toContain('total_authorized_rfqs');
    // The reviewer "My RFQs" card linked via rfqsLink() with no query (whole
    // authorized universe); that exact reviewer binding is gone.
    expect(src).not.toContain("kpiCard('My RFQs', t.total_authorized_rfqs");
  });

  it('does NOT render the "Technical RFQ Overview" section', () => {
    expect(src).not.toContain('Technical RFQ Overview');
    expect(src).not.toContain('id="mw-rev-technical"');
    // technical portfolio cards must be gone from My Work markup
    expect(src).not.toContain('In Preparation');
    expect(src).not.toContain('Parallel Review');
    expect(src).not.toContain('Consolidation');
    expect(src).not.toContain('Completed (Yr)');
  });

  it('does NOT render the "Department Review Status" section', () => {
    expect(src).not.toContain('Department Review Status');
    expect(src).not.toContain('id="mw-rev-depts"');
  });

  it('does NOT fetch the reviewer endpoint or define its loader', () => {
    expect(src).not.toContain("fetch('/workspace/api/my-work-reviewer')");
    expect(src).not.toContain('loadReviewer');
    expect(src).not.toContain('is_reviewer');
  });
});

describe('My Work — RETAINED personal action workspace', () => {
  it('KEEPS the lower "MY WORK" personal workload KPI row (My Work / Overdue / Due Today / Due This Week / Pending Approvals)', () => {
    expect(src).toContain('id="mw-kpi-cards"');
    // the five personal workload KPIs are rendered by renderKpi(summary)
    expect(src).toContain('renderKpi(currentData.summary)');
    expect(src).toContain("label: 'My Work'");
    expect(src).toContain("label: 'Overdue'");
    expect(src).toContain("label: 'Due Today'");
    expect(src).toContain("label: 'Due This Week'");
    expect(src).toContain("label: 'Pending Approvals'");
  });

  it('KEEPS the search / filter bar and Reset', () => {
    expect(src).toContain('id="mw-search"');
    expect(src).toContain('id="mw-filter-source"');
    expect(src).toContain('id="mw-filter-status"');
    expect(src).toContain('id="mw-filter-priority"');
    expect(src).toContain('id="mw-filter-sort"');
    expect(src).toContain('id="mw-filter-direction"');
    expect(src).toContain('id="mw-filter-pagesize"');
    expect(src).toContain('id="mw-reset-filters"');
  });

  it('KEEPS the "Needs Your Action" actionable work queue + the primary work API', () => {
    expect(src).toContain('id="mw-needs-action"');
    expect(src).toContain('Needs Your Action');
    expect(src).toContain("const API_URL = '/workspace/api/my-work'");
  });

  it('KEEPS the conditional Project Execution Pending composition (Phase 2.5)', () => {
    expect(src).toContain('id="mw-pending-exec-section"');
    expect(src).toContain('/workspace/api/my-work-pending-execution');
    // still conditional — hidden by default
    expect(src).toMatch(/id="mw-pending-exec-section"[^>]*class="hidden/);
  });

  it('KEEPS the conditional Project Lead Portfolio composition (Phase 6)', () => {
    expect(src).toContain('id="mw-portfolio-section"');
    expect(src).toContain('/workspace/api/my-work-portfolio');
    expect(src).toMatch(/id="mw-portfolio-section"[^>]*class="hidden/);
  });
});

describe('My Work — backend reviewer service intentionally retained (not deleted)', () => {
  it('the reviewer API route file still exists (kept for future dashboard use)', () => {
    expect(existsSync(resolve(__dirname, '..', 'src/pages/workspace/api/my-work-reviewer.ts'))).toBe(true);
  });
  it('the reviewer workspace service file still exists', () => {
    expect(existsSync(resolve(__dirname, '..', 'src/lib/reviewer-workspace-service.ts'))).toBe(true);
  });
});

describe('My Work — RFQ navigation unchanged (no RFQ → My Work redirect)', () => {
  it('the RFQs list page does NOT redirect to My Work', () => {
    const rfqs = readFile('src/pages/workspace/rfqs/index.astro');
    expect(rfqs).not.toContain("redirect('/workspace/my-work");
    expect(rfqs).not.toContain('redirect("/workspace/my-work');
  });
});
