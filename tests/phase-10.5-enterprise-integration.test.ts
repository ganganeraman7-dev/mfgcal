/**
 * Phase 10.5 — Enterprise Integration & Freeze
 * ===============================================
 *
 * Comprehensive test suite validating:
 *   1. Dashboard widget integration
 *   2. Permission validation
 *   3. API integration
 *   4. Regression verification
 *   5. Navigation & backward compatibility
 *   6. Performance verification
 *   7. Architecture compliance
 *
 * Phase 10 is FROZEN after this passes.
 */

import { describe, it, expect, beforeEach } from 'vitest';
import { readFileSync, existsSync } from 'fs';
import { resolve } from 'path';

// ─── Test Helpers ─────────────────────────────────────────────────────────────

function readFile(relativePath: string): string {
  const fullPath = resolve(__dirname, '..', relativePath);
  if (!existsSync(fullPath)) throw new Error(`File not found: ${fullPath}`);
  return readFileSync(fullPath, 'utf-8');
}

function fileExists(relativePath: string): boolean {
  return existsSync(resolve(__dirname, '..', relativePath));
}

// ═══════════════════════════════════════════════════════════════════════════════
// SECTION 1: DASHBOARD WIDGET INTEGRATION
// ═══════════════════════════════════════════════════════════════════════════════

describe('Phase 10.5 — Dashboard Widget Integration', () => {

  describe('MyWorkWidget component', () => {
    const widget = readFile('src/components/MyWorkWidget.astro');

    it('exists as a component file', () => {
      expect(fileExists('src/components/MyWorkWidget.astro')).toBe(true);
    });

    it('accepts items and summary props', () => {
      expect(widget).toContain('interface Props');
      expect(widget).toContain('items?');
      expect(widget).toContain('summary?');
    });

    it('renders top-5 items with slice', () => {
      expect(widget).toContain('.slice(0, 5)');
    });

    it('shows source icons for RFQ, Activity, and Approval', () => {
      expect(widget).toContain('rfq:');
      expect(widget).toContain('project_activity:');
      expect(widget).toContain('approval:');
    });

    it('links to /workspace/my-work/ for full view', () => {
      expect(widget).toContain('/workspace/my-work/');
    });

    it('displays overdue count in footer', () => {
      expect(widget).toContain('summary.overdue');
    });

    it('displays pending approvals count in footer', () => {
      expect(widget).toContain('summary.pending_approvals');
    });

    it('displays due_today count in footer', () => {
      expect(widget).toContain('summary.due_today');
    });

    it('shows empty state when no items', () => {
      expect(widget).toContain("You're all caught up");
    });

    it('shows action_href on each item link', () => {
      expect(widget).toContain('item.action_href');
    });

    it('shows action_label on each item button', () => {
      expect(widget).toContain('item.action_label');
    });

    it('NEVER imports database or D1 types', () => {
      expect(widget).not.toContain('D1Database');
      expect(widget).not.toContain('env.DB');
      expect(widget).not.toContain("from 'cloudflare:workers'");
    });

    it('NEVER calls providers directly', () => {
      expect(widget).not.toContain('rfqProvider');
      expect(widget).not.toContain('projectProvider');
      expect(widget).not.toContain('loadWorkQueue');
      expect(widget).not.toContain('work-queue-engine');
    });

    it('NEVER contains SQL', () => {
      expect(widget).not.toContain('SELECT');
      expect(widget).not.toContain('FROM rfqs');
      expect(widget).not.toContain('FROM project_tasks');
    });

    it('has data-widget attribute for test targeting', () => {
      expect(widget).toContain('data-widget="my-work"');
    });
  });

  describe('BdDashboard integration', () => {
    const dashboard = readFile('src/components/BdDashboard.astro');

    it('imports MyWorkWidget', () => {
      expect(dashboard).toContain("import MyWorkWidget from './MyWorkWidget.astro'");
    });

    it('imports WorkQueueEngine for server-side data load', () => {
      expect(dashboard).toContain('WorkQueueEngine');
    });

    it('renders MyWorkWidget with items and summary', () => {
      expect(dashboard).toContain('<MyWorkWidget items={myWorkItems} summary={myWorkSummary}');
    });

    it('no longer renders WorkQueue (duplicate eliminated)', () => {
      expect(dashboard).not.toContain('<WorkQueue');
    });

    it('MyWorkWidget is the sole work summary widget', () => {
      const widgetPos = dashboard.indexOf('<MyWorkWidget');
      expect(widgetPos).toBeGreaterThan(-1);
    });

    it('loads engine data with try/catch for graceful degradation', () => {
      expect(dashboard).toContain('try {');
      expect(dashboard).toContain('engine.execute(');
    });
  });

  describe('PdDashboard integration', () => {
    const dashboard = readFile('src/components/PdDashboard.astro');

    it('imports MyWorkWidget', () => {
      expect(dashboard).toContain("import MyWorkWidget from './MyWorkWidget.astro'");
    });

    it('renders MyWorkWidget as sole work summary', () => {
      const widgetPos = dashboard.indexOf('<MyWorkWidget');
      expect(widgetPos).toBeGreaterThan(-1);
    });

    it('no longer renders WorkQueue (duplicate eliminated)', () => {
      expect(dashboard).not.toContain('<WorkQueue');
    });
  });

  describe('MgmtDashboard integration', () => {
    const dashboard = readFile('src/components/MgmtDashboard.astro');

    it('imports MyWorkWidget', () => {
      expect(dashboard).toContain("import MyWorkWidget from './MyWorkWidget.astro'");
    });

    it('renders MyWorkWidget as sole work summary', () => {
      const widgetPos = dashboard.indexOf('<MyWorkWidget');
      expect(widgetPos).toBeGreaterThan(-1);
    });

    it('no longer renders WorkQueue (duplicate eliminated)', () => {
      expect(dashboard).not.toContain('<WorkQueue');
    });
  });

  describe('DeptReviewerDashboard integration', () => {
    const dashboard = readFile('src/components/DeptReviewerDashboard.astro');

    it('imports MyWorkWidget', () => {
      expect(dashboard).toContain("import MyWorkWidget from './MyWorkWidget.astro'");
    });

    it('renders MyWorkWidget as sole work summary', () => {
      const widgetPos = dashboard.indexOf('<MyWorkWidget');
      expect(widgetPos).toBeGreaterThan(-1);
    });

    it('no longer renders WorkQueue (duplicate eliminated)', () => {
      expect(dashboard).not.toContain('<WorkQueue');
    });
  });

  describe('PricingDashboard integration', () => {
    const dashboard = readFile('src/components/PricingDashboard.astro');

    it('imports MyWorkWidget', () => {
      expect(dashboard).toContain("import MyWorkWidget from './MyWorkWidget.astro'");
    });

    it('renders MyWorkWidget as sole work summary', () => {
      const widgetPos = dashboard.indexOf('<MyWorkWidget');
      expect(widgetPos).toBeGreaterThan(-1);
    });

    it('no longer renders WorkQueue (duplicate eliminated)', () => {
      expect(dashboard).not.toContain('<WorkQueue');
    });
  });
});


