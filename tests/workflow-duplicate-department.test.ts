/**
 * REGRESSION TEST — Duplicate Department Next-Step Selection
 * ----------------------------------------------------------
 * Bug: When the same department (e.g. "Commercial") appears at multiple
 * positions in a workflow template, advanceWorkflowDynamic's target step
 * resolution used allSteps.find() by department_name, which always returns
 * the FIRST match. This caused the engine to "advance" to the current step
 * itself (Commercial→Commercial) instead of the next step (Commercial→Management).
 *
 * Root cause: The workflow.ts caller passes toStatus = rfq.status = 'commercial'
 * when action='advance' (natural progression). advanceWorkflowDynamic matched
 * this against department_name, found step 5 (current), and advanced to itself.
 *
 * Fix: When department_name matching resolves to the CURRENT step, treat it as
 * "advance from here" and fall through to resolveNextSteps() which uses sequence.
 *
 * This test validates the full manufacturing template sequence:
 *   Commercial(5, cost_entry) → Management(6, management_approval)
 *   Management(6) → Commercial(7, quote_preparation)
 *   Commercial(7, quote_preparation) → Business Development(8, submission)
 *
 * And explicitly verifies it NEVER produces Commercial→Commercial.
 */

import { describe, it, expect, beforeAll } from 'vitest';
import { resolveNextSteps, resolvePreviousStep, type WorkflowStep } from '../src/lib/workflow/engine';

beforeAll(() => {
  if (typeof globalThis.crypto === 'undefined' || typeof globalThis.crypto.randomUUID !== 'function') {
    globalThis.crypto = { ...(globalThis.crypto || {}), randomUUID: () => 'test-uuid-' + Math.random().toString(36).slice(2) } as any;
  }
});

// ─── Helpers ──────────────────────────────────────────────────────────────────

function makeStep(overrides: Partial<WorkflowStep> & { department_name: string; sequence: number }): WorkflowStep {
  return {
    id: overrides.id || `step-${overrides.sequence}-${overrides.department_name.toLowerCase().replace(/\s+/g, '-')}`,
    template_id: 'template-mfg-8step',
    department_id: `dept-${overrides.department_name.toLowerCase().replace(/\s+/g, '-')}`,
    department_name: overrides.department_name,
    sequence: overrides.sequence,
    duration_days: overrides.duration_days ?? 3,
    is_parallel: overrides.is_parallel ?? 0,
    parallel_group: overrides.parallel_group ?? null,
    is_mandatory: overrides.is_mandatory ?? 1,
    screen_key: overrides.screen_key || 'document_review',
    ...overrides,
  };
}

// ─── 8-Step Manufacturing Template (from architecture spec) ───────────────────
// This template has "Commercial" at TWO positions (step 5 and step 7)
// and "Business Development" at TWO positions (step 1 and step 8).

const MANUFACTURING_8STEP: WorkflowStep[] = [
  makeStep({ id: 'step-1-bd', department_name: 'Business Development', sequence: 1, screen_key: 'intake_form' }),
  makeStep({ id: 'step-2-pd', department_name: 'Product Development', sequence: 2, screen_key: 'document_review' }),
  makeStep({ id: 'step-3-mfg', department_name: 'Manufacturing Engineering', sequence: 3, is_parallel: 1, parallel_group: 1, screen_key: 'document_review' }),
  makeStep({ id: 'step-3-mold', department_name: 'Mold Engineer', sequence: 3, is_parallel: 1, parallel_group: 1, screen_key: 'document_review' }),
  makeStep({ id: 'step-4-pd-consolidation', department_name: 'Product Development', sequence: 4, screen_key: 'consolidation' }),
  makeStep({ id: 'step-5-commercial', department_name: 'Commercial', sequence: 5, screen_key: 'cost_entry' }),
  makeStep({ id: 'step-6-management', department_name: 'Management', sequence: 6, screen_key: 'management_approval' }),
  makeStep({ id: 'step-7-commercial', department_name: 'Commercial', sequence: 7, screen_key: 'quote_preparation' }),
  makeStep({ id: 'step-8-bd', department_name: 'Business Development', sequence: 8, screen_key: 'submission' }),
];

// ═══════════════════════════════════════════════════════════════════════════════
// TEST SUITE: resolveNextSteps correctly handles duplicate departments
// ═══════════════════════════════════════════════════════════════════════════════

