import { env } from 'cloudflare:workers';
export const prerender = false;
import type { APIRoute } from 'astro';
import { resolveAccessType } from '../../../../../lib/rbac';

/**
 * Commercial Quotation API — Redesigned
 *
 * GET  - Returns commercial data: quoted_price, components, yearly volumes, calculated totals
 * POST - Save Draft: persists quoted_price, win_probability, commercial_remarks, and components
 *
 * Calculations are SERVER-AUTHORITATIVE:
 *   Total Program Volume       = SUM(rfq_program_volumes.volume)
 *   Estimated Program Revenue  = quoted_price × Total Program Volume
 *   Additional Components Total = SUM(component amounts)
 *   Estimated Total Program Value = Estimated Program Revenue + Additional Components Total
 *
 * Customer Submission Date is NOT set here — only by the Submit Quote workflow action.
 */

export const GET: APIRoute = async ({ params, locals }) => {
  const db = env.DB;
  const user = locals.user;
  if (!user) return json({ error: 'Unauthorized' }, 401);

  const rfqId = params.id;
  if (!rfqId) return json({ error: 'Missing RFQ ID' }, 400);

  const companyId = user.company_id;
  if (!companyId) return json({ error: 'No company context' }, 403);

  // Load RFQ basic commercial fields
  const rfq = await db.prepare(
    `SELECT id, status, quoted_price, total_quote_value, win_probability, commercial_remarks,
            customer_submission_date, quote_submitted_at, quantity_unit
     FROM rfqs WHERE id = ? AND company_id = ?`
  ).bind(rfqId, companyId).first<any>();

  if (!rfq) return json({ error: 'RFQ not found' }, 404);

  // Load yearly volume planning
  const { results: volumes } = await db.prepare(
    `SELECT year, volume FROM rfq_program_volumes WHERE rfq_id = ? ORDER BY year ASC`
  ).bind(rfqId).all<{ year: number; volume: number }>();

  // Load additional quote components
  const { results: components } = await db.prepare(
    `SELECT id, component_name, amount, sort_order
     FROM rfq_quote_components
     WHERE rfq_id = ? AND company_id = ? AND revision_id IS NULL
     ORDER BY sort_order ASC, created_at ASC`
  ).bind(rfqId, companyId).all<{ id: string; component_name: string; amount: number; sort_order: number }>();

  // Calculate totals (server-authoritative)
  const totalProgramVolume = (volumes || []).reduce((sum, v) => sum + (v.volume || 0), 0);
  const quotedPrice = Number(rfq.quoted_price) || 0;
  const estimatedProgramRevenue = quotedPrice * totalProgramVolume;
  const additionalComponentsTotal = (components || []).reduce((sum, c) => sum + (Number(c.amount) || 0), 0);
  const estimatedTotalProgramValue = estimatedProgramRevenue + additionalComponentsTotal;

  return json({
    quoted_price: rfq.quoted_price,
    win_probability: rfq.win_probability,
    commercial_remarks: rfq.commercial_remarks,
    quantity_unit: rfq.quantity_unit || 'pieces',
    quote_submitted_at: rfq.quote_submitted_at || rfq.customer_submission_date || null,
    yearly_volumes: volumes || [],
    components: components || [],
    calculations: {
      total_program_volume: totalProgramVolume,
      estimated_program_revenue: estimatedProgramRevenue,
      additional_components_total: additionalComponentsTotal,
      estimated_total_program_value: estimatedTotalProgramValue,
    },
    rfq_status: rfq.status,
  });
};

/**
 * POST - Save Draft
 * Persists: quoted_price, win_probability, commercial_remarks, components[]
 * Does NOT: submit quote, set customer_submission_date, advance workflow
 */
