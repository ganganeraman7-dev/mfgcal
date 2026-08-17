/**
 * Test: Phase 12D — Project-Level Risk Aggregation
 *
 * Comprehensive tests for:
 *   A. Basic aggregation (is_at_risk, total_active_risks, levels)
 *   B. Source categorization (task_risk_count, dependency_risk_count, milestone_risk_count)
 *   C. Entity aggregation (highest_risk_entities)
 *   D. Risk drivers (primary_risk_drivers)
 *   E. Multi-project batch aggregation (getMultiProjectRiskSummary)
 *   F. Security / company isolation
 *   G. Performance / query count
 *   H. Regression (existing fields unchanged, frozen architecture preserved)
 */
import { describe, it, expect, beforeEach } from 'vitest';
import {
  buildProjectRiskSummary,
  getProjectRiskSummary,
  getMultiProjectRiskSummary,
} from '../src/lib/project-instance/risk-engine';
import {
  RISK_LEVEL_ORDER,
  maxRiskLevelFromArray,
} from '../src/lib/project-instance/risk-types';
import type {
  RiskLevel,
  RiskSource,
  RiskEntityType,
  RiskEvaluation,
  RiskDetail,
  ProjectRiskSummary,
  RiskEntityReference,
  RiskDriver,
} from '../src/lib/project-instance/risk-types';

// ─── Test Helpers ─────────────────────────────────────────────────────────────

const COMPANY_ID = 'company-1';
const PROJECT_ID = 'project-1';
const PROJECT_ID_2 = 'project-2';
const PROJECT_ID_3 = 'project-3';
const TODAY = '2026-08-17';

/** Create a risk assessment record as stored in DB */
function makeRiskRecord(overrides: Partial<{
  id: string;
  company_id: string;
  project_id: string;
  entity_type: RiskEntityType;
  entity_id: string;
  risk_level: RiskLevel;
  risk_source: RiskSource;
  risk_reason: string;
  impact_description: string | null;
  forecast_impact_days: number | null;
  is_active: number;
  detected_at: string;
  resolved_at: string | null;
}> = {}) {
  return {
    id: 'risk-' + Math.random().toString(36).slice(2, 8),
    company_id: COMPANY_ID,
    project_id: PROJECT_ID,
    entity_type: 'task' as RiskEntityType,
    entity_id: 'task-1',
    risk_level: 'medium' as RiskLevel,
    risk_source: 'overdue_task' as RiskSource,
    risk_reason: 'Task is overdue',
    impact_description: null,
    forecast_impact_days: null,
    is_active: 1,
    detected_at: '2026-08-15 10:00:00',
    resolved_at: null,
    ...overrides,
  };
}

/** Create a task record for name resolution */
function makeTaskRecord(id: string, name: string, companyId = COMPANY_ID) {
  return { id, task_name: name, company_id: companyId };
}

/** Create a RiskEvaluation for in-memory tests */
function makeEvaluation(overrides: Partial<RiskEvaluation> = {}): RiskEvaluation {
  return {
    entity_type: 'task',
    entity_id: 'task-1',
    risk_level: 'medium',
    risks: [{
      source: 'overdue_task',
      level: 'medium',
      reason: 'Task is overdue',
      impact_description: null,
      forecast_impact_days: 3,
    }],
    highest_risk: {
      source: 'overdue_task',
      level: 'medium',
      reason: 'Task is overdue',
      impact_description: null,
      forecast_impact_days: 3,
    },
    ...overrides,
  };
}

// ─── D1 Mock (Phase 12D) ─────────────────────────────────────────────────────

class Stmt {
  private sql: string;
  private params: any[] = [];
  private db: D1MockPhase12D;
  constructor(db: D1MockPhase12D, sql: string) { this.db = db; this.sql = sql; }
  bind(...args: any[]) { this.params = args; return this; }
  async first<T>(): Promise<T | null> { return this.db._query(this.sql, this.params, 'first') as any; }
  async all<T>(): Promise<{ results: T[] }> { return { results: this.db._query(this.sql, this.params, 'all') as any }; }
  async run() { this.db._query(this.sql, this.params, 'run'); return { success: true }; }
}

class D1MockPhase12D {
  public riskAssessments: any[] = [];
  public projects: any[] = [];
  public projectTasks: any[] = [];
  public queryLog: string[] = [];

  prepare(sql: string) {
    this.queryLog.push(sql.replace(/\s+/g, ' ').trim());
    return new Stmt(this, sql);
  }

  async batch(stmts: any[]) {
    for (const stmt of stmts) await stmt.run();
    return stmts.map(() => ({ success: true }));
  }

