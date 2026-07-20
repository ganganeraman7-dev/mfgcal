/**
 * Quote Ready Stage Configuration
 * ────────────────────────────────
 * Customer Pricing uploads final quotation documents.
 * GET returns verification checklist + approval info + customer name.
 * Locking is status-based (locked after quote_sent).
 *
 * Optimized: All enrichment queries run in a single db.batch() call.
 */

import type { StageDocumentConfig } from '../stage-document-handler';

export const QUOTE_READY_CONFIG: StageDocumentConfig = {
  slug: 'quote-ready',
  source_type: 'quote_ready',
  dept_code: 'CUSTOMER_PRICING',
  storage_folder: 'quote-ready',
  display_name: 'Quote Ready',
  category: 'quote_ready_doc',
  write_access: ['customer_pricing', 'admin'],
  allowed_statuses: ['quote_ready'],
  allowed_screen_keys: ['quote_preparation'],
  lock_mode: 'status',
  locked_statuses: ['quote_sent', 'won', 'lost'],

  async getEnrichment(db, rfqId, companyId, rfq) {
    // Prepare all statements upfront
    const stmts = [
      // [0] Document count for quote_ready
      db.prepare(
        `SELECT id FROM documents WHERE rfq_id = ? AND company_id = ? AND source_type = 'quote_ready'`
      ).bind(rfqId, companyId),
      // [1] Commercial (customer_pricing) document count
      db.prepare(
        `SELECT COUNT(*) as cnt FROM documents WHERE rfq_id = ? AND company_id = ? AND source_type = 'customer_pricing'`
      ).bind(rfqId, companyId),
      // [2] Customer name (uses customer_id if available, otherwise returns empty)
      db.prepare(
        'SELECT company_name FROM customers WHERE id = ?'
      ).bind(rfq.customer_id || '___none___'),
      // [3] Approver name (uses management_approved_by if available)
      db.prepare(
        'SELECT name FROM users WHERE id = ?'
      ).bind(rfq.management_approved_by || '___none___'),
    ];

    // Execute all queries in a single batch round-trip
    const results = await db.batch(stmts);

    const docs = (results[0] as D1Result<{ id: string }>).results || [];
    const documentCount = docs.length;
    const isLocked = rfq.status === 'quote_sent' || rfq.status === 'won' || rfq.status === 'lost';

    const cpDocCountRow = (results[1] as D1Result<{ cnt: number }>).results?.[0];
    const cpDocCount = cpDocCountRow?.cnt || 0;

    const custRow = (results[2] as D1Result<{ company_name: string }>).results?.[0];
    const customerName = custRow?.company_name || '';

    const approverRow = (results[3] as D1Result<{ name: string }>).results?.[0];
    const approverName = approverRow?.name || '';

    // Build verification checklist
    const hasManagementApproval = !!rfq.management_approved_at || ['quote_ready', 'quote_sent', 'won', 'lost'].includes(rfq.status);
    const hasFinalDocument = documentCount >= 1;
    // Check total_quote_value (set by Commercial & Quotation form) with fallback to estimated_value
    const quoteValue = rfq.total_quote_value || rfq.estimated_value;
    const hasQuoteValue = !!quoteValue && quoteValue > 0;
    const hasCurrency = !!rfq.currency_code;
    const hasSubmissionDate = !!rfq.customer_submission_date;
    const hasCustomer = !!rfq.customer_id && customerName.length > 0;

    const allChecksPassed = hasManagementApproval && hasFinalDocument && hasQuoteValue &&
      hasCurrency && hasSubmissionDate && hasCustomer;

    return {
      // Override validation with verification format matching original endpoint
      verification: {
        management_approval: hasManagementApproval,
        final_document_available: hasFinalDocument,
        quote_value_entered: hasQuoteValue,
        currency_selected: hasCurrency,
        submission_date_ready: hasSubmissionDate,
        customer_verified: hasCustomer,
        all_passed: allChecksPassed,
        is_locked: isLocked,
        document_count: documentCount,
        commercial_doc_count: cpDocCount,
      },
      quote_info: {
        estimated_value: rfq.total_quote_value || rfq.estimated_value,
        total_quote_value: rfq.total_quote_value,
        currency_code: rfq.currency_code,
        quote_valid_until: rfq.quote_valid_until,
        customer_submission_date: rfq.customer_submission_date,
        payment_terms: rfq.payment_terms,
        delivery_terms: rfq.delivery_terms,
        commercial_remarks: rfq.commercial_remarks,
      },
      approval_info: {
        approved_at: rfq.management_approved_at,
        approved_by: approverName,
      },
      customer_name: customerName,
      quote_submitted_at: rfq.quote_submitted_at,
    };
  },
};
