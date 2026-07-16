/**
 * Department Management Module (SaaS-Ready)
 * CRUD for company-specific departments. No hardcoded department names.
 * Each company configures their own review departments.
 *
 * Department seeding is template-aware:
 * - Feature flag OFF → seeds from DEFAULT_DEPARTMENTS (legacy manufacturing set)
 * - Feature flag ON  → seeds from the company's active workflow template
 */

import { useDynamicWorkflow, getActiveTemplate, getStepsByTemplateId } from './workflow/template-service';
import type { TemplateStep } from './workflow/template-service';

function id() { return crypto.randomUUID(); }
function now() { return new Date().toISOString().replace('T', ' ').slice(0, 19); }

export interface Department {
  id: string;
  company_id: string;
  department_code: string;
  department_name: string;
  manager_id: string | null;
  default_sla_days: number;
  is_active: number;
  sort_order: number;
  created_at: string;
}

export interface CreateDepartmentInput {
  department_code: string;
  department_name: string;
  manager_id?: string;
  default_sla_days?: number;
  sort_order?: number;
}

export interface UpdateDepartmentInput {
  department_name?: string;
  manager_id?: string | null;
  default_sla_days?: number;
  sort_order?: number;
}

/** List all active departments for a company */
export async function listDepartments(db: D1Database, companyId: string): Promise<Department[]> {
  const { results } = await db.prepare(
    `SELECT * FROM departments WHERE company_id = ? AND is_active = 1 ORDER BY sort_order, department_name`
  ).bind(companyId).all<Department>();
  return results || [];
}

/**
 * Canonical default department set for a new/empty workspace.
 * ADMIN is intentionally excluded — it is not a reviewing department and the
 * Project Team Mapping screen filters it out anyway.
 */
export const DEFAULT_DEPARTMENTS: { code: string; name: string; sort: number }[] = [
  { code: 'BD', name: 'Business Development', sort: 1 },
  { code: 'PD', name: 'Product Development', sort: 2 },
  { code: 'MFG_ENG', name: 'Manufacturing Engineering', sort: 3 },
  { code: 'TOOL_ENG', name: 'Tool Engineering', sort: 4 },
  { code: 'MATERIAL', name: 'Material', sort: 5 },
  { code: 'SOURCING', name: 'Sourcing', sort: 6 },
  { code: 'PRICING', name: 'Customer Pricing', sort: 7 },
  { code: 'MGMT', name: 'Management', sort: 8 },
];

// ─── Department Code Generation ───────────────────────────────────────────────

/**
 * Convert a department display name to a short uppercase department_code.
 *
 * Strategy:
 * 1. Check KNOWN_CODE_MAP for legacy codes (backward compat with existing data).
 * 2. Otherwise generate: uppercase, spaces→underscores, remove non-alphanumeric.
 *
 * Examples:
 *   "Manufacturing Engineering" → "MFG_ENG" (legacy map)
 *   "Compound Development"      → "COMPOUND_DEVELOPMENT" (generated)
 *   "Quality"                   → "QUALITY" (generated)
 */
const KNOWN_CODE_MAP: Record<string, string> = {
  'business development': 'BD',
  'product development': 'PD',
  'manufacturing engineering': 'MFG_ENG',
  'tool engineering': 'TOOL_ENG',
  'material': 'MATERIAL',
  'sourcing': 'SOURCING',
  'customer pricing': 'PRICING',
  'management': 'MGMT',
};

export function toDepartmentCode(deptName: string): string {
  const normalized = deptName.trim().toLowerCase();
  if (KNOWN_CODE_MAP[normalized]) return KNOWN_CODE_MAP[normalized];
  // Generate: uppercase, collapse whitespace, replace spaces with underscore
  return deptName.trim().toUpperCase().replace(/\s+/g, '_').replace(/[^A-Z0-9_]/g, '');
}

// ─── Department Seeding ───────────────────────────────────────────────────────

/**
 * Self-healing department provisioning (template-aware).
 *
 * Ensures the `departments` table exists and that the company has the required
 * department set. Idempotent: if any active departments already exist, it does
 * nothing — existing companies are never modified.
 *
 * Behavior depends on the `use_dynamic_workflow` feature flag:
 * - Flag OFF (default): Seeds from DEFAULT_DEPARTMENTS (legacy manufacturing set).
 * - Flag ON: Seeds from the company's active workflow template.
 *
 * Returns the active department count after the operation.
 */
