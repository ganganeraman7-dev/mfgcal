globalThis.process ??= {};
globalThis.process.env ??= {};
import { r as STAGE_OWNER_ACCESS_TYPE_MAP, t as STAGE_ACTIONS_MAP } from "./ownership-matrix_5HAfNofL.mjs";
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
//#endregion
export { getVisibleActions as n, canPerformAction as t };
