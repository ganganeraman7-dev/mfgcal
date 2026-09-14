import { env } from 'cloudflare:workers';
export const prerender = false;
import type { APIRoute } from 'astro';
import { resolveAccessType } from '../../../../lib/rbac';
import { advanceWorkflow } from '../../../../lib/rfq-pipeline';
import { logAudit, getClientIp } from '../../../../lib/audit';
import { getRecipientsByDept, dispatch } from '../../../../lib/notifications/service';
import { getWorkflowState, canUserActOnStep } from '../../../../lib/workflow/engine';

/**
 * RFQ Workflow Transition API (JSON)
 * 
 * POST - Advance the RFQ to a new workflow stage
 * 
 * Body: { action: 'advance_mgmt' | 'advance_status', new_status?: string }
 * 
 * When dynamic workflow is enabled (feature flag ON), actions are resolved from
 * the template. The legacy ACTION_MAP is used only when the flag is OFF.
 */

export const POST: APIRoute = async ({ params, request, locals }) => {
  const db = env.DB;
  const user = locals.user;
  if (!user) return json({ error: 'Unauthorized' }, 401);

  const rfqId = params.id;
  if (!rfqId) return json({ error: 'Missing RFQ ID' }, 400);

  const companyId = user.company_id;
  if (!companyId) return json({ error: 'No company context' }, 403);

  let body: any;
  try {
    body = await request.json();
  } catch {
    return json({ error: 'Invalid JSON body' }, 400);
  }

  const action = body.action as string;

  // Resolve target status based on engine mode
  let newStatus: string;

  // ─── DYNAMIC ENGINE PATH ─────────────────────────────────────────────
  // The dynamic engine determines progression SOLELY from:
  //   workflow_instances.current_step_id → current_sequence → resolveNextSteps()
  //
  // Legacy status codes (management_review, costing, quote_ready, etc.) are NEVER
  // used to select the next step. Only explicit step_ids or '__advance_next__' are valid.
  //
  // Special actions (reject, send_back) need backward navigation — these use
  // engine-level step resolution, not legacy status codes.
  // ─────────────────────────────────────────────────────────────────────

  // If caller provides an explicit step_id, use it directly (trusted)
  if (body.step_id) {
    newStatus = body.step_id;
  }
  // Terminal actions bypass step progression entirely
  else if (action === 'mark_won' || body.new_status === 'won') {
    newStatus = 'won';
  } else if (action === 'mark_lost' || body.new_status === 'lost') {
    newStatus = 'lost';
  } else if (body.new_status === 'cancelled') {
    newStatus = 'cancelled';
  }
  // Backward/special actions: reject, send_back — resolved to specific step via engine
  else if (action === 'reject' || action === 'send_back_pricing') {
    // Management rejects → go back to the Commercial/cost_entry step (previous step)
    newStatus = '__go_back_one__';
  } else if (action === 'send_back_pd') {
    // Management sends back to PD → go back two steps
    newStatus = '__go_back_two__';
  }
  // ALL forward actions use the engine's natural next step:
  // advance, advance_mgmt, advance_reviewing, advance_parallel,
  // advance_costing, approve, submit_quote, resubmit_to_mgmt
  else {
    newStatus = '__advance_next__';
  }

  if (!newStatus) {
    return json({ error: `Unknown action: ${action}. Provide action or new_status.` }, 400);
  }

  // Load the RFQ
  const rfq = await db.prepare('SELECT * FROM rfqs WHERE id = ? AND company_id = ?')
    .bind(rfqId, companyId).first<any>();
  if (!rfq) return json({ error: 'RFQ not found' }, 404);

  // ─── ANTI-REPLAY VALIDATION ──────────────────────────────────────────────
  // If the caller sends an expected_status (or from_status), validate it matches
  // the actual current RFQ status. This prevents replayed/stale requests where
  // the workflow has already advanced since the user loaded the page.
  const expectedStatus = body.expected_status || body.from_status;
  if (expectedStatus && expectedStatus !== rfq.status) {
    return json({
      error: 'Workflow state has changed since you loaded this page. Please refresh and try again.',
      current_status: rfq.status,
    }, 409);
  }

  // Prevent actions on terminal RFQs (except terminal outcomes handled specially)
  const terminalStatuses = ['won', 'lost', 'cancelled', 'completed'];
  const isTerminalTarget = terminalStatuses.includes(newStatus);
  if (terminalStatuses.includes(rfq.status) && !isTerminalTarget) {
    return json({ error: 'Cannot perform workflow actions on a completed or closed RFQ.' }, 409);
  }

  // Permission check
  const userAccessType = resolveAccessType(user);

  // Dynamic permission check: use the workflow engine
  const canAct = await canUserActOnStep(db, rfqId, companyId, userAccessType, user.id);
  const isTerminalAction = ['won', 'lost', 'cancelled'].includes(newStatus);

  // Diagnostic: log all permission context for debugging
  const workflowState = await getWorkflowState(db, rfqId, companyId);
  console.log('[workflow.ts PERMISSION DEBUG]', JSON.stringify({
    rfqId,
    userId: user.id,
    userEmail: user.email,
    userAccessType,
    userRawAccessType: user.access_type,
    action,
    newStatus,
    canAct,
    isTerminalAction,
    rfqStatus: rfq.status,
    workflowInstanceId: workflowState?.instance?.id || null,
    currentStepId: workflowState?.instance?.current_step_id || null,
    currentSequence: workflowState?.instance?.current_sequence || null,
    currentStepDepartment: workflowState?.currentStep?.department_name || null,
    currentStepScreenKey: workflowState?.currentStep?.screen_key || null,
    isTerminal: workflowState?.isTerminal || false,
    wouldDeny: !canAct && !isTerminalAction,
  }));

  // SECURITY: canUserActOnStep now properly handles admin/BD restrictions.
  // No separate admin/BD bypass — if canUserActOnStep denied, the user cannot act.
  // Terminal actions (won/lost/cancelled) are a special case: they can be set from
  // any workflow step, but ONLY by BD (RFQ lifecycle owner) or admin (if explicitly assigned).
  if (!canAct) {
    if (isTerminalAction) {
      // Terminal actions: only BD or explicitly-assigned admin can set these from any step
      const canSetTerminal = userAccessType === 'business_development' ||
        (userAccessType === 'admin' && (rfq.assigned_to === user.id || rfq.rfq_owner_id === user.id));
      if (!canSetTerminal) {
        return json({ error: 'Only Business Development or the assigned admin can set workflow outcomes.' }, 403);
      }
    } else {
      console.error('[workflow.ts PERMISSION DENIED]', JSON.stringify({
        rfqId,
        userId: user.id,
        userAccessType,
        currentStepDepartment: workflowState?.currentStep?.department_name || null,
        canAct,
        reason: 'canUserActOnStep returned false',
      }));
      return json({ error: 'You do not have permission to perform this action.' }, 403);
    }
  }
  // If canAct is true, fall through to side-effects and workflow advancement below.

  // ─── Side Effects (action-based) ──────────────────────────────────────────
  // These handle document locking, approval recording, validation, etc.
  // We check by `action` (semantic intent) rather than legacy status codes.

  // Customer Pricing → Management Review: validate and lock documents
  const isAdvanceToMgmt = action === 'advance_mgmt';
  if (isAdvanceToMgmt) {
    // Check minimum 1 customer pricing document
    const cpDocCount = await db.prepare(
      "SELECT COUNT(*) as cnt FROM documents WHERE rfq_id = ? AND company_id = ? AND source_type = 'customer_pricing'"
    ).bind(rfqId, companyId).first<{ cnt: number }>();
    if (!cpDocCount || cpDocCount.cnt < 1) {
      return json({ error: 'Please upload at least one Customer Pricing document before submitting.' }, 400);
    }

    // Lock all customer pricing documents
    const lockTs = new Date().toISOString().replace('T', ' ').slice(0, 19);
    await db.prepare("UPDATE documents SET is_locked = 1, updated_at = ? WHERE rfq_id = ? AND company_id = ? AND source_type = 'customer_pricing' AND is_locked = 0")
      .bind(lockTs, rfqId, companyId).run();
  }

  // Management Review → Approve: record approval and lock documents
  const isApprove = action === 'approve';
  if (isApprove) {
    const approvedAt = new Date().toISOString().replace('T', ' ').slice(0, 19);
    const approvalRemarks = (body.remarks as string | undefined)?.trim() || null;
    await db.prepare("UPDATE rfqs SET management_approved_at = ?, management_approved_by = ?, management_rejection_reason = NULL, management_remarks = ? WHERE id = ? AND company_id = ?")
      .bind(approvedAt, user.id, approvalRemarks, rfqId, companyId).run();

    // Lock all management_review documents
    await db.prepare("UPDATE documents SET is_locked = 1, updated_at = ? WHERE rfq_id = ? AND company_id = ? AND source_type = 'management_review' AND is_locked = 0")
      .bind(approvedAt, rfqId, companyId).run();
  }

  // Resubmit to Management (after send-back correction): clear rejection reason
  const isResubmitToMgmt = action === 'resubmit_to_mgmt' && rfq.management_rejection_reason;
  if (isResubmitToMgmt) {
    await db.prepare("UPDATE rfqs SET management_rejection_reason = NULL WHERE id = ? AND company_id = ?")
      .bind(rfqId, companyId).run();

    // Record in activity timeline
    try {
      const deptLabel = rfq.status === 'reviewing' ? 'Product Development' : 'Customer Pricing';
      await db.prepare(
        "INSERT INTO activity (id, user_id, type, entity_type, entity_id, description, metadata) VALUES (?, ?, 'resubmit_to_management', 'rfq', ?, ?, ?)"
      ).bind(
        crypto.randomUUID(), user.id, rfqId,
        `${deptLabel} resubmitted to Management after correction`,
        JSON.stringify({ from_status: rfq.status, resubmitted_by: user.id })
      ).run();
    } catch (e: any) {
      console.error('[workflow API] resubmit activity insert failed', rfqId, e?.message);
    }
  }

  // Management Review → Send back: require reason
  const isSendBack = action === 'reject' || action === 'send_back_pd' || action === 'send_back_pricing';
  if (isSendBack) {
    const reason = body.reason as string | undefined;
    if (!reason || reason.trim().length === 0) {
      return json({ error: 'A reason is required when sending back for revision.' }, 400);
    }

    await db.prepare("UPDATE rfqs SET management_rejection_reason = ?, management_approved_at = NULL, management_approved_by = NULL WHERE id = ? AND company_id = ?")
      .bind(reason.trim(), rfqId, companyId).run();

    // Record in activity timeline
    try {
      const targetLabel = (action === 'send_back_pd' || newStatus === 'reviewing') ? 'Product Development' : 'Customer Pricing';
      await db.prepare(
        "INSERT INTO activity (id, user_id, type, entity_type, entity_id, description, metadata) VALUES (?, ?, 'management_send_back', 'rfq', ?, ?, ?)"
      ).bind(
        crypto.randomUUID(), user.id, rfqId,
        `Management sent back to ${targetLabel}: ${reason.trim()}`,
        JSON.stringify({ target_status: newStatus, target_label: targetLabel, reason: reason.trim() })
      ).run();
    } catch (e: any) {
      console.error('[workflow API] activity timeline insert failed', rfqId, e?.message);
    }
  }

  // Quote Ready → Quote Sent: lock documents, record submission timestamp, finalize quote value
  const isSubmitQuote = action === 'submit_quote';
  if (isSubmitQuote) {
    const submittedAt = new Date().toISOString().replace('T', ' ').slice(0, 19);

    // Validate at least one quotation document exists (quote_ready or customer_pricing)
    const totalDocs = await db.prepare(
      "SELECT COUNT(*) as cnt FROM documents WHERE rfq_id = ? AND company_id = ? AND source_type IN ('quote_ready', 'customer_pricing')"
    ).bind(rfqId, companyId).first<{ cnt: number }>();
    if (!totalDocs || totalDocs.cnt < 1) {
      return json({ error: 'At least one quotation document must be uploaded before submitting.' }, 400);
    }

    // Record submission date/time and lock quote value
    // Also set customer_submission_date for backward compatibility with existing consumers.
    await db.prepare(
      "UPDATE rfqs SET quote_submitted_at = ?, customer_submission_date = ?, quote_submitted_by = ?, updated_at = ? WHERE id = ? AND company_id = ?"
    ).bind(submittedAt, submittedAt, user.id, submittedAt, rfqId, companyId).run();

    // Lock all quote_ready documents
    await db.prepare(
      "UPDATE documents SET is_locked = 1, updated_at = ? WHERE rfq_id = ? AND company_id = ? AND source_type = 'quote_ready' AND is_locked = 0"
    ).bind(submittedAt, rfqId, companyId).run();

    // Also lock customer_pricing documents if not already locked
    await db.prepare(
      "UPDATE documents SET is_locked = 1, updated_at = ? WHERE rfq_id = ? AND company_id = ? AND source_type = 'customer_pricing' AND is_locked = 0"
    ).bind(submittedAt, rfqId, companyId).run();

    // Record in activity timeline
    try {
      await db.prepare(
        "INSERT INTO activity (id, user_id, type, entity_type, entity_id, description, metadata) VALUES (?, ?, 'quote_submitted', 'rfq', ?, ?, ?)"
      ).bind(
        crypto.randomUUID(), user.id, rfqId,
        'Quotation submitted to customer.',
        JSON.stringify({ submitted_at: submittedAt, submitted_by: user.id, estimated_value: rfq.estimated_value, currency_code: rfq.currency_code })
      ).run();
    } catch (e: any) {
      console.error('[workflow API] quote submitted activity insert failed', rfqId, e?.message);
    }

    // Notify BD + Management that quote has been submitted to customer
    try {
      let customerName = '';
      if (rfq.customer_id) {
        const cust = await db.prepare('SELECT company_name FROM customers WHERE id = ?').bind(rfq.customer_id).first<{ company_name: string }>();
        customerName = cust?.company_name || '';
      }
      const recipients = [
        ...await getRecipientsByDept(db, companyId, 'BD'),
        ...await getRecipientsByDept(db, companyId, 'MGMT'),
      ];
      if (recipients.length > 0) {
        await dispatch(db, env, {
          type: 'quote_submitted',
          company_id: companyId,
          rfq_id: rfqId,
          recipients,
          vars: {
            rfq_number: rfq.rfq_number || rfq.internal_rfq_number || '',
            customer_name: customerName,
            rfq_link: `/workspace/rfqs/${rfqId}/`,
          },
          triggered_by: user.id,
        });
      }
    } catch (e: any) {
      console.error('[workflow API] quote submitted notification failed', rfqId, e?.message);
    }
  }

  // Perform the transition
  // Pass the signal directly: '__advance_next__' = forward, '__go_back_*' = backward, step_id, or terminal.
  const transitionTarget = newStatus;
  const result = await advanceWorkflow(db, rfqId, rfq.status, transitionTarget, user.id, companyId);
  if (!result.success) {
    return json({ error: result.error || 'Transition failed.' }, 400);
  }

  // Re-read the RFQ to get the actual new status (engine may have set it)
  const updatedRfq = await db.prepare('SELECT status FROM rfqs WHERE id = ? AND company_id = ?')
    .bind(rfqId, companyId).first<{ status: string }>();
  const actualNewStatus = updatedRfq?.status || newStatus;

  // Create rfq_outcomes record when RFQ is marked as Won or Lost
  if (actualNewStatus === 'won' || actualNewStatus === 'lost') {
    try {
      const outcomeDate = new Date().toISOString().replace('T', ' ').slice(0, 19);
      const businessValue = rfq.total_quote_value || rfq.estimated_value || null;
      const lossReason = actualNewStatus === 'lost' ? (body.reason || null) : null;

      await db.prepare(
        `INSERT INTO rfq_outcomes (id, company_id, rfq_id, outcome, outcome_date, business_value, loss_reason, created_by)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      ).bind(
        crypto.randomUUID(),
        companyId,
        rfqId,
        actualNewStatus,
        outcomeDate,
        businessValue,
        lossReason,
        user.id
      ).run();
    } catch (e: any) {
      console.error('[workflow API] rfq_outcomes insert failed', rfqId, e?.message);
    }
  }

  // ─── Phase 2.5: WON → Project Lead execution handoff notification ────────────
  // When the RFQ becomes WON, notify the linked Project's PROJECT LEAD (the
  // authoritative person on projects.project_driver_user_id, set at project
  // creation) that the project is ready for execution and awaits their action.
  // Reuses the existing in-app notifications table (mig 091 added project_id) —
  // no new notification architecture.
  //
  // Safety: tenant-scoped, sent ONLY to the project lead, NON-FATAL (never rolls
  // back the WON outcome), and IDEMPOTENT (guard prevents duplicate WON handoff
  // notifications on replay). It does NOT claim execution has started.
  if (actualNewStatus === 'won') {
    try {
      const wonRfq = await db.prepare(
        `SELECT r.project_id AS project_id, r.rfq_number AS rfq_number,
                p.project_number AS project_number, p.project_name AS project_name,
                p.project_driver_user_id AS lead_user_id
           FROM rfqs r
           LEFT JOIN projects p ON p.id = r.project_id AND p.company_id = r.company_id
          WHERE r.id = ? AND r.company_id = ?`
      ).bind(rfqId, companyId).first<{ project_id: string | null; rfq_number: string | null; project_number: string | null; project_name: string | null; lead_user_id: string | null }>();

      if (wonRfq && wonRfq.lead_user_id && wonRfq.project_id) {
        // Idempotency guard: skip if a WON handoff notification for exactly this
        // (company, user, project, rfq) already exists — prevents replay spam.
        const existing = await db.prepare(
          `SELECT 1 AS present FROM notifications
            WHERE company_id = ? AND user_id = ? AND project_id = ? AND rfq_id = ?
              AND type = 'rfq_won_execution_pending'
            LIMIT 1`
        ).bind(companyId, wonRfq.lead_user_id, wonRfq.project_id, rfqId).first<{ present: number }>();

        if (!existing) {
          const projLabel = wonRfq.project_number || wonRfq.project_name || wonRfq.project_id;
          const rfqLabel = wonRfq.rfq_number || rfqId;
          await db.prepare(
            `INSERT INTO notifications (id, company_id, user_id, rfq_id, project_id, type, title, message, link, is_read, created_at)
             VALUES (?, ?, ?, ?, ?, 'rfq_won_execution_pending', ?, ?, ?, 0, datetime('now'))`
          ).bind(
            crypto.randomUUID(), companyId, wonRfq.lead_user_id, rfqId, wonRfq.project_id,
            'RFQ Won — Project Execution Pending',
            `RFQ ${rfqLabel} has been Won. Project ${projLabel} is ready for execution. You are the Project Lead — start execution when ready.`,
            `/workspace/projects/${wonRfq.project_id}/?action=start_execution`,
          ).run();
        }
      }
    } catch (e: any) {
      // Non-fatal: the RFQ still becomes WON even if the handoff notification fails.
      console.error('[workflow API] WON execution-pending notification failed (non-fatal)', rfqId, e?.message);
    }
  }

  // Audit (non-critical)
  try {
    await logAudit(db, {
      userId: user.id, userEmail: user.email,
      action: 'rfq.status_changed', entityType: 'rfq', entityId: rfqId,
      oldValue: { status: rfq.status }, newValue: { status: actualNewStatus },
      ipAddress: getClientIp(request),
    });
  } catch (e: any) {
    console.error('[workflow API] audit log failed', rfqId, e?.message);
  }

  return json({ success: true, from: rfq.status, to: actualNewStatus });
};

function json(data: any, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}
