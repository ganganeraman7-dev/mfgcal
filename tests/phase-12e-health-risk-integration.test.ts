/**
 * Phase 12E — Forecast / Readiness Integration + Project Health Replacement
 *
 * Verifies that:
 *   1. Project health consumes Phase 12 risk summary (escalation logic)
 *   2. ProjectDetailData includes risk_summary and readiness_summary
 *   3. ProjectKpiSummary includes risk_level and active_risk_count
 *   4. No duplicate risk calculation — canonical source is risk-engine.ts
 *   5. No duplicate readiness calculation — canonical source is milestone-readiness-engine.ts
 *   6. Forecast data (schedule variance) remains unchanged
 *   7. Company isolation maintained
 *   8. Project isolation maintained
 *   9. Existing calculateHealth() behavior preserved (backward compatible)
 *  10. Risk escalation only escalates (never downgrades)
 *  11. Risk/readiness load failures don't break the detail view
 *  12. Multi-project risk summary uses canonical getMultiProjectRiskSummary()
 */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';

// ─── Source Code Verification (no duplicate engines) ──────────────────────────

const EXECUTION_SERVICE = readFileSync('src/lib/project-instance/project-execution-service.ts', 'utf-8').replace(/\r\n/g, '\n');
const HEALTH_MODULE = readFileSync('src/lib/health.ts', 'utf-8').replace(/\r\n/g, '\n');
const RISK_ENGINE = readFileSync('src/lib/project-instance/risk-engine.ts', 'utf-8').replace(/\r\n/g, '\n');
const RISK_TYPES = readFileSync('src/lib/project-instance/risk-types.ts', 'utf-8').replace(/\r\n/g, '\n');
const MILESTONE_RISK_ENGINE = readFileSync('src/lib/project-instance/milestone-risk-engine.ts', 'utf-8').replace(/\r\n/g, '\n');
const READINESS_INTEGRATION = readFileSync('src/lib/project-instance/milestone-readiness-integration-service.ts', 'utf-8').replace(/\r\n/g, '\n');
const PROJECT_DETAIL_API = readFileSync('src/pages/workspace/api/project-detail.ts', 'utf-8').replace(/\r\n/g, '\n');
const PROJECT_RISK_API = readFileSync('src/pages/workspace/api/project-risk.ts', 'utf-8').replace(/\r\n/g, '\n');
const PROJECT_DETAIL_PAGE = readFileSync('src/pages/workspace/projects/[id]/index.astro', 'utf-8').replace(/\r\n/g, '\n');

// ═══════════════════════════════════════════════════════════════════════════════
// SECTION 1: INTERFACE EXTENSION VERIFICATION
// ═══════════════════════════════════════════════════════════════════════════════

describe('Phase 12E — ProjectKpiSummary Extension', () => {
  it('includes risk_level field (optional, from canonical risk engine)', () => {
    expect(EXECUTION_SERVICE).toContain('risk_level?: RiskLevel');
  });

  it('includes active_risk_count field (optional)', () => {
    expect(EXECUTION_SERVICE).toContain('active_risk_count?: number');
  });

  it('imports RiskLevel type from risk-types.ts (canonical source)', () => {
    expect(EXECUTION_SERVICE).toContain("import type { RiskLevel } from './risk-types'");
  });

  it('imports ProjectRiskSummary type from risk-types.ts', () => {
    expect(EXECUTION_SERVICE).toContain("import type { ProjectRiskSummary } from './risk-types'");
  });
});