export async function ensureDefaultDepartments(db: D1Database, companyId: string): Promise<number> {
  if (!companyId) return 0;

  // 1. Make sure the table exists (handles DBs where migration 045 never ran).
  try {
    await db.prepare(
      `CREATE TABLE IF NOT EXISTS departments (
        id TEXT PRIMARY KEY,
        company_id TEXT NOT NULL,
        department_code TEXT NOT NULL,
        department_name TEXT NOT NULL,
        manager_id TEXT,
        default_sla_days INTEGER NOT NULL DEFAULT 5,
        is_active INTEGER NOT NULL DEFAULT 1,
        sort_order INTEGER NOT NULL DEFAULT 99,
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        UNIQUE(company_id, department_code)
      )`
    ).run();
  } catch { /* table may already exist with a different but compatible shape */ }

  // 2. Already populated? Leave custom configurations untouched.
  let count = 0;
  try {
    const r = await db.prepare(`SELECT COUNT(*) as c FROM departments WHERE company_id = ? AND is_active = 1`).bind(companyId).first<{ c: number }>();
    count = r?.c || 0;
  } catch { count = 0; }
  if (count > 0) return count;

  // 3. Determine department source: template (dynamic) or hardcoded (legacy).
  const dynamic = await useDynamicWorkflow(db, companyId);

  if (dynamic) {
    return seedDepartmentsFromTemplate(db, companyId);
  }

  // Legacy path: seed from DEFAULT_DEPARTMENTS
  return seedDepartmentsFromList(db, companyId, DEFAULT_DEPARTMENTS);
}

/**
 * Seed departments from the company's active workflow template.
 * Each template step becomes a department row.
 * Falls back to DEFAULT_DEPARTMENTS if no active template exists.
 */
async function seedDepartmentsFromTemplate(db: D1Database, companyId: string): Promise<number> {
  const template = await getActiveTemplate(db, companyId);

  if (!template) {
    // No template configured yet — fall back to legacy set so the company isn't empty
    return seedDepartmentsFromList(db, companyId, DEFAULT_DEPARTMENTS);
  }

  const steps = await getStepsByTemplateId(db, template.id);

  if (steps.length === 0) {
    // Template exists but has no steps — fall back to legacy set
    return seedDepartmentsFromList(db, companyId, DEFAULT_DEPARTMENTS);
  }

  // Deduplicate steps by department_name (parallel steps may share names)
  const seen = new Set<string>();
  const departments: { code: string; name: string; sort: number }[] = [];

  for (const step of steps) {
    const code = toDepartmentCode(step.department_name);
    if (seen.has(code)) continue;
    seen.add(code);
    departments.push({
      code,
      name: step.department_name,
      sort: step.sequence,
    });
  }

  return seedDepartmentsFromList(db, companyId, departments);
}

/**
 * Insert department rows from a list. Idempotent via UNIQUE(company_id, department_code).
 * Used by both the legacy and template-driven paths.
 */
async function seedDepartmentsFromList(
  db: D1Database,
  companyId: string,
  departments: { code: string; name: string; sort: number }[]
): Promise<number> {
  for (const d of departments) {
    try {
      await db.prepare(
        `INSERT OR IGNORE INTO departments (id, company_id, department_code, department_name, default_sla_days, is_active, sort_order) VALUES (?, ?, ?, ?, 5, 1, ?)`
      ).bind(crypto.randomUUID(), companyId, d.code, d.name, d.sort).run();
    } catch {
      // Minimal fallback if optional columns (sort_order/default_sla_days) are absent.
      try {
        await db.prepare(
          `INSERT OR IGNORE INTO departments (id, company_id, department_code, department_name, is_active) VALUES (?, ?, ?, ?, 1)`
        ).bind(crypto.randomUUID(), companyId, d.code, d.name).run();
      } catch { /* give up on this row */ }
    }
  }

  try {
    const r = await db.prepare(`SELECT COUNT(*) as c FROM departments WHERE company_id = ? AND is_active = 1`).bind(companyId).first<{ c: number }>();
    return r?.c || 0;
  } catch { return 0; }
}

/** List all departments including archived */
export async function listAllDepartments(db: D1Database, companyId: string): Promise<Department[]> {
  const { results } = await db.prepare(
    `SELECT * FROM departments WHERE company_id = ? ORDER BY sort_order, department_name`
  ).bind(companyId).all<Department>();
  return results || [];
}

