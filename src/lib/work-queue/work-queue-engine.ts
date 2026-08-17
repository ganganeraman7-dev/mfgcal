/**
 * Work Queue Engine — Platform-level read-only aggregation service.
 * =================================================================
 *
 * This engine NEVER:
 *   - Owns data (no work_queue table)
 *   - Duplicates source tables
 *   - Executes mutations (approve, reject, submit, complete, update, delete, insert)
 *   - Knows about UI rendering
 *   - Caches results (stateless per request)
 *   - Contains business logic
 *
 * This engine ALWAYS:
 *   - Accepts scope parameter (user/team/department/company/approver/external)
 *   - Returns UnifiedWorkItem[] (canonical read model)
 *   - Queries registered providers in parallel
 *   - Normalizes, filters, sorts, paginates
 *   - Is consumer-agnostic (My Work, Dashboard Widget, Team Work, etc.)
 *
 * Architecture:
 *   Engine → registers providers → executes in parallel → merges → filters → sorts → paginates
 */

import type { SlaBadge } from '../work-queue';
import type {
  UnifiedWorkItem,
  WorkItemSource,
  WorkQueryContext,
  WorkQueryOptions,
  WorkQueryResult,
  WorkSortField,
  WorkSourceProvider,
  WorkStatusFilter,
  WorkSummary,
} from './unified-work-item';

// ─── Priority & SLA Weights (for urgency sort) ───────────────────────────────

const PRIORITY_WEIGHT: Record<string, number> = {
  critical: 4,
  high: 3,
  medium: 2,
  low: 1,
};

const SLA_WEIGHT: Record<SlaBadge, number> = {
  'Critical': 7,
  'Overdue': 6,
  'Due Today': 5,
  'Due Tomorrow': 4,
  'At Risk': 3,
  'Blocked': 2,
  'Waiting Customer': 1,
  'Waiting Another Department': 1,
  'On Track': 0,
};

// ─── WorkQueueEngine Class ────────────────────────────────────────────────────

export class WorkQueueEngine {
  private providers: Map<WorkItemSource, WorkSourceProvider> = new Map();

  // ─── Provider Registration ────────────────────────────────────────────

  /**
   * Register a provider with the engine.
   * Throws if a provider with the same id is already registered.
   * Adding a provider NEVER modifies existing aggregation logic.
   */
  registerProvider(provider: WorkSourceProvider): void {
    if (this.providers.has(provider.id)) {
      throw new Error(
        `WorkQueueEngine: Provider with id "${provider.id}" is already registered. ` +
        `Duplicate registration is not allowed.`
      );
    }
    this.providers.set(provider.id, provider);
  }

  /**
   * Returns all registered providers, sorted by priority (lowest first = highest priority).
   */
  getProviders(): WorkSourceProvider[] {
    return Array.from(this.providers.values()).sort((a, b) => a.priority - b.priority);
  }

  /**
   * Check if a provider with the given id is registered.
   */
  hasProvider(id: WorkItemSource): boolean {
    return this.providers.has(id);
  }

  // ─── Engine Execution ─────────────────────────────────────────────────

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
  async execute(
    context: WorkQueryContext,
    options: WorkQueryOptions = {}
  ): Promise<WorkQueryResult> {
    // 1. Validate context
    this.validateContext(context);

    // 2. Determine active providers
    const active = this.resolveActiveProviders(context, options);

    // 3. Execute ALL providers in parallel (graceful degradation — one failure doesn't block others)
    const results = await Promise.allSettled(
      active.map(p => p.getWork(context))
    );

    // 4. Merge successful results (log failures, don't throw)
    const merged: UnifiedWorkItem[] = [];
    for (const result of results) {
      if (result.status === 'fulfilled') {
        merged.push(...result.value);
      }
      // In production: log result.reason for failed providers
    }

    // 5. Apply filters
    const filtered = this.applyFilters(merged, options);

    // 6. Apply sort
    const sorted = this.applySort(filtered, options.sort || 'urgency', options.sort_dir || 'asc');

    // 7. Compute summary from FULL filtered set (pre-pagination)
    const summary = this.computeSummary(sorted);

    // 8. Apply pagination
    const page = Math.max(1, options.page ?? 1);
    const perPage = Math.min(100, Math.max(1, options.per_page ?? 25));
    const totalItems = sorted.length;
    const totalPages = Math.max(1, Math.ceil(totalItems / perPage));
    const startIndex = (page - 1) * perPage;
    const paginatedItems = sorted.slice(startIndex, startIndex + perPage);

    return {
      items: paginatedItems,
      pagination: {
        page,
        per_page: perPage,
        total_items: totalItems,
        total_pages: totalPages,
      },
      summary,
    };
  }

