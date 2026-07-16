/**
 * Workflow Template Service — Single interface for all template-driven lookups.
 *
 * This module is the ONLY place that queries workflow_templates and
 * workflow_template_steps. All consumers (work queue, permissions, dashboard,
 * RFQ detail, document endpoints) call these functions instead of reading
 * hardcoded constants.
 *
 * Feature-flagged: call useDynamicWorkflow() before using template functions.
 * If flag is OFF, consumers fall back to their existing hardcoded paths.
 */

// ─── Types ────────────────────────────────────────────────────────────────────

export interface TemplateStep {
  id: string;
  template_id: string;
  department_id: string;
  department_name: string;
  sequence: number;
  duration_days: number;
  is_parallel: number; // 0 or 1
  parallel_group: number | null;
  is_mandatory: number;
}

export interface WorkflowTemplate {
  id: string;
  company_id: string;
  name: string;
  description: string | null;
  manufacturing_process: string | null;
  is_default: number;
  is_active: number;
  created_at: string;
}

export type KpiProfile = 'intake' | 'technical' | 'reviewer' | 'pricing' | 'approval' | 'generic';

// ─── Feature Flag ─────────────────────────────────────────────────────────────

/**
 * Check if a company has opted into the dynamic workflow system.
 * Returns false if the column doesn't exist yet (pre-migration safety).
 */
export async function useDynamicWorkflow(db: D1Database, companyId: string): Promise<boolean> {
  try {
    const row = await db.prepare(
      `SELECT use_dynamic_workflow FROM companies WHERE id = ?`
    ).bind(companyId).first<{ use_dynamic_workflow: number }>();
    return row?.use_dynamic_workflow === 1;
  } catch {
    // Column doesn't exist yet (migration not run) — safe fallback
    return false;
  }
}

// ─── Template Retrieval ───────────────────────────────────────────────────────

/**
 * Get the company's default active template. Falls back to any active template
 * if no default is set.
 */
export async function getActiveTemplate(db: D1Database, companyId: string): Promise<WorkflowTemplate | null> {
  const row = await db.prepare(
    `SELECT * FROM workflow_templates
     WHERE company_id = ? AND is_active = 1
     ORDER BY is_default DESC, name
     LIMIT 1`
  ).bind(companyId).first<WorkflowTemplate>();
  return row || null;
}

/**
 * Get all steps for a company's active template, ordered by sequence.
 */
export async function getTemplateSteps(db: D1Database, companyId: string): Promise<TemplateStep[]> {
  const template = await getActiveTemplate(db, companyId);
  if (!template) return [];

  const { results } = await db.prepare(
    `SELECT * FROM workflow_template_steps
     WHERE template_id = ?
     ORDER BY sequence, department_name`
  ).bind(template.id).all<TemplateStep>();
  return results || [];
}

/**
 * Get steps for a specific template by ID.
 */
export async function getStepsByTemplateId(db: D1Database, templateId: string): Promise<TemplateStep[]> {
  const { results } = await db.prepare(
    `SELECT * FROM workflow_template_steps
     WHERE template_id = ?
     ORDER BY sequence, department_name`
  ).bind(templateId).all<TemplateStep>();
  return results || [];
}

// ─── Parallel / Sequential Queries ───────────────────────────────────────────

/**
 * Get all parallel review departments from the active template.
 * These are steps where is_parallel = 1.
 */
export async function getParallelDepartments(db: D1Database, companyId: string): Promise<TemplateStep[]> {
  const steps = await getTemplateSteps(db, companyId);
  return steps.filter(s => s.is_parallel === 1);
}

/**
 * Get all sequential departments from the active template.
 */
export async function getSequentialDepartments(db: D1Database, companyId: string): Promise<TemplateStep[]> {
  const steps = await getTemplateSteps(db, companyId);
  return steps.filter(s => s.is_parallel === 0);
}

/**
 * Check if a department_name corresponds to a parallel review department
 * in this company's template.
 */
export async function isReviewDepartment(db: D1Database, companyId: string, deptNameOrCode: string): Promise<boolean> {
  const parallelDepts = await getParallelDepartments(db, companyId);
  const normalized = deptNameOrCode.toLowerCase().replace(/\s+/g, '_');
  return parallelDepts.some(d =>
    d.department_name.toLowerCase().replace(/\s+/g, '_') === normalized ||
    d.department_id === deptNameOrCode
  );
}

