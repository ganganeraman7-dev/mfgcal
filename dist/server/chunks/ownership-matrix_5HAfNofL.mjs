globalThis.process ??= {};
globalThis.process.env ??= {};
//#region src/lib/workflow/ownership-matrix.ts
/**
* THE MATRIX. One entry per canonical stage.
*
* Ownership notes that encode the approved workflow:
*  - `quote_ready` (Submit Quote → customer) is owned by CUSTOMER PRICING, not
*    Business Development. Sending the quotation is a Customer Pricing duty.
*  - `quote_sent` (record customer decision: won/lost) is owned by Business
*    Development, who owns the customer relationship.
*/
var WORKFLOW_MATRIX = {
	new: {
		stage: "new",
		label: "Business Development",
		ownerAccessType: "business_development",
		ownerLabel: "Business Development",
		actions: [{
			id: "advance_reviewing",
			label: "Assign to Product Development",
			targetStatus: "reviewing",
			style: "primary"
		}],
		next: ["reviewing"]
	},
	reviewing: {
		stage: "reviewing",
		label: "Product Development",
		ownerAccessType: "product_development",
		ownerLabel: "Product Development",
		actions: [{
			id: "advance_parallel",
			label: "Send to Department Review",
			targetStatus: "parallel_review",
			style: "primary"
		}],
		next: ["parallel_review", "management_review"]
	},
	parallel_review: {
		stage: "parallel_review",
		label: "Parallel Department Review",
		ownerAccessType: "product_development",
		ownerLabel: "Parallel Department Review",
		actions: [],
		next: ["consolidation"]
	},
	consolidation: {
		stage: "consolidation",
		label: "PD Consolidation",
		ownerAccessType: "product_development",
		ownerLabel: "Product Development",
		actions: [{
			id: "advance_costing",
			label: "Send to Customer Pricing",
			targetStatus: "costing",
			style: "primary"
		}],
		next: ["costing"]
	},
	costing: {
		stage: "costing",
		label: "Customer Pricing",
		ownerAccessType: "customer_pricing",
		ownerLabel: "Customer Pricing",
		actions: [{
			id: "advance_mgmt",
			label: "Send for Management Review",
			targetStatus: "management_review",
			style: "primary"
		}],
		next: ["management_review"]
	},
	management_review: {
		stage: "management_review",
		label: "Management Review",
		ownerAccessType: "management",
		ownerLabel: "Management",
		actions: [
			{
				id: "approve",
				label: "✓ Approve",
				targetStatus: "quote_ready",
				style: "success"
			},
			{
				id: "reject",
				label: "↩ Send Back to Pricing",
				targetStatus: "costing",
				style: "warning"
			},
			{
				id: "send_back_pd",
				label: "↩ Send Back to Product Dev",
				targetStatus: "reviewing",
				style: "warning"
			}
		],
		next: [
			"quote_ready",
			"costing",
			"reviewing"
		]
	},
	quote_ready: {
		stage: "quote_ready",
		label: "Quote Ready",
		ownerAccessType: "customer_pricing",
		ownerLabel: "Customer Pricing",
		actions: [{
			id: "submit_quote",
			label: "📤 Submit Quote",
			targetStatus: "quote_sent",
			style: "primary"
		}],
		next: ["quote_sent"]
	},
	quote_sent: {
		stage: "quote_sent",
		label: "Quote Submitted",
		ownerAccessType: "business_development",
		ownerLabel: "Business Development",
		actions: [{
			id: "mark_won",
			label: "🏆 Mark Won",
			targetStatus: "won",
			style: "success"
		}, {
			id: "mark_lost",
			label: "✕ Mark Lost",
			targetStatus: "lost",
			style: "danger"
		}],
		next: [
			"won",
			"lost",
			"cancelled"
		]
	},
	won: {
		stage: "won",
		label: "Won",
		ownerAccessType: "business_development",
		ownerLabel: "Business Development",
		actions: [],
		next: ["archived"]
	},
	lost: {
		stage: "lost",
		label: "Lost",
		ownerAccessType: "business_development",
		ownerLabel: "Business Development",
		actions: [],
		next: ["archived"]
	},
	cancelled: {
		stage: "cancelled",
		label: "Cancelled",
		ownerAccessType: "business_development",
		ownerLabel: "Business Development",
		actions: [],
		next: ["archived"]
	},
	archived: {
		stage: "archived",
		label: "Archived",
		ownerAccessType: "business_development",
		ownerLabel: "Business Development",
		actions: [],
		next: []
	}
};
Object.keys(WORKFLOW_MATRIX);
/**
* Legacy / refactor-era status values mapped onto their canonical stage so that
* older rows and alternate naming resolve to the same ownership rules.
*/
var STAGE_ALIASES = {
	rfq_received: "new",
	rfq_preparation: "reviewing",
	department_reviews: "parallel_review",
	development_consolidation: "consolidation",
	pricing_review: "costing",
	quote_preparation: "quote_ready",
	quote_submitted: "quote_sent"
};
/**
* Build a record keyed by BOTH canonical stages and their legacy aliases,
* picking a value from each stage definition. Used to derive the lookup maps
* consumed by the permission engine, work-queue scoper and pipeline engine.
*/
function expand(pick) {
	const out = {};
	for (const [key, def] of Object.entries(WORKFLOW_MATRIX)) out[key] = pick(def);
	for (const [alias, canonical] of Object.entries(STAGE_ALIASES)) {
		const def = WORKFLOW_MATRIX[canonical];
		if (def) out[alias] = pick(def);
	}
	return out;
}
/** status (canonical + alias) → owning access_type. */
var STAGE_OWNER_ACCESS_TYPE_MAP = expand((s) => s.ownerAccessType);
expand((s) => s.ownerLabel);
/** status (canonical + alias) → available actions. */
var STAGE_ACTIONS_MAP = expand((s) => s.actions);
//#endregion
export { WORKFLOW_MATRIX as i, STAGE_ALIASES as n, STAGE_OWNER_ACCESS_TYPE_MAP as r, STAGE_ACTIONS_MAP as t };