  // ─── Context Validation ───────────────────────────────────────────────

  private validateContext(context: WorkQueryContext): void {
    if (!context.company_id) {
      throw new Error('WorkQueueEngine: company_id is required in context.');
    }
    if (!context.scope) {
      throw new Error('WorkQueueEngine: scope is required in context.');
    }
    // Scopes that require user_id
    if (['user', 'approver', 'external'].includes(context.scope) && !context.user_id) {
      throw new Error(
        `WorkQueueEngine: user_id is required for scope "${context.scope}".`
      );
    }
    // Scopes that require department_id
    if (['team', 'department'].includes(context.scope) && !context.department_id) {
      throw new Error(
        `WorkQueueEngine: department_id is required for scope "${context.scope}".`
      );
    }
  }

  // ─── Provider Resolution ──────────────────────────────────────────────

  private resolveActiveProviders(
    context: WorkQueryContext,
    options: WorkQueryOptions
  ): WorkSourceProvider[] {
    const allProviders = this.getProviders();

    // Filter by source option
    let candidates: WorkSourceProvider[];
    if (options.source && options.source !== 'all') {
      const provider = this.providers.get(options.source);
      candidates = provider ? [provider] : [];
    } else {
      candidates = allProviders;
    }

    // Filter by scope support
    return candidates.filter(p => p.supportsScope(context.scope));
  }

  // ─── Filtering ────────────────────────────────────────────────────────

  private applyFilters(items: UnifiedWorkItem[], options: WorkQueryOptions): UnifiedWorkItem[] {
    let result = items;

    // Source filter (redundant if already filtered at provider level, but defense in depth)
    if (options.source && options.source !== 'all') {
      result = result.filter(item => item.source === options.source);
    }

    // Status filter
    if (options.status && options.status !== 'all') {
      result = this.applyStatusFilter(result, options.status);
    }

    // Priority filter
    if (options.priority) {
      result = result.filter(item => item.priority === options.priority);
    }

    // Project filter
    if (options.project_id) {
      result = result.filter(item => item.project_id === options.project_id);
    }

    // Department filter
    if (options.department_id) {
      result = result.filter(item => item.department === options.department_id);
    }

    // Search filter (case-insensitive match across title, subtitle, description, project_name, customer_name)
    if (options.search && options.search.trim().length > 0) {
      const term = options.search.trim().toLowerCase();
      result = result.filter(item =>
        item.title.toLowerCase().includes(term) ||
        item.subtitle.toLowerCase().includes(term) ||
        item.description.toLowerCase().includes(term) ||
        (item.project_name && item.project_name.toLowerCase().includes(term)) ||
        (item.project_number && item.project_number.toLowerCase().includes(term)) ||
        (item.customer_name && item.customer_name.toLowerCase().includes(term))
      );
    }

    return result;
  }

  private applyStatusFilter(items: UnifiedWorkItem[], status: WorkStatusFilter): UnifiedWorkItem[] {
    const today = new Date().toISOString().slice(0, 10);
    const weekFromNow = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);

