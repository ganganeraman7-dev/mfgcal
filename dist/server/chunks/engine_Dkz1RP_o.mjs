globalThis.process ??= {};
globalThis.process.env ??= {};
import { n as __exportAll } from "./rolldown-runtime_Upwk45wU.mjs";
import { t as CANONICAL_ACCESS_TYPE_MAP } from "./template-service_BnaU4rYa.mjs";
import { t as getRfqWorkflowStageSteps } from "./rfq-workflow-stages_BB8YOBBm.mjs";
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
var engine_exports = /* @__PURE__ */ __exportAll({
	advanceWorkflowStep: () => advanceWorkflowStep,
	canUserActOnStep: () => canUserActOnStep,
	getStepOwner: () => getStepOwner,
	getWorkflowState: () => getWorkflowState,
	initializeWorkflow: () => initializeWorkflow,
	isParallelGroupComplete: () => isParallelGroupComplete,
	resolveNextSteps: () => resolveNextSteps,
	resolvePreviousStep: () => resolvePreviousStep,
	setTerminalState: () => setTerminalState
});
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
	const projection = await getRfqWorkflowStageSteps(db, companyId, rfqId);
	if (projection && projection.steps.length > 0) {
		const snapSteps = projection.steps;
		const mappedCurrentId = projection.mapCurrentStepId(instance.current_step_id, instance.current_sequence);
		const currentStepSnap = mappedCurrentId ? snapSteps.find((s) => s.id === mappedCurrentId) || null : null;
		return {
			instance,
			currentStep: currentStepSnap,
			allSteps: snapSteps,
			isTerminal: TERMINAL_STATES.includes(instance.status),
			isParallelActive: currentStepSnap?.is_parallel === 1,
			activeParallelGroup: currentStepSnap?.parallel_group ?? null
		};
	}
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
* Advances the workflow to the next step (or completes it if at the end).
* Handles both sequential and parallel group transitions.
*
* @param db - D1 database binding
* @param rfqId - The RFQ to advance
* @param companyId - The company owning this RFQ
* @param userId - The user performing the action (for audit)
* @param targetStepId - Optional explicit target step; if omitted, uses natural next step
* @returns TransitionResult indicating success/failure and new state
*/
async function advanceWorkflowStep(db, rfqId, companyId, userId, targetStepId) {
	const state = await getWorkflowState(db, rfqId, companyId);
	if (!state) return {
		success: false,
		previousStepId: null,
		newStepId: null,
		newSequence: null,
		isTerminal: false,
		error: "No workflow instance found"
	};
	if (state.isTerminal) return {
		success: false,
		previousStepId: state.instance.current_step_id,
		newStepId: null,
		newSequence: null,
		isTerminal: true,
		error: "Workflow is already in a terminal state"
	};
	const { instance, allSteps, currentStep } = state;
	const previousStepId = instance.current_step_id;
	if (currentStep?.is_parallel === 1 && currentStep.parallel_group !== null) {
		if (!await isParallelGroupComplete(db, rfqId, companyId, currentStep.parallel_group)) return {
			success: false,
			previousStepId,
			newStepId: null,
			newSequence: null,
			isTerminal: false,
			error: "Not all parallel tasks in the group are complete"
		};
	}
	let newStep = null;
	if (targetStepId) {
		newStep = allSteps.find((s) => s.id === targetStepId) || null;
		if (!newStep) return {
			success: false,
			previousStepId,
			newStepId: null,
			newSequence: null,
			isTerminal: false,
			error: `Target step ${targetStepId} not found in template`
		};
	} else {
		const nextSteps = resolveNextSteps(allSteps, instance.current_sequence);
		newStep = nextSteps.length > 0 ? nextSteps[0] : null;
	}
	const now = (/* @__PURE__ */ new Date()).toISOString();
	if (!newStep) {
		await db.prepare(`UPDATE workflow_instances SET status = 'completed', current_step_id = NULL, completed_at = ? WHERE id = ?`).bind(now, instance.id).run();
		await db.prepare(`UPDATE rfqs SET status = 'completed' WHERE id = ? AND company_id = ?`).bind(rfqId, companyId).run();
		return {
			success: true,
			previousStepId,
			newStepId: null,
			newSequence: null,
			isTerminal: true
		};
	}
	await db.prepare(`UPDATE workflow_instances SET current_step_id = ?, current_sequence = ? WHERE id = ?`).bind(newStep.id, newStep.sequence, instance.id).run();
	await db.prepare(`UPDATE rfqs SET status = ? WHERE id = ? AND company_id = ?`).bind(newStep.id, rfqId, companyId).run();
	return {
		success: true,
		previousStepId,
		newStepId: newStep.id,
		newSequence: newStep.sequence,
		isTerminal: false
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
* 
* SECURITY: Admin does NOT have unconditional access. Admin can only act if:
* - They are explicitly assigned to the RFQ, OR
* - They are assigned to a pending task for this RFQ
* 
* BD can only act on steps owned by BD (intake/submission).
* All other users must match the step's department access type exactly.
*
* @param db - D1 database binding
* @param rfqId - The RFQ to check
* @param companyId - The company owning this RFQ
* @param userAccessType - The user's access type
* @param userId - The user's ID (needed for admin assignment checks)
* @returns True if the user can act on the current step
*/
async function canUserActOnStep(db, rfqId, companyId, userAccessType, userId) {
	const owner = await getStepOwner(db, rfqId, companyId);
	if (!owner) return false;
	if (userAccessType === "admin") {
		if (!userId) return false;
		const rfq = await db.prepare("SELECT assigned_to, rfq_owner_id FROM rfqs WHERE id = ? AND company_id = ?").bind(rfqId, companyId).first();
		if (rfq && (rfq.assigned_to === userId || rfq.rfq_owner_id === userId)) return true;
		return !!await db.prepare(`SELECT 1 FROM rfq_department_tasks WHERE rfq_id = ? AND company_id = ? AND assigned_to = ? AND status != 'completed' LIMIT 1`).bind(rfqId, companyId, userId).first();
	}
	if (userAccessType === "business_development") return owner.accessType === "business_development";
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
	await db.prepare(`UPDATE workflow_instances SET status = ?, completed_at = ?, current_step_id = NULL WHERE rfq_id = ? AND company_id = ? AND status = 'active'`).bind(terminalState, now, rfqId, companyId).run();
	await db.prepare(`UPDATE rfqs SET status = ? WHERE id = ? AND company_id = ?`).bind(terminalState, rfqId, companyId).run();
}
//#endregion
export { isParallelGroupComplete as a, setTerminalState as c, initializeWorkflow as i, engine_exports as n, resolveNextSteps as o, getWorkflowState as r, resolvePreviousStep as s, canUserActOnStep as t };
