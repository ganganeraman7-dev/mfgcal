import { env } from 'cloudflare:workers';
export const prerender = false;
import type { APIRoute } from 'astro';
import { resolveAccessType } from '../../../../../lib/rbac';
import { logAudit, getClientIp } from '../../../../../lib/audit';
import { resolveEffectiveStatus } from '../../../../../lib/workflow/template-service';
import { validateCommercialDates, formatValidationErrors } from '../../../../../lib/validation/commercial-dates';

/**
 * Customer Response Summary API
 * 
 * GET  - Returns current customer response summary for the RFQ
 * POST - Updates the customer response summary (BD/Admin only while quote_sent)
 * 
 * Stores data in rfqs table fields + creates audit trail in activity table.
 */

export const GET: APIRoute = async ({ params, locals }) => {
  const db = env.DB;
  const user = locals.user;
  if (!user) return json({ error: 'Unauthorized' }, 401);

  const rfqId = params.id;
  if (!rfqId) return json({ error: 'Missing RFQ ID' }, 400);

  const companyId = user.company_id;
  if (!companyId) return json({ error: 'No company context' }, 403);

  const rfq = await db.prepare(
    `SELECT id, status, customer_response_status, expected_award_date, 
            customer_decision_date, last_customer_contact_date, next_followup_date,
            win_probability, response_summary_updated_at, response_summary_updated_by
     FROM rfqs WHERE id = ? AND company_id = ?`
  ).bind(rfqId, companyId).first<any>();

  if (!rfq) return json({ error: 'RFQ not found' }, 404);

  // Get updater name if available
  let updaterName = '';
  if (rfq.response_summary_updated_by) {
    const u = await db.prepare('SELECT name, email FROM users WHERE id = ?')
      .bind(rfq.response_summary_updated_by).first<{ name: string; email: string }>();
    updaterName = u?.name || u?.email || '';
  }

  // Fetch activity log for this RFQ (all activity entries)
  let activities: any[] = [];
  try {
    const actRes = await db.prepare(
      `SELECT a.id, a.type, a.description, a.metadata, a.created_at, u.name as user_name
       FROM activity a
       LEFT JOIN users u ON a.user_id = u.id
       WHERE a.entity_type = 'rfq' AND a.entity_id = ?
       ORDER BY a.created_at DESC
       LIMIT 50`
    ).bind(rfqId).all<any>();
    activities = actRes.results || [];
  } catch (e: any) {
    // activity table might not have all columns — non-critical
  }

  return json({
    customer_response_status: rfq.customer_response_status || '',
    expected_award_date: rfq.expected_award_date || '',
    customer_decision_date: rfq.customer_decision_date || '',
    last_customer_contact_date: rfq.last_customer_contact_date || '',
    next_followup_date: rfq.next_followup_date || '',
    win_probability: rfq.win_probability ?? '',
    updated_at: rfq.response_summary_updated_at || '',
    updated_by: updaterName,
    rfq_status: rfq.status,
    activities,
  });
};