    switch (status) {
      case 'active':
        return items.filter(item =>
          ['not_started', 'in_progress', 'assigned', 'reviewing', 'pending'].includes(item.status)
          || item.requires_action
        );
      case 'overdue':
        return items.filter(item =>
          item.due_date !== null && item.due_date < today
        );
      case 'due_today':
        return items.filter(item =>
          item.due_date === today
        );
      case 'due_this_week':
        return items.filter(item =>
          item.due_date !== null && item.due_date >= today && item.due_date <= weekFromNow
        );
      case 'blocked':
        return items.filter(item => item.status === 'blocked');
      case 'waiting':
        return items.filter(item =>
          item.status === 'submitted' || item.status === 'waiting_customer'
        );
      case 'submitted':
        return items.filter(item => item.status === 'submitted');
      default:
        return items;
    }
  }

  // ─── Sorting ──────────────────────────────────────────────────────────

  private applySort(
    items: UnifiedWorkItem[],
    sort: WorkSortField,
    sortDir: 'asc' | 'desc'
  ): UnifiedWorkItem[] {
    const sorted = [...items];

    switch (sort) {
      case 'urgency':
        // Urgency always sorts most-urgent first (ignores sort_dir)
        sorted.sort(this.sortByUrgency);
        break;
      case 'due_date':
        // Natural: earliest first (asc). Reverse for desc.
        sorted.sort(this.sortByDueDate);
        if (sortDir === 'desc') sorted.reverse();
        break;
      case 'priority':
        // Natural: highest priority first. Reverse for desc (lowest first).
        sorted.sort(this.sortByPriority);
        if (sortDir === 'desc') sorted.reverse();
        break;
      case 'age':
        // Natural: oldest first. Reverse for desc (newest first).
        sorted.sort(this.sortByAge);
        if (sortDir === 'desc') sorted.reverse();
        break;
      case 'project':
        // Natural: alphabetical (asc). Reverse for desc.
        sorted.sort(this.sortByProject);
        if (sortDir === 'desc') sorted.reverse();
        break;
    }

    return sorted;
  }

  private sortByUrgency(a: UnifiedWorkItem, b: UnifiedWorkItem): number {
    // 1. SLA weight (most urgent first)
    const slaD = (SLA_WEIGHT[b.sla] || 0) - (SLA_WEIGHT[a.sla] || 0);
    if (slaD !== 0) return slaD;
    // 2. Priority (highest first)
    const pD = (PRIORITY_WEIGHT[b.priority] || 0) - (PRIORITY_WEIGHT[a.priority] || 0);
    if (pD !== 0) return pD;
    // 3. Approval bonus (pending approvals block others' work)
    if (a.source === 'approval' && b.source !== 'approval') return -1;
    if (b.source === 'approval' && a.source !== 'approval') return 1;
    // 4. Due date (earliest first, nulls last)
    if (a.due_date && b.due_date) {
      const dd = a.due_date.localeCompare(b.due_date);
      if (dd !== 0) return dd;
    }
    if (a.due_date && !b.due_date) return -1;
    if (!a.due_date && b.due_date) return 1;
    // 5. Age (oldest first)
    return b.age_days - a.age_days;
  }

  private sortByDueDate(a: UnifiedWorkItem, b: UnifiedWorkItem): number {
    // Nulls last
    if (a.due_date && !b.due_date) return -1;
    if (!a.due_date && b.due_date) return 1;
    if (!a.due_date && !b.due_date) return 0;
    return a.due_date!.localeCompare(b.due_date!);
  }

  private sortByPriority(a: UnifiedWorkItem, b: UnifiedWorkItem): number {
    return (PRIORITY_WEIGHT[b.priority] || 0) - (PRIORITY_WEIGHT[a.priority] || 0);
  }

  private sortByAge(a: UnifiedWorkItem, b: UnifiedWorkItem): number {
    return b.age_days - a.age_days;
  }

  private sortByProject(a: UnifiedWorkItem, b: UnifiedWorkItem): number {
    const aName = a.project_name || '';
    const bName = b.project_name || '';
    const nameCompare = aName.localeCompare(bName);
    if (nameCompare !== 0) return nameCompare;
    // Within same project, sort by due_date
    return this.sortByDueDate(a, b);
  }

  // ─── Summary Computation ──────────────────────────────────────────────

  private computeSummary(items: UnifiedWorkItem[]): WorkSummary {
    const today = new Date().toISOString().slice(0, 10);
    const weekFromNow = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);

    const summary: WorkSummary = {
      total: items.length,
      overdue: 0,
      due_today: 0,
      due_this_week: 0,
      blocked: 0,
      pending_approvals: 0,
      rfq_items: 0,
      project_activities: 0,
      submitted_awaiting: 0,
    };

    for (const item of items) {
      // Source counts
      if (item.source === 'rfq') summary.rfq_items++;
      if (item.source === 'project_activity') summary.project_activities++;
      if (item.source === 'approval') summary.pending_approvals++;

      // Status counts
      if (item.due_date && item.due_date < today) summary.overdue++;
      if (item.due_date === today) summary.due_today++;
      if (item.due_date && item.due_date >= today && item.due_date <= weekFromNow) summary.due_this_week++;
      if (item.status === 'blocked') summary.blocked++;
      if (item.status === 'submitted') summary.submitted_awaiting++;
    }

    return summary;
  }
}
