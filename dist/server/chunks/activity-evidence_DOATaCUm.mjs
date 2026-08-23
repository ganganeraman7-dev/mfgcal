globalThis.process ??= {};
globalThis.process.env ??= {};
import { n as __exportAll } from "./rolldown-runtime_Upwk45wU.mjs";
import { t as authorizeActivityExecution } from "./activity-authorization_ueVlfrSZ.mjs";
import { a as unsatisfyEvidenceRequirement, i as satisfyEvidenceRequirement, n as getEvidenceRequirements, o as validateEvidenceCompletion, r as getEvidenceStatusBatch } from "./activity-evidence-service_peH4w2ld.mjs";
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
		return json({
			success: true,
			data: {
				requirements: reqResult.data,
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
			const result = await satisfyEvidenceRequirement(db, companyId, body.requirement_id, body.document_id);
			if (!result.success) return json({
				success: false,
				error: result.error
			}, 400);
			return json({ success: true });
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
};
//#endregion
//#region \0virtual:astro:page:src/pages/workspace/api/activity-evidence@_@ts
var page = () => activity_evidence_exports;
//#endregion
export { page };
