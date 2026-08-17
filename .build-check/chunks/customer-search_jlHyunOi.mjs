globalThis.process ??= {};
globalThis.process.env ??= {};
import { n as __exportAll } from "./rolldown-runtime_Upwk45wU.mjs";
import { env } from "cloudflare:workers";
//#region src/pages/workspace/api/customer-search.ts
var customer_search_exports = /* @__PURE__ */ __exportAll({ GET: () => GET });
var GET = async ({ locals, url }) => {
	const user = locals.user;
	if (!user) return new Response(JSON.stringify({ error: "Unauthorized" }), { status: 401 });
	const q = (url.searchParams.get("q") || "").trim();
	const exclude = url.searchParams.get("exclude") || "";
	const db = env.DB;
	let sql = "SELECT id, company_name FROM customers WHERE company_id = ?";
	const params = [user.company_id];
	if (q) {
		sql += " AND company_name LIKE ?";
		params.push(`%${q}%`);
	}
	if (exclude) {
		const ids = exclude.split(",").filter(Boolean);
		if (ids.length) {
			sql += ` AND id NOT IN (${ids.map(() => "?").join(",")})`;
			params.push(...ids);
		}
	}
	sql += " ORDER BY company_name ASC LIMIT 20";
	const res = await db.prepare(sql).bind(...params).all();
	return new Response(JSON.stringify(res.results || []), { headers: { "Content-Type": "application/json" } });
};
//#endregion
//#region \0virtual:astro:page:src/pages/workspace/api/customer-search@_@ts
var page = () => customer_search_exports;
//#endregion
export { page };
