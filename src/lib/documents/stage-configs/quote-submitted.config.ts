/**
 * Quote Submitted Stage Configuration
 * ────────────────────────────────────
 * Archive view of all RFQ documents + POST-only for uploading submission evidence.
 * - GET returns full RFQ package grouped by workflow stage
 * - POST auto-locks documents on creation
 * - No PUT or DELETE (documents are immutable after submission)
 * - doc_type form field determines source_type (customer_submission vs communication)
 *
 * Optimized: All enrichment queries run in a single db.batch() call.
 */

import type { StageDocumentConfig } from '../stage-document-handler';

/** Map source_type to workflow stage label and order */
const SOURCE_TYPE_STAGES: { source_type: string; label: string; order: number }[] = [
  { source_type: 'customer', label: 'Business Development', order: 1 },
  { source_type: 'department_handoff', label: 'Product Development', order: 2 },
  { source_type: 'mfg_review', label: 'Manufacturing Engineering', order: 3 },
  { source_type: 'tool_eng_review', label: 'Tool Engineering', order: 4 },
  { source_type: 'material_review', label: 'Material', order: 5 },
  { source_type: 'sourcing_review', label: 'Sourcing', order: 6 },
  { source_type: 'pd_consolidation', label: 'Product Development Consolidation', order: 7 },
  { source_type: 'customer_pricing', label: 'Customer Pricing', order: 8 },
  { source_type: 'management_review', label: 'Management Review', order: 9 },
  { source_type: 'quote_ready', label: 'Quote Ready', order: 10 },
  { source_type: 'quote_submitted_customer', label: 'Quote Submitted', order: 11 },
  { source_type: 'quote_submitted_communication', label: 'Quote Submitted', order: 11 },
];

const STAGE_ORDER: { label: string; source_types: string[]; order: number }[] = [
  { label: 'Business Development', source_types: ['customer'], order: 1 },
  { label: 'Product Development', source_types: ['department_handoff'], order: 2 },
  { label: 'Manufacturing Engineering', source_types: ['mfg_review'], order: 3 },
  { label: 'Tool Engineering', source_types: ['tool_eng_review'], order: 4 },
  { label: 'Material', source_types: ['material_review'], order: 5 },
  { label: 'Sourcing', source_types: ['sourcing_review'], order: 6 },
  { label: 'Product Development Consolidation', source_types: ['pd_consolidation'], order: 7 },
  { label: 'Customer Pricing', source_types: ['customer_pricing'], order: 8 },
  { label: 'Management Review', source_types: ['management_review'], order: 9 },
  { label: 'Quote Ready', source_types: ['quote_ready'], order: 10 },
  { label: 'Quote Submitted', source_types: ['quote_submitted_customer', 'quote_submitted_communication'], order: 11 },
];

function getStageStatus(order: number, rfqStatus: string): string {
  const statusOrder: Record<string, number> = {
    rfq_received: 1,
    rfq_preparation: 2,
    department_reviews: 3,
    development_consolidation: 7,
    pricing_review: 8,
    management_review: 9,
    quote_ready: 10,
    quote_sent: 11,
    won: 12,
    lost: 12,
  };

  const currentLevel = statusOrder[rfqStatus] || 0;
  if (order < currentLevel) return 'Completed';
  if (order === currentLevel) return 'Current';
  return 'Pending';
}