// ─── Stage Ownership ──────────────────────────────────────────────────────────

/**
 * Find which step in the template a given access_type/department_name owns.
 * Matches by normalizing department_name to access_type format (lowercase, underscored).
 */
export async function getStepForAccessType(db: D1Database, companyId: string, accessType: string): Promise<TemplateStep | null> {
  const steps = await getTemplateSteps(db, companyId);
  const normalized = accessType.toLowerCase().replace(/\s+/g, '_');
  return steps.find(s =>
    s.department_name.toLowerCase().replace(/\s+/g, '_') === normalized ||
    s.department_id === accessType
  ) || null;
}

/**
 * Get the owner (department_name) for a given pipeline stage.
 *
 * Pipeline stages map to template steps by sequence:
 *   - 'new' → sequence 1 (intake)
 *   - 'reviewing' → sequence 2 (technical)
 *   - 'parallel_review' → parallel group (coordinator = seq 2 dept)
 *   - 'consolidation' → sequence 2 dept (PD equivalent)
 *   - 'costing' → first sequential step after parallel group
 *   - 'management_review' → last sequential step
 *   - 'quote_ready' → same as costing owner
 *   - 'quote_sent' → sequence 1 (intake/BD)
 *
 * This mapping translates the fixed pipeline status codes into template positions.
 */
export async function getStageOwnerFromTemplate(
  db: D1Database,
  companyId: string,
  pipelineStatus: string
): Promise<string | null> {
  const steps = await getTemplateSteps(db, companyId);
  if (steps.length === 0) return null;

  const sequential = steps.filter(s => s.is_parallel === 0);
  if (sequential.length === 0) return null;

  // Map pipeline status → template position
  switch (pipelineStatus) {
    case 'new':
      // First sequential = intake (BD equivalent)
      return toAccessType(sequential[0]?.department_name);

    case 'reviewing':
    case 'parallel_review':
    case 'consolidation':
      // Second sequential = technical coordinator (PD equivalent)
      return toAccessType(sequential[1]?.department_name) || toAccessType(sequential[0]?.department_name);

    case 'costing':
    case 'quote_ready':
      // First sequential AFTER the parallel group = pricing
      // Find the seq step that comes after the parallel steps
      const parallelSeqs = steps.filter(s => s.is_parallel === 1).map(s => s.sequence);
      const maxParallelSeq = parallelSeqs.length > 0 ? Math.max(...parallelSeqs) : 1;
      const postParallel = sequential.find(s => s.sequence > maxParallelSeq);
      return postParallel ? toAccessType(postParallel.department_name) : toAccessType(sequential[sequential.length - 2]?.department_name);

    case 'management_review':
      // Last sequential step = approval (Management equivalent)
      return toAccessType(sequential[sequential.length - 1]?.department_name);

    case 'quote_sent':
    case 'won':
    case 'lost':
    case 'cancelled':
    case 'archived':
      // Back to intake owner (BD equivalent)
      return toAccessType(sequential[0]?.department_name);

    default:
      return null;
  }
}

// ─── Display Labels ───────────────────────────────────────────────────────────

/**
 * Get human-readable department label from template.
 * Falls back to formatting the raw code if not found.
 */
export async function getDepartmentLabel(db: D1Database, companyId: string, deptNameOrCode: string): Promise<string> {
  const steps = await getTemplateSteps(db, companyId);
  const normalized = deptNameOrCode.toLowerCase().replace(/\s+/g, '_');
  const match = steps.find(s =>
    s.department_name.toLowerCase().replace(/\s+/g, '_') === normalized ||
    s.department_id === deptNameOrCode
  );
  if (match) return match.department_name;
  // Fallback: convert code to title case
  return deptNameOrCode.replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase());
}

/**
 * Get all department labels as a map (access_type_code → display name).
 */
export async function getDepartmentLabelsMap(db: D1Database, companyId: string): Promise<Record<string, string>> {
  const steps = await getTemplateSteps(db, companyId);
  const map: Record<string, string> = {};
  for (const s of steps) {
    map[toAccessType(s.department_name)] = s.department_name;
  }
  return map;
}

// ─── Team Management ──────────────────────────────────────────────────────────

/**
 * Get assignable access types for a company.
 * System roles (admin, management, read_only) + department names from template.
 */
