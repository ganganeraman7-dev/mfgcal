/**
 * Department Management Module (SaaS-Ready)
 * CRUD for company-specific departments. No hardcoded department names.
 * Each company configures their own review departments.
 */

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

/**
 * Self-healing department provisioning.
 *
 * Ensures the `departments` table exists and that the company has the standard
 * department set. Idempotent: if any active departments already exist, it does
 * nothing. This unblocks Project Team Mapping / workflow screens on workspaces
 * whose departments were never seeded (no department-config UI exists yet).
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

  // 3. Seed the standard set (idempotent via UNIQUE(company_id, department_code)).
  for (const d of DEFAULT_DEPARTMENTS) {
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
