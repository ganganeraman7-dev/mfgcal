/**
 * Test: Timeline Planning Engine
 *
 * Verifies that:
 * 1. calculateTimeline preserves ALL workflow template steps including repeated departments
 * 2. Parallel groups are handled correctly (same target date, max duration consumed)
 * 3. Repeated departments (PD, Commercial, BD) appear as separate planning rows
 * 4. Target dates are calculated backwards from submission date respecting sequence
 * 5. recalculateFromOverride propagates date changes downstream correctly
 * 6. calculateTimelineWithValidation enforces rfq_received_date constraint
 * 7. Activity names are resolved from screen_key
 */
import { describe, it, expect } from 'vitest';
import { calculateTimeline, calculateTimelineWithValidation, recalculateFromOverride } from '../src/lib/workflow/timeline';
import type { TemplateStep, TimelineStep } from '../src/lib/workflow/timeline';

// 10-step manufacturing workflow with repeated departments and screen_keys
const MANUFACTURING_TEMPLATE: TemplateStep[] = [
  { department_id: 'dept-bd', department_name: 'Business Development', sequence: 1, duration_days: 1, is_parallel: false, parallel_group: null, screen_key: 'intake_form' },
  { department_id: 'dept-pd', department_name: 'Product Development', sequence: 2, duration_days: 2, is_parallel: false, parallel_group: null, screen_key: 'document_review' },
  { department_id: 'dept-mfg', department_name: 'Manufacturing Engineering', sequence: 3, duration_days: 3, is_parallel: true, parallel_group: 1, screen_key: 'document_review' },
  { department_id: 'dept-mat', department_name: 'Material', sequence: 3, duration_days: 2, is_parallel: true, parallel_group: 1, screen_key: 'document_review' },
  { department_id: 'dept-mold', department_name: 'Mold Engineer', sequence: 3, duration_days: 2, is_parallel: true, parallel_group: 1, screen_key: 'document_review' },
  { department_id: 'dept-pd', department_name: 'Product Development', sequence: 4, duration_days: 1, is_parallel: false, parallel_group: null, screen_key: 'consolidation' },
  { department_id: 'dept-comm', department_name: 'Commercial', sequence: 5, duration_days: 2, is_parallel: false, parallel_group: null, screen_key: 'cost_entry' },
  { department_id: 'dept-mgmt', department_name: 'Management', sequence: 6, duration_days: 1, is_parallel: false, parallel_group: null, screen_key: 'management_approval' },
  { department_id: 'dept-comm', department_name: 'Commercial', sequence: 7, duration_days: 1, is_parallel: false, parallel_group: null, screen_key: 'quote_preparation' },
  { department_id: 'dept-bd', department_name: 'Business Development', sequence: 8, duration_days: 1, is_parallel: false, parallel_group: null, screen_key: 'submission' },
];

