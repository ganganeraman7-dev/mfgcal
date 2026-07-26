/**
 * Department Handoff Stage Configuration
 * ───────────────────────────────────────
 * PD uploads documents for each assigned department before parallel review.
 * - POST requires department_id field
 * - GET returns documents grouped by ALL parallel departments from the workflow template
 * - Storage path includes department_id subfolder
 *
 * BUG FIX: Previously derived departments from rfq_department_targets (populated at RFQ
 * creation from project_team_mappings). This caused inconsistency when the project
 * didn't have all parallel departments mapped. Now derives departments from
 * workflow_template_steps (the same source as Workflow Progress), using
 * rfq_department_targets only for target_date enrichment.
 */

import type { StageDocumentConfig } from '../stage-document-handler';
import { getParallelDepartments } from '../../workflow/template-service';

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

    // Validate department exists in the departments table for this company.
    // The department_id comes from getEnrichment which resolves IDs from the
    // departments table, so this should always pass for valid UI interactions.
    const dept = await db.prepare(
      'SELECT id FROM departments WHERE id = ? AND company_id = ?'
    ).bind(departmentId, companyId).first<{ id: string }>();

    if (!dept) return { error: 'Department not found' };

    // Verify it's a parallel review department (from template or rfq_department_targets).
    // NOTE: workflow_template_steps.department_id may be stale/seed IDs that don't match
    // the real departments.id. We must resolve by BOTH direct ID match AND name match
    // (same logic as getEnrichment uses to build the department list).
    const parallelDepts = await getParallelDepartments(db, companyId);

    // First try direct ID match (works when template IDs are correct)
    let isInTemplate = parallelDepts.some(d => d.department_id === departmentId);

    if (!isInTemplate) {
      // Resolve the department's name from the departments table, then check if
      // any parallel template step has that same department_name.
      const targetDept = await db.prepare(
        'SELECT department_name FROM departments WHERE id = ? AND company_id = ?'
      ).bind(departmentId, companyId).first<{ department_name: string }>();

      if (targetDept) {
        const targetName = targetDept.department_name.toLowerCase().trim();
        isInTemplate = parallelDepts.some(d => d.department_name.toLowerCase().trim() === targetName);
      }
    }

    if (!isInTemplate) {
      // Fallback: check rfq_department_targets for backward compatibility
      const deptTarget = await db.prepare(
        'SELECT department_id FROM rfq_department_targets WHERE rfq_id = ? AND company_id = ? AND department_id = ?'
      ).bind(rfqId, companyId, departmentId).first<{ department_id: string }>();

      if (!deptTarget) return { error: 'Department is not a valid parallel review department' };
    }

    return { department_id: departmentId };
  },

  buildStoragePath(companyId, rfqId, docId, version, ext, departmentId) {
    return `docs/${companyId}/${rfqId}/handoff/${departmentId}/${docId}_v${version}.${ext}`;
  },

  async getEnrichment(db, rfqId, companyId, rfq) {
    // ─── AUTHORITATIVE SOURCE: workflow_template_steps ───────────────────────
    // Derive the department list from the active workflow template's parallel steps.
    // This is the SAME source that Workflow Progress uses, ensuring consistency.
    // rfq_department_targets is only used for target_date enrichment.
    //
    // IMPORTANT: Template steps may store stale/seed department_ids that don't
    // match the departments table. We resolve the REAL departments.id by matching
    // on department_name. The returned department_id MUST be a valid departments.id
    // because document inserts have a foreign key constraint.
    // ─────────────────────────────────────────────────────────────────────────
    const parallelSteps = await getParallelDepartments(db, companyId);

    // Batch queries for resolution
    const [deptResult, targetsResult, docsResult] = await db.batch([
      // [0] ALL departments for this company (we resolve by name)
      db.prepare(
        `SELECT id, department_name, department_code, sort_order
         FROM departments
         WHERE company_id = ?
         ORDER BY sort_order`
      ).bind(companyId),
      // [1] Target dates from rfq_department_targets (enrichment only)
      db.prepare(
        `SELECT department_id, department_name, target_date
         FROM rfq_department_targets
         WHERE rfq_id = ? AND company_id = ?`
      ).bind(rfqId, companyId),
      // [2] All department_handoff documents for this RFQ
      db.prepare(
        `SELECT d.*, u.name as uploader_name
         FROM documents d
         LEFT JOIN users u ON d.uploaded_by = u.id
         WHERE d.rfq_id = ? AND d.company_id = ? AND d.source_type = 'department_handoff'
         ORDER BY d.department_id, d.created_at`
      ).bind(rfqId, companyId),
    ]);

    // Build department lookup maps (by id AND by normalized name)
    const allDepts = (deptResult as D1Result<{
      id: string;
      department_name: string;
      department_code: string;
      sort_order: number;
    }>).results || [];

    const deptById: Record<string, typeof allDepts[0]> = {};
    const deptByName: Record<string, typeof allDepts[0]> = {};
    for (const d of allDepts) {
      deptById[d.id] = d;
      deptByName[d.department_name.toLowerCase().trim()] = d;
    }

    // Parse target dates — index by BOTH department_id AND department_name
    // so we can match even when rfq_department_targets has stale IDs
    const targetDates = (targetsResult as D1Result<{
      department_id: string;
      department_name: string;
      target_date: string;
    }>).results || [];

    const targetDateMap: Record<string, string> = {};
    for (const t of targetDates) {
      targetDateMap[t.department_id] = t.target_date;
      // Also index by name (normalized) for stale-ID fallback
      if (t.department_name) {
        const nameKey = '__name__' + t.department_name.toLowerCase().trim();
        targetDateMap[nameKey] = t.target_date;
      }
    }

    // Parse documents — group by department_id
    const allDocs = (docsResult as D1Result<any>).results || [];
    const docsByDept: Record<string, any[]> = {};
    for (const doc of allDocs) {
      if (!docsByDept[doc.department_id]) docsByDept[doc.department_id] = [];
      docsByDept[doc.department_id].push(doc);
    }

    // Resolve each parallel template step to a REAL departments.id
    // Priority: direct ID match → name match → skip (department doesn't exist)
    const NON_REVIEW_CODES = new Set(['PRICING', 'MGMT', 'BD', 'PD']);

    const departments: { department_id: string; department_name: string; department_code: string; sort_order: number }[] = [];
    const seenIds = new Set<string>();

    for (const step of parallelSteps) {
      // Try direct ID match first
      let resolved = deptById[step.department_id];
      // Fall back to name match (handles stale template IDs)
      if (!resolved) {
        resolved = deptByName[step.department_name.toLowerCase().trim()];
      }
      if (!resolved) continue; // Department no longer exists — skip
      if (NON_REVIEW_CODES.has(resolved.department_code)) continue;
      if (seenIds.has(resolved.id)) continue; // Deduplicate

      seenIds.add(resolved.id);
      departments.push({
        department_id: resolved.id, // REAL departments.id — safe for FK
        department_name: resolved.department_name,
        department_code: resolved.department_code,
        sort_order: resolved.sort_order,
      });
    }

    departments.sort((a, b) => a.sort_order - b.sort_order);

    // Build department summary
    const departmentSummary = departments.map(dept => ({
      department_id: dept.department_id,
      department_name: dept.department_name,
      department_code: dept.department_code,
      target_date: targetDateMap[dept.department_id]
        || targetDateMap['__name__' + dept.department_name.toLowerCase().trim()]
        || null,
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
