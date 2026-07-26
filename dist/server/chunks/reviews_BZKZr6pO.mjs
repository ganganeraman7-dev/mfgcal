globalThis.process ??= {};
globalThis.process.env ??= {};
import { n as __exportAll } from "./rolldown-runtime_Upwk45wU.mjs";
import { _ as addAttribute, a as Fragment, d as renderTemplate, h as maybeRenderHead, i as renderComponent, w as createAstro } from "./server_fpG5QRiL.mjs";
import { t as createComponent } from "./compiler_CVfhnrbZ.mjs";
import { t as $$WorkspaceLayout } from "./WorkspaceLayout_CyPCMqYm.mjs";
import { a as formatRfqValue, c as ownerGroupInClause, i as WORKFLOW_OWNER_GROUPS, u as todayIST } from "./rfq-filters_CULXFipV.mjs";
import { env } from "cloudflare:workers";
//#region src/pages/workspace/rfqs/reviews.astro
var reviews_exports = /* @__PURE__ */ __exportAll({
	default: () => $$Reviews,
	file: () => $$file,
	prerender: () => false,
	url: () => $$url
});
createAstro("https://mfgcal.com");
var $$Reviews = createComponent(async ($$result, $$props, $$slots) => {
	const Astro = $$result.createAstro($$props, $$slots);
	Astro.self = $$Reviews;
	const user = Astro.locals.user;
	const can = Astro.locals.can;
	if (!can("rfqs", "view")) return Astro.redirect("/workspace/403/");
	const db = env.DB;
	const today = todayIST();
	const PARALLEL = WORKFLOW_OWNER_GROUPS.parallel_review;
	const rfqs = (await db.prepare(`SELECT r.id, r.rfq_number, r.part_name, r.status, r.priority, r.estimated_value, r.currency_code, r.updated_at, c.company_name AS customer_name
   FROM rfqs r LEFT JOIN customers c ON r.customer_id = c.id
   WHERE r.company_id = ? AND ${ownerGroupInClause(PARALLEL, "r.status")}
   ORDER BY r.updated_at ASC`).bind(user.company_id).all()).results || [];
	const rfqIds = rfqs.map((r) => r.id);
	const tasksByRfq = {};
	const deptOrder = {};
	if (rfqIds.length > 0) {
		const placeholders = rfqIds.map(() => "?").join(",");
		try {
			const res = await db.prepare(`SELECT dt.rfq_id, dt.status, dt.assigned_date, dt.target_date,
              dt.actual_completion_date AS completed_date,
              d.department_name, COALESCE(d.sort_order, 999) AS sort_order
       FROM rfq_department_tasks dt JOIN departments d ON dt.department_id = d.id
       WHERE dt.company_id = ? AND dt.rfq_id IN (${placeholders})`).bind(user.company_id, ...rfqIds).all();
			for (const t of res.results || []) {
				(tasksByRfq[t.rfq_id] ||= []).push(t);
				if (!(t.department_name in deptOrder)) deptOrder[t.department_name] = Number(t.sort_order) || 999;
			}
		} catch (_) {}
		const REVIEW_LABELS = {
			manufacturing_engineering: "Manufacturing Engineering",
			tool_engineering: "Tool Engineering",
			material: "Material",
			sourcing: "Sourcing",
			quality: "Quality"
		};
		try {
			const res = await db.prepare(`SELECT rfq_id, review_type, status, completed_at AS completed_date, created_at AS assigned_date
       FROM rfq_parallel_reviews WHERE rfq_id IN (${placeholders})`).bind(...rfqIds).all();
			for (const r of res.results || []) {
				if (tasksByRfq[r.rfq_id]?.length) continue;
				const name = REVIEW_LABELS[r.review_type] || r.review_type;
				(tasksByRfq[r.rfq_id] ||= []).push({
					rfq_id: r.rfq_id,
					status: r.status,
					assigned_date: r.assigned_date,
					target_date: null,
					completed_date: r.completed_date,
					department_name: name,
					sort_order: 500
				});
				if (!(name in deptOrder)) deptOrder[name] = 500;
			}
		} catch (_) {}
	}
	const allDepts = Object.keys(deptOrder).sort((a, b) => deptOrder[a] - deptOrder[b] || a.localeCompare(b));
	const dateOnly = (s) => s ? s.slice(0, 10) : null;
	const daysSince = (s) => {
		const d = dateOnly(s);
		if (!d) return null;
		const ms = (/* @__PURE__ */ new Date(today + "T00:00:00Z")).getTime() - (/* @__PURE__ */ new Date(d + "T00:00:00Z")).getTime();
		if (Number.isNaN(ms)) return null;
		return Math.max(0, Math.floor(ms / 864e5));
	};
	const fmtDate = (s) => {
		const d = dateOnly(s);
		if (!d) return "—";
		return (/* @__PURE__ */ new Date(d + "T00:00:00Z")).toLocaleDateString("en-IN", {
			day: "2-digit",
			month: "short",
			year: "numeric",
			timeZone: "UTC"
		});
	};
	const isDone = (status) => status === "completed";
	const rows = rfqs.map((r) => {
		const tasks = tasksByRfq[r.id] || [];
		const byDept = {};
		for (const t of tasks) byDept[t.department_name] = t;
		const completed = tasks.filter((t) => isDone(t.status)).length;
		const total = tasks.length;
		const pending = tasks.filter((t) => !isDone(t.status));
		let blocking = null;
		for (const t of pending) {
			if (!blocking) {
				blocking = t;
				continue;
			}
			const bt = dateOnly(blocking.target_date), tt = dateOnly(t.target_date);
			const bOver = bt && bt < today, tOver = tt && tt < today;
			if (tOver && (!bOver || bt && tt && tt < bt)) {
				blocking = t;
				continue;
			}
			if (!bOver && !tOver) {
				const ba = dateOnly(blocking.assigned_date) || "9999";
				if ((dateOnly(t.assigned_date) || "9999") < ba) blocking = t;
			}
		}
		const waitingSince = dateOnly(blocking?.assigned_date) || pending.map((t) => dateOnly(t.assigned_date)).filter(Boolean).sort()[0] || dateOnly(r.updated_at);
		const daysWaiting = daysSince(waitingSince);
		const value = formatRfqValue(r.status, r.total_quote_value || r.estimated_value, r.currency_code, !!r.quote_submitted_at);
		return {
			r,
			byDept,
			completed,
			total,
			blocking,
			waitingSince,
			daysWaiting,
			value,
			hasData: total > 0
		};
	});
	const priorityDot = {
		low: "bg-text-muted",
		medium: "bg-warning",
		high: "bg-orange-400",
		critical: "bg-danger"
	};
	return renderTemplate`${renderComponent($$result, "WorkspaceLayout", $$WorkspaceLayout, {
		"title": "Parallel Reviews",
		"user": user
	}, { "default": ($$result) => renderTemplate`${maybeRenderHead($$result)}<div class="space-y-4 sm:space-y-6"><!-- Header --><div class="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4"><div><h1 class="heading-1-workspace">Parallel Reviews Monitor</h1><p class="text-text-muted text-sm mt-1">${rfqs.length} RFQ${rfqs.length !== 1 ? "s" : ""} in parallel department review — live progress, blocking department and waiting time.</p></div><a href="/workspace/rfqs/" class="inline-flex items-center gap-2 px-4 py-2.5 border border-border rounded-lg text-sm hover:bg-surface-card transition-colors"><svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path d="M4 6h16M4 10h16M4 14h16M4 18h16"></path></svg>All RFQs</a></div>${rfqs.length === 0 ? renderTemplate`<div class="text-center py-16 bg-surface-card border border-border rounded-xl"><div class="w-16 h-16 bg-surface-elevated rounded-full flex items-center justify-center mx-auto mb-4"><svg class="w-8 h-8 text-text-muted" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.5"><path d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z"></path></svg></div><p class="text-text-muted">No RFQs are in parallel department review right now.</p></div>` : renderTemplate`${renderComponent($$result, "Fragment", Fragment, {}, { "default": ($$result) => renderTemplate`<div class="hidden lg:block overflow-x-auto bg-surface-card border border-border rounded-xl"><table class="w-full text-xs"><thead><tr class="border-b border-border text-left text-text-muted bg-surface-elevated/50"><th class="px-3 py-2.5 font-medium">RFQ</th><th class="px-3 py-2.5 font-medium">Customer</th><th class="px-3 py-2.5 font-medium text-center">Progress</th>${allDepts.map((d) => renderTemplate`<th class="px-3 py-2.5 font-medium text-center whitespace-nowrap">${d}</th>`)}<th class="px-3 py-2.5 font-medium">Current Blocking Dept</th><th class="px-3 py-2.5 font-medium whitespace-nowrap">Waiting Since</th><th class="px-3 py-2.5 font-medium text-center whitespace-nowrap">Days Waiting</th><th class="px-3 py-2.5 font-medium text-right">Value</th></tr></thead><tbody class="divide-y divide-border">${rows.map(({ r, byDept, completed, total, blocking, waitingSince, daysWaiting, value, hasData }) => renderTemplate`<tr class="hover:bg-surface-elevated/40 transition-colors"><td class="px-3 py-2.5"><div class="flex items-center gap-1.5"><span${addAttribute(["w-1.5 h-1.5 rounded-full shrink-0", priorityDot[r.priority] || priorityDot.medium], "class:list")}></span><a${addAttribute(`/workspace/rfqs/${r.id}/`, "href")} class="font-medium text-primary hover:underline whitespace-nowrap">${r.rfq_number}</a></div><p class="text-[10px] text-text-muted truncate max-w-[140px] mt-0.5">${r.part_name || "—"}</p></td><td class="px-3 py-2.5 text-text-muted truncate max-w-[130px]">${r.customer_name || "—"}</td><td class="px-3 py-2.5 text-center whitespace-nowrap">${hasData ? renderTemplate`<span${addAttribute(["font-medium", completed === total ? "text-green-400" : "text-text"], "class:list")}>${completed}/${total}</span>` : renderTemplate`<span class="text-text-muted">—</span>`}</td>${allDepts.map((d) => {
		const t = byDept[d];
		if (!t) return renderTemplate`<td class="px-3 py-2.5 text-center text-text-muted/40">—</td>`;
		const done = t.status === "completed";
		return renderTemplate`<td class="px-3 py-2.5 text-center"><span${addAttribute(["inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[10px] font-medium whitespace-nowrap", done ? "bg-green-500/15 text-green-400" : t.status === "in_progress" ? "bg-blue-500/15 text-blue-400" : "bg-amber-500/15 text-amber-400"], "class:list")}>${done ? "✓ Completed" : t.status === "in_progress" ? "● Pending" : "⏳ Pending"}</span></td>`;
	})}<td class="px-3 py-2.5">${blocking ? renderTemplate`<span class="inline-flex items-center gap-1.5 font-medium text-amber-400 whitespace-nowrap"><span class="w-2 h-2 rounded-full bg-amber-400 animate-pulse"></span>${blocking.department_name}</span>` : total > 0 ? renderTemplate`<span class="text-green-400 font-medium">All complete</span>` : renderTemplate`<span class="text-text-muted">—</span>`}</td><td class="px-3 py-2.5 text-text-muted whitespace-nowrap">${fmtDate(waitingSince)}</td><td class="px-3 py-2.5 text-center whitespace-nowrap">${daysWaiting === null ? renderTemplate`<span class="text-text-muted">—</span>` : renderTemplate`<span${addAttribute(["font-semibold", daysWaiting >= 7 ? "text-danger" : daysWaiting >= 3 ? "text-warning" : "text-text"], "class:list")}>${daysWaiting}d</span>`}</td><td class="px-3 py-2.5 text-right font-medium">${value.visible ? renderTemplate`<span${addAttribute(value.full, "title")}>${value.compact}</span>` : renderTemplate`<span class="text-text-muted" title="RFQ Value is hidden until the quotation is Quote Ready">—</span>`}</td></tr>`)}</tbody></table></div><div class="space-y-3 lg:hidden">${rows.map(({ r, byDept, completed, total, blocking, waitingSince, daysWaiting, hasData }) => renderTemplate`<div class="bg-surface-card border border-border rounded-lg p-4"><div class="flex items-start justify-between gap-2"><div class="min-w-0"><a${addAttribute(`/workspace/rfqs/${r.id}/`, "href")} class="font-medium text-primary text-sm hover:underline">${r.rfq_number}</a><p class="text-sm truncate mt-0.5">${r.part_name || "—"}</p>${r.customer_name && renderTemplate`<p class="text-xs text-text-muted mt-0.5">${r.customer_name}</p>`}</div>${hasData && renderTemplate`<span${addAttribute(["text-[11px] font-medium rounded-md px-2 py-0.5 shrink-0", completed === total ? "bg-green-500/15 text-green-400" : "bg-surface-elevated text-text-muted"], "class:list")}>${completed}/${total} done</span>`}</div><div class="mt-3 flex flex-wrap gap-1.5">${allDepts.filter((d) => byDept[d]).map((d) => {
		const done = byDept[d].status === "completed";
		return renderTemplate`<span${addAttribute(["inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[10px] font-medium", done ? "bg-green-500/15 text-green-400" : "bg-amber-500/15 text-amber-400"], "class:list")}>${done ? "✓" : "⏳"} ${d}</span>`;
	})}</div><div class="mt-3 grid grid-cols-3 gap-2 text-xs border-t border-border pt-2"><div><span class="text-text-muted block">Blocking</span><span class="font-medium text-amber-400">${blocking ? blocking.department_name : total > 0 ? "All complete" : "—"}</span></div><div><span class="text-text-muted block">Waiting Since</span><span class="font-medium">${fmtDate(waitingSince)}</span></div><div><span class="text-text-muted block">Days Waiting</span><span${addAttribute(["font-semibold", daysWaiting !== null && daysWaiting >= 7 ? "text-danger" : daysWaiting !== null && daysWaiting >= 3 ? "text-warning" : ""], "class:list")}>${daysWaiting === null ? "—" : `${daysWaiting}d`}</span></div></div></div>`)}</div>` })}`}</div>` })}`;
}, "C:/Sheet Metal Calculator/src/pages/workspace/rfqs/reviews.astro", void 0);
var $$file = "C:/Sheet Metal Calculator/src/pages/workspace/rfqs/reviews.astro";
var $$url = "/workspace/rfqs/reviews/";
//#endregion
//#region \0virtual:astro:page:src/pages/workspace/rfqs/reviews@_@astro
var page = () => reviews_exports;
//#endregion
export { page };
