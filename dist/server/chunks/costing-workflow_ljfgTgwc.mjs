globalThis.process ??= {};
globalThis.process.env ??= {};
import { n as __exportAll } from "./rolldown-runtime_Upwk45wU.mjs";
//#region src/lib/costing-workflow.ts
var costing_workflow_exports = /* @__PURE__ */ __exportAll({
	DEFAULT_SUB_ACTIVITIES: () => DEFAULT_SUB_ACTIVITIES,
	MANDATORY_FOR_QUOTE_READY: () => MANDATORY_FOR_QUOTE_READY,
	PROCESS_SUB_ACTIVITIES: () => PROCESS_SUB_ACTIVITIES,
	REVIEW_CATEGORIES: () => REVIEW_CATEGORIES,
	STATUS_LABELS: () => STATUS_LABELS,
	calculateCategoryStatus: () => calculateCategoryStatus,
	canTransitionToQuoteReady: () => canTransitionToQuoteReady,
	computeCompletion: () => computeCompletion,
	getCategoryLabel: () => getCategoryLabel,
	getSubActivities: () => getSubActivities,
	loadCostingReviewData: () => loadCostingReviewData,
	validateCostingToQuoteReady: () => validateCostingToQuoteReady
});
var REVIEW_CATEGORIES = [
	{
		key: "commercial",
		label: "Commercial Review",
		sort: 1
	},
	{
		key: "engineering",
		label: "Engineering Review",
		sort: 2
	},
	{
		key: "manufacturing",
		label: "Manufacturing Review",
		sort: 3
	},
	{
		key: "supply_chain",
		label: "Supply Chain Review",
		sort: 4
	},
	{
		key: "quality",
		label: "Quality Review",
		sort: 5
	},
	{
		key: "finance",
		label: "Finance / Costing Review",
		sort: 6
	},
	{
		key: "pricing",
		label: "Pricing Review",
		sort: 7
	},
	{
		key: "management",
		label: "Management Approval",
		sort: 8
	}
];
var DEFAULT_SUB_ACTIVITIES = {
	engineering: [
		"Tool Design",
		"Process Engineering",
		"Product Engineering",
		"Mold Design",
		"Fixture Design"
	],
	manufacturing: [
		"Tool Manufacturing",
		"Production Feasibility",
		"Capacity Review",
		"Production Review"
	],
	supply_chain: [
		"Procurement Review",
		"Vendor Review",
		"Material Procurement"
	],
	quality: [
		"APQP Review",
		"PPAP Requirements",
		"Inspection Planning"
	]
};
/** Process-specific sub-activities keyed by manufacturing_process */
var PROCESS_SUB_ACTIVITIES = {
	press_parts: {
		engineering: [
			"Tool Design",
			"Process Engineering",
			"Fixture Design"
		],
		manufacturing: [
			"Tool Manufacturing",
			"Production Feasibility",
			"Capacity Review"
		],
		supply_chain: ["Procurement Review", "Material Procurement"],
		quality: [
			"APQP Review",
			"PPAP Requirements",
			"Inspection Planning"
		]
	},
	injection_molding: {
		engineering: ["Product Engineering", "Mold Design"],
		manufacturing: ["Mold Manufacturing", "Production Feasibility"],
		supply_chain: ["Mold Vendor Review", "Material Procurement"],
		quality: [
			"APQP Review",
			"PPAP Requirements",
			"Inspection Planning"
		]
	},
	machining: {
		engineering: ["Process Engineering", "Fixture Design"],
		manufacturing: [
			"CNC Programming",
			"Production Feasibility",
			"Capacity Review"
		],
		supply_chain: ["Procurement Review", "Material Procurement"],
		quality: ["APQP Review", "Inspection Planning"]
	},
	fabrication: {
		engineering: ["Process Engineering", "Jig / Fixture Design"],
		manufacturing: ["Production Feasibility", "Capacity Review"],
		supply_chain: ["Procurement Review", "Material Procurement"],
		quality: ["APQP Review", "Inspection Planning"]
	},
	casting: {
		engineering: ["Pattern Design", "Process Engineering"],
		manufacturing: ["Casting Feasibility", "Production Review"],
		supply_chain: ["Procurement Review", "Foundry Vendor Review"],
		quality: [
			"APQP Review",
			"PPAP Requirements",
			"Inspection Planning"
		]
	},
	tool_manufacturing: {
		engineering: ["Tool Design", "Process Engineering"],
		manufacturing: ["Tool Manufacturing", "Capacity Review"],
		supply_chain: ["Procurement Review", "Material Procurement"],
		quality: ["Inspection Planning"]
	},
	assembly: {
		engineering: ["Product Engineering", "Fixture Design"],
		manufacturing: ["Assembly Feasibility", "Capacity Review"],
		supply_chain: ["Procurement Review", "Vendor Review"],
		quality: ["APQP Review", "Inspection Planning"]
	},
	other: {
		engineering: ["Process Engineering"],
		manufacturing: ["Production Feasibility"],
		supply_chain: ["Procurement Review"],
		quality: ["Inspection Planning"]
	}
};
/** Get sub-activities for a given manufacturing process (falls back to DEFAULT) */
function getSubActivities(process) {
	if (process && PROCESS_SUB_ACTIVITIES[process]) return PROCESS_SUB_ACTIVITIES[process];
	return DEFAULT_SUB_ACTIVITIES;
}
/** Categories required for Quote Ready transition (quality is optional by default) */
var MANDATORY_FOR_QUOTE_READY = [
	"commercial",
	"engineering",
	"manufacturing",
	"supply_chain",
	"finance",
	"pricing",
	"management"
];
var STATUS_LABELS = {
	not_started: "Not Started",
	in_progress: "In Progress",
	completed: "Completed",
	rework_required: "Rework Required",
	rejected: "Rejected"
};
/** Calculate a category's status from its sub-activities */
function calculateCategoryStatus(activities) {
	if (activities.length === 0) return "not_started";
	if (activities.some((a) => a.status === "rejected")) return "rejected";
	if (activities.some((a) => a.status === "rework_required")) return "rework_required";
	if (activities.every((a) => a.status === "completed")) return "completed";
	if (activities.every((a) => a.status === "not_started")) return "not_started";
	return "in_progress";
}
/** Compute completion percentage from review categories */
function computeCompletion(categories) {
	const required = categories.filter((c) => c.is_required);
	if (required.length === 0) return 0;
	const completed = required.filter((c) => c.status === "completed").length;
	return Math.round(completed / required.length * 100);
}
/** Check if RFQ can transition from Costing → Quote Ready */
function canTransitionToQuoteReady(categories, activitiesByCategory) {
	const blockers = [];
	for (const cat of categories) {
		if (!cat.is_required) continue;
		const label = REVIEW_CATEGORIES.find((c) => c.key === cat.category_key)?.label || cat.category_key;
		if (cat.status !== "completed") blockers.push(`${label} — ${STATUS_LABELS[cat.status]}`);
		if (activitiesByCategory) {
			const acts = activitiesByCategory[cat.id] || [];
			for (const act of acts) if (act.status !== "completed") blockers.push(`${label} › ${act.name} — ${STATUS_LABELS[act.status]}`);
		}
	}
	return {
		allowed: blockers.length === 0,
		blockers
	};
}
function validateCostingToQuoteReady(categories, activitiesByCategory) {
	if (categories.length === 0) return {
		allowed: false,
		message: "Costing workflow has not been initialized. Please initialize and complete the required reviews before moving this RFQ to Quote Ready.",
		blockers: ["Costing Review Dashboard does not exist"]
	};
	if (categories.filter((c) => MANDATORY_FOR_QUOTE_READY.includes(c.category_key)).length === 0) return {
		allowed: false,
		message: "No mandatory review categories found. Please initialize a review template before moving this RFQ to Quote Ready.",
		blockers: ["No mandatory review categories initialized"]
	};
	const blockers = [];
	for (const cat of categories) {
		if (!cat.is_required) continue;
		const label = REVIEW_CATEGORIES.find((c) => c.key === cat.category_key)?.label || cat.category_key;
		if (cat.status !== "completed") blockers.push(`${label} — ${STATUS_LABELS[cat.status]}`);
		if (activitiesByCategory) {
			const acts = activitiesByCategory[cat.id] || [];
			for (const act of acts) if (act.status !== "completed") blockers.push(`${label} › ${act.name} — ${STATUS_LABELS[act.status]}`);
		}
	}
	const mgmt = categories.find((c) => c.category_key === "management");
	if (!mgmt) blockers.push("Management Approval — not initialized");
	else if (mgmt.status !== "completed") {
		if (!blockers.some((b) => b.startsWith("Management Approval"))) blockers.push(`Management Approval — ${STATUS_LABELS[mgmt.status]}`);
	}
	if (blockers.length > 0) return {
		allowed: false,
		message: "RFQ cannot be moved to Quote Ready. Complete all mandatory costing reviews and Management Approval first.",
		blockers
	};
	return {
		allowed: true,
		message: "",
		blockers: []
	};
}
/** Get category label by key */
function getCategoryLabel(key) {
	return REVIEW_CATEGORIES.find((c) => c.key === key)?.label || key;
}
/**
* Load ALL review categories and their activities for an RFQ in exactly 2 queries
* (eliminates the N+1 pattern of querying activities per category in a loop).
* Returns categories and a map of category_id → activities[].
*/
async function loadCostingReviewData(db, rfqId) {
	const categories = (await db.prepare("SELECT id, rfq_id, category_key, status, is_required, sort_order, assigned_department, completed_date, remarks FROM rfq_review_categories WHERE rfq_id = ? ORDER BY sort_order").bind(rfqId).all()).results || [];
	const activitiesByCategory = {};
	if (categories.length > 0) {
		const actResult = await db.prepare(`SELECT a.id, a.review_category_id, a.name, a.status, a.sort_order, a.completed_date FROM rfq_review_activities a
       JOIN rfq_review_categories c ON a.review_category_id = c.id
       WHERE c.rfq_id = ?
       ORDER BY a.review_category_id, a.sort_order`).bind(rfqId).all();
		for (const act of actResult.results || []) {
			if (!activitiesByCategory[act.review_category_id]) activitiesByCategory[act.review_category_id] = [];
			activitiesByCategory[act.review_category_id].push(act);
		}
	}
	for (const cat of categories) if (!activitiesByCategory[cat.id]) activitiesByCategory[cat.id] = [];
	return {
		categories,
		activitiesByCategory
	};
}
//#endregion
export { costing_workflow_exports as a, computeCompletion as i, REVIEW_CATEGORIES as n, getCategoryLabel as o, canTransitionToQuoteReady as r, loadCostingReviewData as s, DEFAULT_SUB_ACTIVITIES as t };
