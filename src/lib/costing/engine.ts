/**
 * MfgCal Costing & Quotation Engine v1.0
 * Manufacturing cost calculations, commercial review, quotation lifecycle.
 */

// ============================================================
// TYPES
// ============================================================

export type CostSheetStatus = 'draft' | 'pricing_review' | 'management_approval' | 'approved' | 'rejected' | 'rework';
export type QuotationStatus = 'draft' | 'approved' | 'submitted' | 'revised' | 'won' | 'lost';
export type ToolType = 'progressive_tool' | 'transfer_tool' | 'fixture' | 'gauge' | 'mold';
export type ProcessType = 'press_shop' | 'welding' | 'assembly' | 'machining' | 'injection_molding' | 'painting' | 'heat_treatment' | 'plating';
export const LOSS_CATEGORIES = ['price_too_high', 'technical_limitation', 'capacity_issue', 'supplier_issue', 'commercial_terms', 'customer_cancelled', 'competition', 'other'] as const;

// ============================================================
// FORMULA LIBRARY
// ============================================================

export function calcMaterialCost(p: { raw_rate: number; blank_weight: number; scrap_pct: number; utilization_pct: number }): number {
  const grossWeight = p.blank_weight / (p.utilization_pct / 100);
  const scrapCost = grossWeight * (p.scrap_pct / 100) * p.raw_rate * 0.3; // scrap recovery ~30%
  return (grossWeight * p.raw_rate) - scrapCost;
}

export function calcProcessCost(p: { cycle_time_sec: number; machine_rate_hr: number; labor_rate_hr: number; setup_cost: number; batch_size?: number }): number {
  const cycleMin = p.cycle_time_sec / 60;
  const machCost = (cycleMin / 60) * p.machine_rate_hr;
  const labCost = (cycleMin / 60) * p.labor_rate_hr;
  const setupPerPart = p.batch_size ? p.setup_cost / p.batch_size : 0;
  return machCost + labCost + setupPerPart;
}

export function calcTotalCostPerPart(costs: { material: number; process: number; bop: number; packaging: number; logistics: number; overhead: number }): number {
  return costs.material + costs.process + costs.bop + costs.packaging + costs.logistics + costs.overhead;
}

export function calcPriceWithMargin(costPerPart: number, marginPct: number): number {
  return costPerPart / (1 - marginPct / 100);
}

export function calcMarginFromPrice(costPerPart: number, price: number): number {
  return price > 0 ? ((price - costPerPart) / price) * 100 : 0;
}

export function calcContribution(price: number, variableCost: number): number {
  return price - variableCost;
}

// ============================================================
// COST SHEET SERVICE
// ============================================================

function id() { return crypto.randomUUID(); }
function now() { return new Date().toISOString().replace('T', ' ').slice(0, 19); }

export async function createCostSheet(db: D1Database, rfqId: string, userId: string, companyId: string, currency = 'INR'): Promise<string> {
  const existing = await db.prepare(`SELECT MAX(version) as v FROM cost_sheets WHERE rfq_id = ? AND company_id = ?`).bind(rfqId, companyId).first<{v:number}>();
  const version = (existing?.v || 0) + 1;
  const csId = id();
  const ts = now();

  await db.batch([
    db.prepare(`INSERT INTO cost_sheets (id, company_id, rfq_id, version, status, currency, prepared_by, created_at, updated_at) VALUES (?, ?, ?, ?, 'draft', ?, ?, ?, ?)`)
      .bind(csId, companyId, rfqId, version, currency, userId, ts, ts),
    db.prepare(`INSERT INTO cost_indirect (id, cost_sheet_id) VALUES (?, ?)`)
      .bind(id(), csId),
  ]);
  return csId;
}

export async function recalculateCostSheet(db: D1Database, costSheetId: string): Promise<void> {
  const [materials, processes, tools, bop, indirect] = await Promise.all([
    db.prepare(`SELECT SUM(material_cost_per_part) as v FROM cost_materials WHERE cost_sheet_id = ?`).bind(costSheetId).first<{v:number}>(),
    db.prepare(`SELECT SUM(process_cost_per_part) as v FROM cost_processes WHERE cost_sheet_id = ?`).bind(costSheetId).first<{v:number}>(),
    db.prepare(`SELECT SUM(total_tool_cost) as v FROM cost_tools WHERE cost_sheet_id = ?`).bind(costSheetId).first<{v:number}>(),
    db.prepare(`SELECT SUM(cost_per_part) as v FROM cost_bought_out WHERE cost_sheet_id = ?`).bind(costSheetId).first<{v:number}>(),
    db.prepare(`SELECT packaging_cost_per_part, logistics_cost_per_part, overhead_cost_per_part FROM cost_indirect WHERE cost_sheet_id = ?`).bind(costSheetId).first<any>(),
  ]);

  const matCost = materials?.v || 0;
  const procCost = processes?.v || 0;
  const toolCost = tools?.v || 0;
  const bopCost = bop?.v || 0;
  const pkgCost = indirect?.packaging_cost_per_part || 0;
  const logCost = indirect?.logistics_cost_per_part || 0;
  const ovhCost = indirect?.overhead_cost_per_part || 0;
  const totalPerPart = matCost + procCost + bopCost + pkgCost + logCost + ovhCost;

  const cs = await db.prepare(`SELECT final_margin_pct, annual_volume FROM cost_sheets WHERE id = ?`).bind(costSheetId).first<any>();
  const margin = cs?.final_margin_pct || 0;
  const price = margin > 0 ? calcPriceWithMargin(totalPerPart, margin) : totalPerPart;
  const annualRev = (cs?.annual_volume || 0) * price;

  await db.prepare(`UPDATE cost_sheets SET total_material_cost = ?, total_process_cost = ?, total_tool_cost = ?, total_bop_cost = ?, total_packaging_cost = ?, total_logistics_cost = ?, total_overhead_cost = ?, total_cost_per_part = ?, final_price_per_part = ?, annual_revenue = ?, updated_at = ? WHERE id = ?`)
    .bind(matCost, procCost, toolCost, bopCost, pkgCost, logCost, ovhCost, totalPerPart, price, annualRev, now(), costSheetId).run();
}

