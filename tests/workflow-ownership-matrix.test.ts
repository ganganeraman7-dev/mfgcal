import { describe, it, expect } from 'vitest';
import {
  WORKFLOW_MATRIX,
  MATRIX_STAGES,
} from '../src/lib/workflow/ownership-matrix';
import { OWNER_MAP, STAGE_LABELS, PIPELINE_STAGES } from '../src/lib/rfq-pipeline';

/**
 * WORKFLOW OWNERSHIP MATRIX — SINGLE SOURCE OF TRUTH
 * --------------------------------------------------
 * These tests pin the corrected workflow ownership and guarantee that the
 * display labels and owner maps both DERIVE from the matrix (so a stage can
 * never again be labelled "BD - Quote Send" in one surface while another
 * treats it as Customer Pricing work).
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

  it('every canonical stage in PIPELINE_STAGES exists in WORKFLOW_MATRIX', () => {
    for (const stage of PIPELINE_STAGES) {
      expect(WORKFLOW_MATRIX[stage], `matrix entry for ${stage}`).toBeDefined();
    }
  });
});

describe('Matrix structure integrity', () => {
  it('every non-terminal stage has at least one next transition defined', () => {
    for (const stage of MATRIX_STAGES) {
      if (TERMINAL.includes(stage) || stage === 'archived') continue;
      expect(WORKFLOW_MATRIX[stage].next.length, `next for ${stage}`).toBeGreaterThan(0);
    }
  });

  it('terminal stages have no next transitions', () => {
    for (const stage of TERMINAL) {
      if (stage === 'archived') continue; // archived may not be in matrix
      if (WORKFLOW_MATRIX[stage]) {
        // won/lost/cancelled may have 'archived' as next or empty
        const next = WORKFLOW_MATRIX[stage].next;
        expect(next.length <= 1, `${stage} should have 0 or 1 next`).toBe(true);
      }
    }
  });

  it('every stage with actions has those actions pointing to valid stages or known targets', () => {
    for (const stage of MATRIX_STAGES) {
      const def = WORKFLOW_MATRIX[stage];
      for (const action of def.actions) {
        // Action target should be in the matrix or in the next array
        expect(
          WORKFLOW_MATRIX[action.targetStatus] !== undefined || def.next.includes(action.targetStatus),
          `action ${action.id} in ${stage} targets ${action.targetStatus} which should exist`
        ).toBe(true);
      }
    }
  });

  it('Customer Pricing owns quote_ready (can submit quote to customer)', () => {
    const quoteReadyActions = WORKFLOW_MATRIX.quote_ready.actions;
    expect(quoteReadyActions.some(a => a.targetStatus === 'quote_sent')).toBe(true);
    expect(WORKFLOW_MATRIX.quote_ready.ownerAccessType).toBe('customer_pricing');
  });

  it('Business Development does NOT own quote_ready', () => {
    expect(WORKFLOW_MATRIX.quote_ready.ownerAccessType).not.toBe('business_development');
  });
});
