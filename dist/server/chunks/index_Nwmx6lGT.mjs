globalThis.process ??= {};
globalThis.process.env ??= {};
import { n as __exportAll } from "./rolldown-runtime_Upwk45wU.mjs";
import { C as renderTemplate, E as maybeRenderHead, N as createAstro, O as addAttribute, P as createComponent, b as renderComponent, v as renderScript, x as Fragment } from "./render_DgW7WSxU.mjs";
import "./compiler_-hQVi-IC.mjs";
import { t as $$WorkspaceLayout } from "./WorkspaceLayout_CxTxHlI8.mjs";
import { env } from "cloudflare:workers";
//#region src/pages/workspace/tasks/index.astro
var tasks_exports = /* @__PURE__ */ __exportAll({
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
	const db = env.DB;
	if (Astro.request.method === "POST") {
		const form = await Astro.request.formData();
		const action = form.get("action")?.toString();
		const taskId = form.get("task_id")?.toString();
		const remarks = form.get("remarks")?.toString() || "";
		const rejectCategory = form.get("reject_category")?.toString() || "";
		if (taskId && action) {
			const task = await db.prepare("SELECT * FROM rfq_department_tasks WHERE id = ? AND assigned_to = ? AND company_id = ?").bind(taskId, user.id, user.company_id).first();
			if (task) {
				if (action === "start" && task.status === "assigned") {
					await db.prepare("UPDATE rfq_department_tasks SET status = 'in_progress', updated_at = datetime('now') WHERE id = ?").bind(taskId).run();
					await db.prepare("INSERT INTO activity (id, user_id, type, entity_type, entity_id, description) VALUES (?, ?, 'status_changed', 'task', ?, ?)").bind(crypto.randomUUID(), user.id, taskId, "Task started").run();
				} else if (action === "complete" && task.status === "in_progress") {
					const { resolveAccessType } = await import("./rbac_ByeGJx0i.mjs").then((n) => n.d);
					if (resolveAccessType(user) === "manufacturing_engineering") {
						const mfgDocCount = await db.prepare("SELECT COUNT(*) as cnt FROM documents WHERE rfq_id = ? AND company_id = ? AND source_type = 'mfg_review'").bind(task.rfq_id, user.company_id).first();
						if (!mfgDocCount || mfgDocCount.cnt < 1) return Astro.redirect(`/workspace/rfqs/${task.rfq_id}?error=${encodeURIComponent("Please upload at least one Manufacturing Engineering document before submitting your review.")}`);
						const ts = (/* @__PURE__ */ new Date()).toISOString().replace("T", " ").slice(0, 19);
						await db.prepare("UPDATE documents SET is_locked = 1, updated_at = ? WHERE rfq_id = ? AND company_id = ? AND source_type = 'mfg_review' AND is_locked = 0").bind(ts, task.rfq_id, user.company_id).run();
					}
					if (resolveAccessType(user) === "tool_engineering") {
						const toolEngDocCount = await db.prepare("SELECT COUNT(*) as cnt FROM documents WHERE rfq_id = ? AND company_id = ? AND source_type = 'tool_eng_review'").bind(task.rfq_id, user.company_id).first();
						if (!toolEngDocCount || toolEngDocCount.cnt < 1) return Astro.redirect(`/workspace/rfqs/${task.rfq_id}?error=${encodeURIComponent("Please upload at least one Tool Engineering document before submitting your review.")}`);
						const ts = (/* @__PURE__ */ new Date()).toISOString().replace("T", " ").slice(0, 19);
						await db.prepare("UPDATE documents SET is_locked = 1, updated_at = ? WHERE rfq_id = ? AND company_id = ? AND source_type = 'tool_eng_review' AND is_locked = 0").bind(ts, task.rfq_id, user.company_id).run();
					}
					if (resolveAccessType(user) === "material") {
						const materialDocCount = await db.prepare("SELECT COUNT(*) as cnt FROM documents WHERE rfq_id = ? AND company_id = ? AND source_type = 'material_review'").bind(task.rfq_id, user.company_id).first();
						if (!materialDocCount || materialDocCount.cnt < 1) return Astro.redirect(`/workspace/rfqs/${task.rfq_id}?error=${encodeURIComponent("Please upload at least one Material document before submitting your review.")}`);
						const ts = (/* @__PURE__ */ new Date()).toISOString().replace("T", " ").slice(0, 19);
						await db.prepare("UPDATE documents SET is_locked = 1, updated_at = ? WHERE rfq_id = ? AND company_id = ? AND source_type = 'material_review' AND is_locked = 0").bind(ts, task.rfq_id, user.company_id).run();
					}
					if (resolveAccessType(user) === "sourcing") {
						const sourcingDocCount = await db.prepare("SELECT COUNT(*) as cnt FROM documents WHERE rfq_id = ? AND company_id = ? AND source_type = 'sourcing_review'").bind(task.rfq_id, user.company_id).first();
						if (!sourcingDocCount || sourcingDocCount.cnt < 1) return Astro.redirect(`/workspace/rfqs/${task.rfq_id}?error=${encodeURIComponent("Please upload at least one Sourcing document before submitting your review.")}`);
						const ts = (/* @__PURE__ */ new Date()).toISOString().replace("T", " ").slice(0, 19);
						await db.prepare("UPDATE documents SET is_locked = 1, updated_at = ? WHERE rfq_id = ? AND company_id = ? AND source_type = 'sourcing_review' AND is_locked = 0").bind(ts, task.rfq_id, user.company_id).run();
					}
					await db.prepare("UPDATE rfq_department_tasks SET status = 'completed', actual_completion_date = datetime('now'), remarks = ?, updated_at = datetime('now') WHERE id = ?").bind(remarks, taskId).run();
					await db.prepare("INSERT INTO activity (id, user_id, type, entity_type, entity_id, description) VALUES (?, ?, 'status_changed', 'task', ?, ?)").bind(crypto.randomUUID(), user.id, taskId, "Task completed").run();
					const { autoAdvanceIfParallelComplete } = await import("./rfq-pipeline_-jIMotaB.mjs").then((n) => n.i);
					await autoAdvanceIfParallelComplete(db, task.rfq_id, user.company_id, user.id);
				} else if (action === "clarification") {
					await db.prepare("UPDATE rfq_department_tasks SET status = 'clarification', remarks = ?, updated_at = datetime('now') WHERE id = ?").bind(remarks, taskId).run();
					await db.prepare("INSERT INTO activity (id, user_id, type, entity_type, entity_id, description) VALUES (?, ?, 'status_changed', 'task', ?, ?)").bind(crypto.randomUUID(), user.id, taskId, `Clarification requested: ${remarks}`).run();
				} else if (action === "reject") {
					await db.prepare("UPDATE rfq_department_tasks SET status = 'rejected', remarks = ?, updated_at = datetime('now') WHERE id = ?").bind(`[${rejectCategory}] ${remarks}`, taskId).run();
					await db.prepare("INSERT INTO activity (id, user_id, type, entity_type, entity_id, description) VALUES (?, ?, 'status_changed', 'task', ?, ?)").bind(crypto.randomUUID(), user.id, taskId, `Task rejected: ${rejectCategory}`).run();
				}
			}
		}
		return Astro.redirect(Astro.url.pathname + Astro.url.search);
	}
	const statusFilter = Astro.url.searchParams.get("status") || "";
	const today = (/* @__PURE__ */ new Date()).toISOString().split("T")[0];
	const { results: allTasks } = await db.prepare(`SELECT t.*, r.rfq_number, c.company_name as customer_name, d.department_name
  FROM rfq_department_tasks t
  JOIN rfqs r ON t.rfq_id = r.id
  LEFT JOIN customers c ON r.customer_id = c.id
  JOIN departments d ON t.department_id = d.id
  WHERE t.assigned_to = ? AND t.company_id = ?
  ORDER BY t.target_date ASC`).bind(user.id, user.company_id).all();
	const counts = {
		all: allTasks.length,
		assigned: 0,
		in_progress: 0,
		overdue: 0,
		completed: 0
	};
	let totalCompletionDays = 0, completedCount = 0;
	for (const t of allTasks) {
		if (t.status === "assigned") counts.assigned++;
		else if (t.status === "in_progress") counts.in_progress++;
		else if (t.status === "completed") counts.completed++;
		if (t.target_date && t.target_date < today && t.status !== "completed" && t.status !== "rejected") counts.overdue++;
		if (t.status === "completed" && t.assigned_date && t.actual_completion_date) {
			const days = Math.ceil((new Date(t.actual_completion_date).getTime() - new Date(t.assigned_date).getTime()) / 864e5);
			totalCompletionDays += days;
			completedCount++;
		}
	}
	const avgCompletion = completedCount > 0 ? Math.round(totalCompletionDays / completedCount) : 0;
	let tasks = allTasks;
	if (statusFilter === "overdue") tasks = allTasks.filter((t) => t.target_date && t.target_date < today && t.status !== "completed" && t.status !== "rejected");
	else if (statusFilter) tasks = allTasks.filter((t) => t.status === statusFilter);
	function ageDays(dateStr) {
		if (!dateStr) return "-";
		return Math.max(0, Math.ceil((Date.now() - new Date(dateStr).getTime()) / 864e5));
	}
	const tabs = [
		{
			key: "",
			label: "All",
			count: counts.all
		},
		{
			key: "assigned",
			label: "Assigned",
			count: counts.assigned
		},
		{
			key: "in_progress",
			label: "In Progress",
			count: counts.in_progress
		},
		{
			key: "overdue",
			label: "Overdue",
			count: counts.overdue
		},
		{
			key: "completed",
			label: "Completed",
			count: counts.completed
		}
	];
	const statusBadge = {
		assigned: "bg-blue-500/10 text-blue-400 border-blue-500/20",
		in_progress: "bg-amber-500/10 text-amber-400 border-amber-500/20",
		completed: "bg-emerald-500/10 text-emerald-400 border-emerald-500/20",
		overdue: "bg-red-500/10 text-red-400 border-red-500/20",
		clarification: "bg-yellow-500/10 text-yellow-400 border-yellow-500/20",
		rejected: "bg-red-500/10 text-red-300 border-red-500/20"
	};
	return renderTemplate`${renderComponent($$result, "WorkspaceLayout", $$WorkspaceLayout, {
		"title": "My Tasks",
		"user": user
	}, { "default": ($$result) => renderTemplate`${maybeRenderHead($$result)}<div class="space-y-6"><!-- Header --><h1 class="text-2xl font-bold">My Tasks</h1><!-- Status Tabs --><div class="flex gap-1 overflow-x-auto border-b border-border pb-px">${tabs.map((tab) => renderTemplate`<a${addAttribute(tab.key ? `?status=${tab.key}` : "/workspace/tasks", "href")}${addAttribute(["px-4 py-2 text-sm font-medium rounded-t-lg border-b-2 whitespace-nowrap transition-colors", statusFilter === tab.key ? "border-primary text-primary bg-primary/5" : "border-transparent text-text-muted hover:text-text hover:border-border"], "class:list")}>${tab.label} <span class="ml-1 text-xs opacity-70">(${tab.count})</span></a>`)}</div><!-- KPI Strip --><div class="grid grid-cols-2 lg:grid-cols-4 gap-4"><div class="bg-surface-card border border-border rounded-xl p-4"><p class="text-xs text-text-muted uppercase tracking-wide">Assigned</p><p class="text-2xl font-bold mt-1">${counts.assigned}</p></div><div class="bg-surface-card border border-border rounded-xl p-4"><p class="text-xs text-text-muted uppercase tracking-wide">In Progress</p><p class="text-2xl font-bold mt-1">${counts.in_progress}</p></div><div class="bg-surface-card border border-border rounded-xl p-4"><p class="text-xs text-text-muted uppercase tracking-wide">Overdue</p><p${addAttribute(["text-2xl font-bold mt-1", counts.overdue > 0 ? "text-red-400" : ""], "class:list")}>${counts.overdue}</p></div><div class="bg-surface-card border border-border rounded-xl p-4"><p class="text-xs text-text-muted uppercase tracking-wide">Avg Completion</p><p class="text-2xl font-bold mt-1">${avgCompletion} <span class="text-sm font-normal text-text-muted">days</span></p></div></div><!-- Task List -->${tasks.length === 0 ? renderTemplate`<div class="bg-surface-card border border-border rounded-xl p-12 text-center"><p class="text-text-muted">${statusFilter === "assigned" ? "You have no assigned RFQs." : statusFilter === "in_progress" ? "You have no RFQs currently in progress." : statusFilter === "overdue" ? "Great! You have no overdue RFQs." : statusFilter === "completed" ? "You haven't completed any RFQs yet." : "No tasks to display."}</p><a href="/workspace" class="text-primary text-sm hover:underline mt-2 inline-block">← Back to Dashboard</a></div>` : renderTemplate`${renderComponent($$result, "Fragment", Fragment, {}, { "default": ($$result) => renderTemplate`<div class="hidden lg:block bg-surface-card border border-border rounded-xl overflow-hidden"><table class="w-full text-sm"><thead class="border-b border-border"><tr class="text-text-muted text-xs uppercase tracking-wide"><th class="px-4 py-3 text-left font-medium">RFQ Number</th><th class="px-4 py-3 text-left font-medium">Customer</th><th class="px-4 py-3 text-left font-medium">Department</th><th class="px-4 py-3 text-left font-medium">Status</th><th class="px-4 py-3 text-left font-medium">Assigned</th><th class="px-4 py-3 text-left font-medium">Due Date</th><th class="px-4 py-3 text-left font-medium">Age</th><th class="px-4 py-3 text-left font-medium">Actions</th></tr></thead><tbody class="divide-y divide-border">${tasks.map((t) => {
		const isOverdue = t.target_date && t.target_date < today && t.status !== "completed" && t.status !== "rejected";
		const displayStatus = isOverdue && t.status !== "completed" ? "overdue" : t.status;
		return renderTemplate`<tr class="hover:bg-surface-elevated/50 transition-colors"><td class="px-4 py-3"><a${addAttribute(`/workspace/rfqs/${t.rfq_id}/`, "href")} class="text-primary hover:underline font-medium">${t.rfq_number}</a></td><td class="px-4 py-3 text-text-muted">${t.customer_name || "-"}</td><td class="px-4 py-3 text-text-muted">${t.department_name}</td><td class="px-4 py-3"><span${addAttribute(`px-2 py-0.5 rounded-full text-xs font-medium border ${statusBadge[displayStatus] || statusBadge.assigned}`, "class")}>${displayStatus.replace("_", " ")}</span></td><td class="px-4 py-3 text-text-muted">${t.assigned_date ? new Date(t.assigned_date).toLocaleDateString() : "-"}</td><td${addAttribute(["px-4 py-3", isOverdue ? "text-red-400 font-medium" : "text-text-muted"], "class:list")}>${t.target_date || "-"}</td><td class="px-4 py-3 text-text-muted">${ageDays(t.assigned_date)}</td><td class="px-4 py-3"><div class="flex items-center gap-2">${t.status === "assigned" && renderTemplate`<form method="POST" class="inline"><input type="hidden" name="task_id"${addAttribute(t.id, "value")}><button name="action" value="start" class="px-2 py-1 text-xs rounded bg-blue-500/10 text-blue-400 hover:bg-blue-500/20 transition-colors">Start</button></form>`}${t.status === "in_progress" && renderTemplate`<button type="button"${addAttribute(`complete-${t.id}`, "data-modal")} class="px-2 py-1 text-xs rounded bg-emerald-500/10 text-emerald-400 hover:bg-emerald-500/20 transition-colors">Complete</button>`}${!["completed", "rejected"].includes(t.status) && renderTemplate`<button type="button"${addAttribute(`clarify-${t.id}`, "data-modal")} class="px-2 py-1 text-xs rounded bg-yellow-500/10 text-yellow-400 hover:bg-yellow-500/20 transition-colors">Clarify</button>`}${!["completed", "rejected"].includes(t.status) && renderTemplate`<button type="button"${addAttribute(`reject-${t.id}`, "data-modal")} class="px-2 py-1 text-xs rounded bg-red-500/10 text-red-400 hover:bg-red-500/20 transition-colors">Reject</button>`}</div></td></tr>`;
	})}</tbody></table></div><div class="lg:hidden space-y-3">${tasks.map((t) => {
		const isOverdue = t.target_date && t.target_date < today && t.status !== "completed" && t.status !== "rejected";
		const displayStatus = isOverdue ? "overdue" : t.status;
		return renderTemplate`<div class="bg-surface-card border border-border rounded-xl p-4 space-y-3"><div class="flex items-center justify-between"><a${addAttribute(`/workspace/rfqs/${t.rfq_id}/`, "href")} class="text-primary hover:underline font-medium text-sm">${t.rfq_number}</a><span${addAttribute(`px-2 py-0.5 rounded-full text-xs font-medium border ${statusBadge[displayStatus] || statusBadge.assigned}`, "class")}>${displayStatus.replace("_", " ")}</span></div><div class="grid grid-cols-2 gap-2 text-xs text-text-muted"><span>Customer: ${t.customer_name || "-"}</span><span>Dept: ${t.department_name}</span><span>Due: <span${addAttribute(isOverdue ? "text-red-400" : "", "class")}>${t.target_date || "-"}</span></span><span>Age: ${ageDays(t.assigned_date)} days</span></div><div class="flex flex-wrap gap-2">${t.status === "assigned" && renderTemplate`<form method="POST" class="inline"><input type="hidden" name="task_id"${addAttribute(t.id, "value")}><button name="action" value="start" class="px-2 py-1 text-xs rounded bg-blue-500/10 text-blue-400 hover:bg-blue-500/20">Start</button></form>`}${t.status === "in_progress" && renderTemplate`<button type="button"${addAttribute(`complete-${t.id}`, "data-modal")} class="px-2 py-1 text-xs rounded bg-emerald-500/10 text-emerald-400 hover:bg-emerald-500/20">Complete</button>`}${!["completed", "rejected"].includes(t.status) && renderTemplate`<button type="button"${addAttribute(`clarify-${t.id}`, "data-modal")} class="px-2 py-1 text-xs rounded bg-yellow-500/10 text-yellow-400 hover:bg-yellow-500/20">Clarify</button>`}${!["completed", "rejected"].includes(t.status) && renderTemplate`<button type="button"${addAttribute(`reject-${t.id}`, "data-modal")} class="px-2 py-1 text-xs rounded bg-red-500/10 text-red-400 hover:bg-red-500/20">Reject</button>`}</div></div>`;
	})}</div>${tasks.map((t) => renderTemplate`${renderComponent($$result, "Fragment", Fragment, {}, { "default": ($$result) => renderTemplate`<dialog${addAttribute(`complete-${t.id}`, "id")} class="bg-surface-card border border-border rounded-xl p-6 w-full max-w-md backdrop:bg-black/50"><form method="POST" class="space-y-4"><h3 class="text-lg font-semibold">Complete Task</h3><input type="hidden" name="task_id"${addAttribute(t.id, "value")}><input type="hidden" name="action" value="complete"><label class="block"><span class="text-sm text-text-muted">Remarks</span><textarea name="remarks" rows="3" class="mt-1 w-full rounded-lg bg-surface border border-border px-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-primary" placeholder="Completion notes..."></textarea></label><div class="flex gap-2 justify-end"><button type="button" onclick="this.closest('dialog').close()" class="px-3 py-1.5 text-sm rounded-lg border border-border text-text-muted hover:bg-surface-elevated">Cancel</button><button type="submit" class="px-3 py-1.5 text-sm rounded-lg bg-emerald-600 text-white hover:bg-emerald-700">Complete</button></div></form></dialog><dialog${addAttribute(`clarify-${t.id}`, "id")} class="bg-surface-card border border-border rounded-xl p-6 w-full max-w-md backdrop:bg-black/50"><form method="POST" class="space-y-4"><h3 class="text-lg font-semibold">Request Clarification</h3><input type="hidden" name="task_id"${addAttribute(t.id, "value")}><input type="hidden" name="action" value="clarification"><label class="block"><span class="text-sm text-text-muted">Reason</span><textarea name="remarks" rows="3" required class="mt-1 w-full rounded-lg bg-surface border border-border px-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-primary" placeholder="What needs clarification?"></textarea></label><div class="flex gap-2 justify-end"><button type="button" onclick="this.closest('dialog').close()" class="px-3 py-1.5 text-sm rounded-lg border border-border text-text-muted hover:bg-surface-elevated">Cancel</button><button type="submit" class="px-3 py-1.5 text-sm rounded-lg bg-yellow-600 text-white hover:bg-yellow-700">Submit</button></div></form></dialog><dialog${addAttribute(`reject-${t.id}`, "id")} class="bg-surface-card border border-border rounded-xl p-6 w-full max-w-md backdrop:bg-black/50"><form method="POST" class="space-y-4"><h3 class="text-lg font-semibold">Reject Task</h3><input type="hidden" name="task_id"${addAttribute(t.id, "value")}><input type="hidden" name="action" value="reject"><label class="block"><span class="text-sm text-text-muted">Category</span><select name="reject_category" required class="mt-1 w-full rounded-lg bg-surface border border-border px-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-primary"><option value="">Select reason...</option><option value="insufficient_info">Insufficient Information</option><option value="wrong_department">Wrong Department</option><option value="duplicate">Duplicate Task</option><option value="not_feasible">Not Feasible</option><option value="other">Other</option></select></label><label class="block"><span class="text-sm text-text-muted">Reason</span><textarea name="remarks" rows="3" required class="mt-1 w-full rounded-lg bg-surface border border-border px-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-primary" placeholder="Explain rejection reason..."></textarea></label><div class="flex gap-2 justify-end"><button type="button" onclick="this.closest('dialog').close()" class="px-3 py-1.5 text-sm rounded-lg border border-border text-text-muted hover:bg-surface-elevated">Cancel</button><button type="submit" class="px-3 py-1.5 text-sm rounded-lg bg-red-600 text-white hover:bg-red-700">Reject</button></div></form></dialog>` })}`)}` })}`}</div>${renderScript($$result, "C:/Sheet Metal Calculator/src/pages/workspace/tasks/index.astro?astro&type=script&index=0&lang.ts")}` })}`;
}, "C:/Sheet Metal Calculator/src/pages/workspace/tasks/index.astro", void 0);
var $$file = "C:/Sheet Metal Calculator/src/pages/workspace/tasks/index.astro";
var $$url = "/workspace/tasks/";
//#endregion
//#region \0virtual:astro:page:src/pages/workspace/tasks/index@_@astro
var page = () => tasks_exports;
//#endregion
export { page };
