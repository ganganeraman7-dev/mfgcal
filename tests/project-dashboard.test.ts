/**
 * Project Analytics Tests — Progress Trend & Velocity
 *
 * Tests the project analytics service (formerly dashboard service) and
 * the Overview tab's integrated execution analytics.
 *
 * Architecture: Dashboard tab was merged into Overview. Progress Trend and
 * Velocity metrics are now server-rendered in the Overview tab. The separate
 * Dashboard API endpoint and client-rendered dashboard were removed.
 *
 * Coverage:
 *   - Progress trend (cumulative from timeline events)
 *   - Velocity metrics (7/14/30 day windows, weekly average, ETA)
 *   - Overview integration (Health, Progress Trend chart, Schedule Variance chart)
 *   - No N+1 queries
 *   - Dashboard tab removed
 *   - #dashboard → #overview redirect
 */

import { describe, it, expect } from 'vitest';
import { readFileSync, existsSync } from 'fs';
import { resolve } from 'path';

// ─── Source Code Analysis Tests ───────────────────────────────────────────────

const analyticsServicePath = resolve(__dirname, '../src/lib/project-instance/project-dashboard-service.ts');
const projectDetailPath = resolve(__dirname, '../src/pages/workspace/projects/[id]/index.astro');
const dashboardApiPath = resolve(__dirname, '../src/pages/workspace/api/project-dashboard.ts');

const analyticsServiceSource = readFileSync(analyticsServicePath, 'utf8');
const projectDetailSource = readFileSync(projectDetailPath, 'utf8');