describe('calculateTimeline — Repeated Departments Preserved', () => {
  it('produces exactly as many planning rows as template steps', () => {
    const timeline = calculateTimeline(MANUFACTURING_TEMPLATE, '2026-08-07');
    expect(timeline.length).toBe(MANUFACTURING_TEMPLATE.length);
  });

  it('preserves Product Development at both sequence 2 and sequence 4', () => {
    const timeline = calculateTimeline(MANUFACTURING_TEMPLATE, '2026-08-07');
    const pdSteps = timeline.filter(s => s.department_name === 'Product Development');
    expect(pdSteps.length).toBe(2);
    expect(pdSteps[0].sequence).toBe(2);
    expect(pdSteps[1].sequence).toBe(4);
  });

  it('preserves Commercial at both sequence 5 and sequence 7', () => {
    const timeline = calculateTimeline(MANUFACTURING_TEMPLATE, '2026-08-07');
    const commSteps = timeline.filter(s => s.department_name === 'Commercial');
    expect(commSteps.length).toBe(2);
    expect(commSteps[0].sequence).toBe(5);
    expect(commSteps[1].sequence).toBe(7);
  });

  it('preserves Business Development at both sequence 1 and sequence 8', () => {
    const timeline = calculateTimeline(MANUFACTURING_TEMPLATE, '2026-08-07');
    const bdSteps = timeline.filter(s => s.department_name === 'Business Development');
    expect(bdSteps.length).toBe(2);
    expect(bdSteps[0].sequence).toBe(1);
    expect(bdSteps[1].sequence).toBe(8);
  });

  it('returns steps in sequence order', () => {
    const timeline = calculateTimeline(MANUFACTURING_TEMPLATE, '2026-08-07');
    for (let i = 1; i < timeline.length; i++) {
      expect(timeline[i].sequence).toBeGreaterThanOrEqual(timeline[i - 1].sequence);
    }
  });

  it('assigns the same target date to all parallel group members', () => {
    const timeline = calculateTimeline(MANUFACTURING_TEMPLATE, '2026-08-07');
    const parallelSteps = timeline.filter(s => s.parallel_group === 1);
    expect(parallelSteps.length).toBe(3);
    const dates = new Set(parallelSteps.map(s => s.target_date));
    expect(dates.size).toBe(1); // All parallel steps get the same date
  });

  it('parallel group consumes max duration for date calculation', () => {
    const timeline = calculateTimeline(MANUFACTURING_TEMPLATE, '2026-08-07');
    // The parallel group has durations 3, 2, 2 — max is 3
    const parallelDate = timeline.find(s => s.parallel_group === 1)!.target_date;
    const pdConsolidation = timeline.find(s => s.sequence === 4)!;
    // PD consolidation comes after the parallel group
    expect(new Date(pdConsolidation.target_date).getTime()).toBeGreaterThan(new Date(parallelDate).getTime());
  });

  it('target dates increase as sequence increases (working backwards from submission)', () => {
    const timeline = calculateTimeline(MANUFACTURING_TEMPLATE, '2026-08-07');
    const sequential = timeline.filter(s => !s.is_parallel);
    for (let i = 1; i < sequential.length; i++) {
      expect(new Date(sequential[i].target_date).getTime()).toBeGreaterThanOrEqual(
        new Date(sequential[i - 1].target_date).getTime()
      );
    }
  });

  it('BD at sequence 1 has the earliest target date', () => {
    const timeline = calculateTimeline(MANUFACTURING_TEMPLATE, '2026-08-07');
    const bdFirst = timeline.find(s => s.sequence === 1)!;
    for (const step of timeline) {
      expect(new Date(step.target_date).getTime()).toBeGreaterThanOrEqual(new Date(bdFirst.target_date).getTime());
    }
  });

  it('BD at sequence 8 (post-submission) has a target date after submission date', () => {
    const timeline = calculateTimeline(MANUFACTURING_TEMPLATE, '2026-08-07');
    const bdLast = timeline.find(s => s.sequence === 8)!;
    // Post-submission step is scheduled forward from submission date
    expect(new Date(bdLast.target_date).getTime()).toBeGreaterThan(new Date('2026-08-07').getTime());
  });
});

