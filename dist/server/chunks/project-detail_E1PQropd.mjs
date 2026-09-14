globalThis.process ??= {};
globalThis.process.env ??= {};
import { n as __exportAll } from "./rolldown-runtime_Upwk45wU.mjs";
import { a as getProjectDetail, i as getMilestoneOverview, n as calculateProjectKpis, r as calculateScheduleVariance, t as calculateProgressSummary } from "./project-execution-service_BOSRqWxY.mjs";
import { env } from "cloudflare:workers";
//#region src/pages/workspace/api/project-detail.ts
/**
* Project Detail — REST API Endpoint
*
* Phase 7.1: Project Detail Workspace Foundation
*
* Endpoints:
*   GET ?id=<projectId>                — Full project detail (KPI, progress, milestones, schedule variance)
*   GET ?id=<projectId>&section=kpi    — KPI summary only
*   GET ?id=<projectId>&section=progress — Progress summary only
*   GET ?id=<projectId>&section=variance — Schedule variance only
*   GET ?id=<projectId>&section=milestones — Milestone overview only
*
* All operations scoped by company_id.
* Requires 'projects' view permission.
*/
var project_detail_exports = /* @__PURE__ */ __exportAll({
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
	const can = locals.can;
	if (!can("projects", "view")) return json({ error: "Forbidden. Insufficient permissions." }, 403);
	const db = env.DB;
	const companyId = user.company_id;
	const projectId = url.searchParams.get("id");
	if (!projectId) return json({
		success: false,
		error: "Missing required parameter: id"
	}, 400);
	const section = url.searchParams.get("section");
	if (section === "kpi") {
		const result = await calculateProjectKpis(db, companyId, projectId);
		if (!result.success) return json({
			success: false,
			error: result.error
		}, 404);
		return json({
			success: true,
			data: result.data
		});
	}
	if (section === "progress") {
		const result = await calculateProgressSummary(db, companyId, projectId);
		if (!result.success) return json({
			success: false,
			error: result.error
		}, 404);
		return json({
			success: true,
			data: result.data
		});
	}
	if (section === "variance") {
		const result = await calculateScheduleVariance(db, companyId, projectId);
		if (!result.success) return json({
			success: false,
			error: result.error
		}, 404);
		return json({
			success: true,
			data: result.data
		});
	}
	if (section === "milestones") {
		const result = await getMilestoneOverview(db, companyId, projectId);
		if (!result.success) return json({
			success: false,
			error: result.error
		}, 404);
		return json({
			success: true,
			data: result.data
		});
	}
	const result = await getProjectDetail(db, companyId, projectId);
	if (!result.success) return json({
		success: false,
		error: result.error
	}, 404);
	return json({
		success: true,
		data: result.data
	});
};
//#endregion
//#region \0virtual:astro:page:src/pages/workspace/api/project-detail@_@ts
var page = () => project_detail_exports;
//#endregion
export { page };
