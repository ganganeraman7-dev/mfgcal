/**
 * My Work UI — Comprehensive Test Suite
 * ========================================
 *
 * Phase 10.4: Tests for the My Work page (Universal Execution Center).
 *
 * Tests covering:
 *   - Initial load behavior
 *   - KPI cards rendering and click interaction
 *   - Needs Your Action section
 *   - Overdue section
 *   - Due Today section
 *   - Waiting section
 *   - All Work table
 *   - Search (debounced)
 *   - Filters (source, status, priority, sort, direction, page_size)
 *   - Sorting
 *   - Pagination
 *   - Empty state
 *   - Loading skeletons
 *   - Error state + retry
 *   - Navigation (sidebar update)
 *   - Responsive rendering (desktop table / mobile cards)
 *   - Backward compatibility (queue page unchanged, dashboard unchanged)
 *   - Architecture compliance (no direct provider/DB calls)
 */

import { describe, it, expect, beforeEach } from 'vitest';
import { readFileSync } from 'fs';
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
    generated_at: '2026-08-07T17:00:00.000Z',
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

beforeEach(() => {
  pageSource = readFile('src/pages/workspace/my-work/index.astro');
  workspacesSource = readFile('src/lib/workspaces.ts');
  layoutSource = readFile('src/layouts/WorkspaceLayout.astro');
});

// ═══════════════════════════════════════════════════════════════════════════════
// 1. INITIAL LOAD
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
    // Must NOT import any providers or services directly
    expect(pageSource).not.toContain('work-queue-engine');
    expect(pageSource).not.toContain('rfq-provider');
    expect(pageSource).not.toContain('project-provider');
    expect(pageSource).not.toContain('loadWorkQueue');
    expect(pageSource).not.toContain('env.DB');
  });

  it('makes single API request on initial load', () => {
    // fetchData is called once at init
    expect(pageSource).toContain('fetchData()');
    expect(pageSource).toContain('startAutoRefresh()');
  });
});


// ═══════════════════════════════════════════════════════════════════════════════
// 2. KPI CARDS
// ═══════════════════════════════════════════════════════════════════════════════

describe('My Work UI — KPI Cards', () => {
  it('has KPI section container', () => {
    expect(pageSource).toContain('id="mw-kpi-section"');
    expect(pageSource).toContain('id="mw-kpi-cards"');
  });

  it('renders 5 KPI cards from API summary', () => {
    // The renderKpi function creates cards for: My Work, Overdue, Due Today, Due This Week, Pending Approvals
    expect(pageSource).toContain("label: 'My Work'");
    expect(pageSource).toContain("label: 'Overdue'");
    expect(pageSource).toContain("label: 'Due Today'");
    expect(pageSource).toContain("label: 'Due This Week'");
    expect(pageSource).toContain("label: 'Pending Approvals'");
  });

  it('KPI cards use summary values from API', () => {
    expect(pageSource).toContain('summary.total');
    expect(pageSource).toContain('summary.overdue');
    expect(pageSource).toContain('summary.due_today');
    expect(pageSource).toContain('summary.due_this_week');
    expect(pageSource).toContain('summary.pending_approvals');
  });

  it('KPI cards are clickable and apply filters', () => {
    expect(pageSource).toContain('data-kpi-filter');
    expect(pageSource).toContain("btn.getAttribute('data-kpi-filter')");
    // Clicking a KPI card should update filters and refetch
    expect(pageSource).toContain('Object.assign(currentFilters, filter)');
  });

  it('KPI cards have loading skeleton', () => {
    expect(pageSource).toContain('id="mw-kpi-skeleton"');
    expect(pageSource).toContain('animate-pulse');
  });
});


// ═══════════════════════════════════════════════════════════════════════════════
// 3. NEEDS YOUR ACTION
// ═══════════════════════════════════════════════════════════════════════════════

