/**
 * Customer Pricing Stage Configuration
 * ─────────────────────────────────────
 * Customer Pricing uploads documents during the costing stage.
 * GET returns extended validation + quote_info fields.
 * Write access includes admin and management (broader than most stages).
 * DELETE is restricted to customer_pricing only.
 */

import type { StageDocumentConfig } from '../stage-document-handler';

export const CUSTOMER_PRICING_CONFIG: StageDocumentConfig = {
  slug: 'customer-pricing',
  source_type: 'customer_pricing',
  dept_code: 'CUSTOMER_PRICING',
  storage_folder: 'customer-pricing',
  display_name: 'Customer Pricing',
  category: 'customer_pricing_doc',
  write_access: ['customer_pricing', 'admin', 'management'],
  delete_access: ['customer_pricing'],
  allowed_statuses: ['costing'],
  allowed_screen_keys: ['cost_entry'],
  lock_mode: 'field',

  async getEnrichment(db: D1Database, rfqId: string, companyId: string, rfq: any) {
    // Get document count for validation (matches original behaviour)
    const { results: docs } = await db.prepare(
      `SELECT id, is_locked FROM documents WHERE rfq_id = ? AND company_id = ? AND source_type = 'customer_pricing'`
    ).bind(rfqId, companyId).all<{ id: string; is_locked: number }>();
    const allDocs = docs || [];
    const documentCount = allDocs.length;
    const docIsLocked = allDocs.length > 0 && allDocs[0].is_locked === 1;

    return {
      validation: {
        document_count: documentCount,
        has_quote_value: !!(rfq.total_quote_value || rfq.estimated_value) && (rfq.total_quote_value || rfq.estimated_value) > 0,
        has_submission_date: !!rfq.customer_submission_date,
        has_currency: !!rfq.currency_code,
        is_satisfied: documentCount >= 1,
        is_locked: docIsLocked,
      },
      quote_info: {
        estimated_value: rfq.total_quote_value || rfq.estimated_value,
        currency_code: rfq.currency_code,
        quote_valid_until: rfq.quote_valid_until,
        customer_submission_date: rfq.customer_submission_date,
        payment_terms: rfq.payment_terms,
        delivery_terms: rfq.delivery_terms,
        commercial_remarks: rfq.commercial_remarks,
      },
    };
  },
};
