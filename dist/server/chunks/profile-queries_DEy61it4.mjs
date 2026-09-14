globalThis.process ??= {};
globalThis.process.env ??= {};
import { _ as toAccessType, d as getTemplateSteps } from "./template-service_BnaU4rYa.mjs";
//#region src/lib/kpi/profile-queries.ts
/**
* profile-queries.ts
*
* Template-driven KPI query service.
* Generates KPI data dynamically from the workflow template configuration,
* replacing hardcoded department-specific queries in each dashboard component.
*/
/**
* Get parallel department KPI data.
* Replaces hardcoded LIKE '%Manufacturing%' patterns in PdDashboard.
* Returns an array of {label, count} for each parallel department with pending tasks.
*/
async function getParallelDeptKpis(db, companyId, steps) {
	const parallelDepts = (steps ?? await getTemplateSteps(db, companyId)).filter((s) => s.is_parallel === 1);
	if (!parallelDepts || parallelDepts.length === 0) return [];
	const deptNames = parallelDepts.map((d) => d.department_name);
	const placeholders = deptNames.map(() => "?").join(", ");
	const rows = await db.prepare(`SELECT d.department_name, COUNT(*) as c
       FROM rfq_department_tasks dt
       JOIN departments d ON dt.department_id = d.id
       WHERE dt.company_id = ? AND dt.status = 'assigned'
         AND d.department_name IN (${placeholders})
       GROUP BY d.department_name`).bind(companyId, ...deptNames).all();
	const countMap = /* @__PURE__ */ new Map();
	for (const row of rows.results) countMap.set(row.department_name, row.c);
	return parallelDepts.map((dept) => ({
		label: dept.department_name,
		code: toAccessType(dept.department_name),
		count: countMap.get(dept.department_name) ?? 0
	}));
}
/**
* Build department bottleneck data dynamically from template.
* Replaces hardcoded bottleneck labels in MgmtDashboard.
* Returns stage groups with their RFQ counts.
*/
async function getDepartmentBottlenecks(db, companyId, steps) {
	const resolvedSteps = steps ?? await getTemplateSteps(db, companyId);
	const sequential = resolvedSteps.filter((s) => s.is_parallel === 0);
	const parallel = resolvedSteps.filter((s) => s.is_parallel === 1);
	const stageGroups = [];
	if (sequential.length >= 1) stageGroups.push({
		label: sequential[0].department_name,
		code: toAccessType(sequential[0].department_name),
		statuses: ["new", "rfq_received"]
	});
	if (sequential.length >= 2) stageGroups.push({
		label: sequential[1].department_name,
		code: toAccessType(sequential[1].department_name),
		statuses: [
			"reviewing",
			"rfq_preparation",
			"consolidation",
			"development_consolidation"
		]
	});
	if (parallel.length > 0) stageGroups.push({
		label: "Parallel Reviews",
		code: "parallel_review",
		statuses: ["parallel_review", "department_reviews"]
	});
	const parallelSeqs = parallel.map((s) => s.sequence);
	const maxParallelSeq = parallelSeqs.length > 0 ? Math.max(...parallelSeqs) : 1;
	const postParallel = sequential.find((s) => s.screen_key === "cost_entry") || sequential.find((s) => s.sequence > maxParallelSeq && s.screen_key !== "management_approval" && s.screen_key !== "submission");
	if (postParallel) stageGroups.push({
		label: postParallel.department_name,
		code: toAccessType(postParallel.department_name),
		statuses: [
			"costing",
			"pricing_review",
			"quote_ready",
			"quote_preparation"
		]
	});
	const mgmtStep = sequential.find((s) => s.screen_key === "management_approval") || sequential.filter((s) => s.screen_key !== "submission" && s.id !== postParallel?.id).pop();
	if (mgmtStep && (!postParallel || mgmtStep.id !== postParallel.id)) stageGroups.push({
		label: mgmtStep.department_name,
		code: toAccessType(mgmtStep.department_name),
		statuses: ["management_review"]
	});
	stageGroups.push({
		label: "Quote Submitted",
		code: "quote_sent",
		statuses: ["quote_sent", "quote_submitted"]
	});
	const allStatuses = stageGroups.flatMap((g) => g.statuses);
	const placeholders = allStatuses.map(() => "?").join(", ");
	const rows = await db.prepare(`SELECT status, COUNT(*) as c FROM rfqs WHERE company_id = ? AND status IN (${placeholders}) GROUP BY status`).bind(companyId, ...allStatuses).all();
	const countMap = /* @__PURE__ */ new Map();
	for (const row of rows.results) countMap.set(row.status, row.c);
	return stageGroups.map((group) => ({
		label: group.label,
		code: group.code,
		count: group.statuses.reduce((sum, s) => sum + (countMap.get(s) ?? 0), 0),
		statuses: group.statuses
	}));
}
/**
* Get workflow status group counts for the intake (BD) dashboard.
* Replaces the hardcoded WORKFLOW_OWNER_GROUPS usage in BdDashboard.
*/
async function getWorkflowStatusCounts(db, companyId, steps) {
	const resolvedSteps = steps ?? await getTemplateSteps(db, companyId);
	const sequential = resolvedSteps.filter((s) => s.is_parallel === 0);
	const parallel = resolvedSteps.filter((s) => s.is_parallel === 1);
	const workflowGroups = [];
	if (sequential.length >= 1) workflowGroups.push({
		label: sequential[0].department_name,
		code: toAccessType(sequential[0].department_name),
		statuses: ["new", "rfq_received"],
		color: "text-blue-400"
	});
	if (sequential.length >= 2) workflowGroups.push({
		label: sequential[1].department_name,
		code: toAccessType(sequential[1].department_name),
		statuses: [
			"reviewing",
			"rfq_preparation",
			"consolidation",
			"development_consolidation"
		],
		color: "text-indigo-400"
	});
	if (parallel.length > 0) workflowGroups.push({
		label: "Parallel Reviews",
		code: "parallel_review",
		statuses: ["parallel_review", "department_reviews"],
		color: "text-purple-400"
	});
	const parallelSeqs = parallel.map((s) => s.sequence);
	const maxParallelSeq = parallelSeqs.length > 0 ? Math.max(...parallelSeqs) : 1;
	const postParallel = sequential.find((s) => s.screen_key === "cost_entry") || sequential.find((s) => s.sequence > maxParallelSeq && s.screen_key !== "management_approval" && s.screen_key !== "submission");
	if (postParallel) workflowGroups.push({
		label: postParallel.department_name,
		code: toAccessType(postParallel.department_name),
		statuses: [
			"costing",
			"pricing_review",
			"quote_ready",
			"quote_preparation"
		],
		color: "text-amber-400"
	});
	const mgmtStep = sequential.find((s) => s.screen_key === "management_approval") || sequential.filter((s) => s.screen_key !== "submission" && s.id !== postParallel?.id).pop();
	if (mgmtStep && (!postParallel || mgmtStep.id !== postParallel.id)) workflowGroups.push({
		label: mgmtStep.department_name,
		code: toAccessType(mgmtStep.department_name),
		statuses: ["management_review"],
		color: "text-orange-400"
	});
	if (sequential.length >= 1) workflowGroups.push({
		label: "Awaiting Customer Decision",
		code: "customer_decision",
		statuses: ["quote_sent", "quote_submitted"],
		color: "text-teal-400"
	});
	const allStatuses = workflowGroups.flatMap((g) => g.statuses);
	const placeholders = allStatuses.map(() => "?").join(", ");
	const rows = await db.prepare(`SELECT status, COUNT(*) as c FROM rfqs WHERE company_id = ? AND status IN (${placeholders}) GROUP BY status`).bind(companyId, ...allStatuses).all();
	const countMap = /* @__PURE__ */ new Map();
	for (const row of rows.results) countMap.set(row.status, row.c);
	return workflowGroups.map((group) => ({
		label: group.label,
		code: group.code,
		count: group.statuses.reduce((sum, s) => sum + (countMap.get(s) ?? 0), 0),
		statuses: group.statuses,
		color: group.color
	}));
}
//#endregion
export { getParallelDeptKpis as n, getWorkflowStatusCounts as r, getDepartmentBottlenecks as t };
