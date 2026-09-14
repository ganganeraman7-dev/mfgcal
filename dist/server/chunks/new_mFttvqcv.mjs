globalThis.process ??= {};
globalThis.process.env ??= {};
import { n as __exportAll } from "./rolldown-runtime_Upwk45wU.mjs";
import { S as unescapeHTML, _ as addAttribute, a as Fragment, d as renderTemplate, h as maybeRenderHead, i as renderComponent, w as createAstro } from "./server_fpG5QRiL.mjs";
import { t as createComponent } from "./compiler_CVfhnrbZ.mjs";
import { t as renderScript } from "./script_DzCPLj4K.mjs";
import { _ as toAccessType, i as getActiveTemplate, p as resolveCanonicalAccessType, u as getStepsByTemplateId } from "./template-service_BnaU4rYa.mjs";
import { t as $$WorkspaceLayout } from "./WorkspaceLayout_vltqn-pJ.mjs";
import { i as assignProjectDriver, n as DriverValidationError } from "./project-driver-service_BA0nMf-S.mjs";
import { env } from "cloudflare:workers";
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
	return seedDepartmentsFromTemplate(db, companyId);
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
//#region src/pages/workspace/projects/new.astro
var new_exports = /* @__PURE__ */ __exportAll({
	default: () => $$New,
	file: () => $$file,
	prerender: () => false,
	url: () => $$url
});
createAstro("https://mfgcal.com");
var $$New = createComponent(async ($$result, $$props, $$slots) => {
	const Astro = $$result.createAstro($$props, $$slots);
	Astro.self = $$New;
	const user = Astro.locals.user;
	const can = Astro.locals.can;
	if (!can("projects", "create")) return Astro.redirect("/workspace/403/");
	const db = env.DB;
	let error = "";
	if (!db) error = "Database connection unavailable";
	let calendars = [];
	try {
		calendars = (await db.prepare("SELECT id, calendar_code, calendar_name, is_default FROM calendar_master WHERE company_id = ? AND is_active = 1 ORDER BY is_default DESC, calendar_name").bind(user.company_id).all()).results || [];
	} catch {}
	let customers = [];
	try {
		customers = (await db.prepare("SELECT id, company_name FROM customers WHERE company_id = ? AND health_status = 'active' ORDER BY company_name").bind(user.company_id).all()).results || [];
	} catch {
		try {
			customers = (await db.prepare("SELECT id, company_name FROM customers WHERE company_id = ? ORDER BY company_name").bind(user.company_id).all()).results || [];
		} catch {}
	}
	let templates = [];
	try {
		templates = (await db.prepare("SELECT id, template_name, description FROM project_templates WHERE company_id = ? AND is_active = 1 ORDER BY template_name").bind(user.company_id).all()).results || [];
	} catch {}
	let leadRoles = [];
	let leadPeople = [];
	try {
		leadRoles = (await db.prepare("SELECT id, name FROM company_roles WHERE company_id = ? AND is_active = 1 ORDER BY name").bind(user.company_id).all()).results || [];
	} catch {}
	try {
		leadPeople = (await db.prepare(`SELECT ur.role_id AS role_id, u.id AS user_id, u.name AS user_name
       FROM user_roles ur
       JOIN users u ON u.id = ur.user_id AND u.company_id = ur.company_id
       JOIN company_roles cr ON cr.id = ur.role_id AND cr.company_id = ur.company_id
      WHERE ur.company_id = ?
        AND cr.is_active = 1
        AND (u.status IS NULL OR u.status = 'active')
      ORDER BY u.name`).bind(user.company_id).all()).results || [];
	} catch {}
	let departments = [];
	let users = [];
	try {
		await ensureDefaultDepartments(db, user.company_id);
	} catch {}
	try {
		departments = (await db.prepare("SELECT id, department_name, department_code FROM departments WHERE company_id = ? AND is_active = 1 AND department_code NOT IN ('ADMIN') ORDER BY sort_order, department_name").bind(user.company_id).all()).results || [];
	} catch {}
	const deptRoleNames = {};
	try {
		const dr = await db.prepare(`SELECT department_id, name
       FROM company_roles
      WHERE company_id = ? AND is_active = 1 AND department_id IS NOT NULL
      ORDER BY name`).bind(user.company_id).all();
		for (const row of dr.results || []) {
			const did = String(row.department_id);
			(deptRoleNames[did] ||= []).push(String(row.name));
		}
	} catch {}
	function rolesForDepartment(dept) {
		const names = deptRoleNames[String(dept.id)] || [];
		return names.length ? names.join(", ") : "—";
	}
	try {
		users = (await db.prepare("SELECT id, name, email, department, access_type FROM users WHERE company_id = ? AND (status IS NULL OR status != 'disabled') ORDER BY name").bind(user.company_id).all()).results || [];
	} catch {
		try {
			users = (await db.prepare("SELECT u.id, u.name, u.email, d.department_name as department, u.access_type FROM users u LEFT JOIN departments d ON u.department_id = d.id WHERE u.company_id = ? AND u.is_active = 1 ORDER BY u.name").bind(user.company_id).all()).results || [];
		} catch {}
	}
	function deptToAccessType(dept) {
		return resolveCanonicalAccessType(dept.department_name);
	}
	function usersForDepartment(dept) {
		const accessType = deptToAccessType(dept);
		if (!accessType) return [];
		return users.filter((u) => {
			if (u.access_type === accessType) return true;
			const rawDerived = toAccessType(dept.department_name);
			if (rawDerived !== accessType && u.access_type === rawDerived) return true;
			return false;
		});
	}
	async function getNextProjectNumber() {
		const year = (/* @__PURE__ */ new Date()).getFullYear();
		try {
			const existing = await db.prepare("SELECT id, last_number FROM project_number_sequences WHERE company_id = ? AND year = ?").bind(user.company_id, year).first();
			let nextNumber;
			if (existing) {
				nextNumber = existing.last_number + 1;
				await db.prepare("UPDATE project_number_sequences SET last_number = ?, updated_at = datetime('now') WHERE id = ?").bind(nextNumber, existing.id).run();
			} else {
				nextNumber = 1;
				await db.prepare("INSERT INTO project_number_sequences (id, company_id, year, last_number, updated_at) VALUES (?, ?, ?, ?, datetime('now'))").bind(crypto.randomUUID(), user.company_id, year, nextNumber).run();
			}
			return `PRJ-${year}-${String(nextNumber).padStart(5, "0")}`;
		} catch {
			return `PRJ-${year}-${String(Date.now()).slice(-5)}`;
		}
	}
	if (Astro.request.method === "POST") {
		const form = await Astro.request.formData();
		const project_name = form.get("project_name")?.toString().trim() || "";
		const description = form.get("description")?.toString().trim() || "";
		const customer_id = form.get("customer_id")?.toString() || "";
		const calendar_id = form.get("calendar_id")?.toString() || "";
		const status = form.get("status")?.toString() || "planning";
		const source_template_id = form.get("source_template_id")?.toString() || null;
		const planned_start_date = form.get("planned_start_date")?.toString().trim() || null;
		const lead_role_id = form.get("project_lead_role_id")?.toString().trim() || "";
		const lead_user_id = form.get("project_lead_user_id")?.toString().trim() || "";
		if (!project_name) error = "Project name is required.";
		else if (!customer_id) error = "Customer is required. Every project must be associated with a customer.";
		else if (!calendar_id) error = "A working calendar must be selected.";
		else {
			const id = crypto.randomUUID();
			const project_number = await getNextProjectNumber();
			try {
				await db.prepare(`INSERT INTO projects (id, company_id, project_number, project_name, description, customer_id, source_template_id, calendar_id, status, planned_start_date, created_by, updated_by)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).bind(id, user.company_id, project_number, project_name, description || null, customer_id, source_template_id, calendar_id, status, planned_start_date || null, user.id, user.id).run();
				await db.prepare("INSERT INTO activity (id, user_id, type, entity_type, entity_id, description) VALUES (?, ?, 'created', 'project', ?, ?)").bind(crypto.randomUUID(), user.id, id, `Created project "${project_name}" (${project_number})`).run();
				let teamSaved = false;
				for (const dept of departments) {
					const primaryId = form.get(`primary_${dept.id}`)?.toString();
					const backupId = form.get(`backup_${dept.id}`)?.toString() || null;
					if (primaryId) {
						await db.prepare("INSERT INTO project_team_mappings (id, company_id, project_id, department_id, primary_owner_id, backup_owner_id, updated_at) VALUES (?, ?, ?, ?, ?, ?, datetime('now'))").bind(crypto.randomUUID(), user.company_id, id, dept.id, primaryId, backupId || null).run();
						teamSaved = true;
					}
				}
				if (teamSaved) await db.prepare("INSERT INTO activity (id, user_id, type, entity_type, entity_id, description) VALUES (?, ?, 'team_updated', 'project', ?, ?)").bind(crypto.randomUUID(), user.id, id, `Configured team for "${project_name}"`).run();
				if (lead_role_id && lead_user_id) try {
					await assignProjectDriver(db, user.company_id, id, {
						roleId: lead_role_id,
						userId: lead_user_id,
						performedBy: user.id,
						reason: "Set as Project Lead during project creation"
					});
				} catch (e) {
					if (!(e instanceof DriverValidationError)) throw e;
					console.warn("[Project New] Project Lead not captured", JSON.stringify({
						projectId: id,
						code: e.code
					}));
				}
				return Astro.redirect(`/workspace/projects/${id}`);
			} catch (e) {
				error = `Failed to create project: ${e.message || "Unknown error"}`;
			}
		}
	}
	calendars.find((c) => c.is_default);
	return renderTemplate`${renderComponent($$result, "WorkspaceLayout", $$WorkspaceLayout, {
		"title": "New Project",
		"user": user
	}, { "default": ($$result) => renderTemplate`${maybeRenderHead($$result)}<div class="max-w-3xl"><div class="mb-6"><a href="/workspace/projects/" class="text-sm text-text-muted hover:text-primary transition-colors">← Back to Projects</a><h1 class="heading-1-workspace mt-2">New Project</h1><p class="text-sm text-text-muted mt-1">Create a new project and configure the team responsible for department ownership.</p></div>${error && renderTemplate`<div class="mb-4 p-3 bg-danger/10 border border-danger/30 rounded-lg text-sm text-danger">${error}</div>`}${calendars.length === 0 && renderTemplate`<div class="mb-4 p-4 bg-warning/10 border border-warning/30 rounded-lg"><p class="text-sm text-warning font-medium">No calendars configured</p><p class="text-xs text-text-muted mt-1">A working calendar is required to create projects. Please configure one in <a href="/workspace/settings/" class="text-primary hover:underline">Settings</a> first.</p></div>`}<form method="POST" class="space-y-6"><div class="flex items-center gap-3"><div class="flex items-center gap-2" id="step-indicator-1"><span class="w-7 h-7 flex items-center justify-center rounded-full bg-primary text-white text-xs font-bold">1</span><span class="text-sm font-medium text-text">Project Information</span></div><div class="w-8 h-px bg-border"></div><div class="flex items-center gap-2" id="step-indicator-2"><span class="w-7 h-7 flex items-center justify-center rounded-full bg-surface-elevated border border-border text-text-muted text-xs font-bold" id="step-2-badge">2</span><span class="text-sm font-medium text-text-muted" id="step-2-label">Project Team</span></div></div><div id="step-1" class="bg-surface-card border border-border rounded-xl p-6 space-y-4"><h2 class="text-sm font-semibold mb-2">Step 1: Project Information</h2><div><label for="customer_id" class="block text-sm font-medium mb-1.5">Customer *</label><select id="customer_id" name="customer_id" required class="w-full px-3 py-2.5 bg-surface-elevated border border-border rounded-lg text-sm focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary transition-colors">${customers.length === 0 ? renderTemplate`<option value="">No customers available</option>` : renderTemplate`${renderComponent($$result, "Fragment", Fragment, {}, { "default": ($$result) => renderTemplate`<option value="">Select customer</option>${customers.map((c) => renderTemplate`<option${addAttribute(c.id, "value")}>${c.company_name}</option>`)}` })}`}</select><p class="text-xs text-text-muted mt-1">Every project must be associated with a customer. <a href="/workspace/customers/" class="text-primary hover:underline">Manage Customers</a></p></div><div><label for="project_name" class="block text-sm font-medium mb-1.5">Project Name *</label><input type="text" id="project_name" name="project_name" required class="w-full px-3 py-2.5 bg-surface-elevated border border-border rounded-lg text-sm focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary transition-colors" placeholder="e.g., Brake Housing Assembly"></div><div><label for="calendar_id" class="block text-sm font-medium mb-1.5">Working Calendar *</label><select id="calendar_id" name="calendar_id" required class="w-full px-3 py-2.5 bg-surface-elevated border border-border rounded-lg text-sm focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary transition-colors">${calendars.length === 0 ? renderTemplate`<option value="">No calendars available</option>` : renderTemplate`${renderComponent($$result, "Fragment", Fragment, {}, { "default": ($$result) => renderTemplate`<option value="">Select calendar</option>${calendars.map((c) => renderTemplate`<option${addAttribute(c.id, "value")}${addAttribute(c.is_default === 1, "selected")}>${c.calendar_name}${c.is_default ? " (Default)" : ""}</option>`)}` })}`}</select><p class="text-xs text-text-muted mt-1">Determines working days for scheduling tasks.</p></div><div><label for="planned_start_date" class="block text-sm font-medium mb-1.5">Planned Start Date</label><input type="date" id="planned_start_date" name="planned_start_date" class="w-full px-3 py-2.5 bg-surface-elevated border border-border rounded-lg text-sm focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary transition-colors"><p class="text-xs text-text-muted mt-1">Optional. Required for automatic schedule calculation.</p></div>${templates.length > 0 && renderTemplate`<div><label for="source_template_id" class="block text-sm font-medium mb-1.5">Project Template</label><select id="source_template_id" name="source_template_id" class="w-full px-3 py-2.5 bg-surface-elevated border border-border rounded-lg text-sm focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary transition-colors"><option value="">No template (blank project)</option>${templates.map((t) => renderTemplate`<option${addAttribute(t.id, "value")}>${t.template_name}</option>`)}</select><p class="text-xs text-text-muted mt-1">Optional. You can leave this blank and choose the template later when you Start Project Execution (after the RFQ is Won). If set, it pre-fills tasks and milestones.</p></div>`}<div><label for="description" class="block text-sm font-medium mb-1.5">Description</label><textarea id="description" name="description" rows="3" class="w-full px-3 py-2.5 bg-surface-elevated border border-border rounded-lg text-sm focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary transition-colors resize-none" placeholder="Project details..."></textarea></div><div><label for="status" class="block text-sm font-medium mb-1.5">Status</label><select id="status" name="status" class="w-full px-3 py-2.5 bg-surface-elevated border border-border rounded-lg text-sm focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary transition-colors" disabled><option value="planning" selected>Planning</option></select><input type="hidden" name="status" value="planning"><p class="text-xs text-text-muted mt-1">New projects start in Planning. Execution begins after an RFQ is Won.</p></div><div class="flex gap-3 pt-2"><button type="button" id="next-step-btn" class="px-5 py-2.5 bg-primary hover:bg-primary-hover text-white rounded-lg text-sm font-medium transition-colors">Next: Configure Team →</button><a href="/workspace/projects/" class="px-5 py-2.5 border border-border rounded-lg text-sm hover:bg-surface-elevated transition-colors">Cancel</a></div></div><div id="step-2" class="bg-surface-card border border-border rounded-xl p-6 hidden"><h2 class="text-sm font-semibold mb-2">Step 2: Project Team</h2><p class="text-xs text-text-muted mb-4">Each row is a department workstream. The <span class="font-medium">Role</span> shows the configured company role responsible for that workstream; assign a Primary Owner (mandatory) and optional Backup Owner. This team is auto-loaded when creating RFQs for this project, and is separate from the Project Lead above.</p><div class="mb-5 rounded-lg border border-dashed border-border bg-surface-elevated/40 p-4"><div class="flex items-center gap-2"><span class="font-medium text-sm">Project Lead</span><span class="text-[11px] font-medium px-2 py-0.5 rounded-full bg-surface-muted text-text-muted border border-border">Optional</span></div><p class="text-xs text-text-muted mt-1">The single person accountable for driving this project end-to-end. You can set it now or confirm it later when you Start Project Execution. This is separate from department owners below.</p><div class="grid sm:grid-cols-2 gap-4 mt-3"><div><label for="project_lead_role_id" class="block text-sm font-medium mb-1.5">Role</label><select id="project_lead_role_id" name="project_lead_role_id" class="w-full px-3 py-2.5 bg-surface-elevated border border-border rounded-lg text-sm focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary transition-colors"><option value="">Not Assigned</option>${leadRoles.map((r) => renderTemplate`<option${addAttribute(r.id, "value")}>${r.name}</option>`)}</select></div><div><label for="project_lead_user_id" class="block text-sm font-medium mb-1.5">Person</label><select id="project_lead_user_id" name="project_lead_user_id" disabled class="w-full px-3 py-2.5 bg-surface-elevated border border-border rounded-lg text-sm focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary transition-colors disabled:opacity-60 disabled:cursor-not-allowed"><option value="">Not Assigned</option>${leadPeople.map((p) => renderTemplate`<option${addAttribute(p.user_id, "value")}${addAttribute(p.role_id, "data-role-id")}>${p.user_name}</option>`)}</select><p id="project-lead-person-hint" class="text-xs text-text-muted mt-1">Filtered by the selected role. Select a role first.</p></div></div><script type="application/json" id="project-lead-people">${unescapeHTML(JSON.stringify(leadPeople))}<\/script></div><div class="overflow-x-auto"><table class="w-full text-sm"><thead><tr class="border-b border-border"><th class="text-left py-2 pr-3 text-xs font-medium text-text-muted w-[160px]">Department</th><th class="text-left py-2 pr-3 text-xs font-medium text-text-muted w-[150px]">Role</th><th class="text-left py-2 pr-3 text-xs font-medium text-text-muted">Primary Owner *</th><th class="text-left py-2 text-xs font-medium text-text-muted">Backup Owner</th></tr></thead><tbody>${departments.map((dept) => {
		const deptUsers = usersForDepartment(dept);
		return renderTemplate`<tr class="border-b border-border/50"><td class="py-2.5 pr-3 font-medium text-sm">${dept.department_name}</td><td class="py-2.5 pr-3 text-sm text-text-muted">${rolesForDepartment(dept)}</td><td class="py-2.5 pr-3"><select${addAttribute(`primary_${dept.id}`, "name")} class="team-primary w-full min-w-[180px] px-2 py-1.5 bg-surface-elevated border border-border rounded-lg text-sm focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary"><option value="">— Select —</option>${deptUsers.map((u) => renderTemplate`<option${addAttribute(u.id, "value")}>${u.name}${u.email ? ` · ${u.email}` : ""}</option>`)}</select>${deptUsers.length === 0 && renderTemplate`<p class="text-xs text-text-muted mt-1">No users in ${dept.department_name}. Add via Settings → Team.</p>`}</td><td class="py-2.5"><select${addAttribute(`backup_${dept.id}`, "name")} class="w-full min-w-[180px] px-2 py-1.5 bg-surface-elevated border border-border rounded-lg text-sm focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary"><option value="">— None —</option>${deptUsers.map((u) => renderTemplate`<option${addAttribute(u.id, "value")}>${u.name}${u.email ? ` · ${u.email}` : ""}</option>`)}</select></td></tr>`;
	})}</tbody></table></div><div id="team-validation-msg" class="hidden mt-3 p-3 bg-warning/10 border border-warning/30 rounded-lg text-xs text-warning">Please assign a Primary Owner for every department before completing project setup.</div><div class="flex gap-3 pt-4"><button type="button" id="prev-step-btn" class="px-5 py-2.5 border border-border rounded-lg text-sm hover:bg-surface-elevated transition-colors">← Back</button><button type="submit" class="px-5 py-2.5 bg-primary hover:bg-primary-hover text-white rounded-lg text-sm font-medium transition-colors">Create Project</button><button type="submit" formnovalidate id="skip-team-btn" class="px-5 py-2.5 border border-border text-text-muted rounded-lg text-sm hover:bg-surface-elevated transition-colors">Skip Team (configure later)</button></div></div></form></div>` })}${renderScript($$result, "C:/Sheet Metal Calculator/src/pages/workspace/projects/new.astro?astro&type=script&index=0&lang.ts")}`;
}, "C:/Sheet Metal Calculator/src/pages/workspace/projects/new.astro", void 0);
var $$file = "C:/Sheet Metal Calculator/src/pages/workspace/projects/new.astro";
var $$url = "/workspace/projects/new/";
//#endregion
//#region \0virtual:astro:page:src/pages/workspace/projects/new@_@astro
var page = () => new_exports;
//#endregion
export { page };