// ============================================================
// APPROVAL WORKFLOW
// ============================================================

export async function submitForApproval(db: D1Database, costSheetId: string, companyId: string): Promise<{ success: boolean; error?: string }> {
  const cs = await db.prepare(`SELECT status FROM cost_sheets WHERE id = ? AND company_id = ?`).bind(costSheetId, companyId).first<{status:string}>();
  if (!cs) return { success: false, error: 'Cost sheet not found.' };
  if (cs.status !== 'draft' && cs.status !== 'rework') return { success: false, error: 'Can only submit from draft or rework status.' };

  await db.prepare(`UPDATE cost_sheets SET status = 'management_approval', updated_at = ? WHERE id = ?`).bind(now(), costSheetId).run();
  return { success: true };
}

export async function approveCostSheet(db: D1Database, costSheetId: string, userId: string, companyId: string): Promise<{ success: boolean; error?: string }> {
  const cs = await db.prepare(`SELECT status FROM cost_sheets WHERE id = ? AND company_id = ?`).bind(costSheetId, companyId).first<{status:string}>();
  if (!cs || cs.status !== 'management_approval') return { success: false, error: 'Cost sheet not pending approval.' };

  await db.prepare(`UPDATE cost_sheets SET status = 'approved', approved_by = ?, approved_at = ?, updated_at = ? WHERE id = ?`).bind(userId, now(), now(), costSheetId).run();
  return { success: true };
}

export async function rejectCostSheet(db: D1Database, costSheetId: string, userId: string, companyId: string, reason: string): Promise<{ success: boolean; error?: string }> {
  if (!reason) return { success: false, error: 'Rejection reason is mandatory.' };
  const cs = await db.prepare(`SELECT status FROM cost_sheets WHERE id = ? AND company_id = ?`).bind(costSheetId, companyId).first<{status:string}>();
  if (!cs || cs.status !== 'management_approval') return { success: false, error: 'Cost sheet not pending approval.' };

  await db.prepare(`UPDATE cost_sheets SET status = 'rework', rejection_reason = ?, updated_at = ? WHERE id = ?`).bind(reason, now(), costSheetId).run();
  return { success: true };
}

// ============================================================
// QUOTATION ENGINE
// ============================================================

export async function generateQuotationNumber(db: D1Database, companyId: string): Promise<string> {
  const d = new Date(Date.now() + 5.5 * 3600_000);
  const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;

  const row = await db.prepare(`SELECT last_seq FROM quotation_number_seq WHERE company_id = ? AND year_month = ?`).bind(companyId, key).first<{last_seq:number}>();
  const next = (row?.last_seq || 0) + 1;

  if (row) await db.prepare(`UPDATE quotation_number_seq SET last_seq = ? WHERE company_id = ? AND year_month = ?`).bind(next, companyId, key).run();
  else await db.prepare(`INSERT INTO quotation_number_seq (company_id, year_month, last_seq) VALUES (?, ?, ?)`).bind(companyId, key, next).run();

  return `QUO-${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(next).padStart(4, '0')}`;
}

