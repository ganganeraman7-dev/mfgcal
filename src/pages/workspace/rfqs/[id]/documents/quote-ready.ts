export const prerender = false;

/**
 * Quote Ready Documents — Backward-Compatible Wrapper
 * ────────────────────────────────────────────────────
 * This file preserves the existing URL route:
 *   /workspace/rfqs/[id]/documents/quote-ready
 *
 * It delegates all logic to the generic stage document handler.
 *
 * DO NOT add logic here. All document handling lives in
 * src/lib/documents/stage-document-handler.ts with configuration in
 * src/lib/documents/stage-configs/quote-ready.config.ts
 */

import { createStageHandlers } from '../../../../../lib/documents/stage-document-handler';
import { QUOTE_READY_CONFIG } from '../../../../../lib/documents/stage-configs';

export const { GET, POST, PUT, DELETE } = createStageHandlers(QUOTE_READY_CONFIG);
