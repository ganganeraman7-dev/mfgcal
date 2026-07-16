export const prerender = false;

/**
 * Manufacturing Engineering Review Documents — Backward-Compatible Wrapper
 * ────────────────────────────────────────────────────────────────────────
 * This file preserves the existing URL route:
 *   /workspace/rfqs/[id]/documents/mfg-review
 *
 * It delegates all logic to the generic department handler by injecting
 * 'mfg-review' as the department slug.
 *
 * DO NOT add logic here. All document handling lives in
 * src/lib/documents/department-handler.ts
 *
 * This wrapper exists solely for Astro static route priority (static > [param]).
 */

import { createDepartmentHandlers } from '../../../../../lib/documents/department-handler';

export const { GET, POST, PUT, DELETE } = createDepartmentHandlers('mfg-review');
