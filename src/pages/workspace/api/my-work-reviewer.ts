/**
 * Reviewer / Department Workspace API — GET /workspace/api/my-work-reviewer
 * =========================================================================
 *
 * Phase 5: Exposes the Reviewer/Department composition (personal review-task
 * KPIs + technical PD RFQ overview + parallel department status) that the
 * generic "My Work" workspace renders when — and ONLY when — the requesting user
 * has department-review task assignments OR is a technical (PD) user who can
 * view all RFQs. Composition is driven by ASSIGNMENTS and responsibility, never
 * by a hardcoded department (roadmap §5/§8).
 *
 * Part of the EXISTING generic workspace data API family. NOT a separate
 * hardcoded department-reviewer dashboard route (roadmap §10/§13).
 *
 * Security / correctness:
 *   - Identity resolved from the authenticated session (locals.user).
 *   - Reviewer KPIs count ONLY the user's own assigned tasks; RFQ counts use the
 *     canonical authorized scope inside the service.
 *   - Read-only. No SQL/business logic here.
 */
import type { APIRoute } from 'astro';
import { env } from 'cloudflare:workers';
import { getReviewerWorkspace } from '../../../lib/reviewer-workspace-service';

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
    const workspace = await getReviewerWorkspace(env.DB, user as any);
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
    console.error('[My Work Reviewer API] Composition failure:', message);
    return new Response(JSON.stringify({
      success: false,
      error: { code: 'COMPOSITION_FAILURE', message: 'Failed to load your reviewer workspace. Please try again.' },
    }), { status: 500, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });
  }
};
