globalThis.process ??= {};
globalThis.process.env ??= {};
import { n as __exportAll } from "./rolldown-runtime_Upwk45wU.mjs";
import { d as resolveCanonicalAccessType, t as CANONICAL_ACCESS_TYPE_MAP, v as useDynamicWorkflow } from "./template-service_CnsD7MOW.mjs";
import { i as WORKFLOW_MATRIX, n as STAGE_ALIASES$1 } from "./ownership-matrix_5HAfNofL.mjs";
//#region src/lib/workflow/engine.ts
/**
* Workflow Engine - Core execution engine for dynamic workflow templates.
*
* This engine is entirely template-driven. It does NOT hardcode any department names,
* stage names, or business logic. All workflow structure comes from the
* workflow_templates and workflow_template_steps tables.
*
* Key concepts:
* - Steps are ordered by `sequence` within a template
* - Parallel groups: steps sharing a `parallel_group` value execute simultaneously
* - Terminal states ('completed', 'won', 'lost', 'cancelled') are engine-level states
* - The workflow_instances table tracks per-RFQ progress through a template
*/
var TERMINAL_STATES = [
	"completed",
	"won",
	"lost",
	"cancelled"
];
/**
* Converts a department name to an access type identifier.
* e.g. "Sheet Metal" -> "sheet_metal"
*
* Uses the canonical mapping from template-service to ensure department names
* like "Commercial" resolve to their legacy access_type equivalents (e.g.
* "customer_pricing") so that permission comparisons are consistent with
* how resolveAccessType() normalizes user access types.
*/
function toAccessType(departmentName) {
	const raw = departmentName.toLowerCase().replace(/\s+/g, "_");
	return CANONICAL_ACCESS_TYPE_MAP[raw] || raw;
}
/**
* Initializes a workflow instance for an RFQ.
* Creates the workflow_instances record and sets the RFQ to the first step.
*
* @param db - D1 database binding
* @param rfqId - The RFQ to initialize a workflow for
* @param companyId - The company owning this RFQ
* @param templateId - Optional specific template ID; if omitted, uses the default active template
* @returns The created WorkflowInstance
*/
async function initializeWorkflow(db, rfqId, companyId, templateId) {
	let resolvedTemplateId = templateId;
	if (!resolvedTemplateId) {
		const defaultTemplate = await db.prepare(`SELECT id FROM workflow_templates WHERE company_id = ? AND is_default = 1 AND is_active = 1 LIMIT 1`).bind(companyId).first();
		if (!defaultTemplate) throw new Error(`No default active workflow template found for company ${companyId}`);
		resolvedTemplateId = defaultTemplate.id;
	}
	const firstStep = await db.prepare(`SELECT id, sequence FROM workflow_template_steps WHERE template_id = ? ORDER BY sequence ASC LIMIT 1`).bind(resolvedTemplateId).first();
	if (!firstStep) throw new Error(`Workflow template ${resolvedTemplateId} has no steps defined`);
	const instanceId = crypto.randomUUID();
	const now = (/* @__PURE__ */ new Date()).toISOString();
	const instance = {
		id: instanceId,
		rfq_id: rfqId,
		company_id: companyId,
		template_id: resolvedTemplateId,
		current_step_id: firstStep.id,
		current_sequence: firstStep.sequence,
		status: "active",
		started_at: now,
		completed_at: null
	};
	await db.prepare(`INSERT INTO workflow_instances (id, rfq_id, company_id, template_id, current_step_id, current_sequence, status, started_at, completed_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`).bind(instance.id, instance.rfq_id, instance.company_id, instance.template_id, instance.current_step_id, instance.current_sequence, instance.status, instance.started_at, instance.completed_at).run();
	await db.prepare(`UPDATE rfqs SET status = ? WHERE id = ? AND company_id = ?`).bind(firstStep.id, rfqId, companyId).run();
	return instance;
}
/**
* Gets the full current workflow state for an RFQ.
* Returns the instance, current step details, all template steps, and derived state flags.
*
* @param db - D1 database binding
* @param rfqId - The RFQ to get state for
* @param companyId - The company owning this RFQ
* @returns The complete WorkflowState or null if no workflow instance exists
*/
async function getWorkflowState(db, rfqId, companyId) {
	const instance = await db.prepare(`SELECT * FROM workflow_instances WHERE rfq_id = ? AND company_id = ? ORDER BY started_at DESC LIMIT 1`).bind(rfqId, companyId).first();
	if (!instance) return null;
	const steps = (await db.prepare(`SELECT * FROM workflow_template_steps WHERE template_id = ? ORDER BY sequence ASC`).bind(instance.template_id).all()).results || [];
	const currentStep = instance.current_step_id ? steps.find((s) => s.id === instance.current_step_id) || null : null;
	return {
		instance,
		currentStep,
		allSteps: steps,
		isTerminal: TERMINAL_STATES.includes(instance.status),
		isParallelActive: currentStep?.is_parallel === 1,
		activeParallelGroup: currentStep?.parallel_group ?? null
	};
}
/**
* Checks whether all steps in a parallel group have been completed.
* Uses the workflow_parallel_completions table to track individual task completions.
*
* @param db - D1 database binding
* @param rfqId - The RFQ to check
* @param companyId - The company owning this RFQ
* @param parallelGroup - The parallel group number to check
* @returns True if all steps in the group are complete
*/
async function isParallelGroupComplete(db, rfqId, companyId, parallelGroup) {
	const state = await getWorkflowState(db, rfqId, companyId);
	if (!state) return false;
	const groupSteps = state.allSteps.filter((s) => s.parallel_group === parallelGroup);
	if (groupSteps.length === 0) return true;
	const stepIds = groupSteps.map((s) => s.id);
	const placeholders = stepIds.map(() => "?").join(",");
	const completions = await db.prepare(`SELECT step_id FROM workflow_step_completions WHERE rfq_id = ? AND company_id = ? AND step_id IN (${placeholders})`).bind(rfqId, companyId, ...stepIds).all();
	const completedIds = new Set((completions.results || []).map((c) => c.step_id));
	return groupSteps.every((step) => completedIds.has(step.id));
}
/**
* Gets the department that owns the current workflow step.
*
* @param db - D1 database binding
* @param rfqId - The RFQ to check
* @param companyId - The company owning this RFQ
* @returns The department info or null if workflow is terminal/not found
*/
async function getStepOwner(db, rfqId, companyId) {
	const state = await getWorkflowState(db, rfqId, companyId);
	if (!state || !state.currentStep || state.isTerminal) return null;
	return {
		departmentId: state.currentStep.department_id,
		departmentName: state.currentStep.department_name,
		accessType: toAccessType(state.currentStep.department_name)
	};
}
/**
* Checks if a user with the given access type can act on the current workflow step.
* Admins can always act. Other users must match the step's department access type.
*
* @param db - D1 database binding
* @param rfqId - The RFQ to check
* @param companyId - The company owning this RFQ
* @param userAccessType - The user's access type
* @returns True if the user can act on the current step
*/
async function canUserActOnStep(db, rfqId, companyId, userAccessType) {
	if (userAccessType === "admin") return true;
	const owner = await getStepOwner(db, rfqId, companyId);
	if (!owner) return false;
	return userAccessType === owner.accessType;
}
/**
* Pure function: resolves the next step(s) from a given sequence position.
* If the next step is part of a parallel group, returns all steps in that group.
* If sequential, returns the single next step.
*
* @param steps - All steps in the template, ordered by sequence
* @param currentSequence - The current sequence number
* @returns Array of next step(s) to execute
*/
function resolveNextSteps(steps, currentSequence) {
	const futureSteps = steps.filter((s) => s.sequence > currentSequence);
	if (futureSteps.length === 0) return [];
	const nextSequence = Math.min(...futureSteps.map((s) => s.sequence));
	const nextStep = futureSteps.find((s) => s.sequence === nextSequence);
	if (!nextStep) return [];
	if (nextStep.is_parallel === 1 && nextStep.parallel_group !== null) return steps.filter((s) => s.parallel_group === nextStep.parallel_group);
	return [nextStep];
}
/**
* Pure function: resolves the previous step from a given sequence position.
* If the previous position was a parallel group, returns the first step of that group
* (the group is treated as a single logical unit when going back).
*
* @param steps - All steps in the template, ordered by sequence
* @param currentSequence - The current sequence number
* @returns The previous step or null if at the beginning
*/
function resolvePreviousStep(steps, currentSequence) {
	const priorSteps = steps.filter((s) => s.sequence < currentSequence);
	if (priorSteps.length === 0) return null;
	const prevSequence = Math.max(...priorSteps.map((s) => s.sequence));
	return priorSteps.find((s) => s.sequence === prevSequence) || null;
}
/**
* Sets a workflow instance to a terminal state.
* Used for won/lost/cancelled outcomes that bypass normal step progression.
*
* @param db - D1 database binding
* @param rfqId - The RFQ to terminate
* @param companyId - The company owning this RFQ
* @param terminalState - The terminal state to set
*/
async function setTerminalState(db, rfqId, companyId, terminalState) {
	if (!TERMINAL_STATES.includes(terminalState)) throw new Error(`Invalid terminal state: ${terminalState}`);
	const now = (/* @__PURE__ */ new Date()).toISOString();
	await db.prepare(`UPDATE workflow_instances SET status = ?, completed_at = ? WHERE rfq_id = ? AND company_id = ? AND status = 'active'`).bind(terminalState, now, rfqId, companyId).run();
	await db.prepare(`UPDATE rfqs SET status = ? WHERE id = ? AND company_id = ?`).bind(terminalState, rfqId, companyId).run();
}
//#endregion
//#region src/lib/rfq-pipeline.ts
/**
* RFQ Pipeline stage progression rules (SaaS-Ready).
* No hardcoded review departments. Parallel reviews are dynamic from DB.
*
* When `use_dynamic_workflow` flag is ON, the engine in `./workflow/engine.ts`
* drives all transitions from the template. The legacy hardcoded path is preserved
* behind the flag for backward compatibility.
*/
var rfq_pipeline_exports = /* @__PURE__ */ __exportAll({
	BACKWARD_MSG: () => BACKWARD_MSG,
	OWNER_MAP: () => OWNER_MAP,
	PIPELINE_STAGES: () => PIPELINE_STAGES,
	STAGE_LABELS: () => STAGE_LABELS,
	advanceWorkflow: () => advanceWorkflow,
	areParallelReviewsComplete: () => areParallelReviewsComplete,
	autoAdvanceIfParallelComplete: () => autoAdvanceIfParallelComplete,
	canTransition: () => canTransition,
	generateRfqNumber: () => generateRfqNumber,
	getStageLabel: () => getStageLabel
});
var PIPELINE_STAGES = [
	"new",
	"reviewing",
	"parallel_review",
	"consolidation",
	"costing",
	"management_review",
	"quote_ready",
	"quote_sent",
	"won",
	"lost",
	"cancelled",
	"archived"
];
var VALID_TRANSITIONS = Object.fromEntries(PIPELINE_STAGES.map((s) => [s, WORKFLOW_MATRIX[s]?.next ?? []]));
function canTransition(from, to) {
	return VALID_TRANSITIONS[from]?.includes(to) ?? false;
}
var STAGE_LABELS = Object.fromEntries(PIPELINE_STAGES.map((s) => [s, WORKFLOW_MATRIX[s]?.label ?? s]));
/**
* Legacy / refactor-era status values mapped onto the canonical pipeline stage,
* so every surface (list, detail, dashboard, timeline, queue) renders the SAME label.
* Sourced from the single Workflow Ownership Matrix.
*/
var STAGE_ALIASES = STAGE_ALIASES$1;
/**
* SINGLE SOURCE OF TRUTH for the human-readable workflow stage label.
* All pages MUST use this so the same RFQ always shows the same stage everywhere.
*/
function getStageLabel(status) {
	if (!status) return "—";
	return STAGE_LABELS[STAGE_ALIASES[status] || status] || status.replace(/_/g, " ").replace(/\b\w/g, (ch) => ch.toUpperCase());
}
/** Generate auto RFQ number: RFQ-YYYY-MM-XXXX */
async function generateRfqNumber(db, companyId) {
	const now = new Date(Date.now() + 5.5 * 36e5);
	const year = now.getFullYear();
	const month = String(now.getMonth() + 1).padStart(2, "0");
	const key = `${year}-${month}`;
	const row = await db.prepare(`SELECT last_seq FROM rfq_number_seq WHERE company_id = ? AND year_month = ?`).bind(companyId, key).first();
	const next = (row?.last_seq ?? 0) + 1;
	if (row) await db.prepare(`UPDATE rfq_number_seq SET last_seq = ? WHERE company_id = ? AND year_month = ?`).bind(next, companyId, key).run();
	else await db.prepare(`INSERT INTO rfq_number_seq (company_id, year_month, last_seq) VALUES (?, ?, ?)`).bind(companyId, key, next).run();
	return `RFQ-${year}-${month}-${String(next).padStart(4, "0")}`;
}
/**
* Check if all department reviews are complete for an RFQ.
* Dynamic — queries rfq_department_tasks table, not a hardcoded list.
*/
async function areParallelReviewsComplete(db, rfqId) {
	const { results } = await db.prepare(`SELECT dt.status, d.department_name FROM rfq_department_tasks dt JOIN departments d ON dt.department_id = d.id WHERE dt.rfq_id = ?`).bind(rfqId).all();
	if (!results || results.length === 0) return {
		complete: false,
		pending: ["No reviews initialized"]
	};
	const pending = results.filter((r) => r.status !== "completed").map((r) => r.department_name);
	return {
		complete: pending.length === 0,
		pending
	};
}
var OWNER_MAP = Object.fromEntries(PIPELINE_STAGES.map((s) => [s, WORKFLOW_MATRIX[s]?.ownerLabel ?? "Unknown"]));
/**
* Advance RFQ workflow status with full side effects:
* - Validates transition is legal
* - For parallel_review: validates all dept tasks are complete before allowing consolidation
* - For reviewing → parallel_review: initializes department tasks
* - Logs activity and audit trail
* - Creates notifications
*/
async function advanceWorkflow(db, rfqId, fromStatus, toStatus, userId, companyId) {
	if (await useDynamicWorkflow(db, companyId)) return advanceWorkflowDynamic(db, rfqId, fromStatus, toStatus, userId, companyId);
	if (!canTransition(fromStatus, toStatus)) return {
		success: false,
		error: "Invalid status transition."
	};
	if (fromStatus === "parallel_review" && toStatus === "consolidation") {
		const { complete, pending } = await areParallelReviewsComplete(db, rfqId);
		if (!complete) return {
			success: false,
			error: `Cannot advance: pending reviews from ${pending.join(", ")}`
		};
	}
	const ts = (/* @__PURE__ */ new Date()).toISOString().replace("T", " ").slice(0, 19);
	const stmts = [db.prepare("UPDATE rfqs SET status = ?, updated_at = ? WHERE id = ? AND company_id = ?").bind(toStatus, ts, rfqId, companyId), db.prepare("INSERT INTO activity (id, user_id, type, entity_type, entity_id, description, metadata) VALUES (?, ?, 'status_changed', 'rfq', ?, ?, ?)").bind(crypto.randomUUID(), userId, rfqId, `Workflow: ${STAGE_LABELS[fromStatus] || fromStatus} → ${STAGE_LABELS[toStatus] || toStatus}`, JSON.stringify({
		from: fromStatus,
		to: toStatus,
		owner: OWNER_MAP[toStatus] || "Unknown"
	}))];
	const statusHistoryStmt = db.prepare("INSERT INTO rfq_status_history (id, company_id, rfq_id, old_status, new_status, changed_by, change_reason, changed_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)").bind(crypto.randomUUID(), companyId, rfqId, fromStatus, toStatus, userId, `Workflow advanced: ${fromStatus} → ${toStatus}`, ts);
	if (toStatus === "parallel_review") {
		const existing = await db.prepare("SELECT COUNT(*) as cnt FROM rfq_department_tasks WHERE rfq_id = ? AND company_id = ?").bind(rfqId, companyId).first();
		if (!existing || existing.cnt === 0) {
			const rfqRow = await db.prepare("SELECT project_id, rfq_number, customer_id FROM rfqs WHERE id = ? AND company_id = ?").bind(rfqId, companyId).first();
			const projectId = rfqRow?.project_id || null;
			const rfqNumber = rfqRow?.rfq_number || rfqId;
			const targetRows = (await db.prepare(`SELECT t.department_id, t.target_date, d.department_name, d.department_code
         FROM rfq_department_targets t
         JOIN departments d ON t.department_id = d.id
         WHERE t.rfq_id = ? AND t.company_id = ?
           AND EXISTS (
             SELECT 1 FROM workflow_template_steps wts
             JOIN workflow_templates wt ON wts.template_id = wt.id
             WHERE wt.company_id = ? AND wt.is_active = 1 AND wts.is_parallel = 1
               AND (wts.department_id = d.id OR LOWER(wts.department_name) = LOWER(d.department_name))
           )`).bind(rfqId, companyId, companyId).all()).results || [];
			if (targetRows.length === 0) return {
				success: false,
				error: "Cannot start Department Review: select at least one department (with a target date) before sending for review."
			};
			const { results: handoffDocs } = await db.prepare(`SELECT department_id, COUNT(*) as doc_count FROM documents
         WHERE rfq_id = ? AND company_id = ? AND source_type = 'department_handoff'
         GROUP BY department_id`).bind(rfqId, companyId).all();
			const docCountByDept = {};
			for (const row of handoffDocs || []) docCountByDept[row.department_id] = row.doc_count;
			const { results: deptCodeLookup } = await db.prepare(`SELECT id, department_code FROM departments WHERE company_id = ?`).bind(companyId).all();
			const deptIdToCode = {};
			for (const d of deptCodeLookup || []) deptIdToCode[d.id] = d.department_code;
			const deptsWithoutDocs = targetRows.filter((t) => !docCountByDept[t.department_id] || docCountByDept[t.department_id] < 1);
			if (deptsWithoutDocs.length > 0) return {
				success: false,
				error: `Please upload at least one document for every assigned department before submitting this RFQ for parallel review. Missing documents for: ${deptsWithoutDocs.map((t) => t.department_name).join(", ")}`
			};
			const unassigned = [];
			const reviewStmts = [];
			const emailStmts = [];
			for (const t of targetRows) {
				let assigneeId = null;
				let resolutionMethod = "none";
				if (projectId) {
					const ptm = await db.prepare(`SELECT ptm.primary_owner_id, ptm.backup_owner_id,
                    u1.email as primary_email, u1.name as primary_name,
                    u2.email as backup_email, u2.name as backup_name
             FROM project_team_mappings ptm
             LEFT JOIN users u1 ON ptm.primary_owner_id = u1.id
             LEFT JOIN users u2 ON ptm.backup_owner_id = u2.id
             WHERE ptm.project_id = ? AND ptm.department_id = ? AND ptm.company_id = ?`).bind(projectId, t.department_id, companyId).first();
					if (ptm) {
						if (ptm.primary_email ? await db.prepare("SELECT id FROM users WHERE id = ? AND (status IS NULL OR status = 'active')").bind(ptm.primary_owner_id).first() : null) {
							assigneeId = ptm.primary_owner_id;
							resolutionMethod = "ptm_primary";
						} else if (ptm.backup_owner_id) {
							if (await db.prepare("SELECT id FROM users WHERE id = ? AND (status IS NULL OR status = 'active')").bind(ptm.backup_owner_id).first()) {
								assigneeId = ptm.backup_owner_id;
								resolutionMethod = "ptm_backup";
							}
						}
					}
				}
				if (!assigneeId) {
					const targetAssignee = await db.prepare("SELECT assigned_to FROM rfq_department_targets WHERE rfq_id = ? AND company_id = ? AND department_id = ? AND assigned_to IS NOT NULL").bind(rfqId, companyId, t.department_id).first();
					if (targetAssignee?.assigned_to) {
						if (await db.prepare("SELECT id FROM users WHERE id = ? AND (status IS NULL OR status = 'active')").bind(targetAssignee.assigned_to).first()) {
							assigneeId = targetAssignee.assigned_to;
							resolutionMethod = "target_assigned_to";
						}
					}
				}
				if (!assigneeId) {
					const deptInfo = await db.prepare("SELECT department_code, department_name FROM departments WHERE id = ? AND company_id = ?").bind(t.department_id, companyId).first();
					if (deptInfo) {
						const targetAccessType = resolveCanonicalAccessType(deptInfo.department_name);
						const fallback = await db.prepare("SELECT id FROM users WHERE access_type = ? AND company_id = ? AND (status IS NULL OR status = 'active') ORDER BY created_at LIMIT 1").bind(targetAccessType, companyId).first();
						if (fallback) {
							assigneeId = fallback.id;
							resolutionMethod = "access_type_fallback";
						}
						if (!assigneeId) {
							const fallback2 = await db.prepare("SELECT id FROM users WHERE (department = ? OR department = ?) AND company_id = ? AND (status IS NULL OR status = 'active') ORDER BY created_at LIMIT 1").bind(deptInfo.department_code, t.department_name, companyId).first();
							if (fallback2) {
								assigneeId = fallback2.id;
								resolutionMethod = "dept_code_fallback";
							}
						}
					}
				}
				if (!assigneeId) {
					console.warn("[advanceWorkflow] No owner found for department", JSON.stringify({
						rfqId,
						companyId,
						department: t.department_name,
						departmentId: t.department_id,
						projectId,
						hasProject: !!projectId,
						resolution: "FAILED — no PTM, no target assignee, no access_type match, no dept_code match"
					}));
					unassigned.push(t.department_name);
					continue;
				}
				console.info("[advanceWorkflow] Owner resolved", JSON.stringify({
					rfqId,
					department: t.department_name,
					assigneeId,
					method: resolutionMethod
				}));
				const assigneeInfo = await db.prepare("SELECT email, name FROM users WHERE id = ?").bind(assigneeId).first();
				const taskId = crypto.randomUUID();
				reviewStmts.push(db.prepare("INSERT INTO rfq_department_tasks (id, company_id, rfq_id, department_id, assigned_to, assigned_by, assigned_date, target_date, status, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'assigned', ?, ?)").bind(taskId, companyId, rfqId, t.department_id, assigneeId, userId, ts, t.target_date, ts, ts));
				reviewStmts.push(db.prepare("UPDATE rfq_department_targets SET assigned_to = ?, status = 'assigned' WHERE rfq_id = ? AND company_id = ? AND department_id = ?").bind(assigneeId, rfqId, companyId, t.department_id));
				reviewStmts.push(db.prepare("INSERT INTO notifications (id, user_id, rfq_id, type, title, message, link, is_read, created_at) VALUES (?, ?, ?, 'task_assigned', ?, ?, ?, 0, ?)").bind(crypto.randomUUID(), assigneeId, rfqId, `Review Task Assigned: ${t.department_name}`, `You have been assigned a department review task for ${rfqNumber}.`, `/workspace/rfqs/${rfqId}/`, ts));
				if (assigneeInfo?.email) {
					const subject = `[MfgCal] Review Task Assigned: ${t.department_name} — ${rfqNumber}`;
					const html = `<p>Hi ${assigneeInfo.name || "Team"},</p><p>You have been assigned the <strong>${t.department_name}</strong> review for <strong>${rfqNumber}</strong>.</p><p>Target date: <strong>${t.target_date}</strong></p><p><a href="https://mfgcal.com/workspace/rfqs/${rfqId}">Open RFQ →</a></p><p>— MfgCal Workflow</p>`;
					emailStmts.push(db.prepare("INSERT INTO email_queue (id, company_id, rfq_id, recipient_email, email_type, subject, status, created_at, body_html) VALUES (?, ?, ?, ?, 'task_assigned', ?, 'pending', ?, ?)").bind(crypto.randomUUID(), companyId, rfqId, assigneeInfo.email, subject, ts, html));
				}
			}
			if (unassigned.length > 0) return {
				success: false,
				error: `No active owner found for: ${unassigned.join(", ")}. Configure Project Team Mapping for these departments before starting Department Review.`
			};
			console.info("[advanceWorkflow] Department tasks created", JSON.stringify({
				rfqId,
				companyId,
				rfqNumber,
				departmentsCount: targetRows.length,
				departments: targetRows.map((t) => t.department_name),
				tasksCreated: reviewStmts.length / 3
			}));
			stmts.push(...reviewStmts, ...emailStmts);
		}
	}
	const seqDeptCode = {
		reviewing: "PD",
		consolidation: "PD",
		costing: "PRICING",
		management_review: "MGMT",
		quote_ready: "PRICING",
		quote_sent: "BD"
	}[toStatus];
	if (seqDeptCode) {
		const ownerLabel = OWNER_MAP[toStatus] || "Unknown";
		let seqProjectId = null;
		let seqRfqNumber = rfqId;
		try {
			const rfqInfo = await db.prepare("SELECT project_id, rfq_number FROM rfqs WHERE id = ? AND company_id = ?").bind(rfqId, companyId).first();
			if (rfqInfo) {
				seqProjectId = rfqInfo.project_id;
				seqRfqNumber = rfqInfo.rfq_number || rfqId;
			}
		} catch {}
		let seqOwnerId = null;
		let seqOwnerEmail = null;
		let seqOwnerName = null;
		if (seqProjectId) try {
			const dept = await db.prepare("SELECT id FROM departments WHERE company_id = ? AND department_code = ? AND is_active = 1").bind(companyId, seqDeptCode).first();
			if (dept) {
				const ptm = await db.prepare("SELECT primary_owner_id, backup_owner_id FROM project_team_mappings WHERE project_id = ? AND department_id = ? AND company_id = ?").bind(seqProjectId, dept.id, companyId).first();
				if (ptm) {
					const primary = await db.prepare("SELECT id, email, name FROM users WHERE id = ? AND (status IS NULL OR status = 'active')").bind(ptm.primary_owner_id).first();
					if (primary) {
						seqOwnerId = primary.id;
						seqOwnerEmail = primary.email;
						seqOwnerName = primary.name;
					} else if (ptm.backup_owner_id) {
						const backup = await db.prepare("SELECT id, email, name FROM users WHERE id = ? AND (status IS NULL OR status = 'active')").bind(ptm.backup_owner_id).first();
						if (backup) {
							seqOwnerId = backup.id;
							seqOwnerEmail = backup.email;
							seqOwnerName = backup.name;
						}
					}
				}
			}
		} catch {}
		if (!seqOwnerId) try {
			const deptName = ownerLabel;
			const fallback = await db.prepare("SELECT id, email, name FROM users WHERE company_id = ? AND (status IS NULL OR status = 'active') AND (department LIKE ? OR access_type = ?) ORDER BY created_at LIMIT 1").bind(companyId, `%${deptName}%`, seqDeptCode.toLowerCase()).first();
			if (fallback) {
				seqOwnerId = fallback.id;
				seqOwnerEmail = fallback.email;
				seqOwnerName = fallback.name;
			}
		} catch {}
		const notifyUserId = seqOwnerId || userId;
		stmts.push(db.prepare("INSERT INTO notifications (id, user_id, rfq_id, type, title, message, link, is_read, created_at) VALUES (?, ?, ?, 'rfq_assigned', ?, ?, ?, 0, ?)").bind(crypto.randomUUID(), notifyUserId, rfqId, `RFQ Assigned to ${ownerLabel}`, `${seqRfqNumber} — Workflow advanced to ${ownerLabel}. Action required.`, `/workspace/rfqs/${rfqId}/`, ts));
		if (seqOwnerEmail) {
			const subject = `[MfgCal] RFQ ${seqRfqNumber} — Action Required: ${ownerLabel}`;
			const html = `<p>Hi ${seqOwnerName || "Team"},</p><p>RFQ <strong>${seqRfqNumber}</strong> has advanced to <strong>${ownerLabel}</strong> and requires your action.</p><p><a href="https://mfgcal.com/workspace/rfqs/${rfqId}">Open RFQ →</a></p><p>— MfgCal Workflow</p>`;
			stmts.push(db.prepare("INSERT INTO email_queue (id, company_id, rfq_id, recipient_email, email_type, subject, status, created_at, body_html) VALUES (?, ?, ?, ?, 'rfq_assigned', ?, 'pending', ?, ?)").bind(crypto.randomUUID(), companyId, rfqId, seqOwnerEmail, subject, ts, html));
		}
	}
	try {
		await db.batch(stmts);
	} catch (e) {
		console.error("[advanceWorkflow] DB batch failed", JSON.stringify({
			rfqId,
			companyId,
			userId,
			fromStatus,
			toStatus,
			owner: OWNER_MAP[toStatus] || "Unknown",
			error: e?.message || String(e),
			cause: e?.cause?.message || void 0
		}));
		return {
			success: false,
			error: "Failed to advance workflow. Please try again or contact support."
		};
	}
	try {
		await statusHistoryStmt.run();
	} catch (_) {}
	return { success: true };
}
/**
* Template-driven workflow advancement.
* Executes entirely from workflow_template_steps — no hardcoded stage names.
*
* This function translates the legacy `fromStatus`/`toStatus` API into
* engine-driven step transitions. When the RFQ has no workflow_instance yet
* (i.e., it's a new RFQ entering the engine for the first time), one is created.
*
* Parallel handling:
* - When entering a parallel group, the engine stays at that group's sequence
*   and individual department_tasks track per-department completion.
* - When all parallel tasks complete, the engine advances past the group.
*
* Terminal states (won/lost/cancelled) bypass step progression entirely.
*/
async function advanceWorkflowDynamic(db, rfqId, fromStatus, toStatus, userId, companyId) {
	const ts = (/* @__PURE__ */ new Date()).toISOString().replace("T", " ").slice(0, 19);
	if ([
		"won",
		"lost",
		"cancelled"
	].includes(toStatus)) {
		try {
			await setTerminalState(db, rfqId, companyId, toStatus);
			await db.prepare("INSERT INTO activity (id, user_id, type, entity_type, entity_id, description, metadata) VALUES (?, ?, 'status_changed', 'rfq', ?, ?, ?)").bind(crypto.randomUUID(), userId, rfqId, `Workflow outcome: ${toStatus}`, JSON.stringify({
				from: fromStatus,
				to: toStatus
			})).run();
			try {
				await db.prepare("INSERT INTO rfq_status_history (id, company_id, rfq_id, old_status, new_status, changed_by, change_reason, changed_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)").bind(crypto.randomUUID(), companyId, rfqId, fromStatus, toStatus, userId, `Outcome: ${toStatus}`, ts).run();
			} catch (_) {}
		} catch (e) {
			return {
				success: false,
				error: e?.message || "Failed to set terminal state."
			};
		}
		return { success: true };
	}
	let state = await getWorkflowState(db, rfqId, companyId);
	if (!state) try {
		await initializeWorkflow(db, rfqId, companyId);
		state = await getWorkflowState(db, rfqId, companyId);
	} catch (e) {
		return {
			success: false,
			error: `Failed to initialize workflow: ${e?.message}`
		};
	}
	if (!state) return {
		success: false,
		error: "Failed to load workflow state."
	};
	const { instance, allSteps, currentStep } = state;
	if (state.isTerminal) return {
		success: false,
		error: "Workflow is already in a terminal state."
	};
	let targetStep;
	if (toStatus === "__advance_next__" || toStatus === "") {
		const nextSteps = resolveNextSteps(allSteps, instance.current_sequence);
		if (nextSteps.length === 0) {
			try {
				await setTerminalState(db, rfqId, companyId, "completed");
				await logTransition(db, companyId, rfqId, userId, fromStatus, "completed", ts);
			} catch (e) {
				return {
					success: false,
					error: e?.message || "Failed to complete workflow."
				};
			}
			return { success: true };
		}
		targetStep = nextSteps[0];
	} else if (toStatus === "__go_back_one__") {
		const prevStep = resolvePreviousStep(allSteps, instance.current_sequence);
		if (!prevStep) return {
			success: false,
			error: "Cannot go back: already at the first step."
		};
		targetStep = prevStep;
	} else if (toStatus === "__go_back_two__") {
		const prevStep = resolvePreviousStep(allSteps, instance.current_sequence);
		if (!prevStep) return {
			success: false,
			error: "Cannot go back: already at the first step."
		};
		targetStep = resolvePreviousStep(allSteps, prevStep.sequence) || prevStep;
	} else if (toStatus === "completed") {
		try {
			await setTerminalState(db, rfqId, companyId, "completed");
			await logTransition(db, companyId, rfqId, userId, fromStatus, "completed", ts);
		} catch (e) {
			return {
				success: false,
				error: e?.message || "Failed to complete workflow."
			};
		}
		return { success: true };
	} else {
		targetStep = allSteps.find((s) => s.id === toStatus);
		if (!targetStep) {
			const normalizedTarget = toStatus.toLowerCase().replace(/[-\s]+/g, "_");
			targetStep = allSteps.find((s) => s.department_name.toLowerCase().replace(/\s+/g, "_") === normalizedTarget);
			if (targetStep && targetStep.sequence <= instance.current_sequence) {
				const nextSteps = resolveNextSteps(allSteps, instance.current_sequence);
				targetStep = nextSteps.length > 0 ? nextSteps[0] : void 0;
			}
		}
		if (!targetStep) {
			const nextSteps = resolveNextSteps(allSteps, instance.current_sequence);
			if (nextSteps.length === 0) {
				try {
					await setTerminalState(db, rfqId, companyId, "completed");
					await logTransition(db, companyId, rfqId, userId, fromStatus, "completed", ts);
				} catch (e) {
					return {
						success: false,
						error: e?.message || "Failed to complete workflow."
					};
				}
				return { success: true };
			}
			targetStep = nextSteps[0];
		}
	}
	if (!targetStep) return {
		success: false,
		error: "Could not determine next workflow step."
	};
	const isExplicitBackward = toStatus === "__go_back_one__" || toStatus === "__go_back_two__";
	if (targetStep.sequence < instance.current_sequence && !isExplicitBackward) return {
		success: false,
		error: "Cannot move backward in workflow. Use a revision workflow if needed."
	};
	if (currentStep?.is_parallel === 1 && currentStep.parallel_group !== null && targetStep.sequence > currentStep.sequence) {
		if (!await isParallelGroupComplete(db, rfqId, companyId, currentStep.parallel_group)) {
			const { complete, pending } = await areParallelReviewsComplete(db, rfqId);
			if (!complete) return {
				success: false,
				error: `Cannot advance: pending reviews from ${pending.join(", ")}`
			};
		}
	}
	if (targetStep.is_parallel === 1 && targetStep.parallel_group !== null) {
		const groupSteps = allSteps.filter((s) => s.parallel_group === targetStep.parallel_group);
		const existing = await db.prepare("SELECT COUNT(*) as cnt FROM rfq_department_tasks WHERE rfq_id = ? AND company_id = ?").bind(rfqId, companyId).first();
		if (!existing || existing.cnt === 0) {
			const createResult = await createDynamicDepartmentTasks(db, rfqId, companyId, userId, groupSteps, ts);
			if (!createResult.success) return {
				success: false,
				error: createResult.error
			};
		}
	}
	const stmts = [];
	stmts.push(db.prepare("UPDATE workflow_instances SET current_step_id = ?, current_sequence = ?, updated_at = ? WHERE id = ?").bind(targetStep.id, targetStep.sequence, ts, instance.id));
	const isEnteringParallel = targetStep.is_parallel === 1 && targetStep.parallel_group !== null;
	const stepStatusCode = isEnteringParallel ? "parallel_review" : targetStep.department_name.toLowerCase().replace(/\s+/g, "_");
	stmts.push(db.prepare("UPDATE rfqs SET status = ?, updated_at = ? WHERE id = ? AND company_id = ?").bind(stepStatusCode, ts, rfqId, companyId));
	const fromLabel = currentStep?.department_name || fromStatus;
	const toLabel = isEnteringParallel ? "Department Review" : targetStep.department_name;
	stmts.push(db.prepare("INSERT INTO activity (id, user_id, type, entity_type, entity_id, description, metadata) VALUES (?, ?, 'status_changed', 'rfq', ?, ?, ?)").bind(crypto.randomUUID(), userId, rfqId, `Workflow: ${fromLabel} → ${toLabel}`, JSON.stringify({
		from: fromStatus,
		to: stepStatusCode,
		step_id: targetStep.id,
		department: targetStep.department_name
	})));
	const notifyStmts = await buildStepNotifications(db, rfqId, companyId, userId, targetStep, ts);
	stmts.push(...notifyStmts);
	try {
		await db.batch(stmts);
	} catch (e) {
		console.error("[advanceWorkflowDynamic] DB batch failed", JSON.stringify({
			rfqId,
			companyId,
			userId,
			from: fromStatus,
			to: stepStatusCode,
			error: e?.message || String(e)
		}));
		return {
			success: false,
			error: "Failed to advance workflow. Please try again or contact support."
		};
	}
	try {
		await db.prepare("INSERT INTO rfq_status_history (id, company_id, rfq_id, old_status, new_status, changed_by, change_reason, changed_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)").bind(crypto.randomUUID(), companyId, rfqId, fromStatus, stepStatusCode, userId, `Workflow advanced: ${fromLabel} → ${toLabel}`, ts).run();
	} catch (_) {}
	return { success: true };
}
/**
* Create department tasks for parallel steps in the dynamic engine.
* Mirrors the legacy parallel_review task creation logic but operates from
* template steps instead of hardcoded department lists.
*/
async function createDynamicDepartmentTasks(db, rfqId, companyId, userId, parallelSteps, ts) {
	const rfqRow = await db.prepare("SELECT project_id, rfq_number FROM rfqs WHERE id = ? AND company_id = ?").bind(rfqId, companyId).first();
	const projectId = rfqRow?.project_id || null;
	const rfqNumber = rfqRow?.rfq_number || rfqId;
	const stmts = [];
	const unassigned = [];
	for (const step of parallelSteps) {
		const dept = await db.prepare("SELECT id, department_code, department_name FROM departments WHERE company_id = ? AND (id = ? OR LOWER(department_name) = LOWER(?)) AND is_active = 1 LIMIT 1").bind(companyId, step.department_id, step.department_name).first();
		if (!dept) {
			unassigned.push(step.department_name);
			continue;
		}
		const targetDate = (await db.prepare("SELECT target_date FROM rfq_department_targets WHERE rfq_id = ? AND company_id = ? AND department_id = ?").bind(rfqId, companyId, dept.id).first())?.target_date || new Date(Date.now() + step.duration_days * 864e5).toISOString().slice(0, 10);
		let assigneeId = null;
		if (projectId) {
			const ptm = await db.prepare("SELECT primary_owner_id, backup_owner_id FROM project_team_mappings WHERE project_id = ? AND department_id = ? AND company_id = ?").bind(projectId, dept.id, companyId).first();
			if (ptm) {
				const primary = await db.prepare("SELECT id FROM users WHERE id = ? AND (status IS NULL OR status = 'active')").bind(ptm.primary_owner_id).first();
				if (primary) assigneeId = primary.id;
				else if (ptm.backup_owner_id) {
					const backup = await db.prepare("SELECT id FROM users WHERE id = ? AND (status IS NULL OR status = 'active')").bind(ptm.backup_owner_id).first();
					if (backup) assigneeId = backup.id;
				}
			}
		}
		if (!assigneeId) {
			const targetAssignee = await db.prepare("SELECT assigned_to FROM rfq_department_targets WHERE rfq_id = ? AND company_id = ? AND department_id = ? AND assigned_to IS NOT NULL").bind(rfqId, companyId, dept.id).first();
			if (targetAssignee?.assigned_to) {
				const active = await db.prepare("SELECT id FROM users WHERE id = ? AND (status IS NULL OR status = 'active')").bind(targetAssignee.assigned_to).first();
				if (active) assigneeId = active.id;
			}
		}
		if (!assigneeId) {
			const accessType = resolveCanonicalAccessType(step.department_name);
			const fallback = await db.prepare("SELECT id FROM users WHERE access_type = ? AND company_id = ? AND (status IS NULL OR status = 'active') ORDER BY created_at LIMIT 1").bind(accessType, companyId).first();
			if (fallback) assigneeId = fallback.id;
		}
		if (!assigneeId) {
			unassigned.push(step.department_name);
			continue;
		}
		const taskId = crypto.randomUUID();
		stmts.push(db.prepare("INSERT INTO rfq_department_tasks (id, company_id, rfq_id, department_id, assigned_to, assigned_by, assigned_date, target_date, status, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'assigned', ?, ?)").bind(taskId, companyId, rfqId, dept.id, assigneeId, userId, ts, targetDate, ts, ts));
		const assigneeInfo = await db.prepare("SELECT email, name FROM users WHERE id = ?").bind(assigneeId).first();
		if (assigneeInfo) {
			stmts.push(db.prepare("INSERT INTO notifications (id, user_id, rfq_id, type, title, message, link, is_read, created_at) VALUES (?, ?, ?, 'task_assigned', ?, ?, ?, 0, ?)").bind(crypto.randomUUID(), assigneeId, rfqId, `Review Task: ${dept.department_name}`, `You have been assigned a review task for ${rfqNumber}.`, `/workspace/rfqs/${rfqId}/`, ts));
			if (assigneeInfo.email) {
				const subject = `[MfgCal] Review Task: ${dept.department_name} — ${rfqNumber}`;
				const html = `<p>Hi ${assigneeInfo.name || "Team"},</p><p>You have been assigned the <strong>${dept.department_name}</strong> review for <strong>${rfqNumber}</strong>. Target: <strong>${targetDate}</strong></p><p><a href="https://mfgcal.com/workspace/rfqs/${rfqId}">Open RFQ →</a></p>`;
				stmts.push(db.prepare("INSERT INTO email_queue (id, company_id, rfq_id, recipient_email, email_type, subject, status, created_at, body_html) VALUES (?, ?, ?, ?, 'task_assigned', ?, 'pending', ?, ?)").bind(crypto.randomUUID(), companyId, rfqId, assigneeInfo.email, subject, ts, html));
			}
		}
	}
	if (unassigned.length > 0) return {
		success: false,
		error: `No active owner found for: ${unassigned.join(", ")}. Configure Project Team Mapping for these departments.`
	};
	if (stmts.length > 0) try {
		await db.batch(stmts);
	} catch (e) {
		return {
			success: false,
			error: `Failed to create department tasks: ${e?.message}`
		};
	}
	return { success: true };
}
/**
* Build notification statements for the next step owner.
*/
async function buildStepNotifications(db, rfqId, companyId, userId, targetStep, ts) {
	const stmts = [];
	if (targetStep.is_parallel === 1) return stmts;
	const accessType = resolveCanonicalAccessType(targetStep.department_name);
	const rfqInfo = await db.prepare("SELECT project_id, rfq_number FROM rfqs WHERE id = ? AND company_id = ?").bind(rfqId, companyId).first();
	const rfqNumber = rfqInfo?.rfq_number || rfqId;
	const projectId = rfqInfo?.project_id || null;
	let ownerId = null;
	let ownerEmail = null;
	let ownerName = null;
	if (projectId) try {
		const dept = await db.prepare("SELECT id FROM departments WHERE company_id = ? AND (LOWER(department_name) = LOWER(?) OR id = ?) AND is_active = 1 LIMIT 1").bind(companyId, targetStep.department_name, targetStep.department_id).first();
		if (dept) {
			const ptm = await db.prepare("SELECT primary_owner_id FROM project_team_mappings WHERE project_id = ? AND department_id = ? AND company_id = ?").bind(projectId, dept.id, companyId).first();
			if (ptm) {
				const user = await db.prepare("SELECT id, email, name FROM users WHERE id = ? AND (status IS NULL OR status = 'active')").bind(ptm.primary_owner_id).first();
				if (user) {
					ownerId = user.id;
					ownerEmail = user.email;
					ownerName = user.name;
				}
			}
		}
	} catch {}
	if (!ownerId) try {
		const user = await db.prepare("SELECT id, email, name FROM users WHERE access_type = ? AND company_id = ? AND (status IS NULL OR status = 'active') ORDER BY created_at LIMIT 1").bind(accessType, companyId).first();
		if (user) {
			ownerId = user.id;
			ownerEmail = user.email;
			ownerName = user.name;
		}
	} catch {}
	if (ownerId) {
		stmts.push(db.prepare("INSERT INTO notifications (id, user_id, rfq_id, type, title, message, link, is_read, created_at) VALUES (?, ?, ?, 'rfq_assigned', ?, ?, ?, 0, ?)").bind(crypto.randomUUID(), ownerId, rfqId, `RFQ Assigned: ${targetStep.department_name}`, `${rfqNumber} — Action required at ${targetStep.department_name}.`, `/workspace/rfqs/${rfqId}/`, ts));
		if (ownerEmail) {
			const subject = `[MfgCal] RFQ ${rfqNumber} — Action Required: ${targetStep.department_name}`;
			const html = `<p>Hi ${ownerName || "Team"},</p><p>RFQ <strong>${rfqNumber}</strong> has advanced to <strong>${targetStep.department_name}</strong> and requires your action.</p><p><a href="https://mfgcal.com/workspace/rfqs/${rfqId}">Open RFQ →</a></p>`;
			stmts.push(db.prepare("INSERT INTO email_queue (id, company_id, rfq_id, recipient_email, email_type, subject, status, created_at, body_html) VALUES (?, ?, ?, ?, 'rfq_assigned', ?, 'pending', ?, ?)").bind(crypto.randomUUID(), companyId, rfqId, ownerEmail, subject, ts, html));
		}
	}
	return stmts;
}
/**
* Helper: log a transition to activity + rfq_status_history.
*/
async function logTransition(db, companyId, rfqId, userId, from, to, ts) {
	try {
		await db.batch([db.prepare("INSERT INTO activity (id, user_id, type, entity_type, entity_id, description, metadata) VALUES (?, ?, 'status_changed', 'rfq', ?, ?, ?)").bind(crypto.randomUUID(), userId, rfqId, `Workflow: ${from} → ${to}`, JSON.stringify({
			from,
			to
		})), db.prepare("INSERT INTO rfq_status_history (id, company_id, rfq_id, old_status, new_status, changed_by, change_reason, changed_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)").bind(crypto.randomUUID(), companyId, rfqId, from, to, userId, `Workflow: ${from} → ${to}`, ts)]);
	} catch (_) {}
}
/**
* Auto-advance RFQ from parallel_review → consolidation when all dept tasks are complete.
* Call this after completing a department task.
*/
async function autoAdvanceIfParallelComplete(db, rfqId, companyId, userId) {
	if (await useDynamicWorkflow(db, companyId)) {
		const state = await getWorkflowState(db, rfqId, companyId);
		if (!state || !state.currentStep || !state.isParallelActive || state.activeParallelGroup === null) return false;
		if (!await isParallelGroupComplete(db, rfqId, companyId, state.activeParallelGroup)) {
			const { complete } = await areParallelReviewsComplete(db, rfqId);
			if (!complete) return false;
		}
		resolveNextSteps(state.allSteps, state.instance.current_sequence);
		const groupSteps = state.allSteps.filter((s) => s.parallel_group === state.activeParallelGroup);
		const maxGroupSeq = Math.max(...groupSteps.map((s) => s.sequence));
		const postGroupStep = state.allSteps.find((s) => s.sequence > maxGroupSeq && s.is_parallel === 0);
		if (postGroupStep) return (await advanceWorkflow(db, rfqId, state.currentStep.department_name.toLowerCase().replace(/\s+/g, "_"), postGroupStep.department_name.toLowerCase().replace(/\s+/g, "_"), userId, companyId)).success;
		return false;
	}
	const rfq = await db.prepare("SELECT status FROM rfqs WHERE id = ? AND company_id = ?").bind(rfqId, companyId).first();
	if (!rfq || rfq.status !== "parallel_review") return false;
	const { complete } = await areParallelReviewsComplete(db, rfqId);
	if (!complete) return false;
	return (await advanceWorkflow(db, rfqId, "parallel_review", "consolidation", userId, companyId)).success;
}
//#endregion
export { canUserActOnStep as a, rfq_pipeline_exports as i, generateRfqNumber as n, getWorkflowState as o, getStageLabel as r, advanceWorkflow as t };
