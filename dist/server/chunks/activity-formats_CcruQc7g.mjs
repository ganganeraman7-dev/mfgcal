globalThis.process ??= {};
globalThis.process.env ??= {};
import { n as __exportAll } from "./rolldown-runtime_Upwk45wU.mjs";
import { t as authorizeActivityExecution } from "./activity-authorization_CdAJAu1R.mjs";
import { a as getTemplateMilestoneFormat, c as replaceProjectActivityFormat, d as streamActivityFormat, f as streamTemplateMilestoneFormat, i as canManageTemplateFormat, l as replaceTemplateActivityFormat, n as attachProjectActivityFormat, o as removeProjectActivityFormat, r as attachTemplateActivityFormat, s as removeTemplateActivityFormat, u as resolveEffectiveActivityFormat } from "./activity-format-service_PP6wiyOH.mjs";
import { env } from "cloudflare:workers";
//#region src/pages/workspace/api/activity-formats.ts
/**
* Activity Format / Sample Documents — REST API Endpoint
* ======================================================
*
* Dedicated endpoint for Activity Format/Sample operations. Deliberately NOT
* overloaded onto the generic /workspace/api/project-documents endpoint so that
* format resolution + download never expose raw document-by-id access.
*
* All operations are company-scoped from the authenticated session
* (locals.user.company_id). No company_id / user_id / document_id from the
* browser is trusted as an authorization decision.
*
* ─── GET ──────────────────────────────────────────────────────────────────────
*   ?action=effective&task_id=<id>       — resolve effective format for a project activity
*   ?action=download&task_id=<id>        — stream the effective format (auth: activity access)
*
* ─── POST (multipart or JSON) ───────────────────────────────────────────────────
*   TEMPLATE (multipart, requires template-management authority):
*     action=attach_template   fields: template_id, milestone_id, file, [label]
*     action=replace_template  fields: template_id, milestone_id, file, [label]
*   TEMPLATE (JSON):
*     action=remove_template   body:  { template_id, milestone_id }
*
*   PROJECT OVERRIDE (multipart, requires project-level authority):
*     action=attach_project    fields: task_id, file, [label]
*     action=replace_project   fields: task_id, file, [label]
*   PROJECT OVERRIDE (JSON):
*     action=remove_project    body:  { task_id }
*/
var activity_formats_exports = /* @__PURE__ */ __exportAll({
	GET: () => GET,
	POST: () => POST,
	prerender: () => false
});
var json = (data, status = 200) => new Response(JSON.stringify(data), {
	status,
	headers: { "Content-Type": "application/json" }
});
var htmlError = (msg, status) => new Response(`<!doctype html><meta charset="utf-8"><title>Error</title><p>${msg}</p>`, {
	status,
	headers: {
		"Content-Type": "text/html; charset=utf-8",
		"Cache-Control": "no-store"
	}
});
function clientIp(request) {
	return request.headers.get("cf-connecting-ip") || "unknown";
}
var GET = async ({ locals, url, request }) => {
	const user = locals.user;
	if (!user) return json({ error: "Unauthorized" }, 401);
	if (!user.company_id) return json({ error: "No workspace" }, 403);
	const db = env.DB;
	const storage = env.STORAGE;
	const action = url.searchParams.get("action") || "effective";
	const taskId = url.searchParams.get("task_id");
	try {
		if (action === "download") {
			if (!taskId) return htmlError("No activity was specified.", 400);
			const result = await streamActivityFormat(db, storage, user, taskId, clientIp(request));
			if ("error" in result) return htmlError(result.error, result.status);
			return new Response(result.stream, {
				status: 200,
				headers: {
					"Content-Type": result.mimeType || "application/octet-stream",
					"Content-Disposition": `attachment; filename="${encodeURIComponent(result.fileName)}"`,
					"Cache-Control": "no-store"
				}
			});
		}
		if (action === "template_download") {
			const templateId = url.searchParams.get("template_id");
			const milestoneId = url.searchParams.get("milestone_id");
			if (!templateId || !milestoneId) return htmlError("Template and activity are required.", 400);
			const result = await streamTemplateMilestoneFormat(db, storage, user, templateId, milestoneId, clientIp(request));
			if ("error" in result) return htmlError(result.error, result.status);
			return new Response(result.stream, {
				status: 200,
				headers: {
					"Content-Type": result.mimeType || "application/octet-stream",
					"Content-Disposition": `attachment; filename="${encodeURIComponent(result.fileName)}"`,
					"Cache-Control": "no-store"
				}
			});
		}
		if (action === "template_format") {
			if (!canManageTemplateFormat(user)) return json({ error: "Forbidden." }, 403);
			const templateId = url.searchParams.get("template_id");
			const milestoneId = url.searchParams.get("milestone_id");
			if (!templateId || !milestoneId) return json({ error: "template_id and milestone_id required" }, 400);
			return json({
				success: true,
				data: await getTemplateMilestoneFormat(db, user.company_id, templateId, milestoneId)
			});
		}
		if (!taskId) return json({ error: "task_id required" }, 400);
		const auth = await authorizeActivityExecution(db, user, taskId);
		if (auth === null) return json({ error: "Activity not found" }, 404);
		if (!auth.authorized) return json({ error: "Forbidden." }, 403);
		return json({
			success: true,
			data: await resolveEffectiveActivityFormat(db, user.company_id, taskId)
		});
	} catch (e) {
		console.error("[activity-formats.get]", e?.message, e?.stack);
		return json({ error: "Unable to load the activity format. Please try again." }, 500);
	}
};
var POST = async ({ locals, request }) => {
	const user = locals.user;
	if (!user) return json({ error: "Unauthorized" }, 401);
	if (!user.company_id) return json({ error: "No workspace" }, 403);
	const db = env.DB;
	const storage = env.STORAGE;
	const ip = clientIp(request);
	const contentType = request.headers.get("content-type") || "";
	try {
		if (contentType.includes("multipart/form-data")) {
			const form = await request.formData();
			const action = String(form.get("action") || "");
			const file = form.get("file");
			const label = form.get("label") || void 0;
			if (!file) return json({ error: "File required" }, 400);
			switch (action) {
				case "attach_template":
				case "replace_template": {
					const template_id = String(form.get("template_id") || "");
					const milestone_id = String(form.get("milestone_id") || "");
					if (!template_id || !milestone_id) return json({ error: "template_id and milestone_id required" }, 400);
					const r = await (action === "attach_template" ? attachTemplateActivityFormat : replaceTemplateActivityFormat)(db, storage, user, {
						template_id,
						milestone_id,
						file,
						label
					}, ip);
					return r.success ? json({
						success: true,
						data: r.data
					}, 201) : json({ error: r.error }, r.status || 400);
				}
				case "attach_project":
				case "replace_project": {
					const task_id = String(form.get("task_id") || "");
					if (!task_id) return json({ error: "task_id required" }, 400);
					const r = await (action === "attach_project" ? attachProjectActivityFormat : replaceProjectActivityFormat)(db, storage, user, {
						task_id,
						file,
						label
					}, ip);
					return r.success ? json({
						success: true,
						data: r.data
					}, 201) : json({ error: r.error }, r.status || 400);
				}
				default: return json({ error: `Unknown multipart action: ${action}` }, 400);
			}
		}
		const body = await request.json();
		const action = body.action;
		switch (action) {
			case "remove_template": {
				if (!body.template_id || !body.milestone_id) return json({ error: "template_id and milestone_id required" }, 400);
				const r = await removeTemplateActivityFormat(db, storage, user, {
					template_id: body.template_id,
					milestone_id: body.milestone_id
				}, ip);
				return r.success ? json({ success: true }) : json({ error: r.error }, r.status || 400);
			}
			case "remove_project": {
				if (!body.task_id) return json({ error: "task_id required" }, 400);
				const r = await removeProjectActivityFormat(db, storage, user, { task_id: body.task_id }, ip);
				return r.success ? json({ success: true }) : json({ error: r.error }, r.status || 400);
			}
			default: return json({ error: `Unknown action: ${action}` }, 400);
		}
	} catch (e) {
		console.error("[activity-formats.post]", e?.message, e?.stack);
		return json({ error: "The operation could not be completed. Please try again." }, 500);
	}
};
//#endregion
//#region \0virtual:astro:page:src/pages/workspace/api/activity-formats@_@ts
var page = () => activity_formats_exports;
//#endregion
export { page };
