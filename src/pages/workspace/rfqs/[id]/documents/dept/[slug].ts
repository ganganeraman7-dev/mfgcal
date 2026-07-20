export const prerender = false;

/**
 * Dynamic Department Review Documents — Non-Colliding Route
 * ─────────────────────────────────────────────────────────
 * URL pattern: /workspace/rfqs/[id]/documents/dept/[slug]
 *
 * Moved from /workspace/rfqs/[id]/documents/[department] to avoid collision
 * with /workspace/rfqs/[id]/documents/[docId] (single-document operations).
 *
 * Handles document operations for ANY department that doesn't have a
 * dedicated static route file (e.g., mold-engineer-review, compound-development-review).
 *
 * All logic delegated to src/lib/documents/department-handler.ts
 */

import type { APIRoute } from 'astro';
import { createDepartmentHandlers } from '../../../../../../lib/documents/department-handler';

// Extract the department slug from the URL and delegate to the generic handler
const handler = (method: 'GET' | 'POST' | 'PUT' | 'DELETE'): APIRoute => {
  return async (context) => {
    const deptSlug = context.params.slug;
    if (!deptSlug) {
      return new Response(JSON.stringify({ error: 'Missing department slug parameter' }), {
        status: 400,
        headers: { 'Content-Type': 'application/json' },
      });
    }
    const handlers = createDepartmentHandlers(deptSlug);
    return handlers[method](context);
  };
};

export const GET: APIRoute = handler('GET');
export const POST: APIRoute = handler('POST');
export const PUT: APIRoute = handler('PUT');
export const DELETE: APIRoute = handler('DELETE');
