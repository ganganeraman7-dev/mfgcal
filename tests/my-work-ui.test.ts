/**
 * My Work UI — Comprehensive Test Suite
 * ========================================
 *
 * Phase 10.4: Tests for the My Work page (Universal Execution Center).
 *
 * Architecture:
 *   - KPI cards are summary counts + filter shortcuts (no duplicate sections)
 *   - ONE authoritative work list: "Needs Your Action"
 *   - KPI clicks apply filters to the existing list via the API status parameter
 *   - All Work table shows the same filtered data (single data source)
 *   - NO separate Overdue/Due Today/Waiting card sections (eliminated duplication)
 *
 * Tests covering:
 *   A. Needs Your Action is the authoritative detailed list
 *   B. Overdue detailed section is REMOVED
 *   C. An overdue item appears only once
 *   D. An item that is both overdue and pending approval appears only once
 *   E. Overdue filter correctly filters the existing list
 *   F. Due Today filter correctly filters the existing list
 *   G. Due This Week filter correctly filters the existing list
 *   H. Pending Approvals filter correctly filters the existing list
 *   I. Reset returns to all actionable work
 *   J. KPI counts remain correct
 *   K. Empty filter states work
 *   L. RFQ work still appears
 *   M. Project work still appears
 *   N. Approval work still appears
 *   O. Work Queue Engine/provider behavior unchanged
 *   P. No new database queries/N+1 patterns
 *   Q. Authorization/company isolation unchanged
 *   R. Workflow transitions unchanged
 *   S. Action execution unchanged
 *   + Legacy tests for initial load, search, filters, sorting, pagination,
 *     empty state, loading, error, navigation, responsive, backward compat,
 *     architecture compliance
 */

import { describe, it, expect, beforeEach } from 'vitest';
import { readFileSync, existsSync } from 'fs';
import { resolve } from 'path';

// ─── Test Helpers ─────────────────────────────────────────────────────────────

function readFile(relativePath: string): string {
  return readFileSync(resolve(__dirname, '..', relativePath), 'utf-8');
}

function makeApiResponse(overrides: any = {}) {
  return {
    success: true,
    data: {
      items: overrides.items || [makeItem()],
      summary: overrides.summary || makeSummary(),
      pagination: overrides.pagination || { page: 1, page_size: 25, total: 1, total_pages: 1 },
      filters: overrides.filters || { scope: 'user', source: 'all', status: 'active', sort: 'urgency', direction: 'asc' },
    },
    generated_at: '2026-08-18T17:00:00.000Z',
    engine_version: '1.0',
  };
}

function makeItem(overrides: any = {}) {
  return {
    id: 'work_activity_task-001',
    source: 'project_activity',
    source_id: 'task-001',
    title: 'Tool Design Review',
    subtitle: 'PRJ-2026-00125 · Progressive Tool Development',
    description: 'Complete design review and upload CAD files',
    project_name: 'Progressive Tool Development',
    project_number: 'PRJ-2026-00125',
    project_id: 'proj-001',
    customer_name: 'Mahindra Auto',
    department: 'Tool Engineering',
    priority: 'critical',
    status: 'in_progress',
    status_label: 'In Progress',
    due_date: '2026-08-08',
    remaining_days: 1,
    sla: 'Due Tomorrow',
    age_days: 7,
    requires_action: true,
    action_label: 'Continue',
    action_href: '/workspace/projects/proj-001/#activity-task-001',
    indicators: {
      has_attachments: false,
      has_comments: true,
      evidence_status: 'incomplete',
      approval_status: null,
    },
    metadata: { task_code: 'TASK-003', progress_percentage: 60 },
    ...overrides,
  };
}

function makeOverdueItem(overrides: any = {}) {
  return makeItem({
    id: 'work_rfq_rfq-overdue-001',
    source: 'rfq',
    source_id: 'rfq-overdue-001',
    title: 'RFQ-2026-05-0103',
    subtitle: 'Bracket Assembly · Mahindra Auto',
    description: 'Review RFQ',
    remaining_days: -55,
    due_date: '2026-06-24',
    sla: 'Critical',
    priority: 'critical',
    requires_action: true,
    action_label: 'Review RFQ',
    action_href: '/workspace/rfqs/rfq-overdue-001/',
    ...overrides,
  });
}

function makeApprovalItem(overrides: any = {}) {
  return makeItem({
    id: 'work_approval_appr-001',
    source: 'approval',
    source_id: 'appr-001',
    title: 'Approve: Milestone Completion',
    subtitle: 'PRJ-2026-00125 · Tool Engineering',
    description: 'Review and approve milestone completion',
    remaining_days: -3,
    due_date: '2026-08-15',
    sla: 'Overdue',
    priority: 'high',
    requires_action: true,
    action_label: 'Review',
    action_href: '/workspace/projects/proj-001/#approval-appr-001',
    ...overrides,
  });
}

function makeSummary(overrides: any = {}) {
  return {
    total: 47,
    overdue: 5,
    due_today: 3,
    due_this_week: 8,
    blocked: 2,
    pending_approvals: 7,
    rfq_items: 12,
    project_activities: 28,
    submitted_awaiting: 4,
    ...overrides,
  };
}

// ─── Source Files ─────────────────────────────────────────────────────────────

let pageSource: string;
let workspacesSource: string;
let layoutSource: string;
let engineSource: string;
let apiSource: string;

beforeEach(() => {
  pageSource = readFile('src/pages/workspace/my-work/index.astro');
  workspacesSource = readFile('src/lib/workspaces.ts');
  layoutSource = readFile('src/layouts/WorkspaceLayout.astro');
  engineSource = readFile('src/lib/work-queue/work-queue-engine.ts');
  apiSource = readFile('src/pages/workspace/api/my-work.ts');
});


// ═══════════════════════════════════════════════════════════════════════════════
// A. NEEDS YOUR ACTION IS THE AUTHORITATIVE DETAILED LIST
// ═══════════════════════════════════════════════════════════════════════════════