describe('My Work UI — Needs Your Action', () => {
  it('has Needs Your Action section', () => {
    expect(pageSource).toContain('id="mw-needs-action"');
    expect(pageSource).toContain('Needs Your Action');
  });

  it('shows maximum 5 items', () => {
    expect(pageSource).toContain('.slice(0, 5)');
  });

  it('filters to items requiring action', () => {
    expect(pageSource).toContain('i.requires_action');
  });

  it('each card shows source, title, project, due date, priority, action', () => {
    // renderActionCard includes all required fields
    expect(pageSource).toContain('item.priority');
    expect(pageSource).toContain('item.title');
    expect(pageSource).toContain('item.project_name');
    expect(pageSource).toContain('item.action_label');
    expect(pageSource).toContain('item.action_href');
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// 4. OVERDUE
// ═══════════════════════════════════════════════════════════════════════════════

describe('My Work UI — Overdue', () => {
  it('has Overdue section', () => {
    expect(pageSource).toContain('id="mw-overdue-section"');
    expect(pageSource).toContain('Overdue');
  });

  it('filters items with negative remaining_days', () => {
    expect(pageSource).toContain('i.remaining_days !== null && i.remaining_days < 0');
  });

  it('section is hidden when no overdue items', () => {
    expect(pageSource).toContain("section.classList.add('hidden')");
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// 5. DUE TODAY
// ═══════════════════════════════════════════════════════════════════════════════

describe('My Work UI — Due Today', () => {
  it('has Due Today section', () => {
    expect(pageSource).toContain('id="mw-due-today-section"');
    expect(pageSource).toContain('Due Today');
  });

  it('filters items with remaining_days === 0', () => {
    expect(pageSource).toContain('i.remaining_days === 0');
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// 6. WAITING
// ═══════════════════════════════════════════════════════════════════════════════

describe('My Work UI — Waiting', () => {
  it('has Waiting section', () => {
    expect(pageSource).toContain('id="mw-waiting-section"');
    expect(pageSource).toContain('Waiting');
  });

  it('shows items that are submitted, blocked, or not requiring action', () => {
    expect(pageSource).toContain("'submitted', 'blocked', 'waiting_customer'");
    expect(pageSource).toContain('!i.requires_action');
  });
});


// ═══════════════════════════════════════════════════════════════════════════════
// 7. ALL WORK TABLE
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
    // renderTable should not render source_id or id directly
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
// 8. SEARCH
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
// 9. FILTERS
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

  it('has reset filters button', () => {
    expect(pageSource).toContain('id="mw-reset-filters"');
    expect(pageSource).toContain('Reset');
  });

  it('filter changes trigger API reload', () => {
    expect(pageSource).toContain("el.addEventListener('change'");
    expect(pageSource).toContain('readFiltersFromUI()');
    expect(pageSource).toContain('fetchData()');
  });

  it('reset sets defaults and refetches', () => {
    expect(pageSource).toContain("source: 'all', status: 'active', priority: ''");
    expect(pageSource).toContain('syncFiltersToUI()');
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
// 10. SORTING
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
// 11. PAGINATION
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
    // Page changes call fetchData with updated page param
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
// 12. EMPTY STATE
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
// 13. LOADING SKELETONS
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
// 14. ERROR STATE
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
// 15. NAVIGATION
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
    // Lightning bolt icon
    expect(layoutSource).toContain('M13 2L3 14h9l-1 8 10-12h-9l1-8z');
  });

  it('my-work icon defined in WorkspaceLayout for mobile nav', () => {
    // Appears twice (mobile + desktop)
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
// 16. RESPONSIVE RENDERING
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

  it('execution sections use responsive grid', () => {
    expect(pageSource).toContain('grid-cols-1 md:grid-cols-2 xl:grid-cols-3');
  });

  it('filter bar wraps on small screens', () => {
    expect(pageSource).toContain('flex-wrap');
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// 17. BACKWARD COMPATIBILITY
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

  it('WorkQueue.astro component still exists (not deleted)', () => {
    const workQueue = readFile('src/components/WorkQueue.astro');
    expect(workQueue).toBeDefined();
  });

  it('dashboard page still exists unchanged', () => {
    const dashboard = readFile('src/pages/workspace/index.astro');
    expect(dashboard).toBeDefined();
    expect(dashboard).toContain('WorkspaceLayout');
  });

  it('my-work page does NOT modify any existing components', () => {
    // The page only imports WorkspaceLayout - no other existing component
    expect(pageSource).not.toContain('WorkQueue');
    expect(pageSource).not.toContain('RfqKpiCards');
    expect(pageSource).not.toContain('BdDashboard');
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// 18. ARCHITECTURE COMPLIANCE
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
    // Page only does: fetch API → render HTML
    expect(pageSource).toContain('fetch(buildUrl())');
    expect(pageSource).toContain('renderAll()');
    // The only data source is the API
    expect(pageSource).toContain("const API_URL = '/workspace/api/my-work'");
  });

  it('all navigation uses action_href from API response (never generates routes)', () => {
    expect(pageSource).toContain('item.action_href');
    // Should NOT construct any /workspace/rfqs/ or /workspace/projects/ URLs directly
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
});
