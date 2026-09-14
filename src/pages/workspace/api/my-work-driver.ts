/**
 * Project Driver Workspace API — GET /workspace/api/my-work-driver
 * ================================================================
 *
 * Phase 4: Exposes the Project Driver composition that the generic "My Work"
 * workspace uses to render Project-oriented widgets (My Projects, Health,
 * Milestones, Overdue, Blocked, Risks, Department status, portfolio KPIs) when —
 * and ONLY when — the requesting user is the authoritative Project Driver of at
 * least one ACTIVE project.
 *
 * This endpoint is part of the EXISTING generic workspace data API family
 * (alongside /workspace/api/my-work). It is NOT a separate hardcoded
 * "project-driver-dashboard" / "project-manager-dashboard" (roadmap §19/§23).
 *
 * Security / correctness:
 *   - Identity is resolved from the authenticated session (locals.user) — the
 *     client can never supply a different user_id (roadmap §20).
 *   - Every query is company-scoped (via the service) AND driver-scoped: the
 *     user only sees projects where projects.project_driver_user_id = their id.
 *   - Being a Project Driver grants NO new access_type / permission tier — this
 *     endpoint requires only an authenticated session with a company (roadmap
 *     §19/§20). It exposes only the caller's own driven projects.
 *   - Read-only. No mutation. No SQL/business logic here (delegated to service).
 */
import type { APIRoute } from 'astro';
import { env } from 'cloudflare:workers';
import { getDriverWorkspace } from '../../../lib/project-driver-workspace-service';

export const GET: APIRoute = async ({ locals }) => {
  // ─── Authentication ─────────────────────────────────────────────────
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
      error: { code: 'FORBIDDEN', message: 'You must belong to a workspace to access your projects.' },
    }), { status: 403, headers: { 'Content-Type': 'application/json' } });
  }

  // ─── Compose (company + driver scoped in the service) ────────────────
  try {
    const workspace = await getDriverWorkspace(env.DB, user.company_id, user.id);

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
    console.error('[My Work Driver API] Composition failure:', message);

    return new Response(JSON.stringify({
      success: false,
      error: { code: 'COMPOSITION_FAILURE', message: 'Failed to load your Project Driver workspace. Please try again.' },
    }), { status: 500, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });
  }
};
