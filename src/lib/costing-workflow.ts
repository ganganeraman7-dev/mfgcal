/**
 * Costing Workflow - Review categories, statuses, and transition logic.
 */

export const REVIEW_STATUSES = ['not_started', 'in_progress', 'completed', 'rework_required', 'rejected'] as const;
export type ReviewStatus = typeof REVIEW_STATUSES[number];

export const REVIEW_CATEGORIES = [
  { key: 'commercial', label: 'Commercial Review', sort: 1 },
  { key: 'engineering', label: 'Engineering Review', sort: 2 },
  { key: 'manufacturing', label: 'Manufacturing Review', sort: 3 },
  { key: 'supply_chain', label: 'Supply Chain Review', sort: 4 },
  { key: 'quality', label: 'Quality Review', sort: 5 },
  { key: 'finance', label: 'Finance / Costing Review', sort: 6 },
  { key: 'pricing', label: 'Pricing Review', sort: 7 },
  { key: 'management', label: 'Management Approval', sort: 8 },
] as const;

export type CategoryKey = typeof REVIEW_CATEGORIES[number]['key'];

export const DEFAULT_SUB_ACTIVITIES: Record<string, string[]> = {
  engineering: ['Tool Design', 'Process Engineering', 'Product Engineering', 'Mold Design', 'Fixture Design'],
  manufacturing: ['Tool Manufacturing', 'Production Feasibility', 'Capacity Review', 'Production Review'],
  supply_chain: ['Procurement Review', 'Vendor Review', 'Material Procurement'],
  quality: ['APQP Review', 'PPAP Requirements', 'Inspection Planning'],
};

/** Process-specific sub-activities keyed by manufacturing_process */
export const PROCESS_SUB_ACTIVITIES: Record<string, Record<string, string[]>> = {
  press_parts: {
    engineering: ['Tool Design', 'Process Engineering', 'Fixture Design'],
    manufacturing: ['Tool Manufacturing', 'Production Feasibility', 'Capacity Review'],
    supply_chain: ['Procurement Review', 'Material Procurement'],
    quality: ['APQP Review', 'PPAP Requirements', 'Inspection Planning'],
  },
  injection_molding: {
    engineering: ['Product Engineering', 'Mold Design'],
    manufacturing: ['Mold Manufacturing', 'Production Feasibility'],
    supply_chain: ['Mold Vendor Review', 'Material Procurement'],
    quality: ['APQP Review', 'PPAP Requirements', 'Inspection Planning'],
  },
  machining: {
    engineering: ['Process Engineering', 'Fixture Design'],
    manufacturing: ['CNC Programming', 'Production Feasibility', 'Capacity Review'],
    supply_chain: ['Procurement Review', 'Material Procurement'],
    quality: ['APQP Review', 'Inspection Planning'],
  },
  fabrication: {
    engineering: ['Process Engineering', 'Jig / Fixture Design'],
    manufacturing: ['Production Feasibility', 'Capacity Review'],
    supply_chain: ['Procurement Review', 'Material Procurement'],
    quality: ['APQP Review', 'Inspection Planning'],
  },
  casting: {
    engineering: ['Pattern Design', 'Process Engineering'],
    manufacturing: ['Casting Feasibility', 'Production Review'],
    supply_chain: ['Procurement Review', 'Foundry Vendor Review'],
    quality: ['APQP Review', 'PPAP Requirements', 'Inspection Planning'],
  },
  tool_manufacturing: {
    engineering: ['Tool Design', 'Process Engineering'],
    manufacturing: ['Tool Manufacturing', 'Capacity Review'],
    supply_chain: ['Procurement Review', 'Material Procurement'],
    quality: ['Inspection Planning'],
  },
  assembly: {
    engineering: ['Product Engineering', 'Fixture Design'],
    manufacturing: ['Assembly Feasibility', 'Capacity Review'],
    supply_chain: ['Procurement Review', 'Vendor Review'],
    quality: ['APQP Review', 'Inspection Planning'],
  },
  other: {
    engineering: ['Process Engineering'],
    manufacturing: ['Production Feasibility'],
    supply_chain: ['Procurement Review'],
    quality: ['Inspection Planning'],
  },
};

/** Get sub-activities for a given manufacturing process (falls back to DEFAULT) */
export function getSubActivities(process?: string): Record<string, string[]> {
  if (process && PROCESS_SUB_ACTIVITIES[process]) return PROCESS_SUB_ACTIVITIES[process];
  return DEFAULT_SUB_ACTIVITIES;
}

