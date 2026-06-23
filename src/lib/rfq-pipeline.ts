/**
 * RFQ Pipeline stage progression rules (SaaS-Ready).
 * No hardcoded review departments. Parallel reviews are dynamic from DB.
 */

export const PIPELINE_STAGES = [
  'new',
  'reviewing',
  'parallel_review',
  'consolidation',
  'costing',
  'management_review',
  'quote_ready',
  'quote_sent',
  'won',
  'lost',
] as const;

export type PipelineStage = typeof PIPELINE_STAGES[number];

const TERMINAL: PipelineStage[] = ['won', 'lost'];

const VALID_TRANSITIONS: Record<PipelineStage, PipelineStage[]> = {
  new: ['reviewing'],
  reviewing: ['parallel_review'],
  parallel_review: ['consolidation'],
  consolidation: ['costing'],
  costing: ['management_review'],
  management_review: ['quote_ready', 'costing'],
  quote_ready: ['quote_sent'],
  quote_sent: ['won', 'lost'],
  won: [],
  lost: [],
};

export function canTransition(from: string, to: string): boolean {
  return VALID_TRANSITIONS[from as PipelineStage]?.includes(to as PipelineStage) ?? false;
}

export function requiresCostingValidation(from: string, to: string): boolean {
  return from === 'costing' && to === 'quote_ready';
}

export function requiresManagementApproval(from: string, to: string): boolean {
  return from === 'management_review' && to === 'quote_ready';
}

export function isRejection(from: string, to: string): boolean {
  return from === 'management_review' && to === 'costing';
}

export function requiresParallelReviewCompletion(from: string, to: string): boolean {
  return from === 'parallel_review' && to === 'consolidation';
}

export function isTerminal(status: string): boolean {
  return TERMINAL.includes(status as PipelineStage);
}

export function getStageIndex(status: string): number {
  return PIPELINE_STAGES.indexOf(status as PipelineStage);
}

export function getNextStages(current: string): PipelineStage[] {
  return VALID_TRANSITIONS[current as PipelineStage] || [];
}

export const BACKWARD_MSG = "RFQs can only move forward in the pipeline. Use Reopen RFQ if a previous stage is required.";

export const STAGE_LABELS: Record<PipelineStage, string> = {
  new: 'Business Development',
  reviewing: 'Product Development',
  parallel_review: 'Parallel Department Review',
  consolidation: 'PD Consolidation',
  costing: 'Customer Pricing',
  management_review: 'Management Review',
  quote_ready: 'Quote Ready',
  quote_sent: 'Quote Submitted',
  won: 'Won',
  lost: 'Lost',
};

export const STAGE_COLORS: Record<PipelineStage, string> = {
  new: 'bg-blue-500/15 text-blue-400',
  reviewing: 'bg-indigo-500/15 text-indigo-400',
  parallel_review: 'bg-purple-500/15 text-purple-400',
  consolidation: 'bg-violet-500/15 text-violet-400',
  costing: 'bg-amber-500/15 text-amber-400',
  management_review: 'bg-orange-500/15 text-orange-400',
  quote_ready: 'bg-cyan-500/15 text-cyan-400',
  quote_sent: 'bg-teal-500/15 text-teal-400',
  won: 'bg-success/15 text-success',
  lost: 'bg-danger/15 text-danger',
};

export interface StatusLogEntry {
  rfq_id: string;
  old_status: string;
  new_status: string;
  user_id: string;
  reason: string;
  created_at?: string;
}

/** Generate auto RFQ number: RFQ-YYYY-MM-XXXX */
export async function generateRfqNumber(db: D1Database, companyId: string): Promise<string> {
  const now = new Date(Date.now() + 5.5 * 3600_000);
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const key = `${year}-${month}`;

  const row = await db.prepare(
    `SELECT last_seq FROM rfq_number_seq WHERE company_id = ? AND year_month = ?`
  ).bind(companyId, key).first<{ last_seq: number }>();

  const next = (row?.last_seq ?? 0) + 1;

  if (row) {
    await db.prepare(`UPDATE rfq_number_seq SET last_seq = ? WHERE company_id = ? AND year_month = ?`)
      .bind(next, companyId, key).run();
  } else {
    await db.prepare(`INSERT INTO rfq_number_seq (company_id, year_month, last_seq) VALUES (?, ?, ?)`)
      .bind(companyId, key, next).run();
  }

  return `RFQ-${year}-${month}-${String(next).padStart(4, '0')}`;
}

/**
 * Check if all department reviews are complete for an RFQ.
 * Dynamic — queries rfq_department_tasks table, not a hardcoded list.
 */
export async function areParallelReviewsComplete(db: D1Database, rfqId: string): Promise<{ complete: boolean; pending: string[] }> {
  const { results } = await db.prepare(
    `SELECT dt.status, d.department_name FROM rfq_department_tasks dt JOIN departments d ON dt.department_id = d.id WHERE dt.rfq_id = ?`
  ).bind(rfqId).all<{ status: string; department_name: string }>();

  if (!results || results.length === 0) return { complete: false, pending: ['No reviews initialized'] };

  const pending = results
    .filter(r => r.status !== 'completed')
    .map(r => r.department_name);

  return { complete: pending.length === 0, pending };
}

/**
 * Initialize department review tasks for an RFQ.
 * Dynamic — reads from rfq_department_targets, not a hardcoded list.
 */
export async function initParallelReviews(db: D1Database, rfqId: string, companyId: string): Promise<void> {
  const existing = await db.prepare(
    `SELECT COUNT(*) as cnt FROM rfq_department_tasks WHERE rfq_id = ? AND company_id = ?`
  ).bind(rfqId, companyId).first<{ cnt: number }>();

  if (existing && existing.cnt > 0) return;

  const targets = await db.prepare(
    `SELECT department_id, target_date FROM rfq_department_targets WHERE rfq_id = ? AND company_id = ?`
  ).bind(rfqId, companyId).all<{ department_id: string; target_date: string }>();

  if (!targets.results || targets.results.length === 0) return;

  const ts = new Date().toISOString().replace('T', ' ').slice(0, 19);
  const stmts = [];

  for (const t of targets.results) {
    const user = await db.prepare(
      `SELECT id FROM users WHERE department_id = ? AND company_id = ? AND is_active = 1 LIMIT 1`
    ).bind(t.department_id, companyId).first<{ id: string }>();

    if (user) {
      stmts.push(
        db.prepare(
          `INSERT INTO rfq_department_tasks (id, company_id, rfq_id, department_id, assigned_to, assigned_by, assigned_date, target_date, status, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'assigned', ?, ?)`
        ).bind(crypto.randomUUID(), companyId, rfqId, t.department_id, user.id, user.id, ts, t.target_date, ts, ts)
      );
    }
  }

  if (stmts.length > 0) await db.batch(stmts);
}
