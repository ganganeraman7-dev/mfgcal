import { describe, it, expect, beforeAll } from 'vitest';
import { resolveNextSteps, resolvePreviousStep, validateTransition, type WorkflowStep } from '../src/lib/workflow/engine';

// Ensure crypto.randomUUID exists in the test environment
beforeAll(() => {
  if (typeof globalThis.crypto === 'undefined' || typeof globalThis.crypto.randomUUID !== 'function') {
    globalThis.crypto = { ...(globalThis.crypto || {}), randomUUID: () => 'test-uuid-' + Math.random().toString(36).slice(2) } as any;
  }
});

// ─── Step Factories ──────────────────────────────────────────────────────────

function makeStep(overrides: Partial<WorkflowStep> & { department_name: string; sequence: number }): WorkflowStep {
  return {
    id: `step-${overrides.sequence}-${overrides.department_name.toLowerCase().replace(/\s+/g, '-')}`,
    template_id: 'template-1',
    department_id: `dept-${overrides.department_name.toLowerCase().replace(/\s+/g, '-')}`,
    department_name: overrides.department_name,
    sequence: overrides.sequence,
    duration_days: overrides.duration_days ?? 3,
    is_parallel: overrides.is_parallel ?? 0,
    parallel_group: overrides.parallel_group ?? null,
    is_mandatory: overrides.is_mandatory ?? 1,
    ...overrides,
  };
}

// ─── Template Definitions ────────────────────────────────────────────────────

/** Manufacturing workflow (from spec Example 1) */
const MANUFACTURING_STEPS: WorkflowStep[] = [
  makeStep({ department_name: 'Business Development', sequence: 1 }),
  makeStep({ department_name: 'Product Development', sequence: 2 }),
  makeStep({ department_name: 'Manufacturing Engineering', sequence: 3, is_parallel: 1, parallel_group: 1 }),
  makeStep({ department_name: 'Tool Engineering', sequence: 3, is_parallel: 1, parallel_group: 1 }),
  makeStep({ department_name: 'Material', sequence: 3, is_parallel: 1, parallel_group: 1 }),
  makeStep({ department_name: 'Sourcing', sequence: 3, is_parallel: 1, parallel_group: 1 }),
  makeStep({ department_name: 'Product Development', sequence: 4, id: 'step-4-product-development-consolidation' }),
  makeStep({ department_name: 'Customer Pricing', sequence: 5 }),
  makeStep({ department_name: 'Management', sequence: 6 }),
  makeStep({ department_name: 'Quote Ready', sequence: 7 }),
  makeStep({ department_name: 'Business Development', sequence: 8, id: 'step-8-business-development-final' }),
];

/** Rubber industry workflow (from spec Example 2) */
const RUBBER_STEPS: WorkflowStep[] = [
  makeStep({ department_name: 'Sales', sequence: 1 }),
  makeStep({ department_name: 'Design', sequence: 2 }),
  makeStep({ department_name: 'Compound Development', sequence: 3 }),
  makeStep({ department_name: 'Production', sequence: 4 }),
  makeStep({ department_name: 'Quality', sequence: 5 }),
  makeStep({ department_name: 'Commercial', sequence: 6 }),
  makeStep({ department_name: 'Management', sequence: 7 }),
  makeStep({ department_name: 'Quote Sent', sequence: 8 }),
];

/** Electronics workflow (from spec Example 3) */
const ELECTRONICS_STEPS: WorkflowStep[] = [
  makeStep({ department_name: 'Sales', sequence: 1 }),
  makeStep({ department_name: 'Engineering', sequence: 2 }),
  makeStep({ department_name: 'PCB Review', sequence: 3 }),
  makeStep({ department_name: 'Procurement', sequence: 4 }),
  makeStep({ department_name: 'Quality', sequence: 5 }),
  makeStep({ department_name: 'Finance', sequence: 6 }),
  makeStep({ department_name: 'Management', sequence: 7 }),
  makeStep({ department_name: 'Proposal Sent', sequence: 8 }),
];


