globalThis.process ??= {};
globalThis.process.env ??= {};
import { m as resolveAccessType, t as ACCESS_TYPE_LABELS } from "./rbac_CovylN5n.mjs";
import { l as todayIST } from "./rfq-filters_D9WueRMs.mjs";
import { n as STAGE_OWNER_ACCESS_TYPE_MAP } from "./ownership-matrix_B9DSUfQ7.mjs";
//#region src/lib/work-queue.ts
function computeSla(remainingDays, priority) {
	if (remainingDays === null) return "On Track";
	if (remainingDays < -7 && priority === "critical") return "Critical";
	if (remainingDays < 0) return "Overdue";
	if (remainingDays === 0) return "Due Today";
	if (remainingDays === 1) return "Due Tomorrow";
	if (remainingDays <= 3) return "At Risk";
	return "On Track";
}
var STAGE_TO_ACCESS = STAGE_OWNER_ACCESS_TYPE_MAP;
var NON_QUEUE_STAGES = /* @__PURE__ */ new Set([
	"new",
	"rfq_received",
	"won",
	"lost",
	"cancelled",
	"archived"
]);
var STAGE_ACTION_LABEL = {
	reviewing: "Start Product Development Review",
	rfq_preparation: "Start Product Development Review",
	parallel_review: "Manage Reviews",
	department_reviews: "Manage Reviews",
	consolidation: "Consolidation",
	development_consolidation: "Consolidation",
	costing: "Prepare Pricing",
	pricing_review: "Prepare Pricing",
	management_review: "Management Approval",
	quote_ready: "Generate Quotation",
	quote_sent: "Record Customer Decision",
	quote_submitted: "Record Customer Decision"
};
var LEGACY_PARALLEL_REVIEW_ACCESS_TYPES = /* @__PURE__ */ new Set([
	"manufacturing_engineering",
	"tool_engineering",
	"material",
	"sourcing"
]);
/**
* Check if a given access_type corresponds to a parallel review department.
* Queries the workflow template to determine this dynamically.
* Falls back to legacy set if template query fails.
* P1-06: Accepts optional pre-fetched template steps to avoid redundant DB query.
*/
async function isParallelReviewAccessType(db, companyId, accessType, steps) {
	try {
		if (steps && steps.length > 0) {
			if (steps.some((s) => s.is_parallel === 1 && s.department_name.toLowerCase().replace(/\s+/g, "_") === accessType)) return true;
			return LEGACY_PARALLEL_REVIEW_ACCESS_TYPES.has(accessType);
		}
		const result = await db.prepare(`SELECT COUNT(*) as cnt FROM workflow_template_steps wts
       JOIN workflow_templates wt ON wts.template_id = wt.id
       WHERE wt.company_id = ? AND wt.is_active = 1 AND wts.is_parallel = 1
         AND LOWER(REPLACE(wts.department_name, ' ', '_')) = ?`).bind(companyId, accessType).first();
		if (result && result.cnt > 0) return true;
		return LEGACY_PARALLEL_REVIEW_ACCESS_TYPES.has(accessType);
	} catch {
		return LEGACY_PARALLEL_REVIEW_ACCESS_TYPES.has(accessType);
	}
}
async function loadWorkQueue(db, user, steps) {
	if (!user.company_id) return [];
	const accessType = resolveAccessType(user);
	const today = todayIST();
	if (await isParallelReviewAccessType(db, user.company_id, accessType, steps)) return loadParallelReviewQueue(db, user, accessType, today, steps);
	const ownedStatuses = Object.entries(STAGE_TO_ACCESS).filter(([stage, at]) => at === accessType && !NON_QUEUE_STAGES.has(stage)).map(([stage]) => stage);
	if (ownedStatuses.length === 0 && accessType !== "admin") return loadTemplateSequentialQueue(db, user, accessType, today);
	let sql;
	let binds;
	if (accessType === "admin") {
		sql = `SELECT r.id, r.rfq_number, r.part_name, r.priority, r.status, COALESCE(r.total_quote_value, r.estimated_value) as estimated_value, r.currency_code,
              r.quote_submission_due_date, r.updated_at, r.created_at,
              c.company_name as customer_name, p.project_name as project_name
            FROM rfqs r
            LEFT JOIN customers c ON r.customer_id = c.id
            LEFT JOIN projects p ON r.project_id = p.id
            WHERE r.company_id = ? AND COALESCE(r.is_draft,0) = 0 AND r.status NOT IN ('won','lost','cancelled','archived')
            ORDER BY r.updated_at DESC LIMIT 100`;
		binds = [user.company_id];
	} else {
		sql = `SELECT r.id, r.rfq_number, r.part_name, r.priority, r.status, COALESCE(r.total_quote_value, r.estimated_value) as estimated_value, r.currency_code,
              r.quote_submission_due_date, r.updated_at, r.created_at,
              c.company_name as customer_name, p.project_name as project_name
            FROM rfqs r
            LEFT JOIN customers c ON r.customer_id = c.id
            LEFT JOIN projects p ON r.project_id = p.id
            WHERE r.company_id = ? AND COALESCE(r.is_draft,0) = 0 AND r.status IN (${ownedStatuses.map(() => "?").join(",")})
            ORDER BY r.updated_at DESC LIMIT 100`;
		binds = [user.company_id, ...ownedStatuses];
	}
	const { results } = await db.prepare(sql).bind(...binds).all();
	if (!results || results.length === 0) return [];
	let stageEntryMap = {};
	try {
		const rfqIds = results.map((r) => r.id);
		if (rfqIds.length > 0) {
			const histRes = await db.prepare(`SELECT rfq_id, MAX(changed_at) as entered_at FROM rfq_status_history
         WHERE company_id = ? AND rfq_id IN (${rfqIds.map(() => "?").join(",")})
         GROUP BY rfq_id`).bind(user.company_id, ...rfqIds).all();
			for (const h of histRes.results || []) stageEntryMap[h.rfq_id] = h.entered_at;
		}
	} catch {}
	const items = results.map((r) => {
		const targetDate = r.quote_submission_due_date || null;
		const enteredAt = stageEntryMap[r.id] || r.updated_at || r.created_at;
		const enteredDate = enteredAt ? enteredAt.slice(0, 10) : today;
		const daysInDept = Math.max(0, Math.floor(((/* @__PURE__ */ new Date(today + "T00:00:00Z")).getTime() - (/* @__PURE__ */ new Date(enteredDate + "T00:00:00Z")).getTime()) / 864e5));
		let remainingDays = null;
		if (targetDate) {
			const td = targetDate.slice(0, 10);
			remainingDays = Math.floor(((/* @__PURE__ */ new Date(td + "T00:00:00Z")).getTime() - (/* @__PURE__ */ new Date(today + "T00:00:00Z")).getTime()) / 864e5);
		}
		const sla = computeSla(remainingDays, r.priority || "medium");
		return {
			id: r.id,
			rfq_number: r.rfq_number,
			customer_name: r.customer_name,
			project_name: r.project_name,
			part_name: r.part_name,
			priority: r.priority || "medium",
			status: r.status,
			action_required: STAGE_ACTION_LABEL[r.status] || "Review",
			days_in_department: daysInDept,
			remaining_days: remainingDays,
			target_date: targetDate ? targetDate.slice(0, 10) : null,
			sla,
			estimated_value: r.estimated_value ? Number(r.estimated_value) : null,
			currency_code: r.currency_code || "INR",
			has_unread_comments: false,
			has_attachments: false,
			revision_pending: false,
			waiting_customer: false,
			escalated: false
		};
	});
	const PRIORITY_WEIGHT = {
		critical: 4,
		high: 3,
		medium: 2,
		low: 1
	};
	const SLA_WEIGHT = {
		"Critical": 7,
		"Overdue": 6,
		"Due Today": 5,
		"Due Tomorrow": 4,
		"At Risk": 3,
		"Blocked": 2,
		"Waiting Customer": 1,
		"Waiting Another Department": 1,
		"On Track": 0
	};
	items.sort((a, b) => {
		const slaD = (SLA_WEIGHT[b.sla] || 0) - (SLA_WEIGHT[a.sla] || 0);
		if (slaD !== 0) return slaD;
		const pD = (PRIORITY_WEIGHT[b.priority] || 0) - (PRIORITY_WEIGHT[a.priority] || 0);
		if (pD !== 0) return pD;
		const vD = (b.estimated_value || 0) - (a.estimated_value || 0);
		if (vD !== 0) return vD;
		return b.days_in_department - a.days_in_department;
	});
	return items;
}
async function loadTemplateSequentialQueue(db, user, accessType, today) {
	if (!user.company_id) return [];
	const sql = `
    SELECT r.id, r.rfq_number, r.part_name, r.priority, r.status,
           COALESCE(r.total_quote_value, r.estimated_value) as estimated_value, r.currency_code,
           r.quote_submission_due_date, r.updated_at, r.created_at,
           c.company_name as customer_name, p.project_name as project_name,
           COALESCE(rs.stage_name, wts.department_name) as step_department
    FROM workflow_instances wi
    JOIN workflow_template_steps wts ON wi.current_step_id = wts.id
    JOIN rfqs r ON wi.rfq_id = r.id
    LEFT JOIN customers c ON r.customer_id = c.id
    LEFT JOIN projects p ON r.project_id = p.id
    LEFT JOIN rfq_workflow_stages rs
      ON rs.rfq_id = wi.rfq_id AND rs.company_id = wi.company_id
      AND (rs.workflow_template_step_id = wi.current_step_id OR rs.stage_sequence = wi.current_sequence)
    WHERE wi.company_id = ? AND wi.status = 'active'
      AND LOWER(REPLACE(COALESCE(rs.stage_name, wts.department_name), ' ', '_')) = ?
      AND r.status NOT IN ('won','lost','cancelled','archived','completed')
      AND COALESCE(r.is_draft, 0) = 0
    GROUP BY r.id
    ORDER BY r.updated_at DESC
    LIMIT 100`;
	let results;
	try {
		results = (await db.prepare(sql).bind(user.company_id, accessType).all()).results || [];
	} catch {
		return [];
	}
	if (results.length === 0) return [];
	const items = results.map((r) => {
		const targetDate = r.quote_submission_due_date || null;
		const enteredDate = (r.updated_at || r.created_at || today).slice(0, 10);
		const daysInDept = Math.max(0, Math.floor(((/* @__PURE__ */ new Date(today + "T00:00:00Z")).getTime() - (/* @__PURE__ */ new Date(enteredDate + "T00:00:00Z")).getTime()) / 864e5));
		let remainingDays = null;
		if (targetDate) {
			const td = targetDate.slice(0, 10);
			remainingDays = Math.floor(((/* @__PURE__ */ new Date(td + "T00:00:00Z")).getTime() - (/* @__PURE__ */ new Date(today + "T00:00:00Z")).getTime()) / 864e5);
		}
		const sla = computeSla(remainingDays, r.priority || "medium");
		const deptLabel = (r.step_department || accessType).replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
		return {
			id: r.id,
			rfq_number: r.rfq_number,
			customer_name: r.customer_name,
			project_name: r.project_name,
			part_name: r.part_name,
			priority: r.priority || "medium",
			status: r.status,
			action_required: `Review ${deptLabel}`,
			days_in_department: daysInDept,
			remaining_days: remainingDays,
			target_date: targetDate ? targetDate.slice(0, 10) : null,
			sla,
			estimated_value: r.estimated_value ? Number(r.estimated_value) : null,
			currency_code: r.currency_code || "INR",
			has_unread_comments: false,
			has_attachments: false,
			revision_pending: false,
			waiting_customer: false,
			escalated: false
		};
	});
	const PRIORITY_WEIGHT = {
		critical: 4,
		high: 3,
		medium: 2,
		low: 1
	};
	const SLA_WEIGHT = {
		"Critical": 7,
		"Overdue": 6,
		"Due Today": 5,
		"Due Tomorrow": 4,
		"At Risk": 3,
		"Blocked": 2,
		"Waiting Customer": 1,
		"Waiting Another Department": 1,
		"On Track": 0
	};
	items.sort((a, b) => {
		const slaD = (SLA_WEIGHT[b.sla] || 0) - (SLA_WEIGHT[a.sla] || 0);
		if (slaD !== 0) return slaD;
		const pD = (PRIORITY_WEIGHT[b.priority] || 0) - (PRIORITY_WEIGHT[a.priority] || 0);
		if (pD !== 0) return pD;
		const vD = (b.estimated_value || 0) - (a.estimated_value || 0);
		if (vD !== 0) return vD;
		return b.days_in_department - a.days_in_department;
	});
	return items;
}
/** Action labels for department task statuses */
var DEPT_TASK_ACTION_LABEL = {
	manufacturing_engineering: {
		assigned: "Manufacturing Feasibility Review",
		in_progress: "Complete Mfg Review"
	},
	tool_engineering: {
		assigned: "Tool Feasibility Review",
		in_progress: "Complete Tool Review"
	},
	material: {
		assigned: "Material Availability Review",
		in_progress: "Complete Material Review"
	},
	sourcing: {
		assigned: "Collect Supplier Quotes",
		in_progress: "Complete Sourcing Review"
	}
};
/**
* Generate action labels dynamically from department name and task status.
* Works for ANY department configured in the workflow template.
*
* The legacy DEPT_TASK_ACTION_LABEL above is kept for backward compatibility
* (manufacturing companies see identical labels). For any department NOT in
* the legacy map, labels are generated dynamically.
*/
function getDeptTaskActionLabel(accessType, taskStatus, departmentLabel) {
	const legacyLabels = DEPT_TASK_ACTION_LABEL[accessType];
	if (legacyLabels && legacyLabels[taskStatus]) return legacyLabels[taskStatus];
	const deptName = departmentLabel || accessType.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
	switch (taskStatus) {
		case "assigned": return `Review ${deptName}`;
		case "in_progress": return `Complete ${deptName} Review`;
		default: return `Review ${deptName}`;
	}
}
async function loadParallelReviewQueue(db, user, accessType, today, steps) {
	let departmentLabel;
	try {
		if (user.company_id) {
			const { getDepartmentLabel } = await import("./template-service_BnaU4rYa.mjs").then((n) => n.g);
			departmentLabel = await getDepartmentLabel(db, user.company_id, accessType, steps);
		}
	} catch {}
	const { results } = await db.prepare(`
    SELECT dt.id as task_id, dt.rfq_id, dt.status as task_status, dt.target_date,
           dt.assigned_date, dt.created_at as task_created_at, dt.updated_at as task_updated_at,
           r.id, r.rfq_number, r.part_name, r.priority, r.status as rfq_status,
           r.estimated_value, r.currency_code, r.quote_submission_due_date,
           r.updated_at, r.created_at,
           c.company_name as customer_name, p.project_name as project_name
    FROM rfq_department_tasks dt
    JOIN rfqs r ON dt.rfq_id = r.id
    LEFT JOIN customers c ON r.customer_id = c.id
    LEFT JOIN projects p ON r.project_id = p.id
    WHERE dt.assigned_to = ? AND dt.status IN ('assigned','in_progress')
    ORDER BY
      CASE WHEN dt.target_date < ? THEN 0
           WHEN dt.target_date = ? THEN 1
           WHEN r.priority = 'critical' THEN 2
           WHEN r.priority = 'high' THEN 3
           ELSE 4 END,
      dt.created_at ASC
    LIMIT 100`).bind(user.id, today, today).all();
	if (!results || results.length === 0) return [];
	const items = results.map((r) => {
		const targetDate = r.target_date || r.quote_submission_due_date || null;
		const enteredAt = r.assigned_date || r.task_created_at || r.created_at;
		const enteredDate = enteredAt ? enteredAt.slice(0, 10) : today;
		const daysInDept = Math.max(0, Math.floor(((/* @__PURE__ */ new Date(today + "T00:00:00Z")).getTime() - (/* @__PURE__ */ new Date(enteredDate + "T00:00:00Z")).getTime()) / 864e5));
		let remainingDays = null;
		if (targetDate) {
			const td = targetDate.slice(0, 10);
			remainingDays = Math.floor(((/* @__PURE__ */ new Date(td + "T00:00:00Z")).getTime() - (/* @__PURE__ */ new Date(today + "T00:00:00Z")).getTime()) / 864e5);
		}
		const sla = computeSla(remainingDays, r.priority || "medium");
		return {
			id: r.rfq_id,
			rfq_number: r.rfq_number,
			customer_name: r.customer_name,
			project_name: r.project_name,
			part_name: r.part_name,
			priority: r.priority || "medium",
			status: r.task_status,
			action_required: getDeptTaskActionLabel(accessType, r.task_status, departmentLabel),
			days_in_department: daysInDept,
			remaining_days: remainingDays,
			target_date: targetDate ? targetDate.slice(0, 10) : null,
			sla,
			estimated_value: r.estimated_value ? Number(r.estimated_value) : null,
			currency_code: r.currency_code || "INR",
			has_unread_comments: false,
			has_attachments: false,
			revision_pending: false,
			waiting_customer: false,
			escalated: false
		};
	});
	const PRIORITY_WEIGHT = {
		critical: 4,
		high: 3,
		medium: 2,
		low: 1
	};
	const SLA_WEIGHT = {
		"Critical": 7,
		"Overdue": 6,
		"Due Today": 5,
		"Due Tomorrow": 4,
		"At Risk": 3,
		"Blocked": 2,
		"Waiting Customer": 1,
		"Waiting Another Department": 1,
		"On Track": 0
	};
	items.sort((a, b) => {
		const slaD = (SLA_WEIGHT[b.sla] || 0) - (SLA_WEIGHT[a.sla] || 0);
		if (slaD !== 0) return slaD;
		const pD = (PRIORITY_WEIGHT[b.priority] || 0) - (PRIORITY_WEIGHT[a.priority] || 0);
		if (pD !== 0) return pD;
		const vD = (b.estimated_value || 0) - (a.estimated_value || 0);
		if (vD !== 0) return vD;
		return b.days_in_department - a.days_in_department;
	});
	return items;
}
var PRIORITY_BADGES = {
	critical: "bg-red-600/20 text-red-300",
	high: "bg-orange-500/15 text-orange-400",
	medium: "bg-yellow-500/15 text-yellow-400",
	low: "bg-gray-500/15 text-gray-400"
};
/**
* Resolve the display label for a user's department.
* Queries the workflow template first; falls back to ACCESS_TYPE_LABELS
* for system roles, and finally formats the raw code as title case.
*
* This replaces the queue page's direct ACCESS_TYPE_LABELS[accessType] lookup
* with a template-aware resolution that works for dynamic departments.
*/
async function getDepartmentDisplayLabel(db, companyId, accessType, steps) {
	const staticLabel = ACCESS_TYPE_LABELS[accessType];
	if (staticLabel) return staticLabel;
	try {
		const { getDepartmentLabel } = await import("./template-service_BnaU4rYa.mjs").then((n) => n.g);
		return await getDepartmentLabel(db, companyId, accessType, steps);
	} catch {
		return accessType.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
	}
}
//#endregion
export { loadWorkQueue as i, computeSla as n, getDepartmentDisplayLabel as r, PRIORITY_BADGES as t };