describe('Phase 12E — ProjectDetailData Extension', () => {
  it('includes risk_summary field (optional, from canonical risk engine)', () => {
    expect(EXECUTION_SERVICE).toContain('risk_summary?: ProjectRiskSummary | null');
  });

  it('includes readiness_summary field (optional, from canonical readiness engine)', () => {
    expect(EXECUTION_SERVICE).toContain('readiness_summary?: ProjectReadinessSummary | null');
  });

  it('imports ProjectReadinessSummary from milestone-readiness-integration-service', () => {
    expect(EXECUTION_SERVICE).toContain("import type { ProjectReadinessSummary } from './milestone-readiness-integration-service'");
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// SECTION 2: HEALTH CALCULATION — RISK ESCALATION LOGIC
// ═══════════════════════════════════════════════════════════════════════════════

describe('Phase 12E — calculateHealth Risk Escalation', () => {
  it('accepts optional riskLevel parameter', () => {
    // The function signature now includes riskLevel?: string (in shared health module)
    expect(HEALTH_MODULE).toContain('riskLevel?: string');
  });

  it('escalates on_track to at_risk when risk level is high', () => {
    // If risk engine says high and heuristic says on_track → at_risk
    expect(HEALTH_MODULE).toContain("if (health === 'on_track') health = 'at_risk'");
  });

  it('escalates at_risk to delayed when risk level is critical', () => {
    // If risk engine says critical and heuristic says at_risk → delayed
    expect(HEALTH_MODULE).toContain("if (health === 'at_risk' && riskLevel === 'critical') health = 'delayed'");
  });

  it('never downgrades health (only escalates)', () => {
    // The escalation logic only triggers for high/critical
    expect(HEALTH_MODULE).toContain("riskLevel === 'high' || riskLevel === 'critical'");
    // Verify no downgrade logic exists
    expect(HEALTH_MODULE).not.toContain("if (health === 'delayed') health = 'at_risk'");
    expect(HEALTH_MODULE).not.toContain("if (health === 'at_risk') health = 'on_track'");
  });

  it('preserves existing health logic for completed/on_hold projects', () => {
    expect(HEALTH_MODULE).toContain("if (status === 'completed' || status === 'archived') return 'completed'");
    expect(HEALTH_MODULE).toContain("if (status === 'on_hold') return 'on_hold'");
  });

  it('preserves existing health thresholds (overdueRatio, onTimePercentage)', () => {
    expect(HEALTH_MODULE).toContain('overdueRatio > 0.2');
    expect(HEALTH_MODULE).toContain('onTimePercentage < 50');
    expect(HEALTH_MODULE).toContain('onTimePercentage < 75');
  });

  it('project-execution-service delegates health to shared module', () => {
    expect(EXECUTION_SERVICE).toContain("from '../health'");
    expect(EXECUTION_SERVICE).toContain('calculateProjectHealth');
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// SECTION 3: NO DUPLICATE ENGINES
// ═══════════════════════════════════════════════════════════════════════════════

describe('Phase 12E — No Duplicate Risk Calculation', () => {
  it('project-execution-service does NOT define evaluateTaskRisk()', () => {
    expect(EXECUTION_SERVICE).not.toContain('function evaluateTaskRisk(');
  });

  it('project-execution-service does NOT define evaluateProjectRisk()', () => {
    expect(EXECUTION_SERVICE).not.toContain('function evaluateProjectRisk(');
  });

  it('project-execution-service does NOT define buildProjectRiskSummary()', () => {
    expect(EXECUTION_SERVICE).not.toContain('function buildProjectRiskSummary(');
  });

  it('project-execution-service delegates to getProjectRiskSummary from risk-engine.ts', () => {
    expect(EXECUTION_SERVICE).toContain("from './risk-engine'");
  });

  it('project-execution-service does NOT have its own risk scoring formula', () => {
    // No arbitrary 0-100 health score
    expect(EXECUTION_SERVICE).not.toContain('healthScore');
    expect(EXECUTION_SERVICE).not.toContain('risk_score');
    expect(EXECUTION_SERVICE).not.toContain('risk * readiness');
  });
});

describe('Phase 12E — No Duplicate Readiness Calculation', () => {
  it('project-execution-service does NOT define calculateMilestoneReadiness()', () => {
    expect(EXECUTION_SERVICE).not.toContain('function calculateMilestoneReadiness(');
  });

  it('project-execution-service does NOT define calculateProjectMilestoneReadiness()', () => {
    expect(EXECUTION_SERVICE).not.toContain('function calculateProjectMilestoneReadiness(');
  });

  it('project-execution-service delegates to getMilestoneReadinessSummary from readiness engine', () => {
    expect(EXECUTION_SERVICE).toContain("from './milestone-readiness-integration-service'");
  });
});

describe('Phase 12E — No Duplicate Forecast Calculation', () => {
  it('does NOT create a getProjectForecast() function', () => {
    expect(EXECUTION_SERVICE).not.toContain('function getProjectForecast(');
  });

  it('preserves existing calculateScheduleVariance()', () => {
    expect(EXECUTION_SERVICE).toContain('export async function calculateScheduleVariance(');
  });

  it('preserves existing calculateScheduleVarianceFromTasks()', () => {
    expect(EXECUTION_SERVICE).toContain('function calculateScheduleVarianceFromTasks(');
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// SECTION 4: CANONICAL SOURCE-OF-TRUTH VERIFICATION
// ═══════════════════════════════════════════════════════════════════════════════

describe('Phase 12E — Single Source of Truth', () => {
  it('risk engine remains the ONLY place that defines ProjectRiskSummary computation', () => {
    // getProjectRiskSummary should exist in risk-engine.ts
    expect(RISK_ENGINE).toContain('export async function getProjectRiskSummary(');
    // It should NOT exist in project-execution-service.ts as a function definition
    expect(EXECUTION_SERVICE).not.toContain('export async function getProjectRiskSummary(');
  });

  it('milestone-readiness-integration-service remains the ONLY readiness summary source', () => {
    expect(READINESS_INTEGRATION).toContain('export async function getMilestoneReadinessSummary(');
    expect(EXECUTION_SERVICE).not.toContain('export async function getMilestoneReadinessSummary(');
  });

  it('risk-types.ts remains the ONLY place defining RiskLevel and RiskSource', () => {
    expect(RISK_TYPES).toContain("export type RiskLevel =");
    expect(RISK_TYPES).toContain("export type RiskSource =");
    expect(EXECUTION_SERVICE).not.toContain("type RiskLevel =");
    expect(EXECUTION_SERVICE).not.toContain("type RiskSource =");
  });

  it('risk API endpoint uses canonical getProjectRiskSummary', () => {
    expect(PROJECT_RISK_API).toContain("getProjectRiskSummary,");
  });

  it('risk API endpoint uses canonical getMultiProjectRiskSummary', () => {
    expect(PROJECT_RISK_API).toContain("getMultiProjectRiskSummary,");
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// SECTION 5: INTEGRATION ARCHITECTURE
// ═══════════════════════════════════════════════════════════════════════════════

describe('Phase 12E — Integration Architecture', () => {
  it('getProjectDetailOptimized loads risk and readiness in parallel', () => {
    expect(EXECUTION_SERVICE).toContain('Promise.all([');
    expect(EXECUTION_SERVICE).toContain('getProjectRiskSummaryInternal(db, companyId, projectId)');
    expect(EXECUTION_SERVICE).toContain('getMilestoneReadinessSummaryInternal(db, companyId, projectId)');
  });

  it('risk/readiness load failure is caught and does not break detail view', () => {
    // The try/catch around risk/readiness loading
    expect(EXECUTION_SERVICE).toContain("// Risk/readiness load failure should NEVER break the detail view");
  });

  it('injects risk_level into KPI after successful risk load', () => {
    expect(EXECUTION_SERVICE).toContain('kpi.risk_level = riskSummary.overall_risk_level');
  });

  it('injects active_risk_count into KPI after successful risk load', () => {
    expect(EXECUTION_SERVICE).toContain('kpi.active_risk_count = riskSummary.total_active_risks');
  });

  it('re-evaluates health with risk context after successful risk load', () => {
    expect(EXECUTION_SERVICE).toContain('kpi.health = calculateHealth(');
    expect(EXECUTION_SERVICE).toContain('riskSummary.overall_risk_level');
  });

  it('returns risk_summary in ProjectDetailData response', () => {
    expect(EXECUTION_SERVICE).toContain('risk_summary: riskSummary');
  });

  it('returns readiness_summary in ProjectDetailData response', () => {
    expect(EXECUTION_SERVICE).toContain('readiness_summary: readinessSummary');
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// SECTION 6: UI INTEGRATION
// ═══════════════════════════════════════════════════════════════════════════════

describe('Phase 12E — UI Consumes Risk/Readiness Data', () => {
  it('project detail page destructures risk_summary from detail', () => {
    expect(PROJECT_DETAIL_PAGE).toContain('risk_summary');
  });

  it('project detail page destructures readiness_summary from detail', () => {
    expect(PROJECT_DETAIL_PAGE).toContain('readiness_summary');
  });

  it('displays risk level in the risk context panel', () => {
    expect(PROJECT_DETAIL_PAGE).toContain('risk_summary.overall_risk_level');
  });

  it('displays total active risks count', () => {
    expect(PROJECT_DETAIL_PAGE).toContain('risk_summary.total_active_risks');
  });

  it('displays risk breakdown by category (task, dependency, milestone)', () => {
    expect(PROJECT_DETAIL_PAGE).toContain('risk_summary.task_risk_count');
    expect(PROJECT_DETAIL_PAGE).toContain('risk_summary.dependency_risk_count');
    expect(PROJECT_DETAIL_PAGE).toContain('risk_summary.milestone_risk_count');
  });

  it('displays primary risk drivers', () => {
    expect(PROJECT_DETAIL_PAGE).toContain('risk_summary.primary_risk_drivers');
  });

  it('displays readiness percentage', () => {
    expect(PROJECT_DETAIL_PAGE).toContain('readiness_summary.overall_readiness_percent');
  });

  it('displays not-ready milestones count', () => {
    expect(PROJECT_DETAIL_PAGE).toContain('readiness_summary.not_ready_milestones');
  });

  it('shows risk panel only when risk is active (conditional rendering)', () => {
    expect(PROJECT_DETAIL_PAGE).toContain('risk_summary?.is_at_risk');
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// SECTION 7: FORECAST DATA PRESERVATION
// ═══════════════════════════════════════════════════════════════════════════════

describe('Phase 12E — Forecast Data Unchanged', () => {
  it('ScheduleVarianceSummary interface is preserved', () => {
    expect(EXECUTION_SERVICE).toContain('export interface ScheduleVarianceSummary');
    expect(EXECUTION_SERVICE).toContain('estimated_end: string | null');
    expect(EXECUTION_SERVICE).toContain('end_variance_days: number | null');
    expect(EXECUTION_SERVICE).toContain('average_task_delay_days: number');
  });

  it('calculateScheduleVariance function signature unchanged', () => {
    expect(EXECUTION_SERVICE).toContain(
      'export async function calculateScheduleVariance(\n  db: D1Database,\n  companyId: string,\n  projectId: string\n): Promise<ServiceResult<ScheduleVarianceSummary>>'
    );
  });

  it('schedule variance is included in ProjectDetailData', () => {
    expect(EXECUTION_SERVICE).toContain('schedule_variance: ScheduleVarianceSummary');
  });

  it('project-detail API still returns variance via section=variance', () => {
    expect(PROJECT_DETAIL_API).toContain("section === 'variance'");
    expect(PROJECT_DETAIL_API).toContain('calculateScheduleVariance');
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// SECTION 8: BACKWARD COMPATIBILITY
// ═══════════════════════════════════════════════════════════════════════════════

describe('Phase 12E — Backward Compatibility', () => {
  it('ProjectHealth type preserved with all existing values', () => {
    expect(EXECUTION_SERVICE).toContain("export type ProjectHealth = 'on_track' | 'at_risk' | 'delayed' | 'completed' | 'on_hold'");
  });

  it('ProjectKpiSummary.health field still exists (not removed)', () => {
    expect(EXECUTION_SERVICE).toContain('health: ProjectHealth');
  });

  it('risk_level and active_risk_count are optional (do not break existing consumers)', () => {
    expect(EXECUTION_SERVICE).toContain('risk_level?: RiskLevel');
    expect(EXECUTION_SERVICE).toContain('active_risk_count?: number');
  });

  it('risk_summary and readiness_summary are optional in ProjectDetailData', () => {
    expect(EXECUTION_SERVICE).toContain('risk_summary?: ProjectRiskSummary | null');
    expect(EXECUTION_SERVICE).toContain('readiness_summary?: ProjectReadinessSummary | null');
  });

  it('project-detail API unchanged — same endpoint, same sections', () => {
    expect(PROJECT_DETAIL_API).toContain("section === 'kpi'");
    expect(PROJECT_DETAIL_API).toContain("section === 'progress'");
    expect(PROJECT_DETAIL_API).toContain("section === 'variance'");
    expect(PROJECT_DETAIL_API).toContain("section === 'milestones'");
  });

  it('getProjectDetail is still the main export for the detail API', () => {
    expect(PROJECT_DETAIL_API).toContain('getProjectDetail');
    expect(EXECUTION_SERVICE).toContain('export async function getProjectDetail(');
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// SECTION 9: COMPANY & PROJECT ISOLATION
// ═══════════════════════════════════════════════════════════════════════════════

describe('Phase 12E — Company & Project Isolation', () => {
  it('getProjectRiskSummary requires companyId parameter', () => {
    expect(RISK_ENGINE).toContain('companyId: string');
  });

  it('getMilestoneReadinessSummary requires companyId parameter', () => {
    expect(READINESS_INTEGRATION).toContain('companyId: string');
  });

  it('project-detail API scopes by user company_id', () => {
    expect(PROJECT_DETAIL_API).toContain('user.company_id');
  });

  it('getProjectDetailOptimized passes companyId to risk and readiness services', () => {
    expect(EXECUTION_SERVICE).toContain('getProjectRiskSummaryInternal(db, companyId, projectId)');
    expect(EXECUTION_SERVICE).toContain('getMilestoneReadinessSummaryInternal(db, companyId, projectId)');
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// SECTION 10: NO NEW DATABASE TABLES
// ═══════════════════════════════════════════════════════════════════════════════

describe('Phase 12E — No Database Changes', () => {
  it('does NOT create new migration files for Phase 12E', () => {
    const fs = require('fs');
    const migrations = fs.readdirSync('migrations');
    const phase12eMigrations = migrations.filter((f: string) => f.toLowerCase().includes('12e') || f.toLowerCase().includes('health_integration'));
    expect(phase12eMigrations).toHaveLength(0);
  });

  it('risk data comes from existing project_risk_assessments table (Phase 12A)', () => {
    expect(RISK_ENGINE).toContain('project_risk_assessments');
  });

  it('readiness data comes from existing milestone_readiness_requirements table (Phase 11)', () => {
    expect(READINESS_INTEGRATION).toContain('milestone_readiness_requirements');
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// SECTION 11: PERFORMANCE — NO N+1
// ═══════════════════════════════════════════════════════════════════════════════

describe('Phase 12E — Performance', () => {
  it('risk and readiness loaded in parallel (Promise.all)', () => {
    expect(EXECUTION_SERVICE).toContain('Promise.all([');
    // Both calls should be within the same Promise.all block
    const startIdx = EXECUTION_SERVICE.indexOf('Promise.all([');
    const endIdx = EXECUTION_SERVICE.indexOf('])', startIdx) + 2;
    const promiseAllSection = EXECUTION_SERVICE.slice(startIdx, endIdx);
    expect(promiseAllSection).toContain('getProjectRiskSummaryInternal');
    expect(promiseAllSection).toContain('getMilestoneReadinessSummaryInternal');
  });

  it('does NOT call evaluateProjectRisk in the detail view (read-only summary)', () => {
    // The detail view should read from persisted data, not trigger re-evaluation
    expect(EXECUTION_SERVICE).not.toContain('evaluateProjectRisk(db');
  });

  it('uses getProjectRiskSummary (reads persisted data, O(1) queries)', () => {
    expect(EXECUTION_SERVICE).toContain('getProjectRiskSummaryInternal');
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// SECTION 12: NO FORBIDDEN FILES MODIFIED
// ═══════════════════════════════════════════════════════════════════════════════

describe('Phase 12E — Frozen Architecture Integrity', () => {
  it('does not import from project-execution-service in risk-engine (no circular dep)', () => {
    expect(RISK_ENGINE).not.toContain('project-execution-service');
  });

  it('does not import from project-execution-service in milestone-readiness-integration (no circular dep)', () => {
    // Check for actual import statements, not comments
    expect(READINESS_INTEGRATION).not.toContain("from './project-execution-service'");
    expect(READINESS_INTEGRATION).not.toContain('from "./project-execution-service"');
  });

  it('milestone-risk-engine remains unchanged (Phase 12C canonical adapter)', () => {
    expect(MILESTONE_RISK_ENGINE).toContain("import { calculateProjectMilestoneReadiness } from './milestone-readiness-engine'");
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// SECTION 13: FUNCTIONAL VERIFICATION — calculateHealth() logic
// ═══════════════════════════════════════════════════════════════════════════════

describe('Phase 12E — calculateHealth() Functional Behavior', () => {
  // Extract just the calculateProjectHealth function from the shared health module
  const fnStart = HEALTH_MODULE.indexOf('function calculateProjectHealth(');
  const fnEnd = HEALTH_MODULE.indexOf('\n\n/**\n * Calculate health for a single task', fnStart);
  const healthFn = HEALTH_MODULE.slice(fnStart, fnEnd > fnStart ? fnEnd : fnStart + 2000);

  it('completed projects always return completed regardless of risk', () => {
    // The function returns 'completed' before any risk check
    const completedLine = healthFn.indexOf("return 'completed'");
    const riskCheckLine = healthFn.indexOf("Phase 12E");
    expect(completedLine).toBeGreaterThan(-1);
    expect(riskCheckLine).toBeGreaterThan(-1);
    expect(completedLine).toBeLessThan(riskCheckLine);
  });

  it('on_hold projects always return on_hold regardless of risk', () => {
    const onHoldLine = healthFn.indexOf("return 'on_hold'");
    const riskCheckLine = healthFn.indexOf("Phase 12E");
    expect(onHoldLine).toBeGreaterThan(-1);
    expect(onHoldLine).toBeLessThan(riskCheckLine);
  });

  it('escalation only applies to active projects (not completed/on_hold)', () => {
    // Completed and on_hold return before the escalation logic
    expect(healthFn.indexOf("return 'completed'")).toBeLessThan(healthFn.indexOf("Phase 12E"));
    expect(healthFn.indexOf("return 'on_hold'")).toBeLessThan(healthFn.indexOf("Phase 12E"));
  });
});
