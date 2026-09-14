globalThis.process ??= {};
globalThis.process.env ??= {};
import { n as __exportAll } from "./rolldown-runtime_Upwk45wU.mjs";
import { _ as addAttribute, d as renderTemplate, h as maybeRenderHead, i as renderComponent, w as createAstro } from "./server_fpG5QRiL.mjs";
import { t as createComponent } from "./compiler_CVfhnrbZ.mjs";
import { t as $$WorkspaceLayout } from "./WorkspaceLayout_vltqn-pJ.mjs";
import { a as formatRfqValue, l as todayIST } from "./rfq-filters_D9WueRMs.mjs";
import { env } from "cloudflare:workers";
//#region src/pages/workspace/rfqs/pipeline.astro
var pipeline_exports = /* @__PURE__ */ __exportAll({
	default: () => $$Pipeline,
	file: () => $$file,
	prerender: () => false,
	url: () => $$url
});
createAstro("https://mfgcal.com");
var $$Pipeline = createComponent(async ($$result, $$props, $$slots) => {
	const Astro = $$result.createAstro($$props, $$slots);
	Astro.self = $$Pipeline;
	const user = Astro.locals.user;
	const can = Astro.locals.can;
	if (!can("rfqs", "view")) return Astro.redirect("/workspace/403/");
	const db = env.DB;
	const rfqs = await db.prepare("SELECT r.*, c.company_name FROM rfqs r LEFT JOIN customers c ON r.customer_id = c.id WHERE r.company_id = ? ORDER BY r.updated_at DESC").bind(user.company_id).all();
	const columns = [
		{
			id: "new",
			label: "Business Development",
			color: "blue"
		},
		{
			id: "reviewing",
			label: "Product Development",
			color: "indigo"
		},
		{
			id: "parallel_review",
			label: "Parallel Department Review",
			color: "purple"
		},
		{
			id: "consolidation",
			label: "PD Consolidation",
			color: "violet"
		},
		{
			id: "costing",
			label: "Customer Pricing",
			color: "amber"
		},
		{
			id: "management_review",
			label: "Management Review",
			color: "orange"
		},
		{
			id: "quote_ready",
			label: "Quote Ready",
			color: "cyan"
		},
		{
			id: "quote_sent",
			label: "Quote Submitted",
			color: "teal"
		},
		{
			id: "won",
			label: "Won",
			color: "green"
		},
		{
			id: "lost",
			label: "Lost",
			color: "red"
		}
	];
	const rfqsByStatus = {};
	columns.forEach((col) => {
		rfqsByStatus[col.id] = [];
	});
	rfqs.results.forEach((r) => {
		if (rfqsByStatus[r.status]) rfqsByStatus[r.status].push(r);
	});
	let deptProgressByRfq = {};
	try {
		const reviewRfqs = (rfqsByStatus["parallel_review"] || []).map((r) => r.id);
		if (reviewRfqs.length > 0) {
			const tasks = await db.prepare(`SELECT rfq_id, status FROM rfq_department_tasks WHERE rfq_id IN (${reviewRfqs.map(() => "?").join(",")}) AND company_id = ?`).bind(...reviewRfqs, user.company_id).all();
			for (const t of tasks.results || []) {
				if (!deptProgressByRfq[t.rfq_id]) deptProgressByRfq[t.rfq_id] = {
					completed: 0,
					total: 0
				};
				deptProgressByRfq[t.rfq_id].total++;
				if (t.status === "completed") deptProgressByRfq[t.rfq_id].completed++;
			}
		}
	} catch {}
	const today = todayIST();
	const priorityDots = {
		low: "bg-text-muted",
		medium: "bg-warning",
		high: "bg-orange-400",
		critical: "bg-danger"
	};
	return renderTemplate`${renderComponent($$result, "WorkspaceLayout", $$WorkspaceLayout, {
		"title": "RFQ Pipeline",
		"user": user,
		"data-astro-cid-rn3hlifq": true
	}, { "default": ($$result) => renderTemplate`${maybeRenderHead($$result)}<div class="space-y-4" data-astro-cid-rn3hlifq><div class="flex items-center justify-between" data-astro-cid-rn3hlifq><div data-astro-cid-rn3hlifq><h1 class="heading-1-workspace" data-astro-cid-rn3hlifq>RFQ Pipeline</h1><p class="text-text-muted text-sm mt-1" data-astro-cid-rn3hlifq>Workflow status monitor — stages advance automatically through workflow actions</p></div><a href="/workspace/rfqs/" class="inline-flex items-center gap-2 px-4 py-2.5 border border-border rounded-lg text-sm hover:bg-surface-card transition-colors" data-astro-cid-rn3hlifq><svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2" data-astro-cid-rn3hlifq><path d="M4 6h16M4 10h16M4 14h16M4 18h16" data-astro-cid-rn3hlifq></path></svg>List View</a></div><div class="flex gap-2 flex-wrap" id="nav-chips" data-astro-cid-rn3hlifq>${columns.map((col) => renderTemplate`<button${addAttribute(col.id, "data-target")} class="nav-chip px-3 py-1.5 text-xs font-medium rounded-full border border-border hover:border-primary hover:text-primary transition-colors" data-astro-cid-rn3hlifq>${col.label} <span class="text-text-muted ml-1" data-astro-cid-rn3hlifq>${rfqsByStatus[col.id].length}</span></button>`)}</div><div class="overflow-x-auto pb-4" id="board-scroll" data-astro-cid-rn3hlifq><div class="flex gap-3 min-w-max" data-astro-cid-rn3hlifq>${columns.map((col) => renderTemplate`<div class="w-[200px] shrink-0"${addAttribute(col.id, "data-column")} data-astro-cid-rn3hlifq><div class="flex items-center gap-2 mb-3 px-1" data-astro-cid-rn3hlifq><div${addAttribute(["w-2.5 h-2.5 rounded-full", `bg-${col.color}-500`], "class:list")} data-astro-cid-rn3hlifq></div><h3 class="text-xs font-semibold" data-astro-cid-rn3hlifq>${col.label}</h3><span class="text-xs text-text-muted ml-auto" data-astro-cid-rn3hlifq>${rfqsByStatus[col.id].length}</span></div><div class="space-y-2 min-h-[200px] p-2 rounded-xl border border-border/50 bg-surface-elevated/50" data-astro-cid-rn3hlifq>${rfqsByStatus[col.id].map((rfq) => {
		const progress = deptProgressByRfq[rfq.id];
		const daysLeft = rfq.quote_submission_due_date ? Math.round(((/* @__PURE__ */ new Date(rfq.quote_submission_due_date + "T00:00:00Z")).getTime() - (/* @__PURE__ */ new Date(today + "T00:00:00Z")).getTime()) / 864e5) : null;
		return renderTemplate`<a${addAttribute(`/workspace/rfqs/${rfq.id}/`, "href")} class="block bg-surface-card border border-border rounded-lg p-2.5 hover:border-primary/50 transition-colors" data-astro-cid-rn3hlifq><div class="flex items-center gap-1.5 mb-1" data-astro-cid-rn3hlifq><div${addAttribute(["w-1.5 h-1.5 rounded-full shrink-0", priorityDots[rfq.priority] || priorityDots.medium], "class:list")} data-astro-cid-rn3hlifq></div><span class="text-xs font-medium text-primary truncate" data-astro-cid-rn3hlifq>${rfq.rfq_number}</span></div>${rfq.part_name && renderTemplate`<p class="text-[11px] text-text truncate" data-astro-cid-rn3hlifq>${rfq.part_name}</p>`}<p class="text-[11px] text-text-muted truncate" data-astro-cid-rn3hlifq>${rfq.company_name || "—"}</p><div class="flex items-center justify-between mt-1.5 text-[10px]" data-astro-cid-rn3hlifq>${rfq.quote_submission_due_date ? renderTemplate`<span${addAttribute(["font-medium", daysLeft !== null && daysLeft < 0 ? "text-danger" : daysLeft !== null && daysLeft < 3 ? "text-warning" : "text-text-muted"], "class:list")} data-astro-cid-rn3hlifq>${(/* @__PURE__ */ new Date(rfq.quote_submission_due_date + "T00:00:00Z")).toLocaleDateString("en-IN", {
			day: "2-digit",
			month: "short"
		})}${daysLeft !== null && (daysLeft < 0 ? " 🔴" : daysLeft < 3 ? " 🟡" : "")}</span>` : renderTemplate`<span data-astro-cid-rn3hlifq></span>`}${(() => {
			const v = formatRfqValue(rfq.status, rfq.total_quote_value || rfq.estimated_value, rfq.currency_code, !!rfq.quote_submitted_at);
			return v.visible ? renderTemplate`<span class="text-text-muted"${addAttribute(v.full, "title")} data-astro-cid-rn3hlifq>${v.compact}</span>` : renderTemplate`<span data-astro-cid-rn3hlifq></span>`;
		})()}</div>${progress && progress.total > 0 && renderTemplate`<div class="mt-1.5" data-astro-cid-rn3hlifq><div class="text-[10px] text-text-muted mb-0.5" data-astro-cid-rn3hlifq>${progress.completed}/${progress.total} Depts</div><div class="w-full h-1 bg-surface rounded-full" data-astro-cid-rn3hlifq><div class="h-full bg-primary rounded-full"${addAttribute(`width:${Math.round(progress.completed / progress.total * 100)}%`, "style")} data-astro-cid-rn3hlifq></div></div></div>`}</a>`;
	})}</div></div>`)}</div></div></div><script>
    (function() {
      const board = document.getElementById('board-scroll');
      const chips = document.querySelectorAll('#nav-chips .nav-chip');
      let currentIdx = 0;
      function scrollToCol(idx) { const cols = document.querySelectorAll('[data-column]'); idx = Math.max(0, Math.min(cols.length-1, idx)); currentIdx = idx; cols[idx]?.scrollIntoView({behavior:'smooth', inline:'start', block:'nearest'}); chips.forEach((c,i) => c.classList.toggle('active', i===idx)); }
      chips.forEach((btn,i) => btn.addEventListener('click', () => scrollToCol(i)));
      if (chips[0]) chips[0].classList.add('active');
    })();
  <\/script>` })}`;
}, "C:/Sheet Metal Calculator/src/pages/workspace/rfqs/pipeline.astro", void 0);
var $$file = "C:/Sheet Metal Calculator/src/pages/workspace/rfqs/pipeline.astro";
var $$url = "/workspace/rfqs/pipeline/";
//#endregion
//#region \0virtual:astro:page:src/pages/workspace/rfqs/pipeline@_@astro
var page = () => pipeline_exports;
//#endregion
export { page };