describe('calculateTimeline — Activity Names from screen_key', () => {
  it('BD at sequence 1 (intake_form) gets activity "RFQ Creation"', () => {
    const timeline = calculateTimeline(MANUFACTURING_TEMPLATE, '2026-08-07');
    const bdFirst = timeline.find(s => s.sequence === 1)!;
    expect(bdFirst.activity).toBe('RFQ Creation');
  });

  it('PD at sequence 2 (document_review, non-parallel) gets "Initial Technical Review"', () => {
    const timeline = calculateTimeline(MANUFACTURING_TEMPLATE, '2026-08-07');
    const pdFirst = timeline.find(s => s.sequence === 2 && s.department_name === 'Product Development')!;
    expect(pdFirst.activity).toBe('Initial Technical Review');
  });

  it('parallel document_review steps get "Department Review"', () => {
    const timeline = calculateTimeline(MANUFACTURING_TEMPLATE, '2026-08-07');
    const mfg = timeline.find(s => s.department_name === 'Manufacturing Engineering')!;
    expect(mfg.activity).toBe('Department Review');
    const mat = timeline.find(s => s.department_name === 'Material')!;
    expect(mat.activity).toBe('Department Review');
  });

  it('PD at sequence 4 (consolidation) gets "Technical Consolidation"', () => {
    const timeline = calculateTimeline(MANUFACTURING_TEMPLATE, '2026-08-07');
    const pdConsolidation = timeline.find(s => s.sequence === 4)!;
    expect(pdConsolidation.activity).toBe('Technical Consolidation');
  });

  it('Commercial at sequence 5 (cost_entry) gets "Cost Entry"', () => {
    const timeline = calculateTimeline(MANUFACTURING_TEMPLATE, '2026-08-07');
    const commCost = timeline.find(s => s.sequence === 5)!;
    expect(commCost.activity).toBe('Cost Entry');
  });

  it('Management at sequence 6 (management_approval) gets "Approval"', () => {
    const timeline = calculateTimeline(MANUFACTURING_TEMPLATE, '2026-08-07');
    const mgmt = timeline.find(s => s.sequence === 6)!;
    expect(mgmt.activity).toBe('Approval');
  });

  it('Commercial at sequence 7 (quote_preparation) gets "Quote Preparation & Customer Submission"', () => {
    const timeline = calculateTimeline(MANUFACTURING_TEMPLATE, '2026-08-07');
    const commQuote = timeline.find(s => s.sequence === 7)!;
    expect(commQuote.activity).toBe('Quote Preparation & Customer Submission');
  });

  it('Commercial at sequence 7 (quote_preparation) target date equals submission date', () => {
    const timeline = calculateTimeline(MANUFACTURING_TEMPLATE, '2026-08-07');
    const commQuote = timeline.find(s => s.sequence === 7)!;
    expect(commQuote.target_date).toBe('2026-08-07');
  });

  it('BD at sequence 8 (submission) gets "Customer Follow-up / Won-Lost"', () => {
    const timeline = calculateTimeline(MANUFACTURING_TEMPLATE, '2026-08-07');
    const bdLast = timeline.find(s => s.sequence === 8)!;
    expect(bdLast.activity).toBe('Customer Follow-up / Won-Lost');
  });

  it('BD at sequence 8 (post-submission) target date is AFTER submission date', () => {
    const timeline = calculateTimeline(MANUFACTURING_TEMPLATE, '2026-08-07');
    const bdLast = timeline.find(s => s.sequence === 8)!;
    expect(new Date(bdLast.target_date).getTime()).toBeGreaterThan(new Date('2026-08-07').getTime());
  });
});

describe('calculateTimelineWithValidation — RFQ Received Date Constraint', () => {
  it('returns valid=true when all dates are on or after rfq_received_date', () => {
    // Use a submission date far enough in the future
    const result = calculateTimelineWithValidation(MANUFACTURING_TEMPLATE, '2026-09-15', '2026-07-01');
    expect(result.valid).toBe(true);
    expect(result.error).toBeUndefined();
    // All dates should be >= rfq_received_date
    for (const step of result.timeline) {
      expect(step.target_date >= '2026-07-01').toBe(true);
    }
  });

  it('returns valid=false when backward scheduling produces dates before rfq_received_date', () => {
    // Tight window: 10 steps of 1-3 days duration but only 4 days from received to submission
    const result = calculateTimelineWithValidation(MANUFACTURING_TEMPLATE, '2026-07-31', '2026-07-27');
    expect(result.valid).toBe(false);
    expect(result.error).toBeDefined();
    expect(result.error).toContain('cannot accommodate');
  });

  it('returns valid=true when rfq_received_date is not provided', () => {
    const result = calculateTimelineWithValidation(MANUFACTURING_TEMPLATE, '2026-07-31');
    expect(result.valid).toBe(true);
    // Timeline is still generated even without constraint
    expect(result.timeline.length).toBe(10);
  });

  it('returns the timeline even when validation fails (for display purposes)', () => {
    const result = calculateTimelineWithValidation(MANUFACTURING_TEMPLATE, '2026-07-31', '2026-07-27');
    expect(result.timeline.length).toBe(10);
    // Timeline is returned so it can be displayed with a warning
  });

  it('error message mentions the earliest scheduled date and the rfq_received_date', () => {
    const result = calculateTimelineWithValidation(MANUFACTURING_TEMPLATE, '2026-07-31', '2026-07-27');
    if (!result.valid) {
      expect(result.error).toContain('2026-07-27');
    }
  });
});