/** Categories required for Quote Ready transition (quality is optional by default) */
export const MANDATORY_FOR_QUOTE_READY: CategoryKey[] = [
  'commercial', 'engineering', 'manufacturing', 'supply_chain', 'finance', 'pricing', 'management',
];

export const STATUS_LABELS: Record<ReviewStatus, string> = {
  not_started: 'Not Started',
  in_progress: 'In Progress',
  completed: 'Completed',
  rework_required: 'Rework Required',
  rejected: 'Rejected',
};

export const STATUS_COLORS: Record<ReviewStatus, string> = {
  not_started: 'bg-gray-500/10 text-gray-400',
  in_progress: 'bg-blue-500/10 text-blue-400',
  completed: 'bg-success/10 text-success',
  rework_required: 'bg-amber-500/10 text-amber-400',
  rejected: 'bg-danger/10 text-danger',
};

export interface ReviewCategoryRow {
  id: string;
  rfq_id: string;
  category_key: string;
  status: ReviewStatus;
  is_required: number;
  sort_order: number;
  assigned_department: string | null;
  assigned_user_id: string | null;
  target_date: string | null;
  completed_date: string | null;
  remarks: string | null;
}

export interface ReviewActivityRow {
  id: string;
  review_category_id: string;
  name: string;
  status: ReviewStatus;
  sort_order: number;
  assigned_department: string | null;
  assigned_user_id: string | null;
  target_date: string | null;
  completed_date: string | null;
  remarks: string | null;
}

/** Calculate a category's status from its sub-activities */
export function calculateCategoryStatus(activities: ReviewActivityRow[]): ReviewStatus {
  if (activities.length === 0) return 'not_started';
  if (activities.some(a => a.status === 'rejected')) return 'rejected';
  if (activities.some(a => a.status === 'rework_required')) return 'rework_required';
  if (activities.every(a => a.status === 'completed')) return 'completed';
  if (activities.every(a => a.status === 'not_started')) return 'not_started';
  return 'in_progress';
}

/** Compute completion percentage from review categories */
export function computeCompletion(categories: ReviewCategoryRow[]): number {
  const required = categories.filter(c => c.is_required);
  if (required.length === 0) return 0;
  const completed = required.filter(c => c.status === 'completed').length;
  return Math.round((completed / required.length) * 100);
}

/** Check if RFQ can transition from Costing → Quote Ready */
export function canTransitionToQuoteReady(categories: ReviewCategoryRow[], activitiesByCategory?: Record<string, ReviewActivityRow[]>): { allowed: boolean; blockers: string[] } {
  const blockers: string[] = [];

  for (const cat of categories) {
    if (!cat.is_required) continue;
    const label = REVIEW_CATEGORIES.find(c => c.key === cat.category_key)?.label || cat.category_key;

    if (cat.status !== 'completed') {
      blockers.push(`${label} — ${STATUS_LABELS[cat.status]}`);
    }

    // Check sub-activities
    if (activitiesByCategory) {
      const acts = activitiesByCategory[cat.id] || [];
      for (const act of acts) {
        if (act.status !== 'completed') {
          blockers.push(`${label} › ${act.name} — ${STATUS_LABELS[act.status]}`);
        }
      }
    }
  }

  return { allowed: blockers.length === 0, blockers };
}

/**
 * Full server-side validation for Costing → Quote Ready transition.
 * Checks all 5 conditions including dashboard existence.
 * Returns { allowed, message } for use by all transition points.
 */
export interface CostingValidationResult {
  allowed: boolean;
  message: string;
  blockers: string[];
}

