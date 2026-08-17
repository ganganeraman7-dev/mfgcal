globalThis.process ??= {};
globalThis.process.env ??= {};
import { n as __exportAll } from "./rolldown-runtime_Upwk45wU.mjs";
import { d as getTemplateSteps } from "./template-service_BnaU4rYa.mjs";
import { d as resolveAccessType } from "./rbac_DWywGumT.mjs";
import { i as loadWorkQueue, r as getDepartmentDisplayLabel } from "./work-queue_unlxXv_R.mjs";
import { env } from "cloudflare:workers";
//#region src/pages/workspace/api/queue.ts
var queue_exports = /* @__PURE__ */ __exportAll({ GET: () => GET });
var GET = async ({ locals }) => {
	const user = locals.user;
	if (!user || !user.company_id) return new Response(JSON.stringify({ error: "Unauthorized" }), {
		status: 401,
		headers: { "Content-Type": "application/json" }
	});
	const db = env.DB;
	const accessType = resolveAccessType(user);
	const templateSteps = await getTemplateSteps(db, user.company_id);
	const deptLabel = await getDepartmentDisplayLabel(db, user.company_id, accessType, templateSteps);
	const items = await loadWorkQueue(db, user, templateSteps);
	const overdueCount = items.filter((i) => i.sla === "Overdue" || i.sla === "Critical").length;
	return new Response(JSON.stringify({
		items,
		overdueCount,
		deptLabel,
		totalCount: items.length
	}), {
		status: 200,
		headers: {
			"Content-Type": "application/json",
			"Cache-Control": "no-store, no-cache, must-revalidate, private"
		}
	});
};
//#endregion
//#region \0virtual:astro:page:src/pages/workspace/api/queue@_@ts
var page = () => queue_exports;
//#endregion
export { page };
