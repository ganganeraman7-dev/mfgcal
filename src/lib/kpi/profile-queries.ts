/**
 * profile-queries.ts
 *
 * Template-driven KPI query service.
 * Generates KPI data dynamically from the workflow template configuration,
 * replacing hardcoded department-specific queries in each dashboard component.
 */

import {
  getTemplateSteps,
  toAccessType,
  type TemplateStep,
} from '../workflow/template-service';

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

interface DeptKpi {
  label: string;
  code: string;
  count: number;
}

interface BottleneckKpi {
  label: string;
  code: string;
  count: number;
  statuses: string[];
}

interface WorkflowStatusKpi {
  label: string;
  code: string;
  count: number;
  statuses: string[];
  color: string;
}

// ---------------------------------------------------------------------------
// buildDynamicOwnerGroups
// ---------------------------------------------------------------------------

/**
 * Build workflow owner groups dynamically from template.
 * Replaces hardcoded WORKFLOW_OWNER_GROUPS constant.
 * Maps template positions → status arrays.
 */
export async function buildDynamicOwnerGroups(
  db: D1Database,
  companyId: string
): Promise<Record<string, string[]>> {
  const steps = await getTemplateSteps(db, companyId);
  const sequential = steps.filter((s) => s.is_parallel === 0);
  const parallel = steps.filter((s) => s.is_parallel === 1);

  const groups: Record<string, string[]> = {};

  // First sequential step → intake statuses
  if (sequential.length >= 1) {
    groups[sequential[0].department_name] = ['new', 'rfq_received'];
  }

  // Second sequential step → technical/preparation statuses
  if (sequential.length >= 2) {
    groups[sequential[1].department_name] = [
      'reviewing',
      'rfq_preparation',
      'consolidation',
      'development_consolidation',
    ];
  }

  // Parallel steps → parallel review statuses
  if (parallel.length > 0) {
    groups['Parallel Reviews'] = ['parallel_review', 'department_reviews'];
  }

  // Post-parallel sequential step → pricing/costing statuses
  // Find the first sequential step whose sequence is AFTER the max parallel sequence
  const parallelSeqs = parallel.map((s) => s.sequence);
  const maxParallelSeq = parallelSeqs.length > 0 ? Math.max(...parallelSeqs) : 1;
  const postParallel = sequential.find((s) => s.screen_key === 'cost_entry')
    || sequential.find((s) => s.sequence > maxParallelSeq && s.screen_key !== 'management_approval' && s.screen_key !== 'submission');

  if (postParallel) {
    groups[postParallel.department_name] = [
      'costing',
      'pricing_review',
      'quote_ready',
      'quote_preparation',
    ];
  }

  // Management review step (use screen_key if available, else last non-submission sequential)
  const mgmtStep = sequential.find((s) => s.screen_key === 'management_approval')
    || sequential.filter((s) => s.screen_key !== 'submission' && s.id !== postParallel?.id).pop();

  if (mgmtStep && (!postParallel || mgmtStep.id !== postParallel.id)) {
    groups[mgmtStep.department_name] = ['management_review'];
  }

  // Customer decision statuses (owned by first sequential)
  if (sequential.length >= 1) {
    const customerDecisionLabel = `${sequential[0].department_name} (Customer Decision)`;
    groups[customerDecisionLabel] = ['quote_sent', 'quote_submitted'];
  }

  return groups;
}

// ---------------------------------------------------------------------------
// getParallelDeptKpis
// ---------------------------------------------------------------------------

/**
 * Get parallel department KPI data.
 * Replaces hardcoded LIKE '%Manufacturing%' patterns in PdDashboard.
 * Returns an array of {label, count} for each parallel department with pending tasks.
 */
export async function getParallelDeptKpis(
  db: D1Database,
  companyId: string,
  steps?: TemplateStep[]
): Promise<Array<DeptKpi>> {
  const resolvedSteps = steps ?? await getTemplateSteps(db, companyId);
  const parallelDepts = resolvedSteps.filter(s => s.is_parallel === 1);

  if (!parallelDepts || parallelDepts.length === 0) {
    return [];
  }

  const deptNames = parallelDepts.map(d => d.department_name);
  const placeholders = deptNames.map(() => '?').join(', ');

  const rows = await db
    .prepare(
      `SELECT d.department_name, COUNT(*) as c
       FROM rfq_department_tasks dt
       JOIN departments d ON dt.department_id = d.id
       WHERE dt.company_id = ? AND dt.status = 'assigned'
         AND d.department_name IN (${placeholders})
       GROUP BY d.department_name`
    )
    .bind(companyId, ...deptNames)
    .all<{ department_name: string; c: number }>();

  const countMap = new Map<string, number>();
  for (const row of rows.results) {
    countMap.set(row.department_name, row.c);
  }

  return parallelDepts.map(dept => ({
    label: dept.department_name,
    code: toAccessType(dept.department_name),
    count: countMap.get(dept.department_name) ?? 0,
  }));
}

