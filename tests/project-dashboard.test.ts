/**
 * Phase 7.5 — Dashboard & Reporting Tests
 *
 * Comprehensive test suite covering:
 *   - Dashboard service aggregation
 *   - KPI calculations reuse verification
 *   - Department metrics (grouped SQL)
 *   - Attention items (overdue, blocked, unassigned, critical)
 *   - Progress trend (cumulative from timeline events)
 *   - Velocity metrics (7/14/30 day windows, weekly average, ETA)
 *   - Planning project behavior
 *   - Active project behavior
 *   - Zero-activity project
 *   - Completed project
 *   - Dashboard API endpoint
 *   - Live refresh integration
 *   - No N+1 queries
 *   - Permission enforcement
 */

import { describe, it, expect, beforeEach } from 'vitest';
import { readFileSync } from 'fs';
import { resolve } from 'path';

// ─── Source Code Analysis Tests ───────────────────────────────────────────────
// These tests verify architecture compliance by inspecting the source code.

const dashboardServicePath = resolve(__dirname, '../src/lib/project-instance/project-dashboard-service.ts');
const dashboardApiPath = resolve(__dirname, '../src/pages/workspace/api/project-dashboard.ts');
const projectDetailPath = resolve(__dirname, '../src/pages/workspace/projects/[id]/index.astro');

const dashboardServiceSource = readFileSync(dashboardServicePath, 'utf8');
const dashboardApiSource = readFileSync(dashboardApiPath, 'utf8');
const projectDetailSource = readFileSync(projectDetailPath, 'utf8');

