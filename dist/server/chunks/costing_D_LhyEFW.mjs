globalThis.process ??= {};
globalThis.process.env ??= {};
import { n as __exportAll } from "./rolldown-runtime_Upwk45wU.mjs";
import { i as can, p as resolveAccessType } from "./rbac_CXsJaLWw.mjs";
import { a as createCostSheet, c as recalculateCostSheet, d as submitQuotation, i as compareQuotations, l as rejectCostSheet, o as createQuotation, s as getCostingMetrics, t as approveCostSheet, u as submitForApproval } from "./engine_hPzjm6Qx.mjs";
import { env } from "cloudflare:workers";
//#region src/pages/workspace/api/costing.ts
var costing_exports = /* @__PURE__ */ __exportAll({
	GET: () => GET,
	POST: () => POST,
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
	if (!can(resolveAccessType(user), "costing", "view")) return json({ error: "Forbidden. Insufficient permissions for costing data." }, 403);
	const db = env.DB;
	const action = url.searchParams.get("action");
	try {
		if (action === "metrics") return json(await getCostingMetrics(db, user.company_id));
		if (action === "compare") return json(await compareQuotations(db, url.searchParams.get("rfq_id"), user.company_id));
		return json({ error: "action required" }, 400);
	} catch (e) {
		return json({ error: e.message }, 500);
	}
};
var POST = async ({ locals, request }) => {
	const user = locals.user;
	if (!user) return json({ error: "Unauthorized" }, 401);
	if (!user.company_id) return json({ error: "No workspace" }, 403);
	const accessType = resolveAccessType(user);
	if (!can(accessType, "costing", "edit")) return json({ error: "Forbidden. Insufficient permissions for costing operations." }, 403);
	const db = env.DB;
	const body = await request.json();
	try {
		if (body.action === "approve" || body.action === "reject") {
			if (!can(accessType, "costing", "approve")) return json({ error: "Forbidden. Insufficient permissions to approve/reject cost sheets." }, 403);
		}
		if (body.action === "create_sheet") return json({ id: await createCostSheet(db, body.rfq_id, user.id, user.company_id, body.currency) }, 201);
		if (body.action === "recalculate") {
			await recalculateCostSheet(db, body.cost_sheet_id);
			return json({ ok: true });
		}
		if (body.action === "submit_approval") return json(await submitForApproval(db, body.cost_sheet_id, user.company_id));
		if (body.action === "approve") return json(await approveCostSheet(db, body.cost_sheet_id, user.id, user.company_id));
		if (body.action === "reject") return json(await rejectCostSheet(db, body.cost_sheet_id, user.id, user.company_id, body.reason));
		if (body.action === "generate_quotation") return json(await createQuotation(db, body.cost_sheet_id, user.id, user.company_id, body));
		if (body.action === "submit_quotation") return json(await submitQuotation(db, body.quotation_id, user.id, user.company_id, body.method));
		return json({ error: "Invalid action" }, 400);
	} catch (e) {
		return json({ error: e.message }, 500);
	}
};
//#endregion
//#region \0virtual:astro:page:src/pages/workspace/api/costing@_@ts
var page = () => costing_exports;
//#endregion
export { page };
