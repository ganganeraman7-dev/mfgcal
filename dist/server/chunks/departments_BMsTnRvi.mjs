globalThis.process ??= {};
globalThis.process.env ??= {};
import { b as useDynamicWorkflow, i as getActiveTemplate, u as getStepsByTemplateId } from "./template-service_DxDPreWZ.mjs";
//#region src/lib/departments.ts
/**
* Department Management Module (SaaS-Ready)
* CRUD for company-specific departments. No hardcoded department names.
* Each company configures their own review departments.
*
* Department seeding is template-aware:
* - Feature flag OFF → seeds from DEFAULT_DEPARTMENTS (legacy manufacturing set)
* - Feature flag ON  → seeds from the company's active workflow template
*/
/**
* Canonical default department set for a new/empty workspace.
* ADMIN is intentionally excluded — it is not a reviewing department and the
* Project Team Mapping screen filters it out anyway.
*/
var DEFAULT_DEPARTMENTS = [
	{
		code: "BD",
		name: "Business Development",
		sort: 1
	},
	{
		code: "PD",
		name: "Product Development",
		sort: 2
	},
	{
		code: "MFG_ENG",
		name: "Manufacturing Engineering",
		sort: 3
	},
	{
		code: "TOOL_ENG",
		name: "Tool Engineering",
		sort: 4
	},
	{
		code: "MATERIAL",
		name: "Material",
		sort: 5
	},
	{
		code: "SOURCING",
		name: "Sourcing",
		sort: 6
	},
	{
		code: "PRICING",
		name: "Customer Pricing",
		sort: 7
	},
	{
		code: "MGMT",
		name: "Management",
		sort: 8
	}
];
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
var KNOWN_CODE_MAP = {
	"business development": "BD",
	"product development": "PD",
	"manufacturing engineering": "MFG_ENG",
	"tool engineering": "TOOL_ENG",
	"material": "MATERIAL",
	"sourcing": "SOURCING",
	"customer pricing": "PRICING",
	"management": "MGMT"
};
function toDepartmentCode(deptName) {
	const normalized = deptName.trim().toLowerCase();
	if (KNOWN_CODE_MAP[normalized]) return KNOWN_CODE_MAP[normalized];
	return deptName.trim().toUpperCase().replace(/\s+/g, "_").replace(/[^A-Z0-9_]/g, "");
}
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
async function ensureDefaultDepartments(db, companyId) {
	if (!companyId) return 0;
	try {
		await db.prepare(`CREATE TABLE IF NOT EXISTS departments (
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
      )`).run();
	} catch {}
	let count = 0;
	try {
		count = (await db.prepare(`SELECT COUNT(*) as c FROM departments WHERE company_id = ? AND is_active = 1`).bind(companyId).first())?.c || 0;
	} catch {
		count = 0;
	}
	if (count > 0) return count;
	if (await useDynamicWorkflow(db, companyId)) return seedDepartmentsFromTemplate(db, companyId);
	return seedDepartmentsFromList(db, companyId, DEFAULT_DEPARTMENTS);
}
/**
* Seed departments from the company's active workflow template.
* Each template step becomes a department row.
* Falls back to DEFAULT_DEPARTMENTS if no active template exists.
*/
async function seedDepartmentsFromTemplate(db, companyId) {
	const template = await getActiveTemplate(db, companyId);
	if (!template) return seedDepartmentsFromList(db, companyId, DEFAULT_DEPARTMENTS);
	const steps = await getStepsByTemplateId(db, template.id);
	if (steps.length === 0) return seedDepartmentsFromList(db, companyId, DEFAULT_DEPARTMENTS);
	const seen = /* @__PURE__ */ new Set();
	const departments = [];
	for (const step of steps) {
		const code = toDepartmentCode(step.department_name);
		if (seen.has(code)) continue;
		seen.add(code);
		departments.push({
			code,
			name: step.department_name,
			sort: step.sequence
		});
	}
	return seedDepartmentsFromList(db, companyId, departments);
}
/**
* Insert department rows from a list. Idempotent via UNIQUE(company_id, department_code).
* Used by both the legacy and template-driven paths.
*/
async function seedDepartmentsFromList(db, companyId, departments) {
	for (const d of departments) try {
		await db.prepare(`INSERT OR IGNORE INTO departments (id, company_id, department_code, department_name, default_sla_days, is_active, sort_order) VALUES (?, ?, ?, ?, 5, 1, ?)`).bind(crypto.randomUUID(), companyId, d.code, d.name, d.sort).run();
	} catch {
		try {
			await db.prepare(`INSERT OR IGNORE INTO departments (id, company_id, department_code, department_name, is_active) VALUES (?, ?, ?, ?, 1)`).bind(crypto.randomUUID(), companyId, d.code, d.name).run();
		} catch {}
	}
	try {
		return (await db.prepare(`SELECT COUNT(*) as c FROM departments WHERE company_id = ? AND is_active = 1`).bind(companyId).first())?.c || 0;
	} catch {
		return 0;
	}
}
//#endregion
export { ensureDefaultDepartments as t };