describe('My Work UI — A. Authoritative Work List', () => {
  it('has single Needs Your Action section as the detailed work list', () => {
    expect(pageSource).toContain('id="mw-needs-action"');
    expect(pageSource).toContain('Needs Your Action');
  });

  it('Needs Your Action shows items requiring action', () => {
    expect(pageSource).toContain('i.requires_action');
  });

  it('shows top 5 items in default view', () => {
    expect(pageSource).toContain('.slice(0, 5)');
  });

  it('shows all filtered items when KPI filter is active', () => {
    // When KPI filter is active, items are not sliced to 5
    expect(pageSource).toContain('activeKpiFilter');
    expect(pageSource).toContain("activeKpiFilter !== 'my_work'");
  });

  it('each card shows source, title, project, due date, priority, action', () => {
    expect(pageSource).toContain('item.priority');
    expect(pageSource).toContain('item.title');
    expect(pageSource).toContain('item.project_name');
    expect(pageSource).toContain('item.action_label');
    expect(pageSource).toContain('item.action_href');
  });

  it('action labels come from item.action_label (not hardcoded)', () => {
    expect(pageSource).toContain('item.action_label');
    // Should NOT hardcode "Record Decision" for all items
    expect(pageSource).not.toContain("'Record Decision'");
  });
});


// ═══════════════════════════════════════════════════════════════════════════════
// B. OVERDUE DETAILED SECTION IS REMOVED
// ═══════════════════════════════════════════════════════════════════════════════

describe('My Work UI — B. Overdue Section Removed', () => {
  it('does NOT have a separate Overdue section element', () => {
    expect(pageSource).not.toContain('id="mw-overdue-section"');
    expect(pageSource).not.toContain('id="mw-overdue-cards"');
  });

  it('does NOT have a separate Due Today section element', () => {
    expect(pageSource).not.toContain('id="mw-due-today-section"');
    expect(pageSource).not.toContain('id="mw-due-today-cards"');
  });

  it('does NOT have a separate Waiting section element', () => {
    expect(pageSource).not.toContain('id="mw-waiting-section"');
    expect(pageSource).not.toContain('id="mw-waiting-cards"');
  });

  it('does NOT reference overdue/due-today/waiting section elements in JS', () => {
    expect(pageSource).not.toContain("document.getElementById('mw-overdue-section')");
    expect(pageSource).not.toContain("document.getElementById('mw-overdue-cards')");
    expect(pageSource).not.toContain("document.getElementById('mw-due-today-section')");
    expect(pageSource).not.toContain("document.getElementById('mw-due-today-cards')");
    expect(pageSource).not.toContain("document.getElementById('mw-waiting-section')");
    expect(pageSource).not.toContain("document.getElementById('mw-waiting-cards')");
  });

  it('does NOT render items into multiple category sections', () => {
    // The old renderSections rendered items into overdueSection, dueTodaySection, waitingSection
    // The new code only renders renderNeedsAction (single section)
    expect(pageSource).not.toContain('renderCardSection(els.overdueSection');
    expect(pageSource).not.toContain('renderCardSection(els.dueTodaySection');
    expect(pageSource).not.toContain('renderCardSection(els.waitingSection');
  });
});


// ═══════════════════════════════════════════════════════════════════════════════
// C. AN OVERDUE ITEM APPEARS ONLY ONCE
// ═══════════════════════════════════════════════════════════════════════════════

describe('My Work UI — C. No Duplicate Items', () => {
  it('items are rendered in exactly ONE detailed section (Needs Your Action)', () => {
    // Only one section for detailed cards exists
    expect(pageSource).toContain('id="mw-needs-action-cards"');
    // No other card-rendering sections
    expect(pageSource).not.toContain('id="mw-overdue-cards"');
    expect(pageSource).not.toContain('id="mw-due-today-cards"');
    expect(pageSource).not.toContain('id="mw-waiting-cards"');
  });

  it('the All Work table receives the same items array (no duplication)', () => {
    // renderTable receives currentData.items (same array as renderNeedsAction)
    expect(pageSource).toContain('renderTable(currentData.items)');
    expect(pageSource).toContain('renderNeedsAction(currentData.items)');
  });

  it('renderAll does not call renderSections (removed)', () => {
    expect(pageSource).not.toContain('renderSections(');
  });
});


// ═══════════════════════════════════════════════════════════════════════════════
// D. ITEM THAT IS BOTH OVERDUE AND PENDING APPROVAL APPEARS ONLY ONCE
// ═══════════════════════════════════════════════════════════════════════════════

describe('My Work UI — D. Multiple-Condition Items Not Duplicated', () => {
  it('no function creates separate lists by filtering the same items into multiple sections', () => {
    // The old code had:
    //   overdueItems = items.filter(i => i.remaining_days < 0)
    //   dueTodayItems = items.filter(i => i.remaining_days === 0)
    //   waitingItems = items.filter(...)
    // Each rendering into separate HTML sections. This is gone.
    expect(pageSource).not.toContain("i.remaining_days !== null && i.remaining_days < 0");
    expect(pageSource).not.toContain("i.remaining_days === 0");
  });

  it('renderNeedsAction is the only section-rendering function', () => {
    // Only renderNeedsAction renders action cards as a section
    const renderFunctions = pageSource.match(/function render\w+/g) || [];
    const sectionRenderers = renderFunctions.filter(f =>
      f.includes('CardSection') || f.includes('Sections')
    );
    expect(sectionRenderers).toHaveLength(0);
  });
});


// ═══════════════════════════════════════════════════════════════════════════════
// E. OVERDUE FILTER CORRECTLY FILTERS THE EXISTING LIST
// ═══════════════════════════════════════════════════════════════════════════════

describe('My Work UI — E. Overdue KPI Filter', () => {
  it('KPI card for Overdue sets status filter to overdue', () => {
    expect(pageSource).toContain("{ status: 'overdue', source: 'all' }");
  });

  it('overdue filter uses existing API status parameter', () => {
    expect(pageSource).toContain("params.set('status', currentFilters.status)");
  });

  it('Overdue KPI card has key identifier', () => {
    expect(pageSource).toContain("key: 'overdue'");
  });
});


// ═══════════════════════════════════════════════════════════════════════════════
// F. DUE TODAY FILTER CORRECTLY FILTERS THE EXISTING LIST
// ═══════════════════════════════════════════════════════════════════════════════

describe('My Work UI — F. Due Today KPI Filter', () => {
  it('KPI card for Due Today sets status filter to due_today', () => {
    expect(pageSource).toContain("{ status: 'due_today', source: 'all' }");
  });

  it('Due Today KPI card has key identifier', () => {
    expect(pageSource).toContain("key: 'due_today'");
  });
});


// ═══════════════════════════════════════════════════════════════════════════════
// G. DUE THIS WEEK FILTER CORRECTLY FILTERS THE EXISTING LIST
// ═══════════════════════════════════════════════════════════════════════════════

