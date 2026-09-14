/**
 * Management Workspace API — GET /workspace/api/my-work-management
 * ================================================================
 *
 * Phase 5: Exposes the Management composition (company-wide KPIs + department
 * bottlenecks + alert lists) that the generic "My Work" workspace renders when —
 * and ONLY when — the requesting user has management/admin authorization
 * (isManagementUser). This is DISTINCT from the Project Driver composition and
 * is NEVER granted merely because a user drives a project (roadmap §18).
 *
 * Part of the EXISTING generic workspace data API family. NOT a separate
 * hardcoded management dashboard route (roadmap §10/§13).
 *
 * Security / correctness:
 *   - Identity resolved from the authenticated session (locals.user).
 *   - Company-scoped + authorization-gated inside the service (management/admin).
 *   - Read-only. No SQL/business logic here.
 */
import type { APIRoute } from 'astro';
import { env } from 'cloudflare:workers';
import { getManagementWorkspace } from '../../../lib/management-workspace-service';

export const GET: APIRoute = async ({ locals }) => {
  const user = locals.user;
  if (!user) {
    return new Response(JSON.stringify({
      success: false,
      error: { code: 'UNAUTHORIZED', message: 'Authentication required. Please log in.' },
    }), { status: 401, headers: { 'Content-Type': 'application/json' } });
  }
  if (!user.company_id) {
    return new Response(JSON.stringify({
      success: false,
      error: { code: 'FORBIDDEN', message: 'You must belong to a workspace to access this composition.' },
    }), { status: 403, headers: { 'Content-Type': 'application/json' } });
  }

  try {
    const workspace = await getManagementWorkspace(env.DB, user as any);
    return new Response(JSON.stringify({
      success: true,
      data: workspace,
      generated_at: new Date().toISOString(),
    }), {
      status: 200,
      headers: {
        'Content-Type': 'application/json',
        'Cache-Control': 'no-store, no-cache, must-revalidate, private',
      },
    });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Unknown failure';
    console.error('[My Work Management API] Composition failure:', message);
    return new Response(JSON.stringify({
      success: false,
      error: { code: 'COMPOSITION_FAILURE', message: 'Failed to load your management workspace. Please try again.' },
    }), { status: 500, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });
  }
};