/** Get single department */
export async function getDepartment(db: D1Database, deptId: string, companyId: string): Promise<Department | null> {
  return db.prepare(`SELECT * FROM departments WHERE id = ? AND company_id = ?`).bind(deptId, companyId).first<Department>();
}

/** Create a new department */
export async function createDepartment(db: D1Database, companyId: string, input: CreateDepartmentInput): Promise<{ success: boolean; department?: Department; error?: string }> {
  const code = input.department_code.toUpperCase().replace(/\s+/g, '_');

  // Check uniqueness
  const existing = await db.prepare(
    `SELECT id FROM departments WHERE company_id = ? AND department_code = ?`
  ).bind(companyId, code).first();
  if (existing) return { success: false, error: `Department code "${code}" already exists.` };

  const dept: Department = {
    id: id(),
    company_id: companyId,
    department_code: code,
    department_name: input.department_name.trim(),
    manager_id: input.manager_id || null,
    default_sla_days: input.default_sla_days || 5,
    is_active: 1,
    sort_order: input.sort_order || 99,
    created_at: now(),
  };

  await db.prepare(
    `INSERT INTO departments (id, company_id, department_code, department_name, manager_id, default_sla_days, is_active, sort_order, created_at) VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?)`
  ).bind(dept.id, dept.company_id, dept.department_code, dept.department_name, dept.manager_id, dept.default_sla_days, dept.sort_order, dept.created_at).run();

  return { success: true, department: dept };
}

/** Update a department */
export async function updateDepartment(db: D1Database, deptId: string, companyId: string, input: UpdateDepartmentInput): Promise<{ success: boolean; error?: string }> {
  const existing = await getDepartment(db, deptId, companyId);
  if (!existing) return { success: false, error: 'Department not found.' };

  const sets: string[] = [];
  const vals: any[] = [];

  if (input.department_name !== undefined) { sets.push('department_name = ?'); vals.push(input.department_name.trim()); }
  if (input.manager_id !== undefined) { sets.push('manager_id = ?'); vals.push(input.manager_id); }
  if (input.default_sla_days !== undefined) { sets.push('default_sla_days = ?'); vals.push(input.default_sla_days); }
  if (input.sort_order !== undefined) { sets.push('sort_order = ?'); vals.push(input.sort_order); }

  if (sets.length === 0) return { success: true };

  await db.prepare(`UPDATE departments SET ${sets.join(', ')} WHERE id = ? AND company_id = ?`).bind(...vals, deptId, companyId).run();
  return { success: true };
}

/** Archive (soft-delete) a department */
export async function archiveDepartment(db: D1Database, deptId: string, companyId: string): Promise<{ success: boolean; error?: string }> {
  const existing = await getDepartment(db, deptId, companyId);
  if (!existing) return { success: false, error: 'Department not found.' };

  // Check no active tasks
  const activeTasks = await db.prepare(
    `SELECT COUNT(*) as cnt FROM rfq_department_tasks WHERE department_id = ? AND company_id = ? AND status NOT IN ('completed', 'rejected')`
  ).bind(deptId, companyId).first<{ cnt: number }>();
  if (activeTasks && activeTasks.cnt > 0) {
    return { success: false, error: `Cannot archive: ${activeTasks.cnt} active task(s) assigned to this department.` };
  }

  await db.prepare(`UPDATE departments SET is_active = 0 WHERE id = ? AND company_id = ?`).bind(deptId, companyId).run();
  return { success: true };
}

/** Restore an archived department */
export async function restoreDepartment(db: D1Database, deptId: string, companyId: string): Promise<{ success: boolean; error?: string }> {
  await db.prepare(`UPDATE departments SET is_active = 1 WHERE id = ? AND company_id = ?`).bind(deptId, companyId).run();
  return { success: true };
}

/** Get department users */
export async function getDepartmentUsers(db: D1Database, deptId: string, companyId: string): Promise<{ id: string; name: string; email: string }[]> {
  const { results } = await db.prepare(
    `SELECT id, name, email FROM users WHERE department_id = ? AND company_id = ? AND is_active = 1 ORDER BY name`
  ).bind(deptId, companyId).all<{ id: string; name: string; email: string }>();
  return results || [];
}