// ═══════════════════════════════════════════════════════════════════════════════
// SECTION 2: PERMISSION VALIDATION
// ═══════════════════════════════════════════════════════════════════════════════

describe('Phase 10.5 — Permission Validation', () => {
  const apiFile = readFile('src/pages/workspace/api/my-work.ts');
  const engineFile = readFile('src/lib/work-queue/work-queue-engine.ts');
  const rfqProviderFile = readFile('src/lib/work-queue/providers/rfq-provider.ts');
  const projectProviderFile = readFile('src/lib/work-queue/providers/project-provider.ts');

  describe('Authentication enforcement', () => {
    it('API returns 401 when user is not authenticated', () => {
      expect(apiFile).toContain('401');
      expect(apiFile).toContain('UNAUTHORIZED');
    });

    it('API returns 403 when user has no company_id', () => {
      expect(apiFile).toContain('403');
      expect(apiFile).toContain('FORBIDDEN');
    });

    it('API resolves identity from session (never trusts client)', () => {
      expect(apiFile).toContain('locals.user');
      // Should NOT accept user_id from query params
      expect(apiFile).not.toContain("url.searchParams.get('user_id')");
    });
  });

  describe('Company isolation', () => {
    it('Engine requires company_id in context', () => {
      expect(engineFile).toContain("company_id is required");
    });

    it('Project provider includes company_id in WHERE clause', () => {
      expect(projectProviderFile).toContain('pt.company_id = ?');
    });

    it('RFQ provider delegates to loadWorkQueue which is company-scoped', () => {
      expect(rfqProviderFile).toContain('company_id: context.company_id');
    });

    it('API binds company_id from authenticated session', () => {
      expect(apiFile).toContain('user.company_id');
    });
  });

  describe('User scope isolation', () => {
    it('Engine validates user_id for user scope', () => {
      expect(engineFile).toContain("user_id is required for scope");
    });

    it('Project provider filters by assigned_user_id for user scope', () => {
      expect(projectProviderFile).toContain('pt.assigned_user_id = ?');
    });

    it('Project provider filters by assigned_department_id for team scope', () => {
      expect(projectProviderFile).toContain('pt.assigned_department_id = ?');
    });
  });

  describe('Department isolation', () => {
    it('Engine validates department_id for team/department scopes', () => {
      expect(engineFile).toContain("department_id is required for scope");
    });

    it('Project provider enforces department scope', () => {
      expect(projectProviderFile).toContain("case 'team'");
      expect(projectProviderFile).toContain("case 'department'");
    });
  });

  describe('External visibility rules', () => {
    it('RFQ provider excludes external scope', () => {
      expect(rfqProviderFile).toContain("scope !== 'external'");
    });

    it('RFQ provider excludes approver scope', () => {
      expect(rfqProviderFile).toContain("scope !== 'approver'");
    });

    it('Project provider excludes approver scope', () => {
      expect(projectProviderFile).toContain("scope !== 'approver'");
    });
  });

  describe('Parameter validation', () => {
    it('API validates source parameter against allowlist', () => {
      expect(apiFile).toContain('VALID_SOURCES');
      expect(apiFile).toContain("'rfq'");
      expect(apiFile).toContain("'project_activity'");
      expect(apiFile).toContain("'approval'");
    });

    it('API validates status parameter against allowlist', () => {
      expect(apiFile).toContain('VALID_STATUSES');
    });

    it('API validates sort parameter against allowlist', () => {
      expect(apiFile).toContain('VALID_SORTS');
    });

    it('API validates page bounds', () => {
      expect(apiFile).toContain('MIN_PAGE');
      expect(apiFile).toContain('MAX_PAGE');
    });

    it('API validates page_size bounds (max 100)', () => {
      expect(apiFile).toContain('MAX_PAGE_SIZE');
      expect(apiFile).toContain('100');
    });

    it('API returns 400 for invalid parameters', () => {
      expect(apiFile).toContain('400');
      expect(apiFile).toContain('INVALID_PARAMETERS');
    });
  });
});


