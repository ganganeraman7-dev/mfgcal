globalThis.process ??= {};
globalThis.process.env ??= {};
import { p as resolveCanonicalAccessType } from "./template-service_CPc-C7uG.mjs";
import { r as STAGE_OWNER_ACCESS_TYPE_MAP, t as STAGE_ACTIONS_MAP } from "./ownership-matrix_5HAfNofL.mjs";
import { a as resolveNextSteps, n as getWorkflowState } from "./engine_Duz_TkhB.mjs";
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
* Admin and business_development always have access (consistent with legacy behavior).
*/
async function isWorkflowOwnerDynamic(db, ctx) {
	const { rfqId, companyId, userAccessType, userId } = ctx;
	if (userAccessType === "admin" || userAccessType === "business_development") return true;
	const rfq = await db.prepare("SELECT status FROM rfqs WHERE id = ? AND company_id = ?").bind(rfqId, companyId).first();
	if (!rfq) return false;
	if ([
		"won",
		"lost",
		"cancelled",
		"completed"
	].includes(rfq.status)) return false;
	const state = await getWorkflowState(db, rfqId, companyId);
	if (!state || !state.currentStep) return false;
	return userAccessType === resolveCanonicalAccessType(state.currentStep.department_name);
}
/**
* Get visible actions dynamically from the workflow template.
* Returns the actions available to the current user based on their position
* in the template-defined workflow.
*
* Actions are generated from the template structure rather than a hardcoded map.
*/
async function getVisibleActionsDynamic(db, ctx) {
	if (!await isWorkflowOwnerDynamic(db, ctx)) return [];
	const state = await getWorkflowState(db, ctx.rfqId, ctx.companyId);
	if (!state || state.isTerminal || !state.currentStep) return [];
	const { currentStep, allSteps, instance } = state;
	const actions = [];
	if (currentStep.is_parallel === 1) return [];
	const nextSteps = resolveNextSteps(allSteps, instance.current_sequence);
	if (nextSteps.length === 0) actions.push({
		id: "complete_workflow",
		label: "Complete Workflow",
		targetStatus: "completed",
		style: "success"
	});
	else if (nextSteps.length === 1 && nextSteps[0].is_parallel === 0) {
		const next = nextSteps[0];
		actions.push({
			id: `advance_to_${next.department_name.toLowerCase().replace(/\s+/g, "_")}`,
			label: `Send to ${next.department_name}`,
			targetStatus: next.department_name.toLowerCase().replace(/\s+/g, "_"),
			style: "primary"
		});
	} else if (nextSteps.length > 0 && nextSteps[0].is_parallel === 1) actions.push({
		id: "advance_to_parallel_review",
		label: "Send to Department Review",
		targetStatus: nextSteps[0].department_name.toLowerCase().replace(/\s+/g, "_"),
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
	if (currentSeqIdx === sequential.length - 1) actions.push({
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
	return actions;
}
/**
* Dynamic permission check for a specific target status.
* Used by the workflow API endpoint when dynamic workflow is enabled.
*/
async function canPerformActionDynamic(db, ctx, targetStatus) {
	if ((await getVisibleActionsDynamic(db, ctx)).some((a) => a.targetStatus === targetStatus)) return true;
	return await isWorkflowOwnerDynamic(db, ctx);
}
//#endregion
export { getVisibleActionsDynamic as i, canPerformActionDynamic as n, getVisibleActions as r, canPerformAction as t };
