globalThis.process ??= {};
globalThis.process.env ??= {};
import { n as __exportAll } from "./rolldown-runtime_Upwk45wU.mjs";
import { n as getMilestoneReadinessSummary, r as getReadinessRiskIndicators, t as batchGetWorkItemReadinessContext } from "./milestone-readiness-integration-service_BO81WpWs.mjs";
import { env } from "cloudflare:workers";
//#region src/pages/workspace/api/milestone-readiness-integration.ts
/**
* Milestone Readiness Integration — API Endpoint (Phase 11E)
*
* Provides:
*   GET ?action=dashboard_summary&project_id=...  → Readiness summary for project dashboard
*   GET ?action=risk&project_id=...              → Readiness risk indicators for KPI
*   GET ?action=work_context&task_ids=...        → Readiness context for work items (batch)
*
* No mutations — all read-only aggregation of Phase 11B engine results.
* Company isolation enforced by integration service.
*/
var milestone_readiness_integration_exports = /* @__PURE__ */ __exportAll({
	GET: () => GET,
	prerender: () => false
});
var json = (data, status = 200) => new Response(JSON.stringify(data), {
	status,
	headers: { "Content-Type": "application/json" }
});
var GET = async ({ locals, url }) => {
	const user = locals.user;
	if (!user) return json({ error: "Unauthorized" }, 401);
	if (!user.company_id) return json({ error: "No workspace" }, 403);
	const db = env.DB;
	const companyId = user.company_id;
	const action = url.searchParams.get("action");
	if (!action) return json({ error: "action parameter required (dashboard_summary, risk, work_context)" }, 400);
	switch (action) {
		case "dashboard_summary": {
			const projectId = url.searchParams.get("project_id");
			if (!projectId) return json({ error: "project_id required" }, 400);
			const result = await getMilestoneReadinessSummary(db, companyId, projectId);
			if (!result.success) return json({
				success: false,
				error: result.error
			}, 400);
			return json({
				success: true,
				data: result.data
			});
		}
		case "risk": {
			const projectId = url.searchParams.get("project_id");
			if (!projectId) return json({ error: "project_id required" }, 400);
			const result = await getReadinessRiskIndicators(db, companyId, projectId);
			if (!result.success) return json({
				success: false,
				error: result.error
			}, 400);
			return json({
				success: true,
				data: result.data
			});
		}
		case "work_context": {
			const taskIdsParam = url.searchParams.get("task_ids");
			if (!taskIdsParam) return json({ error: "task_ids required (comma-separated)" }, 400);
			const taskIds = taskIdsParam.split(",").map((s) => s.trim()).filter(Boolean);
			if (taskIds.length === 0) return json({ error: "At least one task_id required" }, 400);
			if (taskIds.length > 50) return json({ error: "Maximum 50 task_ids per request" }, 400);
			const contextMap = await batchGetWorkItemReadinessContext(db, companyId, taskIds);
			const contexts = {};
			for (const [taskId, ctx] of contextMap) contexts[taskId] = ctx;
			return json({
				success: true,
				data: contexts
			});
		}
		default: return json({ error: `Unknown action: ${action}. Valid: dashboard_summary, risk, work_context` }, 400);
	}
};
//#endregion
//#region \0virtual:astro:page:src/pages/workspace/api/milestone-readiness-integration@_@ts
var page = () => milestone_readiness_integration_exports;
//#endregion
export { page };
