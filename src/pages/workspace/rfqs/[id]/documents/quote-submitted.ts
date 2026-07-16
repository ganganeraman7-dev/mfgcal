export const prerender = false;

/**
 * Quote Submitted Documents — Backward-Compatible Wrapper
 * ────────────────────────────────────────────────────────
 * This file preserves the existing URL route:
 *   /workspace/rfqs/[id]/documents/quote-submitted
 *
 * It delegates all logic to the generic stage document handler.
 * Note: Only GET and POST are supported (no PUT/DELETE — documents are immutable).
 *
 * DO NOT add logic here. All document handling lives in
 * src/lib/documents/stage-document-handler.ts with configuration in
 * src/lib/documents/stage-configs/quote-submitted.config.ts
 */

import { createStageHandlers } from '../../../../../lib/documents/stage-document-handler';
import { QUOTE_SUBMITTED_CONFIG } from '../../../../../lib/documents/stage-configs';

export const { GET, POST } = createStageHandlers(QUOTE_SUBMITTED_CONFIG);