// ═══════════════════════════════════════════════════════════════════════════════
// TEST SUITE: Manufacturing Workflow
// ═══════════════════════════════════════════════════════════════════════════════

describe('Manufacturing Workflow (resolveNextSteps)', () => {
  it('step 1 (BD) → step 2 (PD) — sequential', () => {
    const next = resolveNextSteps(MANUFACTURING_STEPS, 1);
    expect(next).toHaveLength(1);
    expect(next[0].department_name).toBe('Product Development');
    expect(next[0].sequence).toBe(2);
  });

  it('step 2 (PD) → parallel group (MFG, Tool, Material, Sourcing)', () => {
    const next = resolveNextSteps(MANUFACTURING_STEPS, 2);
    expect(next).toHaveLength(4);
    expect(next.every(s => s.is_parallel === 1)).toBe(true);
    expect(next.every(s => s.parallel_group === 1)).toBe(true);
    const names = next.map(s => s.department_name).sort();
    expect(names).toEqual(['Manufacturing Engineering', 'Material', 'Sourcing', 'Tool Engineering']);
  });

  it('parallel group (seq 3) → step 4 (PD Consolidation) — sequential after parallel', () => {
    const next = resolveNextSteps(MANUFACTURING_STEPS, 3);
    expect(next).toHaveLength(1);
    expect(next[0].department_name).toBe('Product Development');
    expect(next[0].sequence).toBe(4);
  });

  it('step 4 (PD Consolidation) → step 5 (Customer Pricing)', () => {
    const next = resolveNextSteps(MANUFACTURING_STEPS, 4);
    expect(next).toHaveLength(1);
    expect(next[0].department_name).toBe('Customer Pricing');
    expect(next[0].sequence).toBe(5);
  });

  it('step 5 (Customer Pricing) → step 6 (Management)', () => {
    const next = resolveNextSteps(MANUFACTURING_STEPS, 5);
    expect(next).toHaveLength(1);
    expect(next[0].department_name).toBe('Management');
  });

  it('step 6 (Management) → step 7 (Quote Ready)', () => {
    const next = resolveNextSteps(MANUFACTURING_STEPS, 6);
    expect(next).toHaveLength(1);
    expect(next[0].department_name).toBe('Quote Ready');
  });

  it('step 7 (Quote Ready) → step 8 (BD final)', () => {
    const next = resolveNextSteps(MANUFACTURING_STEPS, 7);
    expect(next).toHaveLength(1);
    expect(next[0].department_name).toBe('Business Development');
    expect(next[0].sequence).toBe(8);
  });

  it('step 8 (BD final) → no more steps (workflow complete)', () => {
    const next = resolveNextSteps(MANUFACTURING_STEPS, 8);
    expect(next).toHaveLength(0);
  });
});

describe('Manufacturing Workflow (resolvePreviousStep)', () => {
  it('step 1 → no previous step', () => {
    const prev = resolvePreviousStep(MANUFACTURING_STEPS, 1);
    expect(prev).toBeNull();
  });

  it('step 2 → step 1 (BD)', () => {
    const prev = resolvePreviousStep(MANUFACTURING_STEPS, 2);
    expect(prev).not.toBeNull();
    expect(prev!.department_name).toBe('Business Development');
    expect(prev!.sequence).toBe(1);
  });

  it('step 4 (consolidation) → step 3 (parallel group member)', () => {
    const prev = resolvePreviousStep(MANUFACTURING_STEPS, 4);
    expect(prev).not.toBeNull();
    expect(prev!.sequence).toBe(3);
    expect(prev!.is_parallel).toBe(1);
  });
});


// ═══════════════════════════════════════════════════════════════════════════════
// TEST SUITE: Rubber Industry Workflow
// ═══════════════════════════════════════════════════════════════════════════════

