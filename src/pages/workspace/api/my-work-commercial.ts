/**
 * Commercial Workspace API — GET /workspace/api/my-work-commercial
 * ================================================================
 *
 * Phase 5: Exposes the Commercial composition (BD + Pricing widgets) that the
 * generic "My Work" workspace renders when — and ONLY when — the requesting
 * user has the commercial permission profile (view_all RFQs + view financials:
 * admin, management, business_development, customer_pricing).
 *
 * Part of the EXISTING generic workspace data API family (alongside
 * /workspace/api/my-work and /workspace/api/my-work-driver). NOT a separate
 * hardcoded BD/Pricing dashboard route (roadmap §10/§13).
 *
 * Security / correctness:
 *   - Identity resolved from the authenticated session (locals.user) — never
 *     client-supplied.
 *   - Every metric is authorized-scope + company-scoped inside the service.
 *   - Financial values are gated by canViewFinancials in the service.
 *   - Read-only. No SQL/business logic here (delegated to the service).
 */
import type { APIRoute } from 'astro';
import { env } from 'cloudflare:workers';
import { getCommercialWorkspace } from '../../../lib/commercial-workspace-service';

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
    const workspace = await getCommercialWorkspace(env.DB, user as any);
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
    console.error('[My Work Commercial API] Composition failure:', message);
    return new Response(JSON.stringify({
      success: false,
      error: { code: 'COMPOSITION_FAILURE', message: 'Failed to load your commercial workspace. Please try again.' },
    }), { status: 500, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });
  }
};