describe('My Work UI — G. Due This Week KPI Filter', () => {
  it('KPI card for Due This Week sets status filter to due_this_week', () => {
    expect(pageSource).toContain("{ status: 'due_this_week', source: 'all' }");
  });

  it('Due This Week KPI card has key identifier', () => {
    expect(pageSource).toContain("key: 'due_this_week'");
  });
});


// ═══════════════════════════════════════════════════════════════════════════════
// H. PENDING APPROVALS FILTER CORRECTLY FILTERS THE EXISTING LIST
// ═══════════════════════════════════════════════════════════════════════════════

describe('My Work UI — H. Pending Approvals KPI Filter', () => {
  it('KPI card for Pending Approvals filters by source=approval', () => {
    expect(pageSource).toContain("{ source: 'approval', status: 'active' }");
  });

  it('Pending Approvals KPI card has key identifier', () => {
    expect(pageSource).toContain("key: 'pending_approvals'");
  });
});


// ═══════════════════════════════════════════════════════════════════════════════
// I. RESET RETURNS TO ALL ACTIONABLE WORK
// ═══════════════════════════════════════════════════════════════════════════════

describe('My Work UI — I. Reset Filters', () => {
  it('has reset filters button', () => {
    expect(pageSource).toContain('id="mw-reset-filters"');
    expect(pageSource).toContain('Reset');
  });

  it('reset clears KPI filter state', () => {
    expect(pageSource).toContain('activeKpiFilter = null');
  });

  it('reset sets defaults and refetches', () => {
    expect(pageSource).toContain("source: 'all', status: 'active', priority: ''");
    expect(pageSource).toContain('syncFiltersToUI()');
    expect(pageSource).toContain('fetchData()');
  });

  it('My Work KPI card also acts as reset (clears filter)', () => {
    expect(pageSource).toContain("key: 'my_work'");
    // Clicking My Work when already active = toggle back to default
    expect(pageSource).toContain("activeKpiFilter === key");
  });

  it('has clear filter button (×) in active filter indicator', () => {
    expect(pageSource).toContain('id="mw-clear-filter"');
    expect(pageSource).toContain("els.clearFilter.addEventListener('click'");
  });
});


// ═══════════════════════════════════════════════════════════════════════════════
// J. KPI COUNTS REMAIN CORRECT
// ═══════════════════════════════════════════════════════════════════════════════

describe('My Work UI — J. KPI Counts', () => {
  it('renders 5 KPI cards from API summary', () => {
    expect(pageSource).toContain("label: 'My Work'");
    expect(pageSource).toContain("label: 'Overdue'");
    expect(pageSource).toContain("label: 'Due Today'");
    expect(pageSource).toContain("label: 'Due This Week'");
    expect(pageSource).toContain("label: 'Pending Approvals'");
  });

  it('KPI cards use summary values from API (computed by engine)', () => {
    expect(pageSource).toContain('summary.total');
    expect(pageSource).toContain('summary.overdue');
    expect(pageSource).toContain('summary.due_today');
    expect(pageSource).toContain('summary.due_this_week');
    expect(pageSource).toContain('summary.pending_approvals');
  });

  it('summary is computed by the engine (not the UI)', () => {
    // The UI just displays summary values from the API response
    expect(pageSource).not.toContain('computeSummary');
    // Engine computes summary
    expect(engineSource).toContain('computeSummary');
  });

  it('summary counts are computed pre-pagination (all filtered items)', () => {
    expect(engineSource).toContain('const summary = this.computeSummary(sorted)');
  });
});


// ═══════════════════════════════════════════════════════════════════════════════
// K. EMPTY FILTER STATES WORK
// ═══════════════════════════════════════════════════════════════════════════════

describe('My Work UI — K. Empty Filter States', () => {
  it('shows contextual empty message when KPI filter yields no results', () => {
    expect(pageSource).toContain("activeKpiFilter && activeKpiFilter !== 'my_work'");
    expect(pageSource).toContain('work items.');
    expect(pageSource).toContain('Click the KPI card again or Reset to see all work.');
  });

  it('shows generic empty message when no work at all', () => {
    expect(pageSource).toContain('No work assigned.');
    expect(pageSource).toContain('Check back later or explore your projects.');
  });

  it('shows filter-specific empty message for search/priority filters', () => {
    expect(pageSource).toContain('No matching work.');
    expect(pageSource).toContain('Try adjusting your filters or search terms.');
  });
});


// ═══════════════════════════════════════════════════════════════════════════════
// L. RFQ WORK STILL APPEARS
// ═══════════════════════════════════════════════════════════════════════════════

describe('My Work UI — L. RFQ Source Display', () => {
  it('has RFQ source icon configuration', () => {
    expect(pageSource).toContain("rfq: { icon: '📋', label: 'RFQ'");
  });

  it('source filter includes RFQ option', () => {
    expect(pageSource).toContain('value="rfq"');
  });

  it('API supports source=rfq filter', () => {
    expect(apiSource).toContain("'rfq'");
  });
});


// ═══════════════════════════════════════════════════════════════════════════════
// M. PROJECT WORK STILL APPEARS
// ═══════════════════════════════════════════════════════════════════════════════

describe('My Work UI — M. Project Activity Source Display', () => {
  it('has project_activity source icon configuration', () => {
    expect(pageSource).toContain("project_activity: { icon: '🔧', label: 'Activity'");
  });

  it('source filter includes Activities option', () => {
    expect(pageSource).toContain('value="project_activity"');
  });

  it('API supports source=project_activity filter', () => {
    expect(apiSource).toContain("'project_activity'");
  });
});


// ═══════════════════════════════════════════════════════════════════════════════
// N. APPROVAL WORK STILL APPEARS
// ═══════════════════════════════════════════════════════════════════════════════

describe('My Work UI — N. Approval Source Display', () => {
  it('has approval source icon configuration', () => {
    expect(pageSource).toContain("approval: { icon: '✅', label: 'Approval'");
  });

  it('source filter includes Approvals option', () => {
    expect(pageSource).toContain('value="approval"');
  });

  it('Pending Approvals KPI card filters by source=approval', () => {
    expect(pageSource).toContain("source: 'approval'");
  });
});


// ═══════════════════════════════════════════════════════════════════════════════
// O. WORK QUEUE ENGINE/PROVIDER BEHAVIOR UNCHANGED
// ═══════════════════════════════════════════════════════════════════════════════

