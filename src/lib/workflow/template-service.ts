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
  screen_key: string; // UI screen to render: intake_form, document_review, cost_entry, quote_preparation, management_approval, consolidation, submission
  /**
   * B5: JSON array of controlled-vocabulary field tokens this step requires
   * (e.g. '["feasibility","risk_level","recommendation","tooling_required"]').
   * NULL / undefined → no explicit config (B4 default applies). Optional so
   * pre-B5 callers/rows type-check.
   */
  required_fields?: string | null;
  /** B5: completion criterion — whether a supporting document is required (default 1). */
  require_document?: number | null;
}

/**
 * Built-in screen_key values (Phase 1).
 * The workflow engine does NOT interpret these — they are metadata for the UI layer.
 */
export const SCREEN_KEYS = [
  'intake_form',          // RFQ creation, customer assignment, target dates
  'document_review',      // Document upload, checklist, submit (generic)
  'consolidation',        // Merged review summary, annotations, handoff docs
  'cost_entry',           // Cost sheets, pricing documents, commercial data entry
  'quote_preparation',    // Quote Value, Currency, Validity, Terms, PDF, Send Quote
  'management_approval',  // View-only summary, Approve/Reject/Send-back
  'submission',           // Send to customer, email, finalize
] as const;

export type ScreenKey = typeof SCREEN_KEYS[number];

/**
 * Maps screen_key → legacy effectiveStatus for backward-compatible UI rendering.
 * This is the bridge between the new screen_key architecture and the existing
 * UI conditions that check effectiveStatus === 'costing', 'quote_ready', etc.
 */
export const SCREEN_KEY_TO_LEGACY_STATUS: Record<string, string> = {
  intake_form: 'new',
  document_review: 'reviewing',
  consolidation: 'consolidation',
  cost_entry: 'costing',
  quote_preparation: 'quote_ready',
  management_approval: 'management_review',
  submission: 'quote_sent',
};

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
export async function getParallelDepartments(db: D1Database, companyId: string, steps?: TemplateStep[]): Promise<TemplateStep[]> {
  const resolvedSteps = steps ?? await getTemplateSteps(db, companyId);
  return resolvedSteps.filter(s => s.is_parallel === 1);
}

/**
 * Get all sequential departments from the active template.
 */
export async function getSequentialDepartments(db: D1Database, companyId: string, steps?: TemplateStep[]): Promise<TemplateStep[]> {
  const resolvedSteps = steps ?? await getTemplateSteps(db, companyId);
  return resolvedSteps.filter(s => s.is_parallel === 0);
}

/**
 * Check if a department_name corresponds to a parallel review department
 * in this company's template.
 */
