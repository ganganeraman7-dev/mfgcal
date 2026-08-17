globalThis.process ??= {};
globalThis.process.env ??= {};
import { n as __exportAll } from "./rolldown-runtime_Upwk45wU.mjs";
//#region src/lib/workflow/template-service.ts
var template_service_exports = /* @__PURE__ */ __exportAll({
	CANONICAL_ACCESS_TYPE_MAP: () => CANONICAL_ACCESS_TYPE_MAP,
	SCREEN_KEY_TO_LEGACY_STATUS: () => SCREEN_KEY_TO_LEGACY_STATUS,
	buildOwnerMapFromTemplate: () => buildOwnerMapFromTemplate,
	getActiveTemplate: () => getActiveTemplate,
	getAssignableRoles: () => getAssignableRoles,
	getDepartmentLabel: () => getDepartmentLabel,
	getDepartmentLabelsMap: () => getDepartmentLabelsMap,
	getKpiProfile: () => getKpiProfile,
	getParallelDepartments: () => getParallelDepartments,
	getStepByDepartmentCode: () => getStepByDepartmentCode,
	getStepsByTemplateId: () => getStepsByTemplateId,
	getTemplateSteps: () => getTemplateSteps,
	isValidAccessType: () => isValidAccessType,
	resolveCanonicalAccessType: () => resolveCanonicalAccessType,
	resolveEffectiveAccessType: () => resolveEffectiveAccessType,
	resolveEffectiveStatus: () => resolveEffectiveStatus,
	toAccessType: () => toAccessType,
	toDepartmentDomId: () => toDepartmentDomId,
	toDepartmentSlug: () => toDepartmentSlug
});
/**
* Maps screen_key → legacy effectiveStatus for backward-compatible UI rendering.
* This is the bridge between the new screen_key architecture and the existing
* UI conditions that check effectiveStatus === 'costing', 'quote_ready', etc.
*/
var SCREEN_KEY_TO_LEGACY_STATUS = {
	intake_form: "new",
	document_review: "reviewing",
	consolidation: "consolidation",
	cost_entry: "costing",
	quote_preparation: "quote_ready",
	management_approval: "management_review",
	submission: "quote_sent"
};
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
* Get all parallel review departments from the active template.
* These are steps where is_parallel = 1.
*/
async function getParallelDepartments(db, companyId, steps) {
	return (steps ?? await getTemplateSteps(db, companyId)).filter((s) => s.is_parallel === 1);
}
/**
* Get human-readable department label from template.
* Falls back to formatting the raw code if not found.
*/
async function getDepartmentLabel(db, companyId, deptNameOrCode, steps) {
	const resolvedSteps = steps ?? await getTemplateSteps(db, companyId);
	const normalized = deptNameOrCode.toLowerCase().replace(/\s+/g, "_");
	const match = resolvedSteps.find((s) => s.department_name.toLowerCase().replace(/\s+/g, "_") === normalized || s.department_id === deptNameOrCode);
	if (match) return match.department_name;
	const canonicalMatch = resolvedSteps.find((s) => resolveCanonicalAccessType(s.department_name) === deptNameOrCode);
	if (canonicalMatch) return canonicalMatch.department_name;
	return deptNameOrCode.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
}
/**
* Get all department labels as a map (access_type_code → display name).
* Uses canonical access_type codes as keys for backward compatibility.
*/
async function getDepartmentLabelsMap(db, companyId, steps) {
	const resolvedSteps = steps ?? await getTemplateSteps(db, companyId);
	const map = {};
	for (const s of resolvedSteps) {
		const raw = toAccessType(s.department_name);
		const canonical = resolveCanonicalAccessType(s.department_name);
		map[raw] = s.department_name;
		if (canonical !== raw) map[canonical] = s.department_name;
	}
	return map;
}
/**
* Canonical access_type map for department names whose derived code (via toAccessType)
* does NOT match the legacy canonical access_type used throughout the system.
*
* For example, the "Costing" department in a workflow template would naively derive
* `'costing'` via toAccessType, but the canonical access_type expected by the dashboard,
* work queue, permissions engine, and rbac is `'customer_pricing'`.
*
* This map ensures backward compatibility: the Team Settings dropdown always assigns
* the CORRECT canonical access_type regardless of how the department is named in
* the template.
*
* NOTE: Department names that already match their canonical code (e.g.
* "Business Development" → "business_development") don't need entries here.
*/
var CANONICAL_ACCESS_TYPE_MAP = {
	costing: "customer_pricing",
	pricing: "customer_pricing",
	customer_pricing: "customer_pricing",
	commercial: "customer_pricing",
	quotation: "customer_pricing",
	quotations: "customer_pricing"
};
/**
* Resolves the canonical access_type for a department name from the template.
* Uses CANONICAL_ACCESS_TYPE_MAP for known mismatches, falls back to toAccessType().
*/
function resolveCanonicalAccessType(departmentName) {
	const derived = toAccessType(departmentName);
	return CANONICAL_ACCESS_TYPE_MAP[derived] || derived;
}
/**
* Get assignable access types for a company.
* System roles (admin, management, read_only) + all active departments.
*
* CANONICAL SOURCE: The `departments` table is the single source of truth for
* "what departments exist in this company." Any active department created via
* Settings → Departments automatically becomes assignable here — no need to
* add it to a workflow template first.
*
* BACKWARD-COMPAT FALLBACK: Workflow template steps are checked as a secondary
* source, catching any departments that exist only in templates (e.g., legacy
* data before the departments table was fully adopted).
*
* Uses resolveCanonicalAccessType to ensure that department names are mapped to
* their legacy canonical access_type codes (e.g. "Costing" → "customer_pricing")
* so that dashboard routing, permissions, and work queue continue to work correctly.
*/
async function getAssignableRoles(db, companyId) {
	const SYSTEM_ROLES = [
		{
			code: "admin",
			label: "Admin"
		},
		{
			code: "management",
			label: "Management"
		},
		{
			code: "read_only",
			label: "Read Only"
		}
	];
	const seen = new Set(SYSTEM_ROLES.map((r) => r.code));
	const deptRoles = [];
	try {
		const { results } = await db.prepare(`SELECT department_name, department_code FROM departments
       WHERE company_id = ? AND is_active = 1
       ORDER BY sort_order, department_name`).bind(companyId).all();
		for (const d of results || []) {
			const code = resolveCanonicalAccessType(d.department_name);
			if (seen.has(code)) continue;
			seen.add(code);
			deptRoles.push({
				code,
				label: d.department_name
			});
		}
	} catch {}
	const steps = await getTemplateSteps(db, companyId);
	for (const s of steps) {
		const code = resolveCanonicalAccessType(s.department_name);
		if (seen.has(code)) continue;
		seen.add(code);
		deptRoles.push({
			code,
			label: s.department_name
		});
	}
	return [...SYSTEM_ROLES, ...deptRoles];
}
/**
* Determine the KPI profile for a user based on their department's screen_key
* in the workflow template.
*
* RESOLUTION ORDER:
*   1. screen_key match (authoritative — works for repeated departments)
*   2. Positional fallback (for templates without screen_keys seeded)
*
* Profiles:
*   - intake: Steps with screen_key 'intake_form' or 'submission'
*   - technical: Steps with screen_key 'document_review' or 'consolidation'
*   - reviewer: Any parallel step
*   - pricing: Steps with screen_key 'cost_entry' or 'quote_preparation'
*   - approval: Steps with screen_key 'management_approval'
*   - generic: Not found in template
*/
async function getKpiProfile(db, companyId, accessType, steps) {
	const resolvedSteps = steps ?? await getTemplateSteps(db, companyId);
	if (resolvedSteps.length === 0) return "generic";
	const normalized = accessType.toLowerCase().replace(/\s+/g, "_");
	let userStep = resolvedSteps.find((s) => s.department_name.toLowerCase().replace(/\s+/g, "_") === normalized || s.department_id === accessType);
	if (!userStep) userStep = resolvedSteps.find((s) => resolveCanonicalAccessType(s.department_name) === accessType);
	if (!userStep) return "generic";
	if (userStep.is_parallel === 1) return "reviewer";
	if (userStep.screen_key && userStep.screen_key !== "document_review") {
		const mapped = {
			intake_form: "intake",
			submission: "intake",
			consolidation: "technical",
			cost_entry: "pricing",
			quote_preparation: "pricing",
			management_approval: "approval"
		}[userStep.screen_key];
		if (mapped) return mapped;
	}
	if (resolveCanonicalAccessType(userStep.department_name) === "customer_pricing") return "pricing";
	const sequential = resolvedSteps.filter((s) => s.is_parallel === 0);
	const idx = sequential.findIndex((s) => s.id === userStep.id);
	if (idx === 0) return "intake";
	if (idx === 1) return "technical";
	if (idx === sequential.length - 1) return "approval";
	const parallelSeqs = resolvedSteps.filter((s) => s.is_parallel === 1).map((s) => s.sequence);
	const maxParallelSeq = parallelSeqs.length > 0 ? Math.max(...parallelSeqs) : -1;
	if (maxParallelSeq > 0 && userStep.sequence > maxParallelSeq && idx < sequential.length - 1) {
		const firstPostParallel = sequential.find((s) => s.sequence > maxParallelSeq);
		if (firstPostParallel && firstPostParallel.id === userStep.id) return "pricing";
	}
	return "technical";
}
/**
* Validate that an access_type is valid for a company.
* Checks system roles + departments table + template departments + canonical access_type codes.
*
* CANONICAL SOURCE: The `departments` table. Any active department's code or name
* (normalized to access_type format) is valid for assignment.
*
* BACKWARD-COMPAT FALLBACK: Workflow template steps are checked as secondary source.
*/
async function isValidAccessType(db, companyId, accessType) {
	if ([
		"admin",
		"management",
		"read_only"
	].includes(accessType)) return true;
	const normalized = accessType.toLowerCase().replace(/\s+/g, "_");
	try {
		const { results } = await db.prepare(`SELECT department_name, department_code FROM departments
       WHERE company_id = ? AND is_active = 1`).bind(companyId).all();
		for (const d of results || []) {
			const deptCode = d.department_code.toLowerCase();
			const deptNameNorm = d.department_name.toLowerCase().replace(/\s+/g, "_");
			const canonical = resolveCanonicalAccessType(d.department_name);
			if (deptCode === normalized || deptNameNorm === normalized || canonical === accessType) return true;
		}
	} catch {}
	const steps = await getTemplateSteps(db, companyId);
	if (steps.some((s) => s.department_name.toLowerCase().replace(/\s+/g, "_") === normalized || s.department_id === accessType)) return true;
	return steps.map((s) => resolveCanonicalAccessType(s.department_name)).includes(accessType);
}
/**
* Get the template step that matches a given stage document endpoint.
* Used by the generic [department].ts endpoint to validate access.
*/
async function getStepByDepartmentCode(db, companyId, deptCode) {
	const steps = await getTemplateSteps(db, companyId);
	const normalized = deptCode.toLowerCase().replace(/[-\s]+/g, "_");
	const withoutReviewSuffix = normalized.replace(/_review$/, "");
	return steps.find((s) => s.department_name.toLowerCase().replace(/\s+/g, "_") === normalized || s.department_name.toLowerCase().replace(/\s+/g, "_") === withoutReviewSuffix || s.department_id === deptCode || toAccessType(s.department_name) === normalized || toAccessType(s.department_name) === withoutReviewSuffix) || null;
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
/**
* Build a full OWNER_MAP (status → department display name) from template.
* Used by the RFQ detail page to display the "Current Owner" dynamically.
*/
async function buildOwnerMapFromTemplate(db, companyId, steps) {
	const resolvedSteps = steps ?? await getTemplateSteps(db, companyId);
	if (resolvedSteps.length === 0) return {};
	const sequential = resolvedSteps.filter((s) => s.is_parallel === 0);
	if (sequential.length === 0) return {};
	const parallelSeqs = resolvedSteps.filter((s) => s.is_parallel === 1).map((s) => s.sequence);
	const maxParallelSeq = parallelSeqs.length > 0 ? Math.max(...parallelSeqs) : 1;
	const postParallel = sequential.find((s) => s.sequence > maxParallelSeq);
	const intakeDept = sequential[0]?.department_name || "Unknown";
	const technicalDept = sequential[1]?.department_name || sequential[0]?.department_name || "Unknown";
	const pricingDept = postParallel?.department_name || sequential[sequential.length - 2]?.department_name || "Unknown";
	const approvalDept = sequential[sequential.length - 1]?.department_name || "Unknown";
	return {
		new: intakeDept,
		rfq_received: intakeDept,
		reviewing: technicalDept,
		rfq_preparation: technicalDept,
		parallel_review: technicalDept,
		department_reviews: technicalDept,
		consolidation: technicalDept,
		development_consolidation: technicalDept,
		costing: pricingDept,
		pricing_review: pricingDept,
		management_review: approvalDept,
		quote_ready: pricingDept,
		quote_sent: intakeDept,
		quote_submitted: intakeDept,
		won: intakeDept,
		lost: intakeDept,
		hold: approvalDept,
		cancelled: approvalDept
	};
}
/**
* Convert a department name to a URL-safe slug for API endpoints.
* "Manufacturing Engineering" → "mfg-review" (for known ones) or "compound-development-review" (generic)
*/
function toDepartmentSlug(deptName) {
	const KNOWN_SLUGS = {
		manufacturing_engineering: "mfg-review",
		tool_engineering: "tool-eng-review",
		material: "material-review",
		sourcing: "sourcing-review"
	};
	const code = toAccessType(deptName);
	if (KNOWN_SLUGS[code]) return KNOWN_SLUGS[code];
	return deptName.toLowerCase().replace(/\s+/g, "-") + "-review";
}
/**
* Convert a department name to a short ID suitable for DOM element IDs.
* "Manufacturing Engineering" → "mfg-eng"
* "Compound Development" → "compound-dev"
*/
function toDepartmentDomId(deptName) {
	const KNOWN_IDS = {
		manufacturing_engineering: "mfg",
		tool_engineering: "tool_eng",
		material: "material",
		sourcing: "sourcing"
	};
	const code = toAccessType(deptName);
	if (KNOWN_IDS[code]) return KNOWN_IDS[code];
	return deptName.toLowerCase().replace(/\s+/g, "_");
}
/**
* Resolve a dynamic workflow status code (department slug) to its logical legacy equivalent.
*
* RESOLUTION ORDER (Phase 1 screen_key architecture):
* 1. If rawStatus is already a recognized legacy status → return as-is
* 2. If rfqId is provided → look up workflow_instances.current_step_id → use step's screen_key
* 3. If screen_key found → map via SCREEN_KEY_TO_LEGACY_STATUS
* 4. Fallback: match rawStatus against step department names (legacy behavior)
*    - Parallel step → 'parallel_review'
*    - Step has screen_key → use it
*    - Canonical access_type mapping (deprecated fallback)
*    - Positional inference (deprecated fallback)
*
* @param rfqId - Optional. When provided, enables precise step lookup via workflow_instances.
* @returns The legacy status equivalent for UI section rendering.
*/
async function resolveEffectiveStatus(db, companyId, rawStatus, rfqId) {
	if ([
		"new",
		"rfq_received",
		"reviewing",
		"rfq_preparation",
		"parallel_review",
		"department_reviews",
		"consolidation",
		"development_consolidation",
		"costing",
		"pricing_review",
		"management_review",
		"quote_ready",
		"quote_sent",
		"quote_submitted",
		"won",
		"lost",
		"cancelled",
		"hold",
		"completed"
	].includes(rawStatus)) return rawStatus;
	if (rfqId) try {
		const instance = await db.prepare(`SELECT wi.current_step_id, wts.screen_key, wts.is_parallel
         FROM workflow_instances wi
         JOIN workflow_template_steps wts ON wi.current_step_id = wts.id
         WHERE wi.rfq_id = ? AND wi.company_id = ? AND wi.status = 'active'
         LIMIT 1`).bind(rfqId, companyId).first();
		if (instance) {
			if (instance.is_parallel === 1) return "parallel_review";
			const legacyStatus = SCREEN_KEY_TO_LEGACY_STATUS[instance.screen_key];
			if (legacyStatus) return legacyStatus;
		}
	} catch (e) {
		console.error("[resolveEffectiveStatus] PRIORITY 1 failed", JSON.stringify({
			rfqId,
			companyId,
			rawStatus,
			error: e?.message || String(e)
		}));
		try {
			const wi = await db.prepare(`SELECT current_step_id FROM workflow_instances WHERE rfq_id = ? AND company_id = ? AND status = 'active' LIMIT 1`).bind(rfqId, companyId).first();
			if (wi?.current_step_id) {
				const currentStep = (await getTemplateSteps(db, companyId)).find((s) => s.id === wi.current_step_id);
				if (currentStep) {
					if (currentStep.is_parallel === 1) return "parallel_review";
					const legacyStatus = SCREEN_KEY_TO_LEGACY_STATUS[currentStep.screen_key];
					if (legacyStatus) return legacyStatus;
				}
			}
		} catch {}
	}
	const steps = await getTemplateSteps(db, companyId);
	if (steps.length === 0) return rawStatus;
	const normalized = rawStatus.toLowerCase().replace(/[-\s]+/g, "_");
	const matchingSteps = steps.filter((s) => s.department_name.toLowerCase().replace(/\s+/g, "_") === normalized);
	let matchedStep = matchingSteps.length > 0 ? matchingSteps[matchingSteps.length - 1] : null;
	if (matchingSteps.length === 1) matchedStep = matchingSteps[0];
	if (!matchedStep) return rawStatus;
	if (matchedStep.is_parallel === 1) return "parallel_review";
	if (matchedStep.screen_key && matchedStep.screen_key !== "document_review") {
		const legacyStatus = SCREEN_KEY_TO_LEGACY_STATUS[matchedStep.screen_key];
		if (legacyStatus) return legacyStatus;
	}
	const canonicalAccessType = resolveCanonicalAccessType(matchedStep.department_name);
	if (canonicalAccessType === "customer_pricing") return "costing";
	if (canonicalAccessType === "management") return "management_review";
	if (canonicalAccessType === "business_development") return "new";
	if (canonicalAccessType === "product_development") return "reviewing";
	const sequential = steps.filter((s) => s.is_parallel === 0);
	const idx = sequential.findIndex((s) => s.id === matchedStep.id);
	if (idx === 0) return "new";
	if (idx === 1) return "reviewing";
	if (idx === sequential.length - 1) return "management_review";
	if (idx === sequential.length - 2) return "costing";
	return "consolidation";
}
/**
* Resolve a user's access_type to its effective legacy equivalent for UI rendering.
* When a user has access_type='commercial' (from a department named "Commercial"
* with responsibility='pricing'), this maps it to 'customer_pricing' so the
* pricing form UI conditions match.
*
* @returns The effective access_type for UI matching, or original if already recognized.
*/
async function resolveEffectiveAccessType(db, companyId, accessType, preloadedSteps) {
	const SYSTEM_ACCESS_TYPES = [
		"admin",
		"management",
		"business_development",
		"product_development",
		"manufacturing_engineering",
		"tool_engineering",
		"material",
		"sourcing",
		"customer_pricing",
		"read_only"
	];
	if (SYSTEM_ACCESS_TYPES.includes(accessType)) return accessType;
	const canonical = CANONICAL_ACCESS_TYPE_MAP[accessType.toLowerCase()];
	if (canonical && SYSTEM_ACCESS_TYPES.includes(canonical)) return canonical;
	const steps = preloadedSteps || await getTemplateSteps(db, companyId);
	if (steps.length === 0) return accessType;
	const normalized = accessType.toLowerCase().replace(/[-\s]+/g, "_");
	const matchedStep = steps.find((s) => s.department_name.toLowerCase().replace(/\s+/g, "_") === normalized);
	if (!matchedStep) return accessType;
	if (matchedStep.is_parallel === 1) return accessType;
	const stepCanonical = resolveCanonicalAccessType(matchedStep.department_name);
	if (stepCanonical === "customer_pricing") return "customer_pricing";
	if (stepCanonical === "management") return "management";
	if (stepCanonical === "business_development") return "business_development";
	if (stepCanonical === "product_development") return "product_development";
	const sequential = steps.filter((s) => s.is_parallel === 0);
	const idx = sequential.findIndex((s) => s.id === matchedStep.id);
	if (idx === 0) return "business_development";
	if (idx === 1) return "product_development";
	if (idx === sequential.length - 1) return "management";
	if (idx === sequential.length - 2) return "customer_pricing";
	return "product_development";
}
//#endregion
export { toAccessType as _, getAssignableRoles as a, getParallelDepartments as c, getTemplateSteps as d, isValidAccessType as f, template_service_exports as g, resolveEffectiveStatus as h, getActiveTemplate as i, getStepByDepartmentCode as l, resolveEffectiveAccessType as m, SCREEN_KEY_TO_LEGACY_STATUS as n, getDepartmentLabelsMap as o, resolveCanonicalAccessType as p, buildOwnerMapFromTemplate as r, getKpiProfile as s, CANONICAL_ACCESS_TYPE_MAP as t, getStepsByTemplateId as u, toDepartmentDomId as v, toDepartmentSlug as y };
