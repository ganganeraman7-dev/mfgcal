globalThis.process ??= {};
globalThis.process.env ??= {};
import { n as __exportAll } from "./rolldown-runtime_Upwk45wU.mjs";
import { n as calculateProjectMilestoneReadiness, t as calculateMilestoneReadiness } from "./milestone-readiness-engine_BwmWUeA8.mjs";
import { env } from "cloudflare:workers";
//#region src/pages/workspace/api/milestone-readiness.ts
/**
* Milestone Readiness — Read-Only API Endpoint
*
* Phase 11B: Exposes the deterministic readiness calculation engine.
* Thin transport layer — all logic lives in milestone-readiness-engine.ts.
*
* Supports:
*   GET ?milestone_id=...&project_id=...   → single milestone readiness
*   GET ?project_id=...                    → project-level readiness (all milestones)
*
* No mutation endpoints. Phase 11A remains responsible for configuring requirements.
*
* Authorization: Requires authenticated user with workspace access.
* Company isolation enforced by the engine.
*/
var milestone_readiness_exports = /* @__PURE__ */ __exportAll({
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
	const projectId = url.searchParams.get("project_id");
	const milestoneId = url.searchParams.get("milestone_id");
	if (!projectId) return json({ error: "project_id is required." }, 400);
	if (milestoneId) {
		const result = await calculateMilestoneReadiness(db, companyId, projectId, milestoneId);
		if (!result.success) return json({
			success: false,
			error: result.error
		}, 400);
		return json({
			success: true,
			data: result.data
		});
	}
	const result = await calculateProjectMilestoneReadiness(db, companyId, projectId);
	if (!result.success) return json({
		success: false,
		error: result.error
	}, 400);
	return json({
		success: true,
		data: result.data
	});
};
//#endregion
//#region \0virtual:astro:page:src/pages/workspace/api/milestone-readiness@_@ts
var page = () => milestone_readiness_exports;
//#endregion
export { page };
