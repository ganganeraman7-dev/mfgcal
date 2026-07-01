import { describe, it, expect } from 'vitest';
import {
  WORKFLOW_MATRIX,
  MATRIX_STAGES,
} from '../src/lib/workflow/ownership-matrix';
import { getVisibleActions, canPerformAction } from '../src/lib/workflow/permissions';
import { OWNER_MAP, STAGE_LABELS, getNextStages, PIPELINE_STAGES } from '../src/lib/rfq-pipeline';

/**
 * WORKFLOW OWNERSHIP MATRIX — SINGLE SOURCE OF TRUTH
 * --------------------------------------------------
 * These tests pin the corrected workflow ownership and guarantee that the
 * permission engine and the pipeline transition engine both DERIVE from the
 * matrix (so a stage can never again be labelled "BD - Quote Send" in one
 * surface while another treats it as Customer Pricing work).
 */

const TERMINAL = ['won', 'lost', 'cancelled', 'archived'];

describe('Approved ownership', () => {
  it('Submit Quote (quote_ready) is owned by Customer Pricing — NOT Business Development', () => {
    expect(WORKFLOW_MATRIX.quote_ready.ownerAccessType).toBe('customer_pricing');
  });

  it('Recording the customer decision (quote_sent) is owned by Business Development', () => {
    expect(WORKFLOW_MATRIX.quote_sent.ownerAccessType).toBe('business_development');
  });

  it('every stage has a defined owner and label', () => {
    for (const stage of MATRIX_STAGES) {
      expect(WORKFLOW_MATRIX[stage].ownerAccessType, `owner for ${stage}`).toBeTypeOf('string');
      expect(WORKFLOW_MATRIX[stage].label, `label for ${stage}`).toBeTypeOf('string');
    }
  });
});

describe('Pipeline engine derives from the matrix', () => {
  it('VALID_TRANSITIONS match matrix.next for every canonical stage', () => {
    for (const stage of PIPELINE_STAGES) {
      expect(getNextStages(stage).slice().sort()).toEqual((WORKFLOW_MATRIX[stage]?.next ?? []).slice().sort());
    }
  });

  it('OWNER_MAP matches matrix ownerLabel', () => {
    for (const stage of PIPELINE_STAGES) {
      expect(OWNER_MAP[stage]).toBe(WORKFLOW_MATRIX[stage].ownerLabel);
    }
  });

  it('STAGE_LABELS match matrix label', () => {
    for (const stage of PIPELINE_STAGES) {
      expect(STAGE_LABELS[stage]).toBe(WORKFLOW_MATRIX[stage].label);
    }
  });
});

describe('Permission engine derives from the matrix', () => {
  it('the owning department sees exactly the matrix actions for each actionable stage', () => {
    for (const stage of MATRIX_STAGES) {
      const def = WORKFLOW_MATRIX[stage];
      if (def.actions.length === 0 || TERMINAL.includes(stage)) continue;
      const actions = getVisibleActions({ currentStatus: stage, userAccessType: def.ownerAccessType, userId: 'u1', assignedUserId: null });
      expect(actions.map((a) => a.targetStatus).sort(), `actions for ${stage}`).toEqual(def.actions.map((a) => a.targetStatus).sort());
    }
  });

  it('Customer Pricing CAN submit the quote (quote_ready → quote_sent)', () => {
    expect(canPerformAction({ currentStatus: 'quote_ready', userAccessType: 'customer_pricing', userId: 'u1' }, 'quote_sent')).toBe(true);
  });

  it('Business Development can NOT submit the quote (ownership corrected)', () => {
    expect(canPerformAction({ currentStatus: 'quote_ready', userAccessType: 'business_development', userId: 'u1' }, 'quote_sent')).toBe(false);
  });

  it('a non-owning department gets no actions (e.g. PD on a costing-stage RFQ)', () => {
    expect(getVisibleActions({ currentStatus: 'costing', userAccessType: 'product_development', userId: 'u1', assignedUserId: null })).toEqual([]);
  });
});