  _query(sql: string, params: any[], mode: string): any {
    const s = sql.toLowerCase().replace(/\s+/g, ' ').trim();

    // ── SELECT from projects (single) ────────────────────────────────
    if (s.includes('from projects') && s.includes('where id = ?') && s.includes('company_id = ?') && !s.includes('in (')) {
      const id = params[0];
      const companyId = params[1];
      const project = this.projects.find(p => p.id === id && p.company_id === companyId);
      if (mode === 'first') return project || null;
      return project ? [project] : [];
    }

    // ── SELECT from projects (batch IN) ──────────────────────────────
    if (s.includes('from projects') && s.includes('in (')) {
      const companyId = params[params.length - 1];
      const ids = params.slice(0, params.length - 1);
      const matched = this.projects.filter(p => ids.includes(p.id) && p.company_id === companyId);
      return matched;
    }

    // ── SELECT from project_risk_assessments (active, single project) ─
    if (s.includes('from project_risk_assessments') && s.includes('is_active = 1') && s.includes('project_id = ?') && !s.includes('in (')) {
      const projectId = params[0];
      const companyId = params[1];
      const risks = this.riskAssessments.filter(
        r => r.project_id === projectId && r.company_id === companyId && r.is_active === 1
      );
      // Sort by severity (match real query ORDER BY)
      risks.sort((a: any, b: any) => {
        const order: Record<string, number> = { critical: 5, high: 4, medium: 3, low: 2, none: 1 };
        return (order[b.risk_level] || 0) - (order[a.risk_level] || 0);
      });
      return risks;
    }

    // ── SELECT from project_risk_assessments (batch IN for multi-project) ─
    if (s.includes('from project_risk_assessments') && s.includes('is_active = 1') && s.includes('in (')) {
      const companyId = params[0];
      const projectIds = params.slice(1);
      const risks = this.riskAssessments.filter(
        r => projectIds.includes(r.project_id) && r.company_id === companyId && r.is_active === 1
      );
      risks.sort((a: any, b: any) => {
        const order: Record<string, number> = { critical: 5, high: 4, medium: 3, low: 2, none: 1 };
        return (order[b.risk_level] || 0) - (order[a.risk_level] || 0);
      });
      return risks;
    }

    // ── SELECT from project_tasks (entity name lookup) ───────────────
    if (s.includes('from project_tasks') && s.includes('in (')) {
      const companyId = params[params.length - 1];
      const ids = params.slice(0, params.length - 1);
      const matched = this.projectTasks.filter(t => ids.includes(t.id) && t.company_id === companyId);
      return matched;
    }

    // Default
    if (mode === 'first') return null;
    return [];
  }
}

// ─── Describe Blocks ──────────────────────────────────────────────────────────