export async function createQuotation(db: D1Database, costSheetId: string, userId: string, companyId: string, opts: { validity_days?: number; delivery_terms?: string; payment_terms?: string } = {}): Promise<{ quotation_id: string; quotation_number: string } | { error: string }> {
  const cs = await db.prepare(`SELECT * FROM cost_sheets WHERE id = ? AND company_id = ? AND status = 'approved'`).bind(costSheetId, companyId).first<any>();
  if (!cs) return { error: 'Cost sheet must be approved before generating quotation.' };

  // Check for existing quotation on this RFQ (create revision)
  const existing = await db.prepare(`SELECT quotation_number, MAX(revision) as rev FROM quotations WHERE rfq_id = ? AND company_id = ? GROUP BY quotation_number`).bind(cs.rfq_id, companyId).first<{quotation_number:string;rev:number}>();

  const quoNum = existing?.quotation_number || await generateQuotationNumber(db, companyId);
  const revision = existing ? (existing.rev + 1) : 0;
  const quoId = id();
  const ts = now();

  // Mark previous revision as 'revised'
  if (existing) {
    await db.prepare(`UPDATE quotations SET status = 'revised', updated_at = ? WHERE rfq_id = ? AND company_id = ? AND status IN ('draft','approved')`).bind(ts, cs.rfq_id, companyId).run();
  }

  await db.prepare(`INSERT INTO quotations (id, company_id, rfq_id, cost_sheet_id, quotation_number, revision, quoted_price, tooling_price, annual_volume, validity_days, delivery_terms, payment_terms, status, created_by, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'draft', ?, ?, ?)`)
    .bind(quoId, companyId, cs.rfq_id, costSheetId, quoNum, revision, cs.final_price_per_part || 0, cs.total_tool_cost || 0, cs.annual_volume || 0, opts.validity_days || 30, opts.delivery_terms || null, opts.payment_terms || null, userId, ts, ts).run();

  return { quotation_id: quoId, quotation_number: `${quoNum}-R${revision}` };
}

export async function submitQuotation(db: D1Database, quotationId: string, userId: string, companyId: string, method: 'email' | 'portal' | 'manual'): Promise<{ success: boolean; error?: string }> {
  const quo = await db.prepare(`SELECT status FROM quotations WHERE id = ? AND company_id = ?`).bind(quotationId, companyId).first<{status:string}>();
  if (!quo) return { success: false, error: 'Quotation not found.' };
  if (quo.status !== 'draft' && quo.status !== 'approved') return { success: false, error: 'Quotation cannot be submitted in current status.' };

  await db.prepare(`UPDATE quotations SET status = 'submitted', submitted_by = ?, submitted_at = ?, submission_method = ?, updated_at = ? WHERE id = ?`)
    .bind(userId, now(), method, now(), quotationId).run();
  return { success: true };
}

// ============================================================
// QUOTE COMPARISON
// ============================================================

export async function compareQuotations(db: D1Database, rfqId: string, companyId: string): Promise<any[]> {
  const { results } = await db.prepare(`
    SELECT q.revision, q.quoted_price, q.tooling_price, q.annual_volume, q.created_at,
      cs.total_cost_per_part, cs.final_margin_pct, cs.total_material_cost, cs.total_process_cost, cs.total_tool_cost
    FROM quotations q
    JOIN cost_sheets cs ON q.cost_sheet_id = cs.id
    WHERE q.rfq_id = ? AND q.company_id = ?
    ORDER BY q.revision
  `).bind(rfqId, companyId).all<any>();
  return results || [];
}

// ============================================================
// COSTING DASHBOARD METRICS
// ============================================================

export async function getCostingMetrics(db: D1Database, companyId: string) {
  const [pipeline, won, lost, avgVal, avgMargin, submitted, wonQ, lostQ] = await Promise.all([
    db.prepare(`SELECT COALESCE(SUM(quoted_price + COALESCE(tooling_price,0)),0) as v FROM quotations WHERE company_id = ? AND status = 'submitted'`).bind(companyId).first<{v:number}>(),
    db.prepare(`SELECT COALESCE(SUM(COALESCE(r.total_quote_value, r.estimated_value)),0) as v FROM rfqs r WHERE r.company_id = ? AND r.status = 'won'`).bind(companyId).first<{v:number}>(),
    db.prepare(`SELECT COALESCE(SUM(COALESCE(r.total_quote_value, r.estimated_value)),0) as v FROM rfqs r WHERE r.company_id = ? AND r.status = 'lost'`).bind(companyId).first<{v:number}>(),
    db.prepare(`SELECT COALESCE(AVG(final_price_per_part),0) as v FROM cost_sheets WHERE company_id = ? AND status = 'approved'`).bind(companyId).first<{v:number}>(),
    db.prepare(`SELECT COALESCE(AVG(final_margin_pct),0) as v FROM cost_sheets WHERE company_id = ? AND status = 'approved'`).bind(companyId).first<{v:number}>(),
    db.prepare(`SELECT COUNT(*) as v FROM quotations WHERE company_id = ? AND status = 'submitted'`).bind(companyId).first<{v:number}>(),
    db.prepare(`SELECT COUNT(*) as v FROM quotations WHERE company_id = ? AND status = 'won'`).bind(companyId).first<{v:number}>(),
    db.prepare(`SELECT COUNT(*) as v FROM quotations WHERE company_id = ? AND status = 'lost'`).bind(companyId).first<{v:number}>(),
  ]);

  const subN = submitted?.v || 0;
  const wonN = wonQ?.v || 0;
  const lostN = lostQ?.v || 0;
  const closed = wonN + lostN;

  return {
    pipeline_value: pipeline?.v || 0,
    won_revenue: won?.v || 0,
    lost_revenue: lost?.v || 0,
    avg_quote_value: Math.round(avgVal?.v || 0),
    avg_margin_pct: Math.round((avgMargin?.v || 0) * 10) / 10,
    quotes_submitted: subN,
    quotes_won: wonN,
    quotes_lost: lostN,
    win_rate: closed > 0 ? Math.round((wonN / closed) * 100) : 0,
  };
}
