globalThis.process ??= {};
globalThis.process.env ??= {};
import { n as __exportAll } from "./rolldown-runtime_Upwk45wU.mjs";
import { i as can, m as resolveAccessType } from "./rbac_CovylN5n.mjs";
import { i as getProjectExpandedDetail, o as getProjectTasksPaginated } from "./project-status-service_Dtx9w9mJ.mjs";
import { env } from "cloudflare:workers";
//#region src/pages/workspace/api/project-status-detail.ts
var project_status_detail_exports = /* @__PURE__ */ __exportAll({
	GET: () => GET,
	prerender: () => false
});
var json = (d, s = 200) => new Response(JSON.stringify(d), {
	status: s,
	headers: { "Content-Type": "application/json" }
});
var GET = async ({ locals, url }) => {
	const user = locals.user;
	if (!user) return json({ error: "Unauthorized" }, 401);
	if (!user.company_id) return json({ error: "No workspace" }, 403);
	if (!can(resolveAccessType(user), "reports", "view")) return json({ error: "Forbidden" }, 403);
	const projectId = url.searchParams.get("id");
	if (!projectId) return json({ error: "Missing project id" }, 400);
	const db = env.DB;
	const tasksPage = parseInt(url.searchParams.get("tasks_page") || "0", 10);
	if (tasksPage > 0) {
		const tasksPageSize = parseInt(url.searchParams.get("tasks_page_size") || "50", 10);
		try {
			return json(await getProjectTasksPaginated(db, user.company_id, projectId, tasksPage, tasksPageSize));
		} catch (e) {
			return json({ error: e.message || "Failed to load tasks" }, 500);
		}
	}
	try {
		const detail = await getProjectExpandedDetail(db, user.company_id, projectId);
		const taskTotal = detail.tasks.length;
		return json({
			...detail,
			tasks_pagination: {
				total: taskTotal,
				page: 1,
				page_size: taskTotal,
				total_pages: 1,
				has_more: false
			}
		});
	} catch (e) {
		console.error("[Project Status Detail API Error]", e);
		return json({ error: e.message || "Failed to load project details" }, 500);
	}
};
//#endregion
//#region \0virtual:astro:page:src/pages/workspace/api/project-status-detail@_@ts
var page = () => project_status_detail_exports;
//#endregion
export { page };
