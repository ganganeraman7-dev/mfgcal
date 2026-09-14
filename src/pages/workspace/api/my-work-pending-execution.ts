/**
 * Project Execution Pending API — GET /workspace/api/my-work-pending-execution
 * ============================================================================
 *
 * Phase 2.5: Exposes the PRE-EXECUTION handoff composition used by the generic
 * "My Work" workspace to render the "Project Execution Pending" surface — the
 * planning-stage projects whose linked RFQ has been WON and which name the
 * CURRENT SESSION USER as the Intended Project Driver, awaiting them to start
 * execution.
 *
 * This is part of the EXISTING generic workspace data API family (alongside
 * /workspace/api/my-work and /workspace/api/my-work-driver). It is NOT a new
 * dashboard and NOT a parallel activation architecture (roadmap §2/§26).
 *
 * Security / correctness:
 *   - Identity is resolved from the authenticated session (locals.user) — the
 *     client can NEVER supply a different user_id to determine ownership
 *     (roadmap §3).
 *   - Every query is company-scoped AND intended-driver-scoped (the service only
 *     returns projects where the current user is the deterministic, unambiguous
 *     Intended Project Driver of a Won RFQ on a planning project).
 *   - Appearing here grants NO access_type / permission tier. The scoped
 *     authority to actually start execution is independently revalidated at the
 *     server by the start_execution endpoint (roadmap §8).
 *   - Read-only. No mutation. All SQL/business logic is delegated to the service.
 */
import type { APIRoute } from 'astro';
import { env } from 'cloudflare:workers';
import { getPendingExecutionHandoffs } from '../../../lib/project-driver-handoff-service';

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
      error: { code: 'FORBIDDEN', message: 'You must belong to a workspace to see pending execution handoffs.' },
    }), { status: 403, headers: { 'Content-Type': 'application/json' } });
  }

  try {
    const handoffs = await getPendingExecutionHandoffs(env.DB, user.company_id, user.id);

    return new Response(JSON.stringify({
      success: true,
      data: { handoffs, count: handoffs.length },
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
    console.error('[My Work Pending Execution API] Composition failure:', message);

    return new Response(JSON.stringify({
      success: false,
      error: { code: 'COMPOSITION_FAILURE', message: 'Failed to load pending execution handoffs. Please try again.' },
    }), { status: 500, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });
  }
};
