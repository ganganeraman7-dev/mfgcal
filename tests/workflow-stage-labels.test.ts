import { describe, it, expect } from 'vitest';
import { getStageLabel, STAGE_LABELS, PIPELINE_STAGES } from '../src/lib/rfq-pipeline';

/**
 * STAGE LABEL — SINGLE SOURCE OF TRUTH
 * ------------------------------------
 * Every page (list, detail, dashboard, timeline, queue) must render the SAME
 * label for the SAME status. These tests pin the canonical labels and assert
 * that legacy/refactor-era aliases collapse onto the same canonical label.
 */

describe('getStageLabel — canonical labels', () => {
  it('returns the canonical label for every pipeline stage', () => {
    for (const stage of PIPELINE_STAGES) {
      expect(getStageLabel(stage)).toBe(STAGE_LABELS[stage]);
    }
  });

  it('pins the standardized stage names', () => {
    expect(getStageLabel('new')).toBe('Business Development');
    expect(getStageLabel('reviewing')).toBe('Product Development');
    expect(getStageLabel('parallel_review')).toBe('Parallel Department Review');
    expect(getStageLabel('consolidation')).toBe('PD Consolidation');
    expect(getStageLabel('costing')).toBe('Customer Pricing');
    expect(getStageLabel('management_review')).toBe('Management Review');
    expect(getStageLabel('quote_ready')).toBe('Quote Ready');
    expect(getStageLabel('quote_sent')).toBe('Quote Submitted');
  });
});

describe('getStageLabel — legacy/refactor aliases collapse onto the same label', () => {
  const aliasPairs: [string, string][] = [
    ['rfq_received', 'new'],
    ['rfq_preparation', 'reviewing'],
    ['department_reviews', 'parallel_review'],
    ['development_consolidation', 'consolidation'],
    ['pricing_review', 'costing'],
    ['quote_preparation', 'quote_ready'],
    ['quote_submitted', 'quote_sent'],
  ];

  for (const [legacy, canonical] of aliasPairs) {
    it(`"${legacy}" renders identically to "${canonical}"`, () => {
      expect(getStageLabel(legacy)).toBe(getStageLabel(canonical));
    });
  }

  it('the same status never yields two different labels (no divergence)', () => {
    // Simulate the previously-divergent surfaces all calling the single source.
    const status = 'parallel_review';
    const listLabel = getStageLabel(status);
    const detailLabel = getStageLabel(status);
    const dashboardLabel = getStageLabel(status);
    const timelineLabel = getStageLabel(status);
    expect(new Set([listLabel, detailLabel, dashboardLabel, timelineLabel]).size).toBe(1);
    expect(listLabel).toBe('Parallel Department Review');
  });

  it('handles null/unknown gracefully', () => {
    expect(getStageLabel(null)).toBe('—');
    expect(getStageLabel(undefined)).toBe('—');
    expect(getStageLabel('some_future_stage')).toBe('Some Future Stage');
  });
});
