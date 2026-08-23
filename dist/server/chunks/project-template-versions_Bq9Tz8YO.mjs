globalThis.process ??= {};
globalThis.process.env ??= {};
import { n as __exportAll } from "./rolldown-runtime_Upwk45wU.mjs";
import { c as isOwnerOrAdmin } from "./rbac_CgUbvr9g.mjs";
import { n as getClientIp } from "./audit_BpYC0cKo.mjs";
import { a as duplicateVersion, c as getVersionByNumber, d as publishVersion, f as restoreVersion, i as deprecateVersion, l as getVersionHistory, n as compareVersions, o as getLatestPublishedVersion, r as createNewVersion, s as getVersion, t as archiveVersion, u as getVersionStatusCounts } from "./versioning-engine_CTHG4k6m.mjs";
import { env } from "cloudflare:workers";
//#region src/pages/workspace/api/project-template-versions.ts
/**
* Project Template Versioning — REST API Endpoint
*
* Phase 2.4: Versioning operations for project templates.
* Supports: Create Version, Publish, Archive, Deprecate, Restore,
* Get History, Compare Versions, Get Latest Published, Get by Version Number.
*
* All operations require admin permissions.
* Company-scoped — all queries are isolated by company_id.
*
* Pattern: Follows project-templates.ts API style with action-based routing.
*/
var project_template_versions_exports = /* @__PURE__ */ __exportAll({
	GET: () => GET,
	POST: () => POST,
	prerender: () => false
});
var json = (data, status = 200) => new Response(JSON.stringify(data), {
	status,
	headers: { "Content-Type": "application/json" }
});
var GET = async ({ locals, url }) => {
	const user = locals.user;
	if (!user) return json({ error: "Unauthorized" }, 401);
	if (!user.company_id) return json({ error: "No workspace" }, 403);
	if (!isOwnerOrAdmin(user.access_type || user.role)) return json({ error: "Forbidden. Admin access required." }, 403);
	const db = env.DB;
	const companyId = user.company_id;
	const versionId = url.searchParams.get("id");
	if (versionId) {
		const template = await getVersion(db, companyId, versionId);
		if (!template) return json({ error: "Version not found." }, 404);
		return json({
			success: true,
			data: template
		});
	}
	const parentId = url.searchParams.get("parent_template_id");
	const versionNum = url.searchParams.get("version_number");
	if (parentId && versionNum) {
		const template = await getVersionByNumber(db, companyId, parentId, parseInt(versionNum, 10));
		if (!template) return json({ error: "Version not found." }, 404);
		return json({
			success: true,
			data: template
		});
	}
	const templateId = url.searchParams.get("template_id");
	if (templateId && url.searchParams.get("latest") === "true") {
		const result = await getLatestPublishedVersion(db, companyId, templateId);
		if (!result.success) return json(result, 400);
		return json({
			success: true,
			data: result.data
		});
	}
	if (templateId && url.searchParams.get("history") === "true") {
		const result = await getVersionHistory(db, companyId, templateId);
		if (!result.success) return json(result, 400);
		return json({
			success: true,
			data: result.data
		});
	}
	if (templateId && url.searchParams.get("counts") === "true") {
		const result = await getVersionStatusCounts(db, companyId, templateId);
		if (!result.success) return json(result, 400);
		return json({
			success: true,
			data: result.data
		});
	}
	if (templateId) {
		const result = await getVersionHistory(db, companyId, templateId);
		if (!result.success) return json(result, 400);
		return json({
			success: true,
			data: result.data
		});
	}
	return json({ error: "Missing required parameters. Provide id, template_id, or parent_template_id + version_number." }, 400);
};
var POST = async ({ locals, request }) => {
	const user = locals.user;
	if (!user) return json({ error: "Unauthorized" }, 401);
	if (!user.company_id) return json({ error: "No workspace" }, 403);
	if (!isOwnerOrAdmin(user.access_type || user.role)) return json({ error: "Forbidden. Admin access required." }, 403);
	const db = env.DB;
	const companyId = user.company_id;
	const ip = getClientIp(request);
	let body;
	try {
		body = await request.json();
	} catch {
		return json({ error: "Invalid JSON body." }, 400);
	}
	const { action } = body;
	if (!action) return json({ error: "action is required." }, 400);
	switch (action) {
		case "create_version": {
			const sourceId = body.source_template_id || body.template_id;
			if (!sourceId) return json({ error: "source_template_id is required." }, 400);
			const result = await createNewVersion(db, companyId, {
				source_template_id: sourceId,
				version_notes: body.version_notes || null
			}, user.id, user.email, ip);
			return json(result, result.success ? 201 : 400);
		}
		case "publish": {
			const templateId = body.template_id || body.id;
			if (!templateId) return json({ error: "template_id is required." }, 400);
			const result = await publishVersion(db, companyId, {
				template_id: templateId,
				version_notes: body.version_notes
			}, user.id, user.email, ip);
			return json(result, result.success ? 200 : 400);
		}
		case "archive": {
			const templateId = body.template_id || body.id;
			if (!templateId) return json({ error: "template_id is required." }, 400);
			const result = await archiveVersion(db, companyId, { template_id: templateId }, user.id, user.email, ip);
			return json(result, result.success ? 200 : 400);
		}
		case "deprecate": {
			const templateId = body.template_id || body.id;
			if (!templateId) return json({ error: "template_id is required." }, 400);
			const result = await deprecateVersion(db, companyId, {
				template_id: templateId,
				version_notes: body.version_notes
			}, user.id, user.email, ip);
			return json(result, result.success ? 200 : 400);
		}
		case "restore": {
			const templateId = body.template_id || body.id;
			if (!templateId) return json({ error: "template_id is required." }, 400);
			const result = await restoreVersion(db, companyId, { template_id: templateId }, user.id, user.email, ip);
			return json(result, result.success ? 200 : 400);
		}
		case "duplicate": {
			const sourceId = body.source_template_id || body.template_id;
			if (!sourceId) return json({ error: "source_template_id is required." }, 400);
			const result = await duplicateVersion(db, companyId, sourceId, body.version_notes || null, user.id, user.email, ip);
			return json(result, result.success ? 201 : 400);
		}
		case "compare": {
			const versionAId = body.version_a_id;
			const versionBId = body.version_b_id;
			if (!versionAId) return json({ error: "version_a_id is required." }, 400);
			if (!versionBId) return json({ error: "version_b_id is required." }, 400);
			const result = await compareVersions(db, companyId, versionAId, versionBId, user.id, user.email, ip);
			return json(result, result.success ? 200 : 400);
		}
		default: return json({ error: `Unknown action: ${action}` }, 400);
	}
};
//#endregion
//#region \0virtual:astro:page:src/pages/workspace/api/project-template-versions@_@ts
var page = () => project_template_versions_exports;
//#endregion
export { page };