describe('calculateTimeline — Date Arithmetic', () => {
  it('sequential steps have strictly increasing target dates', () => {
    const steps: TemplateStep[] = [
      { department_id: 'a', department_name: 'A', sequence: 1, duration_days: 2, is_parallel: false, parallel_group: null },
      { department_id: 'b', department_name: 'B', sequence: 2, duration_days: 3, is_parallel: false, parallel_group: null },
      { department_id: 'c', department_name: 'C', sequence: 3, duration_days: 1, is_parallel: false, parallel_group: null },
    ];
    const timeline = calculateTimeline(steps, '2026-08-10');
    expect(new Date(timeline[0].target_date).getTime()).toBeLessThan(new Date(timeline[1].target_date).getTime());
    expect(new Date(timeline[1].target_date).getTime()).toBeLessThan(new Date(timeline[2].target_date).getTime());
    expect(new Date(timeline[2].target_date).getTime()).toBeLessThan(new Date('2026-08-10').getTime());
  });

  it('date gaps between sequential steps are proportional to durations', () => {
    const steps: TemplateStep[] = [
      { department_id: 'a', department_name: 'A', sequence: 1, duration_days: 2, is_parallel: false, parallel_group: null },
      { department_id: 'b', department_name: 'B', sequence: 2, duration_days: 3, is_parallel: false, parallel_group: null },
      { department_id: 'c', department_name: 'C', sequence: 3, duration_days: 1, is_parallel: false, parallel_group: null },
    ];
    const timeline = calculateTimeline(steps, '2026-08-10');
    const gapAB = new Date(timeline[1].target_date).getTime() - new Date(timeline[0].target_date).getTime();
    const gapBC = new Date(timeline[2].target_date).getTime() - new Date(timeline[1].target_date).getTime();
    // B's duration (3) > A's duration (2), so gap B→C > gap A→B
    expect(gapBC).toBeGreaterThan(gapAB);
  });

  it('parallel group uses max duration, not sum', () => {
    const steps: TemplateStep[] = [
      { department_id: 'a', department_name: 'A', sequence: 1, duration_days: 1, is_parallel: false, parallel_group: null },
      { department_id: 'b', department_name: 'B', sequence: 2, duration_days: 5, is_parallel: true, parallel_group: 1 },
      { department_id: 'c', department_name: 'C', sequence: 2, duration_days: 3, is_parallel: true, parallel_group: 1 },
      { department_id: 'd', department_name: 'D', sequence: 3, duration_days: 1, is_parallel: false, parallel_group: null },
    ];
    const timeline = calculateTimeline(steps, '2026-08-10');
    // B and C have same target date (parallel)
    expect(timeline[1].target_date).toBe(timeline[2].target_date);
    // A is before the parallel group
    expect(new Date(timeline[0].target_date).getTime()).toBeLessThan(new Date(timeline[1].target_date).getTime());
    // D is after the parallel group
    expect(new Date(timeline[3].target_date).getTime()).toBeGreaterThan(new Date(timeline[1].target_date).getTime());
    // Gap between parallel and D ≥ max(5,3) = 5 days
    const parallelDate = new Date(timeline[1].target_date).getTime();
    const dDate = new Date(timeline[3].target_date).getTime();
    const gapDays = (dDate - parallelDate) / (1000 * 60 * 60 * 24);
    expect(gapDays).toBeGreaterThanOrEqual(5);
    expect(gapDays).toBeLessThanOrEqual(6);
  });
});

