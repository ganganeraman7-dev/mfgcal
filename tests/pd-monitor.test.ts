import { describe, it, expect } from 'vitest';
import {
  PD_STATUSES,
  isPdStatus,
  reviewsStatus,
  waitingOn,
  nextAction,
  daysBetween,
  daysInStage,
  type DeptTask,
  type ParallelReview,
} from '../src/lib/pd-monitor';

/**
 * PRODUCT DEVELOPMENT — OPERATIONAL MONITOR LOGIC
 * -----------------------------------------------
 * The PD RFQ monitor is operational, not analytical. These tests pin the rules
 * that drive its work queue: which RFQs belong to PD, who is currently holding
 * an RFQ ("Waiting On"), the reviews-completed status (e.g. 2/4), the
 * task-oriented "My Next Action", and days-in-stage.
 */

describe('PD scope', () => {
  it('owns exactly reviewing, parallel_review and consolidation', () => {
    expect([...PD_STATUSES]).toEqual(['reviewing', 'parallel_review', 'consolidation']);
  });

  it('isPdStatus only matches PD stages', () => {
    expect(isPdStatus('reviewing')).toBe(true);
    expect(isPdStatus('parallel_review')).toBe(true);
    expect(isPdStatus('consolidation')).toBe(true);
    // Downstream / commercial stages are NOT part of the PD work queue.
    expect(isPdStatus('costing')).toBe(false);
    expect(isPdStatus('management_review')).toBe(false);
    expect(isPdStatus('quote_sent')).toBe(false);
    expect(isPdStatus('won')).toBe(false);
  });
});

describe('reviewsStatus — e.g. 2/4 reviews completed', () => {
  const tasks: DeptTask[] = [
    { status: 'completed', department_name: 'Manufacturing Engineering' },
    { status: 'completed', department_name: 'Tool Engineering' },
    { status: 'in_progress', department_name: 'Material' },
    { status: 'assigned', department_name: 'Sourcing' },
  ];

  it('counts completed department tasks over the total', () => {
    expect(reviewsStatus('parallel_review', tasks)).toEqual({ done: 2, total: 4, applicable: true });
  });

  it('falls back to parallel_review rows when no dept tasks exist', () => {
    const reviews: ParallelReview[] = [
      { review_type: 'manufacturing_engineering', status: 'completed' },
      { review_type: 'sourcing', status: 'pending' },
    ];
    expect(reviewsStatus('parallel_review', [], reviews)).toEqual({ done: 1, total: 2, applicable: true });
  });

  it('is applicable-but-zero when in parallel_review with no data yet', () => {
    expect(reviewsStatus('parallel_review', [], [])).toEqual({ done: 0, total: 0, applicable: true });
  });

  it('is not applicable for PD-owned stages (reviewing / consolidation)', () => {
    expect(reviewsStatus('reviewing', [], []).applicable).toBe(false);
    expect(reviewsStatus('consolidation', [], []).applicable).toBe(false);
  });
});

describe('waitingOn — current department holding the RFQ', () => {
  it('is Product Development while preparing or consolidating', () => {
    expect(waitingOn('reviewing')).toBe('Product Development');
    expect(waitingOn('consolidation')).toBe('Product Development');
  });

  it('returns the in-progress department during department review', () => {
    const tasks: DeptTask[] = [
      { status: 'completed', department_name: 'Manufacturing Engineering' },
      { status: 'in_progress', department_name: 'Tool Engineering' },
      { status: 'assigned', department_name: 'Material' },
    ];
    expect(waitingOn('parallel_review', tasks)).toBe('Tool Engineering');
  });

  it('falls back to an assigned department when none are in progress', () => {
    const tasks: DeptTask[] = [
      { status: 'completed', department_name: 'Manufacturing Engineering' },
      { status: 'assigned', department_name: 'Sourcing' },
    ];
    expect(waitingOn('parallel_review', tasks)).toBe('Sourcing');
  });

  it('reports all-complete when every department has finished', () => {
    const tasks: DeptTask[] = [
      { status: 'completed', department_name: 'Manufacturing Engineering' },
      { status: 'completed', department_name: 'Tool Engineering' },
    ];
    expect(waitingOn('parallel_review', tasks)).toBe('All depts complete');
  });

  it('maps parallel-review types to readable department names', () => {
    const reviews: ParallelReview[] = [
      { review_type: 'manufacturing_engineering', status: 'completed' },
      { review_type: 'material', status: 'in_progress' },
    ];
    expect(waitingOn('parallel_review', [], reviews)).toBe('Material');
  });

  it('is Unassigned in department review with no tasks/reviews', () => {
    expect(waitingOn('parallel_review', [], [])).toBe('Unassigned');
  });
});

describe('nextAction — clear, task-oriented actions (no generic labels)', () => {
  it('preparation → assign departments', () => {
    expect(nextAction('reviewing')).toBe('Review feasibility & assign departments');
  });

  it('consolidation → consolidate & approve', () => {
    expect(nextAction('consolidation')).toBe('Consolidate reviews & approve');
  });

  it('department review with pending work → follow up', () => {
    const tasks: DeptTask[] = [
      { status: 'completed', department_name: 'Manufacturing Engineering' },
      { status: 'in_progress', department_name: 'Tool Engineering' },
    ];
    expect(nextAction('parallel_review', tasks)).toBe('Follow up pending department reviews');
  });

  it('department review with all reviews complete → move to consolidation', () => {
    const tasks: DeptTask[] = [
      { status: 'completed', department_name: 'Manufacturing Engineering' },
      { status: 'completed', department_name: 'Tool Engineering' },
    ];
    expect(nextAction('parallel_review', tasks)).toBe('All reviews in — move to consolidation');
  });

  it('department review with a clarification request → resolve clarification', () => {
    const tasks: DeptTask[] = [
      { status: 'completed', department_name: 'Manufacturing Engineering' },
      { status: 'clarification_requested', department_name: 'Material' },
    ];
    expect(nextAction('parallel_review', tasks)).toBe('Resolve clarification request');
  });
});

describe('daysBetween / daysInStage', () => {
  it('computes whole-day differences and clamps negatives to 0', () => {
    expect(daysBetween('2026-06-25', '2026-06-30')).toBe(5);
    expect(daysBetween('2026-06-30', '2026-06-30')).toBe(0);
    expect(daysBetween('2026-07-05', '2026-06-30')).toBe(0); // future → clamped
    expect(daysBetween(null, '2026-06-30')).toBe(0);
    expect(daysBetween('2026-06-25T08:30:00Z', '2026-06-30')).toBe(5);
  });

  it('counts department-review days from the active task assigned date', () => {
    const tasks: DeptTask[] = [
      { status: 'completed', department_name: 'Manufacturing Engineering', assigned_date: '2026-06-20' },
      { status: 'in_progress', department_name: 'Tool Engineering', assigned_date: '2026-06-28' },
    ];
    // Should use the in-progress task's assigned date (28th), not updated_at.
    expect(daysInStage('parallel_review', '2026-06-10', '2026-06-30', tasks)).toBe(2);
  });

  it('counts non-review stage days from updated_at', () => {
    expect(daysInStage('reviewing', '2026-06-27', '2026-06-30')).toBe(3);
    expect(daysInStage('consolidation', '2026-06-29', '2026-06-30')).toBe(1);
  });
});
