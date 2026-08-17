/**
 * Test: Phase 11F — Milestone Readiness E2E UAT
 *
 * Comprehensive end-to-end user acceptance tests covering the complete milestone
 * readiness lifecycle. Combines Phase 11B engine, Phase 11C rules, and Phase 11E
 * integration patterns into a unified UAT suite.
 *
 * UAT Demo Project: Sheet Metal Tool Trial
 *   - T0 Trial milestone (first tool trial)
 *   - T1 Trial milestone (production validation)
 *   - Activities: Rough Machining, Finish Machining, Heat Treatment, Tool Assembly, Trial Preparation
 *
 * Sections:
 *   3. Milestone Configuration
 *   4. Basic Readiness Calculation
 *   5. Optional Requirements
 *   6. Approval Criteria
 *   7. Evidence Criteria
 *   8. Readiness Rules
 *   9. Activity Execution Triggers
 *   10. Notifications
 *   11. My Work Context
 *   12. Risk/KPI Integration
 *   13. Dashboard Summary
 *   14. Timeline/Audit Events
 *   15. Dependency Interaction
 *   16. Multi-Milestone Isolation
 *   17. Negative Cases
 *   18. Refresh/Persistence
 *   19. Performance
 */
import { describe, it, expect, beforeEach } from 'vitest';
import {
  calculateMilestoneReadiness,
  calculateProjectMilestoneReadiness,
  evaluateRequirement,
  identifyBlockingRequirements,
} from '../src/lib/project-instance/milestone-readiness-engine';
import {
  createRequirement,
  listMilestoneRequirements,
  deleteRequirement,
} from '../src/lib/project-instance/milestone-readiness-requirement-service';
import {
  createRule,
  resolveEffectiveRules,
} from '../src/lib/project-instance/milestone-readiness-rule-service';
import {
  evaluateReadinessAfterMutation,
  getMilestoneReadinessSummary,
  getReadinessRiskIndicators,
  getWorkItemReadinessContext,
  batchGetWorkItemReadinessContext,
} from '../src/lib/project-instance/milestone-readiness-integration-service';

// ─── D1 Mock for Phase 11F E2E UAT ───────────────────────────────────────────

class Stmt {
  private sql: string;
  private params: any[] = [];
  private db: UATD1Mock;
  constructor(db: UATD1Mock, sql: string) { this.db = db; this.sql = sql; }
  bind(...args: any[]) { this.params = args; return this; }
  async first<T>(): Promise<T | null> { return this.db._query(this.sql, this.params, 'first') as any; }
  async all<T>(): Promise<{ results: T[] }> { return { results: this.db._query(this.sql, this.params, 'all') as any }; }
  async run() { this.db._query(this.sql, this.params, 'run'); return { success: true }; }
}

interface MockTask {
  id: string;
  company_id: string;
  project_id: string;
  task_name: string;
  is_milestone: number;
  status: string;
  sort_order: number;
  sequence_no: number;
}

interface MockProject {
  id: string;
  company_id: string;
  project_name: string;
  created_by: string;
}

interface MockRequirement {
  id: string;
  company_id: string;
  project_id: string;
  milestone_task_id: string;
  required_task_id: string;
  requirement_type: 'required' | 'optional';
  completion_criteria: 'completed' | 'approved' | 'evidence_submitted';
  sort_order: number;
  notes: string | null;
  is_active: number;
  created_by: string;
  updated_by: string;
  created_at: string;
  updated_at: string;
}

interface MockRule {
  id: string;
  company_id: string;
  project_id: string | null;
  milestone_task_id: string | null;
  rule_type: string;
  rule_value: string;
  requirement_id: string | null;
  sort_order: number;
  is_active: number;
  created_by: string;
  updated_by: string;
  created_at: string;
  updated_at: string;
}

interface MockApproval {
  task_id: string;
  company_id: string;
  status: string;
  requested_at: string;
}

interface MockEvidence {
  task_id: string;
  company_id: string;
  is_required: number;
  is_satisfied: number;
}

interface MockUser {
  id: string;
  company_id: string;
  email: string;
  name: string;
  access_type: string;
  is_active: number;
}

interface MockReadinessState {
  id: string;
  company_id: string;
  project_id: string;
  milestone_task_id: string;
  readiness_percent: number;
  is_ready: number;
  required_total: number;
  required_completed: number;
  optional_total: number;
  optional_completed: number;
  configuration_state: string;
  last_notified_at: string | null;
  last_transition_type: string | null;
  last_evaluated_at: string;
  created_at?: string;
  updated_at?: string;
}

class UATD1Mock {
  public projects: MockProject[] = [];
  public tasks: MockTask[] = [];
  public requirements: MockRequirement[] = [];
  public rules: MockRule[] = [];
  public approvals: MockApproval[] = [];
  public evidenceRequirements: MockEvidence[] = [];
  public users: MockUser[] = [];
  public readinessState: MockReadinessState[] = [];
  public auditLogs: any[] = [];
  public timelineEvents: any[] = [];
  public communications: any[] = [];
  public communicationRecipients: any[] = [];
  public emailQueue: any[] = [];
  public queryCount: number = 0;

  prepare(sql: string) { return new Stmt(this, sql); }

  batch(stmts: any[]): Promise<any[]> {
    return Promise.all(stmts.map((s: any) => s.run()));
  }

  _query(sql: string, params: any[], mode: string): any {
    this.queryCount++;
    const s = sql.toLowerCase().replace(/\s+/g, ' ').trim();

    // ══════════════════════════════════════════════════════════════════════
    // INSERT handlers
    // ══════════════════════════════════════════════════════════════════════

    if (s.includes('insert into audit_logs')) {
      this.auditLogs.push({ params });
      return null;
    }

    if (s.includes('insert into milestone_readiness_requirements')) {
      // Duplicate check is done by service before insert; just store
      const row: MockRequirement = {
        id: params[0],
        company_id: params[1],
        project_id: params[2],
        milestone_task_id: params[3],
        required_task_id: params[4],
        requirement_type: params[5],
        completion_criteria: params[6],
        sort_order: params[7] ?? 0,
        notes: params[8] ?? null,
        is_active: 1,
        created_by: params[9],
        updated_by: params[10],
        created_at: params[11],
        updated_at: params[12],
      };
      this.requirements.push(row);
      return null;
    }

    if (s.includes('insert into milestone_readiness_rules')) {
      // UNIQUE check: same company + project + milestone + rule_type + requirement_id
      const existing = this.rules.find(r =>
        r.company_id === params[1] &&
        (r.project_id || '') === (params[2] || '') &&
        (r.milestone_task_id || '') === (params[3] || '') &&
        r.rule_type === params[4] &&
        (r.requirement_id || '') === (params[6] || '') &&
        r.is_active === 1
      );
      if (existing) {
        throw new Error('UNIQUE constraint failed');
      }
      const row: MockRule = {
        id: params[0],
        company_id: params[1],
        project_id: params[2],
        milestone_task_id: params[3],
        rule_type: params[4],
        rule_value: params[5],
        requirement_id: params[6],
        sort_order: params[7] ?? 0,
        is_active: 1,
        created_by: params[8],
        updated_by: params[9],
        created_at: params[10],
        updated_at: params[11],
      };
      this.rules.push(row);
      return null;
    }

    if (s.includes('insert into project_timeline_events')) {
      this.timelineEvents.push({
        id: params[0], company_id: params[1], project_id: params[2],
        task_id: params[3], event_type: params[4], event_title: params[5],
        event_description: params[6], event_data: params[7],
        performed_by: params[8], performed_by_name: params[9], performed_at: params[10],
      });
      return null;
    }

    if (s.includes('insert into activity_communications')) {
      this.communications.push({
        id: params[0], company_id: params[1], project_id: params[2],
        task_id: params[3], communication_type: 'milestone_readiness',
        subject: params[4], message: params[5],
        idempotency_key: params[6], sent_by: 'system',
      });
      return null;
    }

    if (s.includes('insert into activity_communication_recipients')) {
      this.communicationRecipients.push({
        id: params[0], communication_id: params[1],
        recipient_user_id: params[2], created_at: params[3],
      });
      return null;
    }

    if (s.includes('insert into email_queue')) {
      this.emailQueue.push({
        id: params[0], company_id: params[1], recipient_email: params[2],
        email_type: 'milestone_readiness', subject: params[3], body_html: params[5],
      });
      return null;
    }

    if (s.includes('insert into milestone_readiness_state')) {
      // Handle UPSERT
      const existing = this.readinessState.find(
        r => r.company_id === params[1] && r.project_id === params[2] && r.milestone_task_id === params[3]
      );
      if (existing) {
        existing.readiness_percent = params[4];
        existing.is_ready = params[5];
        existing.required_total = params[6];
        existing.required_completed = params[7];
        existing.optional_total = params[8];
        existing.optional_completed = params[9];
        existing.configuration_state = params[10];
        if (params[11]) existing.last_notified_at = params[11];
        if (params[12]) existing.last_transition_type = params[12];
        existing.last_evaluated_at = params[13];
        existing.updated_at = params[15];
      } else {
        this.readinessState.push({
          id: params[0], company_id: params[1], project_id: params[2],
          milestone_task_id: params[3], readiness_percent: params[4],
          is_ready: params[5], required_total: params[6], required_completed: params[7],
          optional_total: params[8], optional_completed: params[9],
          configuration_state: params[10], last_notified_at: params[11],
          last_transition_type: params[12], last_evaluated_at: params[13],
          created_at: params[14], updated_at: params[15],
        });
      }
      return null;
    }

    // ══════════════════════════════════════════════════════════════════════
    // UPDATE handlers
    // ══════════════════════════════════════════════════════════════════════

    if (s.startsWith('update milestone_readiness_state')) {
      if (s.includes('last_evaluated_at')) {
        const state = this.readinessState.find(
          r => r.company_id === params[2] && r.project_id === params[3] && r.milestone_task_id === params[4]
        );
        if (state) {
          state.last_evaluated_at = params[0];
          state.updated_at = params[1];
        }
      }
      return null;
    }

    if (s.includes('update milestone_readiness_requirements') && s.includes('is_active = 0')) {
      // Soft delete
      const id = params[params.length - 2] || params[1];
      const companyId = params[params.length - 1] || params[2];
      const row = this.requirements.find(r => r.id === id && r.company_id === companyId);
      if (row) {
        row.is_active = 0;
        row.updated_by = params[0];
      }
      return null;
    }

    if (s.startsWith('update activity_communication')) {
      return null;
    }

    // ══════════════════════════════════════════════════════════════════════
    // SELECT handlers
    // ══════════════════════════════════════════════════════════════════════

    // ── activity_communications idempotency check ─────────────────────
    if (s.includes('from activity_communications') && s.includes('idempotency_key')) {
      const results = this.communications.filter(c => c.idempotency_key === params[0]);
      return mode === 'first' ? (results[0] || null) : results;
    }

    // ── milestone_readiness_state ─────────────────────────────────────
    if (s.includes('from milestone_readiness_state') && s.includes('where')) {
      let results = this.readinessState;
      if (s.includes('milestone_task_id in')) {
        const companyId = params[0];
        const milestoneIds = params.slice(1);
        results = results.filter(r => r.company_id === companyId && milestoneIds.includes(r.milestone_task_id));
      } else if (params.length >= 2) {
        results = results.filter(r => r.company_id === params[0] && r.project_id === params[1]);
      }
      return mode === 'first' ? (results[0] || null) : results;
    }

    // ── milestone_readiness_rules: duplicate check (COALESCE) ─────────
    if (s.includes('from milestone_readiness_rules') && s.includes('coalesce')) {
      const companyId = params[0];
      const projectIdCoalesced = params[1];
      const milestoneCoalesced = params[2];
      const ruleType = params[3];
      const reqIdCoalesced = params[4];
      const row = this.rules.find(r =>
        r.company_id === companyId &&
        (r.project_id || '') === projectIdCoalesced &&
        (r.milestone_task_id || '') === milestoneCoalesced &&
        r.rule_type === ruleType &&
        (r.requirement_id || '') === reqIdCoalesced &&
        r.is_active === 1
      );
      return mode === 'first' ? (row || null) : (row ? [row] : []);
    }

    // ── milestone_readiness_rules: resolution (resolveEffectiveRules) ──
    if (s.includes('from milestone_readiness_rules') && s.includes('is_active = 1') && s.includes('project_id is null or project_id = ?') && !s.includes('in (')) {
      const companyId = params[0];
      const projectId = params[1];
      const milestoneTaskId = params[2];
      const rows = this.rules.filter(r =>
        r.company_id === companyId &&
        r.is_active === 1 &&
        (r.project_id === null || r.project_id === projectId) &&
        (r.milestone_task_id === null || r.milestone_task_id === milestoneTaskId)
      );
      return rows;
    }

    // ── milestone_readiness_rules: batch resolution (batchResolveEffectiveRules) ──
    if (s.includes('from milestone_readiness_rules') && s.includes('is_active = 1') && s.includes('in (')) {
      const companyId = params[0];
      const projectId = params[1];
      const milestoneIds = params.slice(2);
      const rows = this.rules.filter(r =>
        r.company_id === companyId &&
        r.is_active === 1 &&
        (r.project_id === null || r.project_id === projectId) &&
        (r.milestone_task_id === null || milestoneIds.includes(r.milestone_task_id))
      );
      return rows;
    }

    // ── milestone_readiness_rules: by id + company_id ─────────────────
    if (s.includes('from milestone_readiness_rules') && s.includes('where id = ?') && s.includes('company_id = ?')) {
      const id = params[0];
      const companyId = params[1];
      const row = this.rules.find(r => r.id === id && r.company_id === companyId);
      return mode === 'first' ? (row || null) : (row ? [row] : []);
    }

    // ── milestone_readiness_requirements: duplicate check (by project+milestone+task+company) ──
    if (s.includes('from milestone_readiness_requirements') && s.includes('project_id = ?') && s.includes('milestone_task_id = ?') && s.includes('required_task_id = ?') && s.includes('company_id = ?') && !s.includes('is_active')) {
      const projectId = params[0];
      const milestoneTaskId = params[1];
      const requiredTaskId = params[2];
      const companyId = params[3];
      const row = this.requirements.find(r =>
        r.project_id === projectId && r.milestone_task_id === milestoneTaskId &&
        r.required_task_id === requiredTaskId && r.company_id === companyId && r.is_active === 1
      );
      return mode === 'first' ? (row ? { id: row.id } : null) : (row ? [{ id: row.id }] : []);
    }

    // ── milestone_readiness_requirements: batch My Work (required_task_id IN (...) AND company_id = ?) ──
    if (s.includes('from milestone_readiness_requirements') && s.includes('required_task_id in')) {
      const companyId = params[params.length - 1];
      const taskIds = params.slice(0, -1);
      const results = this.requirements.filter(r =>
        taskIds.includes(r.required_task_id) && r.company_id === companyId && r.is_active === 1
      );
      return results.map(r => {
        const milestone = this.tasks.find(t => t.id === r.milestone_task_id);
        return { ...r, task_name: milestone?.task_name || 'Unknown' };
      });
    }

    // ── milestone_readiness_requirements: single My Work (required_task_id = ? AND company_id = ?) ──
    if (s.includes('from milestone_readiness_requirements') && s.includes('required_task_id = ?') && s.includes('company_id = ?') && !s.includes('project_id') && !s.includes('milestone_task_id = ?')) {
      const taskId = params[0];
      const companyId = params[1];
      const results = this.requirements.filter(r =>
        r.required_task_id === taskId && r.company_id === companyId && r.is_active === 1
      );
      return results.map(r => {
        const milestone = this.tasks.find(t => t.id === r.milestone_task_id);
        return { milestone_task_id: r.milestone_task_id, task_name: milestone?.task_name || 'Unknown' };
      });
    }

    // ── milestone_readiness_requirements: by id only (fetch-back after insert) ──
    if (s.includes('from milestone_readiness_requirements') && s.includes('where id = ?') && !s.includes('company_id') && !s.includes('project_id')) {
      const id = params[0];
      const row = this.requirements.find(r => r.id === id);
      return mode === 'first' ? (row || null) : (row ? [row] : []);
    }

    // ── milestone_readiness_requirements: by id + company_id ──────────
    if (s.includes('from milestone_readiness_requirements') && s.includes('where id = ?') && s.includes('company_id = ?')) {
      const id = params[0];
      const companyId = params[1];
      const row = this.requirements.find(r => r.id === id && r.company_id === companyId);
      return mode === 'first' ? (row || null) : (row ? [row] : []);
    }

    // ── milestone_readiness_requirements: all for project (without milestone filter) ──
    if (s.includes('from milestone_readiness_requirements') && s.includes('project_id = ?') && s.includes('company_id = ?') && s.includes('is_active = 1') && !s.includes('milestone_task_id = ?')) {
      const projectId = params[0];
      const companyId = params[1];
      return this.requirements.filter(r => r.project_id === projectId && r.company_id === companyId && r.is_active === 1);
    }

    // ── milestone_readiness_requirements: for specific milestone ──────
    if (s.includes('from milestone_readiness_requirements') && s.includes('company_id = ?') && s.includes('project_id = ?') && s.includes('milestone_task_id = ?') && s.includes('is_active = 1')) {
      const companyId = params[0];
      const projectId = params[1];
      const milestoneTaskId = params[2];
      return this.requirements.filter(
        r => r.company_id === companyId && r.project_id === projectId && r.milestone_task_id === milestoneTaskId && r.is_active === 1
      );
    }

    // ── users ─────────────────────────────────────────────────────────
    if (s.includes('from users') && s.includes('where')) {
      let results = this.users;
      if (s.includes('company_id = ?') && s.includes('is_active = 1')) {
        const companyId = params[0];
        results = results.filter(u => u.company_id === companyId && u.is_active === 1);
        if (s.includes('access_type in') || s.includes('created_by')) {
          const projectId = params.length >= 2 ? params[1] : null;
          const project = projectId ? this.projects.find(p => p.id === projectId && p.company_id === companyId) : null;
          const createdBy = project?.created_by;
          results = results.filter(u =>
            u.access_type === 'admin' || u.access_type === 'management' || u.id === createdBy
          );
        }
      }
      return mode === 'first' ? (results[0] || null) : results;
    }

    // ── project_tasks: milestone tasks for project ────────────────────
    if (s.includes('from project_tasks') && s.includes('project_id = ?') && s.includes('company_id = ?') && s.includes('is_milestone = 1')) {
      const projectId = params[0];
      const companyId = params[1];
      return this.tasks.filter(t => t.project_id === projectId && t.company_id === companyId && t.is_milestone === 1);
    }

    // ── project_tasks: by id + company_id (single task lookup) ────────
    if (s.includes('from project_tasks') && s.includes('id = ?') && s.includes('company_id = ?') && !s.includes('in (') && !s.includes('in(')) {
      const id = params[0];
      const companyId = params[1];
      const row = this.tasks.find(t => t.id === id && t.company_id === companyId);
      return mode === 'first' ? (row || null) : (row ? [row] : []);
    }

    // ── project_tasks: batch task statuses (id IN (...)) ──────────────
    if (s.includes('from project_tasks') && (s.includes('id in (') || s.includes('id in('))) {
      // Detect pattern: company_id first vs last
      if (s.indexOf('company_id') < s.indexOf('id in')) {
        const companyId = params[0];
        const ids = params.slice(1);
        const rows = this.tasks.filter(t => t.company_id === companyId && ids.includes(t.id));
        return rows.map(t => ({ id: t.id, status: t.status }));
      } else {
        const companyId = params[params.length - 1];
        const ids = params.slice(0, -1);
        const rows = this.tasks.filter(t => ids.includes(t.id) && t.company_id === companyId);
        return rows;
      }
    }

    // ── projects: by id + company_id ──────────────────────────────────
    if (s.includes('from projects') && s.includes('where id = ?') && s.includes('company_id = ?')) {
      const id = params[0];
      const companyId = params[1];
      const row = this.projects.find(p => p.id === id && p.company_id === companyId);
      return mode === 'first' ? (row || null) : (row ? [row] : []);
    }

    // ── activity_approval_requests: batch (task_id IN (...)) ──────────
    if (s.includes('from activity_approval_requests') && (s.includes('in (') || s.includes('in('))) {
      const companyId = params[0];
      const ids = params.slice(1);
      const relevantApprovals = this.approvals.filter(a => a.company_id === companyId && ids.includes(a.task_id));
      const byTask = new Map<string, MockApproval[]>();
      for (const a of relevantApprovals) {
        const arr = byTask.get(a.task_id) || [];
        arr.push(a);
        byTask.set(a.task_id, arr);
      }
      const rows: any[] = [];
      for (const [, taskApprovals] of byTask) {
        const sorted = taskApprovals.sort((a, b) => b.requested_at.localeCompare(a.requested_at));
        sorted.forEach((a, idx) => {
          rows.push({ task_id: a.task_id, status: a.status, rn: idx + 1 });
        });
      }
      return rows;
    }

    // ── activity_evidence_requirements: batch (task_id IN (...)) ──────
    if (s.includes('from activity_evidence_requirements') && (s.includes('in (') || s.includes('in('))) {
      const companyId = params[0];
      const ids = params.slice(1);
      const relevant = this.evidenceRequirements.filter(e => e.company_id === companyId && ids.includes(e.task_id));
      const byTask = new Map<string, { required_total: number; required_satisfied: number }>();
      for (const e of relevant) {
        const current = byTask.get(e.task_id) || { required_total: 0, required_satisfied: 0 };
        if (e.is_required === 1) {
          current.required_total++;
          if (e.is_satisfied === 1) current.required_satisfied++;
        }
        byTask.set(e.task_id, current);
      }
      const rows: any[] = [];
      for (const [taskId, stats] of byTask) {
        rows.push({ task_id: taskId, required_total: stats.required_total, required_satisfied: stats.required_satisfied });
      }
      return rows;
    }

    // ── Fallback ──────────────────────────────────────────────────────
    return mode === 'first' ? null : [];
  }
}