// ---------------------------------------------------------------------------
// getDepartmentBottlenecks
// ---------------------------------------------------------------------------

/**
 * Build department bottleneck data dynamically from template.
 * Replaces hardcoded bottleneck labels in MgmtDashboard.
 * Returns stage groups with their RFQ counts.
 */
export async function getDepartmentBottlenecks(
  db: D1Database,
  companyId: string,
  steps?: TemplateStep[]
): Promise<Array<BottleneckKpi>> {
  const resolvedSteps = steps ?? await getTemplateSteps(db, companyId);
  const sequential = resolvedSteps.filter((s) => s.is_parallel === 0);
  const parallel = resolvedSteps.filter((s) => s.is_parallel === 1);

  // Build status groups by position (same logic as buildDynamicOwnerGroups)
  const stageGroups: Array<{ label: string; code: string; statuses: string[] }> = [];

  // First sequential → intake
  if (sequential.length >= 1) {
    stageGroups.push({
      label: sequential[0].department_name,
      code: toAccessType(sequential[0].department_name),
      statuses: ['new', 'rfq_received'],
    });
  }

  // Second sequential → technical
  if (sequential.length >= 2) {
    stageGroups.push({
      label: sequential[1].department_name,
      code: toAccessType(sequential[1].department_name),
      statuses: ['reviewing', 'rfq_preparation', 'consolidation', 'development_consolidation'],
    });
  }

  // Parallel review entry
  if (parallel.length > 0) {
    stageGroups.push({
      label: 'Parallel Reviews',
      code: 'parallel_review',
      statuses: ['parallel_review', 'department_reviews'],
    });
  }

  // Post-parallel sequential → pricing (use screen_key if available, else positional)
  const parallelSeqs = parallel.map((s) => s.sequence);
  const maxParallelSeq = parallelSeqs.length > 0 ? Math.max(...parallelSeqs) : 1;
  const postParallel = sequential.find((s) => s.screen_key === 'cost_entry')
    || sequential.find((s) => s.sequence > maxParallelSeq && s.screen_key !== 'management_approval' && s.screen_key !== 'submission');

  if (postParallel) {
    stageGroups.push({
      label: postParallel.department_name,
      code: toAccessType(postParallel.department_name),
      statuses: ['costing', 'pricing_review', 'quote_ready', 'quote_preparation'],
    });
  }

  // Management review (use screen_key if available, else last non-submission sequential)
  const mgmtStep = sequential.find((s) => s.screen_key === 'management_approval')
    || sequential.filter((s) => s.screen_key !== 'submission' && s.id !== postParallel?.id).pop();

  if (mgmtStep && (!postParallel || mgmtStep.id !== postParallel.id)) {
    stageGroups.push({
      label: mgmtStep.department_name,
      code: toAccessType(mgmtStep.department_name),
      statuses: ['management_review'],
    });
  }

  // Customer decision (quote sent)
  stageGroups.push({
    label: 'Quote Submitted',
    code: 'quote_sent',
    statuses: ['quote_sent', 'quote_submitted'],
  });

  // Collect all statuses from all groups into a single query
  const allStatuses = stageGroups.flatMap(g => g.statuses);
  const placeholders = allStatuses.map(() => '?').join(', ');

  const rows = await db
    .prepare(
      `SELECT status, COUNT(*) as c FROM rfqs WHERE company_id = ? AND status IN (${placeholders}) GROUP BY status`
    )
    .bind(companyId, ...allStatuses)
    .all<{ status: string; c: number }>();

  const countMap = new Map<string, number>();
  for (const row of rows.results) {
    countMap.set(row.status, row.c);
  }

  // Sum counts for each group from the grouped results
  return stageGroups.map(group => ({
    label: group.label,
    code: group.code,
    count: group.statuses.reduce((sum, s) => sum + (countMap.get(s) ?? 0), 0),
    statuses: group.statuses,
  }));
}

