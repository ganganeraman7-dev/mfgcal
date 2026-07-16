export const prerender = false;

/**
 * Department Handoff Documents — Backward-Compatible Wrapper
 * ──────────────────────────────────────────────────────────
 * This file preserves the existing URL route:
 *   /workspace/rfqs/[id]/documents/department-handoff
 *
 * It delegates all logic to the generic stage document handler.
 *
 * DO NOT add logic here. All document handling lives in
 * src/lib/documents/stage-document-handler.ts with configuration in
 * src/lib/documents/stage-configs/department-handoff.config.ts
 */

import { createStageHandlers } from '../../../../../lib/documents/stage-document-handler';
import { DEPARTMENT_HANDOFF_CONFIG } from '../../../../../lib/documents/stage-configs';

export const { GET, POST, PUT, DELETE } = createStageHandlers(DEPARTMENT_HANDOFF_CONFIG);
