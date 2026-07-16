globalThis.process ??= {};
globalThis.process.env ??= {};
import { n as __exportAll } from "./rolldown-runtime_Upwk45wU.mjs";
//#region src/lib/workflow/template-service.ts
var template_service_exports = /* @__PURE__ */ __exportAll({
	getActiveTemplate: () => getActiveTemplate,
	getAssignableRoles: () => getAssignableRoles,
	getDepartmentLabel: () => getDepartmentLabel,
	getDepartmentLabelsMap: () => getDepartmentLabelsMap,
	getStepByDepartmentCode: () => getStepByDepartmentCode,
	getStepsByTemplateId: () => getStepsByTemplateId,
	getTemplateSteps: () => getTemplateSteps,
	isValidAccessType: () => isValidAccessType,
	toAccessType: () => toAccessType,
	useDynamicWorkflow: () => useDynamicWorkflow
});
/**
* Check if a company has opted into the dynamic workflow system.
* Returns false if the column doesn't exist yet (pre-migration safety).
*/
async function useDynamicWorkflow(db, companyId) {
	try {
		return (await db.prepare(`SELECT use_dynamic_workflow FROM companies WHERE id = ?`).bind(companyId).first())?.use_dynamic_workflow === 1;
	} catch {
		return false;
	}
}
/**
* Get the company's default active template. Falls back to any active template
* if no default is set.
*/
async function getActiveTemplate(db, companyId) {
	return await db.prepare(`SELECT * FROM workflow_templates
     WHERE company_id = ? AND is_active = 1
     ORDER BY is_default DESC, name
     LIMIT 1`).bind(companyId).first() || null;
}
/**
* Get all steps for a company's active template, ordered by sequence.
*/
async function getTemplateSteps(db, companyId) {
	const template = await getActiveTemplate(db, companyId);
	if (!template) return [];
	const { results } = await db.prepare(`SELECT * FROM workflow_template_steps
     WHERE template_id = ?
     ORDER BY sequence, department_name`).bind(template.id).all();
	return results || [];
}
/**
* Get steps for a specific template by ID.
*/
async function getStepsByTemplateId(db, templateId) {
	const { results } = await db.prepare(`SELECT * FROM workflow_template_steps
     WHERE template_id = ?
     ORDER BY sequence, department_name`).bind(templateId).all();
	return results || [];
}
/**
* Get human-readable department label from template.
* Falls back to formatting the raw code if not found.
*/
async function getDepartmentLabel(db, companyId, deptNameOrCode) {
	const steps = await getTemplateSteps(db, companyId);
	const normalized = deptNameOrCode.toLowerCase().replace(/\s+/g, "_");
	const match = steps.find((s) => s.department_name.toLowerCase().replace(/\s+/g, "_") === normalized || s.department_id === deptNameOrCode);
	if (match) return match.department_name;
	return deptNameOrCode.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
}
/**
* Get all department labels as a map (access_type_code → display name).
*/
async function getDepartmentLabelsMap(db, companyId) {
	const steps = await getTemplateSteps(db, companyId);
	const map = {};
	for (const s of steps) map[toAccessType(s.department_name)] = s.department_name;
	return map;
}
/**
* Get assignable access types for a company.
* System roles (admin, management, read_only) + department names from template.
*/
async function getAssignableRoles(db, companyId) {
	const SYSTEM_ROLES = [{
		code: "admin",
		label: "Admin"
	}, {
		code: "read_only",
		label: "Read Only"
	}];
	const templateRoles = (await getTemplateSteps(db, companyId)).map((s) => ({
		code: toAccessType(s.department_name),
		label: s.department_name
	}));
	const seen = /* @__PURE__ */ new Set();
	const unique = templateRoles.filter((r) => {
		if (seen.has(r.code)) return false;
		seen.add(r.code);
		return true;
	});
	return [...SYSTEM_ROLES, ...unique];
}
/**
* Validate that an access_type is valid for a company.
* Checks system roles + template departments.
*/
async function isValidAccessType(db, companyId, accessType) {
	if ([
		"admin",
		"management",
		"read_only"
	].includes(accessType)) return true;
	const steps = await getTemplateSteps(db, companyId);
	const normalized = accessType.toLowerCase().replace(/\s+/g, "_");
	return steps.some((s) => s.department_name.toLowerCase().replace(/\s+/g, "_") === normalized || s.department_id === accessType);
}
/**
* Get the template step that matches a given stage document endpoint.
* Used by the generic [department].ts endpoint to validate access.
*/
async function getStepByDepartmentCode(db, companyId, deptCode) {
	const steps = await getTemplateSteps(db, companyId);
	const normalized = deptCode.toLowerCase().replace(/[-\s]+/g, "_");
	return steps.find((s) => s.department_name.toLowerCase().replace(/\s+/g, "_") === normalized || s.department_id === deptCode || toAccessType(s.department_name) === normalized) || null;
}
/**
* Convert a department display name to access_type format.
* "Manufacturing Engineering" → "manufacturing_engineering"
* "Compound Development" → "compound_development"
*/
function toAccessType(deptName) {
	if (!deptName) return "";
	return deptName.toLowerCase().replace(/\s+/g, "_");
}
//#endregion
export { getStepsByTemplateId as a, toAccessType as c, getStepByDepartmentCode as i, useDynamicWorkflow as l, getAssignableRoles as n, isValidAccessType as o, getDepartmentLabelsMap as r, template_service_exports as s, getActiveTemplate as t };
