export const prerender = false;

/**
 * Customer Pricing Documents — Backward-Compatible Wrapper
 * ─────────────────────────────────────────────────────────
 * This file preserves the existing URL route:
 *   /workspace/rfqs/[id]/documents/customer-pricing
 *
 * It delegates all logic to the generic stage document handler.
 *
 * DO NOT add logic here. All document handling lives in
 * src/lib/documents/stage-document-handler.ts with configuration in
 * src/lib/documents/stage-configs/customer-pricing.config.ts
 */

import { createStageHandlers } from '../../../../../lib/documents/stage-document-handler';
import { CUSTOMER_PRICING_CONFIG } from '../../../../../lib/documents/stage-configs';

export const { GET, POST, PUT, DELETE } = createStageHandlers(CUSTOMER_PRICING_CONFIG);