export const POST: APIRoute = async ({ params, request, locals }) => {
  const db = env.DB;
  const user = locals.user;
  if (!user) return json({ error: 'Unauthorized' }, 401);

  const rfqId = params.id;
  if (!rfqId) return json({ error: 'Missing RFQ ID' }, 400);

  const companyId = user.company_id;
  if (!companyId) return json({ error: 'No company context' }, 403);

  // Only BD and Admin can update
  const userAccessType = resolveAccessType(user);
  if (userAccessType !== 'business_development' && userAccessType !== 'admin') {
    return json({ error: 'Only Business Development can update Customer Response Summary.' }, 403);
  }

  // Verify RFQ is in Quote Submitted stage via effectiveStatus (workflow engine source of truth)
  const rfq = await db.prepare(
    `SELECT id, status, customer_response_status, expected_award_date, 
            customer_decision_date, last_customer_contact_date, next_followup_date,
            win_probability, rfq_received_date, customer_submission_date
     FROM rfqs WHERE id = ? AND company_id = ?`
  ).bind(rfqId, companyId).first<any>();

  if (!rfq) return json({ error: 'RFQ not found' }, 404);

  // Resolve workflow state from screen_key → effectiveStatus
  const effectiveStatus = await resolveEffectiveStatus(db, companyId, rfq.status, rfqId);

  if (effectiveStatus !== 'quote_sent') {
    return json({ error: 'Customer Response Summary can only be updated while RFQ is in Quote Submitted stage.' }, 400);
  }

  let body: any;
  try {
    body = await request.json();
  } catch {
    return json({ error: 'Invalid JSON body' }, 400);
  }

  // Handle manual timeline activity creation
  if (body._activity) {
    const ts = new Date().toISOString().replace('T', ' ').slice(0, 19);
    const title = body.activity_title || 'Activity added';
    const detail = body.activity_description || '';
    // Store title + detail in description so it's visible in Activity Trail sidebar
    const actDesc = detail && detail !== title ? `${title} — ${detail}` : title;
    const actMeta = {
      type: body.activity_type || 'other',
      title: body.activity_title || '',
      description: body.activity_description || '',
      customer_status: body.customer_response_status || null,
      expected_award_date: body.expected_award_date || null,
      next_followup_date: body.next_followup_date || null,
      win_probability: body.win_probability || null,
    };

    try {
      await db.prepare(
        `INSERT INTO activity (id, user_id, type, entity_type, entity_id, description, metadata, created_at)
         VALUES (?, ?, ?, 'rfq', ?, ?, ?, ?)`
      ).bind(
        crypto.randomUUID(), user.id, body.activity_type || 'other',
        rfqId, actDesc, JSON.stringify(actMeta), ts
      ).run();
    } catch (e: any) {
      console.error('[response-summary] manual activity insert failed', rfqId, e?.message);
    }

    // Also update RFQ fields if provided
    const updates: string[] = [];
    const binds: any[] = [];
    if (body.customer_response_status) { updates.push('customer_response_status = ?'); binds.push(body.customer_response_status); }
    if (body.expected_award_date) {
      // Validate expected_award_date against chronological rules
      const dateCheck = validateCommercialDates({
        rfq_received_date: rfq.rfq_received_date,
        customer_submission_date: rfq.customer_submission_date,
        expected_award_date: body.expected_award_date,
      });
      if (!dateCheck.valid) {
        return json({ error: formatValidationErrors(dateCheck.errors) }, 400);
      }
      updates.push('expected_award_date = ?'); binds.push(body.expected_award_date);
    }
    if (body.next_followup_date) { updates.push('next_followup_date = ?'); binds.push(body.next_followup_date); }
    if (body.win_probability) { updates.push('win_probability = ?'); binds.push(parseInt(body.win_probability)); }
    if (updates.length > 0) {
      updates.push('updated_at = ?'); binds.push(ts);
      binds.push(rfqId, companyId);
      await db.prepare(`UPDATE rfqs SET ${updates.join(', ')} WHERE id = ? AND company_id = ?`).bind(...binds).run();
    }

    return json({ success: true, activity_saved: true });
  }

  const newValues = {
    customer_response_status: (body.customer_response_status || '').trim(),
    expected_award_date: (body.expected_award_date || '').trim() || null,
    customer_decision_date: (body.customer_decision_date || '').trim() || null,
    last_customer_contact_date: (body.last_customer_contact_date || '').trim() || null,
    next_followup_date: (body.next_followup_date || '').trim() || null,
    win_probability: body.win_probability != null && body.win_probability !== '' ? parseInt(body.win_probability) : null,
  };

  // --- DATE VALIDATION: Enforce chronological business rules ---
  if (newValues.expected_award_date) {
    const dateCheck = validateCommercialDates({
      rfq_received_date: rfq.rfq_received_date,
      customer_submission_date: rfq.customer_submission_date,
      expected_award_date: newValues.expected_award_date,
    });
    if (!dateCheck.valid) {
      return json({ error: formatValidationErrors(dateCheck.errors) }, 400);
    }
  }
  // --- END DATE VALIDATION ---

  // Build list of changes for audit trail
  const changes: string[] = [];
  const oldValues: Record<string, any> = {};

  if (newValues.customer_response_status !== (rfq.customer_response_status || '')) {
    changes.push(`Customer Response Status: "${rfq.customer_response_status || 'None'}" → "${newValues.customer_response_status || 'None'}"`);
    oldValues.customer_response_status = rfq.customer_response_status || '';
  }
  if (newValues.expected_award_date !== (rfq.expected_award_date || null)) {
    changes.push(`Expected Award Date: "${rfq.expected_award_date || '—'}" → "${newValues.expected_award_date || '—'}"`);
    oldValues.expected_award_date = rfq.expected_award_date || '';
  }
  if (newValues.customer_decision_date !== (rfq.customer_decision_date || null)) {
    changes.push(`Customer Decision Date: "${rfq.customer_decision_date || '—'}" → "${newValues.customer_decision_date || '—'}"`);
    oldValues.customer_decision_date = rfq.customer_decision_date || '';
  }
  if (newValues.last_customer_contact_date !== (rfq.last_customer_contact_date || null)) {
    changes.push(`Last Customer Contact: "${rfq.last_customer_contact_date || '—'}" → "${newValues.last_customer_contact_date || '—'}"`);
    oldValues.last_customer_contact_date = rfq.last_customer_contact_date || '';
  }
  if (newValues.next_followup_date !== (rfq.next_followup_date || null)) {
    changes.push(`Next Follow-up Date: "${rfq.next_followup_date || '—'}" → "${newValues.next_followup_date || '—'}"`);
    oldValues.next_followup_date = rfq.next_followup_date || '';
  }
  if (newValues.win_probability !== (rfq.win_probability ?? null)) {
    changes.push(`Win Probability: "${rfq.win_probability ?? '—'}%" → "${newValues.win_probability ?? '—'}%"`);
    oldValues.win_probability = rfq.win_probability;
  }

  if (changes.length === 0) {
    return json({ message: 'No changes detected.', changes: [] });
  }

  const ts = new Date().toISOString().replace('T', ' ').slice(0, 19);

  // Update RFQ
  await db.prepare(
    `UPDATE rfqs SET 
      customer_response_status = ?,
      expected_award_date = ?,
      customer_decision_date = ?,
      last_customer_contact_date = ?,
      next_followup_date = ?,
      win_probability = ?,
      response_summary_updated_at = ?,
      response_summary_updated_by = ?,
      updated_at = ?
     WHERE id = ? AND company_id = ?`
  ).bind(
    newValues.customer_response_status || null,
    newValues.expected_award_date,
    newValues.customer_decision_date,
    newValues.last_customer_contact_date,
    newValues.next_followup_date,
    newValues.win_probability,
    ts, user.id, ts,
    rfqId, companyId
  ).run();

  // Create activity timeline entry for each change
  const activityDescription = `Customer Response Summary updated: ${changes.join('; ')}`;
  try {
    await db.prepare(
      `INSERT INTO activity (id, user_id, type, entity_type, entity_id, description, metadata)
       VALUES (?, ?, 'response_summary_updated', 'rfq', ?, ?, ?)`
    ).bind(
      crypto.randomUUID(), user.id, rfqId,
      activityDescription,
      JSON.stringify({ changes, old_values: oldValues, new_values: newValues })
    ).run();
  } catch (e: any) {
    console.error('[response-summary] activity insert failed', rfqId, e?.message);
  }

  // Audit log
  try {
    await logAudit(db, {
      userId: user.id, userEmail: user.email,
      action: 'rfq.response_summary_updated', entityType: 'rfq', entityId: rfqId,
      oldValue: oldValues, newValue: newValues,
      ipAddress: getClientIp(request),
    });
  } catch (e: any) {
    console.error('[response-summary] audit log failed', rfqId, e?.message);
  }

  return json({ success: true, changes, updated_at: ts });
};

function json(data: any, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}
