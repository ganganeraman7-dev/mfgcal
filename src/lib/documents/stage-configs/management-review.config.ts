/**
 * Management Review Stage Configuration
 * ──────────────────────────────────────
 * Preserves all management-review specific behaviour:
 * - GET returns review_checklist + approval_summary
 * - POST handles JSON clarification action
 * - Locking by status (LOCKED_STATUSES)
 *
 * Optimized: All enrichment queries run in a single db.batch() call.
 */

import type { StageDocumentConfig } from '../stage-document-handler';
import { json } from '../stage-document-handler';

const LOCKED_STATUSES = new Set([
  'quote_ready', 'quote_sent', 'won', 'lost', 'cancelled', 'completed',
]);

export const MANAGEMENT_REVIEW_CONFIG: StageDocumentConfig = {
  slug: 'management-review',
  source_type: 'management_review',
  dept_code: 'MGMT',
  storage_folder: 'management-review',
  display_name: 'Management Review',
  category: 'management_review_doc',
  write_access: ['management', 'admin'],
  allowed_statuses: ['management_review'],
  allowed_screen_keys: ['management_approval'],
  lock_mode: 'status',
  locked_statuses: [...LOCKED_STATUSES],

  async getEnrichment(db, rfqId, companyId, rfq) {
    // Prepare all statements upfront
    const stmts = [
      // [0] PD consolidation document exists?
      db.prepare(
        `SELECT id FROM documents WHERE rfq_id = ? AND company_id = ? AND source_type = 'pd_consolidation' LIMIT 1`
      ).bind(rfqId, companyId),
      // [1] Customer pricing document count
      db.prepare(
        `SELECT COUNT(*) as cnt FROM documents WHERE rfq_id = ? AND company_id = ? AND source_type = 'customer_pricing'`
      ).bind(rfqId, companyId),
      // [2] Technical package document exists?
      db.prepare(
        `SELECT id FROM documents WHERE rfq_id = ? AND company_id = ? AND source_type IN ('pd_consolidation', 'manufacturing', 'tool_engineering', 'material', 'sourcing') LIMIT 1`
      ).bind(rfqId, companyId),
      // [3] Customer name
      db.prepare(
        'SELECT company_name FROM customers WHERE id = ? AND company_id = ?'
      ).bind(rfq.customer_id || '___none___', companyId),
      // [4] Management review document count
      db.prepare(
        `SELECT COUNT(*) as cnt FROM documents WHERE rfq_id = ? AND company_id = ? AND source_type = 'management_review'`
      ).bind(rfqId, companyId),
    ];

    // Execute all queries in a single batch round-trip
    const results = await db.batch(stmts);

    const pdConsolidationCompleted = ((results[0] as D1Result<{ id: string }>).results?.length || 0) > 0;
    const customerPricingCompleted = rfq.status === 'management_review' || LOCKED_STATUSES.has(rfq.status);
    const quoteValueEntered = !!(rfq.total_quote_value || rfq.estimated_value) && (rfq.total_quote_value || rfq.estimated_value) > 0;

    const cpDocCountRow = (results[1] as D1Result<{ cnt: number }>).results?.[0];
    const customerPricingDocsUploaded = (cpDocCountRow?.cnt || 0) > 0;

    const techDocResults = (results[2] as D1Result<{ id: string }>).results || [];
    const technicalPackageAvailable = techDocResults.length > 0;

    const allPassed = pdConsolidationCompleted && customerPricingCompleted && customerPricingDocsUploaded && technicalPackageAvailable;

    const custRow = (results[3] as D1Result<{ company_name: string }>).results?.[0];
    const customerName = custRow?.company_name || null;

    const mgmtDocCountRow = (results[4] as D1Result<{ cnt: number }>).results?.[0];
    const documentCount = mgmtDocCountRow?.cnt || 0;
    const isLocked = LOCKED_STATUSES.has(rfq.status);

    return {
      validation: {
        document_count: documentCount,
        is_locked: isLocked,
      },
      review_checklist: {
        pd_consolidation_completed: pdConsolidationCompleted,
        customer_pricing_completed: customerPricingCompleted,
        customer_pricing_docs_uploaded: customerPricingDocsUploaded,
        technical_package_available: technicalPackageAvailable,
        all_passed: allPassed,
      },
      approval_summary: {
        quote_value: rfq.total_quote_value || rfq.estimated_value || null,
        currency: rfq.currency_code || null,
        customer_name: customerName,
        part_name: rfq.part_name || null,
        customer_pricing_doc_count: cpDocCountRow?.cnt || 0,
        management_doc_count: documentCount,
      },
    };
  },

  async jsonPostHandler(db, rfqId, companyId, user, body, request) {
    if (body.action === 'clarification') {
      const comment = body.comment as string;
      if (!comment || !comment.trim()) {
        return json({ error: 'Comment is required for clarification.' }, 400);
      }
      const ts = new Date().toISOString().replace('T', ' ').slice(0, 19);
      await db.prepare(
        "INSERT INTO activity (id, user_id, type, entity_type, entity_id, description, metadata) VALUES (?, ?, 'comment', 'rfq', ?, ?, ?)"
      ).bind(
        crypto.randomUUID(), user.id, rfqId,
        `Management Review: ${comment.trim()}`,
        JSON.stringify({ action: 'management_clarification', comment: comment.trim() })
      ).run();
      return json({ success: true, message: 'Clarification comment added to activity timeline.' });
    }
    return json({ error: 'Unknown JSON action' }, 400);
  },
};