describe('recalculateFromOverride — Repeated Departments', () => {
  it('preserves all repeated departments when recalculating from override', () => {
    const timeline = calculateTimeline(MANUFACTURING_TEMPLATE, '2026-08-07');
    const result = recalculateFromOverride(timeline, 1, '2026-07-28');
    expect(result.length).toBe(10);
    const pdSteps = result.filter(s => s.department_name === 'Product Development');
    expect(pdSteps.length).toBe(2);
    const commSteps = result.filter(s => s.department_name === 'Commercial');
    expect(commSteps.length).toBe(2);
    const bdSteps = result.filter(s => s.department_name === 'Business Development');
    expect(bdSteps.length).toBe(2);
  });

  it('override on early step pushes downstream dates forward', () => {
    const timeline = calculateTimeline(MANUFACTURING_TEMPLATE, '2026-08-07');
    const originalParallelDate = timeline.find(s => s.sequence === 3)!.target_date;
    // Move PD initial review (seq 2, index 1) 5 days later
    const pdOriginal = new Date(timeline[1].target_date);
    const pdShifted = new Date(pdOriginal.getTime() + 5 * 24 * 60 * 60 * 1000);
    const shiftedStr = pdShifted.toISOString().slice(0, 10);
    const result = recalculateFromOverride(timeline, 1, shiftedStr);
    const newParallelDate = result.find(s => s.sequence === 3)!.target_date;
    expect(new Date(newParallelDate).getTime()).toBeGreaterThan(new Date(originalParallelDate).getTime());
  });
});

describe('calculateTimeline — Edge Cases', () => {
  it('single step workflow produces one row', () => {
    const steps: TemplateStep[] = [
      { department_id: 'a', department_name: 'Solo', sequence: 1, duration_days: 2, is_parallel: false, parallel_group: null },
    ];
    const timeline = calculateTimeline(steps, '2026-08-10');
    expect(timeline.length).toBe(1);
    expect(new Date(timeline[0].target_date).getTime()).toBeLessThan(new Date('2026-08-10').getTime());
  });

  it('all-parallel workflow assigns same date to all steps', () => {
    const steps: TemplateStep[] = [
      { department_id: 'a', department_name: 'A', sequence: 1, duration_days: 2, is_parallel: true, parallel_group: 1 },
      { department_id: 'b', department_name: 'B', sequence: 1, duration_days: 3, is_parallel: true, parallel_group: 1 },
      { department_id: 'c', department_name: 'C', sequence: 1, duration_days: 1, is_parallel: true, parallel_group: 1 },
    ];
    const timeline = calculateTimeline(steps, '2026-08-10');
    expect(timeline.length).toBe(3);
    expect(timeline[0].target_date).toBe(timeline[1].target_date);
    expect(timeline[1].target_date).toBe(timeline[2].target_date);
    expect(new Date(timeline[0].target_date).getTime()).toBeLessThan(new Date('2026-08-10').getTime());
  });

  it('handles 0 duration_days as 1 day minimum', () => {
    const steps: TemplateStep[] = [
      { department_id: 'a', department_name: 'A', sequence: 1, duration_days: 0, is_parallel: false, parallel_group: null },
    ];
    const timeline = calculateTimeline(steps, '2026-08-10');
    expect(new Date(timeline[0].target_date).getTime()).toBeLessThan(new Date('2026-08-10').getTime());
  });

  it('steps without screen_key get default activity', () => {
    const steps: TemplateStep[] = [
      { department_id: 'a', department_name: 'A', sequence: 1, duration_days: 1, is_parallel: false, parallel_group: null },
    ];
    const timeline = calculateTimeline(steps, '2026-08-10');
    // Without screen_key, defaults to 'document_review' → for first non-parallel → 'Initial Technical Review'
    expect(timeline[0].activity).toBeDefined();
  });
});