describe('Project Analytics — Overview Integration', () => {

  // ═══════════════════════════════════════════════════════════════════════════
  // SERVICE LAYER TESTS
  // ═══════════════════════════════════════════════════════════════════════════

  describe('Analytics Service — Architecture Compliance', () => {

    it('exports getProgressTrend function', () => {
      expect(analyticsServiceSource).toContain('export async function getProgressTrend');
    });

    it('exports getVelocityMetrics function', () => {
      expect(analyticsServiceSource).toContain('export async function getVelocityMetrics');
    });

    it('does NOT export getProjectDashboard (removed)', () => {
      expect(analyticsServiceSource).not.toContain('export async function getProjectDashboard');
    });

    it('does NOT export getDepartmentMetrics (removed — Overview uses calculateProgressSummary)', () => {
      expect(analyticsServiceSource).not.toContain('export async function getDepartmentMetrics');
    });

    it('does NOT export getAttentionItems (removed)', () => {
      expect(analyticsServiceSource).not.toContain('export async function getAttentionItems');
    });

    it('does NOT import from project-execution-service (no longer needed)', () => {
      expect(analyticsServiceSource).not.toContain('calculateProjectKpis');
      expect(analyticsServiceSource).not.toContain('calculateScheduleVariance');
    });

    it('all operations are scoped by company_id', () => {
      expect(analyticsServiceSource).toContain("company_id = ?");
    });

    it('uses ServiceResult<T> return type pattern', () => {
      expect(analyticsServiceSource).toContain('ServiceResult<ProgressTrendPoint[]>');
      expect(analyticsServiceSource).toContain('ServiceResult<VelocityMetrics>');
    });

    it('uses read-only operations (no INSERT/UPDATE/DELETE)', () => {
      expect(analyticsServiceSource).not.toContain('INSERT INTO');
      expect(analyticsServiceSource).not.toContain('UPDATE ');
      expect(analyticsServiceSource).not.toContain('DELETE FROM');
    });

    it('has JSDoc documentation on all exported functions', () => {
      const exportedFunctions = ['getProgressTrend', 'getVelocityMetrics'];
      for (const fn of exportedFunctions) {
        const fnIndex = analyticsServiceSource.indexOf(`export async function ${fn}`);
        expect(fnIndex).toBeGreaterThan(0);
        const preceding = analyticsServiceSource.slice(Math.max(0, fnIndex - 500), fnIndex);
        expect(preceding).toContain('/**');
        expect(preceding).toContain('*/');
      }
    });
  });

  // ═══════════════════════════════════════════════════════════════════════════
  // PROGRESS TREND TESTS
  // ═══════════════════════════════════════════════════════════════════════════

  describe('Progress Trend', () => {

    it('queries timeline events for task_completed events', () => {
      expect(analyticsServiceSource).toContain("event_type = 'task_completed'");
    });

    it('groups completions by date', () => {
      expect(analyticsServiceSource).toContain('DATE(performed_at)');
      expect(analyticsServiceSource).toContain('GROUP BY DATE(performed_at)');
    });

    it('builds cumulative running total', () => {
      expect(analyticsServiceSource).toContain('cumulativeCount +=');
    });

    it('does NOT fabricate historical data', () => {
      expect(analyticsServiceSource).not.toContain('generateFakeData');
      expect(analyticsServiceSource).not.toContain('mockHistory');
    });

    it('ProgressTrendPoint has date, completed_count, total_tasks', () => {
      expect(analyticsServiceSource).toContain('date: string');
      expect(analyticsServiceSource).toContain('completed_count: number');
      expect(analyticsServiceSource).toContain('total_tasks: number');
    });

    it('uses efficient query count (2 queries: total count + daily completions)', () => {
      const trendSection = analyticsServiceSource.slice(
        analyticsServiceSource.indexOf('async function getProgressTrend'),
        analyticsServiceSource.indexOf('async function getVelocityMetrics')
      );
      const prepareCount = (trendSection.match(/db\.prepare/g) || []).length;
      expect(prepareCount).toBeLessThanOrEqual(2);
    });
  });

  // ═══════════════════════════════════════════════════════════════════════════
  // VELOCITY METRICS TESTS
  // ═══════════════════════════════════════════════════════════════════════════

  describe('Velocity Metrics', () => {

    it('calculates completed in last 7, 14, and 30 days', () => {
      expect(analyticsServiceSource).toContain('completed_last_7_days');
      expect(analyticsServiceSource).toContain('completed_last_14_days');
      expect(analyticsServiceSource).toContain('completed_last_30_days');
    });

    it('calculates average completions per week', () => {
      expect(analyticsServiceSource).toContain('average_per_week');
      expect(analyticsServiceSource).toContain('totalCompleted / weeksElapsed');
    });

    it('calculates estimated weeks remaining', () => {
      expect(analyticsServiceSource).toContain('estimated_weeks_remaining');
      expect(analyticsServiceSource).toContain('tasksRemaining / averagePerWeek');
    });

    it('handles zero velocity (null estimated_weeks_remaining)', () => {
      expect(analyticsServiceSource).toContain('null');
    });

    it('uses timeline events as source', () => {
      expect(analyticsServiceSource).toContain('project_timeline_events');
    });

    it('uses efficient query count (2 queries max)', () => {
      const velocitySection = analyticsServiceSource.slice(
        analyticsServiceSource.indexOf('async function getVelocityMetrics')
      );
      const prepareCount = (velocitySection.match(/db\.prepare/g) || []).length;
      expect(prepareCount).toBeLessThanOrEqual(2);
    });
  });

  // ═══════════════════════════════════════════════════════════════════════════
  // DASHBOARD TAB REMOVAL
  // ═══════════════════════════════════════════════════════════════════════════

  describe('Dashboard Tab Removal', () => {

    it('Dashboard API endpoint file is deleted', () => {
      expect(existsSync(dashboardApiPath)).toBe(false);
    });

    it('no dashboard tab button in navigation', () => {
      expect(projectDetailSource).not.toContain('id="tab-dashboard"');
    });

    it('no dashboard tab panel in HTML', () => {
      expect(projectDetailSource).not.toContain('id="tab-panel-dashboard"');
    });

    it('validTabs array does NOT include dashboard', () => {
      // Look for the validTabs definition
      const validTabsMatch = projectDetailSource.match(/const validTabs = \[(.*?)\]/);
      expect(validTabsMatch).not.toBeNull();
      expect(validTabsMatch![1]).not.toContain('dashboard');
    });

    it('#dashboard hash redirects to #overview', () => {
      expect(projectDetailSource).toContain("tabName === 'dashboard'");
      expect(projectDetailSource).toContain("tabName = 'overview'");
    });

    it('no dashboardLoaded variable', () => {
      expect(projectDetailSource).not.toContain('dashboardLoaded');
    });

    it('no loadDashboard function', () => {
      expect(projectDetailSource).not.toContain('function loadDashboard');
    });

    it('no renderDashboard function', () => {
      expect(projectDetailSource).not.toContain('function renderDashboard');
    });

    it('no dashboardDirty variable', () => {
      expect(projectDetailSource).not.toContain('dashboardDirty');
    });

    it('no refreshDashboard function', () => {
      expect(projectDetailSource).not.toContain('function refreshDashboard');
    });
  });

  // ═══════════════════════════════════════════════════════════════════════════
  // OVERVIEW — MERGED CAPABILITIES
  // ═══════════════════════════════════════════════════════════════════════════

  describe('Overview — Merged Capabilities', () => {

    it('imports getProgressTrend from analytics service', () => {
      expect(projectDetailSource).toContain('getProgressTrend');
      expect(projectDetailSource).toContain('project-dashboard-service');
    });

    it('imports getVelocityMetrics from analytics service', () => {
      expect(projectDetailSource).toContain('getVelocityMetrics');
    });

    it('imports ProgressTrendPoint type', () => {
      expect(projectDetailSource).toContain('ProgressTrendPoint');
    });

    it('imports VelocityMetrics type', () => {
      expect(projectDetailSource).toContain('VelocityMetrics');
    });

    it('renders Project Health KPI card', () => {
      expect(projectDetailSource).toContain('Project Health');
      expect(projectDetailSource).toContain('healthLabel(kpi.health)');
    });

    it('renders Progress Trend chart (server-rendered canvas)', () => {
      expect(projectDetailSource).toContain('id="overview-progress-chart"');
    });

    it('renders Schedule Variance chart (server-rendered canvas)', () => {
      expect(projectDetailSource).toContain('id="overview-variance-chart"');
    });

    it('shows empty state for Progress Trend when no data', () => {
      expect(projectDetailSource).toContain('Progress trend will appear as activities are completed.');
    });

    it('shows empty state for Schedule Variance when no data', () => {
      expect(projectDetailSource).toContain('Schedule variance will appear when actual execution dates are recorded.');
    });

    it('KPI row has 7 columns on desktop (includes Health)', () => {
      expect(projectDetailSource).toContain('lg:grid-cols-7');
    });

    it('uses native Canvas API for charts', () => {
      expect(projectDetailSource).toContain('getContext');
      expect(projectDetailSource).toContain("'2d'");
    });

    it('handles high DPI displays (devicePixelRatio)', () => {
      expect(projectDetailSource).toContain('devicePixelRatio');
    });

    it('velocity badge shows average per week', () => {
      expect(projectDetailSource).toContain('velocity.average_per_week');
      expect(projectDetailSource).toContain('/wk avg');
    });

    it('charts re-render on window resize', () => {
      expect(projectDetailSource).toContain("'resize'");
      expect(projectDetailSource).toContain('renderOverviewProgressChart');
      expect(projectDetailSource).toContain('renderOverviewVarianceChart');
    });
  });

  // ═══════════════════════════════════════════════════════════════════════════
  // PERFORMANCE — NO REGRESSIONS
  // ═══════════════════════════════════════════════════════════════════════════

  describe('Performance — No Regressions', () => {

    it('uses Promise.all for parallel data loading', () => {
      expect(projectDetailSource).toContain('Promise.all');
    });

    it('does NOT call getDepartmentMetrics (uses calculateProgressSummary instead)', () => {
      expect(projectDetailSource).not.toContain('getDepartmentMetrics');
    });

    it('does NOT call getAttentionItems', () => {
      expect(projectDetailSource).not.toContain('getAttentionItems');
    });

    it('does NOT call getProjectDashboard', () => {
      expect(projectDetailSource).not.toContain('getProjectDashboard');
    });

    it('skips analytics queries when project is in planning state', () => {
      expect(projectDetailSource).toContain('!isPlanning ? getProgressTrend');
      expect(projectDetailSource).toContain('!isPlanning ? getVelocityMetrics');
    });

    it('does NOT fetch /workspace/api/project-dashboard', () => {
      expect(projectDetailSource).not.toContain('/workspace/api/project-dashboard');
    });
  });

  // ═══════════════════════════════════════════════════════════════════════════
  // FINAL NAVIGATION
  // ═══════════════════════════════════════════════════════════════════════════

  describe('Final Project Navigation', () => {

    it('has Overview tab', () => {
      expect(projectDetailSource).toContain('data-tab="overview"');
    });

    it('has RFQs tab', () => {
      expect(projectDetailSource).toContain('data-tab="rfqs"');
    });

    it('has Activities tab', () => {
      expect(projectDetailSource).toContain('data-tab="activities"');
    });

    it('has Timeline tab', () => {
      expect(projectDetailSource).toContain('data-tab="timeline"');
    });

    it('has Documents tab', () => {
      expect(projectDetailSource).toContain('data-tab="documents"');
    });

    it('has Team tab', () => {
      expect(projectDetailSource).toContain('data-tab="team"');
    });

    it('does NOT have Dashboard tab', () => {
      expect(projectDetailSource).not.toContain('data-tab="dashboard"');
    });
  });

  // ═══════════════════════════════════════════════════════════════════════════
  // DATA SOURCE RULE — RUNTIME DATA ONLY
  // ═══════════════════════════════════════════════════════════════════════════

  describe('Data Source Rule', () => {

    it('analytics queries project_tasks (runtime table)', () => {
      expect(analyticsServiceSource).toContain('FROM project_tasks');
    });

    it('progress trend queries project_timeline_events (runtime table)', () => {
      expect(analyticsServiceSource).toContain('FROM project_timeline_events');
    });

    it('does NOT query project_template_milestones', () => {
      expect(analyticsServiceSource).not.toContain('project_template_milestones');
    });

    it('does NOT query project_templates for runtime KPIs', () => {
      expect(analyticsServiceSource).not.toContain('FROM project_templates');
    });
  });

  // ═══════════════════════════════════════════════════════════════════════════
  // NO HARDCODED BUSINESS LOGIC
  // ═══════════════════════════════════════════════════════════════════════════

  describe('No Hardcoded Business Logic', () => {

    it('no hardcoded milestone names', () => {
      expect(analyticsServiceSource).not.toMatch(/milestone\.name === '.*'/);
      expect(analyticsServiceSource).not.toMatch(/Laser|Welding|CNC|Bending|Painting/i);
    });

    it('no hardcoded department names', () => {
      expect(analyticsServiceSource).not.toMatch(/department === '.*'/);
      expect(analyticsServiceSource).not.toMatch(/manufacturing_engineering|quality_control|design/i);
    });

    it('no hardcoded industry terms', () => {
      expect(analyticsServiceSource).not.toMatch(/sheet metal|fabrication|machining/i);
    });
  });
});
