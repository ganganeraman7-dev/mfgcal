/**
 * Workflow Action Generation Tests — Regression Fix Verification
 *
 * Validates that generateActionsFromStep() produces correct actions for EVERY
 * sequential step in the workflow template. This test was written to prevent
 * the regression where the Workflow Action card disappeared from the PD
 * Preparation step after the template-driven workflow action refactor.
 *
 * Root cause: getVisibleActionsDynamic() returned [] when no workflow_instances
 * record existed because it short-circuited on !state without inferring
 * the current step from rfq.status + template.
 */

import { describe, it, expect } from 'vitest';
import { generateActionsFromStep, type WorkflowAction } from '../src/lib/workflow/permissions';

// ─── Step Factories ──────────────────────────────────────────────────────────

interface TestStep {
  id: string;
  department_name: string;
  sequence: number;
  is_parallel: number;
  parallel_group: number | null;
  screen_key: string;
}

function makeStep(overrides: Partial<TestStep> & { department_name: string; sequence: number; screen_key: string }): TestStep {
  return {
    id: `step-${overrides.sequence}-${overrides.department_name.toLowerCase().replace(/\s+/g, '-')}`,
    is_parallel: 0,
    parallel_group: null,
    ...overrides,
  };
}

// ─── Manufacturing 8-Step Template (from architecture spec) ──────────────────

const MANUFACTURING_TEMPLATE: TestStep[] = [
  makeStep({ department_name: 'Business Development', sequence: 1, screen_key: 'intake_form' }),
  makeStep({ department_name: 'Product Development', sequence: 2, screen_key: 'document_review' }),
  makeStep({ department_name: 'Manufacturing Engineering', sequence: 3, screen_key: 'document_review', is_parallel: 1, parallel_group: 1 }),
  makeStep({ department_name: 'Tool Engineering', sequence: 3, screen_key: 'document_review', is_parallel: 1, parallel_group: 1 }),
  makeStep({ department_name: 'Material', sequence: 3, screen_key: 'document_review', is_parallel: 1, parallel_group: 1 }),
  makeStep({ department_name: 'Sourcing', sequence: 3, screen_key: 'document_review', is_parallel: 1, parallel_group: 1 }),
  makeStep({ department_name: 'Product Development', sequence: 4, screen_key: 'consolidation', id: 'step-4-pd-consolidation' }),
  makeStep({ department_name: 'Commercial', sequence: 5, screen_key: 'cost_entry' }),
  makeStep({ department_name: 'Management', sequence: 6, screen_key: 'management_approval' }),
  makeStep({ department_name: 'Commercial', sequence: 7, screen_key: 'quote_preparation', id: 'step-7-commercial-quote' }),
  makeStep({ department_name: 'Business Development', sequence: 8, screen_key: 'submission', id: 'step-8-bd-final' }),
];

// ═══════════════════════════════════════════════════════════════════════════════
// TEST SUITE: Workflow Action Generation per Step
// ═══════════════════════════════════════════════════════════════════════════════