// ---------------------------------------------------------------------------
// getWorkflowStatusCounts
// ---------------------------------------------------------------------------

/**
 * Get workflow status group counts for the intake (BD) dashboard.
 * Replaces the hardcoded WORKFLOW_OWNER_GROUPS usage in BdDashboard.
 */
export async function getWorkflowStatusCounts(
  db: D1Database,
  companyId: string,
  steps?: TemplateStep[]
): Promise<Array<WorkflowStatusKpi>> {
  const resolvedSteps = steps ?? await getTemplateSteps(db, companyId);
  const sequential = resolvedSteps.filter((s) => s.is_parallel === 0);
  const parallel = resolvedSteps.filter((s) => s.is_parallel === 1);

  // Build ordered workflow groups with colors
  const workflowGroups: Array<{
    label: string;
    code: string;
    statuses: string[];
    color: string;
  }> = [];

  // First seq (intake) - blue
  if (sequential.length >= 1) {
    workflowGroups.push({
      label: sequential[0].department_name,
      code: toAccessType(sequential[0].department_name),
      statuses: ['new', 'rfq_received'],
      color: 'text-blue-400',
    });
  }

  // Second seq (technical) - indigo
  if (sequential.length >= 2) {
    workflowGroups.push({
      label: sequential[1].department_name,
      code: toAccessType(sequential[1].department_name),
      statuses: ['reviewing', 'rfq_preparation', 'consolidation', 'development_consolidation'],
      color: 'text-indigo-400',
    });
  }

  // Parallel - purple
  if (parallel.length > 0) {
    workflowGroups.push({
      label: 'Parallel Reviews',
      code: 'parallel_review',
      statuses: ['parallel_review', 'department_reviews'],
      color: 'text-purple-400',
    });
  }

  // Post-parallel (pricing) - amber
  const parallelSeqs = parallel.map((s) => s.sequence);
  const maxParallelSeq = parallelSeqs.length > 0 ? Math.max(...parallelSeqs) : 1;
  const postParallel = sequential.find((s) => s.screen_key === 'cost_entry')
    || sequential.find((s) => s.sequence > maxParallelSeq && s.screen_key !== 'management_approval' && s.screen_key !== 'submission');

  if (postParallel) {
    workflowGroups.push({
      label: postParallel.department_name,
      code: toAccessType(postParallel.department_name),
      statuses: ['costing', 'pricing_review', 'quote_ready', 'quote_preparation'],
      color: 'text-amber-400',
    });
  }

  // Management approval - orange (use screen_key, else last non-submission sequential)
  const mgmtStep = sequential.find((s) => s.screen_key === 'management_approval')
    || sequential.filter((s) => s.screen_key !== 'submission' && s.id !== postParallel?.id).pop();

  if (mgmtStep && (!postParallel || mgmtStep.id !== postParallel.id)) {
    workflowGroups.push({
      label: mgmtStep.department_name,
      code: toAccessType(mgmtStep.department_name),
      statuses: ['management_review'],
      color: 'text-orange-400',
    });
  }

  // Customer decision - teal (owned by first sequential)
  if (sequential.length >= 1) {
    workflowGroups.push({
      label: 'Awaiting Customer Decision',
      code: 'customer_decision',
      statuses: ['quote_sent', 'quote_submitted'],
      color: 'text-teal-400',
    });
  }

  // Collect all statuses from all groups into a single query
  const allStatuses = workflowGroups.flatMap(g => g.statuses);
  const placeholders = allStatuses.map(() => '?').join(', ');

  const rows = await db
    .prepare(
      `SELECT status, COUNT(*) as c FROM rfqs WHERE company_id = ? AND status IN (${placeholders}) GROUP BY status`
    )
    .bind(companyId, ...allStatuses)
    .all<{ status: string; c: number }>();

  const countMap = new Map<string, number>();
  for (const row of rows.results) {
    countMap.set(row.status, row.c);
  }

  // Sum counts for each group from the grouped results
  return workflowGroups.map(group => ({
    label: group.label,
    code: group.code,
    count: group.statuses.reduce((sum, s) => sum + (countMap.get(s) ?? 0), 0),
    statuses: group.statuses,
    color: group.color,
  }));
}
