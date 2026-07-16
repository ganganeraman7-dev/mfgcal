export const prerender = false;

/**
 * PD Consolidation Documents — Backward-Compatible Wrapper
 * ─────────────────────────────────────────────────────────
 * This file preserves the existing URL route:
 *   /workspace/rfqs/[id]/documents/pd-consolidation
 *
 * It delegates all logic to the generic stage document handler.
 *
 * DO NOT add logic here. All document handling lives in
 * src/lib/documents/stage-document-handler.ts with configuration in
 * src/lib/documents/stage-configs/pd-consolidation.config.ts
 */

import { createStageHandlers } from '../../../../../lib/documents/stage-document-handler';
import { PD_CONSOLIDATION_CONFIG } from '../../../../../lib/documents/stage-configs';

export const { GET, POST, PUT, DELETE } = createStageHandlers(PD_CONSOLIDATION_CONFIG);
