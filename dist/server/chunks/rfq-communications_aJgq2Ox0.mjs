globalThis.process ??= {};
globalThis.process.env ??= {};
import { n as __exportAll } from "./rolldown-runtime_Upwk45wU.mjs";
import { p as resolveAccessType } from "./rbac_CXsJaLWw.mjs";
import { i as sendEmail } from "./email_BN7Bay6O.mjs";
import { n as canEscalateToManager, o as isTerminalRfq, r as canSendReminderV2, t as canEscalateToManagement } from "./communication-service_C3g9yYPl.mjs";
import { a as sendManualCommunication, i as resolveManagementRecipient, n as getCommunicationHistory, r as resolveDepartmentManager } from "./communication-send_CJyNzbFK.mjs";
import { n as buildDefaultSubject, t as buildDefaultMessage } from "./communication-defaults_CZU4OSBc.mjs";
import { env } from "cloudflare:workers";
//#region src/lib/reminders/recipient-resolution.ts
async function resolveCurrentlyActionableRfqTasks(db, companyId, rfqId) {
	const emptyResult = {
		tasks: [],
		stage_label: "",
		is_parallel: false,
		parallel_group: null,
		primary_step_id: null
	};
	const wi = await db.prepare(`SELECT id, current_step_id, current_sequence, template_id
     FROM workflow_instances
     WHERE rfq_id = ? AND company_id = ? AND status = 'active'
     ORDER BY started_at DESC LIMIT 1`).bind(rfqId, companyId).first();
	if (!wi?.current_step_id) {
		const fallbackResults = (await db.prepare(`
      SELECT dt.id as task_id, dt.department_id, dt.assigned_to, dt.target_date, dt.status,
             dt.workflow_step_id,
             u.id as user_id, u.name as user_name, u.email as user_email,
             CASE WHEN u.status = 'active' THEN 1 ELSE 0 END as is_active,
             d.department_name
      FROM rfq_department_tasks dt
      LEFT JOIN users u ON dt.assigned_to = u.id AND u.company_id = ?
      LEFT JOIN departments d ON dt.department_id = d.id
      WHERE dt.rfq_id = ? AND dt.company_id = ?
        AND dt.status NOT IN ('completed', 'rejected')
      ORDER BY d.sort_order, d.department_name, dt.created_at DESC
    `).bind(companyId, rfqId, companyId).all()).results || [];
		if (fallbackResults.length === 0) return emptyResult;
		const seenDepts = /* @__PURE__ */ new Set();
		const tasks = [];
		for (const row of fallbackResults) {
			if (seenDepts.has(row.department_id)) continue;
			seenDepts.add(row.department_id);
			const ownerMissing = !row.user_id;
			const emailMissing = !!row.user_id && !row.user_email;
			const ownerInactive = !!row.user_id && row.is_active === 0;
			tasks.push({
				task_id: row.task_id,
				workflow_step_id: row.workflow_step_id || "",
				department_id: row.department_id,
				department_name: row.department_name || "",
				assigned_user_id: row.user_id || null,
				assigned_user_name: row.user_name || null,
				assigned_user_email: row.user_email || null,
				assigned_user_active: row.is_active === 1,
				status: row.status || "assigned",
				target_date: row.target_date || null,
				owner_missing: ownerMissing,
				email_missing: emailMissing,
				owner_inactive: ownerInactive
			});
		}
		const isParallelFallback = tasks.length > 1;
		return {
			tasks,
			stage_label: isParallelFallback ? "Department Review" : tasks[0]?.department_name || "",
			is_parallel: isParallelFallback,
			parallel_group: null,
			primary_step_id: null
		};
	}
	const currentStep = await db.prepare(`SELECT id, department_name, department_id, sequence, is_parallel, parallel_group
     FROM workflow_template_steps WHERE id = ?`).bind(wi.current_step_id).first();
	if (!currentStep) return emptyResult;
	let activeStepIds;
	let isParallel = false;
	let parallelGroup = null;
	let stageLabel = currentStep.department_name;
	if (currentStep.is_parallel === 1 && currentStep.parallel_group !== null) {
		isParallel = true;
		parallelGroup = currentStep.parallel_group;
		stageLabel = "Department Review";
		activeStepIds = ((await db.prepare(`SELECT id, department_name, department_id
       FROM workflow_template_steps
       WHERE template_id = ? AND parallel_group = ?
       ORDER BY sequence`).bind(wi.template_id, currentStep.parallel_group).all()).results || []).map((s) => s.id);
	} else activeStepIds = [currentStep.id];
	if (activeStepIds.length === 0) return emptyResult;
	const completionPlaceholders = activeStepIds.map(() => "?").join(",");
	const completions = await db.prepare(`SELECT step_id FROM workflow_step_completions
     WHERE rfq_id = ? AND company_id = ? AND step_id IN (${completionPlaceholders})`).bind(rfqId, companyId, ...activeStepIds).all();
	const completedStepIds = new Set((completions.results || []).map((c) => c.step_id));
	const pendingStepIds = activeStepIds.filter((id) => !completedStepIds.has(id));
	if (pendingStepIds.length === 0) return {
		...emptyResult,
		stage_label: stageLabel,
		is_parallel: isParallel,
		parallel_group: parallelGroup,
		primary_step_id: wi.current_step_id
	};
	const stepPlaceholders = pendingStepIds.map(() => "?").join(",");
	const pendingSteps = await db.prepare(`SELECT id, department_name, department_id
     FROM workflow_template_steps
     WHERE id IN (${stepPlaceholders})`).bind(...pendingStepIds).all();
	const stepMap = /* @__PURE__ */ new Map();
	for (const s of pendingSteps.results || []) stepMap.set(s.id, {
		department_name: s.department_name,
		department_id: s.department_id
	});
	const tasks = [];
	for (const stepId of pendingStepIds) {
		const stepMeta = stepMap.get(stepId);
		if (!stepMeta) continue;
		let deptTask = await db.prepare(`
      SELECT dt.id as task_id, dt.assigned_to, dt.target_date, dt.status,
             u.id as user_id, u.name as user_name, u.email as user_email,
             CASE WHEN u.status = 'active' THEN 1 ELSE 0 END as is_active
      FROM rfq_department_tasks dt
      LEFT JOIN users u ON dt.assigned_to = u.id AND u.company_id = ?
      WHERE dt.rfq_id = ? AND dt.company_id = ?
        AND dt.workflow_step_id = ?
        AND dt.status NOT IN ('completed', 'rejected')
      ORDER BY dt.created_at DESC LIMIT 1
    `).bind(companyId, rfqId, companyId, stepId).first();
		if (!deptTask) {
			if (((await db.prepare(`SELECT COUNT(*) as cnt FROM workflow_template_steps
         WHERE template_id = ? AND department_id = ?`).bind(wi.template_id, stepMeta.department_id).first())?.cnt || 0) <= 1) deptTask = await db.prepare(`
          SELECT dt.id as task_id, dt.assigned_to, dt.target_date, dt.status,
                 u.id as user_id, u.name as user_name, u.email as user_email,
                 CASE WHEN u.status = 'active' THEN 1 ELSE 0 END as is_active
          FROM rfq_department_tasks dt
          LEFT JOIN users u ON dt.assigned_to = u.id AND u.company_id = ?
          WHERE dt.rfq_id = ? AND dt.company_id = ?
            AND dt.department_id = ?
            AND dt.workflow_step_id IS NULL
            AND dt.status NOT IN ('completed', 'rejected')
          ORDER BY dt.created_at DESC LIMIT 1
        `).bind(companyId, rfqId, companyId, stepMeta.department_id).first();
			if (!deptTask && stepMeta.department_name) {
				const realDept = await db.prepare(`SELECT id FROM departments WHERE company_id = ? AND LOWER(department_name) = LOWER(?)`).bind(companyId, stepMeta.department_name).first();
				if (realDept?.id && realDept.id !== stepMeta.department_id) {
					if (((await db.prepare(`SELECT COUNT(*) as cnt FROM workflow_template_steps
             WHERE template_id = ? AND LOWER(department_name) = LOWER(?)`).bind(wi.template_id, stepMeta.department_name).first())?.cnt || 0) <= 1) deptTask = await db.prepare(`
              SELECT dt.id as task_id, dt.assigned_to, dt.target_date, dt.status,
                     u.id as user_id, u.name as user_name, u.email as user_email,
                     CASE WHEN u.status = 'active' THEN 1 ELSE 0 END as is_active
              FROM rfq_department_tasks dt
              LEFT JOIN users u ON dt.assigned_to = u.id AND u.company_id = ?
              WHERE dt.rfq_id = ? AND dt.company_id = ?
                AND dt.department_id = ?
                AND dt.workflow_step_id IS NULL
                AND dt.status NOT IN ('completed', 'rejected')
              ORDER BY dt.created_at DESC LIMIT 1
            `).bind(companyId, rfqId, companyId, realDept.id).first();
				}
			}
		}
		if (deptTask) {
			const ownerMissing = !deptTask.user_id;
			const emailMissing = deptTask.user_id && !deptTask.user_email;
			const ownerInactive = deptTask.user_id && deptTask.is_active === 0;
			tasks.push({
				task_id: deptTask.task_id,
				workflow_step_id: stepId,
				department_id: stepMeta.department_id,
				department_name: stepMeta.department_name,
				assigned_user_id: deptTask.user_id || null,
				assigned_user_name: deptTask.user_name || null,
				assigned_user_email: deptTask.user_email || null,
				assigned_user_active: deptTask.is_active === 1,
				status: deptTask.status || "assigned",
				target_date: deptTask.target_date || null,
				owner_missing: ownerMissing,
				email_missing: !!emailMissing,
				owner_inactive: !!ownerInactive
			});
		} else tasks.push({
			task_id: "",
			workflow_step_id: stepId,
			department_id: stepMeta.department_id,
			department_name: stepMeta.department_name,
			assigned_user_id: null,
			assigned_user_name: null,
			assigned_user_email: null,
			assigned_user_active: false,
			status: "pending",
			target_date: null,
			owner_missing: true,
			email_missing: false,
			owner_inactive: false
		});
	}
	if (tasks.length > 0 && tasks.every((t) => t.owner_missing && t.task_id === "")) {
		const directResults = (await db.prepare(`
      SELECT dt.id as task_id, dt.department_id, dt.assigned_to, dt.target_date, dt.status,
             dt.workflow_step_id,
             u.id as user_id, u.name as user_name, u.email as user_email,
             CASE WHEN u.status = 'active' THEN 1 ELSE 0 END as is_active,
             d.department_name
      FROM rfq_department_tasks dt
      LEFT JOIN users u ON dt.assigned_to = u.id AND u.company_id = ?
      LEFT JOIN departments d ON dt.department_id = d.id
      WHERE dt.rfq_id = ? AND dt.company_id = ?
        AND dt.status NOT IN ('completed', 'rejected')
      ORDER BY d.sort_order, d.department_name, dt.created_at DESC
    `).bind(companyId, rfqId, companyId).all()).results || [];
		if (directResults.length > 0) {
			const seenDepts = /* @__PURE__ */ new Set();
			const resolvedTasks = [];
			for (const row of directResults) {
				if (seenDepts.has(row.department_id)) continue;
				seenDepts.add(row.department_id);
				const ownerMissing = !row.user_id;
				const emailMissing = !!row.user_id && !row.user_email;
				const ownerInactive = !!row.user_id && row.is_active === 0;
				resolvedTasks.push({
					task_id: row.task_id,
					workflow_step_id: row.workflow_step_id || "",
					department_id: row.department_id,
					department_name: row.department_name || "",
					assigned_user_id: row.user_id || null,
					assigned_user_name: row.user_name || null,
					assigned_user_email: row.user_email || null,
					assigned_user_active: row.is_active === 1,
					status: row.status || "assigned",
					target_date: row.target_date || null,
					owner_missing: ownerMissing,
					email_missing: emailMissing,
					owner_inactive: ownerInactive
				});
			}
			return {
				tasks: resolvedTasks,
				stage_label: resolvedTasks.length > 1 ? "Department Review" : resolvedTasks[0]?.department_name || stageLabel,
				is_parallel: resolvedTasks.length > 1 || isParallel,
				parallel_group: parallelGroup,
				primary_step_id: wi.current_step_id
			};
		}
	}
	return {
		tasks,
		stage_label: stageLabel,
		is_parallel: isParallel,
		parallel_group: parallelGroup,
		primary_step_id: wi.current_step_id
	};
}
/**
* Get all participants in this RFQ's workflow.
* Sources:
*   - rfq_department_tasks.assigned_to (each dept task assignee)
*   - rfq.assigned_to / rfq.user_id (BD owner)
*   - workflow_step_completions.completed_by (anyone who has completed a step)
*
* FIX: Uses LEFT JOIN on departments and verifies user exists via company_id in JOIN.
*/
async function getWorkflowParticipants(db, companyId, rfqId) {
	const participants = /* @__PURE__ */ new Map();
	const taskAssignees = await db.prepare(`
    SELECT DISTINCT dt.assigned_to, u.name, u.email, u.status as user_status,
           d.department_name, d.id as department_id
    FROM rfq_department_tasks dt
    JOIN users u ON dt.assigned_to = u.id AND u.company_id = ?
    LEFT JOIN departments d ON dt.department_id = d.id
    WHERE dt.rfq_id = ? AND dt.company_id = ? AND dt.assigned_to IS NOT NULL
  `).bind(companyId, rfqId, companyId).all();
	for (const row of taskAssignees.results || []) if (row.email && row.assigned_to && !participants.has(row.assigned_to)) participants.set(row.assigned_to, {
		user_id: row.assigned_to,
		name: row.name || "",
		email: row.email,
		department_name: row.department_name || "",
		department_id: row.department_id || "",
		role: "Department Reviewer"
	});
	const rfq = await db.prepare(`SELECT assigned_to, user_id FROM rfqs WHERE id = ? AND company_id = ?`).bind(rfqId, companyId).first();
	const ownerIds = [rfq?.assigned_to, rfq?.user_id].filter(Boolean);
	for (const oid of ownerIds) if (!participants.has(oid)) {
		const u = await db.prepare(`SELECT id, name, email, access_type FROM users WHERE id = ? AND company_id = ?`).bind(oid, companyId).first();
		if (u?.email) {
			const deptName = u.access_type ? u.access_type.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase()) : "";
			participants.set(u.id, {
				user_id: u.id,
				name: u.name || "",
				email: u.email,
				department_name: deptName,
				department_id: "",
				role: "RFQ Owner"
			});
		}
	}
	const completions = await db.prepare(`
    SELECT DISTINCT wsc.completed_by, u.name, u.email, u.access_type
    FROM workflow_step_completions wsc
    JOIN users u ON wsc.completed_by = u.id AND u.company_id = ?
    WHERE wsc.rfq_id = ? AND wsc.company_id = ? AND wsc.completed_by IS NOT NULL
  `).bind(companyId, rfqId, companyId).all();
	for (const row of completions.results || []) if (row.email && row.completed_by && !participants.has(row.completed_by)) {
		const deptName = row.access_type ? row.access_type.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase()) : "";
		participants.set(row.completed_by, {
			user_id: row.completed_by,
			name: row.name || "",
			email: row.email,
			department_name: deptName,
			department_id: "",
			role: "Previous Reviewer"
		});
	}
	return [...participants.values()];
}
/**
* Search active company users (tenant-isolated).
* Searches by name, email, or department.
* Excludes users already in excludeIds (to avoid showing already-selected).
*/
async function searchCompanyUsers(db, companyId, query, excludeIds = []) {
	const searchTerm = `%${query.toLowerCase()}%`;
	const results = await db.prepare(`
    SELECT u.id, u.name, u.email, u.access_type,
           d.department_name, d.id as department_id
    FROM users u
    LEFT JOIN departments d ON u.department = d.department_name AND d.company_id = u.company_id
    WHERE u.company_id = ? AND u.status = 'active'
      AND (LOWER(u.name) LIKE ? OR LOWER(u.email) LIKE ? OR LOWER(COALESCE(d.department_name, u.access_type, '')) LIKE ?)
    ORDER BY u.name
    LIMIT 20
  `).bind(companyId, searchTerm, searchTerm, searchTerm).all();
	const excludeSet = new Set(excludeIds);
	return (results.results || []).filter((r) => !excludeSet.has(r.id)).map((r) => ({
		user_id: r.id,
		name: r.name || "",
		email: r.email || "",
		department_name: r.department_name || (r.access_type ? r.access_type.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase()) : ""),
		department_id: r.department_id || ""
	}));
}
//#endregion
//#region src/pages/workspace/api/rfq-communications.ts
var rfq_communications_exports = /* @__PURE__ */ __exportAll({
	POST: () => POST,
	prerender: () => false
});
var json = (d, s = 200) => new Response(JSON.stringify(d), {
	status: s,
	headers: { "Content-Type": "application/json" }
});
var POST = async ({ locals, request }) => {
	const user = locals.user;
	if (!user) return json({ error: "Unauthorized" }, 401);
	if (!user.company_id) return json({ error: "No workspace" }, 403);
	const accessType = resolveAccessType(user);
	const db = env.DB;
	let body;
	try {
		body = await request.json();
	} catch (parseErr) {
		return json({ error: "Invalid JSON body" }, 400);
	}
	const { action } = body;
	try {
		if (action === "send_communication") {
			const commType = body.communication_type;
			if (commType === "reminder" && !canSendReminderV2(accessType)) return json({ error: "You do not have permission to send reminders." }, 403);
			if (commType === "manager_escalation" && !canEscalateToManager(accessType)) return json({ error: "You do not have permission to escalate to manager." }, 403);
			if (commType === "management_escalation" && !canEscalateToManagement(accessType)) return json({ error: "You do not have permission to escalate to management." }, 403);
			const rfq = await db.prepare(`SELECT id, status, company_id FROM rfqs WHERE id = ? AND company_id = ?`).bind(body.rfq_id, user.company_id).first();
			if (!rfq) return json({ error: "RFQ not found or access denied" }, 404);
			if (isTerminalRfq(rfq.status)) return json({ error: "Cannot send communications for completed/archived RFQs" }, 400);
			const recipients = body.recipients || [];
			for (const r of recipients) if (r.user_id && !r.is_external) {
				if (!await db.prepare(`SELECT id FROM users WHERE id = ? AND company_id = ?`).bind(r.user_id, user.company_id).first()) return json({ error: `Recipient user ${r.user_id} not found in your company` }, 400);
			}
			const result = await sendManualCommunication(db, {
				company_id: user.company_id,
				rfq_id: body.rfq_id,
				communication_type: commType,
				sent_by_user_id: user.id,
				sent_by_name: user.name || user.email,
				request_id: body.request_id,
				recipients,
				subject: (body.subject || "").trim(),
				message: (body.message || "").trim(),
				workflow_step_id: body.workflow_step_id || void 0,
				department_task_id: body.department_task_id || void 0
			});
			if (result.success && result.communication_id) try {
				const pendingEmails = await db.prepare(`SELECT id, recipient_email, subject, body_html FROM email_queue WHERE rfq_id = ? AND status = 'pending' AND created_at >= datetime('now', '-30 seconds') ORDER BY created_at DESC LIMIT 20`).bind(body.rfq_id).all();
				for (const email of pendingEmails.results || []) try {
					const emailResult = await sendEmail(env.BREVO_API_KEY, {
						to: email.recipient_email,
						subject: email.subject,
						html: email.body_html
					});
					if (emailResult.success) await db.prepare(`UPDATE email_queue SET status = 'sent', sent_at = datetime('now') WHERE id = ?`).bind(email.id).run();
					else await db.prepare(`UPDATE email_queue SET status = 'retrying', retry_count = 1, email_error = ? WHERE id = ?`).bind(emailResult.error || "Send failed", email.id).run();
				} catch (emailErr) {
					console.error("[RFQ Communications] Email send error:", emailErr?.message);
				}
			} catch (queueErr) {
				console.error("[RFQ Communications] Immediate email delivery failed:", queueErr?.message);
			}
			return json(result, result.success ? 200 : 400);
		}
		if (action === "get_defaults") {
			const commType = body.communication_type;
			const rfqId = body.rfq_id;
			const rfq = await db.prepare(`
        SELECT r.id, r.rfq_number, r.status, r.assigned_to, r.user_id,
               c.company_name as customer_name
        FROM rfqs r
        LEFT JOIN customers c ON r.customer_id = c.id
        WHERE r.id = ? AND r.company_id = ?
      `).bind(rfqId, user.company_id).first();
			if (!rfq) return json({ error: "RFQ not found" }, 404);
			let actionableResult;
			try {
				actionableResult = await resolveCurrentlyActionableRfqTasks(db, user.company_id, rfqId);
			} catch (resolverErr) {
				console.error("[RFQ get_defaults] Resolver threw, using direct fallback:", resolverErr?.message || resolverErr);
				actionableResult = {
					tasks: [],
					stage_label: "",
					is_parallel: false,
					parallel_group: null,
					primary_step_id: null
				};
			}
			if (actionableResult.tasks.length === 0 || actionableResult.tasks.every((t) => t.owner_missing && t.task_id === "")) try {
				const rows = (await db.prepare(`
            SELECT dt.id as task_id, dt.department_id, dt.assigned_to, dt.target_date, dt.status,
                   dt.workflow_step_id,
                   u.id as user_id, u.name as user_name, u.email as user_email,
                   u.status as user_status,
                   d.department_name
            FROM rfq_department_tasks dt
            LEFT JOIN users u ON dt.assigned_to = u.id AND u.company_id = ?
            LEFT JOIN departments d ON dt.department_id = d.id
            WHERE dt.rfq_id = ? AND dt.company_id = ?
              AND dt.status NOT IN ('completed', 'rejected')
            ORDER BY d.sort_order, d.department_name, dt.created_at DESC
          `).bind(user.company_id, rfqId, user.company_id).all()).results || [];
				if (rows.length > 0) {
					const seenDepts = /* @__PURE__ */ new Set();
					const directTasks = [];
					for (const row of rows) {
						if (seenDepts.has(row.department_id)) continue;
						seenDepts.add(row.department_id);
						const isActive = !row.user_status || row.user_status === "active";
						directTasks.push({
							task_id: row.task_id,
							workflow_step_id: row.workflow_step_id || "",
							department_id: row.department_id,
							department_name: row.department_name || "",
							assigned_user_id: row.user_id || null,
							assigned_user_name: row.user_name || null,
							assigned_user_email: row.user_email || null,
							assigned_user_active: isActive,
							status: row.status || "assigned",
							target_date: row.target_date || null,
							owner_missing: !row.user_id,
							email_missing: !!row.user_id && !row.user_email,
							owner_inactive: !!row.user_id && !isActive
						});
					}
					actionableResult = {
						tasks: directTasks,
						stage_label: directTasks.length > 1 ? "Department Review" : directTasks[0]?.department_name || "",
						is_parallel: directTasks.length > 1,
						parallel_group: null,
						primary_step_id: actionableResult.primary_step_id
					};
				}
			} catch (directErr) {
				console.error("[RFQ get_defaults] Direct fallback also failed:", directErr?.message || directErr);
			}
			const { tasks, stage_label, is_parallel, primary_step_id } = actionableResult;
			const stageLabel = stage_label || "Current Step";
			const pendingDepartments = tasks.filter((t) => !t.owner_missing || t.department_name).map((t) => t.department_name).filter(Boolean);
			const assignedUserNames = tasks.filter((t) => t.assigned_user_name && !t.owner_missing && !t.owner_inactive).map((t) => t.assigned_user_name).join(", ");
			const targetDates = tasks.map((t) => t.target_date).filter(Boolean);
			const targetDate = targetDates.length > 0 ? targetDates[0] : "";
			let effectiveStageLabel = stageLabel;
			if (!effectiveStageLabel && rfq.status) effectiveStageLabel = {
				new: "Business Development",
				reviewing: "Product Development",
				parallel_review: "Department Review",
				consolidation: "Product Development",
				costing: "Customer Pricing",
				management_review: "Management",
				quote_ready: "Customer Pricing",
				quote_sent: "Business Development"
			}[rfq.status] || "";
			const ctx = {
				rfq_number: rfq.rfq_number || rfq.id,
				customer_name: rfq.customer_name || void 0,
				department_name: effectiveStageLabel || void 0,
				step_name: effectiveStageLabel || void 0,
				target_date: targetDate || void 0,
				assigned_user_name: assignedUserNames || void 0
			};
			const defaultSubject = buildDefaultSubject(commType, ctx);
			const defaultMessage = buildDefaultMessage(commType, ctx);
			let defaultRecipients = [];
			let managerConfigured = true;
			let managementConfigured = true;
			const warnings = [];
			const seenEmails = /* @__PURE__ */ new Set();
			const addRecipient = (type, task, overrides) => {
				const email = overrides?.email || task?.assigned_user_email;
				if (!email) return;
				const emailLower = email.toLowerCase();
				if (seenEmails.has(emailLower)) return;
				seenEmails.add(emailLower);
				defaultRecipients.push({
					type,
					user_id: overrides?.user_id || task?.assigned_user_id || void 0,
					email,
					name: overrides?.name || task?.assigned_user_name || void 0,
					role: overrides?.role || "Step Owner",
					department_name: overrides?.department_name || task?.department_name || "",
					department_id: overrides?.department_id || task?.department_id || ""
				});
			};
			if (commType === "reminder") {
				for (const task of tasks) if (task.owner_missing) warnings.push(`Owner not assigned for ${task.department_name}.`);
				else if (task.owner_inactive) warnings.push(`Owner for ${task.department_name} (${task.assigned_user_name}) is inactive.`);
				else if (task.email_missing) warnings.push(`Email not configured for ${task.assigned_user_name} (${task.department_name}).`);
				else if (task.assigned_user_email) addRecipient("to", task);
			} else if (commType === "manager_escalation") {
				const managersSeen = /* @__PURE__ */ new Set();
				for (const task of tasks) if (task.department_id) {
					const mgr = await resolveDepartmentManager(db, user.company_id, task.department_id);
					if (mgr.configured && mgr.email) {
						const mgrEmailLower = mgr.email.toLowerCase();
						if (!managersSeen.has(mgrEmailLower) && !seenEmails.has(mgrEmailLower)) {
							managersSeen.add(mgrEmailLower);
							seenEmails.add(mgrEmailLower);
							defaultRecipients.push({
								type: "to",
								user_id: mgr.user_id,
								email: mgr.email,
								name: mgr.name || void 0,
								role: "Department Manager",
								department_name: task.department_name,
								department_id: task.department_id
							});
						}
					} else {
						managerConfigured = false;
						warnings.push(`Manager not configured for ${task.department_name}.`);
					}
				} else managerConfigured = false;
				for (const task of tasks) if (task.owner_missing) {} else if (task.owner_inactive) warnings.push(`Owner for ${task.department_name} (${task.assigned_user_name}) is inactive.`);
				else if (task.email_missing) warnings.push(`Email not configured for ${task.assigned_user_name} (${task.department_name}).`);
				else if (task.assigned_user_email) addRecipient("cc", task);
			} else if (commType === "management_escalation") {
				const mgmt = await resolveManagementRecipient(db, user.company_id);
				if (mgmt.configured && mgmt.email) {
					seenEmails.add(mgmt.email.toLowerCase());
					defaultRecipients.push({
						type: "to",
						user_id: mgmt.user_id,
						email: mgmt.email,
						name: mgmt.name || void 0,
						role: "Management"
					});
				} else {
					managementConfigured = false;
					warnings.push("Management recipient not configured.");
				}
				const managersSeen = /* @__PURE__ */ new Set();
				for (const task of tasks) if (task.department_id) {
					const mgr = await resolveDepartmentManager(db, user.company_id, task.department_id);
					if (mgr.configured && mgr.email) {
						const mgrEmailLower = mgr.email.toLowerCase();
						if (!managersSeen.has(mgrEmailLower) && !seenEmails.has(mgrEmailLower)) {
							managersSeen.add(mgrEmailLower);
							seenEmails.add(mgrEmailLower);
							defaultRecipients.push({
								type: "cc",
								user_id: mgr.user_id,
								email: mgr.email,
								name: mgr.name || void 0,
								role: "Department Manager",
								department_name: task.department_name,
								department_id: task.department_id
							});
						}
					}
				}
				for (const task of tasks) if (!task.owner_missing && !task.owner_inactive && !task.email_missing && task.assigned_user_email) addRecipient("cc", task);
			}
			tasks.some((t) => t.owner_missing);
			const allOwnersMissing = tasks.length > 0 && tasks.every((t) => t.owner_missing);
			return json({ defaults: {
				subject: defaultSubject,
				message: defaultMessage,
				recipients: defaultRecipients,
				workflow_step_id: primary_step_id || null,
				step_name: effectiveStageLabel,
				department_name: effectiveStageLabel,
				department_id: tasks.length === 1 ? tasks[0].department_id : "",
				target_date: targetDate,
				manager_configured: managerConfigured,
				management_configured: managementConfigured,
				owner_missing: allOwnersMissing,
				is_parallel,
				pending_departments: pendingDepartments,
				warnings
			} });
		}
		if (action === "get_history") {
			if (!canSendReminderV2(accessType)) return json({ error: "Forbidden" }, 403);
			return json({ history: await getCommunicationHistory(db, body.rfq_id, user.company_id) });
		}
		if (action === "get_workflow_participants") {
			if (!canSendReminderV2(accessType)) return json({ error: "Forbidden" }, 403);
			return json({ participants: await getWorkflowParticipants(db, user.company_id, body.rfq_id) });
		}
		if (action === "search_company_users") {
			if (!canSendReminderV2(accessType)) return json({ error: "Forbidden" }, 403);
			const query = (body.query || "").trim();
			if (query.length < 2) return json({ users: [] });
			return json({ users: await searchCompanyUsers(db, user.company_id, query, body.exclude_ids || []) });
		}
		if (action === "get_internal_users") return json({ users: (await db.prepare(`SELECT id, name, email, access_type FROM users WHERE company_id = ? AND status = 'active' ORDER BY name`).bind(user.company_id).all()).results || [] });
		return json({ error: "Invalid action" }, 400);
	} catch (e) {
		console.error("[RFQ Communications API]", e?.message || e);
		return json({ error: e.message || "Internal error" }, 500);
	}
};
//#endregion
//#region \0virtual:astro:page:src/pages/workspace/api/rfq-communications@_@ts
var page = () => rfq_communications_exports;
//#endregion
export { page };