export function validateCostingToQuoteReady(categories: ReviewCategoryRow[], activitiesByCategory?: Record<string, ReviewActivityRow[]>): CostingValidationResult {
  // Condition 1: Dashboard exists (categories must be non-empty)
  if (categories.length === 0) {
    return {
      allowed: false,
      message: 'Costing workflow has not been initialized. Please initialize and complete the required reviews before moving this RFQ to Quote Ready.',
      blockers: ['Costing Review Dashboard does not exist'],
    };
  }

  // Condition 2: Template initialized (mandatory categories must exist)
  const mandatoryCats = categories.filter(c => MANDATORY_FOR_QUOTE_READY.includes(c.category_key as CategoryKey));
  if (mandatoryCats.length === 0) {
    return {
      allowed: false,
      message: 'No mandatory review categories found. Please initialize a review template before moving this RFQ to Quote Ready.',
      blockers: ['No mandatory review categories initialized'],
    };
  }

  // Condition 3 & 4: Mandatory categories exist and all completed
  const blockers: string[] = [];
  for (const cat of categories) {
    if (!cat.is_required) continue;
    const label = REVIEW_CATEGORIES.find(c => c.key === cat.category_key)?.label || cat.category_key;
    if (cat.status !== 'completed') {
      blockers.push(`${label} — ${STATUS_LABELS[cat.status]}`);
    }
    if (activitiesByCategory) {
      const acts = activitiesByCategory[cat.id] || [];
      for (const act of acts) {
        if (act.status !== 'completed') {
          blockers.push(`${label} › ${act.name} — ${STATUS_LABELS[act.status]}`);
        }
      }
    }
  }

  // Condition 5: Management Approval = Approved (completed)
  const mgmt = categories.find(c => c.category_key === 'management');
  if (!mgmt) {
    blockers.push('Management Approval — not initialized');
  } else if (mgmt.status !== 'completed') {
    // Already captured above, but ensure it's explicitly flagged
    if (!blockers.some(b => b.startsWith('Management Approval'))) {
      blockers.push(`Management Approval — ${STATUS_LABELS[mgmt.status]}`);
    }
  }

  if (blockers.length > 0) {
    return {
      allowed: false,
      message: 'RFQ cannot be moved to Quote Ready. Complete all mandatory costing reviews and Management Approval first.',
      blockers,
    };
  }

  return { allowed: true, message: '', blockers: [] };
}

/** Check if RFQ can transition from Quote Ready → Quote Sent */
export function canTransitionToQuoteSent(categories: ReviewCategoryRow[], activitiesByCategory?: Record<string, ReviewActivityRow[]>): { allowed: boolean; blockers: string[] } {
  // Same requirements as Quote Ready - all mandatory reviews must remain completed
  return canTransitionToQuoteReady(categories, activitiesByCategory);
}

/** Check if all enabled sub-activities within a category are completed */
export function isCategoryFullyComplete(activities: ReviewActivityRow[]): boolean {
  if (activities.length === 0) return true;
  return activities.every(a => a.status === 'completed');
}

/** Get category label by key */
export function getCategoryLabel(key: string): string {
  return REVIEW_CATEGORIES.find(c => c.key === key)?.label || key;
}


/**
 * Load ALL review categories and their activities for an RFQ in exactly 2 queries
 * (eliminates the N+1 pattern of querying activities per category in a loop).
 * Returns categories and a map of category_id → activities[].
 */
export async function loadCostingReviewData(
  db: D1Database,
  rfqId: string
): Promise<{ categories: ReviewCategoryRow[]; activitiesByCategory: Record<string, ReviewActivityRow[]> }> {
  // P2-06: Select only required columns instead of SELECT *
  const catResult = await db.prepare(
    "SELECT id, rfq_id, category_key, status, is_required, sort_order, assigned_department, completed_date, remarks FROM rfq_review_categories WHERE rfq_id = ? ORDER BY sort_order"
  ).bind(rfqId).all<ReviewCategoryRow>();
  const categories = (catResult.results || []) as ReviewCategoryRow[];

  // Single batched query: fetch ALL activities for ALL categories of this RFQ via JOIN
  const activitiesByCategory: Record<string, ReviewActivityRow[]> = {};
  if (categories.length > 0) {
    const actResult = await db.prepare(
      `SELECT a.id, a.review_category_id, a.name, a.status, a.sort_order, a.completed_date FROM rfq_review_activities a
       JOIN rfq_review_categories c ON a.review_category_id = c.id
       WHERE c.rfq_id = ?
       ORDER BY a.review_category_id, a.sort_order`
    ).bind(rfqId).all<ReviewActivityRow>();
    // Group activities by review_category_id
    for (const act of (actResult.results || []) as ReviewActivityRow[]) {
      if (!activitiesByCategory[act.review_category_id]) {
        activitiesByCategory[act.review_category_id] = [];
      }
      activitiesByCategory[act.review_category_id].push(act);
    }
  }
  // Ensure every category has an entry (even if empty)
  for (const cat of categories) {
    if (!activitiesByCategory[cat.id]) {
      activitiesByCategory[cat.id] = [];
    }
  }

  return { categories, activitiesByCategory };
}
