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
