globalThis.process ??= {};
globalThis.process.env ??= {};
import { n as __exportAll } from "./rolldown-runtime_Upwk45wU.mjs";
import { _ as addAttribute, a as Fragment, d as renderTemplate, h as maybeRenderHead, i as renderComponent, w as createAstro } from "./server_fpG5QRiL.mjs";
import { t as createComponent } from "./compiler_CVfhnrbZ.mjs";
import { t as renderScript } from "./script_DzCPLj4K.mjs";
import { o as getDepartmentLabelsMap } from "./template-service_BnaU4rYa.mjs";
import { i as can, l as canViewFinancials, m as resolveAccessType, s as canViewAllRfqs, u as getWorkflowRole } from "./rbac_CovylN5n.mjs";
import { t as $$WorkspaceLayout } from "./WorkspaceLayout_vltqn-pJ.mjs";
import { n as formatCompactCurrency } from "./currency_CizZX6rH.mjs";
import { a as formatRfqValue, l as todayIST, r as SQL, t as DATE_NOW_IST } from "./rfq-filters_D9WueRMs.mjs";
import { t as getAuthorizedRfqScope } from "./rfq-scope_DXu-VxRT.mjs";
import { r as getStageLabel } from "./rfq-pipeline_mB9qz-wk.mjs";
import { env } from "cloudflare:workers";
//#region src/components/RfqKpiCards.astro
createAstro("https://mfgcal.com");
var $$RfqKpiCards = createComponent(($$result, $$props, $$slots) => {
	const Astro = $$result.createAstro($$props, $$slots);
	Astro.self = $$RfqKpiCards;
	const { kpiMode, metrics, defaultCurrency, yearFilter } = Astro.props;
	const cc = (v) => formatCompactCurrency(v, defaultCurrency);
	return renderTemplate`${maybeRenderHead($$result)}<div class="grid grid-cols-2 lg:grid-cols-5 gap-3">${kpiMode === "status_open" && renderTemplate`${renderComponent($$result, "Fragment", Fragment, {}, { "default": ($$result) => renderTemplate`<div class="bg-surface-card border border-border rounded-lg p-3 sm:p-4"><p class="text-text-muted text-xs">Open RFQs</p><p class="text-xl font-semibold mt-1">${metrics.totalRfqs}</p></div><div class="bg-surface-card border border-border rounded-lg p-3 sm:p-4"><p class="text-text-muted text-xs">Open RFQ Value</p><p class="text-xl font-semibold mt-1"><span${addAttribute(cc(metrics.pipelineValue).full, "title")}>${cc(metrics.pipelineValue).compact}</span></p></div><div class="bg-surface-card border border-border rounded-lg p-3 sm:p-4"><p class="text-text-muted text-xs">Due This Week</p><p class="text-xl font-semibold mt-1">${metrics.dueThisWeekCount}</p></div><div class="bg-surface-card border border-border rounded-lg p-3 sm:p-4"><p class="text-text-muted text-xs">Overdue Open RFQs</p><p${addAttribute(["text-xl font-semibold mt-1", metrics.overdueCount > 0 ? "text-danger" : ""], "class:list")}>${metrics.overdueCount}</p></div><div class="bg-surface-card border border-border rounded-lg p-3 sm:p-4"><p class="text-text-muted text-xs">Avg RFQ Value</p><p class="text-xl font-semibold mt-1"><span${addAttribute(cc(metrics.avgRfqValue).full, "title")}>${cc(metrics.avgRfqValue).compact}</span></p></div>` })}`}${kpiMode === "status_won" && renderTemplate`${renderComponent($$result, "Fragment", Fragment, {}, { "default": ($$result) => renderTemplate`<div class="bg-surface-card border border-success/30 rounded-lg p-3 sm:p-4"><p class="text-text-muted text-xs">Won RFQs</p><p class="text-xl font-semibold mt-1 text-success">${metrics.wonCount}</p></div><div class="bg-surface-card border border-success/30 rounded-lg p-3 sm:p-4"><p class="text-text-muted text-xs">Revenue Won</p><p class="text-xl font-semibold mt-1 text-success"><span${addAttribute(cc(metrics.revenueWon).full, "title")}>${cc(metrics.revenueWon).compact}</span></p></div><div class="bg-surface-card border border-border rounded-lg p-3 sm:p-4"><p class="text-text-muted text-xs">Average Won Value</p><p class="text-xl font-semibold mt-1"><span${addAttribute(cc(metrics.avgRfqValue).full, "title")}>${cc(metrics.avgRfqValue).compact}</span></p></div><div class="bg-surface-card border border-border rounded-lg p-3 sm:p-4"><p class="text-text-muted text-xs">Win Rate</p><p class="text-xl font-semibold mt-1">${metrics.winRate}%</p></div><div class="bg-surface-card border border-border rounded-lg p-3 sm:p-4"><p class="text-text-muted text-xs">Avg Sales Cycle</p><p class="text-xl font-semibold mt-1">${metrics.avgTurnaround} Days</p></div>` })}`}${kpiMode === "status_lost" && renderTemplate`${renderComponent($$result, "Fragment", Fragment, {}, { "default": ($$result) => renderTemplate`<div class="bg-surface-card border border-danger/30 rounded-lg p-3 sm:p-4"><p class="text-text-muted text-xs">Lost RFQs</p><p class="text-xl font-semibold mt-1 text-danger">${metrics.lostCount}</p></div><div class="bg-surface-card border border-danger/30 rounded-lg p-3 sm:p-4"><p class="text-text-muted text-xs">Revenue Lost</p><p class="text-xl font-semibold mt-1 text-danger"><span${addAttribute(cc(metrics.revenueLost).full, "title")}>${cc(metrics.revenueLost).compact}</span></p></div><div class="bg-surface-card border border-border rounded-lg p-3 sm:p-4"><p class="text-text-muted text-xs">Average Lost Value</p><p class="text-xl font-semibold mt-1"><span${addAttribute(cc(metrics.avgRfqValue).full, "title")}>${cc(metrics.avgRfqValue).compact}</span></p></div><div class="bg-surface-card border border-border rounded-lg p-3 sm:p-4"><p class="text-text-muted text-xs">Loss Rate</p><p class="text-xl font-semibold mt-1">${metrics.lossRate}%</p></div><div class="bg-surface-card border border-border rounded-lg p-3 sm:p-4"><p class="text-text-muted text-xs">Avg Sales Cycle</p><p class="text-xl font-semibold mt-1">${metrics.avgDaysToLoss} Days</p></div>` })}`}${kpiMode === "customer" && renderTemplate`${renderComponent($$result, "Fragment", Fragment, {}, { "default": ($$result) => renderTemplate`<div class="bg-surface-card border border-primary/30 rounded-lg p-3 sm:p-4"><p class="text-text-muted text-xs">Total RFQs</p><p class="text-xl font-semibold mt-1 text-primary">${metrics.totalRfqs}</p></div><div class="bg-surface-card border border-border rounded-lg p-3 sm:p-4"><p class="text-text-muted text-xs">Active RFQs</p><p class="text-xl font-semibold mt-1">${metrics.openCount}</p></div><div class="bg-surface-card border border-success/30 rounded-lg p-3 sm:p-4"><p class="text-text-muted text-xs">Won RFQs</p><p class="text-xl font-semibold mt-1 text-success">${metrics.wonCount}</p></div><div class="bg-surface-card border border-border rounded-lg p-3 sm:p-4"><p class="text-text-muted text-xs">Win Rate</p><p class="text-xl font-semibold mt-1">${metrics.winRate}%</p></div><div class="bg-surface-card border border-border rounded-lg p-3 sm:p-4"><p class="text-text-muted text-xs">Total Business Value</p><p class="text-xl font-semibold mt-1"><span${addAttribute(cc(metrics.totalValue).full, "title")}>${cc(metrics.totalValue).compact}</span></p></div>` })}`}${kpiMode === "due_overdue" && renderTemplate`${renderComponent($$result, "Fragment", Fragment, {}, { "default": ($$result) => renderTemplate`<div class="bg-surface-card border border-danger/30 rounded-lg p-3 sm:p-4"><p class="text-text-muted text-xs">Overdue RFQs</p><p${addAttribute(["text-xl font-semibold mt-1", metrics.totalRfqs > 0 ? "text-danger" : ""], "class:list")}>${metrics.totalRfqs}</p></div><div class="bg-surface-card border border-border rounded-lg p-3 sm:p-4"><p class="text-text-muted text-xs">Overdue Value</p><p class="text-xl font-semibold mt-1"><span${addAttribute(cc(metrics.overdueValue).full, "title")}>${cc(metrics.overdueValue).compact}</span></p></div><div class="bg-surface-card border border-border rounded-lg p-3 sm:p-4"><p class="text-text-muted text-xs">Avg Days Overdue</p><p class="text-xl font-semibold mt-1">${metrics.avgDaysOverdue} Days</p></div><div class="bg-surface-card border border-danger/30 rounded-lg p-3 sm:p-4"><p class="text-text-muted text-xs" title="Due within next 2 days">Critical Overdue</p><p${addAttribute(["text-xl font-semibold mt-1", metrics.criticalOverdue > 0 ? "text-danger" : ""], "class:list")}>${metrics.criticalOverdue}</p></div><div class="bg-surface-card border border-border rounded-lg p-3 sm:p-4"><p class="text-text-muted text-xs">Oldest Overdue</p><p class="text-xl font-semibold mt-1">${metrics.oldestOverdueDays} Days</p></div>` })}`}${kpiMode === "due_this_week" && renderTemplate`${renderComponent($$result, "Fragment", Fragment, {}, { "default": ($$result) => renderTemplate`<div class="bg-surface-card border border-warning/30 rounded-lg p-3 sm:p-4"><p class="text-text-muted text-xs">Due This Week</p><p class="text-xl font-semibold mt-1">${metrics.totalRfqs}</p></div><div class="bg-surface-card border border-border rounded-lg p-3 sm:p-4"><p class="text-text-muted text-xs">Overdue RFQs</p><p${addAttribute(["text-xl font-semibold mt-1", metrics.overdueCount > 0 ? "text-danger" : ""], "class:list")}>${metrics.overdueCount}</p></div><div class="bg-surface-card border border-border rounded-lg p-3 sm:p-4"><p class="text-text-muted text-xs">Avg Days Remaining</p><p class="text-xl font-semibold mt-1">${metrics.avgDaysRemaining} Days</p></div><div class="bg-surface-card border border-border rounded-lg p-3 sm:p-4"><p class="text-text-muted text-xs" title="Due within next 2 days">Critical Due RFQs</p><p${addAttribute(["text-xl font-semibold mt-1", metrics.criticalDue > 0 ? "text-danger" : ""], "class:list")}>${metrics.criticalDue}</p></div><div class="bg-surface-card border border-border rounded-lg p-3 sm:p-4"><p class="text-text-muted text-xs">Due Value</p><p class="text-xl font-semibold mt-1"><span${addAttribute(cc(metrics.dueValue).full, "title")}>${cc(metrics.dueValue).compact}</span></p></div>` })}`}${kpiMode === "priority" && renderTemplate`${renderComponent($$result, "Fragment", Fragment, {}, { "default": ($$result) => renderTemplate`<div class="bg-surface-card border border-orange-500/30 rounded-lg p-3 sm:p-4"><p class="text-text-muted text-xs">${metrics.totalRfqs === metrics.openCount ? "Total" : "Total"} RFQs</p><p class="text-xl font-semibold mt-1">${metrics.totalRfqs}</p></div><div class="bg-surface-card border border-border rounded-lg p-3 sm:p-4"><p class="text-text-muted text-xs">Active RFQs</p><p class="text-xl font-semibold mt-1">${metrics.openCount}</p></div><a href="/workspace/rfqs/?filter=pipeline" class="bg-surface-card border border-border rounded-lg p-3 sm:p-4 cursor-pointer hover:border-primary/50 hover:bg-surface-elevated transition-colors"><p class="text-text-muted text-xs">Pipeline Value</p><p class="text-xl font-semibold mt-1"><span${addAttribute(cc(metrics.pipelineValue).full, "title")}>${cc(metrics.pipelineValue).compact}</span></p></a><div class="bg-surface-card border border-border rounded-lg p-3 sm:p-4"><p class="text-text-muted text-xs">Overdue RFQs</p><p${addAttribute(["text-xl font-semibold mt-1", metrics.overdueCount > 0 ? "text-danger" : ""], "class:list")}>${metrics.overdueCount}</p></div><div class="bg-surface-card border border-border rounded-lg p-3 sm:p-4"><p class="text-text-muted text-xs">Win Rate</p><p class="text-xl font-semibold mt-1">${metrics.winRate}%</p></div>` })}`}${kpiMode === "value" && renderTemplate`${renderComponent($$result, "Fragment", Fragment, {}, { "default": ($$result) => renderTemplate`<div class="bg-surface-card border border-border rounded-lg p-3 sm:p-4"><p class="text-text-muted text-xs">RFQ Count</p><p class="text-xl font-semibold mt-1">${metrics.totalRfqs}</p></div><div class="bg-surface-card border border-border rounded-lg p-3 sm:p-4"><p class="text-text-muted text-xs">Total Value</p><p class="text-xl font-semibold mt-1"><span${addAttribute(cc(metrics.totalValue).full, "title")}>${cc(metrics.totalValue).compact}</span></p></div><div class="bg-surface-card border border-border rounded-lg p-3 sm:p-4"><p class="text-text-muted text-xs">Average Value</p><p class="text-xl font-semibold mt-1"><span${addAttribute(cc(metrics.avgValue).full, "title")}>${cc(metrics.avgValue).compact}</span></p></div><div class="bg-surface-card border border-border rounded-lg p-3 sm:p-4"><p class="text-text-muted text-xs">Win Rate</p><p class="text-xl font-semibold mt-1">${metrics.winRate}%</p></div><div class="bg-surface-card border border-border rounded-lg p-3 sm:p-4"><p class="text-text-muted text-xs">Largest RFQ</p><p class="text-xl font-semibold mt-1"><span${addAttribute(cc(metrics.largestRfq).full, "title")}>${cc(metrics.largestRfq).compact}</span></p></div>` })}`}${kpiMode === "year" && renderTemplate`${renderComponent($$result, "Fragment", Fragment, {}, { "default": ($$result) => renderTemplate`<div class="bg-surface-card border border-primary/30 rounded-lg p-3 sm:p-4"><p class="text-text-muted text-xs">Total RFQs</p><p class="text-xl font-semibold mt-1 text-primary">${metrics.totalRfqs}</p></div><div class="bg-surface-card border border-success/30 rounded-lg p-3 sm:p-4"><p class="text-text-muted text-xs">Revenue Won</p><p class="text-xl font-semibold mt-1 text-success"><span${addAttribute(cc(metrics.revenueWon).full, "title")}>${cc(metrics.revenueWon).compact}</span></p></div><div class="bg-surface-card border border-danger/30 rounded-lg p-3 sm:p-4"><p class="text-text-muted text-xs">Revenue Lost</p><p class="text-xl font-semibold mt-1 text-danger"><span${addAttribute(cc(metrics.revenueLost).full, "title")}>${cc(metrics.revenueLost).compact}</span></p></div><div class="bg-surface-card border border-border rounded-lg p-3 sm:p-4"><p class="text-text-muted text-xs">Win Rate</p><p class="text-xl font-semibold mt-1">${metrics.winRate}%</p></div><div class="bg-surface-card border border-border rounded-lg p-3 sm:p-4"><p class="text-text-muted text-xs">Average RFQ Value</p><p class="text-xl font-semibold mt-1"><span${addAttribute(cc(metrics.avgRfqValue).full, "title")}>${cc(metrics.avgRfqValue).compact}</span></p></div>` })}`}${kpiMode === "stage_engineering" && renderTemplate`${renderComponent($$result, "Fragment", Fragment, {}, { "default": ($$result) => renderTemplate`<div class="bg-surface-card border border-primary/30 rounded-lg p-3 sm:p-4"><p class="text-text-muted text-xs">RFQs In Stage</p><p class="text-xl font-semibold mt-1 text-primary">${metrics.totalRfqs}</p></div><div class="bg-surface-card border border-border rounded-lg p-3 sm:p-4"><p class="text-text-muted text-xs">Average RFQ Age</p><p class="text-xl font-semibold mt-1">${metrics.avgRfqAge} Days</p></div><div class="bg-surface-card border border-border rounded-lg p-3 sm:p-4"><p class="text-text-muted text-xs">Avg Days in Stage</p><p class="text-xl font-semibold mt-1">${metrics.avgDaysInStage} Days</p></div><div class="bg-surface-card border border-border rounded-lg p-3 sm:p-4"><p class="text-text-muted text-xs">Overdue</p><p${addAttribute(["text-xl font-semibold mt-1", metrics.overdueCount > 0 ? "text-danger" : ""], "class:list")}>${metrics.overdueCount}</p></div><div class="bg-surface-card border border-danger/30 rounded-lg p-3 sm:p-4"><p class="text-text-muted text-xs">Critical</p><p${addAttribute(["text-xl font-semibold mt-1", metrics.criticalCount > 0 ? "text-danger" : ""], "class:list")}>${metrics.criticalCount}</p></div>` })}`}${kpiMode === "stage_commercial" && renderTemplate`${renderComponent($$result, "Fragment", Fragment, {}, { "default": ($$result) => renderTemplate`<div class="bg-surface-card border border-primary/30 rounded-lg p-3 sm:p-4"><p class="text-text-muted text-xs">RFQs In Stage</p><p class="text-xl font-semibold mt-1 text-primary">${metrics.totalRfqs}</p></div><div class="bg-surface-card border border-border rounded-lg p-3 sm:p-4"><p class="text-text-muted text-xs">Stage Value</p><p class="text-xl font-semibold mt-1"><span${addAttribute(cc(metrics.stageValue).full, "title")}>${cc(metrics.stageValue).compact}</span></p></div><div class="bg-surface-card border border-border rounded-lg p-3 sm:p-4"><p class="text-text-muted text-xs">Avg Quote Value</p><p class="text-xl font-semibold mt-1"><span${addAttribute(cc(metrics.avgQuoteValue).full, "title")}>${cc(metrics.avgQuoteValue).compact}</span></p></div><div class="bg-surface-card border border-border rounded-lg p-3 sm:p-4"><p class="text-text-muted text-xs">Overdue</p><p${addAttribute(["text-xl font-semibold mt-1", metrics.overdueCount > 0 ? "text-danger" : ""], "class:list")}>${metrics.overdueCount}</p></div><div class="bg-surface-card border border-danger/30 rounded-lg p-3 sm:p-4"><p class="text-text-muted text-xs">Critical</p><p${addAttribute(["text-xl font-semibold mt-1", metrics.criticalCount > 0 ? "text-danger" : ""], "class:list")}>${metrics.criticalCount}</p></div>` })}`}${kpiMode === "default" && renderTemplate`${renderComponent($$result, "Fragment", Fragment, {}, { "default": ($$result) => renderTemplate`<a href="/workspace/rfqs/?status=open" class="bg-surface-card border border-border rounded-lg p-3 sm:p-4 cursor-pointer hover:border-primary/50 hover:bg-surface-elevated transition-colors"><p class="text-text-muted text-xs">Total RFQs</p><p class="text-xl font-semibold mt-1">${metrics.totalRfqs}</p></a><a href="/workspace/rfqs/?filter=pipeline" class="bg-surface-card border border-border rounded-lg p-3 sm:p-4 cursor-pointer hover:border-primary/50 hover:bg-surface-elevated transition-colors"><p class="text-text-muted text-xs">Pipeline Value</p><p class="text-xl font-semibold mt-1"><span${addAttribute(cc(metrics.pipelineValue).full, "title")}>${cc(metrics.pipelineValue).compact}</span></p></a><a href="/workspace/rfqs/?status=open&due_date=due_this_week" class="bg-surface-card border border-border rounded-lg p-3 sm:p-4 cursor-pointer hover:border-primary/50 hover:bg-surface-elevated transition-colors"><p class="text-text-muted text-xs">Due This Week</p><p class="text-xl font-semibold mt-1">${metrics.dueThisWeekCount}</p></a><a href="/workspace/rfqs/?status=open&due_date=overdue" class="bg-surface-card border border-border rounded-lg p-3 sm:p-4 cursor-pointer hover:border-primary/50 hover:bg-surface-elevated transition-colors"><p class="text-text-muted text-xs">Open Overdue RFQs</p><p${addAttribute(["text-xl font-semibold mt-1", metrics.overdueCount > 0 ? "text-danger" : ""], "class:list")}>${metrics.overdueCount}</p></a><a${addAttribute(`/workspace/rfqs/?status=won&year=${yearFilter || new Date(Date.now() + 5.5 * 36e5).getFullYear()}`, "href")} class="bg-surface-card border border-success/30 rounded-lg p-3 sm:p-4 cursor-pointer hover:border-success/50 hover:bg-surface-elevated transition-colors"><p class="text-text-muted text-xs">Won This Year</p><p class="text-xl font-semibold mt-1 text-success"><span${addAttribute(cc(metrics.wonThisYearValue).full, "title")}>${cc(metrics.wonThisYearValue).compact}</span></p></a>` })}`}</div>`;
}, "C:/Sheet Metal Calculator/src/components/RfqKpiCards.astro", void 0);
//#endregion
//#region src/lib/pd-monitor.ts
var REVIEW_TYPE_LABELS = {
	manufacturing_engineering: "Manufacturing Engineering",
	tool_engineering: "Tool Engineering",
	material: "Material",
	sourcing: "Sourcing"
};
/**
* Reviews completed / total for an RFQ. Prefers concrete department tasks and
* falls back to parallel-review rows. Only meaningful while in parallel_review.
*/
function reviewsStatus(status, tasks = [], reviews = []) {
	if (tasks.length > 0) return {
		done: tasks.filter((t) => t.status === "completed").length,
		total: tasks.length,
		applicable: true
	};
	if (reviews.length > 0) return {
		done: reviews.filter((r) => r.status === "completed").length,
		total: reviews.length,
		applicable: true
	};
	return {
		done: 0,
		total: 0,
		applicable: status === "parallel_review"
	};
}
/**
* The department currently holding the RFQ (the one PD is waiting on).
* For reviewing / consolidation the RFQ is owned by PD itself.
*
* @param labelsMap — Optional dynamic labels map (access_type_code → display name).
*   When provided (via getDepartmentLabelsMap from template-service), used instead of
*   the hardcoded REVIEW_TYPE_LABELS for the legacy parallel-reviews fallback path.
*   Pass undefined to use the hardcoded fallback (backward-compatible default).
*/
function waitingOn(status, tasks = [], reviews = [], labelsMap) {
	if (status === "parallel_review") {
		if (tasks.length > 0) {
			const active = tasks.find((t) => t.status === "in_progress") || tasks.find((t) => t.status === "assigned") || tasks.find((t) => t.status !== "completed");
			return active ? active.department_name : "All depts complete";
		}
		if (reviews.length > 0) {
			const pending = reviews.find((r) => r.status !== "completed");
			if (!pending) return "All depts complete";
			return (labelsMap || REVIEW_TYPE_LABELS)[pending.review_type] || pending.review_type.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
		}
		return "Unassigned";
	}
	return "Product Development";
}
/** Clear, task-oriented next action for PD on this RFQ. */
function nextAction(status, tasks = [], reviews = []) {
	if (status === "reviewing") return "Review feasibility & assign departments";
	if (status === "consolidation") return "Consolidate reviews & approve";
	if (status === "parallel_review") {
		const { done, total, applicable } = reviewsStatus(status, tasks, reviews);
		if (applicable && total > 0 && done >= total) return "All reviews in — move to consolidation";
		if (tasks.some((t) => t.status === "clarification_requested") || reviews.some((r) => r.status === "clarification_requested")) return "Resolve clarification request";
		return "Follow up pending department reviews";
	}
	return "Open RFQ";
}
/**
* Whole-number days between two YYYY-MM-DD (or ISO) date strings.
* Returns 0 for missing/invalid dates. Never negative.
*/
function daysBetween(fromDate, today) {
	if (!fromDate) return 0;
	const d = (fromDate.includes("T") ? fromDate.split("T")[0] : fromDate.split(" ")[0]) || "";
	if (d.length !== 10) return 0;
	const ms = (/* @__PURE__ */ new Date(today + "T00:00:00Z")).getTime() - (/* @__PURE__ */ new Date(d + "T00:00:00Z")).getTime();
	return Number.isNaN(ms) ? 0 : Math.max(0, Math.round(ms / 864e5));
}
/**
* Days the RFQ has spent in its current stage. While in department review this
* counts from the active department task's assigned date; otherwise from the
* RFQ's last update.
*/
function daysInStage(status, updatedAt, today, tasks = []) {
	if (status === "parallel_review") {
		const active = tasks.find((t) => t.status === "in_progress") || tasks.find((t) => t.status === "assigned");
		if (active?.assigned_date) return daysBetween(active.assigned_date, today);
	}
	return daysBetween(updatedAt, today);
}
//#endregion
//#region src/components/PdRfqMonitor.astro
createAstro("https://mfgcal.com");
var $$PdRfqMonitor = createComponent(async ($$result, $$props, $$slots) => {
	const Astro = $$result.createAstro($$props, $$slots);
	Astro.self = $$PdRfqMonitor;
	const { user, db } = Astro.props;
	const companyId = user.company_id;
	const today = todayIST();
	const deptLabelsMap = await getDepartmentLabelsMap(db, companyId);
	const PD_STATUS_SQL = "('reviewing','parallel_review','consolidation')";
	let pdFilter = Astro.url.searchParams.get("pd") || "";
	if (!pdFilter) {
		const statusParam = Astro.url.searchParams.get("status") || "";
		const statusInParam = Astro.url.searchParams.get("status_in") || "";
		if (statusParam === "reviewing") pdFilter = "reviewing";
		else if (statusParam === "parallel_review") pdFilter = "parallel_review";
		else if (statusParam === "consolidation") pdFilter = "consolidation";
		else if (statusInParam) {
			const statuses = statusInParam.split(",").map((s) => s.trim());
			if (statuses.includes("reviewing") && statuses.includes("parallel_review") && statuses.includes("consolidation")) pdFilter = "all";
			else if (statuses.length === 1 && [
				"reviewing",
				"parallel_review",
				"consolidation"
			].includes(statuses[0])) pdFilter = statuses[0];
			else pdFilter = "all";
		} else pdFilter = "all";
	}
	const dueFilter = Astro.url.searchParams.get("due") || (Astro.url.searchParams.get("due_date") === "overdue" ? "overdue" : Astro.url.searchParams.get("due_date") === "due_today" ? "today" : "");
	const search = (Astro.url.searchParams.get("q") || "").trim();
	const count = async (sql, ...binds) => {
		try {
			return (await db.prepare(sql).bind(...binds).first())?.c ?? 0;
		} catch {
			return 0;
		}
	};
	const [assigned, pendingReviews, awaitingAssignment, awaitingConsolidation, dueToday, overdue, clarifications] = await Promise.all([
		count(`SELECT COUNT(*) as c FROM rfqs WHERE company_id = ? AND status IN ${PD_STATUS_SQL}`, companyId),
		count(`SELECT COUNT(*) as c FROM rfqs WHERE company_id = ? AND status = 'parallel_review'`, companyId),
		count(`SELECT COUNT(*) as c FROM rfqs WHERE company_id = ? AND status = 'reviewing'`, companyId),
		count(`SELECT COUNT(*) as c FROM rfqs WHERE company_id = ? AND status = 'consolidation'`, companyId),
		count(`SELECT COUNT(*) as c FROM rfqs WHERE company_id = ? AND status IN ${PD_STATUS_SQL} AND quote_submission_due_date = ${DATE_NOW_IST}`, companyId),
		count(`SELECT COUNT(*) as c FROM rfqs WHERE company_id = ? AND status IN ${PD_STATUS_SQL} AND quote_submission_due_date < ${DATE_NOW_IST}`, companyId),
		count(`SELECT COUNT(*) as c FROM rfq_parallel_reviews pr JOIN rfqs r ON pr.rfq_id = r.id WHERE r.company_id = ? AND pr.status = 'clarification_requested'`, companyId)
	]);
	const kpis = [
		{
			label: "Assigned RFQs",
			value: assigned,
			href: "/workspace/rfqs/?pd=all",
			tone: "text-primary",
			border: "border-primary/30",
			hint: "All RFQs owned by Product Development"
		},
		{
			label: "Pending Reviews",
			value: pendingReviews,
			href: "/workspace/rfqs/?pd=parallel_review",
			tone: "text-purple-400",
			border: "border-purple-500/30",
			hint: "In department review"
		},
		{
			label: "Awaiting Dept Assignment",
			value: awaitingAssignment,
			href: "/workspace/rfqs/?pd=reviewing",
			tone: "text-indigo-400",
			border: "border-indigo-500/30",
			hint: "In preparation — assign departments"
		},
		{
			label: "Awaiting Consolidation",
			value: awaitingConsolidation,
			href: "/workspace/rfqs/?pd=consolidation",
			tone: "text-violet-400",
			border: "border-violet-500/30",
			hint: "Reviews done — consolidate & approve"
		},
		{
			label: "Due Today",
			value: dueToday,
			href: "/workspace/rfqs/?pd=all&due=today",
			tone: dueToday > 0 ? "text-warning" : "",
			border: "border-warning/30",
			hint: "Due for quote submission today"
		},
		{
			label: "Overdue",
			value: overdue,
			href: "/workspace/rfqs/?pd=all&due=overdue",
			tone: overdue > 0 ? "text-danger" : "",
			border: "border-danger/30",
			hint: "Past quote submission due date"
		},
		{
			label: "Clarifications",
			value: clarifications,
			href: "/workspace/rfqs/?pd=clarifications",
			tone: clarifications > 0 ? "text-warning" : "",
			border: "border-warning/30",
			hint: "Departments awaiting clarification from PD"
		}
	];
	let listSql = `SELECT r.id, r.rfq_number, r.internal_rfq_reference, r.part_name, r.status, r.priority,
                      r.quote_submission_due_date, r.updated_at, r.created_at, c.company_name as customer_name
               FROM rfqs r LEFT JOIN customers c ON r.customer_id = c.id
               WHERE r.company_id = ? AND r.status IN ${PD_STATUS_SQL}`;
	const binds = [companyId];
	if (pdFilter === "reviewing" || pdFilter === "parallel_review" || pdFilter === "consolidation") {
		listSql += ` AND r.status = ?`;
		binds.push(pdFilter);
	}
	if (pdFilter === "clarifications") listSql += ` AND r.id IN (SELECT rfq_id FROM rfq_parallel_reviews WHERE status = 'clarification_requested')`;
	if (dueFilter === "today") listSql += ` AND r.quote_submission_due_date = ${DATE_NOW_IST}`;
	else if (dueFilter === "overdue") listSql += ` AND r.quote_submission_due_date < ${DATE_NOW_IST}`;
	else if (dueFilter === "week") listSql += ` AND r.quote_submission_due_date BETWEEN ${DATE_NOW_IST} AND date('now','+5 hours','+30 minutes','+7 days')`;
	if (search) {
		listSql += ` AND (r.rfq_number LIKE ? OR r.internal_rfq_reference LIKE ? OR r.part_name LIKE ? OR c.company_name LIKE ?)`;
		binds.push(`%${search}%`, `%${search}%`, `%${search}%`, `%${search}%`);
	}
	listSql += ` ORDER BY
  CASE WHEN r.quote_submission_due_date < ${DATE_NOW_IST} THEN 0
       WHEN r.quote_submission_due_date = ${DATE_NOW_IST} THEN 1
       WHEN r.priority IN ('critical','high') THEN 2 ELSE 3 END,
  r.quote_submission_due_date ASC,
  r.updated_at ASC
  LIMIT 200`;
	const rows = (await db.prepare(listSql).bind(...binds).all()).results || [];
	const ids = rows.map((r) => r.id);
	const deptTasksByRfq = {};
	const parallelReviewsByRfq = {};
	if (ids.length > 0) {
		try {
			const t = await db.prepare(`SELECT dt.rfq_id, dt.status, dt.target_date, dt.assigned_date, d.department_name
       FROM rfq_department_tasks dt JOIN departments d ON dt.department_id = d.id
       WHERE dt.rfq_id IN (${ids.map(() => "?").join(",")}) AND dt.company_id = ?`).bind(...ids, companyId).all();
			for (const r of t.results || []) (deptTasksByRfq[r.rfq_id] ||= []).push(r);
		} catch {}
		try {
			const pr = await db.prepare(`SELECT rfq_id, review_type, status FROM rfq_parallel_reviews WHERE rfq_id IN (${ids.map(() => "?").join(",")})`).bind(...ids).all();
			for (const r of pr.results || []) (parallelReviewsByRfq[r.rfq_id] ||= []).push(r);
		} catch {}
	}
	function reviewsStatus$1(rfqId, status) {
		return reviewsStatus(status, deptTasksByRfq[rfqId] || [], parallelReviewsByRfq[rfqId] || []);
	}
	function waitingOn$1(rfqId, status) {
		return waitingOn(status, deptTasksByRfq[rfqId] || [], parallelReviewsByRfq[rfqId] || [], deptLabelsMap);
	}
	function daysInStage$1(rfqId, status, updatedAt) {
		return daysInStage(status, updatedAt, today, deptTasksByRfq[rfqId] || []);
	}
	function nextAction$1(rfqId, status) {
		return nextAction(status, deptTasksByRfq[rfqId] || [], parallelReviewsByRfq[rfqId] || []);
	}
	const STAGE_BADGE = {
		reviewing: "bg-indigo-500/15 text-indigo-400 border-indigo-500/30",
		parallel_review: "bg-purple-500/15 text-purple-400 border-purple-500/30",
		consolidation: "bg-violet-500/15 text-violet-400 border-violet-500/30"
	};
	function sla(due) {
		if (!due) return {
			label: "No Date",
			cls: "bg-gray-500/10 text-gray-400 border-gray-500/20"
		};
		const diff = Math.round(((/* @__PURE__ */ new Date(due.slice(0, 10) + "T00:00:00Z")).getTime() - (/* @__PURE__ */ new Date(today + "T00:00:00Z")).getTime()) / 864e5);
		if (diff < -3) return {
			label: `${Math.abs(diff)}d overdue`,
			cls: "bg-red-500/20 text-red-400 border-red-500/30 animate-pulse"
		};
		if (diff < 0) return {
			label: `${Math.abs(diff)}d overdue`,
			cls: "bg-red-500/15 text-red-400 border-red-500/30"
		};
		if (diff === 0) return {
			label: "Due today",
			cls: "bg-orange-500/15 text-orange-400 border-orange-500/30"
		};
		if (diff === 1) return {
			label: "Due tomorrow",
			cls: "bg-amber-500/15 text-amber-400 border-amber-500/30"
		};
		if (diff <= 3) return {
			label: `${diff}d left`,
			cls: "bg-yellow-500/10 text-yellow-400 border-yellow-500/20"
		};
		return {
			label: `${diff}d left`,
			cls: "bg-green-500/10 text-green-400 border-green-500/20"
		};
	}
	function fmtDate(dateStr) {
		if (!dateStr) return "—";
		const d = dateStr.slice(0, 10);
		if (d.length !== 10) return "—";
		const months = [
			"Jan",
			"Feb",
			"Mar",
			"Apr",
			"May",
			"Jun",
			"Jul",
			"Aug",
			"Sep",
			"Oct",
			"Nov",
			"Dec"
		];
		const [y, m, day] = d.split("-");
		return `${day}-${months[parseInt(m) - 1]}-${y}`;
	}
	const priorityIcon = {
		critical: "🔴",
		high: "🟠",
		medium: "🟡",
		low: "⚪"
	};
	const waitingRows = rows.filter((r) => r.status === "parallel_review").map((r) => {
		const rs = reviewsStatus$1(r.id, r.status);
		return {
			...r,
			dept: waitingOn$1(r.id, r.status),
			days: daysInStage$1(r.id, r.status, r.updated_at),
			done: rs.done,
			total: rs.total
		};
	});
	const filterChips = [
		{
			label: "All",
			active: pdFilter === "all" && !dueFilter,
			href: "/workspace/rfqs/"
		},
		{
			label: "In Preparation",
			active: pdFilter === "reviewing",
			href: "/workspace/rfqs/?pd=reviewing"
		},
		{
			label: "In Department Review",
			active: pdFilter === "parallel_review",
			href: "/workspace/rfqs/?pd=parallel_review"
		},
		{
			label: "In Consolidation",
			active: pdFilter === "consolidation",
			href: "/workspace/rfqs/?pd=consolidation"
		},
		{
			label: "Clarifications",
			active: pdFilter === "clarifications",
			href: "/workspace/rfqs/?pd=clarifications"
		},
		{
			label: "Overdue",
			active: dueFilter === "overdue",
			href: "/workspace/rfqs/?pd=all&due=overdue"
		},
		{
			label: "Due Today",
			active: dueFilter === "today",
			href: "/workspace/rfqs/?pd=all&due=today"
		}
	];
	return renderTemplate`${maybeRenderHead($$result)}<div class="space-y-5"><!-- Header --><div class="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3"><div><h1 class="heading-1-workspace">Product Development — RFQ Monitor</h1><p class="text-text-muted text-sm mt-1">${assigned} RFQ${assigned !== 1 ? "s" : ""} assigned to Product Development</p></div><a href="/workspace/queue/" class="inline-flex items-center gap-2 px-4 py-2.5 border border-border rounded-lg text-sm hover:bg-surface-card transition-colors self-start"><svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2"></path></svg>My Queue</a></div><!-- Operational KPIs --><div class="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-7 gap-3">${kpis.map((k) => renderTemplate`<a${addAttribute(k.href, "href")}${addAttribute(k.hint, "title")}${addAttribute(["bg-surface-card border rounded-lg p-3 hover:bg-surface-elevated transition-colors block", k.border], "class:list")}><p class="text-text-muted text-xs leading-tight">${k.label}</p><p${addAttribute(["text-2xl font-bold mt-1", k.tone], "class:list")}>${k.value}</p></a>`)}</div><!-- Filter chips + search --><div class="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between"><div class="flex flex-wrap gap-2">${filterChips.map((c) => renderTemplate`<a${addAttribute(c.href, "href")}${addAttribute(["px-3 py-1.5 rounded-full text-xs font-medium border transition-colors", c.active ? "bg-primary text-white border-primary" : "border-border text-text-muted hover:bg-surface-card hover:text-text"], "class:list")}>${c.label}</a>`)}</div><form method="GET" class="relative w-full lg:w-72"><svg class="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-text-muted" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="8"></circle><path d="M21 21l-4.35-4.35"></path></svg><input type="text" name="q"${addAttribute(search, "value")} placeholder="Search RFQ#, part, customer..." class="w-full pl-10 pr-4 py-2 bg-surface border border-border rounded-lg text-sm focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary transition-colors">${pdFilter !== "all" && renderTemplate`<input type="hidden" name="pd"${addAttribute(pdFilter, "value")}>`}${dueFilter && renderTemplate`<input type="hidden" name="due"${addAttribute(dueFilter, "value")}>`}</form></div><!-- My Work Queue --><div class="bg-surface-card border border-border rounded-xl overflow-hidden"><div class="p-4 border-b border-border flex items-center gap-2"><svg class="w-4 h-4 text-primary" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-6 9l2 2 4-4"></path></svg><h2 class="text-sm font-semibold">My Work Queue</h2><span class="text-[10px] px-1.5 py-0.5 rounded-full bg-primary/10 text-primary font-medium">${rows.length}</span></div>${rows.length === 0 ? renderTemplate`<div class="p-10 text-center"><p class="text-2xl mb-2">🎉</p><p class="text-sm font-medium">No RFQs in this view.</p><p class="text-xs text-text-muted mt-1">${search || pdFilter !== "all" || dueFilter ? "Try clearing filters." : "All caught up — nothing assigned to Product Development."}</p></div>` : renderTemplate`${renderComponent($$result, "Fragment", Fragment, {}, { "default": ($$result) => renderTemplate`<!-- Desktop table --><div class="hidden lg:block overflow-x-auto"><table class="w-full text-xs"><thead class="bg-surface-elevated"><tr class="text-text-muted text-left"><th class="px-2 py-2.5 font-medium w-6"></th><th class="px-2 py-2.5 font-medium">RFQ</th><th class="px-2 py-2.5 font-medium">Customer</th><th class="px-2 py-2.5 font-medium">Current Stage</th><th class="px-2 py-2.5 font-medium text-center">Reviews Status</th><th class="px-2 py-2.5 font-medium">Waiting On</th><th class="px-2 py-2.5 font-medium text-center">Days in Stage</th><th class="px-2 py-2.5 font-medium">My Next Action</th><th class="px-2 py-2.5 font-medium text-center">SLA</th></tr></thead><tbody class="divide-y divide-border">${rows.map((r) => {
		const rs = reviewsStatus$1(r.id, r.status);
		const dept = waitingOn$1(r.id, r.status);
		const days = daysInStage$1(r.id, r.status, r.updated_at);
		const action = nextAction$1(r.id, r.status);
		const s = sla(r.quote_submission_due_date);
		const isOwnedByPd = dept === "Product Development";
		return renderTemplate`<tr${addAttribute(["hover:bg-surface-elevated/50 transition-colors", s.label.includes("overdue") && "bg-danger/5"], "class:list")}><td class="px-2 py-2.5 text-center">${priorityIcon[r.priority] || "⚪"}</td><td class="px-2 py-2.5"><a${addAttribute(`/workspace/rfqs/${r.id}/`, "href")} class="text-primary hover:underline font-medium">${r.rfq_number}</a><p class="text-[10px] text-text-muted truncate max-w-[140px]">${r.part_name || ""}</p></td><td class="px-2 py-2.5 text-text-muted truncate max-w-[130px]">${r.customer_name || "—"}</td><td class="px-2 py-2.5"><span${addAttribute(["text-[11px] font-medium rounded-md px-2 py-0.5 border whitespace-nowrap", STAGE_BADGE[r.status] || "bg-gray-500/15 text-gray-400 border-gray-500/30"], "class:list")}>${getStageLabel(r.status)}</span></td><td class="px-2 py-2.5 text-center">${rs.applicable && rs.total > 0 ? renderTemplate`<span${addAttribute(["font-medium", rs.done >= rs.total ? "text-success" : "text-warning"], "class:list")}>${rs.done}/${rs.total}</span>` : renderTemplate`<span class="text-text-muted">—</span>`}</td><td class="px-2 py-2.5"><span${addAttribute(["px-1.5 py-0.5 rounded text-[10px]", isOwnedByPd ? "bg-primary/10 text-primary" : "bg-amber-500/15 text-amber-400"], "class:list")}>${dept}</span></td><td class="px-2 py-2.5 text-center">${days}d</td><td class="px-2 py-2.5 font-medium">${action}</td><td class="px-2 py-2.5 text-center"><span${addAttribute(["px-1.5 py-0.5 rounded-full text-[10px] font-medium border whitespace-nowrap", s.cls], "class:list")}>${s.label}</span></td></tr>`;
	})}</tbody></table></div><!-- Mobile cards --><div class="lg:hidden divide-y divide-border">${rows.map((r) => {
		const rs = reviewsStatus$1(r.id, r.status);
		const dept = waitingOn$1(r.id, r.status);
		const days = daysInStage$1(r.id, r.status, r.updated_at);
		const action = nextAction$1(r.id, r.status);
		const s = sla(r.quote_submission_due_date);
		return renderTemplate`<a${addAttribute(`/workspace/rfqs/${r.id}/`, "href")} class="block p-4 hover:bg-surface-elevated/50 transition-colors"><div class="flex items-start justify-between gap-2"><div class="min-w-0"><p class="font-medium text-primary text-sm">${priorityIcon[r.priority] || "⚪"} ${r.rfq_number}</p><p class="text-sm truncate mt-0.5">${r.part_name || "—"}</p>${r.customer_name && renderTemplate`<p class="text-xs text-text-muted mt-0.5">${r.customer_name}</p>`}</div><span${addAttribute(["text-[11px] font-medium rounded-md px-2 py-0.5 border whitespace-nowrap shrink-0", STAGE_BADGE[r.status] || "bg-gray-500/15 text-gray-400 border-gray-500/30"], "class:list")}>${getStageLabel(r.status)}</span></div><p class="text-xs font-medium mt-2">${action}</p><div class="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-text-muted"><span>Waiting on: <span${addAttribute(dept === "Product Development" ? "text-primary" : "text-amber-400", "class")}>${dept}</span></span>${rs.applicable && rs.total > 0 && renderTemplate`<span>Reviews: <span${addAttribute(rs.done >= rs.total ? "text-success" : "text-warning", "class")}>${rs.done}/${rs.total}</span></span>`}<span>${days}d in stage</span><span${addAttribute(["px-1.5 py-0.5 rounded-full border", s.cls], "class:list")}>${s.label}</span></div></a>`;
	})}</div>` })}`}</div><!-- Waiting on Other Departments -->${waitingRows.length > 0 && renderTemplate`<div class="bg-surface-card border border-border rounded-xl overflow-hidden"><div class="p-3 border-b border-border flex items-center gap-2"><svg class="w-3.5 h-3.5 text-text-muted" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z"></path></svg><h3 class="text-xs font-semibold text-text-muted">Waiting on Other Departments</h3><span class="px-1.5 py-0.5 rounded-full bg-surface-elevated text-[10px]">${waitingRows.length}</span></div><div class="overflow-x-auto"><table class="w-full text-xs"><thead class="bg-surface-elevated"><tr class="text-text-muted text-left"><th class="px-3 py-2 font-medium">RFQ</th><th class="px-3 py-2 font-medium hidden sm:table-cell">Customer</th><th class="px-3 py-2 font-medium">Waiting On</th><th class="px-3 py-2 font-medium text-center">Reviews Status</th><th class="px-3 py-2 font-medium text-center">Days Waiting</th><th class="px-3 py-2 font-medium hidden md:table-cell">Target Date</th><th class="px-3 py-2 font-medium text-center">SLA</th></tr></thead><tbody class="divide-y divide-border">${waitingRows.map((r) => {
		const s = sla(r.quote_submission_due_date);
		return renderTemplate`<tr class="hover:bg-surface-elevated/50 transition-colors"><td class="px-3 py-2"><a${addAttribute(`/workspace/rfqs/${r.id}/`, "href")} class="text-primary/80 hover:underline font-medium">${r.rfq_number}</a></td><td class="px-3 py-2 hidden sm:table-cell truncate max-w-[140px] text-text-muted">${r.customer_name || "—"}</td><td class="px-3 py-2"><span class="px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-400 text-[10px]">${r.dept}</span></td><td class="px-3 py-2 text-center">${r.total > 0 ? renderTemplate`<span${addAttribute([r.done >= r.total ? "text-success" : "text-warning", "font-medium"], "class:list")}>${r.done}/${r.total}</span>` : "—"}</td><td class="px-3 py-2 text-center font-medium">${r.days}d</td><td class="px-3 py-2 hidden md:table-cell text-text-muted">${fmtDate(r.quote_submission_due_date)}</td><td class="px-3 py-2 text-center"><span${addAttribute(["px-1.5 py-0.5 rounded-full text-[10px] font-medium border whitespace-nowrap", s.cls], "class:list")}>${s.label}</span></td></tr>`;
	})}</tbody></table></div></div>`}</div>`;
}, "C:/Sheet Metal Calculator/src/components/PdRfqMonitor.astro", void 0);
//#endregion
//#region src/pages/workspace/rfqs/index.astro
var rfqs_exports = /* @__PURE__ */ __exportAll({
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
	const pageIdentity = resolveAccessType(user);
	const can$1 = (resource, permission) => can(pageIdentity, resource, permission);
	if (!can$1("rfqs", "view_all")) return Astro.redirect("/workspace/403/");
	const db = env.DB;
	const accessType = getWorkflowRole(user);
	canViewAllRfqs(accessType);
	const hasFinancialAccess = canViewFinancials(accessType);
	const isPdMonitor = accessType === "product_development";
	if (accessType === "customer_pricing" && !Astro.url.searchParams.get("status") && !Astro.url.searchParams.get("status_in")) return Astro.redirect("/workspace/rfqs/?status=costing");
	const defaultCurrency = (await db.prepare("SELECT default_currency FROM user_settings WHERE user_id = ?").bind(user.id).first())?.default_currency || "INR";
	const STAGE_LABELS = new Proxy({}, { get: (_t, key) => getStageLabel(key) });
	const STAGE_COLORS = {
		new: "bg-blue-500/15 text-blue-400 border-blue-500/30",
		rfq_received: "bg-blue-500/15 text-blue-400 border-blue-500/30",
		reviewing: "bg-indigo-500/15 text-indigo-400 border-indigo-500/30",
		rfq_preparation: "bg-indigo-500/15 text-indigo-400 border-indigo-500/30",
		parallel_review: "bg-purple-500/15 text-purple-400 border-purple-500/30",
		department_reviews: "bg-purple-500/15 text-purple-400 border-purple-500/30",
		consolidation: "bg-violet-500/15 text-violet-400 border-violet-500/30",
		development_consolidation: "bg-violet-500/15 text-violet-400 border-violet-500/30",
		costing: "bg-amber-500/15 text-amber-400 border-amber-500/30",
		pricing_review: "bg-amber-500/15 text-amber-400 border-amber-500/30",
		management_review: "bg-orange-500/15 text-orange-400 border-orange-500/30",
		quote_ready: "bg-cyan-500/15 text-cyan-400 border-cyan-500/30",
		quote_sent: "bg-teal-500/15 text-teal-400 border-teal-500/30",
		quote_submitted: "bg-teal-500/15 text-teal-400 border-teal-500/30",
		won: "bg-green-500/15 text-green-400 border-green-500/30",
		lost: "bg-red-500/15 text-red-400 border-red-500/30",
		hold: "bg-yellow-500/15 text-yellow-400 border-yellow-500/30",
		cancelled: "bg-gray-500/15 text-gray-400 border-gray-500/30",
		archived: "bg-gray-500/15 text-gray-400 border-gray-500/30"
	};
	const OWNER_LABELS = {
		new: "Business Development",
		rfq_received: "Business Development",
		reviewing: "Product Development",
		rfq_preparation: "Product Development",
		parallel_review: "Product Development",
		department_reviews: "Product Development",
		consolidation: "Product Development",
		development_consolidation: "Product Development",
		costing: "Customer Pricing",
		pricing_review: "Customer Pricing",
		management_review: "Management Review",
		quote_ready: "Customer Pricing",
		quote_sent: "Customer Pricing",
		quote_submitted: "Customer Pricing",
		won: "Business Development",
		lost: "Business Development",
		hold: "Management Review",
		cancelled: "Management Review"
	};
	const filterPreset = Astro.url.searchParams.get("filter") || "";
	const statusFilter = Astro.url.searchParams.get("status") || "";
	const statusInFilter = Astro.url.searchParams.get("status_in") || "";
	const customerFilter = Astro.url.searchParams.get("customer") || "";
	const rfqDateFilter = Astro.url.searchParams.get("rfq_date") || "";
	const dueDateFilter = Astro.url.searchParams.get("due_date") || "";
	const priorityFilter = Astro.url.searchParams.get("priority") || "";
	const valueFilter = Astro.url.searchParams.get("value") || "";
	const yearFilter = Astro.url.searchParams.get("year") || "";
	const fromDate = Astro.url.searchParams.get("from_date") || "";
	const toDate = Astro.url.searchParams.get("to_date") || "";
	const search = Astro.url.searchParams.get("q") || "";
	const page = Math.max(1, parseInt(Astro.url.searchParams.get("page") || "1"));
	const perPage = [
		10,
		25,
		50,
		100
	].includes(Number(Astro.url.searchParams.get("per_page"))) ? Number(Astro.url.searchParams.get("per_page")) : 10;
	const today = todayIST();
	const rfqColumns = hasFinancialAccess ? `r.id, r.rfq_number, r.internal_rfq_reference, r.customer_rfq_number, r.part_name, r.status, r.priority, r.created_at, r.updated_at, r.quote_submission_due_date, r.customer_id, r.user_id, r.company_id, r.project_id, r.currency_code, r.estimated_value, r.total_quote_value, r.quote_submitted_at, r.won_at` : `r.id, r.rfq_number, r.internal_rfq_reference, r.customer_rfq_number, r.part_name, r.status, r.priority, r.created_at, r.updated_at, r.quote_submission_due_date, r.customer_id, r.user_id, r.company_id, r.project_id, r.currency_code`;
	const rfqScope = getAuthorizedRfqScope(user);
	let filterWhere = "";
	const filterParams = [];
	if (statusFilter) if (statusFilter === "open") filterWhere += ` AND ${SQL.active}`;
	else {
		filterWhere += " AND r.status = ?";
		filterParams.push(statusFilter);
	}
	if (!statusFilter && statusInFilter) {
		const statuses = statusInFilter.split(",").map((s) => s.trim()).filter(Boolean);
		if (statuses.length > 0) {
			filterWhere += ` AND r.status IN (${statuses.map(() => "?").join(",")})`;
			filterParams.push(...statuses);
		}
	}
	if (filterPreset === "pipeline") filterWhere += ` AND r.status IN ('quote_sent','quote_submitted') AND COALESCE(r.total_quote_value, r.estimated_value) > 0`;
	if (customerFilter) if (customerFilter.startsWith("cust-")) {
		filterWhere += " AND r.customer_id = ?";
		filterParams.push(customerFilter);
	} else {
		filterWhere += " AND c.company_name = ?";
		filterParams.push(customerFilter);
	}
	if (priorityFilter) {
		filterWhere += " AND r.priority = ?";
		filterParams.push(priorityFilter);
	}
	if (rfqDateFilter === "today") filterWhere += ` AND r.created_at >= ${DATE_NOW_IST}`;
	else if (rfqDateFilter === "yesterday") filterWhere += ` AND date(r.created_at) = date('now','+5 hours','+30 minutes','-1 day')`;
	else if (rfqDateFilter === "last_7") filterWhere += ` AND r.created_at >= date('now','+5 hours','+30 minutes','-7 days')`;
	else if (rfqDateFilter === "last_30") filterWhere += ` AND r.created_at >= date('now','+5 hours','+30 minutes','-30 days')`;
	else if (rfqDateFilter === "this_month") filterWhere += ` AND strftime('%Y-%m', r.created_at) = strftime('%Y-%m', ${DATE_NOW_IST})`;
	else if (rfqDateFilter === "last_month") filterWhere += ` AND strftime('%Y-%m', r.created_at) = strftime('%Y-%m', ${DATE_NOW_IST}, '-1 month')`;
	else if (rfqDateFilter === "this_quarter") filterWhere += ` AND r.created_at >= date(${DATE_NOW_IST}, 'start of month', '-' || ((cast(strftime('%m', ${DATE_NOW_IST}) as integer) - 1) % 3) || ' months')`;
	else if (rfqDateFilter === "last_quarter") {
		filterWhere += ` AND r.created_at >= date(${DATE_NOW_IST}, 'start of month', '-' || (((cast(strftime('%m', ${DATE_NOW_IST}) as integer) - 1) % 3) + 3) || ' months')`;
		filterWhere += ` AND r.created_at < date(${DATE_NOW_IST}, 'start of month', '-' || ((cast(strftime('%m', ${DATE_NOW_IST}) as integer) - 1) % 3) || ' months')`;
	} else if (rfqDateFilter === "this_year") filterWhere += ` AND strftime('%Y', r.created_at) = strftime('%Y', ${DATE_NOW_IST})`;
	else if (rfqDateFilter === "last_year") filterWhere += ` AND strftime('%Y', r.created_at) = cast(strftime('%Y', ${DATE_NOW_IST}) as integer) - 1`;
	if (yearFilter) {
		filterWhere += ` AND strftime('%Y', r.created_at) = ?`;
		filterParams.push(yearFilter);
	}
	if (fromDate) {
		filterWhere += ` AND r.created_at >= ?`;
		filterParams.push(fromDate);
	}
	if (toDate) {
		filterWhere += ` AND r.created_at <= ? || ' 23:59:59'`;
		filterParams.push(toDate);
	}
	if (dueDateFilter === "overdue") filterWhere += ` AND r.quote_submission_due_date < ${DATE_NOW_IST} AND ${SQL.active}`;
	else if (dueDateFilter === "due_today") filterWhere += ` AND r.quote_submission_due_date = ${DATE_NOW_IST} AND ${SQL.active}`;
	else if (dueDateFilter === "due_tomorrow") filterWhere += ` AND r.quote_submission_due_date = date('now','+5 hours','+30 minutes','+1 day') AND ${SQL.active}`;
	else if (dueDateFilter === "due_this_week") filterWhere += ` AND r.quote_submission_due_date BETWEEN ${DATE_NOW_IST} AND date('now','+5 hours','+30 minutes','+7 days') AND ${SQL.active}`;
	else if (dueDateFilter === "upcoming") filterWhere += ` AND r.quote_submission_due_date > ${DATE_NOW_IST} AND ${SQL.active}`;
	if (valueFilter === "0_10k") filterWhere += " AND r.estimated_value BETWEEN 0 AND 10000";
	else if (valueFilter === "10k_50k") filterWhere += " AND r.estimated_value BETWEEN 10000 AND 50000";
	else if (valueFilter === "50k_1L") filterWhere += " AND r.estimated_value BETWEEN 50000 AND 100000";
	else if (valueFilter === "1L_plus") filterWhere += " AND r.estimated_value > 100000";
	if (search) {
		filterWhere += " AND (r.rfq_number LIKE ? OR r.internal_rfq_reference LIKE ? OR r.customer_rfq_number LIKE ? OR r.part_name LIKE ? OR c.company_name LIKE ?)";
		filterParams.push(`%${search}%`, `%${search}%`, `%${search}%`, `%${search}%`, `%${search}%`);
	}
	if ((Astro.url.searchParams.get("mine") || "") === "1") {
		filterWhere += " AND r.user_id = ?";
		filterParams.push(user.id);
	}
	const JOIN_CLAUSE = "LEFT JOIN customers c ON r.customer_id = c.id";
	const allParams = [...rfqScope.params, ...filterParams];
	const orderBy = (Astro.url.searchParams.get("sort") || "") === "value" ? "r.estimated_value DESC" : "r.created_at DESC";
	const countQuery = `SELECT COUNT(*) as total FROM rfqs r ${JOIN_CLAUSE} WHERE ${rfqScope.whereClause}${filterWhere}`;
	const totalRfqs = (await db.prepare(countQuery).bind(...allParams).first())?.total || 0;
	const totalPages = Math.ceil(totalRfqs / perPage);
	const currentPage = Math.min(page, Math.max(1, totalPages));
	const offset = (currentPage - 1) * perPage;
	const selectQuery = `SELECT ${rfqColumns}, c.company_name as customer_name FROM rfqs r ${JOIN_CLAUSE} WHERE ${rfqScope.whereClause}${filterWhere} ORDER BY ${orderBy} LIMIT ? OFFSET ?`;
	const rfqs = await db.prepare(selectQuery).bind(...allParams, perPage, offset).all();
	const rfqIds = rfqs.results.map((r) => r.id);
	let deptTasksByRfq = {};
	let parallelReviewsByRfq = {};
	if (rfqIds.length > 0) {
		try {
			const taskResults = await db.prepare(`SELECT dt.rfq_id, dt.status, dt.target_date, dt.assigned_date, d.department_name
       FROM rfq_department_tasks dt
       JOIN departments d ON dt.department_id = d.id
       WHERE dt.rfq_id IN (${rfqIds.map(() => "?").join(",")}) AND dt.company_id = ?`).bind(...rfqIds, user.company_id).all();
			for (const t of taskResults.results || []) {
				if (!deptTasksByRfq[t.rfq_id]) deptTasksByRfq[t.rfq_id] = [];
				deptTasksByRfq[t.rfq_id].push(t);
			}
		} catch {}
		try {
			const prResults = await db.prepare(`SELECT rfq_id, review_type, status FROM rfq_parallel_reviews WHERE rfq_id IN (${rfqIds.map(() => "?").join(",")})`).bind(...rfqIds).all();
			for (const pr of prResults.results || []) {
				if (!parallelReviewsByRfq[pr.rfq_id]) parallelReviewsByRfq[pr.rfq_id] = [];
				parallelReviewsByRfq[pr.rfq_id].push(pr);
			}
		} catch {}
	}
	function getCurrentOwnerDept(rfqId, status) {
		if (["parallel_review", "department_reviews"].includes(status)) {
			const tasks = deptTasksByRfq[rfqId];
			if (tasks && tasks.length > 0) {
				const inProgress = tasks.find((t) => t.status === "in_progress");
				if (inProgress) return inProgress.department_name;
				const assigned = tasks.find((t) => t.status === "assigned");
				if (assigned) return assigned.department_name;
				const pending = tasks.find((t) => t.status !== "completed");
				if (pending) return pending.department_name;
			}
			const reviews = parallelReviewsByRfq[rfqId];
			if (reviews && reviews.length > 0) {
				const labels = {
					manufacturing_engineering: "Manufacturing Engineering",
					tool_engineering: "Tool Engineering",
					material: "Material",
					sourcing: "Sourcing"
				};
				const pending = reviews.find((r) => r.status !== "completed");
				if (pending) return labels[pending.review_type] || pending.review_type;
			}
		}
		return OWNER_LABELS[status] || "—";
	}
	function getDisplayStage(rfqId, status) {
		if (["parallel_review", "department_reviews"].includes(status)) {
			const dept = getCurrentOwnerDept(rfqId, status);
			if (dept && dept !== "—") return `${dept} Review`;
		}
		return STAGE_LABELS[status] || status.replace("_", " ");
	}
	function getDaysLeft(dueDate, status) {
		if (!dueDate || [
			"won",
			"lost",
			"cancelled",
			"archived"
		].includes(status)) return null;
		const due = dueDate.slice(0, 10);
		return Math.round(((/* @__PURE__ */ new Date(due + "T00:00:00Z")).getTime() - (/* @__PURE__ */ new Date(today + "T00:00:00Z")).getTime()) / 864e5);
	}
	const kpiBase = `SELECT COUNT(*) as cnt FROM rfqs r ${JOIN_CLAUSE} WHERE ${rfqScope.whereClause}${filterWhere}`;
	const kpiSum = `SELECT SUM(COALESCE(r.total_quote_value, r.estimated_value)) as v FROM rfqs r ${JOIN_CLAUSE} WHERE ${rfqScope.whereClause}${filterWhere}`;
	let kpiMode = "default";
	let metrics = { totalRfqs };
	if (filterPreset === "pipeline") kpiMode = "stage_commercial";
	else if (statusFilter === "open") kpiMode = "status_open";
	else if (statusFilter === "reviewing" || statusFilter === "parallel_review" || statusFilter === "consolidation") kpiMode = "stage_engineering";
	else if (statusFilter === "costing") kpiMode = "stage_engineering";
	else if (statusFilter === "management_review") kpiMode = "stage_engineering";
	else if (statusFilter === "quote_ready") kpiMode = "stage_commercial";
	else if (statusFilter === "quote_sent") kpiMode = "stage_commercial";
	else if (statusFilter === "won") kpiMode = "status_won";
	else if (statusFilter === "lost") kpiMode = "status_lost";
	else if (statusFilter === "new") kpiMode = "stage_engineering";
	else if (statusInFilter) {
		const sins = statusInFilter.split(",").map((s) => s.trim());
		if (sins.includes("won") && sins.includes("lost") && sins.length === 2) kpiMode = "status_won";
		else kpiMode = "stage_engineering";
	} else if (customerFilter) kpiMode = "customer";
	else if (dueDateFilter === "overdue") kpiMode = "due_overdue";
	else if (dueDateFilter === "due_this_week" || dueDateFilter === "due_today" || dueDateFilter === "due_tomorrow") kpiMode = "due_this_week";
	else if (priorityFilter) kpiMode = "priority";
	else if (valueFilter) kpiMode = "value";
	else if (yearFilter) kpiMode = "year";
	const kpiValQ = kpiSum;
	if (kpiMode === "status_open") {
		const [ov, dw, pv] = await Promise.all([
			db.prepare(kpiBase + ` AND r.quote_submission_due_date < ${DATE_NOW_IST}`).bind(...allParams).first(),
			db.prepare(kpiBase + ` AND r.quote_submission_due_date BETWEEN ${DATE_NOW_IST} AND date('now','+5 hours','+30 minutes','+7 days')`).bind(...allParams).first(),
			db.prepare(kpiValQ + ` AND ${SQL.pipeline}`).bind(...allParams).first()
		]);
		const pipeVal = Number(pv?.v) || 0;
		metrics = {
			totalRfqs,
			pipelineValue: pipeVal,
			dueThisWeekCount: dw?.cnt || 0,
			overdueCount: ov?.cnt || 0,
			avgRfqValue: totalRfqs > 0 ? Math.round(pipeVal / totalRfqs) : 0
		};
	} else if (kpiMode === "stage_engineering") {
		const avgAgeQ = `SELECT AVG(MAX(0, julianday('now','+5 hours','+30 minutes') - julianday(r.created_at))) as avg_age FROM rfqs r ${JOIN_CLAUSE} WHERE ${rfqScope.whereClause}${filterWhere}`;
		const avgStageQ = `SELECT AVG(MAX(0, julianday('now','+5 hours','+30 minutes') - julianday(r.updated_at))) as avg_stage FROM rfqs r ${JOIN_CLAUSE} WHERE ${rfqScope.whereClause}${filterWhere}`;
		const [ov, crit, ageResult, stageResult] = await Promise.all([
			db.prepare(kpiBase + ` AND r.quote_submission_due_date < ${DATE_NOW_IST}`).bind(...allParams).first(),
			db.prepare(kpiBase + " AND r.priority IN ('high','critical')").bind(...allParams).first(),
			db.prepare(avgAgeQ).bind(...allParams).first(),
			db.prepare(avgStageQ).bind(...allParams).first()
		]);
		metrics = {
			totalRfqs,
			avgRfqAge: Math.max(0, Math.round((Number(ageResult?.avg_age) || 0) * 10) / 10),
			avgDaysInStage: Math.max(0, Math.round((Number(stageResult?.avg_stage) || 0) * 10) / 10),
			overdueCount: ov?.cnt || 0,
			criticalCount: crit?.cnt || 0
		};
	} else if (kpiMode === "stage_commercial") {
		const [sv, ov, crit] = await Promise.all([
			db.prepare(kpiValQ).bind(...allParams).first(),
			db.prepare(kpiBase + ` AND r.quote_submission_due_date < ${DATE_NOW_IST}`).bind(...allParams).first(),
			db.prepare(kpiBase + " AND r.priority IN ('high','critical')").bind(...allParams).first()
		]);
		const stageValue = Number(sv?.v) || 0;
		metrics = {
			totalRfqs,
			stageValue,
			avgQuoteValue: totalRfqs > 0 ? Math.round(stageValue / totalRfqs) : 0,
			overdueCount: ov?.cnt || 0,
			criticalCount: crit?.cnt || 0
		};
	} else if (kpiMode === "status_won") {
		const avgTurnaroundQ = `SELECT AVG(CASE WHEN julianday(r.quote_submission_due_date) - julianday(r.created_at) > 0 THEN julianday(r.quote_submission_due_date) - julianday(r.created_at) END) as d FROM rfqs r ${JOIN_CLAUSE} WHERE ${rfqScope.whereClause}${filterWhere} AND r.quote_submission_due_date IS NOT NULL`;
		const [rv, lc, lt] = await Promise.all([
			db.prepare(kpiValQ).bind(...allParams).first(),
			db.prepare("SELECT COUNT(*) as cnt FROM rfqs r LEFT JOIN customers c ON r.customer_id = c.id WHERE r.company_id = ? AND r.status = 'lost'" + (customerFilter ? customerFilter.startsWith("cust-") ? " AND r.customer_id = ?" : " AND c.company_name = ?" : "") + (yearFilter ? " AND strftime('%Y', r.created_at) = ?" : "")).bind(...[
				user.company_id,
				...customerFilter ? [customerFilter] : [],
				...yearFilter ? [yearFilter] : []
			]).first(),
			db.prepare(avgTurnaroundQ).bind(...allParams).first()
		]);
		const wonVal = Number(rv?.v) || 0;
		const avgVal = totalRfqs > 0 ? Math.round(wonVal / totalRfqs) : 0;
		const lostCount = lc?.cnt || 0;
		metrics = {
			wonCount: totalRfqs,
			revenueWon: wonVal,
			avgRfqValue: avgVal,
			winRate: totalRfqs + lostCount > 0 ? Math.round(totalRfqs / (totalRfqs + lostCount) * 100) : 0,
			avgTurnaround: Math.round(Number(lt?.d) || 0)
		};
	} else if (kpiMode === "status_lost") {
		const avgDaysToLossQ = `SELECT AVG(CASE WHEN julianday(r.quote_submission_due_date) - julianday(r.created_at) > 0 THEN julianday(r.quote_submission_due_date) - julianday(r.created_at) END) as d FROM rfqs r ${JOIN_CLAUSE} WHERE ${rfqScope.whereClause}${filterWhere} AND r.quote_submission_due_date IS NOT NULL`;
		const [rv, wc, lt] = await Promise.all([
			db.prepare(kpiValQ).bind(...allParams).first(),
			db.prepare("SELECT COUNT(*) as cnt FROM rfqs r LEFT JOIN customers c ON r.customer_id = c.id WHERE r.company_id = ? AND r.status = 'won'" + (customerFilter ? customerFilter.startsWith("cust-") ? " AND r.customer_id = ?" : " AND c.company_name = ?" : "") + (yearFilter ? " AND strftime('%Y', r.created_at) = ?" : "")).bind(...[
				user.company_id,
				...customerFilter ? [customerFilter] : [],
				...yearFilter ? [yearFilter] : []
			]).first(),
			db.prepare(avgDaysToLossQ).bind(...allParams).first()
		]);
		const lostVal = Number(rv?.v) || 0;
		const avgVal = totalRfqs > 0 ? Math.round(lostVal / totalRfqs) : 0;
		const wonCount = wc?.cnt || 0;
		metrics = {
			lostCount: totalRfqs,
			revenueLost: lostVal,
			avgRfqValue: avgVal,
			lossRate: totalRfqs + wonCount > 0 ? Math.round(totalRfqs / (totalRfqs + wonCount) * 100) : 0,
			avgDaysToLoss: Math.round(Number(lt?.d) || 0)
		};
	} else if (kpiMode === "customer") {
		const [tv, oc, wc] = await Promise.all([
			db.prepare(kpiValQ).bind(...allParams).first(),
			db.prepare(kpiBase + ` AND ${SQL.active}`).bind(...allParams).first(),
			db.prepare(kpiBase + " AND r.status = 'won'").bind(...allParams).first()
		]);
		const wonCount = wc?.cnt || 0;
		const closedCount = wonCount + ((await db.prepare(kpiBase + " AND r.status = 'lost'").bind(...allParams).first())?.cnt || 0);
		const winRate = closedCount > 0 ? Math.round(wonCount / closedCount * 100) : 0;
		metrics = {
			totalRfqs,
			openCount: oc?.cnt || 0,
			wonCount,
			winRate,
			totalValue: Number(tv?.v) || 0
		};
	} else if (kpiMode === "due_overdue") {
		const avgOvQ = `SELECT AVG(julianday(${DATE_NOW_IST}) - julianday(r.quote_submission_due_date)) as avg_days, MAX(julianday(${DATE_NOW_IST}) - julianday(r.quote_submission_due_date)) as max_days FROM rfqs r ${JOIN_CLAUSE} WHERE ${rfqScope.whereClause}${filterWhere}`;
		const [ov, crit, ovDays] = await Promise.all([
			db.prepare(kpiValQ).bind(...allParams).first(),
			db.prepare(kpiBase + ` AND r.quote_submission_due_date <= date('now','+5 hours','+30 minutes','+2 days')`).bind(...allParams).first(),
			db.prepare(avgOvQ + " AND r.quote_submission_due_date IS NOT NULL").bind(...allParams).first()
		]);
		metrics = {
			totalRfqs,
			overdueValue: Number(ov?.v) || 0,
			avgDaysOverdue: Math.round(Number(ovDays?.avg_days) || 0),
			criticalOverdue: crit?.cnt || 0,
			oldestOverdueDays: Math.round(Number(ovDays?.max_days) || 0)
		};
	} else if (kpiMode === "due_this_week") {
		const avgQ = `SELECT AVG(julianday(r.quote_submission_due_date) - julianday(${DATE_NOW_IST})) as avg_days FROM rfqs r ${JOIN_CLAUSE} WHERE ${rfqScope.whereClause}${filterWhere}`;
		const [dv, ov, crit, avgD] = await Promise.all([
			db.prepare(kpiValQ).bind(...allParams).first(),
			db.prepare(kpiBase + ` AND r.quote_submission_due_date < ${DATE_NOW_IST}`).bind(...allParams).first(),
			db.prepare(kpiBase + ` AND r.quote_submission_due_date <= date('now','+5 hours','+30 minutes','+2 days')`).bind(...allParams).first(),
			db.prepare(avgQ + " AND r.quote_submission_due_date IS NOT NULL").bind(...allParams).first()
		]);
		const avg = Number(avgD?.avg_days) || 0;
		metrics = {
			totalRfqs,
			overdueCount: ov?.cnt || 0,
			avgDaysRemaining: Math.round(avg * 10) / 10,
			criticalDue: crit?.cnt || 0,
			dueValue: Number(dv?.v) || 0
		};
	} else if (kpiMode === "priority") {
		const [pv, oc, ov, wc, lc] = await Promise.all([
			db.prepare(kpiValQ + ` AND ${SQL.active}`).bind(...allParams).first(),
			db.prepare(kpiBase + ` AND ${SQL.active}`).bind(...allParams).first(),
			db.prepare(kpiBase + ` AND r.quote_submission_due_date < ${DATE_NOW_IST} AND ${SQL.active}`).bind(...allParams).first(),
			db.prepare(kpiBase + " AND r.status = 'won'").bind(...allParams).first(),
			db.prepare(kpiBase + " AND r.status = 'lost'").bind(...allParams).first()
		]);
		const wonCount = wc?.cnt || 0;
		const lostCount = lc?.cnt || 0;
		const winRate = wonCount + lostCount > 0 ? Math.round(wonCount / (wonCount + lostCount) * 100) : 0;
		metrics = {
			totalRfqs,
			openCount: oc?.cnt || 0,
			pipelineValue: Number(pv?.v) || 0,
			overdueCount: ov?.cnt || 0,
			winRate
		};
	} else if (kpiMode === "value") {
		const maxValQ = `SELECT MAX(r.estimated_value) as v FROM rfqs r ${JOIN_CLAUSE} WHERE ${rfqScope.whereClause}${filterWhere}`;
		const [tv, wc, lc, mx] = await Promise.all([
			db.prepare(kpiValQ).bind(...allParams).first(),
			db.prepare(kpiBase + " AND r.status = 'won'").bind(...allParams).first(),
			db.prepare(kpiBase + " AND r.status = 'lost'").bind(...allParams).first(),
			db.prepare(maxValQ).bind(...allParams).first()
		]);
		const totalVal = Number(tv?.v) || 0;
		const wonCount = wc?.cnt || 0;
		const lostCount = lc?.cnt || 0;
		const winRate = wonCount + lostCount > 0 ? Math.round(wonCount / (wonCount + lostCount) * 100) : 0;
		metrics = {
			totalRfqs,
			totalValue: totalVal,
			avgValue: totalRfqs > 0 ? Math.round(totalVal / totalRfqs) : 0,
			winRate,
			largestRfq: Number(mx?.v) || 0
		};
	} else if (kpiMode === "year") {
		const yearSumWonQ = `SELECT SUM(COALESCE(r.total_quote_value, r.estimated_value)) as v FROM rfqs r ${JOIN_CLAUSE} WHERE ${rfqScope.whereClause}${filterWhere} AND r.status = 'won'`;
		const yearSumLostQ = `SELECT SUM(COALESCE(r.total_quote_value, r.estimated_value)) as v FROM rfqs r ${JOIN_CLAUSE} WHERE ${rfqScope.whereClause}${filterWhere} AND r.status = 'lost'`;
		const [wv, lv, wc, lc] = await Promise.all([
			db.prepare(yearSumWonQ).bind(...allParams).first(),
			db.prepare(yearSumLostQ).bind(...allParams).first(),
			db.prepare(kpiBase + " AND r.status = 'won'").bind(...allParams).first(),
			db.prepare(kpiBase + " AND r.status = 'lost'").bind(...allParams).first()
		]);
		const wonCount = wc?.cnt || 0;
		const lostCount = lc?.cnt || 0;
		const winRate = wonCount + lostCount > 0 ? Math.round(wonCount / (wonCount + lostCount) * 100) : 0;
		const totalVal = (Number(wv?.v) || 0) + (Number(lv?.v) || 0);
		metrics = {
			totalRfqs,
			revenueWon: Number(wv?.v) || 0,
			revenueLost: Number(lv?.v) || 0,
			winRate,
			avgRfqValue: totalRfqs > 0 ? Math.round(totalVal / totalRfqs) : 0
		};
	} else {
		const wonYearStr = new Date(Date.now() + 5.5 * 36e5).getFullYear().toString();
		const [ov, dw, pv, wy] = await Promise.all([
			db.prepare(kpiBase + ` AND r.quote_submission_due_date < ${DATE_NOW_IST} AND ${SQL.active}`).bind(...allParams).first(),
			db.prepare(kpiBase + ` AND r.quote_submission_due_date BETWEEN ${DATE_NOW_IST} AND date('now','+5 hours','+30 minutes','+7 days') AND ${SQL.active}`).bind(...allParams).first(),
			db.prepare(kpiValQ + ` AND ${SQL.pipeline}`).bind(...allParams).first(),
			db.prepare("SELECT SUM(COALESCE(total_quote_value, estimated_value)) as v FROM rfqs WHERE company_id = ? AND status = 'won' AND strftime('%Y', updated_at) = ?").bind(user.company_id, wonYearStr).first()
		]);
		metrics = {
			totalRfqs,
			overdueCount: ov?.cnt || 0,
			dueThisWeekCount: dw?.cnt || 0,
			pipelineValue: Number(pv?.v) || 0,
			wonThisYearValue: Number(wy?.v) || 0
		};
	}
	const customers = (await db.prepare("SELECT DISTINCT c.company_name FROM rfqs r JOIN customers c ON r.customer_id = c.id WHERE r.company_id = ? AND c.company_name IS NOT NULL ORDER BY c.company_name").bind(user.company_id).all()).results.map((c) => c.company_name);
	let customerDisplayName = customerFilter;
	if (customerFilter.startsWith("cust-")) {
		const cust = await db.prepare("SELECT company_name FROM customers WHERE id = ? AND company_id = ?").bind(customerFilter, user.company_id).first();
		if (cust) customerDisplayName = cust.company_name;
	}
	const years = (await db.prepare("SELECT DISTINCT strftime('%Y', created_at) as yr FROM rfqs WHERE company_id = ? ORDER BY yr DESC").bind(user.company_id).all()).results.map((y) => y.yr).filter(Boolean);
	const hasFilters = !!(filterPreset || statusFilter || statusInFilter || customerFilter || rfqDateFilter || dueDateFilter || priorityFilter || valueFilter || yearFilter || fromDate || toDate);
	const activeChips = [];
	if (filterPreset === "pipeline") activeChips.push({
		label: "Pipeline Value (Quoted RFQs with Value > 0)",
		key: "filter",
		value: "pipeline"
	});
	if (statusFilter) activeChips.push({
		label: `Stage: ${STAGE_LABELS[statusFilter] || statusFilter}`,
		key: "status",
		value: statusFilter
	});
	if (statusInFilter) activeChips.push({
		label: `Stages: ${statusInFilter.split(",").map((s) => STAGE_LABELS[s.trim()] || s.trim()).join(", ")}`,
		key: "status_in",
		value: statusInFilter
	});
	if (customerFilter) activeChips.push({
		label: `Customer: ${customerDisplayName}`,
		key: "customer",
		value: customerFilter
	});
	if (rfqDateFilter) activeChips.push({
		label: `RFQ Date: ${{
			today: "Today",
			yesterday: "Yesterday",
			last_7: "Last 7 Days",
			last_30: "Last 30 Days",
			this_month: "This Month",
			last_month: "Last Month",
			this_quarter: "This Quarter",
			last_quarter: "Last Quarter",
			this_year: "This Year",
			last_year: "Last Year",
			all_time: "All Time"
		}[rfqDateFilter] || rfqDateFilter}`,
		key: "rfq_date",
		value: rfqDateFilter
	});
	if (dueDateFilter) activeChips.push({
		label: `Due Date: ${{
			overdue: "Overdue",
			due_today: "Due Today",
			due_tomorrow: "Due Tomorrow",
			due_this_week: "Due This Week",
			upcoming: "Upcoming"
		}[dueDateFilter] || dueDateFilter}`,
		key: "due_date",
		value: dueDateFilter
	});
	if (priorityFilter) activeChips.push({
		label: `Priority: ${priorityFilter}`,
		key: "priority",
		value: priorityFilter
	});
	if (valueFilter) activeChips.push({
		label: `Value: ${{
			"0_10k": "₹0–10k",
			"10k_50k": "₹10k–50k",
			"50k_1L": "₹50k–1L",
			"1L_plus": "₹1L+"
		}[valueFilter] || valueFilter}`,
		key: "value",
		value: valueFilter
	});
	if (yearFilter) activeChips.push({
		label: `Year: ${yearFilter}`,
		key: "year",
		value: yearFilter
	});
	if (fromDate) activeChips.push({
		label: `From: ${fromDate}`,
		key: "from_date",
		value: fromDate
	});
	if (toDate) activeChips.push({
		label: `To: ${toDate}`,
		key: "to_date",
		value: toDate
	});
	function removeFilterUrl(key) {
		const params = new URLSearchParams(Astro.url.searchParams);
		params.delete(key);
		const qs = params.toString();
		return `/workspace/rfqs${qs ? "?" + qs : ""}`;
	}
	function clearAllUrl() {
		return "/workspace/rfqs";
	}
	function paginationUrl(p, pp) {
		const params = new URLSearchParams(Astro.url.searchParams);
		params.set("page", String(p));
		if (pp) params.set("per_page", String(pp));
		return `/workspace/rfqs?${params.toString()}`;
	}
	function getPageNumbers(current, total) {
		if (total <= 7) return Array.from({ length: total }, (_, i) => i + 1);
		const pages = [1];
		if (current > 3) pages.push("...");
		for (let i = Math.max(2, current - 1); i <= Math.min(total - 1, current + 1); i++) pages.push(i);
		if (current < total - 2) pages.push("...");
		pages.push(total);
		return pages;
	}
	const pageNumbers = getPageNumbers(currentPage, totalPages);
	const showFrom = totalRfqs === 0 ? 0 : offset + 1;
	const showTo = Math.min(offset + perPage, totalRfqs);
	return renderTemplate`${renderComponent($$result, "WorkspaceLayout", $$WorkspaceLayout, {
		"title": "RFQs",
		"user": user
	}, { "default": ($$result) => renderTemplate`${isPdMonitor ? renderTemplate`${renderComponent($$result, "PdRfqMonitor", $$PdRfqMonitor, {
		"user": user,
		"db": db
	})}` : renderTemplate`${maybeRenderHead($$result)}<div class="space-y-4 sm:space-y-6"><!-- Header --><div class="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4"><div><h1 class="heading-1-workspace">RFQ Workflow Monitor</h1><p class="text-text-muted text-sm mt-1">${totalRfqs} RFQ${totalRfqs !== 1 ? "s" : ""}${hasFilters ? " (filtered)" : ""}</p></div><div class="flex gap-2">${can$1("rfqs", "create") && renderTemplate`<a href="/workspace/rfqs/new/" class="inline-flex items-center gap-2 px-4 py-2.5 bg-primary hover:bg-primary-hover text-white rounded-lg text-sm font-medium transition-colors"><svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path d="M12 5v14M5 12h14"></path></svg>Create RFQ</a>`}</div></div><div>${hasFinancialAccess && renderTemplate`${renderComponent($$result, "RfqKpiCards", $$RfqKpiCards, {
		"kpiMode": kpiMode,
		"metrics": metrics,
		"defaultCurrency": defaultCurrency,
		"yearFilter": yearFilter
	})}`}${hasFilters && renderTemplate`<p class="text-xs text-text-muted mt-1.5 flex items-center gap-1"><svg class="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path d="M3 4a1 1 0 011-1h16a1 1 0 011 1v2.586a1 1 0 01-.293.707l-6.414 6.414a1 1 0 00-.293.707V17l-4 4v-6.586a1 1 0 00-.293-.707L3.293 7.293A1 1 0 013 6.586V4z"></path></svg>Based on current filters</p>`}</div><!-- Filter Bar — hidden when viewing a specific stage (e.g. ?status=costing) to prevent navigation to unrelated stages -->${!statusFilter && renderTemplate`<div class="bg-surface-card border border-border rounded-lg p-3"><div class="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-7 gap-2"><select id="filter-status" class="w-full px-3 py-2 pr-7 bg-surface border border-border rounded-lg text-xs focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary transition-colors appearance-none cursor-pointer" data-key="status"><option value="">Stage</option><option value="open"${addAttribute(statusFilter === "open", "selected")}>All Active</option><option value="new"${addAttribute(statusFilter === "new", "selected")}>RFQ Received</option><option value="reviewing"${addAttribute(statusFilter === "reviewing", "selected")}>RFQ Preparation</option><option value="parallel_review"${addAttribute(statusFilter === "parallel_review", "selected")}>Department Review</option><option value="consolidation"${addAttribute(statusFilter === "consolidation", "selected")}>PD Consolidation</option><option value="costing"${addAttribute(statusFilter === "costing", "selected")}>Customer Pricing</option><option value="management_review"${addAttribute(statusFilter === "management_review", "selected")}>Management Review</option><option value="quote_ready"${addAttribute(statusFilter === "quote_ready", "selected")}>Quote Ready</option><option value="quote_sent"${addAttribute(statusFilter === "quote_sent", "selected")}>Quote Submitted</option></select><select id="filter-customer" class="w-full px-3 py-2 pr-7 bg-surface border border-border rounded-lg text-xs focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary transition-colors appearance-none cursor-pointer" data-key="customer"><option value="">Customer</option>${customers.map((c) => renderTemplate`<option${addAttribute(c, "value")}${addAttribute(customerFilter === c, "selected")}>${c}</option>`)}</select><select id="filter-rfq-date" class="w-full px-3 py-2 pr-7 bg-surface border border-border rounded-lg text-xs focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary transition-colors appearance-none cursor-pointer" data-key="rfq_date"><option value="">RFQ Date</option><option value="today"${addAttribute(rfqDateFilter === "today", "selected")}>Today</option><option value="yesterday"${addAttribute(rfqDateFilter === "yesterday", "selected")}>Yesterday</option><option value="last_7"${addAttribute(rfqDateFilter === "last_7", "selected")}>Last 7 Days</option><option value="last_30"${addAttribute(rfqDateFilter === "last_30", "selected")}>Last 30 Days</option><option value="this_month"${addAttribute(rfqDateFilter === "this_month", "selected")}>This Month</option><option value="last_month"${addAttribute(rfqDateFilter === "last_month", "selected")}>Last Month</option><option value="this_quarter"${addAttribute(rfqDateFilter === "this_quarter", "selected")}>This Quarter</option><option value="last_quarter"${addAttribute(rfqDateFilter === "last_quarter", "selected")}>Last Quarter</option><option value="this_year"${addAttribute(rfqDateFilter === "this_year", "selected")}>This Year</option><option value="last_year"${addAttribute(rfqDateFilter === "last_year", "selected")}>Last Year</option><option value="all_time"${addAttribute(rfqDateFilter === "all_time", "selected")}>All Time</option></select><select id="filter-year" class="w-full px-3 py-2 pr-7 bg-surface border border-border rounded-lg text-xs focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary transition-colors appearance-none cursor-pointer" data-key="year"><option value="">Year</option>${years.map((y) => renderTemplate`<option${addAttribute(y, "value")}${addAttribute(yearFilter === y, "selected")}>${y}</option>`)}</select><select id="filter-due-date" class="w-full px-3 py-2 pr-7 bg-surface border border-border rounded-lg text-xs focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary transition-colors appearance-none cursor-pointer" data-key="due_date"><option value="">Due Date</option><option value="overdue"${addAttribute(dueDateFilter === "overdue", "selected")}>Overdue</option><option value="due_today"${addAttribute(dueDateFilter === "due_today", "selected")}>Due Today</option><option value="due_tomorrow"${addAttribute(dueDateFilter === "due_tomorrow", "selected")}>Due Tomorrow</option><option value="due_this_week"${addAttribute(dueDateFilter === "due_this_week", "selected")}>Due This Week</option><option value="upcoming"${addAttribute(dueDateFilter === "upcoming", "selected")}>Upcoming</option></select><select id="filter-priority" class="w-full px-3 py-2 pr-7 bg-surface border border-border rounded-lg text-xs focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary transition-colors appearance-none cursor-pointer" data-key="priority"><option value="">Priority</option><option value="critical"${addAttribute(priorityFilter === "critical", "selected")}>Critical</option><option value="high"${addAttribute(priorityFilter === "high", "selected")}>High</option><option value="medium"${addAttribute(priorityFilter === "medium", "selected")}>Medium</option><option value="low"${addAttribute(priorityFilter === "low", "selected")}>Low</option></select><select id="filter-value" class="w-full px-3 py-2 pr-7 bg-surface border border-border rounded-lg text-xs focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary transition-colors appearance-none cursor-pointer" data-key="value"><option value="">Value</option><option value="0_10k"${addAttribute(valueFilter === "0_10k", "selected")}>₹0–10k</option><option value="10k_50k"${addAttribute(valueFilter === "10k_50k", "selected")}>₹10k–50k</option><option value="50k_1L"${addAttribute(valueFilter === "50k_1L", "selected")}>₹50k–1L</option><option value="1L_plus"${addAttribute(valueFilter === "1L_plus", "selected")}>₹1L+</option></select></div><details class="mt-3"${addAttribute(!!(fromDate || toDate), "open")}><summary class="text-xs text-text-muted cursor-pointer hover:text-text transition-colors select-none">Advanced Search</summary><div class="mt-2 space-y-2"><div class="grid grid-cols-2 sm:grid-cols-4 gap-2 items-end"><div><label for="from-date" class="text-xs text-text-muted block mb-1">From Date</label><input type="date" id="from-date"${addAttribute(fromDate, "value")} class="w-full px-3 py-2 bg-surface border border-border rounded-lg text-xs focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary transition-colors"></div><div><label for="to-date" class="text-xs text-text-muted block mb-1">To Date</label><input type="date" id="to-date"${addAttribute(toDate, "value")} class="w-full px-3 py-2 bg-surface border border-border rounded-lg text-xs focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary transition-colors"></div><button id="apply-date-range" class="px-3 py-2 bg-primary hover:bg-primary-hover text-white rounded-lg text-xs font-medium transition-colors">Apply Range</button>${(fromDate || toDate) && renderTemplate`<button id="clear-date-range" class="px-3 py-2 border border-border hover:bg-surface-card rounded-lg text-xs transition-colors">Clear Range</button>`}</div><form method="GET" class="relative"><svg class="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-text-muted" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="8"></circle><path d="M21 21l-4.35-4.35"></path></svg><input type="text" name="q"${addAttribute(search, "value")} placeholder="Search by RFQ#, part name, customer..." class="w-full pl-10 pr-4 py-2 bg-surface border border-border rounded-lg text-sm focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary transition-colors">${statusFilter && renderTemplate`<input type="hidden" name="status"${addAttribute(statusFilter, "value")}>`}${customerFilter && renderTemplate`<input type="hidden" name="customer"${addAttribute(customerFilter, "value")}>`}${rfqDateFilter && renderTemplate`<input type="hidden" name="rfq_date"${addAttribute(rfqDateFilter, "value")}>`}${dueDateFilter && renderTemplate`<input type="hidden" name="due_date"${addAttribute(dueDateFilter, "value")}>`}${priorityFilter && renderTemplate`<input type="hidden" name="priority"${addAttribute(priorityFilter, "value")}>`}${valueFilter && renderTemplate`<input type="hidden" name="value"${addAttribute(valueFilter, "value")}>`}${yearFilter && renderTemplate`<input type="hidden" name="year"${addAttribute(yearFilter, "value")}>`}${fromDate && renderTemplate`<input type="hidden" name="from_date"${addAttribute(fromDate, "value")}>`}${toDate && renderTemplate`<input type="hidden" name="to_date"${addAttribute(toDate, "value")}>`}</form></div></details></div>`}<!-- Filter Chips — hidden when viewing a specific stage to prevent breaking out of stage view -->${!statusFilter && activeChips.length > 0 && renderTemplate`<div class="flex flex-wrap items-center gap-2">${activeChips.map((chip) => renderTemplate`<a${addAttribute(removeFilterUrl(chip.key), "href")} class="inline-flex items-center gap-1 px-2.5 py-1 bg-primary/10 border border-primary/30 rounded-full text-xs text-primary hover:bg-primary/20 transition-colors capitalize">${chip.label}<svg class="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path d="M6 18L18 6M6 6l12 12"></path></svg></a>`)}<a${addAttribute(clearAllUrl(), "href")} class="text-xs text-text-muted hover:text-danger transition-colors">Clear All</a></div>`}<!-- RFQ List -->${rfqs.results.length === 0 ? renderTemplate`<div class="text-center py-16 bg-surface-card border border-border rounded-xl"><div class="w-16 h-16 bg-surface-elevated rounded-full flex items-center justify-center mx-auto mb-4"><svg class="w-8 h-8 text-text-muted" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.5"><path d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2"></path></svg></div><p class="text-text-muted">${hasFilters || search ? "No RFQs match your filters." : "No RFQs yet."}</p>${!hasFilters && !search && can$1("rfqs", "create") && renderTemplate`<a href="/workspace/rfqs/new/" class="inline-block mt-3 text-sm text-primary hover:underline">Create your first RFQ →</a>`}</div>` : renderTemplate`${renderComponent($$result, "Fragment", Fragment, {}, { "default": ($$result) => renderTemplate`<div class="space-y-3 lg:hidden">${rfqs.results.map((r) => {
		const displayStage = getDisplayStage(r.id, r.status);
		const daysLeft = getDaysLeft(r.quote_submission_due_date, r.status);
		return renderTemplate`<a${addAttribute(`/workspace/rfqs/${r.id}/`, "href")} class="block bg-surface-card border border-border rounded-lg p-4 hover:border-primary/50 transition-colors"><div class="flex items-start justify-between gap-2"><div class="min-w-0"><p class="font-medium text-primary text-sm">${r.rfq_number}</p><p class="text-sm truncate mt-0.5">${r.part_name || "—"}</p>${r.customer_name && renderTemplate`<p class="text-xs text-text-muted mt-0.5">${r.customer_name}</p>`}</div><span${addAttribute(["text-[11px] font-medium rounded-md px-2 py-0.5 border whitespace-nowrap shrink-0", STAGE_COLORS[r.status] || "bg-gray-500/15 text-gray-400 border-gray-500/30"], "class:list")}>${displayStage}</span></div><div class="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-text-muted">${r.quote_submission_due_date && renderTemplate`<span${addAttribute(["font-medium", daysLeft !== null && daysLeft < 0 ? "text-danger" : daysLeft !== null && daysLeft < 3 ? "text-warning" : ""], "class:list")}>${(/* @__PURE__ */ new Date(r.quote_submission_due_date + "T00:00:00Z")).toLocaleDateString("en-IN", {
			day: "2-digit",
			month: "short"
		})}${daysLeft !== null && (daysLeft < 0 ? " 🔴" : daysLeft < 3 ? " 🟡" : " 🟢")}</span>`}${r.priority && renderTemplate`<span${addAttribute(["capitalize font-medium", r.priority === "critical" ? "text-danger" : r.priority === "high" ? "text-orange-400" : ""], "class:list")}>${r.priority}</span>`}${(() => {
			const v = formatRfqValue(r.status, r.total_quote_value || r.estimated_value, r.currency_code, !!r.quote_submitted_at);
			return v.visible ? renderTemplate`<span class="font-medium"${addAttribute(v.full, "title")}>${v.compact}</span>` : renderTemplate`<span class="text-text-muted" title="RFQ Value is hidden until the quotation is Quote Ready">—</span>`;
		})()}</div></a>`;
	})}</div><div class="hidden lg:block overflow-x-auto"><table class="w-full text-sm min-w-[800px]"><thead><tr class="border-b border-border text-left"><th class="pb-3 pl-2 font-medium text-text-muted text-xs">RFQ #</th><th class="pb-3 font-medium text-text-muted text-xs">Part Name</th><th class="pb-3 font-medium text-text-muted text-xs">Customer</th><th class="pb-3 font-medium text-text-muted text-xs">Current Stage</th><th class="pb-3 font-medium text-text-muted text-xs">Target Quote Date</th><th class="pb-3 font-medium text-text-muted text-xs">Priority</th><th class="pb-3 pr-2 font-medium text-text-muted text-xs text-right">Value</th></tr></thead><tbody class="divide-y divide-border">${rfqs.results.map((r) => {
		const displayStage = getDisplayStage(r.id, r.status);
		const daysLeft = getDaysLeft(r.quote_submission_due_date, r.status);
		return renderTemplate`<tr class="hover:bg-surface-card/50 transition-colors"><td class="py-3 pl-2 pr-4"><a${addAttribute(`/workspace/rfqs/${r.id}/`, "href")} class="font-medium text-primary hover:underline">${r.rfq_number}</a>${r.internal_rfq_reference && renderTemplate`<p class="text-[10px] text-text-muted mt-0.5">${r.internal_rfq_reference}</p>`}</td><td class="py-3 pr-4 truncate max-w-[160px]">${r.part_name || "—"}</td><td class="py-3 pr-4 text-text-muted truncate max-w-[130px]">${r.customer_name || "—"}</td><td class="py-3 pr-4"><span${addAttribute(["text-[11px] font-medium rounded-md px-2 py-0.5 border whitespace-nowrap", STAGE_COLORS[r.status] || "bg-gray-500/15 text-gray-400 border-gray-500/30"], "class:list")}>${displayStage}</span></td><td class="py-3 pr-4 text-xs whitespace-nowrap">${r.quote_submission_due_date ? renderTemplate`<span${addAttribute(["font-medium", daysLeft === null ? "" : daysLeft < 0 ? "text-danger" : daysLeft === 0 ? "text-danger" : daysLeft < 3 ? "text-warning" : "text-text-muted"], "class:list")}>${(/* @__PURE__ */ new Date(r.quote_submission_due_date + "T00:00:00Z")).toLocaleDateString("en-IN", {
			day: "2-digit",
			month: "short",
			year: "numeric"
		})}${daysLeft !== null && (daysLeft < 0 ? " 🔴" : daysLeft === 0 ? " 🔴" : daysLeft < 3 ? " 🟡" : " 🟢")}</span>` : renderTemplate`<span class="text-text-muted">—</span>`}</td><td class="py-3 pr-4"><span${addAttribute(["text-xs font-medium capitalize px-2 py-0.5 rounded-full", r.priority === "critical" ? "bg-red-500/15 text-red-400" : r.priority === "high" ? "bg-orange-500/15 text-orange-400" : r.priority === "medium" ? "bg-yellow-500/15 text-yellow-400" : "bg-gray-500/10 text-text-muted"], "class:list")}>${r.priority || "normal"}</span></td><td class="py-3 pr-2 text-xs text-right font-medium">${(() => {
			const v = formatRfqValue(r.status, r.total_quote_value || r.estimated_value, r.currency_code, !!r.quote_submitted_at);
			return v.visible ? renderTemplate`<span${addAttribute(v.full, "title")}>${v.compact}</span>` : renderTemplate`<span class="text-text-muted" title="RFQ Value is hidden until the quotation is Quote Ready">—</span>`;
		})()}</td></tr>`;
	})}</tbody></table></div>` })}`}${totalPages > 0 && renderTemplate`<div class="flex flex-col sm:flex-row items-center justify-between gap-3 pt-2"><div class="flex items-center gap-2 text-xs text-text-muted"><span>Showing ${showFrom}–${showTo} of ${totalRfqs} RFQs</span><select id="per-page-select" class="ml-2 px-2 py-1 bg-surface border border-border rounded text-xs focus:outline-none focus:border-primary">${[
		10,
		25,
		50,
		100
	].map((n) => renderTemplate`<option${addAttribute(n, "value")}${addAttribute(perPage === n, "selected")}>${n} per page</option>`)}</select></div>${totalPages > 1 && renderTemplate`<nav class="flex items-center gap-1" aria-label="Pagination"><a${addAttribute(currentPage > 1 ? paginationUrl(currentPage - 1) : void 0, "href")}${addAttribute(["px-2.5 py-1.5 text-xs rounded border transition-colors", currentPage <= 1 ? "border-border text-text-muted/40 pointer-events-none" : "border-border text-text-muted hover:bg-surface-card hover:text-text"], "class:list")}${addAttribute(currentPage <= 1, "aria-disabled")}>Previous</a>${pageNumbers.map((p) => p === "..." ? renderTemplate`<span class="px-2 py-1.5 text-xs text-text-muted">…</span>` : renderTemplate`<a${addAttribute(paginationUrl(p), "href")}${addAttribute(["px-2.5 py-1.5 text-xs rounded border transition-colors", p === currentPage ? "border-primary bg-primary text-white" : "border-border text-text-muted hover:bg-surface-card hover:text-text"], "class:list")}${addAttribute(p === currentPage ? "page" : void 0, "aria-current")}>${p}</a>`)}<a${addAttribute(currentPage < totalPages ? paginationUrl(currentPage + 1) : void 0, "href")}${addAttribute(["px-2.5 py-1.5 text-xs rounded border transition-colors", currentPage >= totalPages ? "border-border text-text-muted/40 pointer-events-none" : "border-border text-text-muted hover:bg-surface-card hover:text-text"], "class:list")}${addAttribute(currentPage >= totalPages, "aria-disabled")}>Next</a></nav>`}</div>`}</div>`}` })}${renderScript($$result, "C:/Sheet Metal Calculator/src/pages/workspace/rfqs/index.astro?astro&type=script&index=0&lang.ts")}`;
}, "C:/Sheet Metal Calculator/src/pages/workspace/rfqs/index.astro", void 0);
var $$file = "C:/Sheet Metal Calculator/src/pages/workspace/rfqs/index.astro";
var $$url = "/workspace/rfqs/";
//#endregion
//#region \0virtual:astro:page:src/pages/workspace/rfqs/index@_@astro
var page = () => rfqs_exports;
//#endregion
export { page };
