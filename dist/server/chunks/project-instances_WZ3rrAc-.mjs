globalThis.process ??= {};
globalThis.process.env ??= {};
import { n as __exportAll } from "./rolldown-runtime_Upwk45wU.mjs";
import { d as isOwnerOrAdmin } from "./rbac_CovylN5n.mjs";
import { n as getClientIp } from "./audit_BpYC0cKo.mjs";
import { a as getProjectDriver, c as isProjectStatusReassignable, f as validateDriverForActivation, l as reassignProjectDriver, n as DriverValidationError, o as getProjectDriverHistory, r as assignDriverForActivation, t as ACTIVATION_DRIVER_REASON, u as unassignProjectDriver } from "./project-driver-service_BA0nMf-S.mjs";
import { t as authorizeIntendedDriverActivation } from "./project-driver-handoff-service_D_LGT3x2.mjs";
import { o as repairProjectOwnership, s as validatePreExecutionOwnership, t as autoAssignActivities } from "./activity-ownership-service_BoswOCrJ.mjs";
import { a as previewProjectGeneration, i as listProjects, n as getGenerationSummary, o as regenerateSchedule, r as getProject, s as validateTemplate, t as createProjectFromTemplate } from "./project-instance-service_Y7xlMWQ4.mjs";
import { n as getRfqIntendedDriver } from "./rfq-intended-driver-service_7oKsVHT9.mjs";
import { env } from "cloudflare:workers";
//#region src/pages/workspace/api/project-instances.ts
/**
* Project Instances — REST API Endpoint
*
* Phase 6: Project Instance Generator API
*
* Endpoints:
*   GET  — Get project by ID, list projects, get generation summary
*   POST — Create project from template, preview, validate, regenerate schedule
*
* All operations require admin permissions.
* Company-scoped — all queries isolated by company_id.
*/
var project_instances_exports = /* @__PURE__ */ __exportAll({
	GET: () => GET,
	POST: () => POST,
	prerender: () => false
});
function driverErrorStatus(code) {
	switch (code) {
		case "PROJECT_NOT_FOUND":
		case "RFQ_NOT_FOUND": return 404;
		case "MISSING_FIELDS":
		case "REASON_REQUIRED": return 400;
		case "ROLE_WRONG_COMPANY":
		case "USER_WRONG_COMPANY": return 403;
		case "PROJECT_NOT_ELIGIBLE":
		case "NO_EXISTING_DRIVER": return 422;
		default: return 422;
	}
}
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
	const projectId = url.searchParams.get("id");
	if (projectId) {
		const result = await getProject(db, companyId, projectId);
		if (!result.success) return json({
			success: false,
			error: result.error
		}, 404);
		return json({
			success: true,
			data: result.data
		});
	}
	const summaryId = url.searchParams.get("summary");
	if (summaryId) {
		const result = await getGenerationSummary(db, companyId, summaryId);
		if (!result.success) return json({
			success: false,
			error: result.error
		}, 404);
		return json({
			success: true,
			data: result.data
		});
	}
	const options = {};
	const search = url.searchParams.get("search") || url.searchParams.get("q");
	if (search) options.search = search;
	const status = url.searchParams.get("status");
	if (status) options.status = status;
	const calendarId = url.searchParams.get("calendar_id");
	if (calendarId) options.calendar_id = calendarId;
	const templateId = url.searchParams.get("template_id");
	if (templateId) options.template_id = templateId;
	const sortBy = url.searchParams.get("sort_by");
	if (sortBy) options.sort_by = sortBy;
	const sortDir = url.searchParams.get("sort_dir");
	if (sortDir === "asc" || sortDir === "desc") options.sort_dir = sortDir;
	const page = url.searchParams.get("page");
	if (page) options.page = parseInt(page, 10);
	const perPage = url.searchParams.get("per_page");
	if (perPage) options.per_page = parseInt(perPage, 10);
	return json({
		success: true,
		data: (await listProjects(db, companyId, options)).data
	});
};
var POST = async ({ locals, url, request }) => {
	const user = locals.user;
	if (!user) return json({ error: "Unauthorized" }, 401);
	if (!user.company_id) return json({ error: "No workspace" }, 403);
	const isPrivileged = isOwnerOrAdmin(user.access_type || user.role);
	const db = env.DB;
	const companyId = user.company_id;
	const userId = user.id;
	const userEmail = user.email || "";
	let body;
	try {
		body = await request.json();
	} catch {
		return json({
			success: false,
			error: "Invalid JSON body"
		}, 400);
	}
	const action = body.action;
	if (!isPrivileged && action !== "start_execution") return json({ error: "Forbidden. Admin access required." }, 403);
	if (!action || action === "create") {
		const { template_id, project_name, description, calendar_id, start_date, deadline } = body;
		if (!template_id || !project_name || !calendar_id || !start_date) return json({
			success: false,
			error: "Missing required fields: template_id, project_name, calendar_id, start_date"
		}, 400);
		const result = await createProjectFromTemplate(db, companyId, userId, userEmail, {
			template_id,
			project_name: project_name.trim(),
			description: description || null,
			calendar_id,
			start_date,
			deadline: deadline || null
		});
		if (!result.success) return json({
			success: false,
			error: result.error,
			errors: result.errors
		}, result.errors ? 422 : 400);
		return json({
			success: true,
			data: result.data
		}, 201);
	}
	if (action === "preview") {
		const { template_id, calendar_id, start_date, deadline } = body;
		if (!template_id || !calendar_id || !start_date) return json({
			success: false,
			error: "Missing required fields: template_id, calendar_id, start_date"
		}, 400);
		const result = await previewProjectGeneration(db, companyId, {
			template_id,
			calendar_id,
			start_date,
			deadline: deadline || null
		});
		if (!result.success) return json({
			success: false,
			error: result.error
		}, 400);
		return json({
			success: true,
			data: result.data
		});
	}
	if (action === "validate") {
		const { template_id, calendar_id } = body;
		if (!template_id || !calendar_id) return json({
			success: false,
			error: "Missing required fields: template_id, calendar_id"
		}, 400);
		return json({
			success: true,
			data: (await validateTemplate(db, companyId, template_id, calendar_id)).data
		});
	}
	if (action === "regenerate_schedule") {
		const { project_id, start_date, deadline } = body;
		if (!project_id) return json({
			success: false,
			error: "Missing required field: project_id"
		}, 400);
		const result = await regenerateSchedule(db, companyId, userId, userEmail, {
			project_id,
			start_date: start_date || void 0,
			deadline: deadline !== void 0 ? deadline : void 0
		});
		if (!result.success) return json({
			success: false,
			error: result.error
		}, 400);
		return json({
			success: true,
			data: result.data
		});
	}
	if (action === "get_summary") {
		const { project_id } = body;
		if (!project_id) return json({
			success: false,
			error: "Missing required field: project_id"
		}, 400);
		const result = await getGenerationSummary(db, companyId, project_id);
		if (!result.success) return json({
			success: false,
			error: result.error
		}, 404);
		return json({
			success: true,
			data: result.data
		});
	}
	if (action === "validate_ownership") {
		const { project_id } = body;
		if (!project_id) return json({
			success: false,
			error: "Missing required field: project_id"
		}, 400);
		const project = await db.prepare(`SELECT id, status, source_template_id FROM projects WHERE id = ? AND company_id = ?`).bind(project_id, companyId).first();
		if (!project) return json({
			success: false,
			error: "Project not found"
		}, 404);
		if (!project.source_template_id) return json({
			success: false,
			error: "Project must have a template assigned"
		}, 422);
		return json({
			success: true,
			data: await validatePreExecutionOwnership(db, companyId, project_id, project.source_template_id)
		});
	}
	if (action === "repair_ownership") {
		const { project_id } = body;
		if (!project_id) return json({
			success: false,
			error: "Missing required field: project_id"
		}, 400);
		const project = await db.prepare(`SELECT id, status FROM projects WHERE id = ? AND company_id = ?`).bind(project_id, companyId).first();
		if (!project) return json({
			success: false,
			error: "Project not found"
		}, 404);
		if (project.status !== "active") return json({
			success: false,
			error: "Ownership repair is only available for active projects."
		}, 422);
		const repairResult = await repairProjectOwnership(db, companyId, project_id, userId);
		if (!repairResult.success) return json({
			success: false,
			error: repairResult.error
		}, 500);
		return json({
			success: true,
			data: repairResult.data
		});
	}
	if (action === "get_activation_context") {
		const { project_id } = body;
		if (!project_id) return json({
			success: false,
			error: "Missing required field: project_id"
		}, 400);
		let currentDriver;
		try {
			currentDriver = await getProjectDriver(db, companyId, project_id);
		} catch (e) {
			if (e instanceof DriverValidationError) return json({
				success: false,
				error: e.message
			}, driverErrorStatus(e.code));
			throw e;
		}
		const rfqRows = await db.prepare(`SELECT id, rfq_number, status,
              intended_project_driver_role_id AS role_id,
              intended_project_driver_user_id AS user_id
         FROM rfqs
        WHERE project_id = ? AND company_id = ?
        ORDER BY (status = 'won') DESC, created_at ASC`).bind(project_id, companyId).all();
		let suggestion = null;
		for (const r of rfqRows.results || []) if (r.role_id && r.user_id) {
			const intended = await getRfqIntendedDriver(db, companyId, r.id);
			if (intended.is_assigned) {
				suggestion = {
					rfq_id: r.id,
					rfq_number: r.rfq_number,
					rfq_status: r.status,
					role_id: intended.role_id,
					role_name: intended.role_name,
					user_id: intended.user_id,
					user_name: intended.user_name
				};
				break;
			}
		}
		return json({
			success: true,
			data: {
				current_driver: {
					is_assigned: currentDriver.is_assigned,
					role_id: currentDriver.role_id,
					role_name: currentDriver.role_name,
					user_id: currentDriver.user_id,
					user_name: currentDriver.user_name
				},
				suggestion
			}
		});
	}
	if (action === "start_execution") {
		const { project_id, template_id, start_date, deadline, driver_role_id, driver_user_id, confirm_driver } = body;
		if (!project_id) return json({
			success: false,
			error: "Missing required field: project_id"
		}, 400);
		if (!start_date) return json({
			success: false,
			error: "Missing required field: start_date"
		}, 400);
		let scopedHandoff = null;
		if (!isPrivileged) {
			scopedHandoff = await authorizeIntendedDriverActivation(db, companyId, project_id, userId);
			if (!scopedHandoff.authorized) {
				const status = !scopedHandoff.handoff || scopedHandoff.reason === "PROJECT_NOT_PLANNING" || scopedHandoff.reason === "NO_WON_RFQ" || scopedHandoff.reason === "NO_PROJECT_LEAD" ? 404 : 403;
				return json({
					success: false,
					error: "You are not authorized to start execution for this project.",
					code: scopedHandoff.reason || "NOT_AUTHORIZED"
				}, status);
			}
		}
		const project = await db.prepare(`SELECT id, status, source_template_id, calendar_id, customer_id
       FROM projects WHERE id = ? AND company_id = ?`).bind(project_id, companyId).first();
		if (!project) return json({
			success: false,
			error: "Project not found"
		}, 404);
		if (project.status !== "planning") return json({
			success: false,
			error: "Project must be in Planning status to start execution"
		}, 422);
		const effectiveTemplateId = typeof template_id === "string" && template_id.trim() ? template_id.trim() : project.source_template_id || null;
		if (!effectiveTemplateId) return json({
			success: false,
			error: "A Project Template must be selected to start execution.",
			code: "TEMPLATE_REQUIRED"
		}, 422);
		if (!await db.prepare(`SELECT id FROM project_templates WHERE id = ? AND company_id = ? AND is_active = 1`).bind(effectiveTemplateId, companyId).first()) return json({
			success: false,
			error: "The selected Project Template was not found or is not active.",
			code: "TEMPLATE_INVALID"
		}, 422);
		if (!project.calendar_id) return json({
			success: false,
			error: "Project must have a working calendar assigned. Go to Project Settings to assign one."
		}, 422);
		if (!await db.prepare(`SELECT id FROM rfqs WHERE project_id = ? AND status = 'won' LIMIT 1`).bind(project_id).first()) return json({
			success: false,
			error: "No Won RFQ found. A linked RFQ must reach Won status before execution can begin."
		}, 422);
		let existingDriver;
		try {
			existingDriver = await getProjectDriver(db, companyId, project_id);
		} catch (e) {
			if (e instanceof DriverValidationError) return json({
				success: false,
				error: e.message
			}, driverErrorStatus(e.code));
			throw e;
		}
		const needsDriverAssignment = !existingDriver.is_assigned;
		if (needsDriverAssignment) {
			if (!driver_role_id || !driver_user_id) return json({
				success: false,
				error: "A Project Driver (role and person) must be selected before execution can be activated.",
				code: "DRIVER_REQUIRED"
			}, 422);
			if (confirm_driver !== true) return json({
				success: false,
				error: "You must confirm the Project Driver before starting execution.",
				code: "DRIVER_NOT_CONFIRMED"
			}, 422);
			if (scopedHandoff && scopedHandoff.authorized) {
				const h = scopedHandoff.handoff;
				if (driver_user_id !== h.lead_user_id || driver_role_id !== h.lead_role_id) return json({
					success: false,
					error: "As the Project Lead you may only confirm yourself as the Project Driver. Selecting a different driver requires an administrator.",
					code: "DRIVER_SELF_ONLY"
				}, 403);
			}
			try {
				await validateDriverForActivation(db, companyId, project_id, driver_role_id, driver_user_id);
			} catch (e) {
				if (e instanceof DriverValidationError) return json({
					success: false,
					error: e.message,
					code: e.code
				}, driverErrorStatus(e.code));
				throw e;
			}
		}
		if (effectiveTemplateId !== project.source_template_id) try {
			await db.prepare(`UPDATE projects SET source_template_id = ?, updated_by = ?, updated_at = datetime('now') WHERE id = ? AND company_id = ?`).bind(effectiveTemplateId, userId, project_id, companyId).run();
		} catch (e) {
			return json({
				success: false,
				error: `Failed to assign template: ${e.message || "Unknown error"}`
			}, 500);
		}
		try {
			await validatePreExecutionOwnership(db, companyId, project_id, effectiveTemplateId);
		} catch (e) {}
		const startDate = start_date;
		let result;
		try {
			result = await createProjectFromTemplate(db, companyId, userId, userEmail, {
				template_id: effectiveTemplateId,
				project_name: "__EXECUTION_START__",
				description: null,
				customer_id: project.customer_id || null,
				calendar_id: project.calendar_id,
				start_date: startDate,
				deadline: deadline || null
			});
		} catch (e) {
			return json({
				success: false,
				error: `Execution generation failed: ${e.message || "Unknown error"}`
			}, 500);
		}
		if (!result.success) return json({
			success: false,
			error: result.error || "Failed to generate execution data",
			errors: result.errors
		}, 422);
		const tempProject = result.data.project;
		const tempProjectId = tempProject.id;
		let driverWasAssigned = false;
		try {
			await db.prepare(`UPDATE project_tasks SET project_id = ? WHERE project_id = ? AND company_id = ?`).bind(project_id, tempProjectId, companyId).run();
			await db.prepare(`UPDATE project_task_dependencies SET project_id = ? WHERE project_id = ? AND company_id = ?`).bind(project_id, tempProjectId, companyId).run();
			await db.prepare(`UPDATE project_milestones SET project_id = ? WHERE project_id = ? AND company_id = ?`).bind(project_id, tempProjectId, companyId).run();
			if (needsDriverAssignment) driverWasAssigned = (await assignDriverForActivation(db, companyId, project_id, {
				roleId: driver_role_id,
				userId: driver_user_id,
				performedBy: userId,
				reason: ACTIVATION_DRIVER_REASON
			})).assigned;
			let assignResult = {
				assigned: 0,
				unassigned: 0,
				skipped: 0
			};
			try {
				assignResult = await autoAssignActivities(db, companyId, project_id, userId);
			} catch (assignErr) {
				console.error("[start_execution] autoAssignActivities failed (non-fatal):", assignErr?.message);
			}
			await db.prepare(`UPDATE projects SET
           status = 'active',
           planned_start_date = ?,
           planned_end_date = ?,
           deadline = ?,
           actual_start_date = ?,
           total_tasks = ?,
           completed_tasks = 0,
           progress_percentage = 0,
           updated_by = ?,
           updated_at = datetime('now')
         WHERE id = ? AND company_id = ?`).bind(tempProject.planned_start_date || null, tempProject.planned_end_date || null, deadline || null, (/* @__PURE__ */ new Date()).toISOString().slice(0, 10), tempProject.total_tasks || 0, userId, project_id, companyId).run();
			await db.prepare(`DELETE FROM projects WHERE id = ? AND company_id = ?`).bind(tempProjectId, companyId).run();
			const { logAudit } = await import("./audit_BpYC0cKo.mjs").then((n) => n.t);
			await logAudit(db, {
				user_id: userId,
				action: "project.execution_started",
				entity_type: "project",
				entity_id: project_id,
				details: `Started project execution. ${tempProject.total_tasks} activities generated.`,
				ip_address: ""
			});
			const finalDriver = await getProjectDriver(db, companyId, project_id).catch(() => null);
			if (finalDriver && finalDriver.is_assigned && finalDriver.user_id) try {
				const projRow = await db.prepare(`SELECT project_number, project_name FROM projects WHERE id = ? AND company_id = ?`).bind(project_id, companyId).first();
				const projLabel = projRow?.project_number || projRow?.project_name || project_id;
				await db.prepare(`INSERT INTO notifications (id, company_id, user_id, project_id, type, title, message, link, is_read, created_at)
             VALUES (?, ?, ?, ?, 'project_driver_assigned', ?, ?, ?, 0, datetime('now'))`).bind(crypto.randomUUID(), companyId, finalDriver.user_id, project_id, "You are the Project Driver", `Project execution has started for ${projLabel}. You are the Project Driver (${finalDriver.role_name || "Driver"}) and are accountable for driving this project.`, `/workspace/projects/${project_id}/`).run();
			} catch (notifyErr) {
				console.error("[start_execution] driver notification failed (non-fatal):", notifyErr?.message);
			}
			return json({
				success: true,
				data: {
					project_id,
					status: "active",
					tasks_generated: tempProject.total_tasks,
					driver: finalDriver ? {
						role_id: finalDriver.role_id,
						role_name: finalDriver.role_name,
						user_id: finalDriver.user_id,
						user_name: finalDriver.user_name
					} : null,
					assignment: {
						assigned: assignResult.assigned,
						unassigned: assignResult.unassigned,
						skipped: assignResult.skipped
					}
				}
			});
		} catch (e) {
			try {
				await db.prepare(`DELETE FROM project_tasks WHERE project_id = ? AND company_id = ?`).bind(project_id, companyId).run();
			} catch {}
			try {
				await db.prepare(`DELETE FROM project_task_dependencies WHERE project_id = ? AND company_id = ?`).bind(project_id, companyId).run();
			} catch {}
			try {
				await db.prepare(`DELETE FROM project_milestones WHERE project_id = ? AND company_id = ?`).bind(project_id, companyId).run();
			} catch {}
			try {
				await db.prepare(`DELETE FROM projects WHERE id = ?`).bind(tempProjectId).run();
			} catch {}
			if (driverWasAssigned) try {
				await unassignProjectDriver(db, companyId, project_id, userId, "Rolled back: Project Execution activation failed");
			} catch {}
			return json({
				success: false,
				error: `Execution start failed: ${e.message || "Unknown error"}`
			}, 500);
		}
	}
	if (action === "get_driver") {
		const { project_id } = body;
		if (!project_id) return json({
			success: false,
			error: "Missing required field: project_id"
		}, 400);
		try {
			const driver = await getProjectDriver(db, companyId, project_id);
			const project = await db.prepare(`SELECT status FROM projects WHERE id = ? AND company_id = ?`).bind(project_id, companyId).first();
			return json({
				success: true,
				data: {
					driver,
					can_reassign: !!project && isProjectStatusReassignable(project.status) && driver.is_assigned
				}
			});
		} catch (e) {
			if (e instanceof DriverValidationError) return json({
				success: false,
				error: e.message,
				code: e.code
			}, driverErrorStatus(e.code));
			throw e;
		}
	}
	if (action === "driver_history") {
		const { project_id } = body;
		if (!project_id) return json({
			success: false,
			error: "Missing required field: project_id"
		}, 400);
		if (!await db.prepare(`SELECT id FROM projects WHERE id = ? AND company_id = ?`).bind(project_id, companyId).first()) return json({
			success: false,
			error: "Project not found"
		}, 404);
		return json({
			success: true,
			data: { history: await getProjectDriverHistory(db, companyId, project_id) }
		});
	}
	if (action === "reassign_driver") {
		const { project_id, driver_role_id, driver_user_id, reason } = body;
		if (!project_id) return json({
			success: false,
			error: "Missing required field: project_id"
		}, 400);
		if (!driver_role_id || !driver_user_id) return json({
			success: false,
			error: "A new Project Driver role and person are required.",
			code: "DRIVER_REQUIRED"
		}, 400);
		if (!reason || !String(reason).trim()) return json({
			success: false,
			error: "A reason is required to change the Project Driver.",
			code: "REASON_REQUIRED"
		}, 400);
		let result;
		try {
			result = await reassignProjectDriver(db, companyId, project_id, {
				roleId: driver_role_id,
				userId: driver_user_id,
				performedBy: userId,
				reason: String(reason)
			});
		} catch (e) {
			if (e instanceof DriverValidationError) return json({
				success: false,
				error: e.message,
				code: e.code
			}, driverErrorStatus(e.code));
			return json({
				success: false,
				error: `Driver reassignment failed: ${e.message || "Unknown error"}`
			}, 500);
		}
		if (!result.changed) return json({
			success: true,
			data: {
				changed: false,
				message: result.noopReason === "SAME_DRIVER" ? "This user is already the Project Driver." : "No change.",
				driver: result.driver
			}
		});
		try {
			const { logAudit } = await import("./audit_BpYC0cKo.mjs").then((n) => n.t);
			await logAudit(db, {
				user_id: userId,
				action: "project.driver_reassigned",
				entity_type: "project",
				entity_id: project_id,
				details: `Project Driver reassigned from ${result.previous.user_name || result.previous.user_id} (${result.previous.role_name || "role"}) to ${result.driver.user_name || result.driver.user_id} (${result.driver.role_name || "role"}). Reason: ${String(reason).trim()}`,
				ip_address: getClientIp(request)
			});
		} catch (auditErr) {
			console.error("[reassign_driver] audit log failed (non-fatal):", auditErr?.message);
		}
		try {
			const projRow = await db.prepare(`SELECT p.project_number, p.project_name, c.company_name AS customer_name
           FROM projects p
           LEFT JOIN customers c ON c.id = p.customer_id AND c.company_id = p.company_id
          WHERE p.id = ? AND p.company_id = ?`).bind(project_id, companyId).first();
			const projLabel = projRow?.project_number || projRow?.project_name || project_id;
			const customerBit = projRow?.customer_name ? ` (Customer: ${projRow.customer_name})` : "";
			const link = `/workspace/projects/${project_id}/`;
			const reasonText = String(reason).trim();
			const stmts = [];
			if (result.driver.user_id) stmts.push(db.prepare(`INSERT INTO notifications (id, company_id, user_id, project_id, type, title, message, link, is_read, created_at)
           VALUES (?, ?, ?, ?, 'project_driver_reassigned', ?, ?, ?, 0, datetime('now'))`).bind(crypto.randomUUID(), companyId, result.driver.user_id, project_id, "You are now the Project Driver", `You are now the Project Driver (${result.driver.role_name || "Driver"}) for ${projLabel}${customerBit}. Previous driver: ${result.previous.user_name || "Unassigned"}. Changed by ${userEmail || "a project administrator"}. Reason: ${reasonText}`, link));
			if (result.previous.user_id && result.previous.user_id !== result.driver.user_id) stmts.push(db.prepare(`INSERT INTO notifications (id, company_id, user_id, project_id, type, title, message, link, is_read, created_at)
           VALUES (?, ?, ?, ?, 'project_driver_reassigned', ?, ?, ?, 0, datetime('now'))`).bind(crypto.randomUUID(), companyId, result.previous.user_id, project_id, "You are no longer the Project Driver", `You are no longer the Project Driver for ${projLabel}${customerBit}. New driver: ${result.driver.user_name || "Unassigned"} (${result.driver.role_name || "Driver"}). Changed by ${userEmail || "a project administrator"}. Reason: ${reasonText}. Your department and activity responsibilities are unchanged.`, link));
			if (stmts.length) await db.batch(stmts);
		} catch (notifyErr) {
			console.error("[reassign_driver] driver notifications failed (non-fatal):", notifyErr?.message);
		}
		return json({
			success: true,
			data: {
				changed: true,
				driver: {
					role_id: result.driver.role_id,
					role_name: result.driver.role_name,
					user_id: result.driver.user_id,
					user_name: result.driver.user_name
				},
				previous: {
					role_id: result.previous.role_id,
					role_name: result.previous.role_name,
					user_id: result.previous.user_id,
					user_name: result.previous.user_name
				}
			}
		});
	}
	return json({
		success: false,
		error: `Unknown action: ${action}`
	}, 400);
};
//#endregion
//#region \0virtual:astro:page:src/pages/workspace/api/project-instances@_@ts
var page = () => project_instances_exports;
//#endregion
export { page };
