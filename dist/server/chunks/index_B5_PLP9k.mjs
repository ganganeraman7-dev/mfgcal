globalThis.process ??= {};
globalThis.process.env ??= {};
import { n as __exportAll } from "./rolldown-runtime_Upwk45wU.mjs";
import { C as renderTemplate, E as maybeRenderHead, N as createAstro, O as addAttribute, P as createComponent, b as renderComponent, x as Fragment } from "./render_DgW7WSxU.mjs";
import "./compiler_-hQVi-IC.mjs";
import { t as $$WorkspaceLayout } from "./WorkspaceLayout_YA2Mbhqk.mjs";
import { t as ensureDefaultDepartments } from "./departments_DJ71_8B3.mjs";
import { env } from "cloudflare:workers";
//#region src/pages/workspace/projects/[id]/index.astro
var _id__exports = /* @__PURE__ */ __exportAll({
	default: () => $$Index,
	file: () => $$file,
	prerender: () => false,
	url: () => $$url
});
createAstro("https://mfgcal.com");
var $$Index = createComponent(async ($$result, $$props, $$slots) => {
	const Astro = $$result.createAstro($$props, $$slots);
	Astro.self = $$Index;
	const user = Astro.locals.user;
	const can = Astro.locals.can;
	if (!can("projects", "view")) return Astro.redirect("/workspace/403/");
	const db = env.DB;
	const projectId = Astro.params.id;
	const tab = Astro.url.searchParams.get("tab") || "overview";
	const rfqStatusFilter = Astro.url.searchParams.get("status") || "all";
	const project = await db.prepare("SELECT p.*, c.company_name as customer_name FROM projects p LEFT JOIN customers c ON p.customer_id = c.id WHERE p.id = ? AND p.company_id = ?").bind(projectId, user.company_id).first();
	if (!project) return Astro.redirect("/workspace/projects/");
	if (Astro.request.method === "POST") {
		const form = await Astro.request.formData();
		const action = form.get("action")?.toString();
		if (action === "add_note") {
			const content = form.get("content")?.toString().trim();
			if (content) {
				await db.prepare("INSERT INTO notes (id, user_id, project_id, content) VALUES (?, ?, ?, ?)").bind(crypto.randomUUID(), user.id, projectId, content).run();
				await db.prepare("INSERT INTO activity (id, user_id, type, entity_type, entity_id, description) VALUES (?, ?, 'note_added', 'project', ?, ?)").bind(crypto.randomUUID(), user.id, projectId, `Added note to "${project.name}"`).run();
			}
			return Astro.redirect(`/workspace/projects/${projectId}/?tab=notes`);
		}
		if (action === "update_status") {
			const status = form.get("status")?.toString() || "active";
			await db.prepare("UPDATE projects SET status = ?, updated_at = datetime('now') WHERE id = ? AND user_id = ?").bind(status, projectId, user.id).run();
			return Astro.redirect(`/workspace/projects/${projectId}`);
		}
		if (action === "delete") {
			await db.prepare("DELETE FROM projects WHERE id = ? AND user_id = ?").bind(projectId, user.id).run();
			return Astro.redirect("/workspace/projects/");
		}
		if (action === "save_team") {
			try {
				await ensureDefaultDepartments(db, user.company_id);
			} catch {}
			const departments = await db.prepare("SELECT id, department_name, department_code FROM departments WHERE company_id = ? AND is_active = 1 AND department_code NOT IN ('ADMIN') ORDER BY sort_order, department_name").bind(user.company_id).all();
			await db.prepare("DELETE FROM project_team_mappings WHERE company_id = ? AND project_id = ?").bind(user.company_id, projectId).run();
			for (const dept of departments.results || []) {
				const primaryId = form.get(`primary_${dept.id}`)?.toString();
				const backupId = form.get(`backup_${dept.id}`)?.toString() || null;
				if (primaryId) await db.prepare("INSERT INTO project_team_mappings (id, company_id, project_id, department_id, primary_owner_id, backup_owner_id, updated_at) VALUES (?, ?, ?, ?, ?, ?, datetime('now'))").bind(crypto.randomUUID(), user.company_id, projectId, dept.id, primaryId, backupId || null).run();
			}
			await db.prepare("INSERT INTO activity (id, user_id, type, entity_type, entity_id, description) VALUES (?, ?, 'team_updated', 'project', ?, ?)").bind(crypto.randomUUID(), user.id, projectId, `Updated team configuration for "${project.name}"`).run();
			return Astro.redirect(`/workspace/projects/${projectId}/?tab=team`);
		}
	}
	const rfqs = tab === "overview" || tab === "rfqs" || tab === "activity" ? await db.prepare("SELECT * FROM rfqs WHERE project_id = ? AND user_id = ? ORDER BY created_at DESC").bind(projectId, user.id).all() : null;
	const calculations = tab === "calculations" || tab === "activity" ? await db.prepare("SELECT * FROM saved_calculations WHERE project_id = ? AND user_id = ? ORDER BY created_at DESC").bind(projectId, user.id).all() : null;
	const notes = tab === "notes" ? await db.prepare("SELECT * FROM notes WHERE project_id = ? AND user_id = ? ORDER BY created_at DESC").bind(projectId, user.id).all() : null;
	let teamMappings = [];
	let teamDepartments = [];
	let teamUsers = [];
	let teamLastUpdated = null;
	let teamConfiguredCount = 0;
	let teamBackupCount = 0;
	const isEditingTeam = Astro.url.searchParams.get("edit") === "1";
	if (tab === "team" || tab === "overview") {
		try {
			await ensureDefaultDepartments(db, user.company_id);
		} catch {}
		try {
			teamDepartments = (await db.prepare("SELECT id, department_name, department_code FROM departments WHERE company_id = ? AND is_active = 1 AND department_code NOT IN ('ADMIN') ORDER BY sort_order, department_name").bind(user.company_id).all()).results || [];
		} catch {}
		try {
			teamMappings = (await db.prepare(`SELECT ptm.department_id, d.department_name, ptm.primary_owner_id, u1.name as primary_name,
              ptm.backup_owner_id, u2.name as backup_name, ptm.updated_at
       FROM project_team_mappings ptm
       JOIN departments d ON ptm.department_id = d.id
       JOIN users u1 ON ptm.primary_owner_id = u1.id
       LEFT JOIN users u2 ON ptm.backup_owner_id = u2.id
       WHERE ptm.project_id = ? AND ptm.company_id = ?
       ORDER BY d.sort_order, d.department_name`).bind(projectId, user.company_id).all()).results || [];
			teamConfiguredCount = teamMappings.length;
			teamBackupCount = teamMappings.filter((m) => m.backup_owner_id).length;
			if (teamMappings.length > 0) teamLastUpdated = teamMappings.reduce((latest, m) => m.updated_at > latest ? m.updated_at : latest, teamMappings[0].updated_at || "");
		} catch {}
		if (tab === "team") try {
			teamUsers = (await db.prepare("SELECT id, name, email, department, access_type FROM users WHERE company_id = ? AND (status IS NULL OR status != 'disabled') ORDER BY name").bind(user.company_id).all()).results || [];
		} catch {
			try {
				teamUsers = (await db.prepare("SELECT u.id, u.first_name || ' ' || u.last_name as name, u.email, d.department_name as department, u.access_type FROM users u LEFT JOIN departments d ON u.department_id = d.id WHERE u.company_id = ? AND u.is_active = 1 ORDER BY u.first_name").bind(user.company_id).all()).results || [];
			} catch {}
		}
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
		if (!accessType) return teamUsers;
		return teamUsers.filter((u) => {
			if (u.access_type === accessType) return true;
			const ud = (u.department || "").toLowerCase();
			const deptName = (dept.department_name || "").toLowerCase();
			return ud === deptName || ud.includes(deptName) || deptName.includes(ud);
		});
	}
	let overviewData = {
		totalRfqs: 0,
		activeRfqs: 0,
		wonRfqs: 0,
		lostRfqs: 0,
		totalValue: 0,
		activeValue: 0,
		wonValue: 0,
		lostValue: 0,
		winRate: 0,
		lossRate: 0,
		avgValue: 0,
		avgResponseDays: 0,
		recentRfqs: [],
		recentActivity: []
	};
	if (tab === "overview" && rfqs) {
		const allRfqs = rfqs.results;
		overviewData.totalRfqs = allRfqs.length;
		overviewData.wonRfqs = allRfqs.filter((r) => r.status === "won").length;
		overviewData.lostRfqs = allRfqs.filter((r) => r.status === "lost").length;
		overviewData.activeRfqs = allRfqs.filter((r) => !["won", "lost"].includes(r.status)).length;
		overviewData.totalValue = allRfqs.reduce((s, r) => s + (r.estimated_value || 0), 0);
		overviewData.wonValue = allRfqs.filter((r) => r.status === "won").reduce((s, r) => s + (r.estimated_value || 0), 0);
		overviewData.lostValue = allRfqs.filter((r) => r.status === "lost").reduce((s, r) => s + (r.estimated_value || 0), 0);
		overviewData.activeValue = allRfqs.filter((r) => !["won", "lost"].includes(r.status)).reduce((s, r) => s + (r.estimated_value || 0), 0);
		const decided = overviewData.wonRfqs + overviewData.lostRfqs;
		overviewData.winRate = decided > 0 ? Math.round(overviewData.wonRfqs / decided * 100) : 0;
		overviewData.lossRate = decided > 0 ? Math.round(overviewData.lostRfqs / decided * 100) : 0;
		overviewData.avgValue = overviewData.totalRfqs > 0 ? Math.round(overviewData.totalValue / overviewData.totalRfqs) : 0;
		let totalDays = 0;
		let responded = 0;
		for (const r of allRfqs) {
			const log = await db.prepare("SELECT created_at FROM rfq_status_log WHERE rfq_id = ? AND old_status = 'new' ORDER BY created_at ASC LIMIT 1").bind(r.id).first();
			if (log) {
				totalDays += ((/* @__PURE__ */ new Date(log.created_at + "Z")).getTime() - (/* @__PURE__ */ new Date(r.created_at + "Z")).getTime()) / 864e5;
				responded++;
			}
		}
		overviewData.avgResponseDays = responded > 0 ? Math.round(totalDays / responded) : -1;
		overviewData.recentRfqs = allRfqs.slice(0, 5);
		const projectActs = (await db.prepare("SELECT * FROM activity WHERE entity_type = 'project' AND entity_id = ? AND user_id = ? ORDER BY created_at DESC LIMIT 5").bind(projectId, user.id).all()).results;
		let rfqActs = [];
		for (const r of allRfqs.slice(0, 10)) {
			const res = await db.prepare("SELECT * FROM activity WHERE entity_type = 'rfq' AND entity_id = ? AND user_id = ? ORDER BY created_at DESC LIMIT 3").bind(r.id, user.id).all();
			rfqActs.push(...res.results);
		}
		const calcs = await db.prepare("SELECT id FROM saved_calculations WHERE project_id = ? AND user_id = ? ORDER BY created_at DESC LIMIT 5").bind(projectId, user.id).all();
		let calcActs = [];
		for (const c of calcs.results) {
			const res = await db.prepare("SELECT * FROM activity WHERE entity_type = 'calculation' AND entity_id = ? AND user_id = ? ORDER BY created_at DESC LIMIT 3").bind(c.id, user.id).all();
			calcActs.push(...res.results);
		}
		overviewData.recentActivity = [
			...projectActs,
			...rfqActs,
			...calcActs
		].sort((a, b) => b.created_at.localeCompare(a.created_at)).slice(0, 5);
	}
	const activityFilter = tab === "activity" ? Astro.url.searchParams.get("filter") || "all" : "all";
	let allActivities = [];
	let activityCounts = {
		all: 0,
		project: 0,
		rfq: 0,
		calculation: 0,
		customer: 0
	};
	let dateGroups = [];
	if (tab === "activity") {
		const rfqList = rfqs?.results || [];
		const calcList = calculations?.results || [];
		Object.fromEntries(rfqList.map((r) => [r.id, r]));
		Object.fromEntries(calcList.map((c) => [c.id, c]));
		const customerMap = {};
		if (project.customer_id && project.customer_name) customerMap[project.customer_id] = project.customer_name;
		for (const r of rfqList) if (r.customer_id && !customerMap[r.customer_id]) {
			const c = await db.prepare("SELECT company_name FROM customers WHERE id = ?").bind(r.customer_id).first();
			if (c) customerMap[r.customer_id] = c.company_name;
		}
		const projectActs = (await db.prepare("SELECT id, type, entity_type, entity_id, description, metadata, created_at FROM activity WHERE entity_type = 'project' AND entity_id = ? AND user_id = ?").bind(projectId, user.id).all()).results.map((a) => ({
			...a,
			source_type: "project",
			user_name: user.name,
			link: null
		}));
		let rfqActs = [];
		for (const r of rfqList) {
			const res = await db.prepare("SELECT id, type, entity_type, entity_id, description, metadata, created_at FROM activity WHERE entity_type = 'rfq' AND entity_id = ? AND user_id = ?").bind(r.id, user.id).all();
			rfqActs.push(...res.results.map((a) => ({
				...a,
				source_type: "rfq",
				user_name: user.name,
				rfq_number: r.rfq_number,
				rfq_id: r.id,
				customer_name: customerMap[r.customer_id] || null,
				estimated_value: r.estimated_value,
				link: `/workspace/rfqs/${r.id}/`
			})));
		}
		let statusLogActs = [];
		for (const r of rfqList) {
			const res = await db.prepare("SELECT id, old_status, new_status, reason, created_at FROM rfq_status_log WHERE rfq_id = ? AND user_id = ?").bind(r.id, user.id).all();
			statusLogActs.push(...res.results.map((sl) => ({
				id: sl.id,
				type: "status_change",
				entity_type: "rfq",
				entity_id: r.id,
				source_type: "rfq",
				user_name: user.name,
				rfq_number: r.rfq_number,
				rfq_id: r.id,
				customer_name: customerMap[r.customer_id] || null,
				estimated_value: r.estimated_value,
				old_status: sl.old_status,
				new_status: sl.new_status,
				reason: sl.reason,
				created_at: sl.created_at,
				link: `/workspace/rfqs/${r.id}/`,
				description: null
			})));
		}
		let calcActs = [];
		for (const c of calcList) {
			const res = await db.prepare("SELECT id, type, entity_type, entity_id, description, metadata, created_at FROM activity WHERE entity_type = 'calculation' AND entity_id = ? AND user_id = ?").bind(c.id, user.id).all();
			calcActs.push(...res.results.map((a) => ({
				...a,
				source_type: "calculation",
				user_name: user.name,
				calc_name: c.name || c.calculator_type,
				calc_id: c.id,
				link: `/workspace/calculations/${c.id}`
			})));
		}
		let customerActs = [];
		if (project.customer_id) customerActs = (await db.prepare("SELECT id, type, entity_type, entity_id, description, metadata, created_at FROM activity WHERE entity_type = 'customer' AND entity_id = ? AND user_id = ?").bind(project.customer_id, user.id).all()).results.map((a) => ({
			...a,
			source_type: "customer",
			user_name: user.name,
			customer_name: project.customer_name,
			link: `/workspace/customers/${project.customer_id}`
		}));
		activityCounts.project = projectActs.length;
		activityCounts.rfq = rfqActs.length + statusLogActs.length;
		activityCounts.calculation = calcActs.length;
		activityCounts.customer = customerActs.length;
		activityCounts.all = activityCounts.project + activityCounts.rfq + activityCounts.calculation + activityCounts.customer;
		allActivities = [
			...projectActs,
			...rfqActs,
			...statusLogActs,
			...calcActs,
			...customerActs
		];
		if (activityFilter !== "all") allActivities = allActivities.filter((a) => a.source_type === activityFilter);
		allActivities.sort((a, b) => b.created_at.localeCompare(a.created_at));
		const now = /* @__PURE__ */ new Date();
		const todayStr = now.toISOString().slice(0, 10);
		const yesterday = new Date(now);
		yesterday.setDate(now.getDate() - 1);
		const yesterdayStr = yesterday.toISOString().slice(0, 10);
		const weekAgo = new Date(now);
		weekAgo.setDate(now.getDate() - 7);
		const groupMap = /* @__PURE__ */ new Map();
		for (const a of allActivities) {
			const d = /* @__PURE__ */ new Date(a.created_at + "Z");
			const dateStr = d.toISOString().slice(0, 10);
			let label;
			if (dateStr === todayStr) label = "Today";
			else if (dateStr === yesterdayStr) label = "Yesterday";
			else if (d >= weekAgo) label = "Last 7 Days";
			else label = d.toLocaleDateString("en-IN", {
				month: "long",
				year: "numeric",
				timeZone: "Asia/Kolkata"
			});
			if (!groupMap.has(label)) groupMap.set(label, []);
			groupMap.get(label).push(a);
		}
		dateGroups = Array.from(groupMap.entries()).map(([label, items]) => ({
			label,
			items
		}));
	}
	function formatINR(v) {
		if (!v) return null;
		return "₹" + v.toLocaleString("en-IN");
	}
	function statusLabel(s) {
		return s.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
	}
	const tabs = [
		{
			id: "overview",
			label: "Overview"
		},
		{
			id: "rfqs",
			label: "RFQs"
		},
		{
			id: "team",
			label: "Team"
		},
		{
			id: "calculations",
			label: "Calculations"
		},
		{
			id: "notes",
			label: "Notes"
		},
		{
			id: "activity",
			label: "Activity"
		}
	];
	const statusColors = {
		active: "bg-success/10 text-success",
		completed: "bg-primary/10 text-primary",
		on_hold: "bg-warning/10 text-warning",
		cancelled: "bg-danger/10 text-danger"
	};
	return renderTemplate`${renderComponent($$result, "WorkspaceLayout", $$WorkspaceLayout, {
		"title": project.name,
		"user": user,
		"data-astro-cid-f7pa6bem": true
	}, { "default": ($$result) => renderTemplate`${maybeRenderHead($$result)}<div class="space-y-6" data-astro-cid-f7pa6bem><!-- Header --><div class="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4" data-astro-cid-f7pa6bem><div data-astro-cid-f7pa6bem><a href="/workspace/projects/" class="text-sm text-text-muted hover:text-primary transition-colors" data-astro-cid-f7pa6bem>← Projects</a><h1 class="heading-1-workspace mt-1" data-astro-cid-f7pa6bem>${project.name}</h1><div class="flex items-center gap-3 mt-2" data-astro-cid-f7pa6bem><span${addAttribute(["text-xs px-2 py-0.5 rounded-full", statusColors[project.status] || statusColors.active], "class:list")} data-astro-cid-f7pa6bem>${project.status}</span>${project.customer_name && renderTemplate`<span class="text-xs text-text-muted" data-astro-cid-f7pa6bem>${project.customer_name}</span>`}<span class="text-xs text-text-muted" data-astro-cid-f7pa6bem>${(/* @__PURE__ */ new Date(project.created_at + "Z")).toLocaleDateString()}</span></div></div><div class="flex gap-2" data-astro-cid-f7pa6bem><form method="POST" data-astro-cid-f7pa6bem><input type="hidden" name="action" value="update_status" data-astro-cid-f7pa6bem><select name="status" onchange="this.form.submit()" class="px-3 py-2 bg-surface-card border border-border rounded-lg text-xs focus:outline-none focus:border-primary transition-colors" data-astro-cid-f7pa6bem><option value="active"${addAttribute(project.status === "active", "selected")} data-astro-cid-f7pa6bem>Active</option><option value="on_hold"${addAttribute(project.status === "on_hold", "selected")} data-astro-cid-f7pa6bem>On Hold</option><option value="completed"${addAttribute(project.status === "completed", "selected")} data-astro-cid-f7pa6bem>Completed</option><option value="cancelled"${addAttribute(project.status === "cancelled", "selected")} data-astro-cid-f7pa6bem>Cancelled</option></select></form><form method="POST" onsubmit="return confirm('Delete this project?')" data-astro-cid-f7pa6bem><input type="hidden" name="action" value="delete" data-astro-cid-f7pa6bem><button type="submit" class="px-3 py-2 border border-danger/30 text-danger rounded-lg text-xs hover:bg-danger/10 transition-colors" data-astro-cid-f7pa6bem>Delete</button></form></div></div><!-- Tabs --><div class="border-b border-border overflow-x-auto" data-astro-cid-f7pa6bem><nav class="flex gap-0 min-w-max" data-astro-cid-f7pa6bem>${tabs.map((t) => renderTemplate`<a${addAttribute(`/workspace/projects/${projectId}/?tab=${t.id}`, "href")}${addAttribute(["px-4 py-3 text-sm border-b-2 transition-colors whitespace-nowrap", tab === t.id ? "border-primary text-primary font-medium" : "border-transparent text-text-muted hover:text-text"], "class:list")} data-astro-cid-f7pa6bem>${t.label}</a>`)}</nav></div><!-- Tab Content -->${tab === "overview" && renderTemplate`<div class="space-y-6" data-astro-cid-f7pa6bem>${project.description && renderTemplate`<div class="bg-surface-card border border-border rounded-xl p-4" data-astro-cid-f7pa6bem><p class="text-sm text-text-muted" data-astro-cid-f7pa6bem>${project.description}</p></div>`}<div class="bg-surface-card border border-border rounded-xl p-5" data-astro-cid-f7pa6bem><h3 class="text-sm font-semibold text-text mb-3" data-astro-cid-f7pa6bem>Project Health</h3><div class="space-y-2" data-astro-cid-f7pa6bem>${teamConfiguredCount >= teamDepartments.length && teamDepartments.length > 0 ? renderTemplate`<div class="flex items-center gap-2" data-astro-cid-f7pa6bem><span class="text-success" data-astro-cid-f7pa6bem>✓</span><span class="text-sm" data-astro-cid-f7pa6bem>Team Configured</span></div>` : renderTemplate`<div class="flex items-center gap-2" data-astro-cid-f7pa6bem><span class="text-warning" data-astro-cid-f7pa6bem>⚠</span><span class="text-sm text-warning" data-astro-cid-f7pa6bem>Team Configuration Incomplete — ${teamConfiguredCount} of ${teamDepartments.length} Departments Assigned</span><a${addAttribute(`/workspace/projects/${projectId}/?tab=team&edit=1`, "href")} class="text-xs text-primary hover:underline ml-auto" data-astro-cid-f7pa6bem>Complete Team</a></div>`}<div class="flex items-center gap-2" data-astro-cid-f7pa6bem><span class="text-success" data-astro-cid-f7pa6bem>✓</span><span class="text-sm" data-astro-cid-f7pa6bem>${statusLabel(project.status || "active")}</span></div><div class="flex items-center gap-4 mt-2 pt-2 border-t border-border/50" data-astro-cid-f7pa6bem><div data-astro-cid-f7pa6bem><span class="text-xs text-text-muted" data-astro-cid-f7pa6bem>RFQs</span><span class="text-sm font-semibold ml-1" data-astro-cid-f7pa6bem>${overviewData.totalRfqs}</span></div>${overviewData.recentRfqs.length > 0 && renderTemplate`<div data-astro-cid-f7pa6bem><span class="text-xs text-text-muted" data-astro-cid-f7pa6bem>Last RFQ Created</span><span class="text-sm font-semibold ml-1" data-astro-cid-f7pa6bem>${(() => {
		const d = /* @__PURE__ */ new Date(overviewData.recentRfqs[0].created_at + "Z");
		const diffDays = Math.round(((/* @__PURE__ */ new Date()).getTime() - d.getTime()) / 864e5);
		return diffDays === 0 ? "Today" : diffDays === 1 ? "1 Day Ago" : `${diffDays} Days Ago`;
	})()}</span></div>`}</div></div></div><div class="bg-surface-card border border-border rounded-xl p-5" data-astro-cid-f7pa6bem><div class="flex items-center justify-between mb-3" data-astro-cid-f7pa6bem><h3 class="text-sm font-semibold text-text" data-astro-cid-f7pa6bem>Project Team</h3><a${addAttribute(`/workspace/projects/${projectId}/?tab=team`, "href")} class="text-xs text-primary hover:underline" data-astro-cid-f7pa6bem>View Team →</a></div><div class="grid grid-cols-1 sm:grid-cols-3 gap-4" data-astro-cid-f7pa6bem><div data-astro-cid-f7pa6bem><p class="text-xs text-text-muted" data-astro-cid-f7pa6bem>Departments Configured</p><p class="text-lg font-bold mt-0.5" data-astro-cid-f7pa6bem>${teamConfiguredCount} / ${teamDepartments.length}</p></div><div data-astro-cid-f7pa6bem><p class="text-xs text-text-muted" data-astro-cid-f7pa6bem>Backup Owners</p><p class="text-lg font-bold mt-0.5" data-astro-cid-f7pa6bem>${teamBackupCount}</p></div><div data-astro-cid-f7pa6bem><p class="text-xs text-text-muted" data-astro-cid-f7pa6bem>Last Updated</p><p class="text-lg font-bold mt-0.5" data-astro-cid-f7pa6bem>${teamLastUpdated ? (/* @__PURE__ */ new Date(teamLastUpdated + "Z")).toLocaleDateString("en-IN", {
		timeZone: "Asia/Kolkata",
		day: "2-digit",
		month: "short",
		year: "numeric"
	}) : "—"}</p></div></div></div><div data-astro-cid-f7pa6bem><h3 class="text-sm font-semibold text-text mb-3" data-astro-cid-f7pa6bem>RFQ Summary</h3><div class="grid grid-cols-2 lg:grid-cols-4 gap-3" data-astro-cid-f7pa6bem><a${addAttribute(`/workspace/projects/${projectId}/?tab=rfqs&status=all`, "href")} class="bg-surface-card border border-border rounded-xl p-4 kpi-card" data-astro-cid-f7pa6bem><p class="text-xs text-text-muted" data-astro-cid-f7pa6bem>Total RFQs</p><p class="text-2xl font-bold text-text mt-1" data-astro-cid-f7pa6bem>${overviewData.totalRfqs}</p></a><a${addAttribute(`/workspace/projects/${projectId}/?tab=rfqs&status=active`, "href")} class="bg-surface-card border border-border rounded-xl p-4 kpi-card" data-astro-cid-f7pa6bem><p class="text-xs text-text-muted" data-astro-cid-f7pa6bem>Active</p><p class="text-2xl font-bold text-blue-400 mt-1" data-astro-cid-f7pa6bem>${overviewData.activeRfqs}</p></a><a${addAttribute(`/workspace/projects/${projectId}/?tab=rfqs&status=won`, "href")} class="bg-surface-card border border-border rounded-xl p-4 kpi-card" data-astro-cid-f7pa6bem><p class="text-xs text-text-muted" data-astro-cid-f7pa6bem>Won</p><p class="text-2xl font-bold text-success mt-1" data-astro-cid-f7pa6bem>${overviewData.wonRfqs}</p></a><a${addAttribute(`/workspace/projects/${projectId}/?tab=rfqs&status=lost`, "href")} class="bg-surface-card border border-border rounded-xl p-4 kpi-card" data-astro-cid-f7pa6bem><p class="text-xs text-text-muted" data-astro-cid-f7pa6bem>Lost</p><p class="text-2xl font-bold text-danger mt-1" data-astro-cid-f7pa6bem>${overviewData.lostRfqs}</p></a></div></div><div data-astro-cid-f7pa6bem><h3 class="text-sm font-semibold text-text mb-3" data-astro-cid-f7pa6bem>Value Summary</h3><div class="grid grid-cols-2 lg:grid-cols-4 gap-3" data-astro-cid-f7pa6bem><a${addAttribute(`/workspace/projects/${projectId}/?tab=rfqs&status=all`, "href")} class="bg-surface-card border border-border rounded-xl p-4 kpi-card" data-astro-cid-f7pa6bem><p class="text-xs text-text-muted" data-astro-cid-f7pa6bem>Total RFQ Value</p><p class="text-lg font-bold text-text mt-1" data-astro-cid-f7pa6bem>${formatINR(overviewData.totalValue) || "₹0"}</p></a><a${addAttribute(`/workspace/projects/${projectId}/?tab=rfqs&status=active`, "href")} class="bg-surface-card border border-border rounded-xl p-4 kpi-card" data-astro-cid-f7pa6bem><p class="text-xs text-text-muted" data-astro-cid-f7pa6bem>Active Pipeline</p><p class="text-lg font-bold text-blue-400 mt-1" data-astro-cid-f7pa6bem>${formatINR(overviewData.activeValue) || "₹0"}</p></a><a${addAttribute(`/workspace/projects/${projectId}/?tab=rfqs&status=won`, "href")} class="bg-surface-card border border-border rounded-xl p-4 kpi-card" data-astro-cid-f7pa6bem><p class="text-xs text-text-muted" data-astro-cid-f7pa6bem>Won Value</p><p class="text-lg font-bold text-success mt-1" data-astro-cid-f7pa6bem>${formatINR(overviewData.wonValue) || "₹0"}</p></a><a${addAttribute(`/workspace/projects/${projectId}/?tab=rfqs&status=lost`, "href")} class="bg-surface-card border border-border rounded-xl p-4 kpi-card" data-astro-cid-f7pa6bem><p class="text-xs text-text-muted" data-astro-cid-f7pa6bem>Lost Value</p><p class="text-lg font-bold text-danger mt-1" data-astro-cid-f7pa6bem>${formatINR(overviewData.lostValue) || "₹0"}</p></a></div></div><div data-astro-cid-f7pa6bem><h3 class="text-sm font-semibold text-text mb-3" data-astro-cid-f7pa6bem>Performance</h3><div class="grid grid-cols-2 lg:grid-cols-4 gap-3" data-astro-cid-f7pa6bem><div class="bg-surface-card border border-border rounded-xl p-4" data-astro-cid-f7pa6bem><p class="text-xs text-text-muted" data-astro-cid-f7pa6bem>Win Rate (Closed RFQs)</p><p class="text-2xl font-bold text-success mt-1" data-astro-cid-f7pa6bem>${overviewData.winRate}%</p><p class="text-xs text-text-muted mt-0.5" data-astro-cid-f7pa6bem>Won: ${overviewData.wonRfqs}/${overviewData.wonRfqs + overviewData.lostRfqs}</p></div><div class="bg-surface-card border border-border rounded-xl p-4" data-astro-cid-f7pa6bem><p class="text-xs text-text-muted" data-astro-cid-f7pa6bem>Loss Rate (Closed RFQs)</p><p class="text-2xl font-bold text-danger mt-1" data-astro-cid-f7pa6bem>${overviewData.lossRate}%</p><p class="text-xs text-text-muted mt-0.5" data-astro-cid-f7pa6bem>Lost: ${overviewData.lostRfqs}/${overviewData.wonRfqs + overviewData.lostRfqs}</p></div><div class="bg-surface-card border border-border rounded-xl p-4" data-astro-cid-f7pa6bem><p class="text-xs text-text-muted" data-astro-cid-f7pa6bem>Avg RFQ Value</p><p class="text-lg font-bold text-text mt-1" data-astro-cid-f7pa6bem>${formatINR(overviewData.avgValue) || "₹0"}</p></div><div class="bg-surface-card border border-border rounded-xl p-4" data-astro-cid-f7pa6bem><p class="text-xs text-text-muted" data-astro-cid-f7pa6bem>Avg Response Time</p><p class="text-2xl font-bold text-text mt-1" data-astro-cid-f7pa6bem>${overviewData.avgResponseDays >= 0 ? renderTemplate`${renderComponent($$result, "Fragment", Fragment, {}, { "default": ($$result) => renderTemplate`${overviewData.avgResponseDays}<span class="text-sm font-normal text-text-muted ml-1" data-astro-cid-f7pa6bem>days</span>` })}` : renderTemplate`<span class="text-lg text-text-muted" data-astro-cid-f7pa6bem>N/A</span>`}</p></div></div></div><div data-astro-cid-f7pa6bem><h3 class="text-sm font-semibold text-text mb-3" data-astro-cid-f7pa6bem>Recent RFQs</h3>${overviewData.recentRfqs.length === 0 ? renderTemplate`<div class="bg-surface-card border border-border rounded-xl p-6 text-center" data-astro-cid-f7pa6bem><p class="text-sm text-text-muted" data-astro-cid-f7pa6bem>No RFQs linked to this project.</p></div>` : renderTemplate`<div class="bg-surface-card border border-border rounded-xl overflow-hidden" data-astro-cid-f7pa6bem><div class="overflow-x-auto" data-astro-cid-f7pa6bem><table class="w-full text-sm" data-astro-cid-f7pa6bem><thead data-astro-cid-f7pa6bem><tr class="border-b border-border text-left" data-astro-cid-f7pa6bem><th class="px-4 py-2.5 text-xs font-medium text-text-muted" data-astro-cid-f7pa6bem>RFQ Number</th><th class="px-4 py-2.5 text-xs font-medium text-text-muted" data-astro-cid-f7pa6bem>Name</th><th class="px-4 py-2.5 text-xs font-medium text-text-muted" data-astro-cid-f7pa6bem>Status</th><th class="px-4 py-2.5 text-xs font-medium text-text-muted" data-astro-cid-f7pa6bem>Value</th><th class="px-4 py-2.5 text-xs font-medium text-text-muted" data-astro-cid-f7pa6bem>Date</th></tr></thead><tbody data-astro-cid-f7pa6bem>${overviewData.recentRfqs.map((r) => renderTemplate`<tr class="border-b border-border last:border-0 hover:bg-surface-elevated/50" data-astro-cid-f7pa6bem><td class="px-4 py-2.5" data-astro-cid-f7pa6bem><a${addAttribute(`/workspace/rfqs/${r.id}/`, "href")} class="text-primary hover:underline font-medium" data-astro-cid-f7pa6bem>${r.rfq_number}</a></td><td class="px-4 py-2.5 text-text" data-astro-cid-f7pa6bem>${r.part_name || "-"}</td><td class="px-4 py-2.5" data-astro-cid-f7pa6bem><span${addAttribute(["text-xs px-2 py-0.5 rounded-full", r.status === "won" ? "bg-success/10 text-success" : r.status === "lost" ? "bg-danger/10 text-danger" : "bg-primary/10 text-primary"], "class:list")} data-astro-cid-f7pa6bem>${statusLabel(r.status)}</span></td><td class="px-4 py-2.5 text-text" data-astro-cid-f7pa6bem>${formatINR(r.estimated_value) || "-"}</td><td class="px-4 py-2.5 text-text-muted" data-astro-cid-f7pa6bem>${(/* @__PURE__ */ new Date(r.created_at + "Z")).toLocaleDateString("en-IN", {
		day: "numeric",
		month: "short",
		year: "numeric",
		timeZone: "Asia/Kolkata"
	})}</td></tr>`)}</tbody></table></div></div>`}</div><div data-astro-cid-f7pa6bem><div class="flex items-center justify-between mb-3" data-astro-cid-f7pa6bem><h3 class="text-sm font-semibold text-text" data-astro-cid-f7pa6bem>Recent Activity</h3><a${addAttribute(`/workspace/projects/${projectId}/?tab=activity`, "href")} class="text-xs text-primary hover:underline" data-astro-cid-f7pa6bem>View Full Activity</a></div>${overviewData.recentActivity.length === 0 ? renderTemplate`<div class="bg-surface-card border border-border rounded-xl p-6 text-center" data-astro-cid-f7pa6bem><p class="text-sm text-text-muted" data-astro-cid-f7pa6bem>No activity recorded yet.</p></div>` : renderTemplate`<div class="space-y-2" data-astro-cid-f7pa6bem>${overviewData.recentActivity.map((a) => renderTemplate`<div class="bg-surface-card border border-border rounded-xl p-3.5 flex items-center gap-3" data-astro-cid-f7pa6bem><div class="w-2 h-2 rounded-full bg-primary flex-shrink-0" data-astro-cid-f7pa6bem></div><div class="flex-1 min-w-0" data-astro-cid-f7pa6bem><p class="text-sm text-text truncate" data-astro-cid-f7pa6bem>${a.description}</p><p class="text-xs text-text-muted mt-0.5" data-astro-cid-f7pa6bem>${(/* @__PURE__ */ new Date(a.created_at + "Z")).toLocaleDateString("en-IN", {
		day: "numeric",
		month: "short",
		timeZone: "Asia/Kolkata"
	})}, ${(/* @__PURE__ */ new Date(a.created_at + "Z")).toLocaleTimeString("en-IN", {
		hour: "numeric",
		minute: "2-digit",
		hour12: true,
		timeZone: "Asia/Kolkata"
	})}</p></div></div>`)}</div>`}</div></div>`}${tab === "calculations" && renderTemplate`<div data-astro-cid-f7pa6bem>${calculations?.results.length === 0 ? renderTemplate`<div class="text-center py-12 bg-surface-card border border-border rounded-xl" data-astro-cid-f7pa6bem><p class="text-text-muted text-sm" data-astro-cid-f7pa6bem>No calculations linked to this project.</p><a href="/" class="inline-block mt-3 text-sm text-primary hover:underline" data-astro-cid-f7pa6bem>Go to calculators →</a></div>` : renderTemplate`<div class="space-y-3" data-astro-cid-f7pa6bem>${calculations?.results.map((c) => renderTemplate`<div class="bg-surface-card border border-border rounded-xl p-4" data-astro-cid-f7pa6bem><div class="flex items-center justify-between" data-astro-cid-f7pa6bem><div data-astro-cid-f7pa6bem><p class="text-sm font-medium" data-astro-cid-f7pa6bem>${c.name || c.calculator_type}</p><p class="text-xs text-text-muted mt-0.5" data-astro-cid-f7pa6bem>${c.calculator_type} · ${(/* @__PURE__ */ new Date(c.created_at + "Z")).toLocaleDateString()}</p></div><a${addAttribute(`/workspace/calculations/${c.id}/`, "href")} class="text-xs text-primary hover:underline" data-astro-cid-f7pa6bem>View</a></div></div>`)}</div>`}</div>`}${tab === "rfqs" && renderTemplate`<div class="space-y-4" data-astro-cid-f7pa6bem><div class="flex flex-wrap gap-2" data-astro-cid-f7pa6bem>${[
		{
			id: "all",
			label: "All"
		},
		{
			id: "active",
			label: "Active"
		},
		{
			id: "won",
			label: "Won"
		},
		{
			id: "lost",
			label: "Lost"
		}
	].map((f) => renderTemplate`<a${addAttribute(`/workspace/projects/${projectId}/?tab=rfqs&status=${f.id}`, "href")}${addAttribute(["px-3 py-1.5 rounded-full text-xs font-medium border transition-colors", rfqStatusFilter === f.id ? "bg-primary/10 text-primary border-primary/30" : "bg-surface-card text-text-muted border-border hover:border-border-hover"], "class:list")} data-astro-cid-f7pa6bem>${f.label}</a>`)}</div>${(() => {
		const filtered = rfqStatusFilter === "all" ? rfqs?.results : rfqStatusFilter === "active" ? rfqs?.results.filter((r) => !["won", "lost"].includes(r.status)) : rfqs?.results.filter((r) => r.status === rfqStatusFilter);
		return filtered?.length === 0 ? renderTemplate`<div class="text-center py-12 bg-surface-card border border-border rounded-xl" data-astro-cid-f7pa6bem><p class="text-text-muted text-sm" data-astro-cid-f7pa6bem>No RFQs match this filter.</p>${can("rfqs", "create") && renderTemplate`<a href="/workspace/rfqs/new/" class="inline-block mt-3 text-sm text-primary hover:underline" data-astro-cid-f7pa6bem>Create an RFQ →</a>`}</div>` : renderTemplate`<div class="space-y-3" data-astro-cid-f7pa6bem>${filtered?.map((r) => renderTemplate`<a${addAttribute(`/workspace/rfqs/${r.id}/`, "href")} class="block bg-surface-card border border-border rounded-xl p-4 hover:border-border-hover transition-colors" data-astro-cid-f7pa6bem><div class="flex items-center justify-between" data-astro-cid-f7pa6bem><div data-astro-cid-f7pa6bem><p class="text-sm font-medium" data-astro-cid-f7pa6bem>${r.rfq_number}</p><p class="text-xs text-text-muted mt-0.5" data-astro-cid-f7pa6bem>${r.part_name} · ${statusLabel(r.status)}</p></div>${r.due_date && renderTemplate`<span class="text-xs text-text-muted" data-astro-cid-f7pa6bem>${new Date(r.due_date).toLocaleDateString()}</span>`}</div></a>`)}</div>`;
	})()}</div>`}${tab === "notes" && renderTemplate`<div class="space-y-4" data-astro-cid-f7pa6bem><form method="POST" class="bg-surface-card border border-border rounded-xl p-4" data-astro-cid-f7pa6bem><input type="hidden" name="action" value="add_note" data-astro-cid-f7pa6bem><textarea name="content" rows="3" required placeholder="Add a note..." class="w-full px-3 py-2.5 bg-surface-elevated border border-border rounded-lg text-sm focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary transition-colors resize-none mb-3" data-astro-cid-f7pa6bem></textarea><button type="submit" class="px-4 py-2 bg-primary hover:bg-primary-hover text-white rounded-lg text-xs font-medium transition-colors" data-astro-cid-f7pa6bem>Add Note</button></form>${notes?.results.length === 0 ? renderTemplate`<p class="text-center py-8 text-sm text-text-muted" data-astro-cid-f7pa6bem>No notes yet.</p>` : renderTemplate`<div class="space-y-3" data-astro-cid-f7pa6bem>${notes?.results.map((n) => renderTemplate`<div class="bg-surface-card border border-border rounded-xl p-4" data-astro-cid-f7pa6bem><p class="text-sm whitespace-pre-wrap" data-astro-cid-f7pa6bem>${n.content}</p><p class="text-xs text-text-muted mt-2" data-astro-cid-f7pa6bem>${(/* @__PURE__ */ new Date(n.created_at + "Z")).toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata" })} ${(/* @__PURE__ */ new Date(n.created_at + "Z")).toLocaleTimeString("en-IN", { timeZone: "Asia/Kolkata" })}</p></div>`)}</div>`}</div>`}${tab === "team" && renderTemplate`<div class="space-y-6" data-astro-cid-f7pa6bem><div class="bg-surface-card border border-border rounded-xl p-5" data-astro-cid-f7pa6bem><div class="flex items-center justify-between mb-4" data-astro-cid-f7pa6bem><h2 class="text-sm font-semibold" data-astro-cid-f7pa6bem>Project Team</h2>${!isEditingTeam && teamMappings.length > 0 && renderTemplate`<a${addAttribute(`/workspace/projects/${projectId}/?tab=team&edit=1`, "href")} class="inline-flex items-center gap-1.5 px-3 py-1.5 border border-primary/30 text-primary rounded-lg text-xs hover:bg-primary/10 transition-colors" data-astro-cid-f7pa6bem><svg class="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2" data-astro-cid-f7pa6bem><path d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" data-astro-cid-f7pa6bem></path></svg>Edit Team</a>`}</div><div class="grid grid-cols-1 sm:grid-cols-3 gap-4" data-astro-cid-f7pa6bem><div data-astro-cid-f7pa6bem><p class="text-xs text-text-muted" data-astro-cid-f7pa6bem>Departments Configured</p><p class="text-lg font-bold mt-0.5" data-astro-cid-f7pa6bem>${teamConfiguredCount} / ${teamDepartments.length}</p></div><div data-astro-cid-f7pa6bem><p class="text-xs text-text-muted" data-astro-cid-f7pa6bem>Backup Owners</p><p class="text-lg font-bold mt-0.5" data-astro-cid-f7pa6bem>${teamBackupCount} Assigned</p></div><div data-astro-cid-f7pa6bem><p class="text-xs text-text-muted" data-astro-cid-f7pa6bem>Last Updated</p><p class="text-lg font-bold mt-0.5" data-astro-cid-f7pa6bem>${teamLastUpdated ? (/* @__PURE__ */ new Date(teamLastUpdated + "Z")).toLocaleDateString("en-IN", {
		timeZone: "Asia/Kolkata",
		day: "2-digit",
		month: "short",
		year: "numeric"
	}) : "—"}</p></div></div>${teamConfiguredCount < teamDepartments.length && renderTemplate`<div class="mt-4 p-3 bg-warning/10 border border-warning/30 rounded-lg" data-astro-cid-f7pa6bem><p class="text-xs text-warning font-medium" data-astro-cid-f7pa6bem>⚠ Team Configuration Incomplete — ${teamConfiguredCount} of ${teamDepartments.length} Departments Assigned</p>${!isEditingTeam && renderTemplate`<a${addAttribute(`/workspace/projects/${projectId}/?tab=team&edit=1`, "href")} class="inline-block mt-2 text-xs text-primary hover:underline" data-astro-cid-f7pa6bem>Complete Team →</a>`}</div>`}</div>${!isEditingTeam && teamMappings.length > 0 && renderTemplate`<div class="bg-surface-card border border-border rounded-xl overflow-hidden" data-astro-cid-f7pa6bem><table class="w-full text-sm" data-astro-cid-f7pa6bem><thead data-astro-cid-f7pa6bem><tr class="border-b border-border bg-surface-elevated/50" data-astro-cid-f7pa6bem><th class="text-left py-3 px-4 text-xs font-medium text-text-muted" data-astro-cid-f7pa6bem>Department</th><th class="text-left py-3 px-4 text-xs font-medium text-text-muted" data-astro-cid-f7pa6bem>Primary Owner</th><th class="text-left py-3 px-4 text-xs font-medium text-text-muted" data-astro-cid-f7pa6bem>Backup Owner</th></tr></thead><tbody data-astro-cid-f7pa6bem>${teamMappings.map((m) => renderTemplate`<tr class="border-b border-border/50 hover:bg-surface-elevated/30 transition-colors" data-astro-cid-f7pa6bem><td class="py-3 px-4 font-medium" data-astro-cid-f7pa6bem>${m.department_name}</td><td class="py-3 px-4" data-astro-cid-f7pa6bem>${m.primary_name}</td><td class="py-3 px-4 text-text-muted" data-astro-cid-f7pa6bem>${m.backup_name || "—"}</td></tr>`)}</tbody></table></div>`}${!isEditingTeam && teamMappings.length === 0 && renderTemplate`<div class="text-center py-12 bg-surface-card border border-border rounded-xl" data-astro-cid-f7pa6bem><svg class="w-12 h-12 mx-auto text-text-muted/40" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.5" data-astro-cid-f7pa6bem><path d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0z" data-astro-cid-f7pa6bem></path></svg><p class="text-text-muted text-sm mt-4" data-astro-cid-f7pa6bem>No team configured for this project yet.</p><p class="text-text-muted text-xs mt-1" data-astro-cid-f7pa6bem>Assign department owners to enable auto-loading during RFQ creation.</p><a${addAttribute(`/workspace/projects/${projectId}/?tab=team&edit=1`, "href")} class="inline-flex items-center gap-2 mt-4 px-5 py-2.5 bg-primary hover:bg-primary-hover text-white rounded-lg text-sm font-medium transition-colors" data-astro-cid-f7pa6bem><svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2" data-astro-cid-f7pa6bem><path d="M12 6v6m0 0v6m0-6h6m-6 0H6" data-astro-cid-f7pa6bem></path></svg>Configure Team</a></div>`}${isEditingTeam && renderTemplate`<div class="bg-surface-card border border-primary/30 rounded-xl p-5" data-astro-cid-f7pa6bem><div class="flex items-center justify-between mb-4" data-astro-cid-f7pa6bem><h3 class="text-sm font-semibold" data-astro-cid-f7pa6bem>Edit Team Assignments</h3><a${addAttribute(`/workspace/projects/${projectId}/?tab=team`, "href")} class="text-xs text-text-muted hover:text-text transition-colors" data-astro-cid-f7pa6bem>Cancel</a></div><p class="text-xs text-text-muted mb-4" data-astro-cid-f7pa6bem>Assign a Primary Owner (mandatory) and optional Backup Owner for each department. Changes only affect future RFQs.</p><form method="POST" class="space-y-4" data-astro-cid-f7pa6bem><input type="hidden" name="action" value="save_team" data-astro-cid-f7pa6bem><div class="overflow-x-auto" data-astro-cid-f7pa6bem><table class="w-full text-sm" data-astro-cid-f7pa6bem><thead data-astro-cid-f7pa6bem><tr class="border-b border-border" data-astro-cid-f7pa6bem><th class="text-left py-2 pr-3 text-xs font-medium text-text-muted w-[160px]" data-astro-cid-f7pa6bem>Department</th><th class="text-left py-2 pr-3 text-xs font-medium text-text-muted" data-astro-cid-f7pa6bem>Primary Owner *</th><th class="text-left py-2 text-xs font-medium text-text-muted" data-astro-cid-f7pa6bem>Backup Owner</th></tr></thead><tbody data-astro-cid-f7pa6bem>${teamDepartments.map((dept) => {
		const existing = teamMappings.find((m) => m.department_id === dept.id);
		const deptUsers = usersForDepartment(dept);
		const primaryMismatch = existing && deptUsers.length > 0 && !deptUsers.find((u) => u.id === existing.primary_owner_id);
		return renderTemplate`<tr class="border-b border-border/50" data-astro-cid-f7pa6bem><td class="py-2.5 pr-3 font-medium text-sm" data-astro-cid-f7pa6bem>${dept.department_name}</td><td class="py-2.5 pr-3" data-astro-cid-f7pa6bem>${primaryMismatch && renderTemplate`<p class="text-xs text-warning mb-1" data-astro-cid-f7pa6bem>⚠ Current owner does not belong to ${dept.department_name}.</p>`}<select${addAttribute(`primary_${dept.id}`, "name")} required class="w-full min-w-[180px] px-2 py-1.5 bg-surface-elevated border border-border rounded-lg text-sm focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary" data-astro-cid-f7pa6bem><option value="" data-astro-cid-f7pa6bem>— Select —</option>${deptUsers.map((u) => renderTemplate`<option${addAttribute(u.id, "value")}${addAttribute(existing?.primary_owner_id === u.id, "selected")} data-astro-cid-f7pa6bem>${u.name}${u.email ? ` · ${u.email}` : ""}</option>`)}</select>${deptUsers.length === 0 && renderTemplate`<p class="text-xs text-text-muted mt-1" data-astro-cid-f7pa6bem>No users assigned to ${dept.department_name}. Add users via Settings → Team Management.</p>`}</td><td class="py-2.5" data-astro-cid-f7pa6bem><select${addAttribute(`backup_${dept.id}`, "name")} class="w-full min-w-[180px] px-2 py-1.5 bg-surface-elevated border border-border rounded-lg text-sm focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary" data-astro-cid-f7pa6bem><option value="" data-astro-cid-f7pa6bem>— None —</option>${deptUsers.map((u) => renderTemplate`<option${addAttribute(u.id, "value")}${addAttribute(existing?.backup_owner_id === u.id, "selected")} data-astro-cid-f7pa6bem>${u.name}${u.email ? ` · ${u.email}` : ""}</option>`)}</select></td></tr>`;
	})}</tbody></table></div><div class="flex gap-3 pt-2" data-astro-cid-f7pa6bem><button type="submit" class="px-5 py-2.5 bg-primary hover:bg-primary-hover text-white rounded-lg text-sm font-medium transition-colors" data-astro-cid-f7pa6bem>Save Team</button><a${addAttribute(`/workspace/projects/${projectId}/?tab=team`, "href")} class="px-5 py-2.5 border border-border rounded-lg text-sm hover:bg-surface-elevated transition-colors" data-astro-cid-f7pa6bem>Cancel</a></div></form></div>`}</div>`}${tab === "activity" && renderTemplate`<div class="space-y-4" data-astro-cid-f7pa6bem>${(() => {
		if ([
			activityCounts.project,
			activityCounts.rfq,
			activityCounts.calculation,
			activityCounts.customer
		].filter((c) => c > 0).length >= 2) return renderTemplate`<div class="flex flex-wrap gap-2" data-astro-cid-f7pa6bem>${[
			{
				id: "all",
				label: "All Activity",
				count: activityCounts.all
			},
			{
				id: "project",
				label: "Project",
				count: activityCounts.project
			},
			{
				id: "rfq",
				label: "RFQ",
				count: activityCounts.rfq
			},
			{
				id: "calculation",
				label: "Calculation",
				count: activityCounts.calculation
			},
			{
				id: "customer",
				label: "Customer",
				count: activityCounts.customer
			}
		].filter((f) => f.id === "all" || f.count > 0).map((f) => renderTemplate`<a${addAttribute(`/workspace/projects/${projectId}/?tab=activity&filter=${f.id}`, "href")}${addAttribute(["px-3 py-1.5 rounded-full text-xs font-medium border transition-colors", activityFilter === f.id ? "bg-primary/10 text-primary border-primary/30" : "bg-surface-card text-text-muted border-border hover:border-border-hover"], "class:list")} data-astro-cid-f7pa6bem>${f.label} <span class="ml-1 opacity-70" data-astro-cid-f7pa6bem>${f.count}</span></a>`)}</div>`;
		else if (activityCounts.all > 0) return renderTemplate`<p class="text-sm font-medium text-text" data-astro-cid-f7pa6bem>Activity Timeline <span class="text-text-muted" data-astro-cid-f7pa6bem>(${activityCounts.all})</span></p>`;
		return null;
	})()}${allActivities.length === 0 ? renderTemplate`<div class="text-center py-16 bg-surface-card border border-border rounded-xl" data-astro-cid-f7pa6bem><svg class="mx-auto mb-3 w-10 h-10 text-text-muted opacity-40" fill="none" stroke="currentColor" viewBox="0 0 24 24" data-astro-cid-f7pa6bem><path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" data-astro-cid-f7pa6bem></path></svg><p class="text-sm text-text-muted" data-astro-cid-f7pa6bem>No activity recorded yet.</p><p class="text-xs text-text-muted mt-1" data-astro-cid-f7pa6bem>Activities from RFQs, calculations and project updates will appear here.</p></div>` : renderTemplate`<div class="space-y-6" data-astro-cid-f7pa6bem>${dateGroups.map((group) => renderTemplate`<div data-astro-cid-f7pa6bem><p class="text-xs font-semibold text-text-muted uppercase tracking-wide mb-3 px-1" data-astro-cid-f7pa6bem>${group.label}</p><div class="space-y-2" data-astro-cid-f7pa6bem>${group.items.map((a) => renderTemplate`<div class="flex gap-3 bg-surface-card border border-border rounded-xl p-3.5" data-astro-cid-f7pa6bem><div${addAttribute(["w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0", a.type === "status_change" && a.new_status === "won" ? "bg-success/10" : a.type === "status_change" && a.new_status === "lost" ? "bg-danger/10" : a.type === "status_change" ? "bg-blue-500/10" : a.type === "won" ? "bg-success/10" : a.type === "lost" ? "bg-danger/10" : a.type === "quote_sent" ? "bg-purple-500/10" : a.type === "created" ? "bg-primary/10" : a.type === "note_added" ? "bg-warning/10" : a.source_type === "calculation" ? "bg-success/10" : a.source_type === "customer" ? "bg-purple-500/10" : "bg-primary/10"], "class:list")} data-astro-cid-f7pa6bem>${a.type === "status_change" && a.new_status === "won" && renderTemplate`<svg class="w-4 h-4 text-success" fill="none" stroke="currentColor" viewBox="0 0 24 24" data-astro-cid-f7pa6bem><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" data-astro-cid-f7pa6bem></path></svg>`}${a.type === "status_change" && a.new_status === "lost" && renderTemplate`<svg class="w-4 h-4 text-danger" fill="none" stroke="currentColor" viewBox="0 0 24 24" data-astro-cid-f7pa6bem><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M10 14l2-2m0 0l2-2m-2 2l-2-2m2 2l2 2m7-2a9 9 0 11-18 0 9 9 0 0118 0z" data-astro-cid-f7pa6bem></path></svg>`}${a.type === "status_change" && !["won", "lost"].includes(a.new_status) && renderTemplate`<svg class="w-4 h-4 text-blue-400" fill="none" stroke="currentColor" viewBox="0 0 24 24" data-astro-cid-f7pa6bem><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M7 16V4m0 0L3 8m4-4l4 4m6 0v12m0 0l4-4m-4 4l-4-4" data-astro-cid-f7pa6bem></path></svg>`}${a.type === "won" && renderTemplate`<svg class="w-4 h-4 text-success" fill="none" stroke="currentColor" viewBox="0 0 24 24" data-astro-cid-f7pa6bem><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" data-astro-cid-f7pa6bem></path></svg>`}${a.type === "lost" && renderTemplate`<svg class="w-4 h-4 text-danger" fill="none" stroke="currentColor" viewBox="0 0 24 24" data-astro-cid-f7pa6bem><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M10 14l2-2m0 0l2-2m-2 2l-2-2m2 2l2 2m7-2a9 9 0 11-18 0 9 9 0 0118 0z" data-astro-cid-f7pa6bem></path></svg>`}${a.type === "quote_sent" && renderTemplate`<svg class="w-4 h-4 text-purple-400" fill="none" stroke="currentColor" viewBox="0 0 24 24" data-astro-cid-f7pa6bem><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" data-astro-cid-f7pa6bem></path></svg>`}${a.type === "created" && renderTemplate`<svg class="w-4 h-4 text-primary" fill="none" stroke="currentColor" viewBox="0 0 24 24" data-astro-cid-f7pa6bem><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 4v16m8-8H4" data-astro-cid-f7pa6bem></path></svg>`}${a.type === "note_added" && renderTemplate`<svg class="w-4 h-4 text-warning" fill="none" stroke="currentColor" viewBox="0 0 24 24" data-astro-cid-f7pa6bem><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" data-astro-cid-f7pa6bem></path></svg>`}${![
		"status_change",
		"won",
		"lost",
		"quote_sent",
		"created",
		"note_added"
	].includes(a.type) && a.source_type === "calculation" && renderTemplate`<svg class="w-4 h-4 text-success" fill="none" stroke="currentColor" viewBox="0 0 24 24" data-astro-cid-f7pa6bem><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 7h6m0 10v-3m-3 3h.01M9 17h.01M9 14h.01M12 14h.01M15 11h.01M12 11h.01M9 11h.01M7 21h10a2 2 0 002-2V5a2 2 0 00-2-2H7a2 2 0 00-2 2v14a2 2 0 002 2z" data-astro-cid-f7pa6bem></path></svg>`}${![
		"status_change",
		"won",
		"lost",
		"quote_sent",
		"created",
		"note_added"
	].includes(a.type) && a.source_type === "customer" && renderTemplate`<svg class="w-4 h-4 text-purple-400" fill="none" stroke="currentColor" viewBox="0 0 24 24" data-astro-cid-f7pa6bem><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0z" data-astro-cid-f7pa6bem></path></svg>`}${![
		"status_change",
		"won",
		"lost",
		"quote_sent",
		"created",
		"note_added"
	].includes(a.type) && !["calculation", "customer"].includes(a.source_type) && a.source_type === "rfq" && renderTemplate`<svg class="w-4 h-4 text-primary" fill="none" stroke="currentColor" viewBox="0 0 24 24" data-astro-cid-f7pa6bem><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" data-astro-cid-f7pa6bem></path></svg>`}${![
		"status_change",
		"won",
		"lost",
		"quote_sent",
		"created",
		"note_added"
	].includes(a.type) && a.source_type === "project" && renderTemplate`<svg class="w-4 h-4 text-primary" fill="none" stroke="currentColor" viewBox="0 0 24 24" data-astro-cid-f7pa6bem><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M3 7v10a2 2 0 002 2h14a2 2 0 002-2V9a2 2 0 00-2-2h-6l-2-2H5a2 2 0 00-2 2z" data-astro-cid-f7pa6bem></path></svg>`}</div><div class="flex-1 min-w-0" data-astro-cid-f7pa6bem>${a.rfq_number && a.link && renderTemplate`<a${addAttribute(a.link, "href")} class="text-xs font-semibold text-primary hover:underline" data-astro-cid-f7pa6bem>${a.rfq_number}</a>`}${a.calc_name && a.link && !a.rfq_number && renderTemplate`<a${addAttribute(a.link, "href")} class="text-xs font-semibold text-primary hover:underline" data-astro-cid-f7pa6bem>${a.calc_name}</a>`}${a.source_type === "customer" && a.link && !a.rfq_number && renderTemplate`<a${addAttribute(a.link, "href")} class="text-xs font-semibold text-primary hover:underline" data-astro-cid-f7pa6bem>${a.customer_name}</a>`}<p class="text-sm font-medium text-text mt-0.5" data-astro-cid-f7pa6bem>${a.type === "status_change" && a.new_status === "won" ? "Won" : a.type === "status_change" && a.new_status === "lost" ? "Lost" : a.type === "status_change" ? "Status Changed" : a.type === "won" ? "Won" : a.type === "lost" ? "Lost" : a.type === "quote_sent" ? "Quote Sent" : a.type === "created" ? "Created" : a.type === "note_added" ? "Note Added" : a.type?.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase()) || "Activity"}</p>${a.type === "status_change" && a.old_status && renderTemplate`<p class="text-xs text-text-muted mt-0.5" data-astro-cid-f7pa6bem><span class="inline-flex items-center gap-1" data-astro-cid-f7pa6bem>${statusLabel(a.old_status)} <span class="text-text-muted" data-astro-cid-f7pa6bem>→</span> ${statusLabel(a.new_status)}</span></p>`}${a.description && a.type !== "status_change" && renderTemplate`<p class="text-xs text-text-muted mt-0.5" data-astro-cid-f7pa6bem>${a.description}</p>`}${(a.type === "won" || a.type === "lost" || a.type === "status_change" && ["won", "lost"].includes(a.new_status)) && renderTemplate`<div class="flex flex-wrap gap-x-3 gap-y-0.5 mt-1" data-astro-cid-f7pa6bem>${a.estimated_value && renderTemplate`<span class="text-xs text-text-muted" data-astro-cid-f7pa6bem>Value: ${formatINR(a.estimated_value)}</span>`}${a.customer_name && renderTemplate`<span class="text-xs text-text-muted" data-astro-cid-f7pa6bem>Customer: ${a.customer_name}</span>`}</div>`}${a.type === "quote_sent" && a.estimated_value && renderTemplate`<span class="text-xs text-text-muted mt-0.5 block" data-astro-cid-f7pa6bem>Quote Value: ${formatINR(a.estimated_value)}</span>`}<p class="text-xs text-text-muted mt-1.5" data-astro-cid-f7pa6bem>By ${a.user_name} · ${(/* @__PURE__ */ new Date(a.created_at + "Z")).toLocaleDateString("en-IN", {
		timeZone: "Asia/Kolkata",
		day: "numeric",
		month: "short",
		year: "numeric"
	})}, ${(/* @__PURE__ */ new Date(a.created_at + "Z")).toLocaleTimeString("en-IN", {
		timeZone: "Asia/Kolkata",
		hour: "numeric",
		minute: "2-digit",
		hour12: true
	})}</p></div></div>`)}</div></div>`)}</div>`}</div>`}</div>` })}`;
}, "C:/Sheet Metal Calculator/src/pages/workspace/projects/[id]/index.astro", void 0);
var $$file = "C:/Sheet Metal Calculator/src/pages/workspace/projects/[id]/index.astro";
var $$url = "/workspace/projects/[id]/";
//#endregion
//#region \0virtual:astro:page:src/pages/workspace/projects/[id]/index@_@astro
var page = () => _id__exports;
//#endregion
export { page };
