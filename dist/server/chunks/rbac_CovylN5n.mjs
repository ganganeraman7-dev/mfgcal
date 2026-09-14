globalThis.process ??= {};
globalThis.process.env ??= {};
import { n as __exportAll } from "./rolldown-runtime_Upwk45wU.mjs";
import { t as CANONICAL_ACCESS_TYPE_MAP } from "./template-service_BnaU4rYa.mjs";
//#region src/lib/rbac.ts
/**
* Canonical access_type mapping — imported from the single source of truth.
*
* When the dynamic workflow flag is ON, template-service.getAssignableRoles() uses
* resolveCanonicalAccessType() to produce correct codes for the Team Settings dropdown.
* However, users who were ALREADY assigned incorrect codes before this fix need to be
* handled at read time. This map normalizes those codes.
*
* Only codes that differ from their canonical form need entries. For example,
* 'manufacturing_engineering' derived from "Manufacturing Engineering" is already correct.
*/
var rbac_exports = /* @__PURE__ */ __exportAll({
	ACCESS_TYPES: () => ACCESS_TYPES,
	ACCESS_TYPE_LABELS: () => ACCESS_TYPE_LABELS,
	ALL_ROLES: () => ALL_ROLES,
	ASSIGNABLE_ROLES: () => ASSIGNABLE_ROLES,
	FINANCIAL_AUTHORIZED_ACCESS_TYPES: () => FINANCIAL_AUTHORIZED_ACCESS_TYPES,
	RFQ_PORTFOLIO_ACCESS_TYPES: () => RFQ_PORTFOLIO_ACCESS_TYPES,
	ROLE_LABELS: () => ROLE_LABELS,
	can: () => can,
	canEditRfqHeader: () => canEditRfqHeader,
	canManageTeam: () => canManageTeam,
	canViewAllRfqs: () => canViewAllRfqs,
	canViewCompanyRfqPortfolio: () => canViewCompanyRfqPortfolio,
	canViewFinancials: () => canViewFinancials,
	getWorkflowRole: () => getWorkflowRole,
	isOwnerOrAdmin: () => isOwnerOrAdmin,
	isSuperAdmin: () => isSuperAdmin,
	resolveAccessType: () => resolveAccessType
});
var ALL_PERMS = [
	"view",
	"view_all",
	"view_assigned",
	"create",
	"edit",
	"delete",
	"approve",
	"export",
	"download"
];
var MATRIX = {
	rfqs: {
		admin: [
			"view",
			"view_all",
			"edit",
			"delete",
			"approve",
			"export",
			"download"
		],
		management: [
			"view",
			"view_all",
			"approve",
			"export",
			"download"
		],
		business_development: ALL_PERMS,
		product_development: [
			"view",
			"view_all",
			"edit",
			"download"
		],
		manufacturing_engineering: [
			"view",
			"view_assigned",
			"download"
		],
		tool_engineering: [
			"view",
			"view_assigned",
			"download"
		],
		material: [
			"view",
			"view_assigned",
			"download"
		],
		sourcing: [
			"view",
			"view_assigned",
			"download"
		],
		customer_pricing: [
			"view",
			"view_all",
			"edit",
			"download"
		],
		read_only: ["view", "view_assigned"]
	},
	customers: {
		admin: ALL_PERMS,
		management: ["view", "export"],
		business_development: [
			"view",
			"create",
			"edit",
			"export"
		],
		product_development: ["view"],
		manufacturing_engineering: ["view"],
		tool_engineering: ["view"],
		material: ["view"],
		sourcing: ["view"],
		customer_pricing: ["view"],
		read_only: ["view"]
	},
	projects: {
		admin: ALL_PERMS,
		management: [
			"view",
			"create",
			"edit",
			"export"
		],
		business_development: [
			"view",
			"create",
			"edit"
		],
		product_development: [
			"view",
			"create",
			"edit"
		],
		manufacturing_engineering: ["view"],
		tool_engineering: ["view"],
		material: ["view"],
		sourcing: ["view"],
		customer_pricing: ["view"],
		read_only: ["view"]
	},
	reports: {
		admin: [
			"view",
			"export",
			"download"
		],
		management: [
			"view",
			"export",
			"download"
		],
		business_development: ["view", "export"],
		product_development: ["view"],
		manufacturing_engineering: ["view"],
		tool_engineering: ["view"],
		material: ["view"],
		sourcing: ["view"],
		customer_pricing: ["view", "export"],
		read_only: ["view"]
	},
	exports: {
		admin: [
			"view",
			"create",
			"export",
			"download"
		],
		management: [
			"view",
			"export",
			"download"
		],
		business_development: [
			"create",
			"export",
			"download"
		],
		product_development: ["download"],
		manufacturing_engineering: ["download"],
		tool_engineering: ["download"],
		material: ["download"],
		sourcing: ["download"],
		customer_pricing: ["download"],
		read_only: []
	},
	attachments: {
		admin: [
			"view",
			"create",
			"delete",
			"download"
		],
		management: ["view", "download"],
		business_development: [
			"view",
			"create",
			"download"
		],
		product_development: [
			"view",
			"create",
			"download"
		],
		manufacturing_engineering: [
			"view",
			"create",
			"download"
		],
		tool_engineering: [
			"view",
			"create",
			"download"
		],
		material: [
			"view",
			"create",
			"download"
		],
		sourcing: [
			"view",
			"create",
			"download"
		],
		customer_pricing: [
			"view",
			"create",
			"download"
		],
		read_only: ["view", "download"]
	},
	audit_logs: {
		admin: ["view", "export"],
		management: ["view"],
		business_development: [],
		product_development: [],
		manufacturing_engineering: [],
		tool_engineering: [],
		material: [],
		sourcing: [],
		customer_pricing: [],
		read_only: []
	},
	team: {
		admin: ALL_PERMS,
		management: ["view"],
		business_development: [],
		product_development: [],
		manufacturing_engineering: [],
		tool_engineering: [],
		material: [],
		sourcing: [],
		customer_pricing: [],
		read_only: []
	},
	settings: {
		admin: [
			"view",
			"edit",
			"create",
			"delete"
		],
		management: [],
		business_development: [],
		product_development: [],
		manufacturing_engineering: [],
		tool_engineering: [],
		material: [],
		sourcing: [],
		customer_pricing: [],
		read_only: []
	},
	timeplan_import: {
		admin: [
			"view",
			"create",
			"edit",
			"delete"
		],
		management: [
			"view",
			"create",
			"delete"
		],
		business_development: [],
		product_development: ["view", "create"],
		manufacturing_engineering: [],
		tool_engineering: [],
		material: [],
		sourcing: [],
		customer_pricing: [],
		read_only: []
	},
	approvals: {
		admin: [
			"view",
			"approve",
			"edit"
		],
		management: ["view", "approve"],
		business_development: [
			"view",
			"approve",
			"edit"
		],
		product_development: ["view", "approve"],
		manufacturing_engineering: ["view", "approve"],
		tool_engineering: ["view", "approve"],
		material: ["view", "approve"],
		sourcing: ["view", "approve"],
		customer_pricing: ["view", "approve"],
		read_only: ["view"]
	},
	analytics: {
		admin: ["view", "export"],
		management: ["view", "export"],
		business_development: ["view", "export"],
		product_development: [],
		manufacturing_engineering: [],
		tool_engineering: [],
		material: [],
		sourcing: [],
		customer_pricing: ["view"],
		read_only: []
	},
	costing: {
		admin: [
			"view",
			"create",
			"edit",
			"approve",
			"export",
			"download"
		],
		management: [
			"view",
			"approve",
			"export",
			"download"
		],
		business_development: [
			"view",
			"create",
			"edit",
			"approve",
			"export",
			"download"
		],
		product_development: [],
		manufacturing_engineering: [],
		tool_engineering: [],
		material: [],
		sourcing: [],
		customer_pricing: [
			"view",
			"create",
			"edit",
			"export",
			"download"
		],
		read_only: []
	},
	completed_work: {
		admin: ["view", "view_all"],
		management: ["view", "view_all"],
		business_development: ["view", "view_all"],
		product_development: [],
		manufacturing_engineering: [],
		tool_engineering: [],
		material: [],
		sourcing: [],
		customer_pricing: [],
		read_only: []
	}
};
for (const resource of Object.keys(MATRIX)) MATRIX[resource].business_development = [...MATRIX[resource].admin ?? []];
MATRIX.rfqs.business_development = [...MATRIX.rfqs.business_development ?? [], "create"];
/**
* Baseline permissions for dynamic departments (from workflow templates) that
* are NOT in the hardcoded ACCESS_TYPES list. These departments function as
* department reviewers: they can view RFQs, download attachments, and upload
* their review documents, but cannot create RFQs, manage team, or access settings.
*
* This eliminates the requirement that every department must exist in the legacy
* AccessType enum while preserving RBAC enforcement for system resources.
*/
var DYNAMIC_DEPT_PERMISSIONS = {
	rfqs: [
		"view",
		"view_assigned",
		"edit",
		"download"
	],
	customers: ["view"],
	projects: ["view", "edit"],
	reports: ["view"],
	exports: ["download"],
	attachments: [
		"view",
		"create",
		"download"
	],
	audit_logs: [],
	team: [],
	settings: [],
	timeplan_import: ["view"],
	approvals: ["view", "approve"],
	analytics: [],
	costing: [],
	completed_work: []
};
/** Resolve access_type from user object — prefers access_type, falls back to legacy role mapping */
function resolveAccessType(user) {
	if (user.access_type) {
		if (ACCESS_TYPES.includes(user.access_type)) return user.access_type;
		const normalized = CANONICAL_ACCESS_TYPE_MAP[user.access_type];
		if (normalized) return normalized;
		return user.access_type;
	}
	const r = (user.role || "").toLowerCase();
	const d = (user.department || "").toLowerCase();
	if (r === "super_admin" || r === "owner" || r === "admin") return "admin";
	if (r === "management") return "management";
	if (r === "sales") return "business_development";
	if (r === "engineering") {
		if (d.includes("manufacturing")) return "manufacturing_engineering";
		if (d.includes("tool")) return "tool_engineering";
		if (d.includes("material")) return "material";
		if (d.includes("sourcing")) return "sourcing";
		return "product_development";
	}
	if (r === "costing") return "customer_pricing";
	if (r === "procurement") return d.includes("material") ? "material" : "sourcing";
	return "read_only";
}
function can(roleOrAccess, resource, permission) {
	if (!roleOrAccess) return false;
	if (ACCESS_TYPES.includes(roleOrAccess)) return MATRIX[resource]?.[roleOrAccess]?.includes(permission) ?? false;
	if (ALL_ROLES.includes(roleOrAccess)) {
		const at = resolveAccessType({ role: roleOrAccess });
		if (at !== "read_only" || roleOrAccess === "viewer") return MATRIX[resource]?.[at]?.includes(permission) ?? false;
	}
	return DYNAMIC_DEPT_PERMISSIONS[resource]?.includes(permission) ?? false;
}
function isSuperAdmin(role) {
	return role === "super_admin" || role === "owner" || role === "admin" || role === "business_development" || role === "sales";
}
function isOwnerOrAdmin(role) {
	return role === "super_admin" || role === "owner" || role === "admin" || role === "business_development" || role === "sales";
}
function canManageTeam(role) {
	return can(role, "team", "create");
}
var ACCESS_TYPES = [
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
var ACCESS_TYPE_LABELS = {
	admin: "Admin",
	management: "Management",
	business_development: "Business Development",
	product_development: "Product Development",
	manufacturing_engineering: "Manufacturing Engineering",
	tool_engineering: "Tool Engineering",
	material: "Material",
	sourcing: "Sourcing",
	customer_pricing: "Customer Pricing",
	read_only: "Read Only"
};
var ROLE_LABELS = {
	super_admin: "Super Admin",
	owner: "Company Owner",
	sales: "Sales",
	engineering: "Engineering",
	costing: "Costing",
	procurement: "Procurement",
	quality: "Quality",
	viewer: "Viewer",
	...ACCESS_TYPE_LABELS
};
var ALL_ROLES = [
	"super_admin",
	"owner",
	"admin",
	"management",
	"sales",
	"engineering",
	"costing",
	"procurement",
	"quality",
	"viewer"
];
var ASSIGNABLE_ROLES = [
	"admin",
	"management",
	"sales",
	"engineering",
	"costing",
	"procurement",
	"quality",
	"viewer"
];
function getWorkflowRole(user) {
	return resolveAccessType(user);
}
/**
* RFQ Header Edit Permission.
*
* Only Business Development and Admin may edit the RFQ master record:
* header fields, customer, project, dates, priority, commercial fields,
* and workflow configuration. Department reviewers, Management, and other
* roles may NOT edit the RFQ header — they can only interact with their
* own department tasks (complete review, request clarification, etc.).
*/
function canEditRfqHeader(at) {
	return at === "business_development" || at === "admin";
}
/**
* Roles authorized to view ALL company RFQs (full listing/pipeline).
* Department reviewers only see assigned RFQs via view_assigned.
*/
function canViewAllRfqs(roleOrAccess) {
	return can(roleOrAccess, "rfqs", "view_all");
}
/**
* Roles authorized to view financial data (estimated_value, total_quote_value,
* pipeline aggregates, won aggregates, margins, costing data).
*/
var FINANCIAL_AUTHORIZED_ACCESS_TYPES = [
	"admin",
	"management",
	"business_development",
	"customer_pricing"
];
function canViewFinancials(roleOrAccess) {
	if (!roleOrAccess) return false;
	const resolved = ACCESS_TYPES.includes(roleOrAccess) ? roleOrAccess : resolveAccessType({ role: roleOrAccess });
	return FINANCIAL_AUTHORIZED_ACCESS_TYPES.includes(resolved);
}
/**
* Roles authorized to see the COMPANY-WIDE RFQ portfolio / totals in the
* consolidated "My Work" dashboard compositions — i.e. any card that reveals
* how many RFQs the company has, company-wide status/overview counts, the
* company technical/parallel-department overview, or a company RFQ portfolio.
*
* BUSINESS RULE (single source of truth): ONLY Business Development, Admin, and
* Management may see company-wide RFQ portfolio/totals. Product Development and
* Customer Pricing retain full OPERATIONAL access to the RFQs routed to them
* (open/work RFQ detail, costing, consolidation — unchanged: they still have
* rfqs:view_all for authorization), but their My Work compositions MUST NOT
* surface company-wide RFQ counts/overviews. Restricted departments and
* read-only never qualify.
*
* This is DELIBERATELY narrower than canViewAllRfqs(): view_all governs which
* RFQ *records* a user may open/act on (operational authorization), whereas this
* governs which users may see aggregate company-wide RFQ *portfolio metrics*
* (dashboard visibility). PD/Pricing keep the former and lose the latter.
*
* Centralized here so composition services never scatter hardcoded role checks.
*/
var RFQ_PORTFOLIO_ACCESS_TYPES = [
	"admin",
	"management",
	"business_development"
];
function canViewCompanyRfqPortfolio(roleOrAccess) {
	if (!roleOrAccess) return false;
	const resolved = ACCESS_TYPES.includes(roleOrAccess) ? roleOrAccess : resolveAccessType({ role: roleOrAccess });
	return RFQ_PORTFOLIO_ACCESS_TYPES.includes(resolved);
}
//#endregion
export { canEditRfqHeader as a, canViewCompanyRfqPortfolio as c, isOwnerOrAdmin as d, isSuperAdmin as f, can as i, canViewFinancials as l, resolveAccessType as m, ASSIGNABLE_ROLES as n, canManageTeam as o, rbac_exports as p, ROLE_LABELS as r, canViewAllRfqs as s, ACCESS_TYPE_LABELS as t, getWorkflowRole as u };
