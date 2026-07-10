import { env } from 'cloudflare:workers';
export const prerender = false;
import type { APIRoute } from 'astro';
import { resolveAccessType } from '../../../../lib/rbac';
import { canPerformAction } from '../../../../lib/workflow/permissions';
import { advanceWorkflow } from '../../../../lib/rfq-pipeline';
import { logAudit, getClientIp } from '../../../../lib/audit';
import { getRecipientsByDept, dispatch } from '../../../../lib/notifications/service';

/**
 * RFQ Workflow Transition API (JSON)
 * 
 * POST - Advance the RFQ to a new workflow stage
 * 
 * Body: { action: 'advance_mgmt' | 'advance_status', new_status?: string }
 * 
 * Used by client-side UI (e.g. Customer Pricing submit button) that needs
 * JSON responses rather than HTML form redirects.
 */

// Map known action shortcuts to target statuses
const ACTION_MAP: Record<string, string> = {
  advance_mgmt: 'management_review',
  advance_reviewing: 'reviewing',
  advance_parallel: 'parallel_review',
  advance_costing: 'costing',
  approve: 'quote_ready',
  reject: 'costing',
  send_back_pd: 'reviewing',
  send_back_pricing: 'costing',
  resubmit_to_mgmt: 'management_review',
  submit_quote: 'quote_sent',
  mark_won: 'won',
  mark_lost: 'lost',
};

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
  const newStatus = body.new_status || ACTION_MAP[action];

  if (!newStatus) {
    return json({ error: `Unknown action: ${action}. Provide action or new_status.` }, 400);
  }

  // Load the RFQ
  const rfq = await db.prepare('SELECT * FROM rfqs WHERE id = ? AND company_id = ?')
    .bind(rfqId, companyId).first<any>();
  if (!rfq) return json({ error: 'RFQ not found' }, 404);

  // Permission check
  const userAccessType = resolveAccessType(user);

  // Special case: allow resubmit to management after send-back (PD or Pricing)
  const isResubmitToMgmt = (rfq.status === 'reviewing' || rfq.status === 'costing') 
    && newStatus === 'management_review' 
    && rfq.management_rejection_reason;
  
  if (!isResubmitToMgmt && !canPerformAction({ currentStatus: rfq.status, userAccessType, userId: user.id, assignedUserId: rfq.assigned_to || rfq.rfq_owner_id || null }, newStatus)) {
    return json({ error: 'You do not have permission to perform this action.' }, 403);
  }

  // For resubmit, verify user is the stage owner
  if (isResubmitToMgmt) {
    const expectedType = rfq.status === 'reviewing' ? 'product_development' : 'customer_pricing';
    if (userAccessType !== expectedType && userAccessType !== 'admin') {
      return json({ error: 'You do not have permission to perform this action.' }, 403);
    }
  }

  // Customer Pricing → Management Review: validate documents
  if (rfq.status === 'costing' && newStatus === 'management_review') {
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

  // Management Review → Approve (quote_ready): record approval and lock documents
  if (rfq.status === 'management_review' && newStatus === 'quote_ready') {
    const approvedAt = new Date().toISOString().replace('T', ' ').slice(0, 19);
    await db.prepare("UPDATE rfqs SET management_approved_at = ?, management_approved_by = ?, management_rejection_reason = NULL WHERE id = ? AND company_id = ?")
      .bind(approvedAt, user.id, rfqId, companyId).run();

    // Lock all management_review documents
    await db.prepare("UPDATE documents SET is_locked = 1, updated_at = ? WHERE rfq_id = ? AND company_id = ? AND source_type = 'management_review' AND is_locked = 0")
      .bind(approvedAt, rfqId, companyId).run();
  }

  // Resubmit to Management (after send-back correction): clear rejection reason
  if ((rfq.status === 'reviewing' || rfq.status === 'costing') && newStatus === 'management_review' && rfq.management_rejection_reason) {
    const ts = new Date().toISOString().replace('T', ' ').slice(0, 19);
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

  // Management Review → Send back (costing or reviewing): require reason
  if (rfq.status === 'management_review' && (newStatus === 'costing' || newStatus === 'reviewing')) {
    const reason = body.reason as string | undefined;
    if (!reason || reason.trim().length === 0) {
      return json({ error: 'A reason is required when sending back for revision.' }, 400);
    }

    const rejectedAt = new Date().toISOString().replace('T', ' ').slice(0, 19);
    await db.prepare("UPDATE rfqs SET management_rejection_reason = ?, management_approved_at = NULL, management_approved_by = NULL WHERE id = ? AND company_id = ?")
      .bind(reason.trim(), rfqId, companyId).run();

    // Record in activity timeline
    try {
      const targetLabel = newStatus === 'costing' ? 'Customer Pricing' : 'Product Development';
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
  if (rfq.status === 'quote_ready' && newStatus === 'quote_sent') {
    const submittedAt = new Date().toISOString().replace('T', ' ').slice(0, 19);

    // Validate at least one quotation document exists (quote_ready or customer_pricing)
    const totalDocs = await db.prepare(
      "SELECT COUNT(*) as cnt FROM documents WHERE rfq_id = ? AND company_id = ? AND source_type IN ('quote_ready', 'customer_pricing')"
    ).bind(rfqId, companyId).first<{ cnt: number }>();
    if (!totalDocs || totalDocs.cnt < 1) {
      return json({ error: 'At least one quotation document must be uploaded before submitting.' }, 400);
    }

    // Record submission date/time and lock quote value
    await db.prepare(
      "UPDATE rfqs SET quote_submitted_at = ?, quote_submitted_by = ?, updated_at = ? WHERE id = ? AND company_id = ?"
    ).bind(submittedAt, user.id, submittedAt, rfqId, companyId).run();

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
  const result = await advanceWorkflow(db, rfqId, rfq.status, newStatus, user.id, companyId);
  if (!result.success) {
    return json({ error: result.error || 'Transition failed.' }, 400);
  }

  // Audit (non-critical)
  try {
    await logAudit(db, {
      userId: user.id, userEmail: user.email,
      action: 'rfq.status_changed', entityType: 'rfq', entityId: rfqId,
      oldValue: { status: rfq.status }, newValue: { status: newStatus },
      ipAddress: getClientIp(request),
    });
  } catch (e: any) {
    console.error('[workflow API] audit log failed', rfqId, e?.message);
  }

  return json({ success: true, from: rfq.status, to: newStatus });
};

function json(data: any, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}
