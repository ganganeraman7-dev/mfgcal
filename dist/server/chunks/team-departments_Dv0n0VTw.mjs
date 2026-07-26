globalThis.process ??= {};
globalThis.process.env ??= {};
import { a as getAssignableRoles, b as useDynamicWorkflow, f as isValidAccessType } from "./template-service_DxDPreWZ.mjs";
import { n as ASSIGNABLE_ACCESS_TYPES, t as ACCESS_TYPE_LABELS } from "./rbac_DRrRTgag.mjs";
//#region src/lib/team-departments.ts
/**
* Team Department Loading Utility
*
* Provides a single interface for Team Management and Invitations to load
* assignable departments/access types and validate them. Feature-flag aware:
*
*   - Flag OFF → returns hardcoded ASSIGNABLE_ACCESS_TYPES + ACCESS_TYPE_LABELS from rbac.ts
*   - Flag ON  → returns dynamic roles from template-service.ts (company-configured departments)
*
* This eliminates duplicate feature-flag branching in team.astro and invitations.ts.
*/
/**
* Get the list of assignable roles/departments for a company.
*
* When dynamic workflow is enabled, loads from the company's active template.
* Otherwise falls back to the hardcoded manufacturing list.
*/
async function getTeamAssignableRoles(db, companyId) {
	if (await useDynamicWorkflow(db, companyId)) return getAssignableRoles(db, companyId);
	return ASSIGNABLE_ACCESS_TYPES.map((at) => ({
		code: at,
		label: ACCESS_TYPE_LABELS[at]
	}));
}
/**
* Validate that an access_type is valid for assignment in a company.
*
* When dynamic workflow is enabled, validates against template departments.
* Otherwise validates against the hardcoded ASSIGNABLE_ACCESS_TYPES list.
*/
async function validateTeamAccessType(db, companyId, accessType) {
	if (await useDynamicWorkflow(db, companyId)) return isValidAccessType(db, companyId, accessType);
	return ASSIGNABLE_ACCESS_TYPES.includes(accessType);
}
/**
* Get the display label for an access type.
*
* When dynamic workflow is enabled, looks up the department name from template.
* Otherwise uses the hardcoded ACCESS_TYPE_LABELS map.
*/
async function getAccessTypeLabel(db, companyId, accessType) {
	const match = (await getTeamAssignableRoles(db, companyId)).find((r) => r.code === accessType);
	if (match) return match.label;
	if (ACCESS_TYPE_LABELS[accessType]) return ACCESS_TYPE_LABELS[accessType];
	return accessType.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
}
/**
* Build a labels map (code → display name) for all assignable roles.
* Used for rendering display labels in member tables and invitation lists.
*/
async function getAccessTypeLabelsMap(db, companyId) {
	const roles = await getTeamAssignableRoles(db, companyId);
	const map = {};
	for (const r of roles) map[r.code] = r.label;
	return map;
}
//#endregion
export { validateTeamAccessType as i, getAccessTypeLabelsMap as n, getTeamAssignableRoles as r, getAccessTypeLabel as t };