export const QUOTE_SUBMITTED_CONFIG: StageDocumentConfig = {
  slug: 'quote-submitted',
  source_type: 'quote_submitted_customer', // default; overridden by extraPostFields
  dept_code: 'CUSTOMER_PRICING',
  storage_folder: 'quote-submitted',
  display_name: 'Quote Submitted',
  category: 'quote_submitted',
  write_access: ['customer_pricing', 'business_development', 'admin'],
  allowed_statuses: ['quote_sent'],
  allowed_screen_keys: ['submission'],
  lock_mode: 'always',
  auto_lock_on_create: true,
  supports_put: false,
  supports_delete: false,

  async extraPostFields(formData, db, rfqId, companyId) {
    const docType = (formData.get('doc_type') as string) || 'customer_submission';
    const sourceType = docType === 'communication' ? 'quote_submitted_communication' : 'quote_submitted_customer';
    return { source_type_override: sourceType };
  },

  async getEnrichment(db, rfqId, companyId, rfq) {
    // Prepare all statements upfront — single batch round-trip
    const stmts = [
      // [0] Submitter info
      db.prepare('SELECT name, email FROM users WHERE id = ?')
        .bind(rfq.quote_submitted_by || '___none___'),
      // [1] Customer name
      db.prepare('SELECT company_name FROM customers WHERE id = ?')
        .bind(rfq.customer_id || '___none___'),
      // [2] Customer submission documents
      db.prepare(
        `SELECT d.*, u.name as uploader_name
         FROM documents d LEFT JOIN users u ON d.uploaded_by = u.id
         WHERE d.rfq_id = ? AND d.company_id = ? AND d.source_type = 'quote_submitted_customer'
         ORDER BY d.created_at`
      ).bind(rfqId, companyId),
      // [3] Communication documents
      db.prepare(
        `SELECT d.*, u.name as uploader_name
         FROM documents d LEFT JOIN users u ON d.uploaded_by = u.id
         WHERE d.rfq_id = ? AND d.company_id = ? AND d.source_type = 'quote_submitted_communication'
         ORDER BY d.created_at`
      ).bind(rfqId, companyId),
      // [4] ALL documents for RFQ package
      db.prepare(
        `SELECT d.*, u.name as uploader_name
         FROM documents d LEFT JOIN users u ON d.uploaded_by = u.id
         WHERE d.rfq_id = ? AND d.company_id = ?
         ORDER BY d.created_at`
      ).bind(rfqId, companyId),
    ];

    const results = await db.batch(stmts);

    // Parse results
    const submitterRow = (results[0] as D1Result<{ name: string; email: string }>).results?.[0];
    const submitterName = submitterRow?.name || submitterRow?.email || '';

    const custRow = (results[1] as D1Result<{ company_name: string }>).results?.[0];
    const customerName = custRow?.company_name || '';

    const customerSubmissionDocs = (results[2] as D1Result<any>).results || [];
    const communicationDocs = (results[3] as D1Result<any>).results || [];
    const allDocs = (results[4] as D1Result<any>).results || [];

    // Group by workflow stage
    const stagePackage: Record<string, { label: string; order: number; status: string; documents: any[] }> = {};
    for (const stage of STAGE_ORDER) {
      stagePackage[stage.label] = {
        label: stage.label,
        order: stage.order,
        status: getStageStatus(stage.order, rfq.status),
        documents: [],
      };
    }

    for (const doc of allDocs) {
      const stageInfo = SOURCE_TYPE_STAGES.find(s => s.source_type === doc.source_type);
      if (stageInfo) {
        const stageLabel = STAGE_ORDER.find(s => s.source_types.includes(doc.source_type))?.label;
        if (stageLabel && stagePackage[stageLabel]) {
          stagePackage[stageLabel].documents.push(doc);
        }
      }
    }

    // Summary stats
    const totalDocuments = allDocs.length;
    const departmentsWithDocs = Object.values(stagePackage).filter(s => s.documents.length > 0);
    const departmentsUploaded = departmentsWithDocs.length;

    let latestUploadDept = '';
    let latestUploadDate = '';
    for (const stage of Object.values(stagePackage)) {
      for (const doc of stage.documents) {
        if (!latestUploadDate || doc.created_at > latestUploadDate) {
          latestUploadDate = doc.created_at;
          latestUploadDept = stage.label;
        }
      }
    }

    return {
      // Override documents with the separated submission/communication lists
      customer_submission_documents: customerSubmissionDocs,
      customer_communication: communicationDocs,
      submission_info: {
        submitted_by: submitterName,
        submitted_at: rfq.quote_submitted_at,
        quote_value: rfq.total_quote_value || rfq.estimated_value,
        currency: rfq.currency_code,
        quote_valid_until: rfq.quote_valid_until,
        customer_name: customerName,
        rfq_status: rfq.status,
      },
      documents_summary: {
        total_documents: totalDocuments,
        departments_uploaded: departmentsUploaded,
        latest_upload_dept: latestUploadDept,
        latest_upload_date: latestUploadDate,
      },
      rfq_package: Object.values(stagePackage).sort((a, b) => a.order - b.order),
      rfq_number: rfq.rfq_number,
    };
  },
};
