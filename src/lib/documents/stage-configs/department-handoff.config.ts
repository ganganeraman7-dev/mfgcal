/**
 * Department Handoff Stage Configuration
 * ───────────────────────────────────────
 * PD uploads documents for each assigned department before parallel review.
 * - POST requires department_id field
 * - GET returns documents grouped by assigned departments
 * - Storage path includes department_id subfolder
 */

import type { StageDocumentConfig } from '../stage-document-handler';

export const DEPARTMENT_HANDOFF_CONFIG: StageDocumentConfig = {
  slug: 'department-handoff',
  source_type: 'department_handoff',
  dept_code: 'PD', // Default, but POST uses the specific department_id from form
  storage_folder: 'handoff',
  display_name: 'Department Handoff',
  category: 'department_handoff',
  write_access: ['product_development'],
  allowed_statuses: ['reviewing', 'rfq_preparation'],
  allowed_screen_keys: ['document_review'],
  lock_mode: 'field',

  async extraPostFields(formData, db, rfqId, companyId) {
    const departmentId = formData.get('department_id') as string | null;
    if (!departmentId) return { error: 'department_id is required' };

    // Validate department is assigned to this RFQ
    const deptTarget = await db.prepare(
      'SELECT department_id FROM rfq_department_targets WHERE rfq_id = ? AND company_id = ? AND department_id = ?'
    ).bind(rfqId, companyId, departmentId).first<{ department_id: string }>();

    if (!deptTarget) return { error: 'Department is not assigned to this RFQ' };

    return { department_id: departmentId };
  },

  buildStoragePath(companyId, rfqId, docId, version, ext, departmentId) {
    return `docs/${companyId}/${rfqId}/handoff/${departmentId}/${docId}_v${version}.${ext}`;
  },

  async getEnrichment(db, rfqId, companyId, rfq) {
    // Batch both queries in a single round-trip
    const [deptResult, docsResult] = await db.batch([
      // [0] Assigned departments for this RFQ
      db.prepare(
        `SELECT t.department_id, d.department_name, d.department_code, t.target_date
         FROM rfq_department_targets t
         JOIN departments d ON t.department_id = d.id
         WHERE t.rfq_id = ? AND t.company_id = ? AND d.department_code NOT IN ('PRICING', 'MGMT', 'BD', 'PD')
         ORDER BY d.sort_order`
      ).bind(rfqId, companyId),
      // [1] All department_handoff documents
      db.prepare(
        `SELECT d.*, u.name as uploader_name
         FROM documents d
         LEFT JOIN users u ON d.uploaded_by = u.id
         WHERE d.rfq_id = ? AND d.company_id = ? AND d.source_type = 'department_handoff'
         ORDER BY d.department_id, d.created_at`
      ).bind(rfqId, companyId),
    ]);

    const departments = (deptResult as D1Result<{
      department_id: string;
      department_name: string;
      department_code: string;
      target_date: string;
    }>).results || [];

    const allDocs = (docsResult as D1Result<any>).results || [];

    // Group by department_id
    const docsByDept: Record<string, any[]> = {};
    for (const doc of allDocs) {
      if (!docsByDept[doc.department_id]) docsByDept[doc.department_id] = [];
      docsByDept[doc.department_id].push(doc);
    }

    // Build department summary
    const departmentSummary = departments.map(dept => ({
      department_id: dept.department_id,
      department_name: dept.department_name,
      department_code: dept.department_code,
      target_date: dept.target_date,
      documents: docsByDept[dept.department_id] || [],
      document_count: (docsByDept[dept.department_id] || []).length,
      is_satisfied: (docsByDept[dept.department_id] || []).length >= 1,
    }));

    const allSatisfied = departmentSummary.every(d => d.is_satisfied);
    const totalDocuments = allDocs.length;

    return {
      departments: departmentSummary,
      validation: {
        all_satisfied: allSatisfied,
        total_documents: totalDocuments,
        departments_with_docs: departmentSummary.filter(d => d.is_satisfied).length,
        departments_total: departmentSummary.length,
      },
    };
  },
};
