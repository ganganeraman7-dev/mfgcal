globalThis.process ??= {};
globalThis.process.env ??= {};
import { n as __exportAll } from "./rolldown-runtime_Upwk45wU.mjs";
import { d as resolveAccessType } from "./rbac_DWywGumT.mjs";
import { a as generateReport, i as exportToExcelXml, n as canAccessReport, r as exportToCsv, t as REPORT_CATALOG } from "./engine_CIHiRTil.mjs";
import { env } from "cloudflare:workers";
//#region src/pages/workspace/api/reports.ts
var reports_exports = /* @__PURE__ */ __exportAll({
	GET: () => GET,
	POST: () => POST,
	prerender: () => false
});
var json = (d, s = 200) => new Response(JSON.stringify(d), {
	status: s,
	headers: { "Content-Type": "application/json" }
});
var GET = async ({ locals }) => {
	const user = locals.user;
	if (!user) return json({ error: "Unauthorized" }, 401);
	const accessType = resolveAccessType(user);
	return json(REPORT_CATALOG.filter((r) => canAccessReport(accessType, r.category)));
};
var POST = async ({ locals, request }) => {
	const user = locals.user;
	if (!user) return json({ error: "Unauthorized" }, 401);
	if (!user.company_id) return json({ error: "No workspace" }, 403);
	const db = env.DB;
	const accessType = resolveAccessType(user);
	const body = await request.json();
	try {
		const reportDef = REPORT_CATALOG.find((r) => r.id === body.report_id);
		if (!reportDef) return json({ error: `Report "${body.report_id}" not found` }, 404);
		if (!canAccessReport(accessType, reportDef.category)) return json({ error: "Access denied" }, 403);
		const filters = {
			company_id: user.company_id,
			user_id: user.id,
			...body.filters || {}
		};
		const result = await generateReport(db, body.report_id, filters);
		if (body.format === "csv") {
			const csv = exportToCsv(result);
			return new Response(csv, { headers: {
				"Content-Type": "text/csv; charset=utf-8",
				"Content-Disposition": `attachment; filename="${body.report_id}_${(/* @__PURE__ */ new Date()).toISOString().slice(0, 10)}.csv"`
			} });
		}
		if (body.format === "excel") {
			const xml = exportToExcelXml(result);
			return new Response(xml, { headers: {
				"Content-Type": "application/vnd.ms-excel",
				"Content-Disposition": `attachment; filename="${body.report_id}.xls"`
			} });
		}
		return json(result);
	} catch (e) {
		return json({ error: e.message }, 500);
	}
};
//#endregion
//#region \0virtual:astro:page:src/pages/workspace/api/reports@_@ts
var page = () => reports_exports;
//#endregion
export { page };