describe('Rubber Workflow (resolveNextSteps) — fully sequential, no parallel', () => {
  it('Sales → Design', () => {
    const next = resolveNextSteps(RUBBER_STEPS, 1);
    expect(next).toHaveLength(1);
    expect(next[0].department_name).toBe('Design');
  });

  it('Design → Compound Development', () => {
    const next = resolveNextSteps(RUBBER_STEPS, 2);
    expect(next).toHaveLength(1);
    expect(next[0].department_name).toBe('Compound Development');
  });

  it('Compound Development → Production', () => {
    const next = resolveNextSteps(RUBBER_STEPS, 3);
    expect(next).toHaveLength(1);
    expect(next[0].department_name).toBe('Production');
  });

  it('Production → Quality', () => {
    const next = resolveNextSteps(RUBBER_STEPS, 4);
    expect(next).toHaveLength(1);
    expect(next[0].department_name).toBe('Quality');
  });

  it('Quality → Commercial', () => {
    const next = resolveNextSteps(RUBBER_STEPS, 5);
    expect(next).toHaveLength(1);
    expect(next[0].department_name).toBe('Commercial');
  });

  it('Commercial → Management', () => {
    const next = resolveNextSteps(RUBBER_STEPS, 6);
    expect(next).toHaveLength(1);
    expect(next[0].department_name).toBe('Management');
  });

  it('Management → Quote Sent', () => {
    const next = resolveNextSteps(RUBBER_STEPS, 7);
    expect(next).toHaveLength(1);
    expect(next[0].department_name).toBe('Quote Sent');
  });

  it('Quote Sent → workflow complete (no next steps)', () => {
    const next = resolveNextSteps(RUBBER_STEPS, 8);
    expect(next).toHaveLength(0);
  });

  it('full workflow traversal from start to end', () => {
    let seq = 1;
    const visited: string[] = [];
    while (true) {
      const current = RUBBER_STEPS.find(s => s.sequence === seq);
      if (!current) break;
      visited.push(current.department_name);
      const next = resolveNextSteps(RUBBER_STEPS, seq);
      if (next.length === 0) break;
      seq = next[0].sequence;
    }
    expect(visited).toEqual([
      'Sales', 'Design', 'Compound Development', 'Production',
      'Quality', 'Commercial', 'Management', 'Quote Sent',
    ]);
  });
});


// ═══════════════════════════════════════════════════════════════════════════════
// TEST SUITE: Electronics Workflow
// ═══════════════════════════════════════════════════════════════════════════════

