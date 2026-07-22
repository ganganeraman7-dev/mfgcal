globalThis.process ??= {};
globalThis.process.env ??= {};
import { n as __exportAll } from "./rolldown-runtime_Upwk45wU.mjs";
import { C as renderTemplate, E as maybeRenderHead, N as createAstro, O as addAttribute, P as createComponent, b as renderComponent, v as renderScript } from "./render_DgW7WSxU.mjs";
import "./compiler_-hQVi-IC.mjs";
import { t as $$WorkspaceLayout } from "./WorkspaceLayout__e5HhTKp.mjs";
import { t as ensureDefaultDepartments } from "./departments_QSig7eIo.mjs";
import { env } from "cloudflare:workers";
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
	const customers = db ? await db.prepare("SELECT id, company_name FROM customers WHERE company_id = ? ORDER BY company_name").bind(user.company_id).all() : { results: [] };
	let departments = [];
	let users = [];
	try {
		await ensureDefaultDepartments(db, user.company_id);
	} catch {}
	try {
		departments = (await db.prepare("SELECT id, department_name, department_code FROM departments WHERE company_id = ? AND is_active = 1 AND department_code NOT IN ('ADMIN') ORDER BY sort_order, department_name").bind(user.company_id).all()).results || [];
	} catch {}
	try {
		users = (await db.prepare("SELECT id, name, email, department, access_type FROM users WHERE company_id = ? AND (status IS NULL OR status != 'disabled') ORDER BY name").bind(user.company_id).all()).results || [];
	} catch {
		try {
			users = (await db.prepare("SELECT u.id, u.first_name || ' ' || u.last_name as name, u.email, d.department_name as department, u.access_type FROM users u LEFT JOIN departments d ON u.department_id = d.id WHERE u.company_id = ? AND u.is_active = 1 ORDER BY u.first_name").bind(user.company_id).all()).results || [];
		} catch {}
	}
	const DEPT_CODE_TO_ACCESS_TYPE = {
		"BD": "business_development",
		"PD": "product_development",
		"MFG_ENG": "manufacturing_engineering",
		"TOOL_ENG": "tool_engineering",
		"MATERIAL": "material",
		"SOURCING": "sourcing",
		"PRICING": "customer_pricing",
		"MGMT": "management"
	};
	const DEPT_NAME_TO_ACCESS_TYPE = {
		"Business Development": "business_development",
		"Product Development": "product_development",
		"Manufacturing Engineering": "manufacturing_engineering",
		"Tool Engineering": "tool_engineering",
		"Material": "material",
		"Sourcing": "sourcing",
		"Customer Pricing": "customer_pricing",
		"Management": "management"
	};
	function usersForDepartment(dept) {
		const accessType = DEPT_CODE_TO_ACCESS_TYPE[dept.department_code] || DEPT_NAME_TO_ACCESS_TYPE[dept.department_name];
		if (!accessType) return users;
		return users.filter((u) => {
			if (u.access_type === accessType) return true;
			const ud = (u.department || "").toLowerCase();
			const deptName = (dept.department_name || "").toLowerCase();
			return ud === deptName || ud.includes(deptName) || deptName.includes(ud);
		});
	}
	if (Astro.request.method === "POST") {
		const form = await Astro.request.formData();
		const name = form.get("name")?.toString().trim() || "";
		const description = form.get("description")?.toString().trim() || "";
		const customer_id = form.get("customer_id")?.toString() || null;
		const status = form.get("status")?.toString() || "active";
		if (!name) error = "Project name is required.";
		else {
			const id = crypto.randomUUID();
			await db.prepare("INSERT INTO projects (id, user_id, company_id, customer_id, name, description, status) VALUES (?, ?, ?, ?, ?, ?, ?)").bind(id, user.id, user.company_id, customer_id, name, description || null, status).run();
			await db.prepare("INSERT INTO activity (id, user_id, type, entity_type, entity_id, description) VALUES (?, ?, 'created', 'project', ?, ?)").bind(crypto.randomUUID(), user.id, id, `Created project "${name}"`).run();
			let teamSaved = false;
			for (const dept of departments) {
				const primaryId = form.get(`primary_${dept.id}`)?.toString();
				const backupId = form.get(`backup_${dept.id}`)?.toString() || null;
				if (primaryId) {
					await db.prepare("INSERT INTO project_team_mappings (id, company_id, project_id, department_id, primary_owner_id, backup_owner_id, updated_at) VALUES (?, ?, ?, ?, ?, ?, datetime('now'))").bind(crypto.randomUUID(), user.company_id, id, dept.id, primaryId, backupId || null).run();
					teamSaved = true;
				}
			}
			if (teamSaved) await db.prepare("INSERT INTO activity (id, user_id, type, entity_type, entity_id, description) VALUES (?, ?, 'team_updated', 'project', ?, ?)").bind(crypto.randomUUID(), user.id, id, `Configured team for "${name}"`).run();
			return Astro.redirect(`/workspace/projects/${id}`);
		}
	}
	return renderTemplate`${renderComponent($$result, "WorkspaceLayout", $$WorkspaceLayout, {
		"title": "New Project",
		"user": user
	}, { "default": ($$result) => renderTemplate`${maybeRenderHead($$result)}<div class="max-w-3xl"><div class="mb-6"><a href="/workspace/projects/" class="text-sm text-text-muted hover:text-primary transition-colors">← Back to Projects</a><h1 class="heading-1-workspace mt-2">New Project</h1><p class="text-sm text-text-muted mt-1">Create a new project and configure the team responsible for department ownership.</p></div>${error && renderTemplate`<div class="mb-4 p-3 bg-danger/10 border border-danger/30 rounded-lg text-sm text-danger">${error}</div>`}<form method="POST" class="space-y-6"><div class="flex items-center gap-3"><div class="flex items-center gap-2" id="step-indicator-1"><span class="w-7 h-7 flex items-center justify-center rounded-full bg-primary text-white text-xs font-bold">1</span><span class="text-sm font-medium text-text">Project Information</span></div><div class="w-8 h-px bg-border"></div><div class="flex items-center gap-2" id="step-indicator-2"><span class="w-7 h-7 flex items-center justify-center rounded-full bg-surface-elevated border border-border text-text-muted text-xs font-bold" id="step-2-badge">2</span><span class="text-sm font-medium text-text-muted" id="step-2-label">Project Team</span></div></div><div id="step-1" class="bg-surface-card border border-border rounded-xl p-6 space-y-4"><h2 class="text-sm font-semibold mb-2">Step 1: Project Information</h2><div><label for="name" class="block text-sm font-medium mb-1.5">Project Name *</label><input type="text" id="name" name="name" required class="w-full px-3 py-2.5 bg-surface-elevated border border-border rounded-lg text-sm focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary transition-colors" placeholder="e.g., Brake Housing Assembly"></div><div><label for="customer_id" class="block text-sm font-medium mb-1.5">Customer</label><select id="customer_id" name="customer_id" class="w-full px-3 py-2.5 bg-surface-elevated border border-border rounded-lg text-sm focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary transition-colors"><option value="">No customer</option>${customers.results.map((c) => renderTemplate`<option${addAttribute(c.id, "value")}>${c.company_name}</option>`)}</select></div><div><label for="description" class="block text-sm font-medium mb-1.5">Description</label><textarea id="description" name="description" rows="3" class="w-full px-3 py-2.5 bg-surface-elevated border border-border rounded-lg text-sm focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary transition-colors resize-none" placeholder="Project details..."></textarea></div><div><label for="status" class="block text-sm font-medium mb-1.5">Status</label><select id="status" name="status" class="w-full px-3 py-2.5 bg-surface-elevated border border-border rounded-lg text-sm focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary transition-colors"><option value="active">Active</option><option value="on_hold">On Hold</option><option value="completed">Completed</option></select></div><div class="flex gap-3 pt-2"><button type="button" id="next-step-btn" class="px-5 py-2.5 bg-primary hover:bg-primary-hover text-white rounded-lg text-sm font-medium transition-colors">Next: Configure Team →</button><a href="/workspace/projects/" class="px-5 py-2.5 border border-border rounded-lg text-sm hover:bg-surface-elevated transition-colors">Cancel</a></div></div><div id="step-2" class="bg-surface-card border border-border rounded-xl p-6 hidden"><h2 class="text-sm font-semibold mb-2">Step 2: Project Team</h2><p class="text-xs text-text-muted mb-4">Assign a Primary Owner (mandatory) and optional Backup Owner for each department. This team will be auto-loaded when creating RFQs for this project.</p><div class="overflow-x-auto"><table class="w-full text-sm"><thead><tr class="border-b border-border"><th class="text-left py-2 pr-3 text-xs font-medium text-text-muted w-[160px]">Department</th><th class="text-left py-2 pr-3 text-xs font-medium text-text-muted">Primary Owner *</th><th class="text-left py-2 text-xs font-medium text-text-muted">Backup Owner</th></tr></thead><tbody>${departments.map((dept) => {
		const deptUsers = usersForDepartment(dept);
		return renderTemplate`<tr class="border-b border-border/50"><td class="py-2.5 pr-3 font-medium text-sm">${dept.department_name}</td><td class="py-2.5 pr-3"><select${addAttribute(`primary_${dept.id}`, "name")} class="team-primary w-full min-w-[180px] px-2 py-1.5 bg-surface-elevated border border-border rounded-lg text-sm focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary"><option value="">— Select —</option>${deptUsers.map((u) => renderTemplate`<option${addAttribute(u.id, "value")}>${u.name}${u.email ? ` · ${u.email}` : ""}</option>`)}</select>${deptUsers.length === 0 && renderTemplate`<p class="text-xs text-text-muted mt-1">No users in ${dept.department_name}. Add via Settings → Team.</p>`}</td><td class="py-2.5"><select${addAttribute(`backup_${dept.id}`, "name")} class="w-full min-w-[180px] px-2 py-1.5 bg-surface-elevated border border-border rounded-lg text-sm focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary"><option value="">— None —</option>${deptUsers.map((u) => renderTemplate`<option${addAttribute(u.id, "value")}>${u.name}${u.email ? ` · ${u.email}` : ""}</option>`)}</select></td></tr>`;
	})}</tbody></table></div><div id="team-validation-msg" class="hidden mt-3 p-3 bg-warning/10 border border-warning/30 rounded-lg text-xs text-warning">Please assign a Primary Owner for every department before completing project setup.</div><div class="flex gap-3 pt-4"><button type="button" id="prev-step-btn" class="px-5 py-2.5 border border-border rounded-lg text-sm hover:bg-surface-elevated transition-colors">← Back</button><button type="submit" class="px-5 py-2.5 bg-primary hover:bg-primary-hover text-white rounded-lg text-sm font-medium transition-colors">Create Project</button><button type="submit" formnovalidate id="skip-team-btn" class="px-5 py-2.5 border border-border text-text-muted rounded-lg text-sm hover:bg-surface-elevated transition-colors">Skip Team (configure later)</button></div></div></form></div>` })}${renderScript($$result, "C:/Sheet Metal Calculator/src/pages/workspace/projects/new.astro?astro&type=script&index=0&lang.ts")}`;
}, "C:/Sheet Metal Calculator/src/pages/workspace/projects/new.astro", void 0);
var $$file = "C:/Sheet Metal Calculator/src/pages/workspace/projects/new.astro";
var $$url = "/workspace/projects/new/";
//#endregion
//#region \0virtual:astro:page:src/pages/workspace/projects/new@_@astro
var page = () => new_exports;
//#endregion
export { page };