export const POST: APIRoute = async ({ params, request, locals }) => {
  const db = env.DB;
  const user = locals.user;
  if (!user) return json({ error: 'Unauthorized' }, 401);

  const rfqId = params.id;
  if (!rfqId) return json({ error: 'Missing RFQ ID' }, 400);

  const companyId = user.company_id;
  if (!companyId) return json({ error: 'No company context' }, 403);

  // Permission check
  const userAccessType = resolveAccessType(user);
  if (!['customer_pricing', 'admin', 'management'].includes(userAccessType)) {
    return json({ error: 'Only Customer Pricing, Admin, or Management can update commercial information' }, 403);
  }

  // Verify RFQ exists and is in an editable state
  const rfq = await db.prepare(
    'SELECT id, status FROM rfqs WHERE id = ? AND company_id = ?'
  ).bind(rfqId, companyId).first<{ id: string; status: string }>();

  if (!rfq) return json({ error: 'RFQ not found' }, 404);

  // Block editing on terminal states
  if (['won', 'lost', 'cancelled', 'archived'].includes(rfq.status)) {
    return json({ error: 'Cannot update commercial information on a closed RFQ' }, 400);
  }

  let body: any;
  try {
    body = await request.json();
  } catch {
    return json({ error: 'Invalid JSON body' }, 400);
  }

  // Validate quoted_price
  const quotedPrice = body.quoted_price != null && body.quoted_price !== ''
    ? parseFloat(String(body.quoted_price))
    : null;
  if (quotedPrice !== null && (isNaN(quotedPrice) || quotedPrice < 0)) {
    return json({ error: 'Quoted Price Per Unit must be a non-negative number' }, 400);
  }

  // Validate win_probability
  const winProbability = body.win_probability != null && body.win_probability !== ''
    ? parseInt(String(body.win_probability), 10)
    : null;
  if (winProbability !== null && (isNaN(winProbability) || winProbability < 0 || winProbability > 100)) {
    return json({ error: 'Win Probability must be between 0 and 100' }, 400);
  }

  const commercialRemarks = body.commercial_remarks != null
    ? String(body.commercial_remarks).trim() || null
    : null;

  // Validate components
  const components: Array<{ component_name: string; amount: number }> = [];
  if (Array.isArray(body.components)) {
    for (let i = 0; i < body.components.length; i++) {
      const c = body.components[i];
      const name = (c.component_name || '').trim();
      const amount = parseFloat(String(c.amount ?? 0));

      if (!name) {
        return json({ error: `Component ${i + 1}: name is required` }, 400);
      }
      if (isNaN(amount) || amount < 0) {
        return json({ error: `Component "${name}": amount must be a non-negative number` }, 400);
      }
      components.push({ component_name: name, amount });
    }
  }

  const ts = new Date().toISOString().replace('T', ' ').slice(0, 19);

  // Update RFQ commercial fields (Save Draft - no submission date update)
  await db.prepare(
    `UPDATE rfqs SET quoted_price = ?, win_probability = ?, commercial_remarks = ?, updated_at = ? WHERE id = ? AND company_id = ?`
  ).bind(quotedPrice, winProbability, commercialRemarks, ts, rfqId, companyId).run();

  // Replace components: delete existing (non-revision) then re-insert
  await db.prepare(
    `DELETE FROM rfq_quote_components WHERE rfq_id = ? AND company_id = ? AND revision_id IS NULL`
  ).bind(rfqId, companyId).run();

  for (let i = 0; i < components.length; i++) {
    const c = components[i];
    await db.prepare(
      `INSERT INTO rfq_quote_components (id, company_id, rfq_id, revision_id, component_name, amount, sort_order, created_at, updated_at)
       VALUES (?, ?, ?, NULL, ?, ?, ?, ?, ?)`
    ).bind(crypto.randomUUID(), companyId, rfqId, c.component_name, c.amount, i, ts, ts).run();
  }

  // Recalculate total_quote_value from authoritative data for downstream consumers
  const { results: volumes } = await db.prepare(
    `SELECT volume FROM rfq_program_volumes WHERE rfq_id = ?`
  ).bind(rfqId).all<{ volume: number }>();

  const totalProgramVolume = (volumes || []).reduce((sum, v) => sum + (v.volume || 0), 0);
  const estimatedProgramRevenue = (quotedPrice || 0) * totalProgramVolume;
  const additionalComponentsTotal = components.reduce((sum, c) => sum + c.amount, 0);
  const estimatedTotalProgramValue = estimatedProgramRevenue + additionalComponentsTotal;

  // Update total_quote_value for backward compatibility with downstream consumers.
  // total_quote_value = Estimated Total Program Value (the comprehensive commercial value).
  // Only update if there's meaningful data to avoid wiping existing values on old RFQs.
  if (quotedPrice !== null && quotedPrice > 0) {
    await db.prepare(
      `UPDATE rfqs SET total_quote_value = ?, estimated_value = ?, updated_at = ? WHERE id = ? AND company_id = ?`
    ).bind(estimatedTotalProgramValue, estimatedTotalProgramValue, ts, rfqId, companyId).run();
  }

  return json({
    success: true,
    quoted_price: quotedPrice,
    win_probability: winProbability,
    commercial_remarks: commercialRemarks,
    components_saved: components.length,
    calculations: {
      total_program_volume: totalProgramVolume,
      estimated_program_revenue: estimatedProgramRevenue,
      additional_components_total: additionalComponentsTotal,
      estimated_total_program_value: estimatedTotalProgramValue,
    },
  });
};

function json(data: any, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}
