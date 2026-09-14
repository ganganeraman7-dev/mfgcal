globalThis.process ??= {};
globalThis.process.env ??= {};
import { n as __exportAll } from "./rolldown-runtime_Upwk45wU.mjs";
import { d as isOwnerOrAdmin } from "./rbac_CovylN5n.mjs";
import { t as authorizeActivityExecution } from "./activity-authorization_CdAJAu1R.mjs";
import { a as unsatisfyEvidenceRequirement, i as satisfyEvidenceRequirement, n as getEvidenceRequirements, o as validateEvidenceCompletion, r as getEvidenceStatusBatch } from "./activity-evidence-service_BR0_XEhL.mjs";
import { env } from "cloudflare:workers";
//#region src/pages/workspace/api/activity-evidence.ts
/**
* Activity Evidence — REST API Endpoint
*
* Phase 9.5: Activity UI Integration
*
* GET Endpoints:
*   ?task_id=<id>                         — Get evidence requirements for an activity
*   ?project_id=<id>&summary=true         — Evidence summary for project (bulk status)
*
* POST Endpoints (action-based):
*   { action: "link_document", requirement_id, document_id }
*   { action: "unlink_document", requirement_id }
*
* All operations scoped by company_id.
* Requires 'projects' view/edit permission.
*/
var activity_evidence_exports = /* @__PURE__ */ __exportAll({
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
	const can = locals.can;
	if (!can("projects", "view")) return json({ error: "Forbidden. Insufficient permissions." }, 403);
	const db = env.DB;
	const companyId = user.company_id;
	const taskId = url.searchParams.get("task_id");
	if (taskId) {
		const [reqResult, validationResult] = await Promise.all([getEvidenceRequirements(db, companyId, taskId), validateEvidenceCompletion(db, companyId, taskId)]);
		if (!reqResult.success) return json({
			success: false,
			error: reqResult.error
		}, 500);
		const requirements = reqResult.data || [];
		const docIds = requirements.filter((r) => r.satisfied_document_id).map((r) => r.satisfied_document_id);
		let docNameMap = {};
		if (docIds.length > 0) {
			const placeholders = docIds.map(() => "?").join(",");
			const docRows = await db.prepare(`SELECT id, file_name, file_size, mime_type FROM documents WHERE id IN (${placeholders}) AND company_id = ?`).bind(...docIds, companyId).all();
			for (const doc of docRows.results || []) docNameMap[doc.id] = {
				file_name: doc.file_name,
				file_size: doc.file_size,
				mime_type: doc.mime_type
			};
		}
		return json({
			success: true,
			data: {
				requirements: requirements.map((r) => ({
					...r,
					satisfied_document_name: r.satisfied_document_id ? docNameMap[r.satisfied_document_id]?.file_name || null : null,
					satisfied_document_size: r.satisfied_document_id ? docNameMap[r.satisfied_document_id]?.file_size || null : null,
					satisfied_document_mime: r.satisfied_document_id ? docNameMap[r.satisfied_document_id]?.mime_type || null : null
				})),
				validation: validationResult
			}
		});
	}
	const projectId = url.searchParams.get("project_id");
	if (projectId && url.searchParams.get("summary") === "true") {
		const statusMap = await getEvidenceStatusBatch(db, companyId, ((await db.prepare(`SELECT id FROM project_tasks WHERE project_id = ? AND company_id = ?`).bind(projectId, companyId).all()).results || []).map((r) => r.id));
		const statusObj = {};
		statusMap.forEach((value, key) => {
			statusObj[key] = value;
		});
		return json({
			success: true,
			data: { tasks: statusObj }
		});
	}
	return json({
		success: false,
		error: "Missing required parameter: task_id or project_id"
	}, 400);
};
var POST = async ({ locals, request }) => {
	const user = locals.user;
	if (!user) return json({ error: "Unauthorized" }, 401);
	if (!user.company_id) return json({ error: "No workspace" }, 403);
	const db = env.DB;
	const companyId = user.company_id;
	let body;
	try {
		body = await request.json();
	} catch {
		return json({
			success: false,
			error: "Invalid JSON body"
		}, 400);
	}
	const { action } = body;
	if (!action) return json({
		success: false,
		error: "Missing required field: action"
	}, 400);
	try {
		switch (action) {
			case "link_document": {
				if (!body.requirement_id) return json({
					success: false,
					error: "Missing required field: requirement_id"
				}, 400);
				if (!body.document_id) return json({
					success: false,
					error: "Missing required field: document_id"
				}, 400);
				const reqRow = await db.prepare(`SELECT task_id FROM activity_evidence_requirements WHERE id = ? AND company_id = ?`).bind(body.requirement_id, companyId).first();
				if (!reqRow) return json({
					success: false,
					error: "Requirement not found"
				}, 404);
				const authResult = await authorizeActivityExecution(db, user, reqRow.task_id);
				if (authResult === null) return json({
					success: false,
					error: "Activity not found"
				}, 404);
				if (!authResult.authorized) return json({
					success: false,
					error: authResult.reason
				}, 403);
				const result = await satisfyEvidenceRequirement(db, companyId, body.requirement_id, body.document_id, { skipCategoryCheck: true });
				if (!result.success) return json({
					success: false,
					error: result.error
				}, 400);
				return json({ success: true });
			}
			case "configure_evidence": {
				if (!body.task_id) return json({
					success: false,
					error: "Missing required field: task_id"
				}, 400);
				if (!isOwnerOrAdmin(user.access_type || user.role)) return json({
					success: false,
					error: "Only Project Managers and Administrators may configure evidence requirements."
				}, 403);
				const taskRow = await db.prepare(`SELECT id, project_id FROM project_tasks WHERE id = ? AND company_id = ?`).bind(body.task_id, companyId).first();
				if (!taskRow) return json({
					success: false,
					error: "Activity not found"
				}, 404);
				if (!(body.evidence_required === true || body.evidence_required === 1)) {
					await db.prepare(`DELETE FROM activity_evidence_requirements WHERE task_id = ? AND company_id = ?`).bind(body.task_id, companyId).run();
					return json({
						success: true,
						data: {
							evidence_required: false,
							requirements_count: 0
						}
					});
				}
				const requirements = body.requirements || [];
				if (requirements.length === 0) return json({
					success: false,
					error: "At least one evidence requirement is needed when evidence is required."
				}, 400);
				await db.prepare(`DELETE FROM activity_evidence_requirements WHERE task_id = ? AND company_id = ?`).bind(body.task_id, companyId).run();
				const { createEvidenceRequirements } = await import("./activity-evidence-service_BR0_XEhL.mjs").then((n) => n.t);
				const createResult = await createEvidenceRequirements(db, companyId, body.task_id, taskRow.project_id, requirements);
				if (!createResult.success) return json({
					success: false,
					error: createResult.error || "Failed to create evidence requirements"
				}, 500);
				return json({
					success: true,
					data: {
						evidence_required: true,
						requirements_count: createResult.data.created
					}
				});
			}
			case "unlink_document": {
				if (!body.requirement_id) return json({
					success: false,
					error: "Missing required field: requirement_id"
				}, 400);
				const req = await db.prepare(`SELECT task_id, satisfied_document_id FROM activity_evidence_requirements
         WHERE id = ? AND company_id = ?`).bind(body.requirement_id, companyId).first();
				if (!req || !req.satisfied_document_id) return json({
					success: false,
					error: "No document linked to this requirement"
				}, 400);
				const authResult = await authorizeActivityExecution(db, user, req.task_id);
				if (authResult === null) return json({
					success: false,
					error: "Activity not found"
				}, 404);
				if (!authResult.authorized) return json({
					success: false,
					error: authResult.reason
				}, 403);
				const result = await unsatisfyEvidenceRequirement(db, companyId, req.satisfied_document_id);
				if (!result.success) return json({
					success: false,
					error: result.error
				}, 400);
				return json({ success: true });
			}
			default: return json({
				success: false,
				error: `Unknown action: ${action}`
			}, 400);
		}
	} catch (err) {
		console.error("[ActivityEvidence POST] Unhandled error:", err?.message || err, err?.stack || "");
		return json({
			success: false,
			error: "Internal server error"
		}, 500);
	}
};
//#endregion
//#region \0virtual:astro:page:src/pages/workspace/api/activity-evidence@_@ts
var page = () => activity_evidence_exports;
//#endregion
export { page };