export async function getAssignableRoles(db: D1Database, companyId: string): Promise<{ code: string; label: string }[]> {
  const SYSTEM_ROLES = [
    { code: 'admin', label: 'Admin' },
    { code: 'read_only', label: 'Read Only' },
  ];

  const steps = await getTemplateSteps(db, companyId);
  const templateRoles = steps.map(s => ({
    code: toAccessType(s.department_name),
    label: s.department_name,
  }));

  // Deduplicate (parallel depts may have same name across steps)
  const seen = new Set<string>();
  const unique = templateRoles.filter(r => {
    if (seen.has(r.code)) return false;
    seen.add(r.code);
    return true;
  });

  return [...SYSTEM_ROLES, ...unique];
}

// ─── KPI Profile ──────────────────────────────────────────────────────────────

/**
 * Determine the KPI profile for a user based on their department's position
 * in the workflow template.
 *
 * Profiles:
 *   - intake: First sequential step (BD equivalent)
 *   - technical: Second sequential step (PD equivalent)
 *   - reviewer: Any parallel step
 *   - pricing: Sequential step after parallel group
 *   - approval: Last sequential step
 *   - generic: Not found in template
 */
export async function getKpiProfile(db: D1Database, companyId: string, accessType: string): Promise<KpiProfile> {
  const steps = await getTemplateSteps(db, companyId);
  if (steps.length === 0) return 'generic';

  const normalized = accessType.toLowerCase().replace(/\s+/g, '_');
  const userStep = steps.find(s =>
    s.department_name.toLowerCase().replace(/\s+/g, '_') === normalized ||
    s.department_id === accessType
  );

  if (!userStep) return 'generic';

  // Parallel = reviewer
  if (userStep.is_parallel === 1) return 'reviewer';

  // Sequential — determine position
  const sequential = steps.filter(s => s.is_parallel === 0);
  const idx = sequential.findIndex(s => s.id === userStep.id);

  if (idx === 0) return 'intake';
  if (idx === 1) return 'technical';
  if (idx === sequential.length - 1) return 'approval';
  if (idx === sequential.length - 2) return 'pricing';

  // Middle sequential steps default to technical
  return 'technical';
}

// ─── Validation ───────────────────────────────────────────────────────────────

/**
 * Validate that an access_type is valid for a company.
 * Checks system roles + template departments.
 */
export async function isValidAccessType(db: D1Database, companyId: string, accessType: string): Promise<boolean> {
  const SYSTEM_TYPES = ['admin', 'management', 'read_only'];
  if (SYSTEM_TYPES.includes(accessType)) return true;

  const steps = await getTemplateSteps(db, companyId);
  const normalized = accessType.toLowerCase().replace(/\s+/g, '_');
  return steps.some(s =>
    s.department_name.toLowerCase().replace(/\s+/g, '_') === normalized ||
    s.department_id === accessType
  );
}

/**
 * Get the template step that matches a given stage document endpoint.
 * Used by the generic [department].ts endpoint to validate access.
 */