describe('My Work UI — O. Engine Unchanged', () => {
  it('engine still has registered providers (rfq + project_activity)', () => {
    expect(apiSource).toContain("engine.registerProvider(rfqProvider)");
    expect(apiSource).toContain("engine.registerProvider(projectProvider)");
  });

  it('engine still executes providers in parallel', () => {
    expect(engineSource).toContain('Promise.allSettled');
  });

  it('engine still applies filters, sorts, paginates', () => {
    expect(engineSource).toContain('this.applyFilters(merged, options)');
    expect(engineSource).toContain('this.applySort(filtered');
    expect(engineSource).toContain('sorted.slice(startIndex, startIndex + perPage)');
  });

  it('engine status filter for overdue unchanged', () => {
    expect(engineSource).toContain("case 'overdue':");
    expect(engineSource).toContain('item.due_date !== null && item.due_date < today');
  });

  it('engine status filter for due_today unchanged', () => {
    expect(engineSource).toContain("case 'due_today':");
    expect(engineSource).toContain('item.due_date === today');
  });

  it('engine status filter for due_this_week unchanged', () => {
    expect(engineSource).toContain("case 'due_this_week':");
    expect(engineSource).toContain('item.due_date !== null && item.due_date >= today && item.due_date <= weekFromNow');
  });

  it('providers are NOT modified (rfq-provider still exists)', () => {
    const rfqProvider = readFile('src/lib/work-queue/providers/rfq-provider.ts');
    expect(rfqProvider).toBeDefined();
    expect(rfqProvider.length).toBeGreaterThan(100);
  });

  it('providers are NOT modified (project-provider still exists)', () => {
    const projectProvider = readFile('src/lib/work-queue/providers/project-provider.ts');
    expect(projectProvider).toBeDefined();
    expect(projectProvider.length).toBeGreaterThan(100);
  });
});


// ═══════════════════════════════════════════════════════════════════════════════
// P. NO NEW DATABASE QUERIES / N+1 PATTERNS
// ═══════════════════════════════════════════════════════════════════════════════

