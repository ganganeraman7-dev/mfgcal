globalThis.process ??= {};
globalThis.process.env ??= {};
//#region src/lib/departments.ts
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
* Self-healing department provisioning.
*
* Ensures the `departments` table exists and that the company has the standard
* department set. Idempotent: if any active departments already exist, it does
* nothing. This unblocks Project Team Mapping / workflow screens on workspaces
* whose departments were never seeded (no department-config UI exists yet).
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
	for (const d of DEFAULT_DEPARTMENTS) try {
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