describe('Electronics Workflow (resolveNextSteps) — fully sequential, no parallel', () => {
  it('Sales → Engineering', () => {
    const next = resolveNextSteps(ELECTRONICS_STEPS, 1);
    expect(next).toHaveLength(1);
    expect(next[0].department_name).toBe('Engineering');
  });

  it('Engineering → PCB Review', () => {
    const next = resolveNextSteps(ELECTRONICS_STEPS, 2);
    expect(next).toHaveLength(1);
    expect(next[0].department_name).toBe('PCB Review');
  });

  it('PCB Review → Procurement', () => {
    const next = resolveNextSteps(ELECTRONICS_STEPS, 3);
    expect(next).toHaveLength(1);
    expect(next[0].department_name).toBe('Procurement');
  });

  it('Procurement → Quality', () => {
    const next = resolveNextSteps(ELECTRONICS_STEPS, 4);
    expect(next).toHaveLength(1);
    expect(next[0].department_name).toBe('Quality');
  });

  it('Quality → Finance', () => {
    const next = resolveNextSteps(ELECTRONICS_STEPS, 5);
    expect(next).toHaveLength(1);
    expect(next[0].department_name).toBe('Finance');
  });

  it('Finance → Management', () => {
    const next = resolveNextSteps(ELECTRONICS_STEPS, 6);
    expect(next).toHaveLength(1);
    expect(next[0].department_name).toBe('Management');
  });

  it('Management → Proposal Sent', () => {
    const next = resolveNextSteps(ELECTRONICS_STEPS, 7);
    expect(next).toHaveLength(1);
    expect(next[0].department_name).toBe('Proposal Sent');
  });

  it('Proposal Sent → workflow complete', () => {
    const next = resolveNextSteps(ELECTRONICS_STEPS, 8);
    expect(next).toHaveLength(0);
  });

  it('full workflow traversal from start to end', () => {
    let seq = 1;
    const visited: string[] = [];
    while (true) {
      const current = ELECTRONICS_STEPS.find(s => s.sequence === seq);
      if (!current) break;
      visited.push(current.department_name);
      const next = resolveNextSteps(ELECTRONICS_STEPS, seq);
      if (next.length === 0) break;
      seq = next[0].sequence;
    }
    expect(visited).toEqual([
      'Sales', 'Engineering', 'PCB Review', 'Procurement',
      'Quality', 'Finance', 'Management', 'Proposal Sent',
    ]);
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// TEST SUITE: Transition Validation
// ═══════════════════════════════════════════════════════════════════════════════

describe('validateTransition', () => {
  it('allows forward progression', () => {
    const result = validateTransition(MANUFACTURING_STEPS, 1, MANUFACTURING_STEPS[1].id);
    expect(result.valid).toBe(true);
  });

  it('allows same-sequence (parallel group member)', () => {
    // From seq 3, targeting another seq 3 step (same parallel group)
    const result = validateTransition(MANUFACTURING_STEPS, 3, MANUFACTURING_STEPS[3].id); // Tool Engineering
    expect(result.valid).toBe(true);
  });

  it('blocks backward movement', () => {
    const result = validateTransition(MANUFACTURING_STEPS, 5, MANUFACTURING_STEPS[0].id); // Back to BD
    expect(result.valid).toBe(false);
    expect(result.reason).toContain('backward');
  });

  it('rejects unknown step ID', () => {
    const result = validateTransition(MANUFACTURING_STEPS, 1, 'nonexistent-step-id');
    expect(result.valid).toBe(false);
    expect(result.reason).toContain('not found');
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// TEST SUITE: Parallel Group Handling
// ═══════════════════════════════════════════════════════════════════════════════

describe('Parallel Group Handling (Manufacturing)', () => {
  it('identifies all members of parallel group 1', () => {
    const group = MANUFACTURING_STEPS.filter(s => s.parallel_group === 1);
    expect(group).toHaveLength(4);
    expect(group.every(s => s.is_parallel === 1)).toBe(true);
    expect(group.every(s => s.sequence === 3)).toBe(true);
  });

  it('next step after parallel group is consolidated (sequential)', () => {
    const next = resolveNextSteps(MANUFACTURING_STEPS, 3);
    expect(next).toHaveLength(1);
    expect(next[0].is_parallel).toBe(0);
    expect(next[0].sequence).toBe(4);
  });

  it('no parallel groups in rubber workflow', () => {
    const parallel = RUBBER_STEPS.filter(s => s.is_parallel === 1);
    expect(parallel).toHaveLength(0);
  });

  it('no parallel groups in electronics workflow', () => {
    const parallel = ELECTRONICS_STEPS.filter(s => s.is_parallel === 1);
    expect(parallel).toHaveLength(0);
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// TEST SUITE: Workflow Completion Detection
// ═══════════════════════════════════════════════════════════════════════════════

describe('Workflow Completion Detection', () => {
  it('manufacturing: last step has no next', () => {
    const maxSeq = Math.max(...MANUFACTURING_STEPS.map(s => s.sequence));
    const next = resolveNextSteps(MANUFACTURING_STEPS, maxSeq);
    expect(next).toHaveLength(0);
  });

  it('rubber: last step has no next', () => {
    const maxSeq = Math.max(...RUBBER_STEPS.map(s => s.sequence));
    const next = resolveNextSteps(RUBBER_STEPS, maxSeq);
    expect(next).toHaveLength(0);
  });

  it('electronics: last step has no next', () => {
    const maxSeq = Math.max(...ELECTRONICS_STEPS.map(s => s.sequence));
    const next = resolveNextSteps(ELECTRONICS_STEPS, maxSeq);
    expect(next).toHaveLength(0);
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// TEST SUITE: Generic Engine — No Hardcoded Assumptions
// ═══════════════════════════════════════════════════════════════════════════════

describe('Engine has zero hardcoded department names', () => {
  it('works with completely custom department names', () => {
    const customSteps: WorkflowStep[] = [
      makeStep({ department_name: 'Alpha Team', sequence: 1 }),
      makeStep({ department_name: 'Beta Review', sequence: 2 }),
      makeStep({ department_name: 'Gamma Validation', sequence: 3, is_parallel: 1, parallel_group: 1 }),
      makeStep({ department_name: 'Delta Testing', sequence: 3, is_parallel: 1, parallel_group: 1 }),
      makeStep({ department_name: 'Epsilon Approval', sequence: 4 }),
      makeStep({ department_name: 'Zeta Dispatch', sequence: 5 }),
    ];

    // Full traversal
    let seq = 1;
    const visited: string[] = [];
    while (true) {
      const current = customSteps.find(s => s.sequence === seq && s.is_parallel === 0) || customSteps.find(s => s.sequence === seq);
      if (!current) break;
      visited.push(current.department_name);
      const next = resolveNextSteps(customSteps, seq);
      if (next.length === 0) break;
      seq = next[0].sequence;
    }

    expect(visited).toEqual([
      'Alpha Team', 'Beta Review', 'Gamma Validation', 'Epsilon Approval', 'Zeta Dispatch',
    ]);
  });

  it('handles a workflow with only 2 steps', () => {
    const minimal: WorkflowStep[] = [
      makeStep({ department_name: 'Intake', sequence: 1 }),
      makeStep({ department_name: 'Done', sequence: 2 }),
    ];
    const next = resolveNextSteps(minimal, 1);
    expect(next).toHaveLength(1);
    expect(next[0].department_name).toBe('Done');
    expect(resolveNextSteps(minimal, 2)).toHaveLength(0);
  });

  it('handles a workflow with multiple parallel groups', () => {
    const multiParallel: WorkflowStep[] = [
      makeStep({ department_name: 'Start', sequence: 1 }),
      makeStep({ department_name: 'Review A', sequence: 2, is_parallel: 1, parallel_group: 1 }),
      makeStep({ department_name: 'Review B', sequence: 2, is_parallel: 1, parallel_group: 1 }),
      makeStep({ department_name: 'Middle', sequence: 3 }),
      makeStep({ department_name: 'Test X', sequence: 4, is_parallel: 1, parallel_group: 2 }),
      makeStep({ department_name: 'Test Y', sequence: 4, is_parallel: 1, parallel_group: 2 }),
      makeStep({ department_name: 'Test Z', sequence: 4, is_parallel: 1, parallel_group: 2 }),
      makeStep({ department_name: 'End', sequence: 5 }),
    ];

    // Start → parallel group 1 (2 members)
    const fromStart = resolveNextSteps(multiParallel, 1);
    expect(fromStart).toHaveLength(2);
    expect(fromStart.every(s => s.parallel_group === 1)).toBe(true);

    // Parallel group 1 → Middle (sequential)
    const fromGroup1 = resolveNextSteps(multiParallel, 2);
    expect(fromGroup1).toHaveLength(1);
    expect(fromGroup1[0].department_name).toBe('Middle');

    // Middle → parallel group 2 (3 members)
    const fromMiddle = resolveNextSteps(multiParallel, 3);
    expect(fromMiddle).toHaveLength(3);
    expect(fromMiddle.every(s => s.parallel_group === 2)).toBe(true);

    // Parallel group 2 → End
    const fromGroup2 = resolveNextSteps(multiParallel, 4);
    expect(fromGroup2).toHaveLength(1);
    expect(fromGroup2[0].department_name).toBe('End');
  });
});
