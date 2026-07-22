globalThis.process ??= {};
globalThis.process.env ??= {};
import { n as __exportAll } from "./rolldown-runtime_Upwk45wU.mjs";
import { a as generateReport, i as exportToExcelXml, n as canAccessReport, r as exportToCsv, t as REPORT_CATALOG } from "./engine__vRRkBAC.mjs";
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
	return json(REPORT_CATALOG.filter((r) => canAccessReport(user.role, r.category)));
};
var POST = async ({ locals, request }) => {
	const user = locals.user;
	if (!user) return json({ error: "Unauthorized" }, 401);
	if (!user.company_id) return json({ error: "No workspace" }, 403);
	const db = env.DB;
	const body = await request.json();
	try {
		if (!canAccessReport(user.role, body.category || "")) return json({ error: "Access denied" }, 403);
		const result = await generateReport(db, body.report_id, {
			company_id: user.company_id,
			...body.filters,
			user_id: user.id
		});
		if (body.format === "csv") {
			const csv = exportToCsv(result);
			return new Response(csv, { headers: {
				"Content-Type": "text/csv",
				"Content-Disposition": `attachment; filename="${body.report_id}.csv"`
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
