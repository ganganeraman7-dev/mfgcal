globalThis.process ??= {};
globalThis.process.env ??= {};
import { i as loadWorkQueue, n as computeSla } from "./work-queue_589Dxq3Y.mjs";
//#region src/lib/work-queue/work-queue-engine.ts
var PRIORITY_WEIGHT = {
	critical: 4,
	high: 3,
	medium: 2,
	low: 1
};
var SLA_WEIGHT = {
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
var WorkQueueEngine = class {
	providers = /* @__PURE__ */ new Map();
	/**
	* Register a provider with the engine.
	* Throws if a provider with the same id is already registered.
	* Adding a provider NEVER modifies existing aggregation logic.
	*/
	registerProvider(provider) {
		if (this.providers.has(provider.id)) throw new Error(`WorkQueueEngine: Provider with id "${provider.id}" is already registered. Duplicate registration is not allowed.`);
		this.providers.set(provider.id, provider);
	}
	/**
	* Returns all registered providers, sorted by priority (lowest first = highest priority).
	*/
	getProviders() {
		return Array.from(this.providers.values()).sort((a, b) => a.priority - b.priority);
	}
	/**
	* Check if a provider with the given id is registered.
	*/
	hasProvider(id) {
		return this.providers.has(id);
	}
	/**
	* Primary entry point — all consumers call this.
	*
	* 1. Validates context
	* 2. Determines active providers (based on options.source filter + scope support)
	* 3. Executes ALL active providers in parallel
	* 4. Merges results into single array
	* 5. Applies filters
	* 6. Applies sort
	* 7. Computes summary (from full filtered set, pre-pagination)
	* 8. Applies pagination
	* 9. Returns { items, pagination, summary }
	*/
	async execute(context, options = {}) {
		this.validateContext(context);
		const active = this.resolveActiveProviders(context, options);
		const results = await Promise.allSettled(active.map((p) => p.getWork(context)));
		const merged = [];
		for (const result of results) if (result.status === "fulfilled") merged.push(...result.value);
		const filtered = this.applyFilters(merged, options);
		const sorted = this.applySort(filtered, options.sort || "urgency", options.sort_dir || "asc");
		const summary = this.computeSummary(sorted);
		const page = Math.max(1, options.page ?? 1);
		const perPage = Math.min(100, Math.max(1, options.per_page ?? 25));
		const totalItems = sorted.length;
		const totalPages = Math.max(1, Math.ceil(totalItems / perPage));
		const startIndex = (page - 1) * perPage;
		return {
			items: sorted.slice(startIndex, startIndex + perPage),
			pagination: {
				page,
				per_page: perPage,
				total_items: totalItems,
				total_pages: totalPages
			},
			summary
		};
	}
	validateContext(context) {
		if (!context.company_id) throw new Error("WorkQueueEngine: company_id is required in context.");
		if (!context.scope) throw new Error("WorkQueueEngine: scope is required in context.");
		if ([
			"user",
			"approver",
			"external"
		].includes(context.scope) && !context.user_id) throw new Error(`WorkQueueEngine: user_id is required for scope "${context.scope}".`);
		if (["team", "department"].includes(context.scope) && !context.department_id) throw new Error(`WorkQueueEngine: department_id is required for scope "${context.scope}".`);
	}
	resolveActiveProviders(context, options) {
		const allProviders = this.getProviders();
		let candidates;
		if (options.source && options.source !== "all") {
			const provider = this.providers.get(options.source);
			candidates = provider ? [provider] : [];
		} else candidates = allProviders;
		return candidates.filter((p) => p.supportsScope(context.scope));
	}
	applyFilters(items, options) {
		let result = items;
		if (options.source && options.source !== "all") result = result.filter((item) => item.source === options.source);
		if (options.status && options.status !== "all") result = this.applyStatusFilter(result, options.status);
		if (options.priority) result = result.filter((item) => item.priority === options.priority);
		if (options.project_id) result = result.filter((item) => item.project_id === options.project_id);
		if (options.department_id) result = result.filter((item) => item.department === options.department_id);
		if (options.search && options.search.trim().length > 0) {
			const term = options.search.trim().toLowerCase();
			result = result.filter((item) => item.title.toLowerCase().includes(term) || item.subtitle.toLowerCase().includes(term) || item.description.toLowerCase().includes(term) || item.project_name && item.project_name.toLowerCase().includes(term) || item.project_number && item.project_number.toLowerCase().includes(term) || item.customer_name && item.customer_name.toLowerCase().includes(term));
		}
		return result;
	}
	applyStatusFilter(items, status) {
		const today = (/* @__PURE__ */ new Date()).toISOString().slice(0, 10);
		const weekFromNow = new Date(Date.now() + 10080 * 60 * 1e3).toISOString().slice(0, 10);
		switch (status) {
			case "active": return items.filter((item) => [
				"not_started",
				"in_progress",
				"assigned",
				"reviewing",
				"pending"
			].includes(item.status) || item.requires_action);
			case "overdue": return items.filter((item) => item.due_date !== null && item.due_date < today);
			case "due_today": return items.filter((item) => item.due_date === today);
			case "due_this_week": return items.filter((item) => item.due_date !== null && item.due_date >= today && item.due_date <= weekFromNow);
			case "blocked": return items.filter((item) => item.status === "blocked");
			case "waiting": return items.filter((item) => item.status === "submitted" || item.status === "waiting_customer");
			case "submitted": return items.filter((item) => item.status === "submitted");
			default: return items;
		}
	}
	applySort(items, sort, sortDir) {
		const sorted = [...items];
		switch (sort) {
			case "urgency":
				sorted.sort(this.sortByUrgency);
				break;
			case "due_date":
				sorted.sort(this.sortByDueDate);
				if (sortDir === "desc") sorted.reverse();
				break;
			case "priority":
				sorted.sort(this.sortByPriority);
				if (sortDir === "desc") sorted.reverse();
				break;
			case "age":
				sorted.sort(this.sortByAge);
				if (sortDir === "desc") sorted.reverse();
				break;
			case "project":
				sorted.sort(this.sortByProject);
				if (sortDir === "desc") sorted.reverse();
				break;
		}
		return sorted;
	}
	sortByUrgency(a, b) {
		const slaD = (SLA_WEIGHT[b.sla] || 0) - (SLA_WEIGHT[a.sla] || 0);
		if (slaD !== 0) return slaD;
		const pD = (PRIORITY_WEIGHT[b.priority] || 0) - (PRIORITY_WEIGHT[a.priority] || 0);
		if (pD !== 0) return pD;
		if (a.source === "approval" && b.source !== "approval") return -1;
		if (b.source === "approval" && a.source !== "approval") return 1;
		if (a.due_date && b.due_date) {
			const dd = a.due_date.localeCompare(b.due_date);
			if (dd !== 0) return dd;
		}
		if (a.due_date && !b.due_date) return -1;
		if (!a.due_date && b.due_date) return 1;
		return b.age_days - a.age_days;
	}
	sortByDueDate(a, b) {
		if (a.due_date && !b.due_date) return -1;
		if (!a.due_date && b.due_date) return 1;
		if (!a.due_date && !b.due_date) return 0;
		return a.due_date.localeCompare(b.due_date);
	}
	sortByPriority(a, b) {
		return (PRIORITY_WEIGHT[b.priority] || 0) - (PRIORITY_WEIGHT[a.priority] || 0);
	}
	sortByAge(a, b) {
		return b.age_days - a.age_days;
	}
	sortByProject(a, b) {
		const aName = a.project_name || "";
		const bName = b.project_name || "";
		const nameCompare = aName.localeCompare(bName);
		if (nameCompare !== 0) return nameCompare;
		return this.sortByDueDate(a, b);
	}
	computeSummary(items) {
		const today = (/* @__PURE__ */ new Date()).toISOString().slice(0, 10);
		const weekFromNow = new Date(Date.now() + 10080 * 60 * 1e3).toISOString().slice(0, 10);
		const summary = {
			total: items.length,
			overdue: 0,
			due_today: 0,
			due_this_week: 0,
			blocked: 0,
			pending_approvals: 0,
			rfq_items: 0,
			project_activities: 0,
			submitted_awaiting: 0
		};
		for (const item of items) {
			if (item.source === "rfq") summary.rfq_items++;
			if (item.source === "project_activity") summary.project_activities++;
			if (item.source === "approval") summary.pending_approvals++;
			if (item.due_date && item.due_date < today) summary.overdue++;
			if (item.due_date === today) summary.due_today++;
			if (item.due_date && item.due_date >= today && item.due_date <= weekFromNow) summary.due_this_week++;
			if (item.status === "blocked") summary.blocked++;
			if (item.status === "submitted") summary.submitted_awaiting++;
		}
		return summary;
	}
};
//#endregion
//#region src/lib/work-queue/providers/rfq-provider.ts
/** Priority mapping for items that don't specify priority */
var DEFAULT_PRIORITY$1 = "medium";
/** Valid priorities for type narrowing */
var VALID_PRIORITIES$1 = /* @__PURE__ */ new Set([
	"critical",
	"high",
	"medium",
	"low"
]);
/**
* Normalize a QueueItem (from existing work-queue.ts) into UnifiedWorkItem.
*
* This is the ONLY place where QueueItem → UnifiedWorkItem transformation occurs.
* All consumers receive UnifiedWorkItem — never raw QueueItem.
*/
function normalizeRfqItem(item) {
	const priority = VALID_PRIORITIES$1.has(item.priority) ? item.priority : DEFAULT_PRIORITY$1;
	const indicators = {
		has_attachments: item.has_attachments || false,
		has_comments: item.has_unread_comments || false,
		evidence_status: null,
		approval_status: null
	};
	return {
		id: `work_rfq_${item.id}`,
		source: "rfq",
		source_id: item.id,
		title: item.rfq_number,
		subtitle: item.part_name || item.project_name || "",
		description: item.action_required || "Review",
		project_name: item.project_name || null,
		project_number: null,
		project_id: null,
		customer_name: item.customer_name || null,
		department: null,
		priority,
		status: item.status,
		status_label: item.action_required || formatRfqStatusLabel(item.status),
		due_date: item.target_date || null,
		remaining_days: item.remaining_days,
		sla: item.sla,
		age_days: item.days_in_department,
		requires_action: true,
		action_label: getActionLabel(item.status),
		action_href: `/workspace/rfqs/${item.id}/`,
		indicators,
		metadata: {
			rfq_number: item.rfq_number,
			estimated_value: item.estimated_value,
			currency_code: item.currency_code || "INR",
			revision_pending: item.revision_pending || false,
			waiting_customer: item.waiting_customer || false,
			escalated: item.escalated || false
		}
	};
}
/**
* Derive a human-readable status label from the RFQ status code.
*/
function formatRfqStatusLabel(status) {
	return {
		reviewing: "Awaiting Review",
		rfq_preparation: "RFQ Preparation",
		parallel_review: "Under Department Reviews",
		department_reviews: "Under Department Reviews",
		consolidation: "Consolidation Pending",
		development_consolidation: "Consolidation Pending",
		costing: "Pricing Required",
		pricing_review: "Pricing Required",
		management_review: "Awaiting Management Approval",
		quote_ready: "Generate Quotation",
		quote_sent: "Awaiting Customer Decision",
		quote_submitted: "Awaiting Customer Decision",
		assigned: "Assigned for Review",
		in_progress: "In Progress"
	}[status] || status.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
}
/**
* Determine the action button label based on RFQ status.
*/
function getActionLabel(status) {
	return {
		reviewing: "Review",
		rfq_preparation: "Review",
		parallel_review: "Manage Reviews",
		department_reviews: "Manage Reviews",
		consolidation: "Consolidate",
		development_consolidation: "Consolidate",
		costing: "Prepare Pricing",
		pricing_review: "Prepare Pricing",
		management_review: "Approve",
		quote_ready: "Generate Quote",
		quote_sent: "Record Decision",
		quote_submitted: "Record Decision",
		assigned: "Start Review",
		in_progress: "Continue Review"
	}[status] || "Open";
}
var rfqProvider = {
	id: "rfq",
	label: "RFQ Items",
	priority: 10,
	supportsScope(scope) {
		return scope !== "external" && scope !== "approver";
	},
	async getWork(context) {
		const db = context.db;
		if (!db) return [];
		if (!context.company_id) return [];
		try {
			const user = {
				id: context.user_id || "",
				company_id: context.company_id,
				access_type: context.access_type || null
			};
			let queueItems;
			switch (context.scope) {
				case "user":
				case "team":
					if (!context.user_id) return [];
					queueItems = await loadWorkQueue(db, user);
					break;
				case "department":
					if (!context.department_id) return [];
					queueItems = await loadWorkQueue(db, {
						id: context.user_id || "system",
						company_id: context.company_id,
						access_type: context.access_type || null
					});
					break;
				case "company":
					queueItems = await loadWorkQueue(db, {
						id: context.user_id || "system",
						company_id: context.company_id,
						access_type: "admin"
					});
					break;
				default: return [];
			}
			return queueItems.map(normalizeRfqItem);
		} catch (error) {
			console.error("[RFQ Provider] Failed to load work items:", error);
			return [];
		}
	}
};
//#endregion
//#region src/lib/work-queue/providers/project-provider.ts
/** Active statuses that represent actionable work */
var ACTIVE_STATUSES = [
	"not_started",
	"in_progress",
	"submitted",
	"blocked"
];
/** Statuses placeholder string for SQL IN clause */
var ACTIVE_STATUS_PLACEHOLDERS = ACTIVE_STATUSES.map(() => "?").join(",");
/** Maximum items per query to cap memory usage */
var QUERY_LIMIT = 200;
/** Valid priorities for type narrowing */
var VALID_PRIORITIES = /* @__PURE__ */ new Set([
	"critical",
	"high",
	"medium",
	"low"
]);
/** Priority for items without explicit priority */
var DEFAULT_PRIORITY = "medium";
/**
* Get today's date in IST timezone as YYYY-MM-DD string.
*/
function todayIST() {
	return new Date((/* @__PURE__ */ new Date()).getTime() + 5.5 * 60 * 60 * 1e3).toISOString().slice(0, 10);
}
/**
* Calculate remaining days from today to a target date.
* Returns negative for overdue, 0 for today, positive for future.
*/
function calculateRemainingDays(targetDate, today) {
	if (!targetDate) return null;
	const target = targetDate.slice(0, 10);
	const diff = (/* @__PURE__ */ new Date(target + "T00:00:00Z")).getTime() - (/* @__PURE__ */ new Date(today + "T00:00:00Z")).getTime();
	return Math.floor(diff / 864e5);
}
/**
* Calculate age in days since a given date.
*/
function calculateAgeDays(sinceDate, today) {
	if (!sinceDate) return 0;
	const since = sinceDate.slice(0, 10);
	const diff = (/* @__PURE__ */ new Date(today + "T00:00:00Z")).getTime() - (/* @__PURE__ */ new Date(since + "T00:00:00Z")).getTime();
	return Math.max(0, Math.floor(diff / 864e5));
}
/**
* Normalize a raw ActivityRow into UnifiedWorkItem.
* Evidence status is injected separately after batch enrichment.
*/
function normalizeActivityItem(row, today, evidenceMap) {
	const priority = VALID_PRIORITIES.has(row.priority) ? row.priority : DEFAULT_PRIORITY;
	const remainingDays = calculateRemainingDays(row.planned_finish, today);
	const sla = computeSla(remainingDays, priority);
	const ageDays = calculateAgeDays(row.actual_start || row.updated_at, today);
	const evidence = evidenceMap.get(row.id);
	let evidenceStatus = null;
	if (evidence && evidence.required_total > 0) evidenceStatus = evidence.required_satisfied >= evidence.required_total ? "complete" : "incomplete";
	let approvalStatus = null;
	if (row.requires_approval === 1 && row.status === "submitted") approvalStatus = "pending";
	const indicators = {
		has_attachments: false,
		has_comments: false,
		evidence_status: evidenceStatus,
		approval_status: approvalStatus
	};
	const { actionLabel, requiresAction } = getActivityAction(row.status);
	return {
		id: `work_activity_${row.id}`,
		source: "project_activity",
		source_id: row.id,
		title: row.task_name,
		subtitle: `${row.project_number} · ${row.project_name}`,
		description: row.description || getActivityDescription(row.status, row.task_name),
		project_name: row.project_name,
		project_number: row.project_number,
		project_id: row.proj_id,
		customer_name: row.customer_name || null,
		department: row.department_name || null,
		priority,
		status: row.status,
		status_label: getStatusLabel(row.status),
		due_date: row.planned_finish ? row.planned_finish.slice(0, 10) : null,
		remaining_days: remainingDays,
		sla,
		age_days: ageDays,
		requires_action: requiresAction,
		action_label: actionLabel,
		action_href: `/workspace/projects/${row.proj_id}/activities/${row.id}/`,
		indicators,
		metadata: {
			task_code: row.task_code,
			progress_percentage: row.progress_percentage,
			category: row.category,
			evidence_progress: evidence ? `${evidence.required_satisfied}/${evidence.required_total}` : null,
			requires_approval: row.requires_approval === 1
		}
	};
}
/**
* Determine action label and whether action is required based on activity status.
*/
function getActivityAction(status) {
	switch (status) {
		case "not_started": return {
			actionLabel: "Start",
			requiresAction: true
		};
		case "in_progress": return {
			actionLabel: "Continue",
			requiresAction: true
		};
		case "submitted": return {
			actionLabel: "View",
			requiresAction: false
		};
		case "blocked": return {
			actionLabel: "Resolve",
			requiresAction: true
		};
		default: return {
			actionLabel: "Open",
			requiresAction: true
		};
	}
}
/**
* Get human-readable status label.
*/
function getStatusLabel(status) {
	return {
		not_started: "Not Started",
		in_progress: "In Progress",
		submitted: "Submitted for Approval",
		blocked: "Blocked",
		completed: "Completed",
		skipped: "Skipped"
	}[status] || status.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
}
/**
* Generate a description when none exists on the activity.
*/
function getActivityDescription(status, taskName) {
	switch (status) {
		case "not_started": return `Start working on ${taskName}`;
		case "in_progress": return `Continue working on ${taskName}`;
		case "submitted": return `${taskName} submitted, awaiting approval`;
		case "blocked": return `${taskName} is blocked and needs attention`;
		default: return `Complete ${taskName}`;
	}
}
/**
* Build the scope-aware WHERE clause and binds for the project_tasks query.
*
* Company isolation is ALWAYS enforced (mandatory).
* Scope determines additional filtering:
*   - user: pt.assigned_user_id = ?
*   - team: pt.assigned_department_id = ? (user's department)
*   - department: pt.assigned_department_id = ?
*   - company: (no additional user/dept filter)
*   - external: pt.assigned_user_id = ? (same as user, restricted output)
*/
function buildScopeClause(context) {
	const conditions = ["pt.company_id = ?", `pt.status IN (${ACTIVE_STATUS_PLACEHOLDERS})`];
	const binds = [context.company_id, ...ACTIVE_STATUSES];
	switch (context.scope) {
		case "user":
		case "external":
			if (!context.user_id) throw new Error("user_id required for user/external scope");
			conditions.push("pt.assigned_user_id = ?");
			binds.push(context.user_id);
			break;
		case "team":
		case "department":
			if (!context.department_id) throw new Error("department_id required for team/department scope");
			conditions.push("pt.assigned_department_id = ?");
			binds.push(context.department_id);
			break;
		case "company": break;
		default: throw new Error(`Unsupported scope: ${context.scope}`);
	}
	return {
		whereClause: conditions.join(" AND "),
		binds
	};
}
/**
* Batch-load evidence status for all activity task IDs.
* Single query, no N+1.
*/
async function loadEvidenceBatch(db, taskIds) {
	const map = /* @__PURE__ */ new Map();
	if (taskIds.length === 0) return map;
	const BATCH_SIZE = 400;
	for (let i = 0; i < taskIds.length; i += BATCH_SIZE) {
		const batch = taskIds.slice(i, i + BATCH_SIZE);
		const sql = `
      SELECT task_id,
             COUNT(*) as total,
             SUM(CASE WHEN is_required = 1 THEN 1 ELSE 0 END) as required_total,
             SUM(CASE WHEN is_required = 1 AND is_satisfied = 1 THEN 1 ELSE 0 END) as required_satisfied
      FROM activity_evidence_requirements
      WHERE task_id IN (${batch.map(() => "?").join(",")})
      GROUP BY task_id
    `;
		try {
			const { results } = await db.prepare(sql).bind(...batch).all();
			if (results) for (const row of results) map.set(row.task_id, row);
		} catch {}
	}
	return map;
}
var projectProvider = {
	id: "project_activity",
	label: "Project Activities",
	priority: 20,
	supportsScope(scope) {
		return scope !== "approver";
	},
	async getWork(context) {
		const db = context.db;
		if (!db) return [];
		if (!context.company_id) return [];
		try {
			const today = todayIST();
			const { whereClause, binds } = buildScopeClause(context);
			const sql = `
        SELECT pt.id, pt.company_id, pt.project_id, pt.task_code, pt.task_name,
               pt.description, pt.status, pt.priority, pt.planned_start,
               pt.planned_finish, pt.actual_start, pt.progress_percentage,
               pt.assigned_user_id, pt.assigned_department_id,
               pt.requires_approval, pt.category, pt.updated_at, pt.created_at,
               p.id as proj_id, p.project_name, p.project_number,
               p.status as project_status, p.customer_id,
               c.company_name as customer_name,
               d.department_name
        FROM project_tasks pt
        JOIN projects p ON p.id = pt.project_id AND p.status = 'active'
        LEFT JOIN customers c ON p.customer_id = c.id
        LEFT JOIN departments d ON pt.assigned_department_id = d.id
        WHERE ${whereClause}
        ORDER BY
          CASE pt.status
            WHEN 'blocked' THEN 1
            WHEN 'in_progress' THEN 2
            WHEN 'not_started' THEN 3
            WHEN 'submitted' THEN 4
          END,
          pt.planned_finish ASC
        LIMIT ${QUERY_LIMIT}
      `;
			const { results } = await db.prepare(sql).bind(...binds).all();
			if (!results || results.length === 0) return [];
			const taskIds = results.map((r) => r.id);
			const evidenceMap = await loadEvidenceBatch(db, taskIds);
			let riskContextMap = /* @__PURE__ */ new Map();
			try {
				const { batchGetTaskRiskContext } = await import("./risk-platform-integration_CqGzsbYf.mjs").then((n) => n.i);
				riskContextMap = await batchGetTaskRiskContext(db, context.company_id, taskIds);
			} catch {}
			return results.map((row) => {
				const item = normalizeActivityItem(row, today, evidenceMap);
				const riskCtx = riskContextMap.get(row.id);
				if (riskCtx && riskCtx.risk_level !== "none") {
					item.metadata.risk_level = riskCtx.risk_level;
					item.metadata.risk_count = riskCtx.risk_count;
					item.metadata.is_blocking_milestone = riskCtx.is_blocking_milestone;
					item.metadata.risk_source = riskCtx.primary_source;
				}
				return item;
			});
		} catch (error) {
			console.error("[Project Provider] Failed to load work items:", error);
			return [];
		}
	}
};
//#endregion
export { rfqProvider as n, WorkQueueEngine as r, projectProvider as t };