describe('Phase 12D: Project-Level Risk Aggregation', () => {
  let db: D1MockPhase12D;

  beforeEach(() => {
    db = new D1MockPhase12D();
    db.projects = [
      { id: PROJECT_ID, company_id: COMPANY_ID },
      { id: PROJECT_ID_2, company_id: COMPANY_ID },
      { id: PROJECT_ID_3, company_id: COMPANY_ID },
    ];
    db.projectTasks = [
      makeTaskRecord('task-1', 'Design Review'),
      makeTaskRecord('task-2', 'Supplier Setup'),
      makeTaskRecord('task-3', 'Tooling Fabrication'),
      makeTaskRecord('milestone-1', 'T0 Gate'),
      makeTaskRecord('milestone-2', 'Production Start'),
    ];
  });

  // ═══════════════════════════════════════════════════════════════════════
  // A. Basic Aggregation
  // ═══════════════════════════════════════════════════════════════════════

  describe('A. Basic Aggregation', () => {
    it('1. no active risks → is_at_risk false, all counts zero', async () => {
      db.riskAssessments = [];
      const result = await getProjectRiskSummary(db as any, COMPANY_ID, PROJECT_ID);
      expect(result.success).toBe(true);
      const summary = result.data!;
      expect(summary.is_at_risk).toBe(false);
      expect(summary.total_active_risks).toBe(0);
      expect(summary.overall_risk_level).toBe('none');
      expect(summary.critical_risks).toBe(0);
      expect(summary.high_risks).toBe(0);
      expect(summary.medium_risks).toBe(0);
      expect(summary.low_risks).toBe(0);
      expect(summary.task_risk_count).toBe(0);
      expect(summary.dependency_risk_count).toBe(0);
      expect(summary.milestone_risk_count).toBe(0);
      expect(summary.highest_risk_entities).toEqual([]);
      expect(summary.primary_risk_drivers).toEqual([]);
    });

    it('2. one active risk → is_at_risk true, total_active_risks 1', async () => {
      db.riskAssessments = [makeRiskRecord({ risk_level: 'medium' })];
      const result = await getProjectRiskSummary(db as any, COMPANY_ID, PROJECT_ID);
      expect(result.success).toBe(true);
      const summary = result.data!;
      expect(summary.is_at_risk).toBe(true);
      expect(summary.total_active_risks).toBe(1);
      expect(summary.overall_risk_level).toBe('medium');
    });

    it('3. multiple risk levels → overall is max level', async () => {
      db.riskAssessments = [
        makeRiskRecord({ entity_id: 'task-1', risk_level: 'low', risk_source: 'approaching_deadline' }),
        makeRiskRecord({ entity_id: 'task-2', risk_level: 'high', risk_source: 'critical_path_delay' }),
        makeRiskRecord({ entity_id: 'task-3', risk_level: 'medium', risk_source: 'overdue_task' }),
      ];
      const result = await getProjectRiskSummary(db as any, COMPANY_ID, PROJECT_ID);
      const summary = result.data!;
      expect(summary.overall_risk_level).toBe('high');
      expect(summary.is_at_risk).toBe(true);
      expect(summary.total_active_risks).toBe(3);
      expect(summary.high_risks).toBe(1);
      expect(summary.medium_risks).toBe(1);
      expect(summary.low_risks).toBe(1);
    });

    it('4. is_at_risk derived correctly from overall_risk_level', async () => {
      db.riskAssessments = [makeRiskRecord({ risk_level: 'low' })];
      const result = await getProjectRiskSummary(db as any, COMPANY_ID, PROJECT_ID);
      expect(result.data!.is_at_risk).toBe(true);
    });

    it('5. total_active_risks counts all records', async () => {
      db.riskAssessments = [
        makeRiskRecord({ entity_id: 'task-1', risk_source: 'overdue_task' }),
        makeRiskRecord({ entity_id: 'task-1', risk_source: 'blocked_task' }),
        makeRiskRecord({ entity_id: 'task-2', risk_source: 'dependency_delay' }),
        makeRiskRecord({ entity_id: 'milestone-1', entity_type: 'milestone', risk_source: 'milestone_readiness' }),
      ];
      const result = await getProjectRiskSummary(db as any, COMPANY_ID, PROJECT_ID);
      expect(result.data!.total_active_risks).toBe(4);
    });
  });

  // ═══════════════════════════════════════════════════════════════════════
  // B. Source Categorization
  // ═══════════════════════════════════════════════════════════════════════

  describe('B. Source Categorization', () => {
    it('6. task risks counted correctly', async () => {
      db.riskAssessments = [
        makeRiskRecord({ risk_source: 'overdue_task' }),
        makeRiskRecord({ entity_id: 'task-2', risk_source: 'approaching_deadline' }),
        makeRiskRecord({ entity_id: 'task-3', risk_source: 'blocked_task' }),
      ];
      const result = await getProjectRiskSummary(db as any, COMPANY_ID, PROJECT_ID);
      expect(result.data!.task_risk_count).toBe(3);
      expect(result.data!.dependency_risk_count).toBe(0);
      expect(result.data!.milestone_risk_count).toBe(0);
    });

    it('7. dependency risks counted correctly', async () => {
      db.riskAssessments = [
        makeRiskRecord({ entity_id: 'task-2', risk_source: 'dependency_delay' }),
        makeRiskRecord({ entity_id: 'task-3', risk_source: 'dependency_delay' }),
      ];
      const result = await getProjectRiskSummary(db as any, COMPANY_ID, PROJECT_ID);
      expect(result.data!.dependency_risk_count).toBe(2);
      expect(result.data!.task_risk_count).toBe(0);
      expect(result.data!.milestone_risk_count).toBe(0);
    });

    it('8. milestone risks counted correctly', async () => {
      db.riskAssessments = [
        makeRiskRecord({ entity_type: 'milestone', entity_id: 'milestone-1', risk_source: 'milestone_readiness' }),
      ];
      const result = await getProjectRiskSummary(db as any, COMPANY_ID, PROJECT_ID);
      expect(result.data!.milestone_risk_count).toBe(1);
      expect(result.data!.task_risk_count).toBe(0);
      expect(result.data!.dependency_risk_count).toBe(0);
    });

    it('9. mixed sources categorized correctly', async () => {
      db.riskAssessments = [
        makeRiskRecord({ entity_id: 'task-1', risk_source: 'overdue_task' }),
        makeRiskRecord({ entity_id: 'task-1', risk_source: 'dependency_delay' }),
        makeRiskRecord({ entity_id: 'task-2', risk_source: 'critical_path_delay' }),
        makeRiskRecord({ entity_id: 'task-3', risk_source: 'forecast_variance' }),
        makeRiskRecord({ entity_type: 'milestone', entity_id: 'milestone-1', risk_source: 'milestone_readiness' }),
        makeRiskRecord({ entity_type: 'milestone', entity_id: 'milestone-2', risk_source: 'milestone_readiness' }),
      ];
      const result = await getProjectRiskSummary(db as any, COMPANY_ID, PROJECT_ID);
      const summary = result.data!;
      expect(summary.task_risk_count).toBe(3); // overdue_task + critical_path_delay + forecast_variance
      expect(summary.dependency_risk_count).toBe(1); // dependency_delay
      expect(summary.milestone_risk_count).toBe(2); // 2x milestone_readiness
      expect(summary.total_active_risks).toBe(6);
    });
  });

  // ═══════════════════════════════════════════════════════════════════════
  // C. Entity Aggregation (highest_risk_entities)
  // ═══════════════════════════════════════════════════════════════════════

  describe('C. Entity Aggregation', () => {
    it('10. multiple risks on same entity → grouped correctly', async () => {
      db.riskAssessments = [
        makeRiskRecord({ entity_id: 'task-1', risk_level: 'high', risk_source: 'overdue_task' }),
        makeRiskRecord({ entity_id: 'task-1', risk_level: 'medium', risk_source: 'dependency_delay' }),
      ];
      const result = await getProjectRiskSummary(db as any, COMPANY_ID, PROJECT_ID);
      const entities = result.data!.highest_risk_entities;
      expect(entities).toHaveLength(1);
      expect(entities[0].entity_id).toBe('task-1');
      expect(entities[0].risk_count).toBe(2);
    });

    it('11. highest level selected correctly per entity', async () => {
      db.riskAssessments = [
        makeRiskRecord({ entity_id: 'task-1', risk_level: 'medium', risk_source: 'overdue_task' }),
        makeRiskRecord({ entity_id: 'task-1', risk_level: 'high', risk_source: 'critical_path_delay' }),
      ];
      const result = await getProjectRiskSummary(db as any, COMPANY_ID, PROJECT_ID);
      const entities = result.data!.highest_risk_entities;
      expect(entities[0].risk_level).toBe('high');
      expect(entities[0].primary_source).toBe('critical_path_delay');
    });

    it('12. risk count per entity is accurate', async () => {
      db.riskAssessments = [
        makeRiskRecord({ entity_id: 'task-1', risk_source: 'overdue_task' }),
        makeRiskRecord({ entity_id: 'task-1', risk_source: 'blocked_task' }),
        makeRiskRecord({ entity_id: 'task-1', risk_source: 'dependency_delay' }),
        makeRiskRecord({ entity_id: 'task-2', risk_source: 'overdue_task' }),
      ];
      const result = await getProjectRiskSummary(db as any, COMPANY_ID, PROJECT_ID);
      const entities = result.data!.highest_risk_entities;
      const entity1 = entities.find(e => e.entity_id === 'task-1');
      const entity2 = entities.find(e => e.entity_id === 'task-2');
      expect(entity1!.risk_count).toBe(3);
      expect(entity2!.risk_count).toBe(1);
    });

    it('13. primary source is the source of highest-level risk', async () => {
      db.riskAssessments = [
        makeRiskRecord({ entity_id: 'task-1', risk_level: 'low', risk_source: 'approaching_deadline' }),
        makeRiskRecord({ entity_id: 'task-1', risk_level: 'critical', risk_source: 'critical_path_delay' }),
      ];
      const result = await getProjectRiskSummary(db as any, COMPANY_ID, PROJECT_ID);
      const entities = result.data!.highest_risk_entities;
      expect(entities[0].primary_source).toBe('critical_path_delay');
    });

    it('14. entity names resolved from project_tasks', async () => {
      db.riskAssessments = [
        makeRiskRecord({ entity_id: 'task-1', risk_source: 'overdue_task' }),
        makeRiskRecord({ entity_type: 'milestone', entity_id: 'milestone-1', risk_source: 'milestone_readiness' }),
      ];
      const result = await getProjectRiskSummary(db as any, COMPANY_ID, PROJECT_ID);
      const entities = result.data!.highest_risk_entities;
      const task = entities.find(e => e.entity_id === 'task-1');
      const milestone = entities.find(e => e.entity_id === 'milestone-1');
      expect(task!.entity_name).toBe('Design Review');
      expect(milestone!.entity_name).toBe('T0 Gate');
    });

    it('14b. highest_risk_entities bounded to top 5', async () => {
      db.riskAssessments = [];
      for (let i = 1; i <= 8; i++) {
        const taskId = `task-extra-${i}`;
        db.projectTasks.push(makeTaskRecord(taskId, `Task ${i}`));
        db.riskAssessments.push(makeRiskRecord({ entity_id: taskId, risk_source: 'overdue_task' }));
      }
      const result = await getProjectRiskSummary(db as any, COMPANY_ID, PROJECT_ID);
      expect(result.data!.highest_risk_entities.length).toBeLessThanOrEqual(5);
    });

    it('14c. entities sorted by risk level descending then risk count descending', async () => {
      db.riskAssessments = [
        makeRiskRecord({ entity_id: 'task-1', risk_level: 'medium', risk_source: 'overdue_task' }),
        makeRiskRecord({ entity_id: 'task-2', risk_level: 'high', risk_source: 'critical_path_delay' }),
        makeRiskRecord({ entity_id: 'task-3', risk_level: 'medium', risk_source: 'overdue_task' }),
        makeRiskRecord({ entity_id: 'task-3', risk_level: 'medium', risk_source: 'dependency_delay' }),
      ];
      const result = await getProjectRiskSummary(db as any, COMPANY_ID, PROJECT_ID);
      const entities = result.data!.highest_risk_entities;
      // task-2 first (high), then task-3 (medium, count=2), then task-1 (medium, count=1)
      expect(entities[0].entity_id).toBe('task-2');
      expect(entities[1].entity_id).toBe('task-3');
      expect(entities[2].entity_id).toBe('task-1');
    });
  });

  // ═══════════════════════════════════════════════════════════════════════
  // D. Primary Risk Drivers
  // ═══════════════════════════════════════════════════════════════════════

  describe('D. Primary Risk Drivers', () => {
    it('15. primary risk drivers include entity context', async () => {
      db.riskAssessments = [
        makeRiskRecord({
          entity_id: 'task-1',
          risk_level: 'high',
          risk_source: 'critical_path_delay',
          risk_reason: 'Task "Design Review" is 5 days overdue',
          impact_description: 'Critical path delay',
          forecast_impact_days: 5,
        }),
      ];
      const result = await getProjectRiskSummary(db as any, COMPANY_ID, PROJECT_ID);
      const drivers = result.data!.primary_risk_drivers;
      expect(drivers).toHaveLength(1);
      expect(drivers[0].source).toBe('critical_path_delay');
      expect(drivers[0].level).toBe('high');
      expect(drivers[0].reason).toBe('Task "Design Review" is 5 days overdue');
      expect(drivers[0].entity_type).toBe('task');
      expect(drivers[0].entity_id).toBe('task-1');
      expect(drivers[0].entity_name).toBe('Design Review');
      expect(drivers[0].impact_description).toBe('Critical path delay');
      expect(drivers[0].forecast_impact_days).toBe(5);
    });

    it('16. bounded driver list (max 5)', async () => {
      db.riskAssessments = [];
      for (let i = 1; i <= 8; i++) {
        const taskId = `task-extra-${i}`;
        db.projectTasks.push(makeTaskRecord(taskId, `Task ${i}`));
        db.riskAssessments.push(makeRiskRecord({
          entity_id: taskId,
          risk_source: 'overdue_task',
          risk_reason: `Task ${i} is overdue`,
        }));
      }
      const result = await getProjectRiskSummary(db as any, COMPANY_ID, PROJECT_ID);
      expect(result.data!.primary_risk_drivers.length).toBeLessThanOrEqual(5);
    });

    it('17. correct severity ordering', async () => {
      db.riskAssessments = [
        makeRiskRecord({ entity_id: 'task-1', risk_level: 'low', risk_source: 'approaching_deadline', risk_reason: 'Low risk' }),
        makeRiskRecord({ entity_id: 'task-2', risk_level: 'critical', risk_source: 'critical_path_delay', risk_reason: 'Critical risk' }),
        makeRiskRecord({ entity_id: 'task-3', risk_level: 'high', risk_source: 'overdue_task', risk_reason: 'High risk' }),
      ];
      const result = await getProjectRiskSummary(db as any, COMPANY_ID, PROJECT_ID);
      const drivers = result.data!.primary_risk_drivers;
      expect(drivers[0].level).toBe('critical');
      expect(drivers[1].level).toBe('high');
      expect(drivers[2].level).toBe('low');
    });
  });

  // ═══════════════════════════════════════════════════════════════════════
  // E. Multi-Project Batch Aggregation
  // ═══════════════════════════════════════════════════════════════════════

  describe('E. Multi-Project Batch Aggregation', () => {
    it('18. multiple projects return per-project summaries', async () => {
      db.riskAssessments = [
        makeRiskRecord({ project_id: PROJECT_ID, entity_id: 'task-1', risk_level: 'high' }),
        makeRiskRecord({ project_id: PROJECT_ID_2, entity_id: 'task-2', risk_level: 'low' }),
      ];
      const result = await getMultiProjectRiskSummary(db as any, COMPANY_ID, [PROJECT_ID, PROJECT_ID_2]);
      expect(result.success).toBe(true);
      const data = result.data!;
      expect(data[PROJECT_ID]).toBeDefined();
      expect(data[PROJECT_ID_2]).toBeDefined();
      expect(data[PROJECT_ID].overall_risk_level).toBe('high');
      expect(data[PROJECT_ID_2].overall_risk_level).toBe('low');
    });

    it('19. empty project (no risks) → is_at_risk false', async () => {
      db.riskAssessments = [];
      const result = await getMultiProjectRiskSummary(db as any, COMPANY_ID, [PROJECT_ID]);
      expect(result.success).toBe(true);
      const summary = result.data![PROJECT_ID];
      expect(summary.is_at_risk).toBe(false);
      expect(summary.total_active_risks).toBe(0);
    });

    it('20. mixed project risk levels aggregated independently', async () => {
      db.riskAssessments = [
        makeRiskRecord({ project_id: PROJECT_ID, entity_id: 'task-1', risk_level: 'critical', risk_source: 'critical_path_delay' }),
        makeRiskRecord({ project_id: PROJECT_ID_2, entity_id: 'task-2', risk_level: 'medium', risk_source: 'overdue_task' }),
        makeRiskRecord({ project_id: PROJECT_ID_3, entity_id: 'task-3', risk_level: 'low', risk_source: 'approaching_deadline' }),
      ];
      const result = await getMultiProjectRiskSummary(db as any, COMPANY_ID, [PROJECT_ID, PROJECT_ID_2, PROJECT_ID_3]);
      const data = result.data!;
      expect(data[PROJECT_ID].overall_risk_level).toBe('critical');
      expect(data[PROJECT_ID_2].overall_risk_level).toBe('medium');
      expect(data[PROJECT_ID_3].overall_risk_level).toBe('low');
    });

    it('21. project grouping is correct (no cross-contamination)', async () => {
      db.riskAssessments = [
        makeRiskRecord({ project_id: PROJECT_ID, entity_id: 'task-1', risk_source: 'overdue_task' }),
        makeRiskRecord({ project_id: PROJECT_ID, entity_id: 'task-2', risk_source: 'blocked_task' }),
        makeRiskRecord({ project_id: PROJECT_ID_2, entity_id: 'task-3', risk_source: 'dependency_delay' }),
      ];
      const result = await getMultiProjectRiskSummary(db as any, COMPANY_ID, [PROJECT_ID, PROJECT_ID_2]);
      const data = result.data!;
      expect(data[PROJECT_ID].total_active_risks).toBe(2);
      expect(data[PROJECT_ID].task_risk_count).toBe(2);
      expect(data[PROJECT_ID].dependency_risk_count).toBe(0);
      expect(data[PROJECT_ID_2].total_active_risks).toBe(1);
      expect(data[PROJECT_ID_2].dependency_risk_count).toBe(1);
      expect(data[PROJECT_ID_2].task_risk_count).toBe(0);
    });

    it('22. company isolation — only returns company projects', async () => {
      // Add a project from another company
      db.projects.push({ id: 'other-project', company_id: 'other-company' });
      db.riskAssessments = [
        makeRiskRecord({ project_id: 'other-project', company_id: 'other-company', risk_level: 'critical' }),
      ];
      const result = await getMultiProjectRiskSummary(db as any, COMPANY_ID, ['other-project', PROJECT_ID]);
      const data = result.data!;
      // other-project should not appear (belongs to different company)
      expect(data['other-project']).toBeUndefined();
      expect(data[PROJECT_ID]).toBeDefined();
    });

    it('22b. empty project_ids array returns empty result', async () => {
      const result = await getMultiProjectRiskSummary(db as any, COMPANY_ID, []);
      expect(result.success).toBe(true);
      expect(result.data).toEqual({});
    });
  });

  // ═══════════════════════════════════════════════════════════════════════
  // F. Security / Company Isolation
  // ═══════════════════════════════════════════════════════════════════════

  describe('F. Security', () => {
    it('23. cross-company project returns not found', async () => {
      db.projects = [{ id: PROJECT_ID, company_id: 'other-company' }];
      const result = await getProjectRiskSummary(db as any, COMPANY_ID, PROJECT_ID);
      expect(result.success).toBe(false);
      expect(result.error).toContain('not found');
    });

    it('24. invalid project returns not found', async () => {
      const result = await getProjectRiskSummary(db as any, COMPANY_ID, 'nonexistent');
      expect(result.success).toBe(false);
      expect(result.error).toContain('not found');
    });

    it('25. entity names isolated by company_id', async () => {
      // Add a task belonging to another company with same ID
      db.projectTasks = [
        { id: 'task-1', task_name: 'Correct Name', company_id: COMPANY_ID },
      ];
      // This task belongs to different company — should NOT resolve
      db.projectTasks.push({ id: 'task-secret', task_name: 'Secret Task', company_id: 'other-company' });

      db.riskAssessments = [
        makeRiskRecord({ entity_id: 'task-1' }),
        makeRiskRecord({ entity_id: 'task-secret', risk_source: 'blocked_task' }),
      ];
      const result = await getProjectRiskSummary(db as any, COMPANY_ID, PROJECT_ID);
      const entities = result.data!.highest_risk_entities;
      const resolved = entities.find(e => e.entity_id === 'task-1');
      const unresolved = entities.find(e => e.entity_id === 'task-secret');
      expect(resolved!.entity_name).toBe('Correct Name');
      expect(unresolved!.entity_name).toBe('Unknown'); // Can't resolve cross-company
    });
  });

  // ═══════════════════════════════════════════════════════════════════════
  // G. Performance / Query Count
  // ═══════════════════════════════════════════════════════════════════════

  describe('G. Performance', () => {
    it('26. single-project summary uses ≤ 3 queries (project check + risks + names)', async () => {
      db.riskAssessments = [
        makeRiskRecord({ entity_id: 'task-1', risk_source: 'overdue_task' }),
      ];
      db.queryLog = [];
      await getProjectRiskSummary(db as any, COMPANY_ID, PROJECT_ID);
      // Expected: 1 project check + 1 risks query + 1 entity names query = 3 max
      expect(db.queryLog.length).toBeLessThanOrEqual(3);
    });

    it('27. multi-project batch uses ≤ 3 queries (project check + risks + names)', async () => {
      db.riskAssessments = [
        makeRiskRecord({ project_id: PROJECT_ID, entity_id: 'task-1' }),
        makeRiskRecord({ project_id: PROJECT_ID_2, entity_id: 'task-2' }),
      ];
      db.queryLog = [];
      await getMultiProjectRiskSummary(db as any, COMPANY_ID, [PROJECT_ID, PROJECT_ID_2]);
      // Expected: 1 projects validation + 1 risks IN query + 1 entity names query = 3 max
      expect(db.queryLog.length).toBeLessThanOrEqual(3);
    });

    it('28. no N+1 — one query per project NOT generated', async () => {
      db.riskAssessments = [];
      for (let i = 1; i <= 10; i++) {
        const pid = `project-perf-${i}`;
        db.projects.push({ id: pid, company_id: COMPANY_ID });
        db.riskAssessments.push(makeRiskRecord({ project_id: pid, entity_id: `task-perf-${i}` }));
        db.projectTasks.push(makeTaskRecord(`task-perf-${i}`, `Perf Task ${i}`));
      }
      db.queryLog = [];
      const projectIds = Array.from({ length: 10 }, (_, i) => `project-perf-${i + 1}`);
      await getMultiProjectRiskSummary(db as any, COMPANY_ID, projectIds);
      // Should NOT be 10+ queries (one per project)
      // Should be: 1 (validate projects) + 1 (all risks) + 1 (entity names) = 3
      expect(db.queryLog.length).toBeLessThanOrEqual(3);
    });
  });

  // ═══════════════════════════════════════════════════════════════════════
  // H. Regression
  // ═══════════════════════════════════════════════════════════════════════

  describe('H. Regression', () => {
    it('29. existing ProjectRiskSummary fields still present and correct', async () => {
      db.riskAssessments = [
        makeRiskRecord({ entity_id: 'task-1', risk_level: 'high', risk_source: 'overdue_task', risk_reason: 'Task overdue' }),
        makeRiskRecord({ entity_type: 'milestone', entity_id: 'milestone-1', risk_level: 'medium', risk_source: 'milestone_readiness', risk_reason: 'Milestone not ready' }),
      ];
      const result = await getProjectRiskSummary(db as any, COMPANY_ID, PROJECT_ID);
      const summary = result.data!;

      // All pre-12D fields
      expect(summary.project_id).toBe(PROJECT_ID);
      expect(summary.overall_risk_level).toBe('high');
      expect(summary.tasks_at_risk).toBe(1);
      expect(summary.milestones_at_risk).toBe(1);
      expect(summary.critical_risks).toBe(0);
      expect(summary.high_risks).toBe(1);
      expect(summary.medium_risks).toBe(1);
      expect(summary.low_risks).toBe(0);
      expect(summary.top_risks).toHaveLength(2);
      expect(summary.risk_explanation).toBeDefined();
      expect(summary.risk_explanation.length).toBeGreaterThan(0);
      expect(summary.evaluated_at).toBeDefined();
    });

    it('30. buildProjectRiskSummary (in-memory) preserves existing behavior', () => {
      const evaluations: RiskEvaluation[] = [
        makeEvaluation({ entity_id: 'task-1', risk_level: 'high', risks: [{ source: 'overdue_task', level: 'high', reason: 'Overdue', impact_description: null, forecast_impact_days: 5 }], highest_risk: { source: 'overdue_task', level: 'high', reason: 'Overdue', impact_description: null, forecast_impact_days: 5 } }),
        makeEvaluation({ entity_id: 'task-2', risk_level: 'none', risks: [], highest_risk: null }),
      ];
      const summary = buildProjectRiskSummary(PROJECT_ID, evaluations, TODAY);
      expect(summary.project_id).toBe(PROJECT_ID);
      expect(summary.overall_risk_level).toBe('high');
      expect(summary.tasks_at_risk).toBe(1);
      expect(summary.evaluated_at).toBe(TODAY);
      // 12D fields also present
      expect(summary.is_at_risk).toBe(true);
      expect(summary.total_active_risks).toBe(1);
      expect(summary.task_risk_count).toBe(1);
    });

    it('31. existing top_risks format unchanged', async () => {
      db.riskAssessments = [
        makeRiskRecord({
          entity_id: 'task-1',
          risk_level: 'high',
          risk_source: 'critical_path_delay',
          risk_reason: 'Critical task overdue',
          impact_description: 'Blocks project',
          forecast_impact_days: 7,
        }),
      ];
      const result = await getProjectRiskSummary(db as any, COMPANY_ID, PROJECT_ID);
      const topRisk = result.data!.top_risks[0];
      expect(topRisk.source).toBe('critical_path_delay');
      expect(topRisk.level).toBe('high');
      expect(topRisk.reason).toBe('Critical task overdue');
      expect(topRisk.impact_description).toBe('Blocks project');
      expect(topRisk.forecast_impact_days).toBe(7);
    });

    it('32. resolved risks NOT included in aggregation', async () => {
      db.riskAssessments = [
        makeRiskRecord({ entity_id: 'task-1', risk_level: 'critical', is_active: 1 }),
        makeRiskRecord({ entity_id: 'task-2', risk_level: 'high', is_active: 0, resolved_at: '2026-08-16' }),
      ];
      const result = await getProjectRiskSummary(db as any, COMPANY_ID, PROJECT_ID);
      const summary = result.data!;
      // Only the active risk should count
      expect(summary.total_active_risks).toBe(1);
      expect(summary.overall_risk_level).toBe('critical');
      expect(summary.high_risks).toBe(0);
    });
  });

  // ═══════════════════════════════════════════════════════════════════════
  // I. Additional Edge Cases
  // ═══════════════════════════════════════════════════════════════════════

  describe('I. Additional Edge Cases', () => {
    it('entity name not found → shows Unknown', async () => {
      db.riskAssessments = [
        makeRiskRecord({ entity_id: 'nonexistent-task', risk_source: 'overdue_task' }),
      ];
      const result = await getProjectRiskSummary(db as any, COMPANY_ID, PROJECT_ID);
      const entities = result.data!.highest_risk_entities;
      expect(entities[0].entity_name).toBe('Unknown');
    });

    it('all source types represented in a single project', async () => {
      db.riskAssessments = [
        makeRiskRecord({ entity_id: 'task-1', risk_source: 'overdue_task', risk_level: 'medium' }),
        makeRiskRecord({ entity_id: 'task-1', risk_source: 'approaching_deadline', risk_level: 'low' }),
        makeRiskRecord({ entity_id: 'task-2', risk_source: 'blocked_task', risk_level: 'high' }),
        makeRiskRecord({ entity_id: 'task-2', risk_source: 'critical_path_delay', risk_level: 'critical' }),
        makeRiskRecord({ entity_id: 'task-3', risk_source: 'forecast_variance', risk_level: 'low' }),
        makeRiskRecord({ entity_id: 'task-3', risk_source: 'dependency_delay', risk_level: 'medium' }),
        makeRiskRecord({ entity_type: 'milestone', entity_id: 'milestone-1', risk_source: 'milestone_readiness', risk_level: 'high' }),
      ];
      const result = await getProjectRiskSummary(db as any, COMPANY_ID, PROJECT_ID);
      const summary = result.data!;
      expect(summary.task_risk_count).toBe(5); // overdue + approaching + blocked + critical_path + forecast
      expect(summary.dependency_risk_count).toBe(1);
      expect(summary.milestone_risk_count).toBe(1);
      expect(summary.total_active_risks).toBe(7);
      expect(summary.overall_risk_level).toBe('critical');
    });

    it('buildProjectRiskSummary with milestone evaluations', () => {
      const evaluations: RiskEvaluation[] = [
        makeEvaluation({
          entity_type: 'milestone',
          entity_id: 'milestone-1',
          risk_level: 'high',
          risks: [{
            source: 'milestone_readiness',
            level: 'high',
            reason: 'Milestone not ready',
            impact_description: null,
            forecast_impact_days: null,
          }],
          highest_risk: {
            source: 'milestone_readiness',
            level: 'high',
            reason: 'Milestone not ready',
            impact_description: null,
            forecast_impact_days: null,
          },
        }),
      ];
      const summary = buildProjectRiskSummary(PROJECT_ID, evaluations, TODAY);
      expect(summary.milestone_risk_count).toBe(1);
      expect(summary.milestones_at_risk).toBe(1);
      expect(summary.task_risk_count).toBe(0);
    });

    it('buildProjectRiskSummary with dependency_delay evaluations', () => {
      const evaluations: RiskEvaluation[] = [
        makeEvaluation({
          entity_id: 'task-2',
          risk_level: 'medium',
          risks: [{
            source: 'dependency_delay',
            level: 'medium',
            reason: 'Predecessor at risk',
            impact_description: 'Propagated from upstream',
            forecast_impact_days: null,
          }],
          highest_risk: {
            source: 'dependency_delay',
            level: 'medium',
            reason: 'Predecessor at risk',
            impact_description: 'Propagated from upstream',
            forecast_impact_days: null,
          },
        }),
      ];
      const summary = buildProjectRiskSummary(PROJECT_ID, evaluations, TODAY);
      expect(summary.dependency_risk_count).toBe(1);
      expect(summary.task_risk_count).toBe(0);
    });
  });
});