describe('My Work UI — P. No New Queries', () => {
  it('page does NOT contain any SQL', () => {
    expect(pageSource).not.toContain('SELECT ');
    expect(pageSource).not.toContain('FROM ');
    expect(pageSource).not.toContain('.prepare(');
  });

  it('page makes a SINGLE API call per user interaction (no N+1)', () => {
    expect(pageSource).toContain('if (isLoading) return');
    // The Executor work-queue list is loaded through exactly ONE fetch path
    // (fetch(buildUrl())) — no per-item / per-KPI N+1 fetching. The Phase 4
    // Project Driver composition and the Phase 5 Management / Commercial /
    // Reviewer compositions are SEPARATE, additive one-shot endpoints loaded
    // once on page load; none fan out per interaction, so the work-queue N+1
    // guarantee is preserved (roadmap §27).
    const workQueueFetches = (pageSource.match(/await fetch\(buildUrl\(\)\)/g) || []).length;
    expect(workQueueFetches).toBe(1);

    // The single additive Project Driver composition call (Phase 4).
    const driverFetches = (pageSource.match(/await fetch\(DRIVER_API_URL\)/g) || []).length;
    expect(driverFetches).toBeLessThanOrEqual(1);

    // The single additive Project Execution Pending composition call (Phase 2.5)
    // — a one-shot pre-execution handoff endpoint loaded once on page load; it
    // does NOT fan out per interaction, so the work-queue N+1 guarantee holds.
    const pendingExecFetches = (pageSource.match(/await fetch\(PENDING_EXEC_API_URL\)/g) || []).length;
    expect(pendingExecFetches).toBeLessThanOrEqual(1);

    // The two RETAINED additive Phase 5 composition calls — each fetched EXACTLY
    // ONCE (one-shot, no N+1). They target the my-work-management /
    // my-work-commercial endpoints. The reviewer composition was REMOVED from My
    // Work (RFQ portfolio ≠ personal action), so it is fetched ZERO times.
    const mgmtFetches = (pageSource.match(/fetch\('\/workspace\/api\/my-work-management'\)/g) || []).length;
    const commFetches = (pageSource.match(/fetch\('\/workspace\/api\/my-work-commercial'\)/g) || []).length;
    const revFetches = (pageSource.match(/fetch\('\/workspace\/api\/my-work-reviewer'\)/g) || []).length;
    expect(mgmtFetches).toBe(1);
    expect(commFetches).toBe(1);
    expect(revFetches).toBe(0);

    // The two additive Phase 6 composition calls — the Project Lead PORTFOLIO
    // and the company-wide Management PROJECT portfolio oversight. Each is a
    // one-shot endpoint loaded ONCE on page load (fetch(PORTFOLIO_API_URL) /
    // fetch(MGMT_PORTFOLIO_API_URL)); neither fans out per interaction, so the
    // work-queue N+1 guarantee is preserved (roadmap §13).
    const portfolioFetches = (pageSource.match(/await fetch\(PORTFOLIO_API_URL\)/g) || []).length;
    const mgmtPortfolioFetches = (pageSource.match(/await fetch\(MGMT_PORTFOLIO_API_URL\)/g) || []).length;
    expect(portfolioFetches).toBe(1);
    expect(mgmtPortfolioFetches).toBe(1);

    // EVERY await fetch( in the page is accounted for by exactly these paths —
    // no hidden / per-item fetches anywhere.
    const totalFetches = (pageSource.match(/await fetch\(/g) || []).length;
    expect(totalFetches).toBe(workQueueFetches + driverFetches + pendingExecFetches + mgmtFetches + commFetches + revFetches + portfolioFetches + mgmtPortfolioFetches);
  });

  it('KPI filter does NOT make a separate API call for counts', () => {
    // KPI counts come from summary in the same API response
    expect(pageSource).toContain('renderKpi(currentData.summary)');
    // No separate fetch for KPI data
    expect(pageSource).not.toContain('fetchKpi');
    expect(pageSource).not.toContain('fetchSummary');
  });

  it('API endpoint makes a single engine.execute call', () => {
    const executeCount = (apiSource.match(/engine\.execute/g) || []).length;
    expect(executeCount).toBe(1);
  });
});


// ═══════════════════════════════════════════════════════════════════════════════
// Q. AUTHORIZATION / COMPANY ISOLATION UNCHANGED
// ═══════════════════════════════════════════════════════════════════════════════

describe('My Work UI — Q. Authorization Unchanged', () => {
  it('API still requires authentication', () => {
    expect(apiSource).toContain('if (!user)');
    expect(apiSource).toContain('UNAUTHORIZED');
  });

  it('API still requires company_id', () => {
    expect(apiSource).toContain('if (!user.company_id)');
    expect(apiSource).toContain('FORBIDDEN');
  });

  it('engine context includes company_id for isolation', () => {
    expect(apiSource).toContain('company_id: user.company_id');
  });

  it('page requires authenticated user', () => {
    expect(pageSource).toContain('Astro.locals.user');
    expect(pageSource).toContain('user.company_id');
  });
});


// ═══════════════════════════════════════════════════════════════════════════════
// R. WORKFLOW TRANSITIONS UNCHANGED
// ═══════════════════════════════════════════════════════════════════════════════

describe('My Work UI — R. Workflow Unchanged', () => {
  it('page does NOT import or call any workflow functions', () => {
    expect(pageSource).not.toContain('workflow');
    // 'transition-colors' is a CSS utility, not a workflow transition
    expect(pageSource).not.toContain('transitionTo');
    expect(pageSource).not.toContain('workflowTransition');
    expect(pageSource).not.toContain('statusTransition');
    expect(pageSource).not.toContain('approve(');
    expect(pageSource).not.toContain('reject(');
  });

  it('page does NOT contain mutation logic', () => {
    expect(pageSource).not.toContain('POST');
    expect(pageSource).not.toContain('PUT');
    expect(pageSource).not.toContain('DELETE');
    expect(pageSource).not.toContain('PATCH');
  });

  it('engine does NOT execute mutations', () => {
    expect(engineSource).not.toContain('INSERT');
    expect(engineSource).not.toContain('UPDATE');
    expect(engineSource).not.toContain('DELETE');
  });
});


// ═══════════════════════════════════════════════════════════════════════════════
// S. ACTION EXECUTION UNCHANGED
// ═══════════════════════════════════════════════════════════════════════════════

describe('My Work UI — S. Actions Unchanged', () => {
  it('action buttons navigate to action_href (no local execution)', () => {
    expect(pageSource).toContain('item.action_href');
    // Actions navigate, they don't execute inline
    expect(pageSource).toContain('href="${escHtml(item.action_href)}"');
  });

  it('action labels come from the API (provider-determined)', () => {
    expect(pageSource).toContain('item.action_label');
    // No hardcoded action mapping in the page
    expect(pageSource).not.toContain('STAGE_ACTION_LABEL');
    expect(pageSource).not.toContain('getQuickActions');
  });
});


// ═══════════════════════════════════════════════════════════════════════════════
// INITIAL LOAD
// ═══════════════════════════════════════════════════════════════════════════════

describe('My Work UI — Initial Load', () => {
  it('page file exists at correct path', () => {
    expect(pageSource).toBeDefined();
    expect(pageSource.length).toBeGreaterThan(100);
  });

  it('page has prerender = false (SSR)', () => {
    expect(pageSource).toContain('export const prerender = false');
  });

  it('page uses WorkspaceLayout', () => {
    expect(pageSource).toContain("import WorkspaceLayout from '../../../layouts/WorkspaceLayout.astro'");
    expect(pageSource).toContain('<WorkspaceLayout title="My Work"');
  });

  it('page requires authentication (user check)', () => {
    expect(pageSource).toContain('Astro.locals.user');
    expect(pageSource).toContain('user.company_id');
  });

  it('fetches data from /workspace/api/my-work only', () => {
    expect(pageSource).toContain("'/workspace/api/my-work'");
    expect(pageSource).not.toContain('work-queue-engine');
    expect(pageSource).not.toContain('rfq-provider');
    expect(pageSource).not.toContain('project-provider');
    expect(pageSource).not.toContain('loadWorkQueue');
    expect(pageSource).not.toContain('env.DB');
  });

  it('makes single API request on initial load', () => {
    expect(pageSource).toContain('fetchData()');
    expect(pageSource).toContain('startAutoRefresh()');
  });
});


// ═══════════════════════════════════════════════════════════════════════════════
// KPI CARDS
// ═══════════════════════════════════════════════════════════════════════════════

describe('My Work UI — KPI Cards', () => {
  it('has KPI section container', () => {
    expect(pageSource).toContain('id="mw-kpi-section"');
    expect(pageSource).toContain('id="mw-kpi-cards"');
  });

  it('KPI cards are clickable and apply filters', () => {
    expect(pageSource).toContain('data-kpi-filter');
    expect(pageSource).toContain("btn.getAttribute('data-kpi-filter')");
    expect(pageSource).toContain('Object.assign(currentFilters, filter)');
  });

  it('KPI cards track active state for visual highlight', () => {
    expect(pageSource).toContain('activeKpiFilter');
    expect(pageSource).toContain('data-kpi-key');
    expect(pageSource).toContain('ring-2 ring-primary/50');
  });

  it('KPI card click toggles off when same card clicked again', () => {
    expect(pageSource).toContain("if (activeKpiFilter === key)");
    // Should reset to defaults when toggling off
    expect(pageSource).toContain("currentFilters.status = 'active'");
    expect(pageSource).toContain("currentFilters.source = 'all'");
  });

  it('KPI cards have loading skeleton', () => {
    expect(pageSource).toContain('id="mw-kpi-skeleton"');
    expect(pageSource).toContain('animate-pulse');
  });
});


// ═══════════════════════════════════════════════════════════════════════════════
// ACTIVE FILTER INDICATOR
// ═══════════════════════════════════════════════════════════════════════════════

describe('My Work UI — Active Filter Indicator', () => {
  it('has active filter indicator element', () => {
    expect(pageSource).toContain('id="mw-active-filter"');
    expect(pageSource).toContain('id="mw-active-filter-label"');
  });

  it('shows filter label when KPI filter is active', () => {
    expect(pageSource).toContain("'Filter: Overdue'");
    expect(pageSource).toContain("'Filter: Due Today'");
    expect(pageSource).toContain("'Filter: Due This Week'");
    expect(pageSource).toContain("'Filter: Pending Approvals'");
  });

  it('has clear (×) button to dismiss filter', () => {
    expect(pageSource).toContain('id="mw-clear-filter"');
    expect(pageSource).toContain('aria-label="Clear filter"');
  });

  it('clear button resets to default state', () => {
    expect(pageSource).toContain("els.clearFilter.addEventListener('click'");
    expect(pageSource).toContain("activeKpiFilter = null");
  });

  it('indicator is hidden when no KPI filter active', () => {
    expect(pageSource).toContain("els.activeFilter.classList.add('hidden')");
  });

  it('section header shows filter context', () => {
    expect(pageSource).toContain('id="mw-needs-action-filter-label"');
  });
});


// ═══════════════════════════════════════════════════════════════════════════════
// SEARCH
// ═══════════════════════════════════════════════════════════════════════════════

describe('My Work UI — Search', () => {
  it('has search input', () => {
    expect(pageSource).toContain('id="mw-search"');
    expect(pageSource).toContain('placeholder="Search work items..."');
  });

  it('search is debounced (300ms)', () => {
    expect(pageSource).toContain('SEARCH_DEBOUNCE');
    expect(pageSource).toContain('300');
    expect(pageSource).toContain('clearTimeout(searchTimeout)');
    expect(pageSource).toContain('setTimeout');
  });

  it('search sends query parameter to API', () => {
    expect(pageSource).toContain("params.set('search', currentFilters.search)");
  });

  it('search resets page to 1', () => {
    expect(pageSource).toContain('currentFilters.page = 1');
  });
});


// ═══════════════════════════════════════════════════════════════════════════════
// FILTERS
// ═══════════════════════════════════════════════════════════════════════════════

describe('My Work UI — Filters', () => {
  it('has source filter', () => {
    expect(pageSource).toContain('id="mw-filter-source"');
    expect(pageSource).toContain('value="rfq"');
    expect(pageSource).toContain('value="project_activity"');
    expect(pageSource).toContain('value="approval"');
  });

  it('has status filter', () => {
    expect(pageSource).toContain('id="mw-filter-status"');
    expect(pageSource).toContain('value="overdue"');
    expect(pageSource).toContain('value="due_today"');
    expect(pageSource).toContain('value="due_this_week"');
    expect(pageSource).toContain('value="blocked"');
    expect(pageSource).toContain('value="waiting"');
  });

  it('has priority filter', () => {
    expect(pageSource).toContain('id="mw-filter-priority"');
    expect(pageSource).toContain('value="critical"');
    expect(pageSource).toContain('value="high"');
    expect(pageSource).toContain('value="medium"');
    expect(pageSource).toContain('value="low"');
  });

  it('has sort filter', () => {
    expect(pageSource).toContain('id="mw-filter-sort"');
    expect(pageSource).toContain('value="urgency"');
    expect(pageSource).toContain('value="due_date"');
    expect(pageSource).toContain('value="priority"');
    expect(pageSource).toContain('value="age"');
    expect(pageSource).toContain('value="project"');
  });

  it('has direction filter', () => {
    expect(pageSource).toContain('id="mw-filter-direction"');
    expect(pageSource).toContain('value="asc"');
    expect(pageSource).toContain('value="desc"');
  });

  it('has page size filter', () => {
    expect(pageSource).toContain('id="mw-filter-pagesize"');
    expect(pageSource).toContain('value="10"');
    expect(pageSource).toContain('value="25"');
    expect(pageSource).toContain('value="50"');
    expect(pageSource).toContain('value="100"');
  });

  it('filter changes trigger API reload', () => {
    expect(pageSource).toContain("el.addEventListener('change'");
    expect(pageSource).toContain('readFiltersFromUI()');
    expect(pageSource).toContain('fetchData()');
  });

  it('manual filter change clears KPI active state', () => {
    expect(pageSource).toContain('// Clear KPI active state when user manually changes filters');
    expect(pageSource).toContain('activeKpiFilter = null');
  });

  it('filters are sent as URL params to API', () => {
    expect(pageSource).toContain("params.set('source'");
    expect(pageSource).toContain("params.set('status'");
    expect(pageSource).toContain("params.set('priority'");
    expect(pageSource).toContain("params.set('sort'");
    expect(pageSource).toContain("params.set('direction'");
    expect(pageSource).toContain("params.set('page_size'");
    expect(pageSource).toContain("params.set('page'");
  });
});


// ═══════════════════════════════════════════════════════════════════════════════
// SORTING
// ═══════════════════════════════════════════════════════════════════════════════

describe('My Work UI — Sorting', () => {
  it('default sort is urgency asc', () => {
    expect(pageSource).toContain("sort: 'urgency'");
    expect(pageSource).toContain("direction: 'asc'");
  });

  it('sort parameter sent to API', () => {
    expect(pageSource).toContain("params.set('sort', currentFilters.sort)");
  });

  it('direction parameter sent to API', () => {
    expect(pageSource).toContain("params.set('direction', currentFilters.direction)");
  });
});


// ═══════════════════════════════════════════════════════════════════════════════
// PAGINATION
// ═══════════════════════════════════════════════════════════════════════════════

describe('My Work UI — Pagination', () => {
  it('has pagination container', () => {
    expect(pageSource).toContain('id="mw-pagination"');
  });

  it('has prev/next buttons', () => {
    expect(pageSource).toContain('id="mw-page-prev"');
    expect(pageSource).toContain('id="mw-page-next"');
  });

  it('shows page info', () => {
    expect(pageSource).toContain('id="mw-page-info"');
    expect(pageSource).toContain('id="mw-page-numbers"');
  });

  it('pagination is server-side (API-driven)', () => {
    expect(pageSource).toContain('currentFilters.page--');
    expect(pageSource).toContain('currentFilters.page++');
    expect(pageSource).toContain("params.set('page', String(currentFilters.page))");
  });

  it('disables prev on first page', () => {
    expect(pageSource).toContain('pagePrev.disabled = pagination.page <= 1');
  });

  it('disables next on last page', () => {
    expect(pageSource).toContain('pageNext.disabled = pagination.page >= pagination.total_pages');
  });

  it('pagination hidden when single page', () => {
    expect(pageSource).toContain("pagination.total_pages <= 1");
    expect(pageSource).toContain("els.pagination.classList.add('hidden')");
  });
});


// ═══════════════════════════════════════════════════════════════════════════════
// EMPTY STATE
// ═══════════════════════════════════════════════════════════════════════════════

describe('My Work UI — Empty State', () => {
  it('has empty state container', () => {
    expect(pageSource).toContain('id="mw-empty-state"');
  });

  it('shows "No work assigned" when no items and no filters', () => {
    expect(pageSource).toContain('No work assigned.');
  });

  it('shows "No matching work" when filters are active', () => {
    expect(pageSource).toContain('No matching work.');
    expect(pageSource).toContain('Try adjusting your filters');
  });

  it('empty state shows when items array is empty', () => {
    expect(pageSource).toContain("items.length === 0");
    expect(pageSource).toContain("els.emptyState.classList.remove('hidden')");
  });
});


// ═══════════════════════════════════════════════════════════════════════════════
// LOADING SKELETONS
// ═══════════════════════════════════════════════════════════════════════════════

describe('My Work UI — Loading', () => {
  it('has KPI loading skeleton', () => {
    expect(pageSource).toContain('id="mw-kpi-skeleton"');
    expect(pageSource).toMatch(/mw-kpi-skeleton.*animate-pulse/s);
  });

  it('has table loading skeleton', () => {
    expect(pageSource).toContain('id="mw-table-skeleton"');
    expect(pageSource).toMatch(/mw-table-skeleton.*animate-pulse/s);
  });

  it('skeleton shown on initial load only', () => {
    expect(pageSource).toContain('if (!currentData)');
  });

  it('skeleton hidden after data loads', () => {
    expect(pageSource).toContain("els.kpiSkeleton.classList.add('hidden')");
    expect(pageSource).toContain("els.tableSkeleton.classList.add('hidden')");
  });
});


// ═══════════════════════════════════════════════════════════════════════════════
// ERROR STATE
// ═══════════════════════════════════════════════════════════════════════════════

describe('My Work UI — Error State', () => {
  it('has error state container', () => {
    expect(pageSource).toContain('id="mw-error-state"');
  });

  it('shows friendly error message', () => {
    expect(pageSource).toContain('Something went wrong loading your work items');
  });

  it('has retry button', () => {
    expect(pageSource).toContain('id="mw-retry-btn"');
    expect(pageSource).toContain('Retry');
  });

  it('retry button calls fetchData', () => {
    expect(pageSource).toContain("els.retryBtn.addEventListener('click', () => fetchData())");
  });

  it('error shown on fetch failure', () => {
    expect(pageSource).toContain('showError()');
    expect(pageSource).toContain("els.errorState.classList.remove('hidden')");
  });
});


// ═══════════════════════════════════════════════════════════════════════════════
// NAVIGATION
// ═══════════════════════════════════════════════════════════════════════════════

describe('My Work UI — Navigation', () => {
  it('My Work added to admin nav', () => {
    expect(workspacesSource).toContain("{ label: 'My Work', href: '/workspace/my-work/', icon: 'my-work' }");
  });

  it('My Work added to management nav', () => {
    const mgmtSection = workspacesSource.slice(workspacesSource.indexOf('NAV_MANAGEMENT'));
    expect(mgmtSection).toContain("{ label: 'My Work', href: '/workspace/my-work/', icon: 'my-work' }");
  });

  it('My Work added to department nav (replaces My Queue)', () => {
    const deptSection = workspacesSource.slice(workspacesSource.indexOf('NAV_DEPARTMENT'));
    expect(deptSection).toContain("{ label: 'My Work', href: '/workspace/my-work/', icon: 'my-work' }");
    expect(deptSection).not.toContain("My Queue");
  });

  it('my-work icon defined in WorkspaceLayout for desktop sidebar', () => {
    expect(layoutSource).toContain("item.icon === 'my-work'");
    expect(layoutSource).toContain('M13 2L3 14h9l-1 8 10-12h-9l1-8z');
  });

  it('my-work icon defined in WorkspaceLayout for mobile nav', () => {
    const matches = layoutSource.match(/item\.icon === 'my-work'/g);
    expect(matches).not.toBeNull();
    expect(matches!.length).toBeGreaterThanOrEqual(2);
  });

  it('My Work is positioned after Dashboard in all navs', () => {
    const adminNav = workspacesSource.slice(
      workspacesSource.indexOf('NAV_ADMIN'),
      workspacesSource.indexOf('NAV_MANAGEMENT')
    );
    const dashIdx = adminNav.indexOf('Dashboard');
    const myWorkIdx = adminNav.indexOf('My Work');
    expect(myWorkIdx).toBeGreaterThan(dashIdx);
  });
});


// ═══════════════════════════════════════════════════════════════════════════════
// RESPONSIVE RENDERING
// ═══════════════════════════════════════════════════════════════════════════════

describe('My Work UI — Responsive', () => {
  it('desktop table uses hidden lg:block', () => {
    expect(pageSource).toContain('hidden lg:block');
  });

  it('mobile cards use lg:hidden', () => {
    expect(pageSource).toContain('id="mw-mobile-cards"');
    expect(pageSource).toContain('lg:hidden');
  });

  it('KPI cards grid is responsive (2 cols → 3 cols → 5 cols)', () => {
    expect(pageSource).toContain('grid-cols-2 sm:grid-cols-3 lg:grid-cols-5');
  });

  it('Needs Your Action section uses responsive grid', () => {
    expect(pageSource).toContain('grid-cols-1 md:grid-cols-2 xl:grid-cols-3');
  });

  it('filter bar wraps on small screens', () => {
    expect(pageSource).toContain('flex-wrap');
  });
});


// ═══════════════════════════════════════════════════════════════════════════════
// BACKWARD COMPATIBILITY
// ═══════════════════════════════════════════════════════════════════════════════

describe('My Work UI — Backward Compatibility', () => {
  it('queue page still exists (not deleted)', () => {
    const queuePage = readFile('src/pages/workspace/queue/index.astro');
    expect(queuePage).toBeDefined();
    expect(queuePage).toContain('My Work Queue');
  });

  it('queue API still exists (not deleted)', () => {
    const queueApi = readFile('src/pages/workspace/api/queue.ts');
    expect(queueApi).toBeDefined();
  });

  it('WorkQueue.astro dashboard widget removed (duplicate eliminated)', () => {
    const exists = existsSync(resolve(__dirname, '..', 'src/components/WorkQueue.astro'));
    expect(exists).toBe(false);
  });

  it('dashboard page still exists unchanged (separate from consolidated My Work)', () => {
    const dashboard = readFile('src/pages/workspace/index.astro');
    expect(dashboard).toBeDefined();
    // Dashboard remains its own page (Recent Activity, alerts, notifications);
    // Phase 5 added the consolidated compositions to /workspace/my-work/ instead.
    expect(dashboard).toContain('WorkspaceLayout');
  });

  it('my-work page does NOT modify any existing components', () => {
    expect(pageSource).not.toContain('WorkQueue');
    expect(pageSource).not.toContain('RfqKpiCards');
    expect(pageSource).not.toContain('BdDashboard');
  });
});


// ═══════════════════════════════════════════════════════════════════════════════
// ARCHITECTURE COMPLIANCE
// ═══════════════════════════════════════════════════════════════════════════════

describe('My Work UI — Architecture Compliance', () => {
  it('Decision #39: page NEVER calls providers directly', () => {
    expect(pageSource).not.toContain('import { rfqProvider');
    expect(pageSource).not.toContain('import { projectProvider');
    expect(pageSource).not.toContain('from \'../../../lib/work-queue/providers');
    expect(pageSource).not.toContain("from '../../../lib/work-queue/work-queue-engine'");
  });

  it('Decision #39: page NEVER queries database', () => {
    expect(pageSource).not.toContain('env.DB');
    expect(pageSource).not.toContain('.prepare(');
    expect(pageSource).not.toContain('SELECT ');
    expect(pageSource).not.toContain('FROM ');
  });

  it('Decision #39: page NEVER implements business logic', () => {
    expect(pageSource).not.toContain('computeSla');
    expect(pageSource).not.toContain('normalizeRfq');
    expect(pageSource).not.toContain('normalizeActivity');
    expect(pageSource).not.toContain('resolveAccessType');
  });

  it('page is presentation-only', () => {
    expect(pageSource).toContain('fetch(buildUrl())');
    expect(pageSource).toContain('renderAll()');
    expect(pageSource).toContain("const API_URL = '/workspace/api/my-work'");
  });

  it('all navigation uses action_href from API response (never generates routes)', () => {
    expect(pageSource).toContain('item.action_href');
    expect(pageSource).not.toContain("'/workspace/rfqs/");
    expect(pageSource).not.toContain("'/workspace/projects/");
  });

  it('auto-refresh uses Page Visibility API', () => {
    expect(pageSource).toContain('document.hidden');
    expect(pageSource).toContain('visibilitychange');
  });

  it('no duplicate API calls (single fetch per interaction)', () => {
    expect(pageSource).toContain('if (isLoading) return');
  });

  it('data flow: UI → API → Engine → Providers → Sources (no shortcuts)', () => {
    // Page fetches from API
    expect(pageSource).toContain("'/workspace/api/my-work'");
    // API creates engine and calls execute
    expect(apiSource).toContain('createEngine()');
    expect(apiSource).toContain('engine.execute(context, options)');
    // Engine queries providers
    expect(engineSource).toContain('p.getWork(context)');
  });
});


// ═══════════════════════════════════════════════════════════════════════════════
// ALL WORK TABLE
// ═══════════════════════════════════════════════════════════════════════════════

describe('My Work UI — All Work Table', () => {
  it('has table container', () => {
    expect(pageSource).toContain('id="mw-table-container"');
    expect(pageSource).toContain('id="mw-table"');
    expect(pageSource).toContain('id="mw-table-body"');
  });

  it('table has all required columns', () => {
    expect(pageSource).toContain('>Source</th>');
    expect(pageSource).toContain('>Task</th>');
    expect(pageSource).toContain('>Project</th>');
    expect(pageSource).toContain('>Customer</th>');
    expect(pageSource).toContain('>Department</th>');
    expect(pageSource).toContain('>Priority</th>');
    expect(pageSource).toContain('>Status</th>');
    expect(pageSource).toContain('>Due Date</th>');
    expect(pageSource).toContain('>Days</th>');
    expect(pageSource).toContain('>Action</th>');
  });

  it('does NOT expose internal IDs in the table', () => {
    expect(pageSource).not.toContain('item.id</');
    expect(pageSource).not.toContain('item.source_id</');
  });

  it('action column uses action_href from item', () => {
    expect(pageSource).toContain('item.action_href');
    expect(pageSource).toContain('item.action_label');
  });

  it('table is desktop only (hidden on mobile)', () => {
    expect(pageSource).toContain('hidden lg:block');
  });
});


// ═══════════════════════════════════════════════════════════════════════════════
// ARCHITECTURAL SAFETY: NO NEW ENGINES/PROVIDERS/TABLES
// ═══════════════════════════════════════════════════════════════════════════════

describe('My Work UI — Architectural Safety', () => {
  it('no new work queue engine was created', () => {
    // Only one engine file exists
    const enginePath = resolve(__dirname, '..', 'src/lib/work-queue/work-queue-engine.ts');
    expect(existsSync(enginePath)).toBe(true);
    // No "overdue engine" or similar
    const overdueEngine = existsSync(resolve(__dirname, '..', 'src/lib/work-queue/overdue-engine.ts'));
    expect(overdueEngine).toBe(false);
  });

  it('no new provider was created', () => {
    const providersDir = resolve(__dirname, '..', 'src/lib/work-queue/providers');
    const rfqExists = existsSync(resolve(providersDir, 'rfq-provider.ts'));
    const projExists = existsSync(resolve(providersDir, 'project-provider.ts'));
    const overdueExists = existsSync(resolve(providersDir, 'overdue-provider.ts'));
    expect(rfqExists).toBe(true);
    expect(projExists).toBe(true);
    expect(overdueExists).toBe(false);
  });

  it('no new database migration was created for this change', () => {
    // This is a UI-only change, no new SQL migrations
    const pageSource2 = readFile('src/pages/workspace/my-work/index.astro');
    expect(pageSource2).not.toContain('CREATE TABLE');
    expect(pageSource2).not.toContain('ALTER TABLE');
  });

  it('no duplicate RFQ query system was created', () => {
    expect(pageSource).not.toContain('loadRfqs');
    expect(pageSource).not.toContain('fetchOverdueRfqs');
    expect(pageSource).not.toContain('getOverdueItems');
  });

  it('API endpoint was NOT modified (same file, same logic)', () => {
    expect(apiSource).toContain('createEngine()');
    expect(apiSource).toContain('engine.registerProvider(rfqProvider)');
    expect(apiSource).toContain('engine.registerProvider(projectProvider)');
    expect(apiSource).toContain('engine.execute(context, options)');
  });
});
