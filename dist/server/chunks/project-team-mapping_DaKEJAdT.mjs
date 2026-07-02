globalThis.process ??= {};
globalThis.process.env ??= {};
import { n as __exportAll } from "./rolldown-runtime_Upwk45wU.mjs";
import { C as renderTemplate, E as maybeRenderHead, N as createAstro, O as addAttribute, P as createComponent, b as renderComponent } from "./render_DgW7WSxU.mjs";
import { u as isOwnerOrAdmin } from "./rbac_U-WIldgl.mjs";
import "./compiler_-hQVi-IC.mjs";
import { t as $$WorkspaceLayout } from "./WorkspaceLayout_4tqw0QYP.mjs";
import { env } from "cloudflare:workers";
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
//#region src/pages/workspace/settings/project-team-mapping.astro
var project_team_mapping_exports = /* @__PURE__ */ __exportAll({
	default: () => $$ProjectTeamMapping,
	file: () => $$file,
	prerender: () => false,
	url: () => $$url
});
createAstro("https://mfgcal.com");
var $$ProjectTeamMapping = createComponent(async ($$result, $$props, $$slots) => {
	const Astro = $$result.createAstro($$props, $$slots);
	Astro.self = $$ProjectTeamMapping;
	const user = Astro.locals.user;
	if (!isOwnerOrAdmin(user.role)) return Astro.redirect("/workspace/403/");
	const db = env.DB;
	if (!user.company_id) return Astro.redirect("/workspace");
	let success = "";
	let error = "";
	let projects = { results: [] };
	let users = { results: [] };
	let departments = { results: [] };
	try {
		projects = await db.prepare("SELECT id, name, customer_id FROM projects WHERE company_id = ? ORDER BY name").bind(user.company_id).all();
	} catch {}
	try {
		users = await db.prepare("SELECT id, name, email, department FROM users WHERE company_id = ? AND (status IS NULL OR status != 'disabled') ORDER BY name").bind(user.company_id).all();
	} catch {
		try {
			users = await db.prepare("SELECT u.id, u.first_name || ' ' || u.last_name as name, u.email, d.department_name as department FROM users u LEFT JOIN departments d ON u.department_id = d.id WHERE u.company_id = ? AND u.is_active = 1 ORDER BY u.first_name").bind(user.company_id).all();
		} catch {}
	}
	try {
		try {
			await ensureDefaultDepartments(db, user.company_id);
		} catch {}
		departments = await db.prepare("SELECT id, department_name, department_code FROM departments WHERE company_id = ? AND is_active = 1 AND department_code NOT IN ('ADMIN') ORDER BY department_name").bind(user.company_id).all();
	} catch {}
	if (Astro.request.method === "POST") {
		const form = await Astro.request.formData();
		const action = form.get("action")?.toString();
		if (action === "save_mapping") {
			const projectId = form.get("project_id")?.toString();
			if (!projectId) error = "Project is required.";
			else {
				await db.prepare("DELETE FROM project_team_mappings WHERE company_id = ? AND project_id = ?").bind(user.company_id, projectId).run();
				for (const dept of departments.results || []) {
					const primaryId = form.get(`primary_${dept.id}`)?.toString();
					const backupId = form.get(`backup_${dept.id}`)?.toString() || null;
					if (primaryId) await db.prepare("INSERT INTO project_team_mappings (id, company_id, project_id, department_id, primary_owner_id, backup_owner_id) VALUES (?, ?, ?, ?, ?, ?)").bind(crypto.randomUUID(), user.company_id, projectId, dept.id, primaryId, backupId).run();
				}
				return Astro.redirect(`/workspace/settings/project-team-mapping/?project=${projectId}`);
			}
		}
		if (action === "delete_mapping") {
			const projectId = form.get("project_id")?.toString();
			if (projectId) {
				await db.prepare("DELETE FROM project_team_mappings WHERE company_id = ? AND project_id = ?").bind(user.company_id, projectId).run();
				success = "Mapping deleted.";
			}
		}
	}
	const selectedProject = Astro.url.searchParams.get("project") || "";
	const isEditing = Astro.url.searchParams.get("edit") === "1";
	let mappings = [];
	let allMappedProjects = [];
	try {
		allMappedProjects = (await db.prepare("SELECT DISTINCT ptm.project_id, p.name FROM project_team_mappings ptm JOIN projects p ON ptm.project_id = p.id WHERE ptm.company_id = ? ORDER BY p.name").bind(user.company_id).all()).results || [];
	} catch {}
	if (selectedProject) try {
		mappings = (await db.prepare(`SELECT ptm.department_id, d.department_name, ptm.primary_owner_id, u1.name as primary_name, ptm.backup_owner_id, u2.name as backup_name
       FROM project_team_mappings ptm
       JOIN departments d ON ptm.department_id = d.id
       JOIN users u1 ON ptm.primary_owner_id = u1.id
       LEFT JOIN users u2 ON ptm.backup_owner_id = u2.id
       WHERE ptm.company_id = ? AND ptm.project_id = ? ORDER BY d.department_name`).bind(user.company_id, selectedProject).all()).results || [];
	} catch {
		try {
			mappings = (await db.prepare(`SELECT ptm.department_id, d.department_name, ptm.primary_owner_id, u1.first_name || ' ' || u1.last_name as primary_name, ptm.backup_owner_id, u2.first_name || ' ' || u2.last_name as backup_name
         FROM project_team_mappings ptm
         JOIN departments d ON ptm.department_id = d.id
         JOIN users u1 ON ptm.primary_owner_id = u1.id
         LEFT JOIN users u2 ON ptm.backup_owner_id = u2.id
         WHERE ptm.company_id = ? AND ptm.project_id = ? ORDER BY d.department_name`).bind(user.company_id, selectedProject).all()).results || [];
		} catch {}
	}
	function ownerLabel(u) {
		const parts = [u.name].filter(Boolean);
		if (u.email) parts.push(u.email);
		return parts.join(" · ");
	}
	function usersForDept(dept) {
		const allUsers = users.results || [];
		const deptName = (dept.department_name || "").toLowerCase();
		const deptCode = (dept.department_code || "").toLowerCase();
		const filtered = allUsers.filter((u) => {
			const ud = (u.department || "").toLowerCase();
			return ud === deptName || ud.includes(deptName) || deptName.includes(ud) || ud === deptCode || ud.includes(deptCode);
		});
		return filtered.length > 0 ? filtered : allUsers;
	}
	const inputClass = "w-full px-3 py-2 bg-surface-elevated border border-border rounded-lg text-sm focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary";
	return renderTemplate`${renderComponent($$result, "WorkspaceLayout", $$WorkspaceLayout, {
		"title": "Project Team Mapping",
		"user": user
	}, { "default": ($$result) => renderTemplate`${maybeRenderHead($$result)}<div class="max-w-3xl space-y-6"><div><a href="/workspace/settings/" class="text-sm text-text-muted hover:text-primary">← Back to Settings</a><h1 class="heading-1-workspace mt-2">Project Team Mapping</h1><p class="text-text-muted text-sm mt-1">Assign primary and backup owners per department for each project. This is the single source of truth for RFQ ownership — auto-loaded when creating RFQs.</p></div>${success && renderTemplate`<div class="p-3 bg-success/10 border border-success/30 rounded-lg text-sm text-success">${success}</div>`}${error && renderTemplate`<div class="p-3 bg-danger/10 border border-danger/30 rounded-lg text-sm text-danger">${error}</div>`}${(departments.results || []).length === 0 && renderTemplate`<div class="p-4 bg-warning/10 border border-warning/30 rounded-lg text-sm text-warning">No departments found. Please configure departments in Settings first.</div>`}<!-- Existing Mappings -->${allMappedProjects.length > 0 && renderTemplate`<div class="bg-surface-card border border-border rounded-xl p-5"><h2 class="text-sm font-semibold mb-3">Configured Projects</h2><div class="flex flex-wrap gap-2">${allMappedProjects.map((p) => renderTemplate`<a${addAttribute(`?project=${p.project_id}`, "href")}${addAttribute(["px-3 py-1.5 text-xs rounded-lg border", selectedProject === p.project_id ? "bg-primary text-white border-primary" : "border-border hover:border-primary text-text-muted hover:text-text"], "class:list")}>${p.name}</a>`)}</div></div>`}<!-- View Selected Project Mapping -->${selectedProject && mappings.length > 0 && !isEditing && renderTemplate`<div class="bg-surface-card border border-primary/30 rounded-xl p-5"><div class="flex items-center justify-between mb-4"><h2 class="text-sm font-semibold">Team for: ${allMappedProjects.find((p) => p.project_id === selectedProject)?.name}</h2><div class="flex items-center gap-2"><a${addAttribute(`?project=${selectedProject}&edit=1`, "href")} class="text-xs px-3 py-1.5 border border-primary/30 text-primary rounded-lg hover:bg-primary/10">Edit</a><form method="POST" onsubmit="return confirm('Remove this mapping?')"><input type="hidden" name="action" value="delete_mapping"><input type="hidden" name="project_id"${addAttribute(selectedProject, "value")}><button class="text-xs px-3 py-1.5 border border-danger/30 text-danger rounded-lg hover:bg-danger/10">Remove</button></form></div></div><table class="w-full text-sm"><thead><tr class="border-b border-border text-text-muted text-xs"><th class="text-left py-2">Department</th><th class="text-left py-2">Primary Owner</th><th class="text-left py-2">Backup Owner</th></tr></thead><tbody>${mappings.map((m) => renderTemplate`<tr class="border-b border-border/50"><td class="py-2 font-medium">${m.department_name}</td><td class="py-2">${m.primary_name}</td><td class="py-2 text-text-muted">${m.backup_name || "—"}</td></tr>`)}</tbody></table></div>`}<!-- Create/Edit Mapping -->${(departments.results || []).length > 0 && renderTemplate`<details class="bg-surface-card border border-border rounded-xl"${addAttribute(allMappedProjects.length === 0 || isEditing, "open")}><summary class="px-6 py-4 cursor-pointer select-none font-semibold">${isEditing ? "Edit Team Mapping" : "Create Team Mapping"}</summary><div class="px-6 pb-6 border-t border-border pt-4"><form method="POST" class="space-y-4"><input type="hidden" name="action" value="save_mapping"><div><label class="block text-sm font-medium mb-1">Project *</label><select name="project_id" required${addAttribute(inputClass, "class")}><option value="">Select project</option>${(projects.results || []).map((p) => renderTemplate`<option${addAttribute(p.id, "value")}${addAttribute(p.id === selectedProject, "selected")}>${p.name}</option>`)}</select></div><div class="space-y-3"><p class="text-sm font-medium">Assign Team Members</p><p class="text-xs text-text-muted">Owners are listed as <span class="font-medium">Name · Email · Department</span> from the Team Management directory.</p><div class="grid grid-cols-[160px_minmax(0,1fr)_minmax(0,1fr)] gap-2 text-xs text-text-muted font-medium"><span>Department</span><span>Primary Owner *</span><span>Backup Owner</span></div>${(departments.results || []).map((dept) => {
		const existing = mappings.find((m) => m.department_id === dept.id);
		const deptUsers = usersForDept(dept);
		return renderTemplate`<div class="grid grid-cols-[160px_minmax(0,1fr)_minmax(0,1fr)] gap-2 items-center"><span class="text-sm">${dept.department_name}</span><select${addAttribute(`primary_${dept.id}`, "name")} class="w-full min-w-0 px-2 py-1.5 bg-surface-elevated border border-border rounded-lg text-sm focus:outline-none focus:border-primary"><option value="">— Select —</option>${deptUsers.map((u) => renderTemplate`<option${addAttribute(u.id, "value")}${addAttribute(existing?.primary_owner_id === u.id, "selected")}>${ownerLabel(u)}</option>`)}</select><select${addAttribute(`backup_${dept.id}`, "name")} class="w-full min-w-0 px-2 py-1.5 bg-surface-elevated border border-border rounded-lg text-sm focus:outline-none focus:border-primary"><option value="">— None —</option>${deptUsers.map((u) => renderTemplate`<option${addAttribute(u.id, "value")}${addAttribute(existing?.backup_owner_id === u.id, "selected")}>${ownerLabel(u)}</option>`)}</select></div>`;
	})}</div><button type="submit" class="px-6 py-2.5 bg-primary hover:bg-primary-hover text-white rounded-lg text-sm font-medium">Save Mapping</button></form></div></details>`}</div>` })}`;
}, "C:/Sheet Metal Calculator/src/pages/workspace/settings/project-team-mapping.astro", void 0);
var $$file = "C:/Sheet Metal Calculator/src/pages/workspace/settings/project-team-mapping.astro";
var $$url = "/workspace/settings/project-team-mapping/";
//#endregion
//#region \0virtual:astro:page:src/pages/workspace/settings/project-team-mapping@_@astro
var page = () => project_team_mapping_exports;
//#endregion
export { page };
