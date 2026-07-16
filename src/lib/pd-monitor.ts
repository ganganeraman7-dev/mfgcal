/**
 * Product Development — operational monitor logic (pure, framework-free).
 *
 * These helpers power the PD-specific RFQ monitor (PdRfqMonitor.astro). They are
 * kept here, separate from the .astro component, so the operational rules
 * (current owner / reviews status / next action) can be unit-tested in isolation.
 *
 * PD owns three workflow stages:
 *   - reviewing       → RFQ Preparation (PD reviews feasibility, assigns depts)
 *   - parallel_review → Department Review (other depts work; PD is waiting)
 *   - consolidation   → PD Consolidation (PD consolidates & approves)
 */

/** Workflow statuses that belong to Product Development. */
export const PD_STATUSES = ['reviewing', 'parallel_review', 'consolidation'] as const;
export type PdStatus = (typeof PD_STATUSES)[number];

export function isPdStatus(status: string): boolean {
  return (PD_STATUSES as readonly string[]).includes(status);
}

/** A department review task (from rfq_department_tasks joined to departments). */
export interface DeptTask {
  status: string; // assigned | in_progress | completed | clarification_requested | ...
  department_name: string;
  assigned_date?: string | null;
}

/** A parallel review row (from rfq_parallel_reviews) — fallback when no dept tasks. */
export interface ParallelReview {
  review_type: string; // manufacturing_engineering | tool_engineering | material | sourcing
  status: string;
}

export const REVIEW_TYPE_LABELS: Record<string, string> = {
  manufacturing_engineering: 'Manufacturing Engineering',
  tool_engineering: 'Tool Engineering',
  material: 'Material',
  sourcing: 'Sourcing',
};

export interface ReviewsStatus {
  done: number;
  total: number;
  /** True when a reviews count is meaningful for this row (i.e. in department review). */
  applicable: boolean;
}

/**
 * Reviews completed / total for an RFQ. Prefers concrete department tasks and
 * falls back to parallel-review rows. Only meaningful while in parallel_review.
 */
export function reviewsStatus(status: string, tasks: DeptTask[] = [], reviews: ParallelReview[] = []): ReviewsStatus {
  if (tasks.length > 0) {
    const done = tasks.filter(t => t.status === 'completed').length;
    return { done, total: tasks.length, applicable: true };
  }
  if (reviews.length > 0) {
    const done = reviews.filter(r => r.status === 'completed').length;
    return { done, total: reviews.length, applicable: true };
  }
  return { done: 0, total: 0, applicable: status === 'parallel_review' };
}

/**
 * The department currently holding the RFQ (the one PD is waiting on).
 * For reviewing / consolidation the RFQ is owned by PD itself.
 *
 * @param labelsMap — Optional dynamic labels map (access_type_code → display name).
 *   When provided (via getDepartmentLabelsMap from template-service), used instead of
 *   the hardcoded REVIEW_TYPE_LABELS for the legacy parallel-reviews fallback path.
 *   Pass undefined to use the hardcoded fallback (backward-compatible default).
 */
export function waitingOn(status: string, tasks: DeptTask[] = [], reviews: ParallelReview[] = [], labelsMap?: Record<string, string>): string {
  if (status === 'parallel_review') {
    if (tasks.length > 0) {
      const active = tasks.find(t => t.status === 'in_progress')
        || tasks.find(t => t.status === 'assigned')
        || tasks.find(t => t.status !== 'completed');
      return active ? active.department_name : 'All depts complete';
    }
    if (reviews.length > 0) {
      const pending = reviews.find(r => r.status !== 'completed');
      if (!pending) return 'All depts complete';
      const labels = labelsMap || REVIEW_TYPE_LABELS;
      return labels[pending.review_type] || pending.review_type.replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase());
    }
    return 'Unassigned';
  }
  return 'Product Development';
}

/** Clear, task-oriented next action for PD on this RFQ. */
export function nextAction(status: string, tasks: DeptTask[] = [], reviews: ParallelReview[] = []): string {
  if (status === 'reviewing') return 'Review feasibility & assign departments';
  if (status === 'consolidation') return 'Consolidate reviews & approve';
  if (status === 'parallel_review') {
    const { done, total, applicable } = reviewsStatus(status, tasks, reviews);
    if (applicable && total > 0 && done >= total) return 'All reviews in — move to consolidation';
    if (tasks.some(t => t.status === 'clarification_requested') || reviews.some(r => r.status === 'clarification_requested')) {
      return 'Resolve clarification request';
    }
    return 'Follow up pending department reviews';
  }
  return 'Open RFQ';
}

/**
 * Whole-number days between two YYYY-MM-DD (or ISO) date strings.
 * Returns 0 for missing/invalid dates. Never negative.
 */
export function daysBetween(fromDate: string | null | undefined, today: string): number {
  if (!fromDate) return 0;
  const d = (fromDate.includes('T') ? fromDate.split('T')[0] : fromDate.split(' ')[0]) || '';
  if (d.length !== 10) return 0;
  const ms = new Date(today + 'T00:00:00Z').getTime() - new Date(d + 'T00:00:00Z').getTime();
  return Number.isNaN(ms) ? 0 : Math.max(0, Math.round(ms / 86400000));
}

/**
 * Days the RFQ has spent in its current stage. While in department review this
 * counts from the active department task's assigned date; otherwise from the
 * RFQ's last update.
 */
export function daysInStage(status: string, updatedAt: string | null | undefined, today: string, tasks: DeptTask[] = []): number {
  if (status === 'parallel_review') {
    const active = tasks.find(t => t.status === 'in_progress') || tasks.find(t => t.status === 'assigned');
    if (active?.assigned_date) return daysBetween(active.assigned_date, today);
  }
  return daysBetween(updatedAt, today);
}