describe('generateActionsFromStep — Manufacturing Template', () => {

  describe('Step 1: Business Development (intake_form)', () => {
    it('generates "Assign to Product Development" action', () => {
      const step = MANUFACTURING_TEMPLATE[0];
      const actions = generateActionsFromStep(step, MANUFACTURING_TEMPLATE, step.sequence);
      expect(actions.length).toBeGreaterThan(0);
      expect(actions[0].style).toBe('primary');
      expect(actions[0].label).toContain('Product Development');
      expect(actions[0].targetStatus).toBe('product_development');
    });
  });

  describe('Step 2: Product Development — Preparation (document_review)', () => {
    it('generates "Send to Parallel Department Review" action', () => {
      const step = MANUFACTURING_TEMPLATE[1]; // PD at sequence 2
      const actions = generateActionsFromStep(step, MANUFACTURING_TEMPLATE, step.sequence);
      expect(actions.length).toBeGreaterThan(0);
      expect(actions[0].id).toBe('advance_to_parallel_review');
      expect(actions[0].label).toBe('Send to Parallel Department Review');
      expect(actions[0].targetStatus).toBe('parallel_review');
      expect(actions[0].style).toBe('primary');
    });

    it('action label uses document_review prefix ("Send to")', () => {
      const step = MANUFACTURING_TEMPLATE[1];
      const actions = generateActionsFromStep(step, MANUFACTURING_TEMPLATE, step.sequence);
      // For parallel entry, the label is hardcoded to "Send to Parallel Department Review"
      expect(actions[0].label).toContain('Send to');
    });
  });

  describe('Step 4: Product Development — Consolidation (consolidation)', () => {
    it('generates "Complete Consolidation & Send to Commercial" action', () => {
      const step = MANUFACTURING_TEMPLATE[6]; // PD consolidation at sequence 4
      const actions = generateActionsFromStep(step, MANUFACTURING_TEMPLATE, step.sequence);
      expect(actions.length).toBeGreaterThan(0);
      expect(actions[0].style).toBe('primary');
      expect(actions[0].label).toContain('Commercial');
      expect(actions[0].label).toContain('Consolidation');
      expect(actions[0].targetStatus).toBe('commercial');
    });
  });

  describe('Step 5: Commercial — Cost Entry (cost_entry)', () => {
    it('generates "Complete Costing & Send to Management" action', () => {
      const step = MANUFACTURING_TEMPLATE[7]; // Commercial at sequence 5
      const actions = generateActionsFromStep(step, MANUFACTURING_TEMPLATE, step.sequence);
      expect(actions.length).toBeGreaterThan(0);
      expect(actions[0].style).toBe('primary');
      expect(actions[0].label).toContain('Management');
      expect(actions[0].label).toContain('Costing');
      expect(actions[0].targetStatus).toBe('management');
    });
  });

  describe('Step 6: Management — Approval (management_approval)', () => {
    it('generates Approve/Reject/Rework actions', () => {
      const step = MANUFACTURING_TEMPLATE[8]; // Management at sequence 6
      const actions = generateActionsFromStep(step, MANUFACTURING_TEMPLATE, step.sequence);
      expect(actions.length).toBeGreaterThanOrEqual(2);

      const approve = actions.find(a => a.id === 'approve');
      expect(approve).toBeDefined();
      expect(approve!.style).toBe('success');
      expect(approve!.targetStatus).toBe('__advance_next__');

      const reject = actions.find(a => a.style === 'warning');
      expect(reject).toBeDefined();
      expect(reject!.targetStatus).toBe('__go_back_one__');
    });

    it('offers Request Rework option (go back two steps)', () => {
      const step = MANUFACTURING_TEMPLATE[8]; // Management at sequence 6
      const actions = generateActionsFromStep(step, MANUFACTURING_TEMPLATE, step.sequence);
      const rework = actions.find(a => a.style === 'danger');
      expect(rework).toBeDefined();
      expect(rework!.targetStatus).toBe('__go_back_two__');
    });
  });

  describe('Step 7: Commercial — Quote Preparation (quote_preparation)', () => {
    it('generates "Submit Quote & Send to Business Development" action', () => {
      const step = MANUFACTURING_TEMPLATE[9]; // Commercial quote prep at sequence 7
      const actions = generateActionsFromStep(step, MANUFACTURING_TEMPLATE, step.sequence);
      expect(actions.length).toBeGreaterThan(0);
      expect(actions[0].style).toBe('primary');
      expect(actions[0].label).toContain('Business Development');
      expect(actions[0].label).toContain('Submit Quote');
    });
  });

  describe('Step 8: Business Development — Submission (last step)', () => {
    it('generates Won/Lost terminal actions (no forward step)', () => {
      const step = MANUFACTURING_TEMPLATE[10]; // BD final at sequence 8
      const actions = generateActionsFromStep(step, MANUFACTURING_TEMPLATE, step.sequence);
      expect(actions.length).toBe(2);

      const won = actions.find(a => a.targetStatus === 'won');
      expect(won).toBeDefined();
      expect(won!.style).toBe('success');

      const lost = actions.find(a => a.targetStatus === 'lost');
      expect(lost).toBeDefined();
      expect(lost!.style).toBe('danger');
    });
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// TEST SUITE: Edge Cases
// ═══════════════════════════════════════════════════════════════════════════════

describe('generateActionsFromStep — Edge Cases', () => {

  it('management screen_key fallback: department named "Management" with document_review screen_key', () => {
    const stepsWithUnseedKey: TestStep[] = [
      makeStep({ department_name: 'Business Development', sequence: 1, screen_key: 'intake_form' }),
      makeStep({ department_name: 'Product Development', sequence: 2, screen_key: 'document_review' }),
      makeStep({ department_name: 'Management', sequence: 3, screen_key: 'document_review' }), // unseeded
      makeStep({ department_name: 'Business Development', sequence: 4, screen_key: 'submission', id: 'step-4-bd-final' }),
    ];
    const step = stepsWithUnseedKey[2]; // Management with wrong screen_key
    const actions = generateActionsFromStep(step, stepsWithUnseedKey, step.sequence);
    // Should still generate management approval actions (Approve/Reject)
    const approve = actions.find(a => a.id === 'approve');
    expect(approve).toBeDefined();
    expect(approve!.targetStatus).toBe('__advance_next__');
  });

  it('returns empty when no actions can be determined (single-step template)', () => {
    const singleStep: TestStep[] = [
      makeStep({ department_name: 'Admin', sequence: 1, screen_key: 'intake_form' }),
    ];
    const actions = generateActionsFromStep(singleStep[0], singleStep, 1);
    // Last step → Won/Lost
    expect(actions.length).toBe(2);
    expect(actions.some(a => a.targetStatus === 'won')).toBe(true);
    expect(actions.some(a => a.targetStatus === 'lost')).toBe(true);
  });

  it('never generates empty actions for any sequential step with valid next steps', () => {
    // This is the KEY regression test — for every sequential step that has a next step,
    // at least one action must be generated.
    const sequentialSteps = MANUFACTURING_TEMPLATE.filter(s => s.is_parallel === 0);
    for (const step of sequentialSteps) {
      const actions = generateActionsFromStep(step, MANUFACTURING_TEMPLATE, step.sequence);
      expect(actions.length, `Step "${step.department_name}" (seq=${step.sequence}, screen_key=${step.screen_key}) should generate at least 1 action`).toBeGreaterThan(0);
    }
  });
});
