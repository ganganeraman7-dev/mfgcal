/**
 * Management Portfolio Oversight API — GET /workspace/api/my-work-management-portfolio
 * ====================================================================================
 *
 * Phase 6: Exposes the company-wide PROJECT portfolio oversight composition
 * (company project KPIs, health distribution, department/workstream performance,
 * at-risk & overdue project alert lists) that the generic "My Work" workspace
 * renders when — and ONLY when — the requesting user has management/admin
 * authorization (isManagementUser).
 *
 * This is DISTINCT from:
 *   - the Phase 5 management workspace (/workspace/api/my-work-management), which
 *     covers the company-wide RFQ portfolio; and
 *   - the Phase 6 Project Lead portfolio (/workspace/api/my-work-portfolio), which
 *     is scoped to the caller's OWN led projects.
 * Leading a project NEVER elevates a user to Management (roadmap §7).
 *
 * Part of the EXISTING generic workspace data API family. NOT a separate
 * hardcoded management dashboard route.
 *
 * Security / correctness:
 *   - Identity resolved from the authenticated session (locals.user).
 *   - Company-scoped + authorization-gated inside the service (management/admin).
 *   - Read-only. No SQL/business logic here (delegated to service).
 */
import type { APIRoute } from 'astro';
import { env } from 'cloudflare:workers';
import { getManagementPortfolio } from '../../../lib/management-portfolio-service';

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
    const workspace = await getManagementPortfolio(env.DB, user as any);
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
    console.error('[My Work Management Portfolio API] Composition failure:', message);
    return new Response(JSON.stringify({
      success: false,
      error: { code: 'COMPOSITION_FAILURE', message: 'Failed to load the management portfolio. Please try again.' },
    }), { status: 500, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });
  }
};
