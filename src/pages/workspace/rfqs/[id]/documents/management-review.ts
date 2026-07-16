export const prerender = false;

/**
 * Management Review Documents — Backward-Compatible Wrapper
 * ──────────────────────────────────────────────────────────
 * This file preserves the existing URL route:
 *   /workspace/rfqs/[id]/documents/management-review
 *
 * It delegates all logic to the generic stage document handler.
 *
 * DO NOT add logic here. All document handling lives in
 * src/lib/documents/stage-document-handler.ts with configuration in
 * src/lib/documents/stage-configs/management-review.config.ts
 */

import { createStageHandlers } from '../../../../../lib/documents/stage-document-handler';
import { MANAGEMENT_REVIEW_CONFIG } from '../../../../../lib/documents/stage-configs';

export const { GET, POST, PUT, DELETE } = createStageHandlers(MANAGEMENT_REVIEW_CONFIG);
