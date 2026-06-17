/**
 * RFQ Pipeline stage progression rules.
 * Forward-only movement. Won/Lost are terminal.
 */

export const PIPELINE_STAGES = ['new', 'reviewing', 'costing', 'quote_ready', 'quote_sent', 'won', 'lost'] as const;
export type PipelineStage = typeof PIPELINE_STAGES[number];

const TERMINAL: PipelineStage[] = ['won', 'lost'];

const VALID_TRANSITIONS: Record<PipelineStage, PipelineStage[]> = {
  new: ['reviewing'],
  reviewing: ['costing'],
  costing: ['quote_ready'],
  quote_ready: ['quote_sent'],
  quote_sent: ['won', 'lost'],
  won: [],
  lost: [],
};

export function canTransition(from: string, to: string): boolean {
  return VALID_TRANSITIONS[from as PipelineStage]?.includes(to as PipelineStage) ?? false;
}

/** Check if costing → quote_ready requires review validation */
export function requiresCostingValidation(from: string, to: string): boolean {
  return from === 'costing' && to === 'quote_ready';
}

export function isTerminal(status: string): boolean {
  return TERMINAL.includes(status as PipelineStage);
}

export function getStageIndex(status: string): number {
  return PIPELINE_STAGES.indexOf(status as PipelineStage);
}

export const BACKWARD_MSG = "RFQs can only move forward in the pipeline. Use Reopen RFQ if a previous stage is required.";

export interface StatusLogEntry {
  rfq_id: string;
  old_status: string;
  new_status: string;
  user_id: string;
  reason: string;
  created_at?: string;
}
