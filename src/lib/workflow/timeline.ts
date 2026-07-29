export interface TemplateStep {
  department_id: string;
  department_name: string;
  sequence: number;
  duration_days: number;
  is_parallel: boolean;
  parallel_group: number | null;
  screen_key?: string;
}

export interface TimelineStep {
  department_id: string;
  department_name: string;
  sequence: number;
  duration_days: number;
  is_parallel: boolean;
  parallel_group: number | null;
  target_date: string;
  screen_key?: string;
  activity?: string;
}

/** Map screen_key to human-readable activity name for the planning grid */
const SCREEN_KEY_ACTIVITIES: Record<string, string> = {
  intake_form: 'RFQ Creation',
  document_review: 'Department Review',
  consolidation: 'Technical Consolidation',
  cost_entry: 'Cost Entry',
  management_approval: 'Approval',
  quote_preparation: 'Quote Preparation & Customer Submission',
  submission: 'Customer Follow-up / Won-Lost',
};

/** For the first non-parallel document_review step (PD initial), use a specific label */
function resolveActivity(step: TemplateStep, allSteps: TemplateStep[]): string {
  const base = SCREEN_KEY_ACTIVITIES[step.screen_key || 'document_review'] || 'Review';

  // If screen_key is document_review but step is NOT parallel,
  // and it's the first sequential document_review step → "Initial Technical Review"
  if (step.screen_key === 'document_review' && !step.is_parallel) {
    const seqDocReviewSteps = allSteps.filter(s => s.screen_key === 'document_review' && !s.is_parallel);
    if (seqDocReviewSteps.length > 0 && seqDocReviewSteps[0].sequence === step.sequence) {
      return 'Initial Technical Review';
    }
  }

  return base;
}

function addDays(date: string, days: number): string {
  const d = new Date(date + 'T00:00:00Z');
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export interface TimelineResult {
  timeline: TimelineStep[];
  valid: boolean;
  error?: string;
}

/**
 * Calculate timeline by backward scheduling from submission date.
 *
 * The quote_preparation step targets the submission date (it IS the submission).
 * Steps after quote_preparation (e.g. BD follow-up) are post-submission activities
 * and are scheduled forward from the submission date.
 */
export function calculateTimeline(
  steps: TemplateStep[],
  submissionDate: string,
  rfqReceivedDate?: string
): TimelineStep[] {
  // Separate pre-submission and post-submission steps
  // quote_preparation is the submission boundary — its target = submissionDate
  // Everything after it is post-submission
  const sortedBySeq = [...steps].sort((a, b) => a.sequence - b.sequence);
  const quotePrepIdx = sortedBySeq.findIndex(s => s.screen_key === 'quote_preparation');

  let preSubmissionSteps: TemplateStep[];
  let postSubmissionSteps: TemplateStep[];

  if (quotePrepIdx >= 0) {
    preSubmissionSteps = sortedBySeq.slice(0, quotePrepIdx); // Everything before quote_preparation
    postSubmissionSteps = sortedBySeq.slice(quotePrepIdx + 1); // Everything after quote_preparation
  } else {
    // No quote_preparation step — treat all as pre-submission (backward scheduling)
    preSubmissionSteps = sortedBySeq;
    postSubmissionSteps = [];
  }

  const result: TimelineStep[] = [];

  // 1. Backward schedule pre-submission steps from submissionDate
  const preReversed = [...preSubmissionSteps].sort((a, b) => b.sequence - a.sequence);
  let cursor = submissionDate;
  const processed = new Set<number>();

  for (const step of preReversed) {
    const idx = preReversed.indexOf(step);
    if (processed.has(idx)) continue;

    if (step.is_parallel && step.parallel_group !== null) {
      const group = preReversed.filter(s => s.parallel_group === step.parallel_group);
      const maxDuration = Math.max(...group.map(s => Math.max(s.duration_days, 1)));
      const targetDate = addDays(cursor, -maxDuration);

      for (const member of group) {
        processed.add(preReversed.indexOf(member));
        result.push({
          ...member,
          target_date: targetDate,
          activity: resolveActivity(member, steps),
        });
      }
      cursor = targetDate;
    } else {
      const duration = Math.max(step.duration_days, 1);
      const targetDate = addDays(cursor, -duration);
      processed.add(idx);
      result.push({
        ...step,
        target_date: targetDate,
        activity: resolveActivity(step, steps),
      });
      cursor = targetDate;
    }
  }

  // 2. Quote preparation step targets the submission date exactly
  if (quotePrepIdx >= 0) {
    const quotePrepStep = sortedBySeq[quotePrepIdx];
    result.push({
      ...quotePrepStep,
      target_date: submissionDate,
      activity: resolveActivity(quotePrepStep, steps),
    });
  }

  // 3. Forward schedule post-submission steps from submissionDate
  let postCursor = submissionDate;
  for (const step of postSubmissionSteps) {
    const duration = Math.max(step.duration_days, 1);
    const targetDate = addDays(postCursor, duration);
    result.push({
      ...step,
      target_date: targetDate,
      activity: resolveActivity(step, steps),
    });
    postCursor = targetDate;
  }

  return result.sort((a, b) => a.sequence - b.sequence);
}

/**
 * Calculate timeline with validation.
 * Returns both the timeline and whether it satisfies the rfq_received_date constraint.
 */
export function calculateTimelineWithValidation(
  steps: TemplateStep[],
  submissionDate: string,
  rfqReceivedDate?: string
): TimelineResult {
  const timeline = calculateTimeline(steps, submissionDate, rfqReceivedDate);

  // Validate: no step should be scheduled before rfq_received_date
  if (rfqReceivedDate && timeline.length > 0) {
    const earliestDate = timeline[0].target_date; // Already sorted by sequence, first is earliest
    if (earliestDate < rfqReceivedDate) {
      return {
        timeline,
        valid: false,
        error: `The selected Quote Submission Date cannot accommodate the configured workflow durations. The earliest step would start on ${earliestDate}, which is before the RFQ Received Date (${rfqReceivedDate}). Please select a later submission date.`,
      };
    }
  }

  return { timeline, valid: true };
}

export function recalculateFromOverride(steps: TimelineStep[], changedIndex: number, newDate: string): TimelineStep[] {
  const updated = steps.map(s => ({ ...s }));
  updated[changedIndex].target_date = newDate;

  const changedSequence = updated[changedIndex].sequence;

  const downstream = updated
    .map((s, i) => ({ step: s, index: i }))
    .filter(({ step }) => step.sequence > changedSequence)
    .sort((a, b) => a.step.sequence - b.step.sequence);

  if (downstream.length === 0) return updated;

  let cursor = addDays(updated[changedIndex].target_date, Math.max(updated[changedIndex].duration_days, 1));

  const processed = new Set<number>();

  for (const { step, index } of downstream) {
    if (processed.has(index)) continue;

    if (step.is_parallel && step.parallel_group !== null) {
      const group = downstream.filter(d => d.step.parallel_group === step.parallel_group);
      for (const member of group) {
        processed.add(member.index);
        updated[member.index].target_date = cursor;
      }
      const maxDuration = Math.max(...group.map(d => Math.max(d.step.duration_days, 1)));
      cursor = addDays(cursor, maxDuration);
    } else {
      processed.add(index);
      updated[index].target_date = cursor;
      cursor = addDays(cursor, Math.max(step.duration_days, 1));
    }
  }

  return updated;
}
