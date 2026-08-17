/**
 * Work Queue Engine — Public API
 * ================================
 *
 * This barrel export defines the public surface of the Work Queue Engine.
 * All consumers import from here — never from internal files directly.
 *
 * Usage:
 *   import { WorkQueueEngine, type UnifiedWorkItem } from '@/lib/work-queue';
 */

// ─── Core Engine ──────────────────────────────────────────────────────────────
export { WorkQueueEngine } from './work-queue-engine';

// ─── Canonical Types ──────────────────────────────────────────────────────────
export type {
  UnifiedWorkItem,
  WorkItemIndicators,
  WorkItemSource,
  WorkQueryContext,
  WorkQueryOptions,
  WorkQueryResult,
  WorkScope,
  WorkSortField,
  WorkSourceCounts,
  WorkSourceProvider,
  WorkStatusFilter,
  WorkSummary,
} from './unified-work-item';

// ─── Placeholder Providers ────────────────────────────────────────────────────
export { rfqProvider } from './providers/rfq-provider';
export { projectProvider } from './providers/project-provider';