// ─── UAT Test Constants ───────────────────────────────────────────────────────

const COMPANY_ID = 'company-uat-001';
const COMPANY_OTHER = 'company-other-999';
const PROJECT_ID = 'project-tool-trial-001';
const PROJECT_OTHER = 'project-other-002';
const USER_ID = 'user-engineer-001';
const USER_EMAIL = 'engineer@metalcorp.com';
const USER_NAME = 'Lead Engineer';
const ADMIN_ID = 'user-admin-001';

// Milestones
const T0_TRIAL = 'milestone-t0-trial';
const T1_TRIAL = 'milestone-t1-trial';

// Activities
const ROUGH_MACHINING = 'task-rough-machining';
const FINISH_MACHINING = 'task-finish-machining';
const HEAT_TREATMENT = 'task-heat-treatment';
const TOOL_ASSEMBLY = 'task-tool-assembly';
const TRIAL_PREPARATION = 'task-trial-preparation';

// ─── Seed Helpers ─────────────────────────────────────────────────────────────

function seedUATProject(db: UATD1Mock) {
  db.projects = [
    { id: PROJECT_ID, company_id: COMPANY_ID, project_name: 'Sheet Metal Tool Trial', created_by: ADMIN_ID },
    { id: PROJECT_OTHER, company_id: COMPANY_ID, project_name: 'Other Project', created_by: ADMIN_ID },
    { id: 'project-other-co', company_id: COMPANY_OTHER, project_name: 'Other Co Project', created_by: 'user-x' },
  ];

  db.tasks = [
    // Milestones
    { id: T0_TRIAL, company_id: COMPANY_ID, project_id: PROJECT_ID, task_name: 'T0 Trial', is_milestone: 1, status: 'not_started', sort_order: 10, sequence_no: 10 },
    { id: T1_TRIAL, company_id: COMPANY_ID, project_id: PROJECT_ID, task_name: 'T1 Trial', is_milestone: 1, status: 'not_started', sort_order: 20, sequence_no: 20 },
    // Activities
    { id: ROUGH_MACHINING, company_id: COMPANY_ID, project_id: PROJECT_ID, task_name: 'Rough Machining', is_milestone: 0, status: 'not_started', sort_order: 1, sequence_no: 1 },
    { id: FINISH_MACHINING, company_id: COMPANY_ID, project_id: PROJECT_ID, task_name: 'Finish Machining', is_milestone: 0, status: 'not_started', sort_order: 2, sequence_no: 2 },
    { id: HEAT_TREATMENT, company_id: COMPANY_ID, project_id: PROJECT_ID, task_name: 'Heat Treatment', is_milestone: 0, status: 'not_started', sort_order: 3, sequence_no: 3 },
    { id: TOOL_ASSEMBLY, company_id: COMPANY_ID, project_id: PROJECT_ID, task_name: 'Tool Assembly', is_milestone: 0, status: 'not_started', sort_order: 4, sequence_no: 4 },
    { id: TRIAL_PREPARATION, company_id: COMPANY_ID, project_id: PROJECT_ID, task_name: 'Trial Preparation', is_milestone: 0, status: 'not_started', sort_order: 5, sequence_no: 5 },
    // Other company task
    { id: 'task-other-co', company_id: COMPANY_OTHER, project_id: 'project-other-co', task_name: 'Other', is_milestone: 0, status: 'completed', sort_order: 1, sequence_no: 1 },
    { id: 'milestone-other-co', company_id: COMPANY_OTHER, project_id: 'project-other-co', task_name: 'MS Other', is_milestone: 1, status: 'not_started', sort_order: 2, sequence_no: 2 },
  ];

  db.users = [
    { id: ADMIN_ID, company_id: COMPANY_ID, email: 'admin@metalcorp.com', name: 'Admin', access_type: 'admin', is_active: 1 },
    { id: USER_ID, company_id: COMPANY_ID, email: USER_EMAIL, name: USER_NAME, access_type: 'manufacturing_engineering', is_active: 1 },
    { id: 'user-mgmt', company_id: COMPANY_ID, email: 'mgmt@metalcorp.com', name: 'Manager', access_type: 'management', is_active: 1 },
  ];
}

function makeReq(overrides: Partial<MockRequirement> = {}): MockRequirement {
  return {
    id: 'req-' + Math.random().toString(36).slice(2, 10),
    company_id: COMPANY_ID,
    project_id: PROJECT_ID,
    milestone_task_id: T0_TRIAL,
    required_task_id: ROUGH_MACHINING,
    requirement_type: 'required',
    completion_criteria: 'completed',
    sort_order: 0,
    notes: null,
    is_active: 1,
    created_by: USER_ID,
    updated_by: USER_ID,
    created_at: '2026-08-10 08:00:00',
    updated_at: '2026-08-10 08:00:00',
    ...overrides,
  };
}

function addState(db: UATD1Mock, milestoneId: string, percent: number, isReady: boolean, extras: Partial<MockReadinessState> = {}) {
  db.readinessState.push({
    id: `state-${milestoneId}`,
    company_id: COMPANY_ID,
    project_id: PROJECT_ID,
    milestone_task_id: milestoneId,
    readiness_percent: percent,
    is_ready: isReady ? 1 : 0,
    required_total: 5,
    required_completed: Math.round(percent / 20),
    optional_total: 0,
    optional_completed: 0,
    configuration_state: 'configured',
    last_notified_at: null,
    last_transition_type: null,
    last_evaluated_at: '2026-08-10 08:00:00',
    ...extras,
  });
}


