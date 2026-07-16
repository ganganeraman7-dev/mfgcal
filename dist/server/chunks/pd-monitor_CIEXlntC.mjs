globalThis.process ??= {};
globalThis.process.env ??= {};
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
export { waitingOn as i, nextAction as n, reviewsStatus as r, daysInStage as t };
