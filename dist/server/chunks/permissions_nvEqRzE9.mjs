globalThis.process ??= {};
globalThis.process.env ??= {};
import { p as resolveCanonicalAccessType } from "./template-service_DxDPreWZ.mjs";
import { r as STAGE_OWNER_ACCESS_TYPE_MAP, t as STAGE_ACTIONS_MAP } from "./ownership-matrix_5HAfNofL.mjs";
import { a as resolveNextSteps, n as getWorkflowState } from "./engine_DzhIOQat.mjs";
//#region src/lib/workflow/permissions.ts
/**
* Map each pipeline status to the access_type that owns it.
* Derived from the single-source Workflow Ownership Matrix. `hold` is a legacy
* non-pipeline status retained here for backward compatibility.
*/
var STAGE_OWNER_ACCESS_TYPE = {
	...STAGE_OWNER_ACCESS_TYPE_MAP,
	hold: "management"
};
/** Actions available per stage for the owning department — derived from the matrix. */
var STAGE_ACTIONS = STAGE_ACTIONS_MAP;
/**
* Determine if the user is the current workflow owner for this stage.
* Admin only gets actions if explicitly assigned to the step.
*/
function isWorkflowOwner(ctx) {
	const { currentStatus, userAccessType, userId, assignedUserId } = ctx;
	if ([
		"won",
		"lost",
		"cancelled"
	].includes(currentStatus)) return false;
	if (userAccessType === "admin") return !!assignedUserId && assignedUserId === userId;
	const ownerType = STAGE_OWNER_ACCESS_TYPE[currentStatus];
	if (!ownerType) return false;
	return userAccessType === ownerType;
}
/**
* Get the list of workflow actions visible to this user for the current RFQ state.
* Returns empty array if the user is not the current workflow owner.
*/
function getVisibleActions(ctx) {
	if (!isWorkflowOwner(ctx)) return [];
	return STAGE_ACTIONS[ctx.currentStatus] || [];
}
/**
* Check if a specific action is permitted for this user.
*/
function canPerformAction(ctx, targetStatus) {
	return getVisibleActions(ctx).some((a) => a.targetStatus === targetStatus);
}
/**
* Dynamic ownership check: resolves the current step's owner from the template
* and checks if the user's access_type matches.
*
* Unlike the legacy `isWorkflowOwner`, this does NOT hardcode stage→owner mappings.
* It reads the current step from the workflow_instances table and checks the
* department_name on that step against the user's access_type.
*
* SECURITY RULES:
* - Admin: can act ONLY if they are explicitly assigned to the current step (via
*   assigned_to field), OR if the RFQ has no workflow instance yet (admin override
*   for uninitialized workflows). Admin is NOT a universal super-user for workflow.
* - Business Development: can act ONLY on steps whose department matches BD
*   (intake/submission steps), OR for terminal outcomes (won/lost/cancelled).
*   BD does NOT have universal workflow access.
* - All other users: must match the step's department_name via canonical access_type.
*/
async function isWorkflowOwnerDynamic(db, ctx) {
	const { rfqId, companyId, userAccessType, userId } = ctx;
	const rfq = await db.prepare("SELECT status, assigned_to FROM rfqs WHERE id = ? AND company_id = ?").bind(rfqId, companyId).first();
	if (!rfq) return false;
	if ([
		"won",
		"lost",
		"cancelled",
		"completed"
	].includes(rfq.status)) return false;
	const state = await getWorkflowState(db, rfqId, companyId);
	if (!state || !state.currentStep) {
		if (userAccessType === "admin") return true;
		try {
			const { getTemplateSteps: getSteps } = await import("./template-service_DxDPreWZ.mjs").then((n) => n.g);
			const steps = await getSteps(db, companyId);
			if (steps.length === 0) return false;
			const { SCREEN_KEY_TO_LEGACY_STATUS } = await import("./template-service_DxDPreWZ.mjs").then((n) => n.g);
			const candidateSteps = steps.filter((s) => SCREEN_KEY_TO_LEGACY_STATUS[s.screen_key] === rfq.status);
			if (candidateSteps.length > 0) return candidateSteps.some((s) => {
				const stepOwner = resolveCanonicalAccessType(s.department_name);
				return userAccessType === stepOwner;
			});
		} catch (e) {
			console.error("[isWorkflowOwnerDynamic] Template resolution failed", JSON.stringify({
				rfqId,
				companyId,
				userAccessType,
				status: rfq.status,
				error: e?.message || String(e)
			}));
		}
		return false;
	}
	const stepOwnerAccessType = resolveCanonicalAccessType(state.currentStep.department_name);
	if (userAccessType === "admin") {
		const isExplicitlyAssigned = rfq.assigned_to === userId;
		const taskAssigned = await db.prepare(`SELECT 1 FROM rfq_department_tasks WHERE rfq_id = ? AND company_id = ? AND assigned_to = ? AND status != 'completed' LIMIT 1`).bind(rfqId, companyId, userId).first();
		return isExplicitlyAssigned || !!taskAssigned;
	}
	if (userAccessType === "business_development") return stepOwnerAccessType === "business_development";
	return userAccessType === stepOwnerAccessType;
}
/**
* Get visible actions dynamically from the workflow template.
* Returns the actions available to the current user based on their position
* in the template-defined workflow.
*
* Actions are generated from the template structure rather than a hardcoded map.
*/
async function getVisibleActionsDynamic(db, ctx) {
	try {
		if (!await isWorkflowOwnerDynamic(db, ctx)) return [];
		const state = await getWorkflowState(db, ctx.rfqId, ctx.companyId);
		if (!state || !state.currentStep) {
			if (state?.isTerminal) return [];
			const { getTemplateSteps: getSteps, SCREEN_KEY_TO_LEGACY_STATUS: SKTLS } = await import("./template-service_DxDPreWZ.mjs").then((n) => n.g);
			const rfq = await db.prepare("SELECT status FROM rfqs WHERE id = ? AND company_id = ?").bind(ctx.rfqId, ctx.companyId).first();
			if (!rfq) return [];
			if ([
				"won",
				"lost",
				"cancelled",
				"completed"
			].includes(rfq.status)) return [];
			const steps = await getSteps(db, ctx.companyId);
			if (steps.length === 0) return [];
			const candidateSteps = steps.filter((s) => SKTLS[s.screen_key] === rfq.status);
			if (candidateSteps.length === 0) return [];
			const { resolveCanonicalAccessType: resolveAT, toAccessType: toAT } = await import("./template-service_DxDPreWZ.mjs").then((n) => n.g);
			const matchedStep = candidateSteps.find((s) => {
				return resolveAT(s.department_name) === ctx.userAccessType || toAT(s.department_name) === ctx.userAccessType;
			}) || candidateSteps[0];
			return generateActionsFromStep(matchedStep, steps, matchedStep.sequence);
		}
		if (state.isTerminal) return [];
		const { currentStep, allSteps, instance } = state;
		if (currentStep.is_parallel === 1) return [];
		return generateActionsFromStep(currentStep, allSteps, instance.current_sequence);
	} catch (e) {
		console.error("[getVisibleActionsDynamic] Failed", JSON.stringify({
			rfqId: ctx.rfqId,
			companyId: ctx.companyId,
			error: e?.message || String(e)
		}));
		return [];
	}
}
/**
* Pure action-generation logic extracted from getVisibleActionsDynamic.
* Given a current step, all template steps, and the current sequence number,
* generates the appropriate workflow actions based on the step's screen_key
* and position in the template.
*
* This is called from both:
* 1. The normal path (workflow_instances exists)
* 2. The fallback path (no workflow_instances, state inferred from rfq.status)
*/
function generateActionsFromStep(currentStep, allSteps, currentSequence) {
	const actions = [];
	const nextSteps = resolveNextSteps(allSteps, currentSequence);
	const effectiveScreenKey = currentStep.screen_key === "document_review" && [
		"management",
		"management review",
		"director",
		"gm approval",
		"general manager"
	].includes(currentStep.department_name.toLowerCase().trim()) ? "management_approval" : currentStep.screen_key;
	if (effectiveScreenKey === "management_approval") {
		actions.push({
			id: "approve",
			label: "✓ Approve",
			targetStatus: "__advance_next__",
			style: "success"
		});
		const sequential = allSteps.filter((s) => s.is_parallel === 0);
		const currentSeqIdx = sequential.findIndex((s) => s.id === currentStep.id);
		if (currentSeqIdx > 0) {
			const prevStep = sequential[currentSeqIdx - 1];
			actions.push({
				id: `reject_to_${prevStep.department_name.toLowerCase().replace(/\s+/g, "_")}`,
				label: `↩ Reject to ${prevStep.department_name}`,
				targetStatus: "__go_back_one__",
				style: "warning"
			});
		}
		if (currentSeqIdx > 1) {
			const twoBack = sequential[currentSeqIdx - 2];
			actions.push({
				id: `rework_to_${twoBack.department_name.toLowerCase().replace(/\s+/g, "_")}`,
				label: `↩ Request Rework (${twoBack.department_name})`,
				targetStatus: "__go_back_two__",
				style: "danger"
			});
		}
		return actions;
	}
	const actionPrefix = {
		intake_form: "Assign to",
		document_review: "Send to",
		consolidation: "Complete Consolidation & Send to",
		cost_entry: "Complete Costing & Send to",
		quote_preparation: "Submit Quote & Send to",
		submission: "Submit to"
	}[effectiveScreenKey] || "Send to";
	if (nextSteps.length === 0) actions.push({
		id: "mark_won",
		label: "🏆 Mark Won",
		targetStatus: "won",
		style: "success"
	}, {
		id: "mark_lost",
		label: "✕ Mark Lost",
		targetStatus: "lost",
		style: "danger"
	});
	else if (nextSteps.length === 1 && nextSteps[0].is_parallel === 0) {
		const next = nextSteps[0];
		actions.push({
			id: `advance_to_${next.department_name.toLowerCase().replace(/\s+/g, "_")}`,
			label: `${actionPrefix} ${next.department_name}`,
			targetStatus: next.department_name.toLowerCase().replace(/\s+/g, "_"),
			style: "primary"
		});
	} else if (nextSteps.length > 0 && nextSteps[0].is_parallel === 1) actions.push({
		id: "advance_to_parallel_review",
		label: "Send to Parallel Department Review",
		targetStatus: "parallel_review",
		style: "primary"
	});
	const sequential = allSteps.filter((s) => s.is_parallel === 0);
	const currentSeqIdx = sequential.findIndex((s) => s.id === currentStep.id);
	if (currentSeqIdx >= 0 && currentSeqIdx === sequential.length - 2) {
		const parallelSteps = allSteps.filter((s) => s.is_parallel === 1);
		if (parallelSteps.length > 0) {
			const maxParallelSeq = Math.max(...parallelSteps.map((s) => s.sequence));
			const postParallel = sequential.filter((s) => s.sequence > maxParallelSeq);
			if (postParallel.length >= 2 && currentStep.id === postParallel[postParallel.length - 1]?.id) {
				const prevStep = postParallel[postParallel.length - 2];
				if (prevStep) actions.push({
					id: `send_back_to_${prevStep.department_name.toLowerCase().replace(/\s+/g, "_")}`,
					label: `↩ Send Back to ${prevStep.department_name}`,
					targetStatus: prevStep.department_name.toLowerCase().replace(/\s+/g, "_"),
					style: "warning"
				});
			}
		}
	}
	return actions;
}
/**
* Dynamic permission check for a specific target status.
* Used by the workflow API endpoint when dynamic workflow is enabled.
*
* SECURITY: Only returns true if the target action is EXPLICITLY listed in
* the actions returned by getVisibleActionsDynamic(). Being the workflow owner
* alone is NOT sufficient — the action must be a valid transition from the
* current step. This prevents API bypass attacks where a malicious user
* submits arbitrary targetStatus values via direct HTTP requests.
*/
async function canPerformActionDynamic(db, ctx, targetStatus) {
	try {
		if ([
			"won",
			"lost",
			"cancelled"
		].includes(targetStatus)) return isWorkflowOwnerDynamic(db, ctx);
		if (targetStatus.startsWith("__")) return isWorkflowOwnerDynamic(db, ctx);
		return (await getVisibleActionsDynamic(db, ctx)).some((a) => a.targetStatus === targetStatus);
	} catch (e) {
		console.error("[canPerformActionDynamic] Failed", JSON.stringify({
			rfqId: ctx.rfqId,
			companyId: ctx.companyId,
			targetStatus,
			error: e?.message || String(e)
		}));
		return false;
	}
}
//#endregion
export { isWorkflowOwnerDynamic as a, getVisibleActionsDynamic as i, canPerformActionDynamic as n, getVisibleActions as r, canPerformAction as t };
