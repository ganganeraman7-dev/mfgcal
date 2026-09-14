globalThis.process ??= {};
globalThis.process.env ??= {};
import { n as __exportAll } from "./rolldown-runtime_Upwk45wU.mjs";
import { m as resolveAccessType } from "./rbac_CovylN5n.mjs";
import { c as getVersionHistory, d as searchDocuments, o as getDocumentMetrics, p as uploadDocument, r as downloadDocument } from "./service_CFg3C3hT.mjs";
import { n as htmlErrorResponse, t as handleApiError } from "./api-errors_DXSDHB4U.mjs";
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
var GET = async ({ locals, url, request }) => {
	const user = locals.user;
	if (!user) return json({ error: "Unauthorized" }, 401);
	if (!user.company_id) return json({ error: "No workspace" }, 403);
	const db = env.DB;
	const storage = env.STORAGE;
	const action = url.searchParams.get("action");
	try {
		if (action === "metrics") return json(await getDocumentMetrics(db, user.company_id));
		if (action === "versions") return json(await getVersionHistory(db, url.searchParams.get("id"), user.company_id));
		if (action === "download") {
			const documentId = url.searchParams.get("id");
			if (!documentId) return htmlErrorResponse("No document was specified.", 400);
			try {
				const ip = request.headers.get("cf-connecting-ip") || "unknown";
				const userRole = resolveAccessType(user);
				const versionParam = url.searchParams.get("version");
				const version = versionParam ? parseInt(versionParam) : void 0;
				const result = await downloadDocument(db, storage, documentId, user.id, userRole, user.company_id, ip, version);
				if ("error" in result) return htmlErrorResponse(result.error, 403);
				return new Response(result.stream, {
					status: 200,
					headers: {
						"Content-Type": result.mimeType || "application/octet-stream",
						"Content-Disposition": `attachment; filename="${encodeURIComponent(result.fileName)}"`
					}
				});
			} catch (e) {
				console.error("[documents.download]", e?.message, e?.stack);
				return htmlErrorResponse("This document could not be downloaded right now. Please try again later.", 500);
			}
		}
		return json(await searchDocuments(db, {
			company_id: user.company_id,
			search: url.searchParams.get("search") || void 0,
			rfq_id: url.searchParams.get("rfq_id") || void 0,
			category: url.searchParams.get("category") || void 0,
			page: parseInt(url.searchParams.get("page") || "1")
		}));
	} catch (e) {
		return handleApiError("documents.get", e, "Unable to load documents. Please try again.");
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
		return handleApiError("documents.upload", e, "Document upload failed. Please try again.");
	}
};
//#endregion
//#region \0virtual:astro:page:src/pages/workspace/api/documents@_@ts
var page = () => documents_exports;
//#endregion
export { page };
