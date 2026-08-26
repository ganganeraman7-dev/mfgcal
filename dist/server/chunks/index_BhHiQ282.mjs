globalThis.process ??= {};
globalThis.process.env ??= {};
import { n as __exportAll } from "./rolldown-runtime_Upwk45wU.mjs";
import { _ as addAttribute, a as Fragment, d as renderTemplate, h as maybeRenderHead, i as renderComponent, v as defineScriptVars, w as createAstro } from "./server_fpG5QRiL.mjs";
import { t as createComponent } from "./compiler_CVfhnrbZ.mjs";
import { t as renderScript } from "./script_DzCPLj4K.mjs";
import { d as getTemplateSteps } from "./template-service_BnaU4rYa.mjs";
import { p as resolveAccessType } from "./rbac_CXsJaLWw.mjs";
import { t as $$WorkspaceLayout } from "./WorkspaceLayout_Kj04XMan.mjs";
import { i as loadWorkQueue, r as getDepartmentDisplayLabel, t as PRIORITY_BADGES } from "./work-queue_589Dxq3Y.mjs";
import { env } from "cloudflare:workers";
//#region src/components/Pagination.astro
createAstro("https://mfgcal.com");
var $$Pagination = createComponent(($$result, $$props, $$slots) => {
	const Astro = $$result.createAstro($$props, $$slots);
	Astro.self = $$Pagination;
	const { defaultSize = 10, sizes = [
		5,
		10,
		20
	], containerId } = Astro.props;
	const id = containerId || "pagination";
	return renderTemplate`${maybeRenderHead($$result)}<div class="flex items-center justify-between px-4 py-3 border-t border-border"${addAttribute(id, "data-pagination-controls")}${addAttribute(defaultSize, "data-default-size")}><div class="flex items-center gap-2 text-xs text-text-muted"><span>Show</span><select data-page-size class="bg-surface border border-border rounded px-2 py-1 text-xs text-text focus:outline-none focus:border-primary">${sizes.map((s) => renderTemplate`<option${addAttribute(s, "value")}${addAttribute(s === defaultSize, "selected")}>${s}</option>`)}</select><span>per page</span></div><div class="flex items-center gap-2"><span data-page-info class="text-xs text-text-muted"></span><div class="flex gap-1"><button data-page-prev class="px-2 py-1 text-xs rounded border border-border hover:bg-surface-elevated disabled:opacity-40 disabled:cursor-not-allowed text-text-muted">&larr; Prev</button><button data-page-next class="px-2 py-1 text-xs rounded border border-border hover:bg-surface-elevated disabled:opacity-40 disabled:cursor-not-allowed text-text-muted">Next &rarr;</button></div></div></div><script>(function(){${defineScriptVars({
		id,
		defaultSize
	})}
  (function() {
    const controls = document.querySelector(\`[data-pagination-controls="\${id}"]\`);
    if (!controls) return;

    const container = document.querySelector(\`[data-paginated-table="\${id}"]\`) || document.querySelector('[data-paginated-table]');
    if (!container) return;

    const rows = Array.from(container.querySelectorAll('[data-paginated-row]'));
    if (rows.length === 0) return;

    const sizeSelect = controls.querySelector('[data-page-size]');
    const info = controls.querySelector('[data-page-info]');
    const prevBtn = controls.querySelector('[data-page-prev]');
    const nextBtn = controls.querySelector('[data-page-next]');

    let pageSize = defaultSize;
    let currentPage = 0;

    function render() {
      const totalPages = Math.ceil(rows.length / pageSize);
      currentPage = Math.min(currentPage, totalPages - 1);
      if (currentPage < 0) currentPage = 0;

      const start = currentPage * pageSize;
      const end = Math.min(start + pageSize, rows.length);

      rows.forEach((row, i) => {
        row.style.display = (i >= start && i < end) ? '' : 'none';
      });

      info.textContent = \`\${start + 1}–\${end} of \${rows.length}\`;
      prevBtn.disabled = currentPage === 0;
      nextBtn.disabled = currentPage >= totalPages - 1;

      // Hide controls if all items fit in one page
      controls.style.display = rows.length <= Math.min(...Array.from(sizeSelect.options).map(o => parseInt(o.value))) ? 'none' : '';
    }

    sizeSelect.addEventListener('change', () => {
      pageSize = parseInt(sizeSelect.value);
      currentPage = 0;
      render();
    });

    prevBtn.addEventListener('click', () => { currentPage--; render(); });
    nextBtn.addEventListener('click', () => { currentPage++; render(); });

    render();
  })();
})();<\/script>`;
}, "C:/Sheet Metal Calculator/src/components/Pagination.astro", void 0);
//#endregion
//#region src/pages/workspace/queue/index.astro
var queue_exports = /* @__PURE__ */ __exportAll({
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
	if (!user.company_id) return Astro.redirect("/workspace/");
	const db = env.DB;
	const accessType = resolveAccessType(user);
	const templateSteps = await getTemplateSteps(db, user.company_id);
	const deptLabel = await getDepartmentDisplayLabel(db, user.company_id, accessType, templateSteps);
	const items = await loadWorkQueue(db, user, templateSteps);
	const overdueCount = items.filter((i) => i.sla === "Overdue" || i.sla === "Critical").length;
	function shortAction(action) {
		if (action.includes("Start Product Development")) return "Start Review";
		if (action.includes("Start") && action.includes("Review")) return "Start Review";
		if (action.includes("Manage Reviews")) return "Manage Reviews";
		if (action.includes("Consolidation")) return "Consolidate Reviews";
		if (action.includes("Prepare Pricing")) return "Prepare Pricing";
		if (action.includes("Management Approval")) return "Approve";
		if (action.includes("Generate Quotation")) return "Generate Quote";
		if (action.includes("Record Customer")) return "Record Decision";
		if (action.includes("Review")) return "Continue Review";
		return action.length > 20 ? action.slice(0, 18) + "…" : action;
	}
	function dueStatus(remainingDays) {
		if (remainingDays === null) return {
			text: "—",
			class: "text-text-muted"
		};
		if (remainingDays < -1) return {
			text: `🔴 ${Math.abs(remainingDays)}d Overdue`,
			class: "text-red-400"
		};
		if (remainingDays === -1) return {
			text: "🔴 1d Overdue",
			class: "text-red-400"
		};
		if (remainingDays === 0) return {
			text: "🟡 Due Today",
			class: "text-yellow-400"
		};
		if (remainingDays === 1) return {
			text: "🟢 1d Left",
			class: "text-green-400"
		};
		return {
			text: `🟢 ${remainingDays}d Left`,
			class: "text-green-400"
		};
	}
	function actionLabel(accessType, item) {
		const action = shortAction(item.action_required);
		if (action.includes("Start")) return "▶ Start";
		if (action.includes("Continue")) return "▶ Continue";
		if (action.includes("Review") || action.includes("Manage")) return "Review";
		if (action.includes("Approve")) return "Approve";
		if (action.includes("Consolidate")) return "Consolidate";
		return "▶ Continue";
	}
	return renderTemplate`${renderComponent($$result, "WorkspaceLayout", $$WorkspaceLayout, {
		"title": "My Work Queue",
		"user": user
	}, { "default": async ($$result) => renderTemplate`${maybeRenderHead($$result)}<div class="max-w-[1200px] mx-auto px-4 py-5 space-y-5"><!-- Header --><div class="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3"><div><h1 class="text-xl font-bold text-text">My Work Queue</h1><p class="text-xs text-text-muted mt-0.5">${deptLabel} · ${items.length} actionable item${items.length !== 1 ? "s" : ""}</p></div><div class="flex items-center gap-3 text-xs">${overdueCount > 0 && renderTemplate`<span class="px-2.5 py-1 bg-red-500/15 text-red-400 rounded-full font-medium">${overdueCount} Overdue</span>`}<span class="text-text-muted" id="refresh-timer">Auto-refresh in 60s</span></div></div>${items.length === 0 ? renderTemplate`<div class="bg-surface-card border border-border rounded-xl p-12 text-center"><p class="text-lg font-medium text-text">🎉 All caught up!</p><p class="text-sm text-text-muted mt-2">No RFQs require action from ${deptLabel} right now.</p></div>` : renderTemplate`${renderComponent($$result, "Fragment", Fragment, {}, { "default": ($$result) => renderTemplate`<div class="hidden lg:block bg-surface-card border border-border rounded-xl overflow-hidden"><table class="w-full text-sm"><thead><tr class="border-b border-border bg-surface-elevated/30"><th class="px-4 py-3 text-left text-xs font-medium text-text-muted uppercase tracking-wider w-[70px]">Priority</th><th class="px-4 py-3 text-left text-xs font-medium text-text-muted uppercase tracking-wider">RFQ</th><th class="px-4 py-3 text-left text-xs font-medium text-text-muted uppercase tracking-wider">Customer</th><th class="px-4 py-3 text-left text-xs font-medium text-text-muted uppercase tracking-wider">Current Task</th><th class="px-4 py-3 text-right text-xs font-medium text-text-muted uppercase tracking-wider w-[60px]">Age</th><th class="px-4 py-3 text-left text-xs font-medium text-text-muted uppercase tracking-wider">Due Status</th><th class="px-4 py-3 text-center text-xs font-medium text-text-muted uppercase tracking-wider w-[100px]">Action</th></tr></thead><tbody data-paginated-table="queue">${items.map((item, idx) => {
		const due = dueStatus(item.remaining_days);
		const btnLabel = actionLabel(accessType, item);
		return renderTemplate`<tr data-paginated-row${addAttribute(["hover:bg-surface/60 transition-colors", idx > 0 && "border-t border-border/50"], "class:list")} style="height: 58px;"><td class="px-4 py-3"><span${addAttribute(["px-2 py-0.5 rounded text-[10px] font-bold uppercase leading-none", PRIORITY_BADGES[item.priority] || PRIORITY_BADGES.medium], "class:list")}>${item.priority}</span></td><td class="px-4 py-3"><a${addAttribute(`/workspace/rfqs/${item.id}/`, "href")} class="font-medium text-primary hover:underline text-sm leading-tight block">${item.rfq_number}</a><span class="text-xs text-text-muted leading-tight block mt-0.5">${item.part_name || "—"}</span></td><td class="px-4 py-3 text-text-muted text-sm">${item.customer_name || "—"}</td><td class="px-4 py-3"><span class="text-sm font-medium text-text">${shortAction(item.action_required)}</span></td><td class="px-4 py-3 text-right"><span class="text-sm font-medium text-text">${item.days_in_department}<span class="text-text-muted font-normal ml-0.5">d</span></span></td><td class="px-4 py-3"><span${addAttribute(["text-sm font-medium whitespace-nowrap", due.class], "class:list")}>${due.text}</span></td><td class="px-4 py-3 text-center"><a${addAttribute(`/workspace/rfqs/${item.id}/`, "href")} class="inline-flex items-center px-3 py-1.5 bg-primary/10 text-primary hover:bg-primary/20 rounded-md text-xs font-medium transition-colors">${btnLabel}</a></td></tr>`;
	})}</tbody></table>${renderComponent($$result, "Pagination", $$Pagination, {
		"defaultSize": 10,
		"sizes": [
			5,
			10,
			20
		],
		"containerId": "queue"
	})}</div><div class="lg:hidden space-y-2">${items.map((item) => {
		const due = dueStatus(item.remaining_days);
		const btnLabel = actionLabel(accessType, item);
		return renderTemplate`<a${addAttribute(`/workspace/rfqs/${item.id}/`, "href")} class="block bg-surface-card border border-border rounded-xl p-4 hover:border-primary/30 transition-colors"><div class="flex items-start justify-between gap-3"><div class="min-w-0 flex-1"><div class="flex items-center gap-2"><span${addAttribute(["px-1.5 py-0.5 rounded text-[9px] font-bold uppercase", PRIORITY_BADGES[item.priority] || PRIORITY_BADGES.medium], "class:list")}>${item.priority}</span><span class="text-sm font-medium text-primary">${item.rfq_number}</span></div><p class="text-xs text-text-muted mt-1">${item.part_name || "—"} · ${item.customer_name || "—"}</p></div><span${addAttribute(["text-xs font-medium whitespace-nowrap shrink-0", due.class], "class:list")}>${due.text}</span></div><div class="flex items-center justify-between mt-3 pt-2 border-t border-border/50"><span class="text-xs font-medium text-text">${shortAction(item.action_required)}</span><div class="flex items-center gap-3 text-xs text-text-muted"><span>${item.days_in_department}d in dept</span><span class="px-2.5 py-1 bg-primary/10 text-primary rounded-md text-[11px] font-medium">${btnLabel}</span></div></div></a>`;
	})}</div>` })}`}</div>${renderScript($$result, "C:/Sheet Metal Calculator/src/pages/workspace/queue/index.astro?astro&type=script&index=0&lang.ts")}` })}`;
}, "C:/Sheet Metal Calculator/src/pages/workspace/queue/index.astro", void 0);
var $$file = "C:/Sheet Metal Calculator/src/pages/workspace/queue/index.astro";
var $$url = "/workspace/queue/";
//#endregion
//#region \0virtual:astro:page:src/pages/workspace/queue/index@_@astro
var page = () => queue_exports;
//#endregion
export { page };