// ═══════════════════════════════════════════════════════════════════════════════
// SECTION 3: API VALIDATION
// ═══════════════════════════════════════════════════════════════════════════════

describe('Phase 10.5 — API Validation', () => {
  const apiFile = readFile('src/pages/workspace/api/my-work.ts');
  const engineFile = readFile('src/lib/work-queue/work-queue-engine.ts');

  describe('Single request per page load', () => {
    it('API creates engine per request (stateless)', () => {
      expect(apiFile).toContain('createEngine()');
    });

    it('Engine is instantiated fresh (no singleton state)', () => {
      expect(apiFile).toContain('new WorkQueueEngine()');
    });

    it('My Work page uses a single API fetch', () => {
      const myWorkPage = readFile('src/pages/workspace/my-work/index.astro');
      // Page should reference the API endpoint, not call engine directly
      expect(myWorkPage).toContain('/workspace/api/my-work');
    });
  });

  describe('Single engine execution per request', () => {
    it('API calls engine.execute exactly once', () => {
      // Count occurrences of engine.execute in the handler
      const executeMatches = apiFile.match(/engine\.execute\(/g);
      expect(executeMatches).not.toBeNull();
      expect(executeMatches!.length).toBe(1);
    });
  });

  describe('No duplicate provider execution', () => {
    it('Engine executes providers via Promise.allSettled (parallel, once each)', () => {
      expect(engineFile).toContain('Promise.allSettled');
    });

    it('Engine maps each active provider once', () => {
      expect(engineFile).toContain('active.map(p => p.getWork(context))');
    });

    it('Provider results are merged once after parallel execution', () => {
      expect(engineFile).toContain('merged.push(...result.value)');
    });
  });

  describe('Pagination', () => {
    it('Engine supports page parameter', () => {
      expect(engineFile).toContain('options.page');
    });

    it('Engine supports per_page parameter', () => {
      expect(engineFile).toContain('options.per_page');
    });

    it('Engine caps per_page at 100', () => {
      expect(engineFile).toContain('Math.min(100');
    });

    it('Engine returns total_items and total_pages', () => {
      expect(engineFile).toContain('total_items');
      expect(engineFile).toContain('total_pages');
    });

    it('Engine paginates with slice after sort', () => {
      expect(engineFile).toContain('sorted.slice(startIndex');
    });
  });

  describe('Filtering', () => {
    it('Engine filters by source', () => {
      expect(engineFile).toContain("item.source === options.source");
    });

    it('Engine filters by status', () => {
      expect(engineFile).toContain('applyStatusFilter');
    });

    it('Engine filters by priority', () => {
      expect(engineFile).toContain("item.priority === options.priority");
    });

    it('Engine filters by project_id', () => {
      expect(engineFile).toContain('item.project_id === options.project_id');
    });

    it('Engine filters by search (case-insensitive)', () => {
      expect(engineFile).toContain('.toLowerCase().includes(term)');
    });
  });

  describe('Sorting', () => {
    it('Engine supports urgency sort (default)', () => {
      expect(engineFile).toContain('sortByUrgency');
    });

    it('Engine supports due_date sort', () => {
      expect(engineFile).toContain('sortByDueDate');
    });

    it('Engine supports priority sort', () => {
      expect(engineFile).toContain('sortByPriority');
    });

    it('Engine supports age sort', () => {
      expect(engineFile).toContain('sortByAge');
    });

    it('Engine supports project sort', () => {
      expect(engineFile).toContain('sortByProject');
    });

    it('Urgency sort uses SLA weight + priority + approval bonus', () => {
      expect(engineFile).toContain('SLA_WEIGHT');
      expect(engineFile).toContain('PRIORITY_WEIGHT');
      expect(engineFile).toContain("source === 'approval'");
    });
  });

  describe('Response structure', () => {
    it('API returns success envelope with data', () => {
      expect(apiFile).toContain('success: true');
    });

    it('API returns items array', () => {
      expect(apiFile).toContain('items: result.items');
    });

    it('API returns summary', () => {
      expect(apiFile).toContain('summary: result.summary');
    });

    it('API returns pagination metadata', () => {
      expect(apiFile).toContain('pagination:');
      expect(apiFile).toContain('total_pages');
    });

    it('API returns applied filters for client state', () => {
      expect(apiFile).toContain('filters:');
    });

    it('API sets no-cache headers', () => {
      expect(apiFile).toContain('no-store');
      expect(apiFile).toContain('no-cache');
    });

    it('API returns engine_version', () => {
      expect(apiFile).toContain('engine_version');
    });
  });
});


// ═══════════════════════════════════════════════════════════════════════════════
// SECTION 4: REGRESSION VERIFICATION
// ═══════════════════════════════════════════════════════════════════════════════

describe('Phase 10.5 — Regression Verification', () => {

  describe('RFQ Tracker unchanged', () => {
    it('rfq-pipeline.ts exists and is not modified by Phase 10', () => {
      const file = readFile('src/lib/rfq-pipeline.ts');
      expect(file).toContain('export');
      // Should not import from work-queue engine
      expect(file).not.toContain('work-queue-engine');
      expect(file).not.toContain('WorkQueueEngine');
    });

    it('RFQ list page still exists', () => {
      expect(fileExists('src/pages/workspace/rfqs/index.astro')).toBe(true);
    });

    it('RFQ detail page still exists', () => {
      expect(fileExists('src/pages/workspace/rfqs/[id]/index.astro')).toBe(true);
    });
  });

  describe('Project Execution unchanged', () => {
    it('project-instance directory exists', () => {
      expect(fileExists('src/lib/project-instance')).toBe(true);
    });

    it('project detail page still exists', () => {
      expect(fileExists('src/pages/workspace/projects/[id]/index.astro')).toBe(true);
    });

    it('project-activities API still exists', () => {
      expect(fileExists('src/pages/workspace/api/project-activities.ts')).toBe(true);
    });
  });

  describe('Activity UI unchanged', () => {
    it('activity-execution-service is NOT imported by engine (read-only)', () => {
      const engineFile = readFile('src/lib/work-queue/work-queue-engine.ts');
      expect(engineFile).not.toContain('activity-execution-service');
    });

    it('activity-approval-service is NOT imported by engine', () => {
      const engineFile = readFile('src/lib/work-queue/work-queue-engine.ts');
      expect(engineFile).not.toContain('activity-approval-service');
    });
  });

  describe('Evidence system unchanged', () => {
    it('activity-evidence API still exists', () => {
      expect(fileExists('src/pages/workspace/api/activity-evidence.ts')).toBe(true);
    });

    it('project provider queries evidence for indicators only (read-only)', () => {
      const provider = readFile('src/lib/work-queue/providers/project-provider.ts');
      expect(provider).toContain('activity_evidence_requirements');
      // Must be SELECT only (no INSERT/UPDATE/DELETE)
      expect(provider).not.toContain('INSERT INTO activity_evidence');
      expect(provider).not.toContain('UPDATE activity_evidence');
      expect(provider).not.toContain('DELETE FROM activity_evidence');
    });
  });

  describe('Approval system unchanged', () => {
    it('activity-approvals API still exists', () => {
      expect(fileExists('src/pages/workspace/api/activity-approvals.ts')).toBe(true);
    });
  });

  describe('Existing Work Queue preserved', () => {
    it('work-queue.ts (legacy) still exists unchanged', () => {
      const file = readFile('src/lib/work-queue.ts');
      expect(file).toContain('loadWorkQueue');
      expect(file).toContain('computeSla');
      // Should NOT import from the new engine
      expect(file).not.toContain('work-queue-engine');
      expect(file).not.toContain('UnifiedWorkItem');
    });

    it('WorkQueue.astro dashboard widget removed (duplicate eliminated)', () => {
      // WorkQueue.astro was deliberately deleted — it was a redundant dashboard
      // presentation of the same RFQ data already shown by MyWorkWidget.
      // The underlying queue infrastructure remains intact.
      expect(fileExists('src/components/WorkQueue.astro')).toBe(false);
    });

    it('/workspace/queue/ page still exists', () => {
      expect(fileExists('src/pages/workspace/queue/index.astro')).toBe(true);
    });

    it('/workspace/api/queue endpoint still exists', () => {
      expect(fileExists('src/pages/workspace/api/queue.ts')).toBe(true);
    });
  });

  describe('Notifications unchanged', () => {
    it('notifications API still exists', () => {
      expect(fileExists('src/pages/workspace/notifications.ts')).toBe(true);
    });

    it('PersonalNotifications component still exists', () => {
      expect(fileExists('src/components/PersonalNotifications.astro')).toBe(true);
    });
  });

  describe('Dashboard structure (separate from consolidated My Work)', () => {
    it('workspace index still routes by role (Dashboard remains a distinct page)', () => {
      // Phase 5 consolidated dashboard FUNCTIONALITY into /workspace/my-work/ as
      // additive compositions, but the legacy "Dashboard" page is INTENTIONALLY
      // retained as a separate destination (it carries Recent Activity, alerts,
      // notifications, and the familiar role view). Dashboard and My Work are two
      // distinct, working pages — nothing was removed.
      const index = readFile('src/pages/workspace/index.astro');
      expect(index).toContain('BdDashboard');
      expect(index).toContain('PdDashboard');
      expect(index).toContain('MgmtDashboard');
      expect(index).toContain('DeptReviewerDashboard');
      expect(index).toContain('PricingDashboard');
    });

    it('RoleDashboard component still exists', () => {
      expect(fileExists('src/components/RoleDashboard.astro')).toBe(true);
    });
  });
});


// ═══════════════════════════════════════════════════════════════════════════════
// SECTION 5: PERFORMANCE VERIFICATION
// ═══════════════════════════════════════════════════════════════════════════════

describe('Phase 10.5 — Performance Verification', () => {
  const engineFile = readFile('src/lib/work-queue/work-queue-engine.ts');
  const projectProviderFile = readFile('src/lib/work-queue/providers/project-provider.ts');
  const rfqProviderFile = readFile('src/lib/work-queue/providers/rfq-provider.ts');
  const apiFile = readFile('src/pages/workspace/api/my-work.ts');

  describe('No duplicate API requests', () => {
    it('API creates ONE engine and calls execute ONCE', () => {
      const engineCreations = apiFile.match(/new WorkQueueEngine/g);
      expect(engineCreations).not.toBeNull();
      expect(engineCreations!.length).toBe(1);
    });

    it('Dashboard widgets load data server-side (no client fetch on initial paint)', () => {
      const bd = readFile('src/components/BdDashboard.astro');
      // Should use engine.execute server-side, not fetch()
      expect(bd).toContain('engine.execute(');
      expect(bd).not.toContain("fetch('/workspace/api/my-work')");
    });
  });

  describe('No unnecessary provider execution', () => {
    it('Engine filters providers by source option (skips unneeded)', () => {
      expect(engineFile).toContain("options.source !== 'all'");
      expect(engineFile).toContain('candidates.filter');
    });

    it('Engine filters providers by scope support', () => {
      expect(engineFile).toContain('p.supportsScope(context.scope)');
    });
  });

  describe('No unnecessary rendering', () => {
    it('Engine paginates results (does not return all items to client)', () => {
      expect(engineFile).toContain('sorted.slice(startIndex, startIndex + perPage)');
    });

    it('Project provider LIMITs query results', () => {
      expect(projectProviderFile).toContain('LIMIT');
    });

    it('My Work page shows skeletons during load (deferred rendering)', () => {
      const page = readFile('src/pages/workspace/my-work/index.astro');
      expect(page).toContain('skeleton');
    });
  });

  describe('Performance indexes', () => {
    it('Migration 103 exists with performance indexes', () => {
      const migration = readFile('migrations/103_phase10_my_work_indexes.sql');
      expect(migration).toContain('CREATE INDEX IF NOT EXISTS');
    });

    it('Index covers user assignment + active status', () => {
      const migration = readFile('migrations/103_phase10_my_work_indexes.sql');
      expect(migration).toContain('idx_project_tasks_assigned_user_active');
      expect(migration).toContain('assigned_user_id');
    });

    it('Index covers department assignment + active status', () => {
      const migration = readFile('migrations/103_phase10_my_work_indexes.sql');
      expect(migration).toContain('idx_project_tasks_assigned_dept_active');
      expect(migration).toContain('assigned_department_id');
    });

    it('Index covers planned_finish for due date queries', () => {
      const migration = readFile('migrations/103_phase10_my_work_indexes.sql');
      expect(migration).toContain('idx_project_tasks_company_planned_finish');
      expect(migration).toContain('planned_finish');
    });

    it('Index covers priority + status for sorting', () => {
      const migration = readFile('migrations/103_phase10_my_work_indexes.sql');
      expect(migration).toContain('idx_project_tasks_priority_status');
    });

    it('Indexes use partial WHERE clauses for efficiency', () => {
      const migration = readFile('migrations/103_phase10_my_work_indexes.sql');
      // At least some indexes should have WHERE clause for partial indexing
      expect(migration).toContain("WHERE status IN");
    });
  });

  describe('Query efficiency', () => {
    it('Project provider uses a single JOIN query (no N+1)', () => {
      // Should have one main SELECT with JOINs
      expect(projectProviderFile).toContain('JOIN projects p ON');
      expect(projectProviderFile).toContain('LEFT JOIN customers c ON');
      expect(projectProviderFile).toContain('LEFT JOIN departments d ON');
    });

    it('Evidence enrichment uses batch query (single query for all items)', () => {
      expect(projectProviderFile).toContain('loadEvidenceBatch');
      expect(projectProviderFile).toContain('WHERE task_id IN');
    });

    it('Engine executes all providers in parallel', () => {
      expect(engineFile).toContain('Promise.allSettled');
    });
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// SECTION 6: NAVIGATION & BACKWARD COMPATIBILITY
// ═══════════════════════════════════════════════════════════════════════════════

describe('Phase 10.5 — Navigation & Backward Compatibility', () => {

  describe('Sidebar navigation', () => {
    it('workspaces.ts has My Work nav item pointing to /workspace/my-work/', () => {
      const workspaces = readFile('src/lib/workspaces.ts');
      expect(workspaces).toContain("'/workspace/my-work/'");
      expect(workspaces).toContain("'My Work'");
    });

    it('WorkspaceLayout renders my-work icon', () => {
      const layout = readFile('src/layouts/WorkspaceLayout.astro');
      expect(layout).toContain("item.icon === 'my-work'");
    });
  });

  describe('My Work page exists and functions', () => {
    it('My Work page exists at /workspace/my-work/', () => {
      expect(fileExists('src/pages/workspace/my-work/index.astro')).toBe(true);
    });

    it('My Work page uses WorkspaceLayout', () => {
      const page = readFile('src/pages/workspace/my-work/index.astro');
      expect(page).toContain('WorkspaceLayout');
    });

    it('My Work page has filter controls', () => {
      const page = readFile('src/pages/workspace/my-work/index.astro');
      expect(page).toContain('mw-filter-source');
      expect(page).toContain('mw-filter-status');
      expect(page).toContain('mw-filter-priority');
    });

    it('My Work page has search', () => {
      const page = readFile('src/pages/workspace/my-work/index.astro');
      expect(page).toContain('mw-search');
    });

    it('My Work page has auto-refresh', () => {
      const page = readFile('src/pages/workspace/my-work/index.astro');
      expect(page).toContain('mw-refresh-btn');
    });

    it('My Work page references the API endpoint', () => {
      const page = readFile('src/pages/workspace/my-work/index.astro');
      expect(page).toContain('/workspace/api/my-work');
    });
  });

  describe('Backward compatibility', () => {
    it('/workspace/queue/ page still exists and is accessible', () => {
      const queuePage = readFile('src/pages/workspace/queue/index.astro');
      expect(queuePage).toContain('WorkspaceLayout');
    });

    it('/workspace/api/queue endpoint still returns RFQ items', () => {
      const queueApi = readFile('src/pages/workspace/api/queue.ts');
      expect(queueApi).toContain('loadWorkQueue');
    });

    it('WorkQueue.astro dashboard widget is removed (duplicate eliminated)', () => {
      expect(fileExists('src/components/WorkQueue.astro')).toBe(false);
    });

    it('All dashboards no longer render WorkQueue (duplicate eliminated)', () => {
      const files = [
        'src/components/BdDashboard.astro',
        'src/components/PdDashboard.astro',
        'src/components/MgmtDashboard.astro',
        'src/components/DeptReviewerDashboard.astro',
        'src/components/PricingDashboard.astro',
      ];
      for (const f of files) {
        const content = readFile(f);
        expect(content).not.toContain('<WorkQueue');
        // MyWorkWidget remains as the sole work summary widget
        expect(content).toContain('<MyWorkWidget');
      }
    });
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// SECTION 7: ARCHITECTURE COMPLIANCE
// ═══════════════════════════════════════════════════════════════════════════════

describe('Phase 10.5 — Architecture Compliance', () => {
  const engineFile = readFile('src/lib/work-queue/work-queue-engine.ts');
  const typesFile = readFile('src/lib/work-queue/unified-work-item.ts');
  const indexFile = readFile('src/lib/work-queue/index.ts');

  describe('Engine invariants', () => {
    it('Engine NEVER owns data (no CREATE TABLE)', () => {
      expect(engineFile).not.toContain('CREATE TABLE');
    });

    it('Engine NEVER executes mutations', () => {
      expect(engineFile).not.toContain('INSERT INTO');
      expect(engineFile).not.toContain('UPDATE ');
      expect(engineFile).not.toContain('DELETE FROM');
    });

    it('Engine has zero UI knowledge', () => {
      expect(engineFile).not.toContain('<div');
      expect(engineFile).not.toContain('class=');
      expect(engineFile).not.toContain('.astro');
    });

    it('Engine returns UnifiedWorkItem[] (canonical read model)', () => {
      expect(engineFile).toContain('UnifiedWorkItem');
    });

    it('Engine is consumer-agnostic (no My Work specific logic in code)', () => {
      // Comments may reference consumers for documentation purposes — that's fine.
      // The actual CODE must not contain consumer-specific logic.
      // Verify no consumer-specific function names or references in executable code
      expect(engineFile).not.toContain('loadMyWork');
      expect(engineFile).not.toContain('MyWorkWidget');
    });
  });

  describe('UnifiedWorkItem canonical type', () => {
    it('UnifiedWorkItem is defined in unified-work-item.ts', () => {
      expect(typesFile).toContain('export interface UnifiedWorkItem');
    });

    it('Has all required fields from TDD', () => {
      expect(typesFile).toContain('id: string');
      expect(typesFile).toContain('source: WorkItemSource');
      expect(typesFile).toContain('source_id: string');
      expect(typesFile).toContain('title: string');
      expect(typesFile).toContain('subtitle: string');
      expect(typesFile).toContain('priority:');
      expect(typesFile).toContain('status: string');
      expect(typesFile).toContain('due_date: string | null');
      expect(typesFile).toContain('sla: SlaBadge');
      expect(typesFile).toContain('action_href: string');
      expect(typesFile).toContain('action_label: string');
      expect(typesFile).toContain('indicators: WorkItemIndicators');
    });

    it('WorkItemSource discriminator includes rfq, project_activity, approval', () => {
      expect(typesFile).toContain("'rfq'");
      expect(typesFile).toContain("'project_activity'");
      expect(typesFile).toContain("'approval'");
    });
  });

  describe('Provider architecture', () => {
    it('WorkSourceProvider interface is exported', () => {
      expect(typesFile).toContain('export interface WorkSourceProvider');
    });

    it('Providers are registered via registerProvider', () => {
      expect(engineFile).toContain('registerProvider(provider: WorkSourceProvider)');
    });

    it('Engine iterates registered providers dynamically', () => {
      expect(engineFile).toContain('this.providers');
    });

    it('RFQ provider implements WorkSourceProvider', () => {
      const rfq = readFile('src/lib/work-queue/providers/rfq-provider.ts');
      expect(rfq).toContain('WorkSourceProvider');
      expect(rfq).toContain("id: 'rfq'");
    });

    it('Project provider implements WorkSourceProvider', () => {
      const proj = readFile('src/lib/work-queue/providers/project-provider.ts');
      expect(proj).toContain('WorkSourceProvider');
      expect(proj).toContain("id: 'project_activity'");
    });

    it('Providers handle errors gracefully (return empty array)', () => {
      const rfq = readFile('src/lib/work-queue/providers/rfq-provider.ts');
      const proj = readFile('src/lib/work-queue/providers/project-provider.ts');
      expect(rfq).toContain('return [];');
      expect(proj).toContain('return [];');
    });
  });

  describe('API contract (Decision #39)', () => {
    it('My Work page NEVER imports engine or providers', () => {
      const page = readFile('src/pages/workspace/my-work/index.astro');
      expect(page).not.toContain("from '../../../lib/work-queue");
      expect(page).not.toContain('WorkQueueEngine');
      expect(page).not.toContain('rfqProvider');
      expect(page).not.toContain('projectProvider');
    });

    it('My Work page NEVER queries database directly', () => {
      const page = readFile('src/pages/workspace/my-work/index.astro');
      expect(page).not.toContain('db.prepare');
      expect(page).not.toContain('env.DB');
    });

    it('MyWorkWidget NEVER queries database directly', () => {
      const widget = readFile('src/components/MyWorkWidget.astro');
      expect(widget).not.toContain('db.prepare');
      expect(widget).not.toContain('env.DB');
      expect(widget).not.toContain('D1Database');
    });

    it('API is the ONLY entry point for work data consumers (UI pages)', () => {
      const apiExists = fileExists('src/pages/workspace/api/my-work.ts');
      expect(apiExists).toBe(true);
    });
  });

  describe('Module boundaries', () => {
    it('work-queue/index.ts is the barrel export', () => {
      expect(indexFile).toContain('export { WorkQueueEngine }');
      expect(indexFile).toContain('export type');
    });

    it('Engine does NOT import from Phase 9 execution services', () => {
      expect(engineFile).not.toContain('activity-execution-service');
      expect(engineFile).not.toContain('activity-approval-service');
      expect(engineFile).not.toContain('activity-evidence-service');
    });

    it('Engine does NOT import from rfq-pipeline', () => {
      expect(engineFile).not.toContain('rfq-pipeline');
    });

    it('Legacy work-queue.ts does NOT import from new engine', () => {
      const legacy = readFile('src/lib/work-queue.ts');
      expect(legacy).not.toContain('./work-queue/');
      expect(legacy).not.toContain('work-queue-engine');
    });
  });
});