// ═══════════════════════════════════════════════════════════════════════════════
// SECTION 3: Milestone Configuration
// ═══════════════════════════════════════════════════════════════════════════════

describe('Section 3: Milestone Configuration', () => {
  let db: UATD1Mock;

  beforeEach(() => {
    db = new UATD1Mock();
    seedUATProject(db);
  });

  it('3.1 T0 milestone accepts requirement creation via createRequirement', async () => {
    const result = await createRequirement(db as any, COMPANY_ID, {
      project_id: PROJECT_ID,
      milestone_task_id: T0_TRIAL,
      required_task_id: ROUGH_MACHINING,
      requirement_type: 'required',
      completion_criteria: 'completed',
    }, USER_ID, USER_EMAIL);

    expect(result.success).toBe(true);
    expect(result.data!.milestone_task_id).toBe(T0_TRIAL);
    expect(result.data!.required_task_id).toBe(ROUGH_MACHINING);
    expect(result.data!.requirement_type).toBe('required');
    expect(result.data!.completion_criteria).toBe('completed');
  });

  it('3.2 T1 milestone accepts separate requirements', async () => {
    const result = await createRequirement(db as any, COMPANY_ID, {
      project_id: PROJECT_ID,
      milestone_task_id: T1_TRIAL,
      required_task_id: TOOL_ASSEMBLY,
      requirement_type: 'required',
      completion_criteria: 'approved',
    }, USER_ID, USER_EMAIL);

    expect(result.success).toBe(true);
    expect(result.data!.milestone_task_id).toBe(T1_TRIAL);
    expect(result.data!.completion_criteria).toBe('approved');
  });

  it('3.3 All three completion criteria types accepted', async () => {
    const r1 = await createRequirement(db as any, COMPANY_ID, {
      project_id: PROJECT_ID, milestone_task_id: T0_TRIAL,
      required_task_id: ROUGH_MACHINING, completion_criteria: 'completed',
    }, USER_ID, USER_EMAIL);
    const r2 = await createRequirement(db as any, COMPANY_ID, {
      project_id: PROJECT_ID, milestone_task_id: T0_TRIAL,
      required_task_id: FINISH_MACHINING, completion_criteria: 'approved',
    }, USER_ID, USER_EMAIL);
    const r3 = await createRequirement(db as any, COMPANY_ID, {
      project_id: PROJECT_ID, milestone_task_id: T0_TRIAL,
      required_task_id: HEAT_TREATMENT, completion_criteria: 'evidence_submitted',
    }, USER_ID, USER_EMAIL);

    expect(r1.success).toBe(true);
    expect(r2.success).toBe(true);
    expect(r3.success).toBe(true);
  });

  it('3.4 Both required and optional types accepted', async () => {
    const r1 = await createRequirement(db as any, COMPANY_ID, {
      project_id: PROJECT_ID, milestone_task_id: T0_TRIAL,
      required_task_id: ROUGH_MACHINING, requirement_type: 'required',
    }, USER_ID, USER_EMAIL);
    const r2 = await createRequirement(db as any, COMPANY_ID, {
      project_id: PROJECT_ID, milestone_task_id: T0_TRIAL,
      required_task_id: FINISH_MACHINING, requirement_type: 'optional',
    }, USER_ID, USER_EMAIL);

    expect(r1.success).toBe(true);
    expect(r2.success).toBe(true);
    expect(r1.data!.requirement_type).toBe('required');
    expect(r2.data!.requirement_type).toBe('optional');
  });

  it('3.5 listMilestoneRequirements returns configured requirements', async () => {
    db.requirements = [
      makeReq({ id: 'req-1', required_task_id: ROUGH_MACHINING }),
      makeReq({ id: 'req-2', required_task_id: FINISH_MACHINING }),
      makeReq({ id: 'req-3', milestone_task_id: T1_TRIAL, required_task_id: TOOL_ASSEMBLY }),
    ];

    const reqs = await listMilestoneRequirements(db as any, COMPANY_ID, PROJECT_ID, T0_TRIAL);
    expect(reqs).toHaveLength(2);
    expect(reqs.map(r => r.required_task_id)).toContain(ROUGH_MACHINING);
    expect(reqs.map(r => r.required_task_id)).toContain(FINISH_MACHINING);
  });

  it('3.6 deleteRequirement soft-deletes and excludes from listing', async () => {
    db.requirements = [
      makeReq({ id: 'req-del-1', required_task_id: ROUGH_MACHINING }),
      makeReq({ id: 'req-del-2', required_task_id: FINISH_MACHINING }),
    ];

    const delResult = await deleteRequirement(db as any, COMPANY_ID, 'req-del-1', USER_ID, USER_EMAIL);
    expect(delResult.success).toBe(true);

    const reqs = await listMilestoneRequirements(db as any, COMPANY_ID, PROJECT_ID, T0_TRIAL);
    expect(reqs).toHaveLength(1);
    expect(reqs[0].required_task_id).toBe(FINISH_MACHINING);
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// SECTION 4: Basic Readiness Calculation
// ═══════════════════════════════════════════════════════════════════════════════

describe('Section 4: Basic Readiness Calculation', () => {
  let db: UATD1Mock;

  beforeEach(() => {
    db = new UATD1Mock();
    seedUATProject(db);
  });

  it('4.1 0/5 requirements completed → 0% readiness', async () => {
    db.requirements = [
      makeReq({ id: 'r1', required_task_id: ROUGH_MACHINING }),
      makeReq({ id: 'r2', required_task_id: FINISH_MACHINING }),
      makeReq({ id: 'r3', required_task_id: HEAT_TREATMENT }),
      makeReq({ id: 'r4', required_task_id: TOOL_ASSEMBLY }),
      makeReq({ id: 'r5', required_task_id: TRIAL_PREPARATION }),
    ];

    const result = await calculateMilestoneReadiness(db as any, COMPANY_ID, PROJECT_ID, T0_TRIAL);
    expect(result.success).toBe(true);
    expect(result.data!.readiness_percent).toBe(0);
    expect(result.data!.is_ready).toBe(false);
    expect(result.data!.required_total).toBe(5);
    expect(result.data!.required_completed).toBe(0);
    expect(result.data!.blocking_requirements).toHaveLength(5);
  });

  it('4.2 1/5 requirements completed → 20% readiness', async () => {
    db.tasks.find(t => t.id === ROUGH_MACHINING)!.status = 'completed';
    db.requirements = [
      makeReq({ id: 'r1', required_task_id: ROUGH_MACHINING }),
      makeReq({ id: 'r2', required_task_id: FINISH_MACHINING }),
      makeReq({ id: 'r3', required_task_id: HEAT_TREATMENT }),
      makeReq({ id: 'r4', required_task_id: TOOL_ASSEMBLY }),
      makeReq({ id: 'r5', required_task_id: TRIAL_PREPARATION }),
    ];

    const result = await calculateMilestoneReadiness(db as any, COMPANY_ID, PROJECT_ID, T0_TRIAL);
    expect(result.data!.readiness_percent).toBe(20);
    expect(result.data!.required_completed).toBe(1);
    expect(result.data!.required_remaining).toBe(4);
    expect(result.data!.is_ready).toBe(false);
  });

  it('4.3 5/5 requirements completed → 100% readiness, is_ready=true', async () => {
    db.tasks.forEach(t => {
      if ([ROUGH_MACHINING, FINISH_MACHINING, HEAT_TREATMENT, TOOL_ASSEMBLY, TRIAL_PREPARATION].includes(t.id)) {
        t.status = 'completed';
      }
    });
    db.requirements = [
      makeReq({ id: 'r1', required_task_id: ROUGH_MACHINING }),
      makeReq({ id: 'r2', required_task_id: FINISH_MACHINING }),
      makeReq({ id: 'r3', required_task_id: HEAT_TREATMENT }),
      makeReq({ id: 'r4', required_task_id: TOOL_ASSEMBLY }),
      makeReq({ id: 'r5', required_task_id: TRIAL_PREPARATION }),
    ];

    const result = await calculateMilestoneReadiness(db as any, COMPANY_ID, PROJECT_ID, T0_TRIAL);
    expect(result.data!.readiness_percent).toBe(100);
    expect(result.data!.is_ready).toBe(true);
    expect(result.data!.required_completed).toBe(5);
    expect(result.data!.required_remaining).toBe(0);
    expect(result.data!.blocking_requirements).toHaveLength(0);
  });

  it('4.4 Partial 3/5 → 60% readiness', async () => {
    db.tasks.find(t => t.id === ROUGH_MACHINING)!.status = 'completed';
    db.tasks.find(t => t.id === FINISH_MACHINING)!.status = 'completed';
    db.tasks.find(t => t.id === HEAT_TREATMENT)!.status = 'completed';
    db.requirements = [
      makeReq({ id: 'r1', required_task_id: ROUGH_MACHINING }),
      makeReq({ id: 'r2', required_task_id: FINISH_MACHINING }),
      makeReq({ id: 'r3', required_task_id: HEAT_TREATMENT }),
      makeReq({ id: 'r4', required_task_id: TOOL_ASSEMBLY }),
      makeReq({ id: 'r5', required_task_id: TRIAL_PREPARATION }),
    ];

    const result = await calculateMilestoneReadiness(db as any, COMPANY_ID, PROJECT_ID, T0_TRIAL);
    expect(result.data!.readiness_percent).toBe(60);
    expect(result.data!.required_completed).toBe(3);
    expect(result.data!.blocking_requirements).toHaveLength(2);
  });

  it('4.5 Readiness state persisted after evaluation via integration service', async () => {
    db.tasks.find(t => t.id === ROUGH_MACHINING)!.status = 'completed';
    db.requirements = [
      makeReq({ id: 'r1', required_task_id: ROUGH_MACHINING }),
      makeReq({ id: 'r2', required_task_id: FINISH_MACHINING }),
    ];

    await evaluateReadinessAfterMutation(db as any, COMPANY_ID, PROJECT_ID, USER_ID, USER_NAME);

    const state = db.readinessState.find(s => s.milestone_task_id === T0_TRIAL);
    expect(state).toBeDefined();
    expect(state!.readiness_percent).toBe(50);
    expect(state!.is_ready).toBe(0);
    expect(state!.configuration_state).toBe('configured');
  });

  it('4.6 not_configured state when no requirements defined', async () => {
    db.requirements = [];
    const result = await calculateMilestoneReadiness(db as any, COMPANY_ID, PROJECT_ID, T0_TRIAL);
    expect(result.data!.configuration_state).toBe('not_configured');
    expect(result.data!.is_ready).toBe(false);
    expect(result.data!.readiness_percent).toBe(0);
  });
});


// ═══════════════════════════════════════════════════════════════════════════════
// SECTION 5: Optional Requirements (EXCLUDE vs INCLUDE_IN_PERCENTAGE)
// ═══════════════════════════════════════════════════════════════════════════════

describe('Section 5: Optional Requirements', () => {
  let db: UATD1Mock;

  beforeEach(() => {
    db = new UATD1Mock();
    seedUATProject(db);
    db.tasks.find(t => t.id === ROUGH_MACHINING)!.status = 'completed';
    db.tasks.find(t => t.id === FINISH_MACHINING)!.status = 'completed';
  });

  it('5.1 EXCLUDE (default): optional does not affect readiness_percent', async () => {
    db.requirements = [
      makeReq({ id: 'r1', required_task_id: ROUGH_MACHINING, requirement_type: 'required' }),
      makeReq({ id: 'r2', required_task_id: FINISH_MACHINING, requirement_type: 'required' }),
      makeReq({ id: 'r3', required_task_id: HEAT_TREATMENT, requirement_type: 'optional' }),
    ];

    const result = await calculateMilestoneReadiness(db as any, COMPANY_ID, PROJECT_ID, T0_TRIAL);
    expect(result.data!.readiness_percent).toBe(100); // 2/2 required done
    expect(result.data!.is_ready).toBe(true);
    expect(result.data!.optional_total).toBe(1);
    expect(result.data!.optional_completed).toBe(0);
  });

  it('5.2 EXCLUDE: optional incomplete does not block milestone', async () => {
    db.requirements = [
      makeReq({ id: 'r1', required_task_id: ROUGH_MACHINING, requirement_type: 'required' }),
      makeReq({ id: 'r2', required_task_id: HEAT_TREATMENT, requirement_type: 'optional' }),
      makeReq({ id: 'r3', required_task_id: TOOL_ASSEMBLY, requirement_type: 'optional' }),
    ];

    const result = await calculateMilestoneReadiness(db as any, COMPANY_ID, PROJECT_ID, T0_TRIAL);
    expect(result.data!.is_ready).toBe(true);
    expect(result.data!.blocking_requirements).toHaveLength(0);
    expect(result.data!.optional_completed).toBe(0);
  });

  it('5.3 INCLUDE_IN_PERCENTAGE: optional counts toward percentage', async () => {
    db.requirements = [
      makeReq({ id: 'r1', required_task_id: ROUGH_MACHINING, requirement_type: 'required' }),
      makeReq({ id: 'r2', required_task_id: HEAT_TREATMENT, requirement_type: 'optional' }), // not completed
    ];
    db.rules = [{
      id: 'rule-opt', company_id: COMPANY_ID, project_id: PROJECT_ID,
      milestone_task_id: T0_TRIAL, rule_type: 'optional_behavior',
      rule_value: 'INCLUDE_IN_PERCENTAGE', requirement_id: null,
      sort_order: 0, is_active: 1, created_by: USER_ID, updated_by: USER_ID,
      created_at: '2026-08-10', updated_at: '2026-08-10',
    }];

    const result = await calculateMilestoneReadiness(db as any, COMPANY_ID, PROJECT_ID, T0_TRIAL);
    // 1 satisfied out of 2 total = 50%
    expect(result.data!.readiness_percent).toBe(50);
    // But is_ready is determined by required items (all 1 required satisfied)
    expect(result.data!.is_ready).toBe(true);
  });

  it('5.4 Optional completed tasks tracked correctly', async () => {
    db.tasks.find(t => t.id === HEAT_TREATMENT)!.status = 'completed';
    db.requirements = [
      makeReq({ id: 'r1', required_task_id: ROUGH_MACHINING, requirement_type: 'required' }),
      makeReq({ id: 'r2', required_task_id: HEAT_TREATMENT, requirement_type: 'optional' }),
      makeReq({ id: 'r3', required_task_id: TOOL_ASSEMBLY, requirement_type: 'optional' }),
    ];

    const result = await calculateMilestoneReadiness(db as any, COMPANY_ID, PROJECT_ID, T0_TRIAL);
    expect(result.data!.optional_total).toBe(2);
    expect(result.data!.optional_completed).toBe(1);
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// SECTION 6: Approval Criteria
// ═══════════════════════════════════════════════════════════════════════════════

describe('Section 6: Approval Criteria', () => {
  let db: UATD1Mock;

  beforeEach(() => {
    db = new UATD1Mock();
    seedUATProject(db);
    db.tasks.find(t => t.id === ROUGH_MACHINING)!.status = 'completed';
  });

  it('6.1 Pending approval → requirement NOT satisfied', async () => {
    db.requirements = [
      makeReq({ id: 'r1', required_task_id: ROUGH_MACHINING, completion_criteria: 'approved' }),
    ];
    db.approvals = [
      { task_id: ROUGH_MACHINING, company_id: COMPANY_ID, status: 'pending', requested_at: '2026-08-10 09:00:00' },
    ];

    const result = await calculateMilestoneReadiness(db as any, COMPANY_ID, PROJECT_ID, T0_TRIAL);
    expect(result.data!.evaluated_requirements[0].is_satisfied).toBe(false);
    expect(result.data!.evaluated_requirements[0].reason).toContain('pending');
  });

  it('6.2 Approved → requirement satisfied', async () => {
    db.requirements = [
      makeReq({ id: 'r1', required_task_id: ROUGH_MACHINING, completion_criteria: 'approved' }),
    ];
    db.approvals = [
      { task_id: ROUGH_MACHINING, company_id: COMPANY_ID, status: 'approved', requested_at: '2026-08-10 09:00:00' },
    ];

    const result = await calculateMilestoneReadiness(db as any, COMPANY_ID, PROJECT_ID, T0_TRIAL);
    expect(result.data!.evaluated_requirements[0].is_satisfied).toBe(true);
    expect(result.data!.is_ready).toBe(true);
  });

  it('6.3 Rejected → requirement NOT satisfied', async () => {
    db.requirements = [
      makeReq({ id: 'r1', required_task_id: ROUGH_MACHINING, completion_criteria: 'approved' }),
    ];
    db.approvals = [
      { task_id: ROUGH_MACHINING, company_id: COMPANY_ID, status: 'rejected', requested_at: '2026-08-10 09:00:00' },
    ];

    const result = await calculateMilestoneReadiness(db as any, COMPANY_ID, PROJECT_ID, T0_TRIAL);
    expect(result.data!.evaluated_requirements[0].is_satisfied).toBe(false);
    expect(result.data!.evaluated_requirements[0].reason).toContain('rejected');
  });

  it('6.4 Latest approval wins (rejected then approved)', async () => {
    db.requirements = [
      makeReq({ id: 'r1', required_task_id: ROUGH_MACHINING, completion_criteria: 'approved' }),
    ];
    db.approvals = [
      { task_id: ROUGH_MACHINING, company_id: COMPANY_ID, status: 'rejected', requested_at: '2026-08-09 09:00:00' },
      { task_id: ROUGH_MACHINING, company_id: COMPANY_ID, status: 'approved', requested_at: '2026-08-10 09:00:00' },
    ];

    const result = await calculateMilestoneReadiness(db as any, COMPANY_ID, PROJECT_ID, T0_TRIAL);
    expect(result.data!.evaluated_requirements[0].is_satisfied).toBe(true);
  });

  it('6.5 No approval request → NOT satisfied', async () => {
    db.requirements = [
      makeReq({ id: 'r1', required_task_id: ROUGH_MACHINING, completion_criteria: 'approved' }),
    ];
    db.approvals = [];

    const result = await calculateMilestoneReadiness(db as any, COMPANY_ID, PROJECT_ID, T0_TRIAL);
    expect(result.data!.evaluated_requirements[0].is_satisfied).toBe(false);
    expect(result.data!.evaluated_requirements[0].reason).toContain('No approval request');
  });
});


// ═══════════════════════════════════════════════════════════════════════════════
// SECTION 7: Evidence Criteria
// ═══════════════════════════════════════════════════════════════════════════════

describe('Section 7: Evidence Criteria', () => {
  let db: UATD1Mock;

  beforeEach(() => {
    db = new UATD1Mock();
    seedUATProject(db);
    db.tasks.find(t => t.id === ROUGH_MACHINING)!.status = 'completed';
  });

  it('7.1 NOT_SATISFIED (default): no evidence records → not satisfied', async () => {
    db.requirements = [
      makeReq({ id: 'r1', required_task_id: ROUGH_MACHINING, completion_criteria: 'evidence_submitted' }),
    ];
    db.evidenceRequirements = [];

    const result = await calculateMilestoneReadiness(db as any, COMPANY_ID, PROJECT_ID, T0_TRIAL);
    expect(result.data!.evaluated_requirements[0].is_satisfied).toBe(false);
    expect(result.data!.evaluated_requirements[0].reason).toContain('No evidence requirements');
  });

  it('7.2 All required evidence satisfied → requirement met', async () => {
    db.requirements = [
      makeReq({ id: 'r1', required_task_id: ROUGH_MACHINING, completion_criteria: 'evidence_submitted' }),
    ];
    db.evidenceRequirements = [
      { task_id: ROUGH_MACHINING, company_id: COMPANY_ID, is_required: 1, is_satisfied: 1 },
      { task_id: ROUGH_MACHINING, company_id: COMPANY_ID, is_required: 1, is_satisfied: 1 },
    ];

    const result = await calculateMilestoneReadiness(db as any, COMPANY_ID, PROJECT_ID, T0_TRIAL);
    expect(result.data!.evaluated_requirements[0].is_satisfied).toBe(true);
  });

  it('7.3 Partial evidence submitted → not satisfied', async () => {
    db.requirements = [
      makeReq({ id: 'r1', required_task_id: ROUGH_MACHINING, completion_criteria: 'evidence_submitted' }),
    ];
    db.evidenceRequirements = [
      { task_id: ROUGH_MACHINING, company_id: COMPANY_ID, is_required: 1, is_satisfied: 1 },
      { task_id: ROUGH_MACHINING, company_id: COMPANY_ID, is_required: 1, is_satisfied: 0 },
    ];

    const result = await calculateMilestoneReadiness(db as any, COMPANY_ID, PROJECT_ID, T0_TRIAL);
    expect(result.data!.evaluated_requirements[0].is_satisfied).toBe(false);
    expect(result.data!.evaluated_requirements[0].reason).toContain('not been fully submitted');
  });

  it('7.4 SATISFIED_WHEN_EMPTY rule: no evidence → satisfied', async () => {
    db.requirements = [
      makeReq({ id: 'r1', required_task_id: ROUGH_MACHINING, completion_criteria: 'evidence_submitted' }),
    ];
    db.evidenceRequirements = [];
    db.rules = [{
      id: 'rule-ev', company_id: COMPANY_ID, project_id: PROJECT_ID,
      milestone_task_id: T0_TRIAL, rule_type: 'evidence_behavior',
      rule_value: 'SATISFIED_WHEN_EMPTY', requirement_id: null,
      sort_order: 0, is_active: 1, created_by: USER_ID, updated_by: USER_ID,
      created_at: '2026-08-10', updated_at: '2026-08-10',
    }];

    const result = await calculateMilestoneReadiness(db as any, COMPANY_ID, PROJECT_ID, T0_TRIAL);
    expect(result.data!.evaluated_requirements[0].is_satisfied).toBe(true);
    expect(result.data!.is_ready).toBe(true);
  });

  it('7.5 Optional evidence only → satisfied (zero required evidence)', async () => {
    db.requirements = [
      makeReq({ id: 'r1', required_task_id: ROUGH_MACHINING, completion_criteria: 'evidence_submitted' }),
    ];
    db.evidenceRequirements = [
      { task_id: ROUGH_MACHINING, company_id: COMPANY_ID, is_required: 0, is_satisfied: 0 },
    ];

    const result = await calculateMilestoneReadiness(db as any, COMPANY_ID, PROJECT_ID, T0_TRIAL);
    expect(result.data!.evaluated_requirements[0].is_satisfied).toBe(true);
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// SECTION 8: Readiness Rules (ALL_REQUIRED, THRESHOLD, weights, precedence)
// ═══════════════════════════════════════════════════════════════════════════════

describe('Section 8: Readiness Rules', () => {
  let db: UATD1Mock;

  beforeEach(() => {
    db = new UATD1Mock();
    seedUATProject(db);
    db.tasks.find(t => t.id === ROUGH_MACHINING)!.status = 'completed';
    db.tasks.find(t => t.id === FINISH_MACHINING)!.status = 'completed';
    db.tasks.find(t => t.id === HEAT_TREATMENT)!.status = 'completed';
  });

  it('8.1 ALL_REQUIRED (default): not ready until all complete', async () => {
    db.requirements = [
      makeReq({ id: 'r1', required_task_id: ROUGH_MACHINING }),
      makeReq({ id: 'r2', required_task_id: FINISH_MACHINING }),
      makeReq({ id: 'r3', required_task_id: HEAT_TREATMENT }),
      makeReq({ id: 'r4', required_task_id: TOOL_ASSEMBLY }), // not completed
    ];

    const result = await calculateMilestoneReadiness(db as any, COMPANY_ID, PROJECT_ID, T0_TRIAL);
    expect(result.data!.readiness_percent).toBe(75);
    expect(result.data!.is_ready).toBe(false);
  });

  it('8.2 THRESHOLD at 60%: ready when 3/5 = 60%', async () => {
    db.requirements = [
      makeReq({ id: 'r1', required_task_id: ROUGH_MACHINING }),
      makeReq({ id: 'r2', required_task_id: FINISH_MACHINING }),
      makeReq({ id: 'r3', required_task_id: HEAT_TREATMENT }),
      makeReq({ id: 'r4', required_task_id: TOOL_ASSEMBLY }),
      makeReq({ id: 'r5', required_task_id: TRIAL_PREPARATION }),
    ];
    db.rules = [
      { id: 'rule-pol', company_id: COMPANY_ID, project_id: PROJECT_ID, milestone_task_id: T0_TRIAL, rule_type: 'completion_policy', rule_value: 'THRESHOLD', requirement_id: null, sort_order: 0, is_active: 1, created_by: USER_ID, updated_by: USER_ID, created_at: '2026-08-10', updated_at: '2026-08-10' },
      { id: 'rule-thr', company_id: COMPANY_ID, project_id: PROJECT_ID, milestone_task_id: T0_TRIAL, rule_type: 'readiness_threshold', rule_value: '60', requirement_id: null, sort_order: 0, is_active: 1, created_by: USER_ID, updated_by: USER_ID, created_at: '2026-08-10', updated_at: '2026-08-10' },
    ];

    const result = await calculateMilestoneReadiness(db as any, COMPANY_ID, PROJECT_ID, T0_TRIAL);
    expect(result.data!.readiness_percent).toBe(60);
    expect(result.data!.is_ready).toBe(true);
  });

  it('8.3 THRESHOLD at 80%: not ready at 60%', async () => {
    db.requirements = [
      makeReq({ id: 'r1', required_task_id: ROUGH_MACHINING }),
      makeReq({ id: 'r2', required_task_id: FINISH_MACHINING }),
      makeReq({ id: 'r3', required_task_id: HEAT_TREATMENT }),
      makeReq({ id: 'r4', required_task_id: TOOL_ASSEMBLY }),
      makeReq({ id: 'r5', required_task_id: TRIAL_PREPARATION }),
    ];
    db.rules = [
      { id: 'rule-pol', company_id: COMPANY_ID, project_id: PROJECT_ID, milestone_task_id: T0_TRIAL, rule_type: 'completion_policy', rule_value: 'THRESHOLD', requirement_id: null, sort_order: 0, is_active: 1, created_by: USER_ID, updated_by: USER_ID, created_at: '2026-08-10', updated_at: '2026-08-10' },
      { id: 'rule-thr', company_id: COMPANY_ID, project_id: PROJECT_ID, milestone_task_id: T0_TRIAL, rule_type: 'readiness_threshold', rule_value: '80', requirement_id: null, sort_order: 0, is_active: 1, created_by: USER_ID, updated_by: USER_ID, created_at: '2026-08-10', updated_at: '2026-08-10' },
    ];

    const result = await calculateMilestoneReadiness(db as any, COMPANY_ID, PROJECT_ID, T0_TRIAL);
    expect(result.data!.readiness_percent).toBe(60);
    expect(result.data!.is_ready).toBe(false);
  });

  it('8.4 Weighted requirements: heavy weight on incomplete = lower percent', async () => {
    db.requirements = [
      makeReq({ id: 'r1', required_task_id: ROUGH_MACHINING }), // completed, weight=1
      makeReq({ id: 'r2', required_task_id: TOOL_ASSEMBLY }), // not completed, weight=4
    ];
    db.rules = [
      { id: 'rule-w', company_id: COMPANY_ID, project_id: PROJECT_ID, milestone_task_id: T0_TRIAL, rule_type: 'requirement_weight', rule_value: '4', requirement_id: 'r2', sort_order: 0, is_active: 1, created_by: USER_ID, updated_by: USER_ID, created_at: '2026-08-10', updated_at: '2026-08-10' },
    ];
    // Total weight = 1 + 4 = 5, satisfied = 1 → 20%

    const result = await calculateMilestoneReadiness(db as any, COMPANY_ID, PROJECT_ID, T0_TRIAL);
    expect(result.data!.readiness_percent).toBe(20);
  });

  it('8.5 Weighted requirements: heavy weight on complete = higher percent', async () => {
    db.requirements = [
      makeReq({ id: 'r1', required_task_id: ROUGH_MACHINING }), // completed, weight=4
      makeReq({ id: 'r2', required_task_id: TOOL_ASSEMBLY }), // not completed, weight=1
    ];
    db.rules = [
      { id: 'rule-w', company_id: COMPANY_ID, project_id: PROJECT_ID, milestone_task_id: T0_TRIAL, rule_type: 'requirement_weight', rule_value: '4', requirement_id: 'r1', sort_order: 0, is_active: 1, created_by: USER_ID, updated_by: USER_ID, created_at: '2026-08-10', updated_at: '2026-08-10' },
    ];
    // Total weight = 4 + 1 = 5, satisfied = 4 → 80%

    const result = await calculateMilestoneReadiness(db as any, COMPANY_ID, PROJECT_ID, T0_TRIAL);
    expect(result.data!.readiness_percent).toBe(80);
  });

  it('8.6 Rule precedence: milestone-specific overrides project-level', async () => {
    db.requirements = [
      makeReq({ id: 'r1', required_task_id: ROUGH_MACHINING }),
      makeReq({ id: 'r2', required_task_id: FINISH_MACHINING }),
      makeReq({ id: 'r3', required_task_id: TOOL_ASSEMBLY }), // not completed
    ];
    db.rules = [
      // Project level: 50% threshold
      { id: 'rule-proj-pol', company_id: COMPANY_ID, project_id: PROJECT_ID, milestone_task_id: null, rule_type: 'completion_policy', rule_value: 'THRESHOLD', requirement_id: null, sort_order: 0, is_active: 1, created_by: USER_ID, updated_by: USER_ID, created_at: '2026-08-10', updated_at: '2026-08-10' },
      { id: 'rule-proj-thr', company_id: COMPANY_ID, project_id: PROJECT_ID, milestone_task_id: null, rule_type: 'readiness_threshold', rule_value: '50', requirement_id: null, sort_order: 0, is_active: 1, created_by: USER_ID, updated_by: USER_ID, created_at: '2026-08-10', updated_at: '2026-08-10' },
      // Milestone-specific: 100% threshold (overrides project)
      { id: 'rule-ms-thr', company_id: COMPANY_ID, project_id: PROJECT_ID, milestone_task_id: T0_TRIAL, rule_type: 'readiness_threshold', rule_value: '100', requirement_id: null, sort_order: 0, is_active: 1, created_by: USER_ID, updated_by: USER_ID, created_at: '2026-08-10', updated_at: '2026-08-10' },
    ];

    const result = await calculateMilestoneReadiness(db as any, COMPANY_ID, PROJECT_ID, T0_TRIAL);
    // 2/3 = 67%, threshold 100% → not ready
    expect(result.data!.is_ready).toBe(false);
  });

  it('8.7 resolveEffectiveRules returns correct hierarchy', async () => {
    db.rules = [
      { id: 'rule-co', company_id: COMPANY_ID, project_id: null, milestone_task_id: null, rule_type: 'completion_policy', rule_value: 'ALL_REQUIRED', requirement_id: null, sort_order: 0, is_active: 1, created_by: USER_ID, updated_by: USER_ID, created_at: '2026-08-10', updated_at: '2026-08-10' },
      { id: 'rule-proj', company_id: COMPANY_ID, project_id: PROJECT_ID, milestone_task_id: null, rule_type: 'completion_policy', rule_value: 'THRESHOLD', requirement_id: null, sort_order: 0, is_active: 1, created_by: USER_ID, updated_by: USER_ID, created_at: '2026-08-10', updated_at: '2026-08-10' },
      { id: 'rule-ms', company_id: COMPANY_ID, project_id: PROJECT_ID, milestone_task_id: T0_TRIAL, rule_type: 'readiness_threshold', rule_value: '75', requirement_id: null, sort_order: 0, is_active: 1, created_by: USER_ID, updated_by: USER_ID, created_at: '2026-08-10', updated_at: '2026-08-10' },
    ];

    const effective = await resolveEffectiveRules(db as any, COMPANY_ID, PROJECT_ID, T0_TRIAL);
    expect(effective.completion_policy).toBe('THRESHOLD');
    expect(effective.readiness_threshold).toBe(75);
  });

  it('8.8 createRule validates invalid threshold values', async () => {
    const result = await createRule(db as any, COMPANY_ID, {
      project_id: PROJECT_ID,
      rule_type: 'readiness_threshold',
      rule_value: '150',
    }, USER_ID, USER_EMAIL);
    expect(result.success).toBe(false);
    expect(result.error).toContain('between 0 and 100');
  });
});


// ═══════════════════════════════════════════════════════════════════════════════
// SECTION 9: Activity Execution Triggers Readiness Recalculation
// ═══════════════════════════════════════════════════════════════════════════════

describe('Section 9: Activity Execution Triggers', () => {
  let db: UATD1Mock;

  beforeEach(() => {
    db = new UATD1Mock();
    seedUATProject(db);
    db.requirements = [
      makeReq({ id: 'r1', required_task_id: ROUGH_MACHINING }),
      makeReq({ id: 'r2', required_task_id: FINISH_MACHINING }),
    ];
  });

  it('9.1 Task completion triggers readiness_increased transition', async () => {
    addState(db, T0_TRIAL, 0, false);
    db.tasks.find(t => t.id === ROUGH_MACHINING)!.status = 'completed';

    const result = await evaluateReadinessAfterMutation(db as any, COMPANY_ID, PROJECT_ID, USER_ID, USER_NAME);

    expect(result.transitions_detected).toBeGreaterThan(0);
    const transition = result.transitions.find(t => t.transition_type === 'readiness_increased');
    expect(transition).toBeDefined();
    expect(transition!.current_percent).toBe(50);
  });

  it('9.2 Completing all tasks triggers became_ready', async () => {
    addState(db, T0_TRIAL, 50, false);
    db.tasks.find(t => t.id === ROUGH_MACHINING)!.status = 'completed';
    db.tasks.find(t => t.id === FINISH_MACHINING)!.status = 'completed';

    const result = await evaluateReadinessAfterMutation(db as any, COMPANY_ID, PROJECT_ID, USER_ID, USER_NAME);

    const ready = result.transitions.find(t => t.transition_type === 'became_ready');
    expect(ready).toBeDefined();
    expect(ready!.current_is_ready).toBe(true);
    expect(ready!.current_percent).toBe(100);
  });

  it('9.3 Task reopening triggers became_not_ready', async () => {
    addState(db, T0_TRIAL, 100, true);
    db.tasks.find(t => t.id === ROUGH_MACHINING)!.status = 'completed';
    db.tasks.find(t => t.id === FINISH_MACHINING)!.status = 'in_progress'; // reopened

    const result = await evaluateReadinessAfterMutation(db as any, COMPANY_ID, PROJECT_ID, USER_ID, USER_NAME);

    const notReady = result.transitions.find(t => t.transition_type === 'became_not_ready');
    expect(notReady).toBeDefined();
    expect(notReady!.current_is_ready).toBe(false);
  });

  it('9.4 No change in state → no transitions detected', async () => {
    addState(db, T0_TRIAL, 0, false);
    // All tasks still not_started → same as stored 0%

    const result = await evaluateReadinessAfterMutation(db as any, COMPANY_ID, PROJECT_ID, USER_ID, USER_NAME);
    expect(result.transitions_detected).toBe(0);
    expect(result.timeline_events_recorded).toBe(0);
  });

  it('9.5 first_configured transition on first evaluation', async () => {
    // No stored state
    db.tasks.find(t => t.id === ROUGH_MACHINING)!.status = 'completed';

    const result = await evaluateReadinessAfterMutation(db as any, COMPANY_ID, PROJECT_ID, USER_ID, USER_NAME);

    const firstConfigured = result.transitions.find(t => t.transition_type === 'first_configured');
    expect(firstConfigured).toBeDefined();
  });

  it('9.6 State persisted after mutation evaluation', async () => {
    db.tasks.find(t => t.id === ROUGH_MACHINING)!.status = 'completed';
    db.tasks.find(t => t.id === FINISH_MACHINING)!.status = 'completed';

    await evaluateReadinessAfterMutation(db as any, COMPANY_ID, PROJECT_ID, USER_ID, USER_NAME);

    const state = db.readinessState.find(s => s.milestone_task_id === T0_TRIAL);
    expect(state).toBeDefined();
    expect(state!.readiness_percent).toBe(100);
    expect(state!.is_ready).toBe(1);
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// SECTION 10: Notifications
// ═══════════════════════════════════════════════════════════════════════════════

describe('Section 10: Notifications', () => {
  let db: UATD1Mock;

  beforeEach(() => {
    db = new UATD1Mock();
    seedUATProject(db);
    db.requirements = [
      makeReq({ id: 'r1', required_task_id: ROUGH_MACHINING }),
      makeReq({ id: 'r2', required_task_id: FINISH_MACHINING }),
    ];
  });

  it('10.1 became_ready generates notification to stakeholders', async () => {
    addState(db, T0_TRIAL, 50, false);
    db.tasks.find(t => t.id === ROUGH_MACHINING)!.status = 'completed';
    db.tasks.find(t => t.id === FINISH_MACHINING)!.status = 'completed';

    const result = await evaluateReadinessAfterMutation(db as any, COMPANY_ID, PROJECT_ID, USER_ID, USER_NAME);

    expect(result.notifications_sent).toBeGreaterThan(0);
    expect(db.communications.length).toBeGreaterThan(0);
    expect(db.emailQueue.length).toBeGreaterThan(0);
  });

  it('10.2 became_not_ready generates notification', async () => {
    addState(db, T0_TRIAL, 100, true);
    db.tasks.find(t => t.id === ROUGH_MACHINING)!.status = 'completed';
    db.tasks.find(t => t.id === FINISH_MACHINING)!.status = 'in_progress';

    const result = await evaluateReadinessAfterMutation(db as any, COMPANY_ID, PROJECT_ID, USER_ID, USER_NAME);

    expect(result.notifications_sent).toBeGreaterThan(0);
  });

  it('10.3 Dedup: same state re-evaluation does NOT send duplicate', async () => {
    addState(db, T0_TRIAL, 50, false);
    db.tasks.find(t => t.id === ROUGH_MACHINING)!.status = 'completed';
    db.tasks.find(t => t.id === FINISH_MACHINING)!.status = 'completed';

    await evaluateReadinessAfterMutation(db as any, COMPANY_ID, PROJECT_ID, USER_ID, USER_NAME);
    const firstCount = db.communications.length;

    // Second call: state already updated to 100%, no change
    await evaluateReadinessAfterMutation(db as any, COMPANY_ID, PROJECT_ID, USER_ID, USER_NAME);
    expect(db.communications.length).toBe(firstCount);
  });

  it('10.4 first_configured does NOT generate notification', async () => {
    // No stored state
    db.tasks.find(t => t.id === ROUGH_MACHINING)!.status = 'completed';

    const result = await evaluateReadinessAfterMutation(db as any, COMPANY_ID, PROJECT_ID, USER_ID, USER_NAME);

    expect(result.transitions.some(t => t.transition_type === 'first_configured')).toBe(true);
    expect(result.notifications_sent).toBe(0);
  });

  it('10.5 Cooldown prevents spam (recent notification blocks new one)', async () => {
    const now = new Date();
    const pad = (n: number) => String(n).padStart(2, '0');
    const recentTime = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())} ${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())}`;

    db.readinessState.push({
      id: 'state-cool', company_id: COMPANY_ID, project_id: PROJECT_ID,
      milestone_task_id: T0_TRIAL, readiness_percent: 0,
      is_ready: 0, required_total: 2, required_completed: 0,
      optional_total: 0, optional_completed: 0, configuration_state: 'configured',
      last_notified_at: recentTime,
      last_transition_type: 'became_not_ready',
      last_evaluated_at: recentTime,
    });

    db.tasks.find(t => t.id === ROUGH_MACHINING)!.status = 'completed';
    db.tasks.find(t => t.id === FINISH_MACHINING)!.status = 'completed';

    const result = await evaluateReadinessAfterMutation(db as any, COMPANY_ID, PROJECT_ID, USER_ID, USER_NAME);

    expect(result.transitions_detected).toBeGreaterThan(0);
    expect(result.notifications_skipped).toBeGreaterThan(0);
  });

  it('10.6 Notifications use activity_communications table', async () => {
    addState(db, T0_TRIAL, 50, false);
    db.tasks.find(t => t.id === ROUGH_MACHINING)!.status = 'completed';
    db.tasks.find(t => t.id === FINISH_MACHINING)!.status = 'completed';

    await evaluateReadinessAfterMutation(db as any, COMPANY_ID, PROJECT_ID, USER_ID, USER_NAME);

    expect(db.communications[0].communication_type).toBe('milestone_readiness');
    expect(db.communications[0].idempotency_key).toContain('readiness');
  });

  it('10.7 Email sent only to active admin/management users', async () => {
    addState(db, T0_TRIAL, 50, false);
    db.tasks.find(t => t.id === ROUGH_MACHINING)!.status = 'completed';
    db.tasks.find(t => t.id === FINISH_MACHINING)!.status = 'completed';

    await evaluateReadinessAfterMutation(db as any, COMPANY_ID, PROJECT_ID, USER_ID, USER_NAME);

    // Only company users with admin/management roles
    expect(db.emailQueue.every(e => e.company_id === COMPANY_ID)).toBe(true);
  });
});


// ═══════════════════════════════════════════════════════════════════════════════
// SECTION 11: My Work Context (blocking milestones, batch)
// ═══════════════════════════════════════════════════════════════════════════════

describe('Section 11: My Work Context', () => {
  let db: UATD1Mock;

  beforeEach(() => {
    db = new UATD1Mock();
    seedUATProject(db);
    db.requirements = [
      makeReq({ id: 'r1', required_task_id: ROUGH_MACHINING, milestone_task_id: T0_TRIAL }),
      makeReq({ id: 'r2', required_task_id: FINISH_MACHINING, milestone_task_id: T0_TRIAL }),
      makeReq({ id: 'r3', required_task_id: TOOL_ASSEMBLY, milestone_task_id: T1_TRIAL }),
    ];
    addState(db, T0_TRIAL, 50, false);
    addState(db, T1_TRIAL, 0, false);
  });

  it('11.1 getWorkItemReadinessContext identifies blocking task', async () => {
    const ctx = await getWorkItemReadinessContext(db as any, COMPANY_ID, ROUGH_MACHINING);

    expect(ctx.blocks_milestone).toBe(true);
    expect(ctx.milestone_names).toContain('T0 Trial');
    expect(ctx.is_blocking_requirement).toBe(true);
  });

  it('11.2 Non-requirement task does not block', async () => {
    const ctx = await getWorkItemReadinessContext(db as any, COMPANY_ID, TRIAL_PREPARATION);

    expect(ctx.blocks_milestone).toBe(false);
    expect(ctx.milestone_names).toEqual([]);
  });

  it('11.3 Task blocking multiple milestones shows all names', async () => {
    // Add ROUGH_MACHINING as requirement for T1 too
    db.requirements.push(makeReq({ id: 'r4', required_task_id: ROUGH_MACHINING, milestone_task_id: T1_TRIAL }));

    const ctx = await getWorkItemReadinessContext(db as any, COMPANY_ID, ROUGH_MACHINING);

    expect(ctx.blocks_milestone).toBe(true);
    expect(ctx.milestone_names.length).toBe(2);
    expect(ctx.milestone_names).toContain('T0 Trial');
    expect(ctx.milestone_names).toContain('T1 Trial');
  });

  it('11.4 batchGetWorkItemReadinessContext handles multiple tasks', async () => {
    const contexts = await batchGetWorkItemReadinessContext(
      db as any, COMPANY_ID, [ROUGH_MACHINING, FINISH_MACHINING, TOOL_ASSEMBLY, TRIAL_PREPARATION]
    );

    expect(contexts.get(ROUGH_MACHINING)?.blocks_milestone).toBe(true);
    expect(contexts.get(FINISH_MACHINING)?.blocks_milestone).toBe(true);
    expect(contexts.get(TOOL_ASSEMBLY)?.blocks_milestone).toBe(true);
    // TRIAL_PREPARATION is not a requirement → not in map or blocks_milestone=false
    expect(contexts.has(TRIAL_PREPARATION)).toBe(false);
  });

  it('11.5 Empty batch returns empty map', async () => {
    const contexts = await batchGetWorkItemReadinessContext(db as any, COMPANY_ID, []);
    expect(contexts.size).toBe(0);
  });

  it('11.6 Wrong company returns non-blocking', async () => {
    const ctx = await getWorkItemReadinessContext(db as any, COMPANY_OTHER, ROUGH_MACHINING);
    expect(ctx.blocks_milestone).toBe(false);
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// SECTION 12: Risk/KPI Integration
// ═══════════════════════════════════════════════════════════════════════════════

describe('Section 12: Risk/KPI Integration', () => {
  let db: UATD1Mock;

  beforeEach(() => {
    db = new UATD1Mock();
    seedUATProject(db);
    db.requirements = [
      makeReq({ id: 'r1', required_task_id: ROUGH_MACHINING, milestone_task_id: T0_TRIAL }),
      makeReq({ id: 'r2', required_task_id: FINISH_MACHINING, milestone_task_id: T0_TRIAL }),
      makeReq({ id: 'r3', required_task_id: TOOL_ASSEMBLY, milestone_task_id: T1_TRIAL }),
    ];
  });

  it('12.1 All milestones not ready → high risk', async () => {
    const result = await getReadinessRiskIndicators(db as any, COMPANY_ID, PROJECT_ID);

    expect(result.success).toBe(true);
    expect(result.data!.milestones_not_ready).toBe(2);
    expect(result.data!.milestones_at_risk).toBe(2);
    expect(result.data!.total_blocking_requirements).toBeGreaterThan(0);
  });

  it('12.2 Partial completion reduces risk', async () => {
    db.tasks.find(t => t.id === ROUGH_MACHINING)!.status = 'completed';
    db.tasks.find(t => t.id === TOOL_ASSEMBLY)!.status = 'completed';

    const result = await getReadinessRiskIndicators(db as any, COMPANY_ID, PROJECT_ID);

    expect(result.data!.milestones_not_ready).toBe(1); // T0 still not ready (1/2)
    expect(result.data!.total_blocking_requirements).toBeGreaterThan(0);
  });

  it('12.3 All milestones ready → zero risk', async () => {
    db.tasks.find(t => t.id === ROUGH_MACHINING)!.status = 'completed';
    db.tasks.find(t => t.id === FINISH_MACHINING)!.status = 'completed';
    db.tasks.find(t => t.id === TOOL_ASSEMBLY)!.status = 'completed';

    const result = await getReadinessRiskIndicators(db as any, COMPANY_ID, PROJECT_ID);

    expect(result.data!.milestones_not_ready).toBe(0);
    expect(result.data!.milestones_at_risk).toBe(0);
    expect(result.data!.total_blocking_requirements).toBe(0);
  });

  it('12.4 Highest risk milestone identified correctly', async () => {
    db.tasks.find(t => t.id === ROUGH_MACHINING)!.status = 'completed';
    // T0: 1/2 = 50%, T1: 0/1 = 0% → T1 is highest risk

    const result = await getReadinessRiskIndicators(db as any, COMPANY_ID, PROJECT_ID);

    expect(result.data!.highest_risk_milestone).toBe(T1_TRIAL);
    expect(result.data!.lowest_readiness_percent).toBe(0);
  });

  it('12.5 Project with no requirements → no risk', async () => {
    db.requirements = [];
    const result = await getReadinessRiskIndicators(db as any, COMPANY_ID, PROJECT_ID);

    expect(result.data!.milestones_at_risk).toBe(0);
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// SECTION 13: Dashboard Summary
// ═══════════════════════════════════════════════════════════════════════════════

describe('Section 13: Dashboard Summary', () => {
  let db: UATD1Mock;

  beforeEach(() => {
    db = new UATD1Mock();
    seedUATProject(db);
    db.requirements = [
      makeReq({ id: 'r1', required_task_id: ROUGH_MACHINING, milestone_task_id: T0_TRIAL }),
      makeReq({ id: 'r2', required_task_id: FINISH_MACHINING, milestone_task_id: T0_TRIAL }),
      makeReq({ id: 'r3', required_task_id: TOOL_ASSEMBLY, milestone_task_id: T1_TRIAL }),
    ];
  });

  it('13.1 getMilestoneReadinessSummary returns all milestones', async () => {
    const result = await getMilestoneReadinessSummary(db as any, COMPANY_ID, PROJECT_ID);

    expect(result.success).toBe(true);
    expect(result.data!.total_milestones).toBe(2);
    expect(result.data!.configured_milestones).toBe(2);
    expect(result.data!.milestones).toHaveLength(2);
  });

  it('13.2 Per-milestone readiness_percent in summary', async () => {
    db.tasks.find(t => t.id === ROUGH_MACHINING)!.status = 'completed';
    db.tasks.find(t => t.id === TOOL_ASSEMBLY)!.status = 'completed';

    const result = await getMilestoneReadinessSummary(db as any, COMPANY_ID, PROJECT_ID);

    const t0 = result.data!.milestones.find(m => m.milestone_task_id === T0_TRIAL);
    const t1 = result.data!.milestones.find(m => m.milestone_task_id === T1_TRIAL);

    expect(t0!.readiness_percent).toBe(50);
    expect(t0!.is_ready).toBe(false);
    expect(t1!.readiness_percent).toBe(100);
    expect(t1!.is_ready).toBe(true);
  });

  it('13.3 Overall readiness percent is average of milestones', async () => {
    db.tasks.find(t => t.id === ROUGH_MACHINING)!.status = 'completed';
    db.tasks.find(t => t.id === TOOL_ASSEMBLY)!.status = 'completed';

    const result = await getMilestoneReadinessSummary(db as any, COMPANY_ID, PROJECT_ID);
    // T0: 50%, T1: 100% → average = 75%
    expect(result.data!.overall_readiness_percent).toBe(75);
  });

  it('13.4 Blocking count per milestone exposed', async () => {
    const result = await getMilestoneReadinessSummary(db as any, COMPANY_ID, PROJECT_ID);

    const t0 = result.data!.milestones.find(m => m.milestone_task_id === T0_TRIAL);
    expect(t0!.blocking_count).toBe(2); // ROUGH_MACHINING + FINISH_MACHINING
  });

  it('13.5 Empty project returns empty summary', async () => {
    db.requirements = [];
    db.tasks = db.tasks.filter(t => t.project_id !== PROJECT_OTHER);
    // PROJECT_OTHER has no milestones
    const result = await getMilestoneReadinessSummary(db as any, COMPANY_ID, PROJECT_OTHER);
    expect(result.data!.total_milestones).toBe(0);
    expect(result.data!.milestones).toEqual([]);
  });
});


// ═══════════════════════════════════════════════════════════════════════════════
// SECTION 14: Timeline/Audit Events
// ═══════════════════════════════════════════════════════════════════════════════

describe('Section 14: Timeline/Audit Events', () => {
  let db: UATD1Mock;

  beforeEach(() => {
    db = new UATD1Mock();
    seedUATProject(db);
    db.requirements = [
      makeReq({ id: 'r1', required_task_id: ROUGH_MACHINING }),
      makeReq({ id: 'r2', required_task_id: FINISH_MACHINING }),
    ];
  });

  it('14.1 became_ready records timeline event', async () => {
    addState(db, T0_TRIAL, 50, false);
    db.tasks.find(t => t.id === ROUGH_MACHINING)!.status = 'completed';
    db.tasks.find(t => t.id === FINISH_MACHINING)!.status = 'completed';

    const result = await evaluateReadinessAfterMutation(db as any, COMPANY_ID, PROJECT_ID, USER_ID, USER_NAME);

    expect(result.timeline_events_recorded).toBeGreaterThan(0);
    const event = db.timelineEvents.find(e => e.event_title && e.event_title.includes('became ready'));
    expect(event).toBeDefined();
    expect(event!.company_id).toBe(COMPANY_ID);
    expect(event!.project_id).toBe(PROJECT_ID);
  });

  it('14.2 became_not_ready records timeline event', async () => {
    addState(db, T0_TRIAL, 100, true);
    db.tasks.find(t => t.id === ROUGH_MACHINING)!.status = 'completed';
    db.tasks.find(t => t.id === FINISH_MACHINING)!.status = 'in_progress';

    await evaluateReadinessAfterMutation(db as any, COMPANY_ID, PROJECT_ID, USER_ID, USER_NAME);

    const event = db.timelineEvents.find(e => e.event_title && e.event_title.includes('no longer ready'));
    expect(event).toBeDefined();
  });

  it('14.3 Timeline event includes readiness transition data', async () => {
    addState(db, T0_TRIAL, 0, false);
    db.tasks.find(t => t.id === ROUGH_MACHINING)!.status = 'completed';
    db.tasks.find(t => t.id === FINISH_MACHINING)!.status = 'completed';

    await evaluateReadinessAfterMutation(db as any, COMPANY_ID, PROJECT_ID, USER_ID, USER_NAME);

    const event = db.timelineEvents.find(e => e.event_data && JSON.parse(e.event_data).readiness_transition === true);
    expect(event).toBeDefined();
    const data = JSON.parse(event!.event_data);
    expect(data.transition_type).toBe('became_ready');
    expect(data.previous_percent).toBe(0);
    expect(data.current_percent).toBe(100);
  });

  it('14.4 performed_by tracked in timeline event', async () => {
    addState(db, T0_TRIAL, 50, false);
    db.tasks.find(t => t.id === ROUGH_MACHINING)!.status = 'completed';
    db.tasks.find(t => t.id === FINISH_MACHINING)!.status = 'completed';

    await evaluateReadinessAfterMutation(db as any, COMPANY_ID, PROJECT_ID, USER_ID, USER_NAME);

    expect(db.timelineEvents[0].performed_by).toBe(USER_ID);
    expect(db.timelineEvents[0].performed_by_name).toBe(USER_NAME);
  });

  it('14.5 Percentage change shown in event description', async () => {
    addState(db, T0_TRIAL, 0, false);
    db.tasks.find(t => t.id === ROUGH_MACHINING)!.status = 'completed';
    db.tasks.find(t => t.id === FINISH_MACHINING)!.status = 'completed';

    await evaluateReadinessAfterMutation(db as any, COMPANY_ID, PROJECT_ID, USER_ID, USER_NAME);

    const event = db.timelineEvents[0];
    expect(event.event_description).toContain('0%');
    expect(event.event_description).toContain('100%');
  });

  it('14.6 No timeline event when state unchanged', async () => {
    addState(db, T0_TRIAL, 0, false);
    // All tasks not_started → still 0%

    await evaluateReadinessAfterMutation(db as any, COMPANY_ID, PROJECT_ID, USER_ID, USER_NAME);

    expect(db.timelineEvents).toHaveLength(0);
  });

  it('14.7 Audit log created on requirement creation', async () => {
    await createRequirement(db as any, COMPANY_ID, {
      project_id: PROJECT_ID,
      milestone_task_id: T0_TRIAL,
      required_task_id: HEAT_TREATMENT,
    }, USER_ID, USER_EMAIL);

    expect(db.auditLogs.length).toBeGreaterThan(0);
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// SECTION 15: Dependency Interaction
// ═══════════════════════════════════════════════════════════════════════════════

describe('Section 15: Dependency Interaction', () => {
  let db: UATD1Mock;

  beforeEach(() => {
    db = new UATD1Mock();
    seedUATProject(db);
  });

  it('15.1 T0 and T1 have independent requirement sets', async () => {
    db.requirements = [
      makeReq({ id: 'r1', milestone_task_id: T0_TRIAL, required_task_id: ROUGH_MACHINING }),
      makeReq({ id: 'r2', milestone_task_id: T0_TRIAL, required_task_id: FINISH_MACHINING }),
      makeReq({ id: 'r3', milestone_task_id: T1_TRIAL, required_task_id: TOOL_ASSEMBLY }),
      makeReq({ id: 'r4', milestone_task_id: T1_TRIAL, required_task_id: TRIAL_PREPARATION }),
    ];
    db.tasks.find(t => t.id === ROUGH_MACHINING)!.status = 'completed';
    db.tasks.find(t => t.id === FINISH_MACHINING)!.status = 'completed';

    const t0Result = await calculateMilestoneReadiness(db as any, COMPANY_ID, PROJECT_ID, T0_TRIAL);
    const t1Result = await calculateMilestoneReadiness(db as any, COMPANY_ID, PROJECT_ID, T1_TRIAL);

    expect(t0Result.data!.is_ready).toBe(true);
    expect(t0Result.data!.readiness_percent).toBe(100);
    expect(t1Result.data!.is_ready).toBe(false);
    expect(t1Result.data!.readiness_percent).toBe(0);
  });

  it('15.2 Same task can be requirement for multiple milestones', async () => {
    db.requirements = [
      makeReq({ id: 'r1', milestone_task_id: T0_TRIAL, required_task_id: ROUGH_MACHINING }),
      makeReq({ id: 'r2', milestone_task_id: T1_TRIAL, required_task_id: ROUGH_MACHINING }),
    ];
    db.tasks.find(t => t.id === ROUGH_MACHINING)!.status = 'completed';

    const t0Result = await calculateMilestoneReadiness(db as any, COMPANY_ID, PROJECT_ID, T0_TRIAL);
    const t1Result = await calculateMilestoneReadiness(db as any, COMPANY_ID, PROJECT_ID, T1_TRIAL);

    expect(t0Result.data!.is_ready).toBe(true);
    expect(t1Result.data!.is_ready).toBe(true);
  });

  it('15.3 Completing shared task updates both milestones', async () => {
    db.requirements = [
      makeReq({ id: 'r1', milestone_task_id: T0_TRIAL, required_task_id: ROUGH_MACHINING }),
      makeReq({ id: 'r2', milestone_task_id: T0_TRIAL, required_task_id: FINISH_MACHINING }),
      makeReq({ id: 'r3', milestone_task_id: T1_TRIAL, required_task_id: ROUGH_MACHINING }),
      makeReq({ id: 'r4', milestone_task_id: T1_TRIAL, required_task_id: TOOL_ASSEMBLY }),
    ];
    db.tasks.find(t => t.id === ROUGH_MACHINING)!.status = 'completed';

    const projectResult = await calculateProjectMilestoneReadiness(db as any, COMPANY_ID, PROJECT_ID);
    const t0 = projectResult.data!.milestones.find(m => m.milestone_id === T0_TRIAL)!;
    const t1 = projectResult.data!.milestones.find(m => m.milestone_id === T1_TRIAL)!;

    expect(t0.readiness_percent).toBe(50); // 1/2
    expect(t1.readiness_percent).toBe(50); // 1/2
  });

  it('15.4 Readiness is separate from scheduling dependencies', async () => {
    // Readiness is about completion gates, not temporal ordering.
    // A task can be a readiness requirement without being a scheduling dependency.
    db.requirements = [
      makeReq({ id: 'r1', milestone_task_id: T0_TRIAL, required_task_id: TRIAL_PREPARATION }),
    ];
    db.tasks.find(t => t.id === TRIAL_PREPARATION)!.status = 'completed';

    const result = await calculateMilestoneReadiness(db as any, COMPANY_ID, PROJECT_ID, T0_TRIAL);
    expect(result.data!.is_ready).toBe(true);
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// SECTION 16: Multi-Milestone Isolation
// ═══════════════════════════════════════════════════════════════════════════════

describe('Section 16: Multi-Milestone Isolation', () => {
  let db: UATD1Mock;

  beforeEach(() => {
    db = new UATD1Mock();
    seedUATProject(db);
  });

  it('16.1 Project-level calculation evaluates each milestone independently', async () => {
    db.requirements = [
      makeReq({ id: 'r1', milestone_task_id: T0_TRIAL, required_task_id: ROUGH_MACHINING }),
      makeReq({ id: 'r2', milestone_task_id: T1_TRIAL, required_task_id: TOOL_ASSEMBLY }),
    ];
    db.tasks.find(t => t.id === ROUGH_MACHINING)!.status = 'completed';

    const result = await calculateProjectMilestoneReadiness(db as any, COMPANY_ID, PROJECT_ID);

    expect(result.data!.milestones).toHaveLength(2);
    const t0 = result.data!.milestones.find(m => m.milestone_id === T0_TRIAL)!;
    const t1 = result.data!.milestones.find(m => m.milestone_id === T1_TRIAL)!;

    expect(t0.is_ready).toBe(true);
    expect(t0.readiness_percent).toBe(100);
    expect(t1.is_ready).toBe(false);
    expect(t1.readiness_percent).toBe(0);
  });

  it('16.2 Summary counts reflect individual milestone states', async () => {
    db.requirements = [
      makeReq({ id: 'r1', milestone_task_id: T0_TRIAL, required_task_id: ROUGH_MACHINING }),
      makeReq({ id: 'r2', milestone_task_id: T1_TRIAL, required_task_id: TOOL_ASSEMBLY }),
    ];
    db.tasks.find(t => t.id === ROUGH_MACHINING)!.status = 'completed';

    const result = await calculateProjectMilestoneReadiness(db as any, COMPANY_ID, PROJECT_ID);

    expect(result.data!.summary.total_milestones).toBe(2);
    expect(result.data!.summary.ready_milestones).toBe(1);
    expect(result.data!.summary.not_ready_milestones).toBe(1);
  });

  it('16.3 Milestone with no requirements is not_configured', async () => {
    db.requirements = [
      makeReq({ id: 'r1', milestone_task_id: T0_TRIAL, required_task_id: ROUGH_MACHINING }),
    ];

    const result = await calculateProjectMilestoneReadiness(db as any, COMPANY_ID, PROJECT_ID);
    const t1 = result.data!.milestones.find(m => m.milestone_id === T1_TRIAL)!;

    expect(t1.configuration_state).toBe('not_configured');
    expect(t1.is_ready).toBe(false);
  });

  it('16.4 Rules per milestone are isolated', async () => {
    db.requirements = [
      makeReq({ id: 'r1', milestone_task_id: T0_TRIAL, required_task_id: ROUGH_MACHINING }),
      makeReq({ id: 'r2', milestone_task_id: T0_TRIAL, required_task_id: FINISH_MACHINING }),
      makeReq({ id: 'r3', milestone_task_id: T1_TRIAL, required_task_id: TOOL_ASSEMBLY }),
      makeReq({ id: 'r4', milestone_task_id: T1_TRIAL, required_task_id: TRIAL_PREPARATION }),
    ];
    db.tasks.find(t => t.id === ROUGH_MACHINING)!.status = 'completed';
    db.tasks.find(t => t.id === TOOL_ASSEMBLY)!.status = 'completed';
    // T0: THRESHOLD 50% → ready at 50%
    db.rules = [
      { id: 'r-pol', company_id: COMPANY_ID, project_id: PROJECT_ID, milestone_task_id: T0_TRIAL, rule_type: 'completion_policy', rule_value: 'THRESHOLD', requirement_id: null, sort_order: 0, is_active: 1, created_by: USER_ID, updated_by: USER_ID, created_at: '2026-08-10', updated_at: '2026-08-10' },
      { id: 'r-thr', company_id: COMPANY_ID, project_id: PROJECT_ID, milestone_task_id: T0_TRIAL, rule_type: 'readiness_threshold', rule_value: '50', requirement_id: null, sort_order: 0, is_active: 1, created_by: USER_ID, updated_by: USER_ID, created_at: '2026-08-10', updated_at: '2026-08-10' },
    ];
    // T1 has no rules → defaults (ALL_REQUIRED)

    const result = await calculateProjectMilestoneReadiness(db as any, COMPANY_ID, PROJECT_ID);
    const t0 = result.data!.milestones.find(m => m.milestone_id === T0_TRIAL)!;
    const t1 = result.data!.milestones.find(m => m.milestone_id === T1_TRIAL)!;

    expect(t0.is_ready).toBe(true); // 50% >= 50% threshold
    expect(t1.is_ready).toBe(false); // ALL_REQUIRED, only 1/2 done
  });

  it('16.5 evaluateReadinessAfterMutation processes all milestones', async () => {
    db.requirements = [
      makeReq({ id: 'r1', milestone_task_id: T0_TRIAL, required_task_id: ROUGH_MACHINING }),
      makeReq({ id: 'r2', milestone_task_id: T1_TRIAL, required_task_id: TOOL_ASSEMBLY }),
    ];
    db.tasks.find(t => t.id === ROUGH_MACHINING)!.status = 'completed';
    db.tasks.find(t => t.id === TOOL_ASSEMBLY)!.status = 'completed';

    await evaluateReadinessAfterMutation(db as any, COMPANY_ID, PROJECT_ID, USER_ID, USER_NAME);

    // Both milestones should have state persisted
    expect(db.readinessState.find(s => s.milestone_task_id === T0_TRIAL)).toBeDefined();
    expect(db.readinessState.find(s => s.milestone_task_id === T1_TRIAL)).toBeDefined();
  });
});


// ═══════════════════════════════════════════════════════════════════════════════
// SECTION 17: Negative Cases
// ═══════════════════════════════════════════════════════════════════════════════

describe('Section 17: Negative Cases', () => {
  let db: UATD1Mock;

  beforeEach(() => {
    db = new UATD1Mock();
    seedUATProject(db);
  });

  it('17.1 Wrong company → milestone not found', async () => {
    const result = await calculateMilestoneReadiness(db as any, COMPANY_OTHER, PROJECT_ID, T0_TRIAL);
    expect(result.success).toBe(false);
    expect(result.error).toContain('not found');
  });

  it('17.2 Wrong company → project-level fails', async () => {
    const result = await calculateProjectMilestoneReadiness(db as any, COMPANY_OTHER, PROJECT_ID);
    expect(result.success).toBe(false);
    expect(result.error).toContain('not found');
  });

  it('17.3 Duplicate requirement prevented (same project+milestone+task)', async () => {
    // First creation succeeds
    const r1 = await createRequirement(db as any, COMPANY_ID, {
      project_id: PROJECT_ID,
      milestone_task_id: T0_TRIAL,
      required_task_id: ROUGH_MACHINING,
    }, USER_ID, USER_EMAIL);
    expect(r1.success).toBe(true);

    // Duplicate fails
    const r2 = await createRequirement(db as any, COMPANY_ID, {
      project_id: PROJECT_ID,
      milestone_task_id: T0_TRIAL,
      required_task_id: ROUGH_MACHINING,
    }, USER_ID, USER_EMAIL);
    expect(r2.success).toBe(false);
    expect(r2.error).toContain('already exists');
  });

  it('17.4 Self-reference prevented (milestone = required_task)', async () => {
    const result = await createRequirement(db as any, COMPANY_ID, {
      project_id: PROJECT_ID,
      milestone_task_id: T0_TRIAL,
      required_task_id: T0_TRIAL, // self-reference!
    }, USER_ID, USER_EMAIL);
    expect(result.success).toBe(false);
    expect(result.error).toContain('same as the milestone');
  });

  it('17.5 Non-milestone task rejected for readiness calculation', async () => {
    const result = await calculateMilestoneReadiness(db as any, COMPANY_ID, PROJECT_ID, ROUGH_MACHINING);
    expect(result.success).toBe(false);
    expect(result.error).toContain('not a milestone');
  });

  it('17.6 Nonexistent project rejected', async () => {
    const result = await calculateProjectMilestoneReadiness(db as any, COMPANY_ID, 'nonexistent-project');
    expect(result.success).toBe(false);
    expect(result.error).toContain('not found');
  });

  it('17.7 Milestone from wrong project rejected', async () => {
    // T0_TRIAL belongs to PROJECT_ID, not PROJECT_OTHER
    const result = await calculateMilestoneReadiness(db as any, COMPANY_ID, PROJECT_OTHER, T0_TRIAL);
    expect(result.success).toBe(false);
    expect(result.error).toContain('does not belong');
  });

  it('17.8 Invalid completion criteria rejected', async () => {
    const result = await createRequirement(db as any, COMPANY_ID, {
      project_id: PROJECT_ID,
      milestone_task_id: T0_TRIAL,
      required_task_id: ROUGH_MACHINING,
      completion_criteria: 'invalid_criteria' as any,
    }, USER_ID, USER_EMAIL);
    expect(result.success).toBe(false);
  });

  it('17.9 Invalid requirement type rejected', async () => {
    const result = await createRequirement(db as any, COMPANY_ID, {
      project_id: PROJECT_ID,
      milestone_task_id: T0_TRIAL,
      required_task_id: ROUGH_MACHINING,
      requirement_type: 'invalid_type' as any,
    }, USER_ID, USER_EMAIL);
    expect(result.success).toBe(false);
  });

  it('17.10 Invalid rule type rejected', async () => {
    const result = await createRule(db as any, COMPANY_ID, {
      project_id: PROJECT_ID,
      rule_type: 'totally_invalid' as any,
      rule_value: 'something',
    }, USER_ID, USER_EMAIL);
    expect(result.success).toBe(false);
    expect(result.error).toContain('Must be one of');
  });

  it('17.11 evaluateReadinessAfterMutation resilient to errors', async () => {
    // Even with broken state, function should not throw
    const brokenDb = {
      prepare: () => ({
        bind: () => ({
          first: () => Promise.reject(new Error('DB error')),
          all: () => Promise.reject(new Error('DB error')),
          run: () => Promise.reject(new Error('DB error')),
        }),
      }),
      batch: () => Promise.reject(new Error('DB error')),
    };

    const result = await evaluateReadinessAfterMutation(
      brokenDb as any, COMPANY_ID, PROJECT_ID, USER_ID, USER_NAME
    );
    expect(result.transitions_detected).toBe(0);
    expect(result.notifications_sent).toBe(0);
  });

  it('17.12 getWorkItemReadinessContext resilient to errors', async () => {
    const brokenDb = {
      prepare: () => ({
        bind: () => ({
          first: () => Promise.reject(new Error('DB error')),
          all: () => Promise.reject(new Error('DB error')),
        }),
      }),
    };

    const ctx = await getWorkItemReadinessContext(brokenDb as any, COMPANY_ID, ROUGH_MACHINING);
    expect(ctx.blocks_milestone).toBe(false);
    expect(ctx.milestone_names).toEqual([]);
  });

  it('17.13 Missing task reports not_found execution state', async () => {
    db.requirements = [
      makeReq({ id: 'r1', required_task_id: 'task-does-not-exist' }),
    ];

    const result = await calculateMilestoneReadiness(db as any, COMPANY_ID, PROJECT_ID, T0_TRIAL);
    expect(result.data!.evaluated_requirements[0].is_satisfied).toBe(false);
    expect(result.data!.evaluated_requirements[0].current_execution_state).toBe('not_found');
  });

  it('17.14 Skipped task does not satisfy completed criterion', async () => {
    db.tasks.push({ id: 'task-skipped', company_id: COMPANY_ID, project_id: PROJECT_ID, task_name: 'Skipped', is_milestone: 0, status: 'skipped', sort_order: 99, sequence_no: 99 });
    db.requirements = [
      makeReq({ id: 'r1', required_task_id: 'task-skipped' }),
    ];

    const result = await calculateMilestoneReadiness(db as any, COMPANY_ID, PROJECT_ID, T0_TRIAL);
    expect(result.data!.evaluated_requirements[0].is_satisfied).toBe(false);
    expect(result.data!.evaluated_requirements[0].current_execution_state).toBe('skipped');
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// SECTION 18: Refresh/Persistence
// ═══════════════════════════════════════════════════════════════════════════════

describe('Section 18: Refresh/Persistence', () => {
  let db: UATD1Mock;

  beforeEach(() => {
    db = new UATD1Mock();
    seedUATProject(db);
    db.requirements = [
      makeReq({ id: 'r1', required_task_id: ROUGH_MACHINING }),
      makeReq({ id: 'r2', required_task_id: FINISH_MACHINING }),
    ];
  });

  it('18.1 Repeated calculation produces deterministic results', async () => {
    db.tasks.find(t => t.id === ROUGH_MACHINING)!.status = 'completed';

    const r1 = await calculateMilestoneReadiness(db as any, COMPANY_ID, PROJECT_ID, T0_TRIAL);
    const r2 = await calculateMilestoneReadiness(db as any, COMPANY_ID, PROJECT_ID, T0_TRIAL);

    expect(r1.data!.readiness_percent).toBe(r2.data!.readiness_percent);
    expect(r1.data!.is_ready).toBe(r2.data!.is_ready);
    expect(r1.data!.required_completed).toBe(r2.data!.required_completed);
    expect(r1.data!.blocking_requirements.length).toBe(r2.data!.blocking_requirements.length);
  });

  it('18.2 State changes when underlying data changes', async () => {
    const r1 = await calculateMilestoneReadiness(db as any, COMPANY_ID, PROJECT_ID, T0_TRIAL);
    expect(r1.data!.is_ready).toBe(false);
    expect(r1.data!.readiness_percent).toBe(0);

    db.tasks.find(t => t.id === ROUGH_MACHINING)!.status = 'completed';
    db.tasks.find(t => t.id === FINISH_MACHINING)!.status = 'completed';

    const r2 = await calculateMilestoneReadiness(db as any, COMPANY_ID, PROJECT_ID, T0_TRIAL);
    expect(r2.data!.is_ready).toBe(true);
    expect(r2.data!.readiness_percent).toBe(100);
  });

  it('18.3 Persisted state updated via UPSERT on re-evaluation', async () => {
    db.tasks.find(t => t.id === ROUGH_MACHINING)!.status = 'completed';

    await evaluateReadinessAfterMutation(db as any, COMPANY_ID, PROJECT_ID, USER_ID, USER_NAME);
    expect(db.readinessState.find(s => s.milestone_task_id === T0_TRIAL)!.readiness_percent).toBe(50);

    db.tasks.find(t => t.id === FINISH_MACHINING)!.status = 'completed';

    await evaluateReadinessAfterMutation(db as any, COMPANY_ID, PROJECT_ID, USER_ID, USER_NAME);
    expect(db.readinessState.find(s => s.milestone_task_id === T0_TRIAL)!.readiness_percent).toBe(100);
    // UPSERT means we don't have duplicate entries
    expect(db.readinessState.filter(s => s.milestone_task_id === T0_TRIAL).length).toBe(1);
  });

  it('18.4 evaluated_at timestamp updated on each calculation', async () => {
    db.tasks.find(t => t.id === ROUGH_MACHINING)!.status = 'completed';

    const before = new Date().toISOString();
    const result = await calculateMilestoneReadiness(db as any, COMPANY_ID, PROJECT_ID, T0_TRIAL);
    const after = new Date().toISOString();

    expect(result.data!.evaluated_at).toBeDefined();
    expect(result.data!.evaluated_at >= before).toBe(true);
    expect(result.data!.evaluated_at <= after).toBe(true);
  });

  it('18.5 Readiness recalculation after requirement deletion', async () => {
    db.tasks.find(t => t.id === ROUGH_MACHINING)!.status = 'completed';
    // With 2 requirements, 1 completed → 50%
    const r1 = await calculateMilestoneReadiness(db as any, COMPANY_ID, PROJECT_ID, T0_TRIAL);
    expect(r1.data!.readiness_percent).toBe(50);

    // Delete the incomplete requirement
    db.requirements.find(r => r.required_task_id === FINISH_MACHINING)!.is_active = 0;

    // Now only 1 requirement, which is completed → 100%
    const r2 = await calculateMilestoneReadiness(db as any, COMPANY_ID, PROJECT_ID, T0_TRIAL);
    expect(r2.data!.readiness_percent).toBe(100);
    expect(r2.data!.is_ready).toBe(true);
  });

  it('18.6 Configuration state changes when last requirement deleted', async () => {
    db.requirements.forEach(r => r.is_active = 0);

    const result = await calculateMilestoneReadiness(db as any, COMPANY_ID, PROJECT_ID, T0_TRIAL);
    expect(result.data!.configuration_state).toBe('not_configured');
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// SECTION 19: Performance (bounded queries)
// ═══════════════════════════════════════════════════════════════════════════════

describe('Section 19: Performance', () => {
  let db: UATD1Mock;

  beforeEach(() => {
    db = new UATD1Mock();
    seedUATProject(db);
  });

  it('19.1 Single milestone: bounded queries regardless of requirement count', async () => {
    // Add 10 tasks and 10 requirements
    for (let i = 1; i <= 10; i++) {
      const taskId = `perf-task-${i}`;
      db.tasks.push({ id: taskId, company_id: COMPANY_ID, project_id: PROJECT_ID, task_name: `Perf Task ${i}`, is_milestone: 0, status: i % 2 === 0 ? 'completed' : 'in_progress', sort_order: 100 + i, sequence_no: 100 + i });
      db.requirements.push(makeReq({ id: `perf-req-${i}`, required_task_id: taskId }));
    }

    db.queryCount = 0;
    const result = await calculateMilestoneReadiness(db as any, COMPANY_ID, PROJECT_ID, T0_TRIAL);
    expect(result.success).toBe(true);
    // Should NOT make one query per requirement (N+1)
    expect(db.queryCount).toBeLessThanOrEqual(8);
  });

  it('19.2 Project-level: bounded queries for multiple milestones', async () => {
    db.requirements = [
      makeReq({ id: 'r1', milestone_task_id: T0_TRIAL, required_task_id: ROUGH_MACHINING }),
      makeReq({ id: 'r2', milestone_task_id: T0_TRIAL, required_task_id: FINISH_MACHINING }),
      makeReq({ id: 'r3', milestone_task_id: T0_TRIAL, required_task_id: HEAT_TREATMENT }),
      makeReq({ id: 'r4', milestone_task_id: T1_TRIAL, required_task_id: TOOL_ASSEMBLY }),
      makeReq({ id: 'r5', milestone_task_id: T1_TRIAL, required_task_id: TRIAL_PREPARATION }),
    ];

    db.queryCount = 0;
    const result = await calculateProjectMilestoneReadiness(db as any, COMPANY_ID, PROJECT_ID);
    expect(result.success).toBe(true);
    // Should NOT be 10+ queries. Expected: project + milestones + requirements + rules + task statuses
    expect(db.queryCount).toBeLessThan(10);
  });

  it('19.3 batchGetWorkItemReadinessContext uses batch queries', async () => {
    db.requirements = [
      makeReq({ id: 'r1', milestone_task_id: T0_TRIAL, required_task_id: ROUGH_MACHINING }),
      makeReq({ id: 'r2', milestone_task_id: T0_TRIAL, required_task_id: FINISH_MACHINING }),
      makeReq({ id: 'r3', milestone_task_id: T1_TRIAL, required_task_id: TOOL_ASSEMBLY }),
    ];
    addState(db, T0_TRIAL, 50, false);
    addState(db, T1_TRIAL, 0, false);

    db.queryCount = 0;
    await batchGetWorkItemReadinessContext(db as any, COMPANY_ID, [ROUGH_MACHINING, FINISH_MACHINING, TOOL_ASSEMBLY, TRIAL_PREPARATION, HEAT_TREATMENT]);
    // Should use batch queries, not one per task
    expect(db.queryCount).toBeLessThanOrEqual(3);
  });

  it('19.4 evaluateReadinessAfterMutation bounded for 2 milestones + 5 requirements', async () => {
    db.requirements = [
      makeReq({ id: 'r1', milestone_task_id: T0_TRIAL, required_task_id: ROUGH_MACHINING }),
      makeReq({ id: 'r2', milestone_task_id: T0_TRIAL, required_task_id: FINISH_MACHINING }),
      makeReq({ id: 'r3', milestone_task_id: T0_TRIAL, required_task_id: HEAT_TREATMENT }),
      makeReq({ id: 'r4', milestone_task_id: T1_TRIAL, required_task_id: TOOL_ASSEMBLY }),
      makeReq({ id: 'r5', milestone_task_id: T1_TRIAL, required_task_id: TRIAL_PREPARATION }),
    ];
    addState(db, T0_TRIAL, 0, false);
    addState(db, T1_TRIAL, 0, false);
    db.tasks.find(t => t.id === ROUGH_MACHINING)!.status = 'completed';
    db.tasks.find(t => t.id === FINISH_MACHINING)!.status = 'completed';
    db.tasks.find(t => t.id === HEAT_TREATMENT)!.status = 'completed';
    db.tasks.find(t => t.id === TOOL_ASSEMBLY)!.status = 'completed';
    db.tasks.find(t => t.id === TRIAL_PREPARATION)!.status = 'completed';

    db.queryCount = 0;
    await evaluateReadinessAfterMutation(db as any, COMPANY_ID, PROJECT_ID, USER_ID, USER_NAME);
    // Should not scale linearly. Bounded total queries.
    expect(db.queryCount).toBeLessThan(50);
  });

  it('19.5 getMilestoneReadinessSummary bounded queries', async () => {
    db.requirements = [
      makeReq({ id: 'r1', milestone_task_id: T0_TRIAL, required_task_id: ROUGH_MACHINING }),
      makeReq({ id: 'r2', milestone_task_id: T0_TRIAL, required_task_id: FINISH_MACHINING }),
      makeReq({ id: 'r3', milestone_task_id: T1_TRIAL, required_task_id: TOOL_ASSEMBLY }),
    ];

    db.queryCount = 0;
    const result = await getMilestoneReadinessSummary(db as any, COMPANY_ID, PROJECT_ID);
    expect(result.success).toBe(true);
    expect(db.queryCount).toBeLessThan(20);
  });

  it('19.6 getReadinessRiskIndicators bounded queries', async () => {
    db.requirements = [
      makeReq({ id: 'r1', milestone_task_id: T0_TRIAL, required_task_id: ROUGH_MACHINING }),
      makeReq({ id: 'r2', milestone_task_id: T1_TRIAL, required_task_id: TOOL_ASSEMBLY }),
    ];

    db.queryCount = 0;
    const result = await getReadinessRiskIndicators(db as any, COMPANY_ID, PROJECT_ID);
    expect(result.success).toBe(true);
    expect(db.queryCount).toBeLessThan(20);
  });
});