describe('Duplicate Department — resolveNextSteps (sequence-based)', () => {
  it('Commercial(5, cost_entry) → Management(6) — NOT Commercial(7)', () => {
    const next = resolveNextSteps(MANUFACTURING_8STEP, 5);
    expect(next).toHaveLength(1);
    expect(next[0].id).toBe('step-6-management');
    expect(next[0].department_name).toBe('Management');
    expect(next[0].sequence).toBe(6);
    expect(next[0].screen_key).toBe('management_approval');
  });

  it('Management(6) → Commercial(7, quote_preparation) — the SECOND Commercial step', () => {
    const next = resolveNextSteps(MANUFACTURING_8STEP, 6);
    expect(next).toHaveLength(1);
    expect(next[0].id).toBe('step-7-commercial');
    expect(next[0].department_name).toBe('Commercial');
    expect(next[0].sequence).toBe(7);
    expect(next[0].screen_key).toBe('quote_preparation');
  });

  it('Commercial(7, quote_preparation) → Business Development(8, submission)', () => {
    const next = resolveNextSteps(MANUFACTURING_8STEP, 7);
    expect(next).toHaveLength(1);
    expect(next[0].id).toBe('step-8-bd');
    expect(next[0].department_name).toBe('Business Development');
    expect(next[0].sequence).toBe(8);
    expect(next[0].screen_key).toBe('submission');
  });

  it('resolveNextSteps NEVER returns the same sequence as input (no self-advance)', () => {
    for (const step of MANUFACTURING_8STEP) {
      if (step.is_parallel === 1) continue; // parallel steps share sequence by design
      const next = resolveNextSteps(MANUFACTURING_8STEP, step.sequence);
      for (const ns of next) {
        expect(ns.sequence).toBeGreaterThan(step.sequence);
      }
    }
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// TEST SUITE: Simulate advanceWorkflowDynamic target-step resolution logic
// ═══════════════════════════════════════════════════════════════════════════════
// This test replicates the target-step resolution algorithm from advanceWorkflowDynamic
// with the fix applied to verify that duplicate departments are handled correctly.

describe('advanceWorkflowDynamic target resolution — duplicate department guard', () => {
  /**
   * Simulates the target step resolution logic from advanceWorkflowDynamic.
   * This is the FIXED version that guards against self-targeting and backward targeting.
   */
  function resolveTargetStep(
    allSteps: WorkflowStep[],
    toStatus: string,
    currentStepId: string,
    currentSequence: number
  ): WorkflowStep | undefined {
    // First: try matching by step ID directly
    let targetStep: WorkflowStep | undefined = allSteps.find(s => s.id === toStatus);

    // Second: try matching by department_name
    if (!targetStep) {
      const normalizedTarget = toStatus.toLowerCase().replace(/[-\s]+/g, '_');
      targetStep = allSteps.find(s =>
        s.department_name.toLowerCase().replace(/\s+/g, '_') === normalizedTarget
      );
      // FIX: If resolved to current step OR a step at/before current sequence,
      // fall through to auto-advance. This handles duplicate departments where
      // find() returns the first occurrence (which may be earlier in the pipeline).
      if (targetStep && targetStep.sequence <= currentSequence) {
        targetStep = undefined;
      }
    }

    // If no target resolved, auto-advance
    if (!targetStep) {
      const nextSteps = resolveNextSteps(allSteps, currentSequence);
      targetStep = nextSteps.length > 0 ? nextSteps[0] : undefined;
    }

    return targetStep;
  }

  it('Current Step: Commercial(5) — toStatus="commercial" → selects Management(6)', () => {
    // This is the EXACT scenario that caused the bug.
    // rfq.status = 'commercial', action = 'advance', so toStatus = rfq.status = 'commercial'
    const result = resolveTargetStep(
      MANUFACTURING_8STEP,
      'commercial',            // toStatus (from rfq.status)
      'step-5-commercial',     // current_step_id
      5                        // current_sequence
    );

    console.log('\n--- BUG REGRESSION CHECK ---');
    console.log('Current Step:');
    console.log('  step_id:', 'step-5-commercial');
    console.log('  sequence:', 5);
    console.log('  department:', 'Commercial');
    console.log('  screen_key:', 'cost_entry');
    console.log('');
    console.log('Next Step Selected:');
    console.log('  step_id:', result?.id);
    console.log('  sequence:', result?.sequence);
    console.log('  department:', result?.department_name);
    console.log('  screen_key:', result?.screen_key);
    console.log('');
    console.log('Query used to determine next step:');
    console.log('  resolveNextSteps(allSteps, currentSequence=5)');
    console.log('  → SELECT * FROM workflow_template_steps');
    console.log('    WHERE template_id = ? AND sequence > 5');
    console.log('    ORDER BY sequence ASC LIMIT 1');
    console.log('---\n');

    expect(result).toBeDefined();
    expect(result!.id).toBe('step-6-management');
    expect(result!.department_name).toBe('Management');
    expect(result!.sequence).toBe(6);
    // MUST NOT be Commercial→Commercial
    expect(result!.id).not.toBe('step-5-commercial');
  });

  it('Current Step: Management(6) — toStatus="management" → selects Commercial(7)', () => {
    const result = resolveTargetStep(
      MANUFACTURING_8STEP,
      'management',
      'step-6-management',
      6
    );

    expect(result).toBeDefined();
    expect(result!.id).toBe('step-7-commercial');
    expect(result!.department_name).toBe('Commercial');
    expect(result!.sequence).toBe(7);
    expect(result!.screen_key).toBe('quote_preparation');
  });

  it('Current Step: Commercial(7, quote_preparation) — toStatus="commercial" → selects BD(8)', () => {
    // Second duplicate: Commercial at step 7.
    // toStatus = 'commercial' from rfq.status. find() returns step-5-commercial (first match).
    // step-5-commercial.sequence (5) <= current_sequence (7) → guard fires, clears targetStep.
    // Falls through to auto-advance: resolveNextSteps(allSteps, 7) → step-8-bd.
    const result = resolveTargetStep(
      MANUFACTURING_8STEP,
      'commercial',
      'step-7-commercial',
      7
    );

    expect(result).toBeDefined();
    expect(result!.id).toBe('step-8-bd');
    expect(result!.department_name).toBe('Business Development');
    expect(result!.sequence).toBe(8);
  });

  it('Explicit step_id targeting still works (not affected by guard)', () => {
    // When toStatus IS a step ID, it should be used directly regardless
    const result = resolveTargetStep(
      MANUFACTURING_8STEP,
      'step-7-commercial',  // explicit step ID
      'step-6-management',  // current step
      6
    );

    expect(result).toBeDefined();
    expect(result!.id).toBe('step-7-commercial');
    expect(result!.department_name).toBe('Commercial');
    expect(result!.sequence).toBe(7);
  });

  it('First-time department (no duplicate) still resolves by name correctly', () => {
    // 'management' only appears once — should resolve directly
    const result = resolveTargetStep(
      MANUFACTURING_8STEP,
      'management',
      'step-5-commercial',  // current step
      5
    );

    expect(result).toBeDefined();
    expect(result!.id).toBe('step-6-management');
    expect(result!.department_name).toBe('Management');
    expect(result!.sequence).toBe(6);
  });

  it('__go_back_one__ from Management(6) → Commercial(5, cost_entry)', () => {
    // Management rejects → go back to previous step (Commercial/cost_entry)
    const prevStep = resolvePreviousStep(MANUFACTURING_8STEP, 6);
    expect(prevStep).toBeDefined();
    expect(prevStep!.id).toBe('step-5-commercial');
    expect(prevStep!.department_name).toBe('Commercial');
    expect(prevStep!.sequence).toBe(5);
    expect(prevStep!.screen_key).toBe('cost_entry');
  });

  it('__go_back_two__ from Management(6) → Product Development(4, consolidation)', () => {
    // Management sends back to PD → go back two steps
    const prevStep = resolvePreviousStep(MANUFACTURING_8STEP, 6); // → Commercial(5)
    const prevPrevStep = resolvePreviousStep(MANUFACTURING_8STEP, prevStep!.sequence); // → PD(4)
    expect(prevPrevStep).toBeDefined();
    expect(prevPrevStep!.id).toBe('step-4-pd-consolidation');
    expect(prevPrevStep!.department_name).toBe('Product Development');
    expect(prevPrevStep!.sequence).toBe(4);
    expect(prevPrevStep!.screen_key).toBe('consolidation');
  });

  it('Full sequence: steps 5→6→7→8 never produces a same-department-same-step transition', () => {
    const transitions: { from: string; to: string; fromSeq: number; toSeq: number }[] = [];

    // Step 5 (Commercial/cost_entry) advances with __advance_next__ (the actual signal now)
    const next5 = resolveNextSteps(MANUFACTURING_8STEP, 5);
    const from5 = next5[0];
    transitions.push({ from: 'Commercial(5)', to: `${from5!.department_name}(${from5!.sequence})`, fromSeq: 5, toSeq: from5!.sequence });

    // Step 6 (Management) advances with __advance_next__
    const next6 = resolveNextSteps(MANUFACTURING_8STEP, 6);
    const from6 = next6[0];
    transitions.push({ from: 'Management(6)', to: `${from6!.department_name}(${from6!.sequence})`, fromSeq: 6, toSeq: from6!.sequence });

    // Step 7 (Commercial/quote_preparation) advances with __advance_next__
    const next7 = resolveNextSteps(MANUFACTURING_8STEP, 7);
    const from7 = next7[0];
    transitions.push({ from: 'Commercial(7)', to: `${from7!.department_name}(${from7!.sequence})`, fromSeq: 7, toSeq: from7!.sequence });

    console.log('\n--- FULL TRANSITION SEQUENCE (using resolveNextSteps directly) ---');
    for (const t of transitions) {
      console.log(`  ${t.from} → ${t.to}`);
    }
    console.log('---\n');

    // Verify: every transition moves FORWARD
    for (const t of transitions) {
      expect(t.toSeq).toBeGreaterThan(t.fromSeq);
    }

    // Verify: expected sequence
    expect(transitions[0].to).toBe('Management(6)');
    expect(transitions[1].to).toBe('Commercial(7)');
    expect(transitions[2].to).toBe('Business Development(8)');
  });
});
