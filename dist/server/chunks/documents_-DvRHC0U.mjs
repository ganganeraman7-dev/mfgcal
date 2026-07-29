globalThis.process ??= {};
globalThis.process.env ??= {};
import { n as __exportAll } from "./rolldown-runtime_Upwk45wU.mjs";
import { c as getVersionHistory, d as searchDocuments, f as uploadDocument, o as getDocumentMetrics } from "./service_D2XCH9K8.mjs";
import { env } from "cloudflare:workers";
//#region src/pages/workspace/api/documents.ts
var documents_exports = /* @__PURE__ */ __exportAll({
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
	const db = env.DB;
	const action = url.searchParams.get("action");
	try {
		if (action === "metrics") return json(await getDocumentMetrics(db, user.company_id));
		if (action === "versions") return json(await getVersionHistory(db, url.searchParams.get("id"), user.company_id));
		return json(await searchDocuments(db, {
			company_id: user.company_id,
			search: url.searchParams.get("search") || void 0,
			rfq_id: url.searchParams.get("rfq_id") || void 0,
			category: url.searchParams.get("category") || void 0,
			page: parseInt(url.searchParams.get("page") || "1")
		}));
	} catch (e) {
		return json({ error: e.message }, 500);
	}
};
var POST = async ({ locals, request }) => {
	const user = locals.user;
	if (!user) return json({ error: "Unauthorized" }, 401);
	if (!user.company_id) return json({ error: "No workspace" }, 403);
	const db = env.DB;
	const storage = env.STORAGE;
	try {
		const form = await request.formData();
		const file = form.get("file");
		if (!file) return json({ error: "File required" }, 400);
		const ip = request.headers.get("cf-connecting-ip") || "unknown";
		return json(await uploadDocument(db, storage, file, {
			rfq_id: form.get("rfq_id") || void 0,
			category: form.get("category") || "other",
			department_id: form.get("department_id") || void 0,
			upload_reason: form.get("reason") || void 0
		}, user.id, user.company_id, ip), 201);
	} catch (e) {
		return json({ error: e.message }, 500);
	}
};
//#endregion
//#region \0virtual:astro:page:src/pages/workspace/api/documents@_@ts
var page = () => documents_exports;
//#endregion
export { page };