export async function getStepByDepartmentCode(
  db: D1Database,
  companyId: string,
  deptCode: string
): Promise<TemplateStep | null> {
  const steps = await getTemplateSteps(db, companyId);
  const normalized = deptCode.toLowerCase().replace(/[-\s]+/g, '_');
  return steps.find(s =>
    s.department_name.toLowerCase().replace(/\s+/g, '_') === normalized ||
    s.department_id === deptCode ||
    toAccessType(s.department_name) === normalized
  ) || null;
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

/**
 * Convert a department display name to access_type format.
 * "Manufacturing Engineering" → "manufacturing_engineering"
 * "Compound Development" → "compound_development"
 */
function toAccessType(deptName: string | undefined): string {
  if (!deptName) return '';
  return deptName.toLowerCase().replace(/\s+/g, '_');
}

/**
 * Build a full OWNER_MAP (status → department display name) from template.
 * Used by the RFQ detail page to display the "Current Owner" dynamically.
 */
export async function buildOwnerMapFromTemplate(db: D1Database, companyId: string): Promise<Record<string, string>> {
  const steps = await getTemplateSteps(db, companyId);
  if (steps.length === 0) return {};

  const sequential = steps.filter(s => s.is_parallel === 0);
  if (sequential.length === 0) return {};

  const parallelSeqs = steps.filter(s => s.is_parallel === 1).map(s => s.sequence);
  const maxParallelSeq = parallelSeqs.length > 0 ? Math.max(...parallelSeqs) : 1;
  const postParallel = sequential.find(s => s.sequence > maxParallelSeq);

  const intakeDept = sequential[0]?.department_name || 'Unknown';
  const technicalDept = sequential[1]?.department_name || sequential[0]?.department_name || 'Unknown';
  const pricingDept = postParallel?.department_name || sequential[sequential.length - 2]?.department_name || 'Unknown';
  const approvalDept = sequential[sequential.length - 1]?.department_name || 'Unknown';

  return {
    new: intakeDept,
    rfq_received: intakeDept,
    reviewing: technicalDept,
    rfq_preparation: technicalDept,
    parallel_review: technicalDept,
    department_reviews: technicalDept,
    consolidation: technicalDept,
    development_consolidation: technicalDept,
    costing: pricingDept,
    pricing_review: pricingDept,
    management_review: approvalDept,
    quote_ready: pricingDept,
    quote_sent: intakeDept,
    quote_submitted: intakeDept,
    won: intakeDept,
    lost: intakeDept,
    hold: approvalDept,
    cancelled: approvalDept,
  };
}

/**
 * Convert a department name to a URL-safe slug for API endpoints.
 * "Manufacturing Engineering" → "mfg-review" (for known ones) or "compound-development-review" (generic)
 */
export function toDepartmentSlug(deptName: string): string {
  // For backward compatibility, map known manufacturing departments to their existing slugs
  const KNOWN_SLUGS: Record<string, string> = {
    manufacturing_engineering: 'mfg-review',
    tool_engineering: 'tool-eng-review',
    material: 'material-review',
    sourcing: 'sourcing-review',
  };
  const code = toAccessType(deptName);
  if (KNOWN_SLUGS[code]) return KNOWN_SLUGS[code];
  // Generic: convert to kebab-case and append '-review'
  return deptName.toLowerCase().replace(/\s+/g, '-') + '-review';
}

/**
 * Convert a department name to a short ID suitable for DOM element IDs.
 * "Manufacturing Engineering" → "mfg-eng"
 * "Compound Development" → "compound-dev"
 */
export function toDepartmentDomId(deptName: string): string {
  // Known IDs for backward compatibility (not strictly needed but cleaner)
  const KNOWN_IDS: Record<string, string> = {
    manufacturing_engineering: 'mfg',
    tool_engineering: 'tool-eng',
    material: 'material',
    sourcing: 'sourcing',
  };
  const code = toAccessType(deptName);
  if (KNOWN_IDS[code]) return KNOWN_IDS[code];
  // Generic: kebab-case, abbreviate words > 3 chars
  return deptName.toLowerCase().replace(/\s+/g, '-');
}

/**
 * Build a DEPT_CODE_MAP (status → short dept code) from template.
 * Used by the reminder system to identify the department owning each stage.
 */
export async function buildDeptCodeMapFromTemplate(db: D1Database, companyId: string): Promise<Record<string, string>> {
  const steps = await getTemplateSteps(db, companyId);
  if (steps.length === 0) return {};

  const sequential = steps.filter(s => s.is_parallel === 0);
  if (sequential.length === 0) return {};

  const parallelSeqs = steps.filter(s => s.is_parallel === 1).map(s => s.sequence);
  const maxParallelSeq = parallelSeqs.length > 0 ? Math.max(...parallelSeqs) : 1;
  const postParallel = sequential.find(s => s.sequence > maxParallelSeq);

  const intakeCode = toAccessType(sequential[0]?.department_name) || 'BD';
  const technicalCode = toAccessType(sequential[1]?.department_name) || 'PD';
  const pricingCode = toAccessType(postParallel?.department_name || sequential[sequential.length - 2]?.department_name) || 'PRICING';
  const approvalCode = toAccessType(sequential[sequential.length - 1]?.department_name) || 'MGMT';

  return {
    new: intakeCode,
    reviewing: technicalCode,
    rfq_preparation: technicalCode,
    parallel_review: technicalCode,
    department_reviews: technicalCode,
    consolidation: technicalCode,
    development_consolidation: technicalCode,
    costing: pricingCode,
    pricing_review: pricingCode,
    management_review: approvalCode,
    quote_ready: pricingCode,
    quote_sent: intakeCode,
    quote_submitted: intakeCode,
  };
}

export { toAccessType };
