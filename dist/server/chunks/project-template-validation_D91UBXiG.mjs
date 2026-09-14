globalThis.process ??= {};
globalThis.process.env ??= {};
import { n as __exportAll } from "./rolldown-runtime_Upwk45wU.mjs";
import { d as isOwnerOrAdmin } from "./rbac_CovylN5n.mjs";
import { n as getClientIp } from "./audit_BpYC0cKo.mjs";
import { a as validateTemplate, i as getValidationSummary, n as getPreviewData, r as getValidationScore, t as generateTemplatePreview } from "./preview-engine_DxA8vBOK.mjs";
import { env } from "cloudflare:workers";
//#region src/pages/workspace/api/project-template-validation.ts
/**
* Project Template Validation & Preview — REST API Endpoint
*
* Phase 2.5: Supports GET operations for validation and preview.
* All operations require admin permissions (settings resource).
* Company-scoped — all queries are isolated by company_id.
*
* Endpoints:
*   GET ?action=validate&template_id=...    → Full template validation with audit
*   GET ?action=summary&template_id=...     → Lightweight validation summary
*   GET ?action=score&template_id=...       → Numeric score only
*   GET ?action=preview&template_id=...     → Full template preview with audit
*   GET ?action=preview_data&template_id=... → Lightweight preview (no audit)
*
* Follows the same pattern as /workspace/api/project-templates.ts
*/
var project_template_validation_exports = /* @__PURE__ */ __exportAll({
	GET: () => GET,
	prerender: () => false
});
var json = (data, status = 200) => new Response(JSON.stringify(data), {
	status,
	headers: { "Content-Type": "application/json" }
});
var GET = async ({ locals, url, request }) => {
	const user = locals.user;
	if (!user) return json({ error: "Unauthorized" }, 401);
	if (!user.company_id) return json({ error: "No workspace" }, 403);
	if (!isOwnerOrAdmin(user.access_type || user.role)) return json({ error: "Forbidden. Admin access required." }, 403);
	const db = env.DB;
	const companyId = user.company_id;
	const action = url.searchParams.get("action");
	const templateId = url.searchParams.get("template_id");
	if (!action) return json({ error: "Missing required parameter: action" }, 400);
	if (!templateId) return json({ error: "Missing required parameter: template_id" }, 400);
	const ip = getClientIp(request);
	if (action === "validate") {
		const result = await validateTemplate(db, companyId, templateId, user.id, user.email, ip);
		if (!result.success) return json({
			success: false,
			error: result.error
		}, 404);
		return json({
			success: true,
			data: result.data
		});
	}
	if (action === "summary") {
		const result = await getValidationSummary(db, companyId, templateId);
		if (!result.success) return json({
			success: false,
			error: result.error
		}, 404);
		return json({
			success: true,
			data: result.data
		});
	}
	if (action === "score") {
		const score = await getValidationScore(db, companyId, templateId);
		if (score === null) return json({
			success: false,
			error: "Template not found."
		}, 404);
		return json({
			success: true,
			data: {
				template_id: templateId,
				score
			}
		});
	}
	if (action === "preview") {
		const result = await generateTemplatePreview(db, companyId, templateId, user.id, user.email, ip);
		if (!result.success) return json({
			success: false,
			error: result.error
		}, 404);
		return json({
			success: true,
			data: result.data
		});
	}
	if (action === "preview_data") {
		const result = await getPreviewData(db, companyId, templateId);
		if (!result.success) return json({
			success: false,
			error: result.error
		}, 404);
		return json({
			success: true,
			data: result.data
		});
	}
	return json({ error: `Unknown action: "${action}". Valid actions: validate, summary, score, preview, preview_data` }, 400);
};
//#endregion
//#region \0virtual:astro:page:src/pages/workspace/api/project-template-validation@_@ts
var page = () => project_template_validation_exports;
//#endregion
export { page };