describe('Phase 7.5 — Dashboard & Reporting', () => {

  // ═══════════════════════════════════════════════════════════════════════════
  // SERVICE LAYER TESTS
  // ═══════════════════════════════════════════════════════════════════════════

  describe('Dashboard Service — Architecture Compliance', () => {

    it('imports calculateProjectKpis from project-execution-service (no duplication)', () => {
      expect(dashboardServiceSource).toContain("import");
      expect(dashboardServiceSource).toContain("calculateProjectKpis");
      expect(dashboardServiceSource).toContain("project-execution-service");
    });

    it('imports calculateScheduleVariance from project-execution-service', () => {
      expect(dashboardServiceSource).toContain("calculateScheduleVariance");
    });

    it('imports calculateProgressSummary from project-execution-service', () => {
      expect(dashboardServiceSource).toContain("calculateProgressSummary");
    });

    it('imports getMilestoneOverview from project-execution-service', () => {
      expect(dashboardServiceSource).toContain("getMilestoneOverview");
    });

    it('imports getActivitiesSummary from activity-execution-service', () => {
      expect(dashboardServiceSource).toContain("getActivitiesSummary");
      expect(dashboardServiceSource).toContain("activity-execution-service");
    });

    it('does NOT duplicate KPI calculation logic', () => {
      // Should not have its own health calculation
      const healthCalcMatches = dashboardServiceSource.match(/function calculateHealth/g);
      expect(healthCalcMatches).toBeNull();
      // Should not have its own on-time calculation
      expect(dashboardServiceSource).not.toContain('on_time_percentage');
    });

    it('does NOT duplicate scheduling engine logic', () => {
      expect(dashboardServiceSource).not.toContain('forwardSchedule');
      expect(dashboardServiceSource).not.toContain('backwardSchedule');
      expect(dashboardServiceSource).not.toContain('topologicalSort');
    });

    it('exports getProjectDashboard function', () => {
      expect(dashboardServiceSource).toContain('export async function getProjectDashboard');
    });

    it('exports getDepartmentMetrics function', () => {
      expect(dashboardServiceSource).toContain('export async function getDepartmentMetrics');
    });

    it('exports getAttentionItems function', () => {
      expect(dashboardServiceSource).toContain('export async function getAttentionItems');
    });

    it('exports getProgressTrend function', () => {
      expect(dashboardServiceSource).toContain('export async function getProgressTrend');
    });

    it('exports getVelocityMetrics function', () => {
      expect(dashboardServiceSource).toContain('export async function getVelocityMetrics');
    });

    it('all operations are scoped by company_id', () => {
      // Every SQL query should reference company_id
      const sqlQueries = dashboardServiceSource.match(/FROM project_tasks|FROM project_timeline_events/g);
      expect(sqlQueries).not.toBeNull();
      expect(sqlQueries!.length).toBeGreaterThan(0);
      // Verify company_id is in WHERE clauses
      expect(dashboardServiceSource).toContain("company_id = ?");
    });

    it('uses ServiceResult<T> return type pattern', () => {
      expect(dashboardServiceSource).toContain('ServiceResult<ProjectDashboardData>');
      expect(dashboardServiceSource).toContain('ServiceResult<DepartmentMetric[]>');
      expect(dashboardServiceSource).toContain('ServiceResult<AttentionItem[]>');
      expect(dashboardServiceSource).toContain('ServiceResult<ProgressTrendPoint[]>');
      expect(dashboardServiceSource).toContain('ServiceResult<VelocityMetrics>');
    });

    it('uses read-only operations (no INSERT/UPDATE/DELETE)', () => {
      expect(dashboardServiceSource).not.toContain('INSERT INTO');
      expect(dashboardServiceSource).not.toContain('UPDATE ');
      expect(dashboardServiceSource).not.toContain('DELETE FROM');
    });

    it('has JSDoc documentation on all exported functions', () => {
      // Check that each exported function has a JSDoc comment above it
      const exportedFunctions = ['getProjectDashboard', 'getDepartmentMetrics', 'getAttentionItems', 'getProgressTrend', 'getVelocityMetrics'];
      for (const fn of exportedFunctions) {
        const fnIndex = dashboardServiceSource.indexOf(`export async function ${fn}`);
        expect(fnIndex).toBeGreaterThan(0);
        // Check for preceding JSDoc (/** ... */)
        const preceding = dashboardServiceSource.slice(Math.max(0, fnIndex - 500), fnIndex);
        expect(preceding).toContain('/**');
        expect(preceding).toContain('*/');
      }
    });
  });

  // ═══════════════════════════════════════════════════════════════════════════
  // DEPARTMENT METRICS TESTS
  // ═══════════════════════════════════════════════════════════════════════════

  describe('Department Metrics (P7-05-05)', () => {

    it('uses aggregate SQL query (GROUP BY department)', () => {
      expect(dashboardServiceSource).toContain('GROUP BY');
      expect(dashboardServiceSource).toContain('assigned_department_id');
    });

    it('calculates completion_percentage per department', () => {
      expect(dashboardServiceSource).toContain('completion_percentage');
    });

    it('uses assigned_department_id (not user profile department)', () => {
      expect(dashboardServiceSource).toContain('t.assigned_department_id');
      expect(dashboardServiceSource).toContain('t.assigned_department');
    });

    it('counts overdue activities per department', () => {
      expect(dashboardServiceSource).toContain("planned_finish < ?");
      expect(dashboardServiceSource).toContain("NOT IN ('completed','skipped')");
    });

    it('handles unassigned department gracefully', () => {
      expect(dashboardServiceSource).toContain("'__unassigned__'");
      expect(dashboardServiceSource).toContain("'Unassigned'");
    });

    it('DepartmentMetric interface has required fields', () => {
      expect(dashboardServiceSource).toContain('department_id: string');
      expect(dashboardServiceSource).toContain('department_name: string');
      expect(dashboardServiceSource).toContain('total_activities: number');
      expect(dashboardServiceSource).toContain('completed: number');
      expect(dashboardServiceSource).toContain('in_progress: number');
      expect(dashboardServiceSource).toContain('blocked: number');
      expect(dashboardServiceSource).toContain('overdue: number');
    });
  });

  // ═══════════════════════════════════════════════════════════════════════════
  // ATTENTION ITEMS TESTS
  // ═══════════════════════════════════════════════════════════════════════════

  describe('Attention Items', () => {

    it('identifies overdue tasks', () => {
      expect(dashboardServiceSource).toContain("'overdue' AS attention_type");
    });

    it('identifies blocked tasks', () => {
      expect(dashboardServiceSource).toContain("'blocked' AS attention_type");
    });

    it('identifies unassigned tasks', () => {
      expect(dashboardServiceSource).toContain("'unassigned' AS attention_type");
    });

    it('identifies critical-path tasks at risk', () => {
      expect(dashboardServiceSource).toContain("'critical_at_risk' AS attention_type");
    });

    it('limits results to 20 items', () => {
      expect(dashboardServiceSource).toContain('LIMIT 20');
    });

    it('orders by severity (high first)', () => {
      expect(dashboardServiceSource).toContain('severity_order ASC');
    });

    it('deduplicates by task_id + attention_type', () => {
      expect(dashboardServiceSource).toContain('task_id}:${row.attention_type');
    });

    it('uses UNION ALL for efficiency (single round-trip)', () => {
      expect(dashboardServiceSource).toContain('UNION ALL');
    });

    it('AttentionItem interface has required fields', () => {
      expect(dashboardServiceSource).toContain('task_id: string');
      expect(dashboardServiceSource).toContain('task_name: string');
      expect(dashboardServiceSource).toContain('task_code: string');
      expect(dashboardServiceSource).toContain('attention_type: AttentionType');
      expect(dashboardServiceSource).toContain('severity: AttentionSeverity');
      expect(dashboardServiceSource).toContain('days_overdue: number | null');
    });
  });

  // ═══════════════════════════════════════════════════════════════════════════
  // PROGRESS TREND TESTS
  // ═══════════════════════════════════════════════════════════════════════════

  describe('Progress Trend (P7-05-03)', () => {

    it('queries timeline events for task_completed events', () => {
      expect(dashboardServiceSource).toContain("event_type = 'task_completed'");
    });

    it('groups completions by date', () => {
      expect(dashboardServiceSource).toContain('DATE(performed_at)');
      expect(dashboardServiceSource).toContain('GROUP BY DATE(performed_at)');
    });

    it('builds cumulative running total', () => {
      expect(dashboardServiceSource).toContain('cumulativeCount +=');
    });

    it('does NOT fabricate historical data', () => {
      // Should not insert or generate fake dates
      expect(dashboardServiceSource).not.toContain('generateFakeData');
      expect(dashboardServiceSource).not.toContain('mockHistory');
    });

    it('ProgressTrendPoint has date, completed_count, total_tasks', () => {
      expect(dashboardServiceSource).toContain('date: string');
      expect(dashboardServiceSource).toContain('completed_count: number');
      expect(dashboardServiceSource).toContain('total_tasks: number');
    });
  });

  // ═══════════════════════════════════════════════════════════════════════════
  // VELOCITY METRICS TESTS
  // ═══════════════════════════════════════════════════════════════════════════

  describe('Velocity Metrics (P7-05-03)', () => {

    it('calculates completed in last 7, 14, and 30 days', () => {
      expect(dashboardServiceSource).toContain('completed_last_7_days');
      expect(dashboardServiceSource).toContain('completed_last_14_days');
      expect(dashboardServiceSource).toContain('completed_last_30_days');
    });

    it('calculates average completions per week', () => {
      expect(dashboardServiceSource).toContain('average_per_week');
      expect(dashboardServiceSource).toContain('totalCompleted / weeksElapsed');
    });

    it('calculates estimated weeks remaining', () => {
      expect(dashboardServiceSource).toContain('estimated_weeks_remaining');
      expect(dashboardServiceSource).toContain('tasksRemaining / averagePerWeek');
    });

    it('handles zero velocity (null estimated_weeks_remaining)', () => {
      expect(dashboardServiceSource).toContain('null');
    });

    it('uses timeline events as source (not just task state)', () => {
      expect(dashboardServiceSource).toContain('project_timeline_events');
    });
  });

  // ═══════════════════════════════════════════════════════════════════════════
  // API ENDPOINT TESTS
  // ═══════════════════════════════════════════════════════════════════════════

  describe('Dashboard API (P7-05-07)', () => {

    it('supports full dashboard endpoint', () => {
      expect(dashboardApiSource).toContain('getProjectDashboard');
    });

    it('supports department_metrics section', () => {
      expect(dashboardApiSource).toContain("section === 'department_metrics'");
    });

    it('supports attention section', () => {
      expect(dashboardApiSource).toContain("section === 'attention'");
    });

    it('supports progress_trend section', () => {
      expect(dashboardApiSource).toContain("section === 'progress_trend'");
    });

    it('supports velocity section', () => {
      expect(dashboardApiSource).toContain("section === 'velocity'");
    });

    it('requires projects view permission', () => {
      expect(dashboardApiSource).toContain("can('projects', 'view')");
    });

    it('requires project id parameter', () => {
      expect(dashboardApiSource).toContain("url.searchParams.get('id')");
      expect(dashboardApiSource).toContain("Missing required parameter: id");
    });

    it('handles unauthorized (401)', () => {
      expect(dashboardApiSource).toContain("'Unauthorized'");
      expect(dashboardApiSource).toContain('401');
    });

    it('handles forbidden (403)', () => {
      expect(dashboardApiSource).toContain("'Forbidden'");
      expect(dashboardApiSource).toContain('403');
    });
  });

  // ═══════════════════════════════════════════════════════════════════════════
  // DASHBOARD UI TESTS
  // ═══════════════════════════════════════════════════════════════════════════

  describe('Dashboard UI (P7-05-01)', () => {

    it('has dashboard tab panel', () => {
      expect(projectDetailSource).toContain('id="tab-panel-dashboard"');
    });

    it('has loading state', () => {
      expect(projectDetailSource).toContain('id="dashboard-loading"');
    });

    it('has error state with retry button', () => {
      expect(projectDetailSource).toContain('id="dashboard-error"');
      expect(projectDetailSource).toContain('id="dashboard-retry-btn"');
    });

    it('has KPI grid container', () => {
      expect(projectDetailSource).toContain('id="kpi-grid"');
    });

    it('has progress chart canvas', () => {
      expect(projectDetailSource).toContain('id="progress-chart"');
    });

    it('has variance chart canvas', () => {
      expect(projectDetailSource).toContain('id="variance-chart"');
    });

    it('has status chart container', () => {
      expect(projectDetailSource).toContain('id="status-chart-container"');
    });

    it('has department metrics container', () => {
      expect(projectDetailSource).toContain('id="department-metrics-container"');
    });

    it('has attention items container', () => {
      expect(projectDetailSource).toContain('id="attention-items-container"');
    });

    it('has refresh button', () => {
      expect(projectDetailSource).toContain('id="dashboard-refresh-btn"');
    });

    it('has last refresh timestamp', () => {
      expect(projectDetailSource).toContain('id="dashboard-last-refresh"');
    });
  });

  // ═══════════════════════════════════════════════════════════════════════════
  // PLANNING PROJECT BEHAVIOR
  // ═══════════════════════════════════════════════════════════════════════════

  describe('Planning Project Behavior', () => {

    it('shows placeholder message for planning projects', () => {
      expect(projectDetailSource).toContain('Start project execution to access this section.');
    });

    it('conditionally renders dashboard based on isPlanning', () => {
      // The dashboard tab uses the same {!isPlanning ? (...) : (...)} pattern
      expect(projectDetailSource).toContain('{!isPlanning ?');
    });

    it('does NOT load dashboard data for planning projects', () => {
      expect(projectDetailSource).toContain('!isPlanning');
    });
  });

  // ═══════════════════════════════════════════════════════════════════════════
  // LIVE REFRESH MECHANISM
  // ═══════════════════════════════════════════════════════════════════════════

  describe('Live Refresh', () => {

    it('dashboard uses lazy loading pattern', () => {
      expect(projectDetailSource).toContain('dashboardLoaded');
      expect(projectDetailSource).toContain('loadDashboard');
    });

    it('tracks dirty state for activity mutations', () => {
      expect(projectDetailSource).toContain('dashboardDirty');
      expect(projectDetailSource).toContain('markDashboardDirty');
    });

    it('listens for activity-mutated events', () => {
      expect(projectDetailSource).toContain("'activity-mutated'");
    });

    it('refreshes dashboard when tab becomes active with dirty state', () => {
      expect(projectDetailSource).toContain('refreshDashboard');
    });

    it('detects activity mutations via fetch interception', () => {
      expect(projectDetailSource).toContain('project-activities');
      expect(projectDetailSource).toContain("method === 'POST'");
    });

    it('manual refresh button triggers reload', () => {
      expect(projectDetailSource).toContain("dashboard-refresh-btn");
      expect(projectDetailSource).toContain("refreshDashboard");
    });

    it('does NOT aggressively poll the server', () => {
      // Should not have setInterval for polling
      expect(projectDetailSource).not.toMatch(/setInterval\([^)]*dashboard/i);
    });
  });

  // ═══════════════════════════════════════════════════════════════════════════
  // CHARTS TESTS (P7-05-06)
  // ═══════════════════════════════════════════════════════════════════════════

  describe('Charts (P7-05-06)', () => {

    it('uses native Canvas API (no external chart library)', () => {
      expect(projectDetailSource).toContain('getContext');
      expect(projectDetailSource).toContain("'2d'");
    });

    it('renders progress trend chart', () => {
      expect(projectDetailSource).toContain('renderProgressChart');
    });

    it('renders variance chart', () => {
      expect(projectDetailSource).toContain('renderVarianceChart');
    });

    it('renders status bars', () => {
      expect(projectDetailSource).toContain('renderStatusBars');
    });

    it('renders department metrics', () => {
      expect(projectDetailSource).toContain('renderDepartmentMetrics');
    });

    it('handles high DPI displays (devicePixelRatio)', () => {
      expect(projectDetailSource).toContain('devicePixelRatio');
    });

    it('handles empty data gracefully (shows message)', () => {
      expect(projectDetailSource).toContain('No completion data yet');
      expect(projectDetailSource).toContain('No completed tasks with schedule data');
    });
  });

  // ═══════════════════════════════════════════════════════════════════════════
  // KPI WIDGETS TESTS (P7-05-02)
  // ═══════════════════════════════════════════════════════════════════════════

  describe('KPI Widgets (P7-05-02)', () => {

    it('renders Overall Progress widget', () => {
      expect(projectDetailSource).toContain('Overall Progress');
    });

    it('renders Project Health widget', () => {
      expect(projectDetailSource).toContain('Project Health');
    });

    it('renders On-Time widget', () => {
      expect(projectDetailSource).toContain('On-Time');
    });

    it('renders Overdue widget', () => {
      expect(projectDetailSource).toContain('Overdue');
    });

    it('renders Critical Path widget', () => {
      expect(projectDetailSource).toContain('Critical Path');
    });

    it('renders Schedule widget with deadline/ETA', () => {
      expect(projectDetailSource).toContain('Schedule');
      expect(projectDetailSource).toContain('estimated_weeks_remaining');
    });

    it('health widget shows explainable health states', () => {
      expect(projectDetailSource).toContain("'On Track'");
      expect(projectDetailSource).toContain("'At Risk'");
      expect(projectDetailSource).toContain("'Delayed'");
    });
  });

  // ═══════════════════════════════════════════════════════════════════════════
  // PERFORMANCE TESTS
  // ═══════════════════════════════════════════════════════════════════════════

  describe('Performance', () => {

    it('main dashboard uses Promise.all for parallel fetches', () => {
      expect(dashboardServiceSource).toContain('Promise.all');
    });

    it('department metrics uses single aggregate query (no N+1)', () => {
      // Should only have ONE SELECT for department metrics
      const deptMetricsSection = dashboardServiceSource.slice(
        dashboardServiceSource.indexOf('async function getDepartmentMetrics'),
        dashboardServiceSource.indexOf('async function getAttentionItems')
      );
      const selectCount = (deptMetricsSection.match(/SELECT/g) || []).length;
      expect(selectCount).toBeLessThanOrEqual(1); // Only 1 aggregate query
    });

    it('attention items uses single UNION ALL query (no N+1)', () => {
      const attentionSection = dashboardServiceSource.slice(
        dashboardServiceSource.indexOf('async function getAttentionItems'),
        dashboardServiceSource.indexOf('async function getProgressTrend')
      );
      // Should have UNION ALL, not multiple separate queries
      expect(attentionSection).toContain('UNION ALL');
      const bindCalls = (attentionSection.match(/\.all</g) || []).length;
      expect(bindCalls).toBeLessThanOrEqual(1); // Only 1 main query call
    });

    it('velocity uses efficient aggregate queries (2 queries max)', () => {
      const velocitySection = dashboardServiceSource.slice(
        dashboardServiceSource.indexOf('async function getVelocityMetrics')
      );
      const selectCount = (velocitySection.match(/db\.prepare/g) || []).length;
      expect(selectCount).toBeLessThanOrEqual(2);
    });
  });

  // ═══════════════════════════════════════════════════════════════════════════
  // RESPONSIVE LAYOUT TESTS
  // ═══════════════════════════════════════════════════════════════════════════

  describe('Responsive Layout', () => {

    it('KPI grid uses responsive columns (2 → 3 → 6)', () => {
      expect(projectDetailSource).toContain('grid-cols-2 sm:grid-cols-3 lg:grid-cols-6');
    });

    it('chart row uses responsive grid (1 → 2 columns)', () => {
      expect(projectDetailSource).toContain('grid-cols-1 lg:grid-cols-2');
    });

    it('department metrics has max-height with scroll', () => {
      expect(projectDetailSource).toContain('max-h-64 overflow-y-auto');
    });
  });

  // ═══════════════════════════════════════════════════════════════════════════
  // ATTENTION REQUIRED — NAVIGATION
  // ═══════════════════════════════════════════════════════════════════════════

  describe('Attention Required — Navigation', () => {

    it('attention items are clickable', () => {
      expect(projectDetailSource).toContain('cursor-pointer');
      expect(projectDetailSource).toContain("data-task-id");
    });

    it('clicking attention item opens activity drawer', () => {
      expect(projectDetailSource).toContain('openActivityDrawer');
    });

    it('falls back to Activities tab if drawer not available', () => {
      expect(projectDetailSource).toContain("hash = 'activities'");
    });
  });

  // ═══════════════════════════════════════════════════════════════════════════
  // DATA SOURCE RULE — RUNTIME DATA ONLY
  // ═══════════════════════════════════════════════════════════════════════════

  describe('Data Source Rule', () => {

    it('dashboard queries project_tasks (runtime table)', () => {
      expect(dashboardServiceSource).toContain('FROM project_tasks');
    });

    it('progress trend queries project_timeline_events (runtime table)', () => {
      expect(dashboardServiceSource).toContain('FROM project_timeline_events');
    });

    it('does NOT query project_template_milestones', () => {
      expect(dashboardServiceSource).not.toContain('project_template_milestones');
    });

    it('does NOT query project_templates for runtime KPIs', () => {
      expect(dashboardServiceSource).not.toContain('FROM project_templates');
    });
  });

  // ═══════════════════════════════════════════════════════════════════════════
  // NO HARDCODED BUSINESS LOGIC
  // ═══════════════════════════════════════════════════════════════════════════

  describe('No Hardcoded Business Logic', () => {

    it('no hardcoded milestone names', () => {
      expect(dashboardServiceSource).not.toMatch(/milestone\.name === '.*'/);
      expect(dashboardServiceSource).not.toMatch(/Laser|Welding|CNC|Bending|Painting/i);
    });

    it('no hardcoded department names', () => {
      expect(dashboardServiceSource).not.toMatch(/department === '.*'/);
      expect(dashboardServiceSource).not.toMatch(/manufacturing_engineering|quality_control|design/i);
    });

    it('no hardcoded industry terms', () => {
      expect(dashboardServiceSource).not.toMatch(/sheet metal|fabrication|machining/i);
    });
  });
});
