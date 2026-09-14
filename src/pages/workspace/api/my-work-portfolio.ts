/**
 * Project Lead Portfolio API — GET /workspace/api/my-work-portfolio
 * =================================================================
 *
 * Phase 6: Exposes the Project Lead PORTFOLIO composition (portfolio KPIs,
 * health distribution, milestone performance, portfolio-wide risk/overdue/
 * blocked rollups, department/workstream performance, and Customer→Project
 * rollups) that the generic "My Work" workspace renders when — and ONLY when —
 * the requesting user is the authoritative Project Lead (= existing Project
 * Driver record, projects.project_driver_user_id) of at least one ACTIVE project.
 *
 * Part of the EXISTING generic workspace data API family (alongside
 * /workspace/api/my-work and /workspace/api/my-work-driver). NOT a separate
 * hardcoded project-lead/project-manager dashboard route (roadmap §10).
 *
 * Security / correctness:
 *   - Identity resolved from the authenticated session (locals.user) — the
 *     client can never supply a different user_id (roadmap §12).
 *   - Every query is company-scoped AND lead-scoped in the service: the user
 *     only sees projects where projects.project_driver_user_id = their id.
 *   - Being a Project Lead grants NO new access_type / permission tier — this
 *     endpoint requires only an authenticated session with a company. It exposes
 *     only the caller's own led projects.
 *   - Read-only. No mutation. No SQL/business logic here (delegated to service).
 */
import type { APIRoute } from 'astro';
import { env } from 'cloudflare:workers';
import { getProjectLeadPortfolio } from '../../../lib/project-portfolio-service';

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
      error: { code: 'FORBIDDEN', message: 'You must belong to a workspace to access your portfolio.' },
    }), { status: 403, headers: { 'Content-Type': 'application/json' } });
  }

  try {
    const portfolio = await getProjectLeadPortfolio(env.DB, user.company_id, user.id);

    return new Response(JSON.stringify({
      success: true,
      data: portfolio,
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
    console.error('[My Work Portfolio API] Composition failure:', message);

    return new Response(JSON.stringify({
      success: false,
      error: { code: 'COMPOSITION_FAILURE', message: 'Failed to load your Project Lead portfolio. Please try again.' },
    }), { status: 500, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });
  }
};