export async function isReviewDepartment(db: D1Database, companyId: string, deptNameOrCode: string, steps?: TemplateStep[]): Promise<boolean> {
  const parallelDepts = await getParallelDepartments(db, companyId, steps);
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
 * Also checks canonical access_type codes (e.g. 'customer_pricing' matches "Costing" dept).
 */
export async function getStepForAccessType(db: D1Database, companyId: string, accessType: string, steps?: TemplateStep[]): Promise<TemplateStep | null> {
  const resolvedSteps = steps ?? await getTemplateSteps(db, companyId);
  const normalized = accessType.toLowerCase().replace(/\s+/g, '_');

  // Direct match: department_name derived code matches the input
  const direct = resolvedSteps.find(s =>
    s.department_name.toLowerCase().replace(/\s+/g, '_') === normalized ||
    s.department_id === accessType
  );
  if (direct) return direct;

  // Reverse canonical match: input is a canonical code (e.g. 'customer_pricing')
  // that maps to a template department via resolveCanonicalAccessType
  return resolvedSteps.find(s => resolveCanonicalAccessType(s.department_name) === accessType) || null;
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
export async function getDepartmentLabel(db: D1Database, companyId: string, deptNameOrCode: string, steps?: TemplateStep[]): Promise<string> {
  const resolvedSteps = steps ?? await getTemplateSteps(db, companyId);
  const normalized = deptNameOrCode.toLowerCase().replace(/\s+/g, '_');
  const match = resolvedSteps.find(s =>
    s.department_name.toLowerCase().replace(/\s+/g, '_') === normalized ||
    s.department_id === deptNameOrCode
  );
  if (match) return match.department_name;
  // Reverse canonical match: 'customer_pricing' → find "Costing" step
  const canonicalMatch = resolvedSteps.find(s => resolveCanonicalAccessType(s.department_name) === deptNameOrCode);
  if (canonicalMatch) return canonicalMatch.department_name;
  // Fallback: convert code to title case
  return deptNameOrCode.replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase());
}

/**
 * Get all department labels as a map (access_type_code → display name).
 * Uses canonical access_type codes as keys for backward compatibility.
 */
export async function getDepartmentLabelsMap(db: D1Database, companyId: string, steps?: TemplateStep[]): Promise<Record<string, string>> {
  const resolvedSteps = steps ?? await getTemplateSteps(db, companyId);
  const map: Record<string, string> = {};
  for (const s of resolvedSteps) {
    // Map both the raw derived code and the canonical code (they may differ)
    const raw = toAccessType(s.department_name);
    const canonical = resolveCanonicalAccessType(s.department_name);
    map[raw] = s.department_name;
    if (canonical !== raw) {
      map[canonical] = s.department_name;
    }
  }
  return map;
}

// ─── Team Management ──────────────────────────────────────────────────────────

/**
 * Canonical access_type map for department names whose derived code (via toAccessType)
 * does NOT match the legacy canonical access_type used throughout the system.
 *
 * For example, the "Costing" department in a workflow template would naively derive
 * `'costing'` via toAccessType, but the canonical access_type expected by the dashboard,
 * work queue, permissions engine, and rbac is `'customer_pricing'`.
 *
 * This map ensures backward compatibility: the Team Settings dropdown always assigns
 * the CORRECT canonical access_type regardless of how the department is named in
 * the template.
 *
 * NOTE: Department names that already match their canonical code (e.g.
 * "Business Development" → "business_development") don't need entries here.
 */
export const CANONICAL_ACCESS_TYPE_MAP: Record<string, string> = {
  costing: 'customer_pricing',
  pricing: 'customer_pricing',
  customer_pricing: 'customer_pricing',
  commercial: 'customer_pricing',
  quotation: 'customer_pricing',
  quotations: 'customer_pricing',
};

/**
 * Resolves the canonical access_type for a department name from the template.
 * Uses CANONICAL_ACCESS_TYPE_MAP for known mismatches, falls back to toAccessType().
 */
function resolveCanonicalAccessType(departmentName: string): string {
  const derived = toAccessType(departmentName);
  return CANONICAL_ACCESS_TYPE_MAP[derived] || derived;
}

/**
 * Get assignable access types for a company.
 * System roles (admin, management, read_only) + all active departments.
 *
 * CANONICAL SOURCE: The `departments` table is the single source of truth for
 * "what departments exist in this company." Any active department created via
 * Settings → Departments automatically becomes assignable here — no need to
 * add it to a workflow template first.
 *
 * BACKWARD-COMPAT FALLBACK: Workflow template steps are checked as a secondary
 * source, catching any departments that exist only in templates (e.g., legacy
 * data before the departments table was fully adopted).
 *
 * Uses resolveCanonicalAccessType to ensure that department names are mapped to
 * their legacy canonical access_type codes (e.g. "Costing" → "customer_pricing")
 * so that dashboard routing, permissions, and work queue continue to work correctly.
 */
export async function getAssignableRoles(db: D1Database, companyId: string): Promise<{ code: string; label: string }[]> {
  const SYSTEM_ROLES = [
    { code: 'admin', label: 'Admin' },
    { code: 'management', label: 'Management' },
    { code: 'read_only', label: 'Read Only' },
  ];

  const seen = new Set<string>(SYSTEM_ROLES.map(r => r.code));
  const deptRoles: { code: string; label: string }[] = [];

  // PRIMARY SOURCE: departments table (canonical registry of all company departments)
  try {
    const { results } = await db.prepare(
      `SELECT department_name, department_code FROM departments
       WHERE company_id = ? AND is_active = 1
       ORDER BY sort_order, department_name`
    ).bind(companyId).all<{ department_name: string; department_code: string }>();

    for (const d of results || []) {
      const code = resolveCanonicalAccessType(d.department_name);
      if (seen.has(code)) continue;
      seen.add(code);
      deptRoles.push({ code, label: d.department_name });
    }
  } catch {
    // departments table unavailable (pre-migration) — fall through to template
  }

  // SECONDARY SOURCE: workflow template steps (backward-compat fallback)
  // Catches departments that exist only in templates but not in the departments table
  const steps = await getTemplateSteps(db, companyId);
  for (const s of steps) {
    const code = resolveCanonicalAccessType(s.department_name);
    if (seen.has(code)) continue;
    seen.add(code);
    deptRoles.push({ code, label: s.department_name });
  }

  return [...SYSTEM_ROLES, ...deptRoles];
}

// ─── KPI Profile ──────────────────────────────────────────────────────────────

/**
 * Determine the KPI profile for a user based on their department's screen_key
 * in the workflow template.
 *
 * RESOLUTION ORDER:
 *   1. screen_key match (authoritative — works for repeated departments)
 *   2. Positional fallback (for templates without screen_keys seeded)
 *
 * Profiles:
 *   - intake: Steps with screen_key 'intake_form' or 'submission'
 *   - technical: Steps with screen_key 'document_review' or 'consolidation'
 *   - reviewer: Any parallel step
 *   - pricing: Steps with screen_key 'cost_entry' or 'quote_preparation'
 *   - approval: Steps with screen_key 'management_approval'
 *   - generic: Not found in template
 */
export async function getKpiProfile(db: D1Database, companyId: string, accessType: string, steps?: TemplateStep[]): Promise<KpiProfile> {
  const resolvedSteps = steps ?? await getTemplateSteps(db, companyId);
  if (resolvedSteps.length === 0) return 'generic';

  const normalized = accessType.toLowerCase().replace(/\s+/g, '_');
  let userStep = resolvedSteps.find(s =>
    s.department_name.toLowerCase().replace(/\s+/g, '_') === normalized ||
    s.department_id === accessType
  );

  // Reverse canonical match: input is a canonical code (e.g. 'customer_pricing')
  if (!userStep) {
    userStep = resolvedSteps.find(s => resolveCanonicalAccessType(s.department_name) === accessType);
  }

  if (!userStep) return 'generic';

  // Parallel = reviewer
  if (userStep.is_parallel === 1) return 'reviewer';

  // PRIORITY 1: Use screen_key for reliable profile determination.
  // This works correctly even when the same department appears multiple times
  // with different screen_keys (e.g., Commercial at cost_entry AND quote_preparation).
  if (userStep.screen_key && userStep.screen_key !== 'document_review') {
    const SCREEN_KEY_TO_KPI_PROFILE: Record<string, KpiProfile> = {
      intake_form: 'intake',
      submission: 'intake',
      consolidation: 'technical',
      cost_entry: 'pricing',
      quote_preparation: 'pricing',
      management_approval: 'approval',
    };
    const mapped = SCREEN_KEY_TO_KPI_PROFILE[userStep.screen_key];
    if (mapped) return mapped;
  }

  // PRIORITY 2: Canonical access_type awareness.
  // If the resolved canonical access_type for this step's department is a known
  // pricing role, return 'pricing' regardless of position. This catches templates
  // where a "Costing" or "Commercial" department sits at a non-standard position
  // (e.g., after Quality/Consolidation) and the screen_key wasn't migrated.
  const stepCanonical = resolveCanonicalAccessType(userStep.department_name);
  if (stepCanonical === 'customer_pricing') return 'pricing';

  // PRIORITY 3: Positional fallback (pre-migration templates without screen_keys).
  // Only reliable for simple templates where each department appears once.
  const sequential = resolvedSteps.filter(s => s.is_parallel === 0);
  const idx = sequential.findIndex(s => s.id === userStep!.id);

  if (idx === 0) return 'intake';
  if (idx === 1) return 'technical';
  if (idx === sequential.length - 1) return 'approval';

  // For pricing detection, use position relative to parallel group (more robust than length-2)
  const parallelSeqs = resolvedSteps.filter(s => s.is_parallel === 1).map(s => s.sequence);
  const maxParallelSeq = parallelSeqs.length > 0 ? Math.max(...parallelSeqs) : -1;
  if (maxParallelSeq > 0 && userStep!.sequence > maxParallelSeq && idx < sequential.length - 1) {
    // First sequential step after parallel group that isn't the last step = pricing
    const firstPostParallel = sequential.find(s => s.sequence > maxParallelSeq);
    if (firstPostParallel && firstPostParallel.id === userStep!.id) return 'pricing';
  }

  // Middle sequential steps between technical and pricing → technical
  return 'technical';
}

// ─── Validation ───────────────────────────────────────────────────────────────

/**
 * Validate that an access_type is valid for a company.
 * Checks system roles + departments table + template departments + canonical access_type codes.
 *
 * CANONICAL SOURCE: The `departments` table. Any active department's code or name
 * (normalized to access_type format) is valid for assignment.
 *
 * BACKWARD-COMPAT FALLBACK: Workflow template steps are checked as secondary source.
 */
export async function isValidAccessType(db: D1Database, companyId: string, accessType: string): Promise<boolean> {
  const SYSTEM_TYPES = ['admin', 'management', 'read_only'];
  if (SYSTEM_TYPES.includes(accessType)) return true;

  const normalized = accessType.toLowerCase().replace(/\s+/g, '_');

  // PRIMARY SOURCE: departments table
  try {
    const { results } = await db.prepare(
      `SELECT department_name, department_code FROM departments
       WHERE company_id = ? AND is_active = 1`
    ).bind(companyId).all<{ department_name: string; department_code: string }>();

    for (const d of results || []) {
      const deptCode = d.department_code.toLowerCase();
      const deptNameNorm = d.department_name.toLowerCase().replace(/\s+/g, '_');
      const canonical = resolveCanonicalAccessType(d.department_name);

      // Match: department_code (lowercase), department_name (normalized), or canonical code
      if (deptCode === normalized || deptNameNorm === normalized || canonical === accessType) {
        return true;
      }
    }
  } catch {
    // departments table unavailable — fall through to template
  }

  // SECONDARY SOURCE: workflow template steps (backward-compat fallback)
  const steps = await getTemplateSteps(db, companyId);

  // Direct match against template department names (converted to access_type format)
  const directMatch = steps.some(s =>
    s.department_name.toLowerCase().replace(/\s+/g, '_') === normalized ||
    s.department_id === accessType
  );
  if (directMatch) return true;

  // Also check if this is a canonical code that maps to a template department
  // (e.g. 'customer_pricing' is valid if 'Costing' department exists in the template)
  const canonicalCodes = steps.map(s => resolveCanonicalAccessType(s.department_name));
  return canonicalCodes.includes(accessType);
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
  // Also try without common suffixes like '_review' (added by toDepartmentSlug)
  const withoutReviewSuffix = normalized.replace(/_review$/, '');
  return steps.find(s =>
    s.department_name.toLowerCase().replace(/\s+/g, '_') === normalized ||
    s.department_name.toLowerCase().replace(/\s+/g, '_') === withoutReviewSuffix ||
    s.department_id === deptCode ||
    toAccessType(s.department_name) === normalized ||
    toAccessType(s.department_name) === withoutReviewSuffix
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
export async function buildOwnerMapFromTemplate(db: D1Database, companyId: string, steps?: TemplateStep[]): Promise<Record<string, string>> {
  const resolvedSteps = steps ?? await getTemplateSteps(db, companyId);
  if (resolvedSteps.length === 0) return {};

  const sequential = resolvedSteps.filter(s => s.is_parallel === 0);
  if (sequential.length === 0) return {};

  const parallelSeqs = resolvedSteps.filter(s => s.is_parallel === 1).map(s => s.sequence);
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
    tool_engineering: 'tool_eng',
    material: 'material',
    sourcing: 'sourcing',
  };
  const code = toAccessType(deptName);
  if (KNOWN_IDS[code]) return KNOWN_IDS[code];
  // Generic: underscore-separated (must be valid in JS identifiers for onclick handlers)
  return deptName.toLowerCase().replace(/\s+/g, '_');
}

/**
 * Build a DEPT_CODE_MAP (status → short dept code) from template.
 * Used by the reminder system to identify the department owning each stage.
 */
export async function buildDeptCodeMapFromTemplate(db: D1Database, companyId: string, steps?: TemplateStep[]): Promise<Record<string, string>> {
  const resolvedSteps = steps ?? await getTemplateSteps(db, companyId);
  if (resolvedSteps.length === 0) return {};

  const sequential = resolvedSteps.filter(s => s.is_parallel === 0);
  if (sequential.length === 0) return {};

  const parallelSeqs = resolvedSteps.filter(s => s.is_parallel === 1).map(s => s.sequence);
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

/**
 * Resolve a dynamic workflow status code (department slug) to its logical legacy equivalent.
 *
 * RESOLUTION ORDER (Phase 1 screen_key architecture):
 * 1. If rawStatus is already a recognized legacy status → return as-is
 * 2. If rfqId is provided → look up workflow_instances.current_step_id → use step's screen_key
 * 3. If screen_key found → map via SCREEN_KEY_TO_LEGACY_STATUS
 * 4. Fallback: match rawStatus against step department names (legacy behavior)
 *    - Parallel step → 'parallel_review'
 *    - Step has screen_key → use it
 *    - Canonical access_type mapping (deprecated fallback)
 *    - Positional inference (deprecated fallback)
 *
 * @param rfqId - Optional. When provided, enables precise step lookup via workflow_instances.
 * @returns The legacy status equivalent for UI section rendering.
 */
export async function resolveEffectiveStatus(db: D1Database, companyId: string, rawStatus: string, rfqId?: string): Promise<string> {
  // If it's already a recognized legacy status, return as-is
  const LEGACY_STATUSES = [
    'new', 'rfq_received', 'reviewing', 'rfq_preparation', 'parallel_review',
    'department_reviews', 'consolidation', 'development_consolidation',
    'costing', 'pricing_review', 'management_review', 'quote_ready',
    'quote_sent', 'quote_submitted', 'won', 'lost', 'cancelled', 'hold', 'completed'
  ];
  if (LEGACY_STATUSES.includes(rawStatus)) return rawStatus;

  // PRIORITY 1: Look up the actual current step from workflow_instances (most accurate)
  // This is the ONLY correct path for repeated departments.
  if (rfqId) {
    try {
      const instance = await db.prepare(
        `SELECT wi.current_step_id, wts.screen_key, wts.is_parallel
         FROM workflow_instances wi
         JOIN workflow_template_steps wts ON wi.current_step_id = wts.id
         WHERE wi.rfq_id = ? AND wi.company_id = ? AND wi.status = 'active'
         LIMIT 1`
      ).bind(rfqId, companyId).first<{ current_step_id: string; screen_key: string; is_parallel: number }>();

      if (instance) {
        // Parallel steps always map to 'parallel_review'
        if (instance.is_parallel === 1) return 'parallel_review';

        // Use screen_key → legacy status mapping
        const legacyStatus = SCREEN_KEY_TO_LEGACY_STATUS[instance.screen_key];
        if (legacyStatus) return legacyStatus;
      }
    } catch (e: any) {
      // Log the failure — this should NOT silently fall through without visibility
      console.error('[resolveEffectiveStatus] PRIORITY 1 failed', JSON.stringify({
        rfqId, companyId, rawStatus, error: e?.message || String(e)
      }));
      // Try a simpler fallback: get current_step_id and look up in template steps
      try {
        const wi = await db.prepare(
          `SELECT current_step_id FROM workflow_instances WHERE rfq_id = ? AND company_id = ? AND status = 'active' LIMIT 1`
        ).bind(rfqId, companyId).first<{ current_step_id: string }>();
        if (wi?.current_step_id) {
          const steps = await getTemplateSteps(db, companyId);
          const currentStep = steps.find(s => s.id === wi.current_step_id);
          if (currentStep) {
            if (currentStep.is_parallel === 1) return 'parallel_review';
            const legacyStatus = SCREEN_KEY_TO_LEGACY_STATUS[currentStep.screen_key];
            if (legacyStatus) return legacyStatus;
          }
        }
      } catch {
        // workflow_instances table truly doesn't exist — fall through to PRIORITY 2
      }
    }
  }

  // PRIORITY 2: Match rawStatus against template step department names (legacy fallback)
  // ⚠️ WARNING: This path CANNOT correctly resolve repeated departments.
  // When the same department appears multiple times, .find() returns the FIRST match.
  // This is acceptable ONLY for RFQs that don't have workflow_instances (pre-migration data).
  const steps = await getTemplateSteps(db, companyId);
  if (steps.length === 0) return rawStatus;

  const normalized = rawStatus.toLowerCase().replace(/[-\s]+/g, '_');

  // Check if this department appears multiple times — if so, prefer the LAST occurrence
  // (heuristic: if we got here, it's likely the RFQ already passed the first occurrence)
  const matchingSteps = steps.filter(s =>
    s.department_name.toLowerCase().replace(/\s+/g, '_') === normalized
  );

  let matchedStep = matchingSteps.length > 0 ? matchingSteps[matchingSteps.length - 1] : null;

  // If only one match, use it directly (no ambiguity)
  if (matchingSteps.length === 1) {
    matchedStep = matchingSteps[0];
  }

  if (!matchedStep) return rawStatus;

  // If it's a parallel step, it's in the parallel_review stage
  if (matchedStep.is_parallel === 1) return 'parallel_review';

  // Use screen_key if the step has one (post-migration 071)
  if (matchedStep.screen_key && matchedStep.screen_key !== 'document_review') {
    const legacyStatus = SCREEN_KEY_TO_LEGACY_STATUS[matchedStep.screen_key];
    if (legacyStatus) return legacyStatus;
  }

  // DEPRECATED FALLBACK: Canonical access_type mapping
  // Kept for backward compat until all templates have correct screen_keys seeded.
  const canonicalAccessType = resolveCanonicalAccessType(matchedStep.department_name);
  if (canonicalAccessType === 'customer_pricing') return 'costing';
  if (canonicalAccessType === 'management') return 'management_review';
  if (canonicalAccessType === 'business_development') return 'new';
  if (canonicalAccessType === 'product_development') return 'reviewing';

  // DEPRECATED FALLBACK: Positional inference
  const sequential = steps.filter(s => s.is_parallel === 0);
  const idx = sequential.findIndex(s => s.id === matchedStep!.id);

  if (idx === 0) return 'new';
  if (idx === 1) return 'reviewing';
  if (idx === sequential.length - 1) return 'management_review';
  if (idx === sequential.length - 2) return 'costing';

  // Middle sequential steps map to consolidation
  return 'consolidation';
}

/**
 * Resolve a user's access_type to its effective legacy equivalent for UI rendering.
 * When a user has access_type='commercial' (from a department named "Commercial"
 * with responsibility='pricing'), this maps it to 'customer_pricing' so the
 * pricing form UI conditions match.
 *
 * @returns The effective access_type for UI matching, or original if already recognized.
 */
export async function resolveEffectiveAccessType(db: D1Database, companyId: string, accessType: string, preloadedSteps?: { id: string; department_name: string; sequence: number; is_parallel: number; parallel_group: number | null; screen_key: string }[]): Promise<string> {
  // If it's already a recognized system access type, return as-is
  const SYSTEM_ACCESS_TYPES = [
    'admin', 'management', 'business_development', 'product_development',
    'manufacturing_engineering', 'tool_engineering', 'material', 'sourcing',
    'customer_pricing', 'read_only'
  ];
  if (SYSTEM_ACCESS_TYPES.includes(accessType)) return accessType;

  // PRIORITY 1: Check canonical access_type mapping.
  // If the access_type resolves to a known legacy role via CANONICAL_ACCESS_TYPE_MAP,
  // return that directly. This handles 'commercial' → 'customer_pricing' etc.
  const canonical = CANONICAL_ACCESS_TYPE_MAP[accessType.toLowerCase()];
  if (canonical && SYSTEM_ACCESS_TYPES.includes(canonical)) return canonical;

  // Dynamic: resolve from template position (use preloaded steps if available)
  const steps = preloadedSteps || await getTemplateSteps(db, companyId);
  if (steps.length === 0) return accessType;

  const normalized = accessType.toLowerCase().replace(/[-\s]+/g, '_');
  const matchedStep = steps.find(s =>
    s.department_name.toLowerCase().replace(/\s+/g, '_') === normalized
  );
  if (!matchedStep) return accessType;

  // If it's a parallel step, keep the original (used for department review sections)
  if (matchedStep.is_parallel === 1) return accessType;

  // Check canonical mapping for the matched step's department name
  const stepCanonical = resolveCanonicalAccessType(matchedStep.department_name);
  if (stepCanonical === 'customer_pricing') return 'customer_pricing';
  if (stepCanonical === 'management') return 'management';
  if (stepCanonical === 'business_development') return 'business_development';
  if (stepCanonical === 'product_development') return 'product_development';

  // PRIORITY 2: Positional fallback
  const sequential = steps.filter(s => s.is_parallel === 0);
  const idx = sequential.findIndex(s => s.id === matchedStep.id);

  if (idx === 0) return 'business_development';
  if (idx === 1) return 'product_development';
  if (idx === sequential.length - 1) return 'management';
  if (idx === sequential.length - 2) return 'customer_pricing';

  // Middle sequential steps map to product_development
  return 'product_development';
}

export { toAccessType, resolveCanonicalAccessType };
