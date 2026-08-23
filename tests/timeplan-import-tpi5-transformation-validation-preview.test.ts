/**
 * Test: TPI-5 — Transformation + Validation + Preview
 *
 * Comprehensive tests for the TPI-5 import pipeline:
 *   A. Transformation Engine (normalization, determinism, edge cases)
 *   B. Validation Engine (errors, warnings, hierarchy, dependencies)
 *   C. Preview Engine (full preview generation, status determination)
 *   D. State Machine (valid/invalid transitions, terminal states)
 *   E. Integration (full pipeline, determinism)
 *   F. Format Neutrality (no source-specific logic)
 */
import { describe, it, expect, beforeEach } from 'vitest';

import { transformCanonicalTimeplan } from '../src/lib/timeplan-import/import-transformation-engine';
import { validateCanonicalTimeplan } from '../src/lib/timeplan-import/import-validation-engine';
import { generateFullImportPreview, determineValidationStatus } from '../src/lib/timeplan-import/import-preview-engine';
import { isValidTransition, getAllowedTransitions } from '../src/lib/timeplan-import/import-job-service';
import type { CanonicalTimeplan, CanonicalTimeplanItem, CanonicalTimeplanDependency, ImportJobStatus } from '../src/lib/timeplan-import/types';

// ═══════════════════════════════════════════════════════════════════════════════
// TEST HELPERS
// ═══════════════════════════════════════════════════════════════════════════════

/** Create a minimal valid CanonicalTimeplanItem */
function makeItem(overrides: Partial<CanonicalTimeplanItem> = {}): CanonicalTimeplanItem {
  return {
    canonicalId: 'canonicalId' in overrides ? overrides.canonicalId! : 'item-001',
    externalTaskId: 'externalTaskId' in overrides ? overrides.externalTaskId! : 'ext-001',
    externalSource: overrides.externalSource ?? 'microsoft_project_xml',
    outlineLevel: 'outlineLevel' in overrides ? overrides.outlineLevel! : 1,
    parentCanonicalId: 'parentCanonicalId' in overrides ? overrides.parentCanonicalId! : null,
    itemType: overrides.itemType ?? 'TASK',
    name: 'name' in overrides ? overrides.name! : 'Test Task',
    description: overrides.description,
    startDate: 'startDate' in overrides ? overrides.startDate : '2024-06-01',
    finishDate: 'finishDate' in overrides ? overrides.finishDate : '2024-06-15',
    durationDays: 'durationDays' in overrides ? overrides.durationDays : 10,
    percentComplete: 'percentComplete' in overrides ? overrides.percentComplete : 0,
    priority: overrides.priority ?? 'medium',
    status: overrides.status ?? 'not_started',
    wbs: overrides.wbs,
    category: overrides.category,
    departmentRaw: overrides.departmentRaw,
    ownerRaw: overrides.ownerRaw,
    sourceRow: overrides.sourceRow ?? 2,
  } as CanonicalTimeplanItem;
}

/** Create a minimal valid CanonicalTimeplanDependency */
function makeDependency(overrides: Partial<CanonicalTimeplanDependency> = {}): CanonicalTimeplanDependency {
  return {
    predecessorCanonicalId: overrides.predecessorCanonicalId ?? 'item-001',
    successorCanonicalId: overrides.successorCanonicalId ?? 'item-002',
    type: overrides.type ?? 'FS',
    lagDays: overrides.lagDays ?? 0,
    lagUnit: overrides.lagUnit,
  };
}

/** Create a minimal valid CanonicalTimeplan with configurable items */
function makeTimeplan(overrides: {
  items?: CanonicalTimeplanItem[];
  dependencies?: CanonicalTimeplanDependency[];
  sourceFormat?: string;
} = {}): CanonicalTimeplan {
  const sourceFormat = overrides.sourceFormat ?? 'ms_project_xml';
  return {
    source: {
      format: sourceFormat as any,
      fileName: 'test-file.xml',
      fileSize: 12345,
      importId: 'import-test-001',
      rawRecordCount: 100,
    },
    project: {
      name: 'Test Project',
      startDate: '2024-06-01',
      finishDate: '2024-12-31',
    },
    items: overrides.items ?? [
      makeItem({ canonicalId: 'item-001', externalTaskId: 'ext-001', name: 'Task A' }),
      makeItem({ canonicalId: 'item-002', externalTaskId: 'ext-002', name: 'Task B', startDate: '2024-06-16', finishDate: '2024-06-30' }),
    ],
    dependencies: overrides.dependencies ?? [],
    resources: [],
  } as unknown as CanonicalTimeplan;
}

/** Create a multi-level hierarchy timeplan */
function makeHierarchyTimeplan(): CanonicalTimeplan {
  return makeTimeplan({
    items: [
      makeItem({ canonicalId: 'root-1', externalTaskId: 'ext-root-1', name: 'Phase 1', itemType: 'SUMMARY_TASK', outlineLevel: 1 }),
      makeItem({ canonicalId: 'child-1', externalTaskId: 'ext-child-1', name: 'Design', outlineLevel: 2, parentCanonicalId: 'root-1' }),
      makeItem({ canonicalId: 'child-2', externalTaskId: 'ext-child-2', name: 'Develop', outlineLevel: 2, parentCanonicalId: 'root-1', startDate: '2024-07-01', finishDate: '2024-07-31' }),
      makeItem({ canonicalId: 'grandchild-1', externalTaskId: 'ext-gc-1', name: 'Develop Module A', outlineLevel: 3, parentCanonicalId: 'child-2', startDate: '2024-07-01', finishDate: '2024-07-15' }),
      makeItem({ canonicalId: 'milestone-1', externalTaskId: 'ext-ms-1', name: 'Phase 1 Complete', itemType: 'MILESTONE', outlineLevel: 1, durationDays: 0, startDate: '2024-08-01', finishDate: '2024-08-01' }),
    ],
    dependencies: [
      makeDependency({ predecessorCanonicalId: 'child-1', successorCanonicalId: 'child-2' }),
      makeDependency({ predecessorCanonicalId: 'child-2', successorCanonicalId: 'milestone-1' }),
    ],
  });
}

// ═══════════════════════════════════════════════════════════════════════════════
// A. TRANSFORMATION ENGINE TESTS
// ═══════════════════════════════════════════════════════════════════════════════

describe('TPI-5: Transformation Engine', () => {
  describe('Name trimming', () => {
    it('trims leading whitespace from task names', () => {
      const timeplan = makeTimeplan({
        items: [makeItem({ name: '  Leading Space Task' })],
      });
      const result = transformCanonicalTimeplan(timeplan);
      expect(result.success).toBe(true);
      expect(result.timeplan.items[0].name).toBe('Leading Space Task');
      expect(result.summary.namesTrimmed).toBe(1);
    });

    it('trims trailing whitespace from task names', () => {
      const timeplan = makeTimeplan({
        items: [makeItem({ name: 'Trailing Space Task   ' })],
      });
      const result = transformCanonicalTimeplan(timeplan);
      expect(result.success).toBe(true);
      expect(result.timeplan.items[0].name).toBe('Trailing Space Task');
    });

    it('trims both leading and trailing whitespace', () => {
      const timeplan = makeTimeplan({
        items: [makeItem({ name: '  Both Sides  ' })],
      });
      const result = transformCanonicalTimeplan(timeplan);
      expect(result.timeplan.items[0].name).toBe('Both Sides');
    });

    it('does not modify names without extra whitespace', () => {
      const timeplan = makeTimeplan({
        items: [makeItem({ name: 'Clean Name' })],
      });
      const result = transformCanonicalTimeplan(timeplan);
      expect(result.timeplan.items[0].name).toBe('Clean Name');
      expect(result.summary.namesTrimmed).toBe(0);
    });

    it('produces a NAME_TRIMMED warning when trimming occurs', () => {
      const timeplan = makeTimeplan({
        items: [makeItem({ canonicalId: 'trim-1', name: ' Needs Trim ' })],
      });
      const result = transformCanonicalTimeplan(timeplan);
      const trimWarning = result.warnings.find(w => w.code === 'NAME_TRIMMED');
      expect(trimWarning).toBeDefined();
      expect(trimWarning!.canonicalId).toBe('trim-1');
      expect(trimWarning!.originalValue).toBe(' Needs Trim ');
      expect(trimWarning!.normalizedValue).toBe('Needs Trim');
    });
  });

  describe('Date normalization', () => {
    it('strips time component from ISO datetime strings', () => {
      const timeplan = makeTimeplan({
        items: [makeItem({
          startDate: '2024-06-01T08:00:00Z' as any,
          finishDate: '2024-06-15T17:00:00+02:00' as any,
        })],
      });
      const result = transformCanonicalTimeplan(timeplan);
      expect(result.timeplan.items[0].startDate).toBe('2024-06-01');
      expect(result.timeplan.items[0].finishDate).toBe('2024-06-15');
    });

    it('preserves already-valid date-only strings', () => {
      const timeplan = makeTimeplan({
        items: [makeItem({ startDate: '2024-06-01', finishDate: '2024-06-15' })],
      });
      const result = transformCanonicalTimeplan(timeplan);
      expect(result.timeplan.items[0].startDate).toBe('2024-06-01');
      expect(result.timeplan.items[0].finishDate).toBe('2024-06-15');
      expect(result.summary.datesNormalized).toBe(0);
    });

    it('sets invalid date format to undefined', () => {
      const timeplan = makeTimeplan({
        items: [makeItem({ startDate: 'not-a-date' as any })],
      });
      const result = transformCanonicalTimeplan(timeplan);
      expect(result.timeplan.items[0].startDate).toBeUndefined();
    });

    it('produces DATE_TIME_STRIPPED warning when stripping time', () => {
      const timeplan = makeTimeplan({
        items: [makeItem({ startDate: '2024-03-15T09:30:00Z' as any })],
      });
      const result = transformCanonicalTimeplan(timeplan);
      const dateWarning = result.warnings.find(w => w.code === 'DATE_TIME_STRIPPED');
      expect(dateWarning).toBeDefined();
      expect(dateWarning!.field).toBe('startDate');
    });

    it('handles undefined dates gracefully', () => {
      const timeplan = makeTimeplan({
        items: [makeItem({ startDate: undefined, finishDate: undefined })],
      });
      const result = transformCanonicalTimeplan(timeplan);
      expect(result.success).toBe(true);
      expect(result.timeplan.items[0].startDate).toBeUndefined();
      expect(result.timeplan.items[0].finishDate).toBeUndefined();
    });
  });

  describe('Duration normalization', () => {
    it('sets NaN duration to undefined', () => {
      const timeplan = makeTimeplan({
        items: [makeItem({ durationDays: NaN })],
      });
      const result = transformCanonicalTimeplan(timeplan);
      expect(result.timeplan.items[0].durationDays).toBeUndefined();
      expect(result.summary.durationsNormalized).toBe(1);
    });

    it('sets Infinity duration to undefined', () => {
      const timeplan = makeTimeplan({
        items: [makeItem({ durationDays: Infinity })],
      });
      const result = transformCanonicalTimeplan(timeplan);
      expect(result.timeplan.items[0].durationDays).toBeUndefined();
    });

    it('sets milestone duration to 0 regardless of input', () => {
      const timeplan = makeTimeplan({
        items: [makeItem({ itemType: 'MILESTONE', durationDays: 5 })],
      });
      const result = transformCanonicalTimeplan(timeplan);
      expect(result.timeplan.items[0].durationDays).toBe(0);
    });

    it('preserves valid positive duration for tasks', () => {
      const timeplan = makeTimeplan({
        items: [makeItem({ durationDays: 14 })],
      });
      const result = transformCanonicalTimeplan(timeplan);
      expect(result.timeplan.items[0].durationDays).toBe(14);
    });

    it('produces MILESTONE_DURATION_ZEROED warning', () => {
      const timeplan = makeTimeplan({
        items: [makeItem({ canonicalId: 'ms-1', itemType: 'MILESTONE', durationDays: 3 })],
      });
      const result = transformCanonicalTimeplan(timeplan);
      const warn = result.warnings.find(w => w.code === 'MILESTONE_DURATION_ZEROED');
      expect(warn).toBeDefined();
      expect(warn!.originalValue).toBe(3);
      expect(warn!.normalizedValue).toBe(0);
    });
  });

  describe('Percent complete clamping', () => {
    it('clamps negative percent complete to 0', () => {
      const timeplan = makeTimeplan({
        items: [makeItem({ percentComplete: -10 })],
      });
      const result = transformCanonicalTimeplan(timeplan);
      expect(result.timeplan.items[0].percentComplete).toBe(0);
      expect(result.summary.percentCompletesClamped).toBe(1);
    });

    it('clamps percent complete > 100 to 100', () => {
      const timeplan = makeTimeplan({
        items: [makeItem({ percentComplete: 150 })],
      });
      const result = transformCanonicalTimeplan(timeplan);
      expect(result.timeplan.items[0].percentComplete).toBe(100);
    });

    it('rounds fractional percent complete to integer', () => {
      const timeplan = makeTimeplan({
        items: [makeItem({ percentComplete: 33.7 })],
      });
      const result = transformCanonicalTimeplan(timeplan);
      expect(result.timeplan.items[0].percentComplete).toBe(34);
    });

    it('preserves 0 percent complete', () => {
      const timeplan = makeTimeplan({
        items: [makeItem({ percentComplete: 0 })],
      });
      const result = transformCanonicalTimeplan(timeplan);
      expect(result.timeplan.items[0].percentComplete).toBe(0);
    });

    it('preserves 100 percent complete', () => {
      const timeplan = makeTimeplan({
        items: [makeItem({ percentComplete: 100 })],
      });
      const result = transformCanonicalTimeplan(timeplan);
      expect(result.timeplan.items[0].percentComplete).toBe(100);
    });

    it('produces PERCENT_COMPLETE_CLAMPED warning', () => {
      const timeplan = makeTimeplan({
        items: [makeItem({ canonicalId: 'clamp-1', percentComplete: -5 })],
      });
      const result = transformCanonicalTimeplan(timeplan);
      const warn = result.warnings.find(w => w.code === 'PERCENT_COMPLETE_CLAMPED');
      expect(warn).toBeDefined();
      expect(warn!.originalValue).toBe(-5);
      expect(warn!.normalizedValue).toBe(0);
    });
  });

  describe('Priority defaulting', () => {
    it('defaults invalid priority to medium', () => {
      const timeplan = makeTimeplan({
        items: [makeItem({ priority: 'urgent' as any })],
      });
      const result = transformCanonicalTimeplan(timeplan);
      expect(result.timeplan.items[0].priority).toBe('medium');
      expect(result.summary.prioritiesDefaulted).toBe(1);
    });

    it('preserves valid priorities', () => {
      for (const p of ['low', 'medium', 'high', 'critical'] as const) {
        const timeplan = makeTimeplan({ items: [makeItem({ priority: p })] });
        const result = transformCanonicalTimeplan(timeplan);
        expect(result.timeplan.items[0].priority).toBe(p);
      }
    });

    it('produces PRIORITY_DEFAULTED warning', () => {
      const timeplan = makeTimeplan({
        items: [makeItem({ priority: 'super_high' as any })],
      });
      const result = transformCanonicalTimeplan(timeplan);
      const warn = result.warnings.find(w => w.code === 'PRIORITY_DEFAULTED');
      expect(warn).toBeDefined();
      expect(warn!.originalValue).toBe('super_high');
    });
  });

  describe('Status defaulting', () => {
    it('defaults invalid status to not_started', () => {
      const timeplan = makeTimeplan({
        items: [makeItem({ status: 'active' as any })],
      });
      const result = transformCanonicalTimeplan(timeplan);
      expect(result.timeplan.items[0].status).toBe('not_started');
      expect(result.summary.statusesDefaulted).toBe(1);
    });

    it('preserves valid statuses', () => {
      for (const s of ['not_started', 'in_progress', 'completed', 'skipped', 'blocked'] as const) {
        const timeplan = makeTimeplan({ items: [makeItem({ status: s })] });
        const result = transformCanonicalTimeplan(timeplan);
        expect(result.timeplan.items[0].status).toBe(s);
      }
    });

    it('produces STATUS_DEFAULTED warning', () => {
      const timeplan = makeTimeplan({
        items: [makeItem({ status: 'unknown_state' as any })],
      });
      const result = transformCanonicalTimeplan(timeplan);
      const warn = result.warnings.find(w => w.code === 'STATUS_DEFAULTED');
      expect(warn).toBeDefined();
    });
  });

  describe('Outline level normalization', () => {
    it('normalizes negative outline level to 1', () => {
      const timeplan = makeTimeplan({
        items: [makeItem({ outlineLevel: -2 })],
      });
      const result = transformCanonicalTimeplan(timeplan);
      expect(result.timeplan.items[0].outlineLevel).toBe(1);
    });

    it('normalizes zero outline level to 1', () => {
      const timeplan = makeTimeplan({
        items: [makeItem({ outlineLevel: 0 })],
      });
      const result = transformCanonicalTimeplan(timeplan);
      expect(result.timeplan.items[0].outlineLevel).toBe(1);
    });

    it('rounds fractional outline level to nearest integer', () => {
      const timeplan = makeTimeplan({
        items: [makeItem({ outlineLevel: 2.7 })],
      });
      const result = transformCanonicalTimeplan(timeplan);
      expect(result.timeplan.items[0].outlineLevel).toBe(3);
    });

    it('preserves valid positive integer outline level', () => {
      const timeplan = makeTimeplan({
        items: [makeItem({ outlineLevel: 4 })],
      });
      const result = transformCanonicalTimeplan(timeplan);
      expect(result.timeplan.items[0].outlineLevel).toBe(4);
    });
  });

  describe('Dependency deduplication', () => {
    it('removes duplicate dependencies with same pred/succ/type', () => {
      const timeplan = makeTimeplan({
        items: [
          makeItem({ canonicalId: 'a', externalTaskId: 'ext-a' }),
          makeItem({ canonicalId: 'b', externalTaskId: 'ext-b' }),
        ],
        dependencies: [
          makeDependency({ predecessorCanonicalId: 'a', successorCanonicalId: 'b', type: 'FS' }),
          makeDependency({ predecessorCanonicalId: 'a', successorCanonicalId: 'b', type: 'FS' }),
          makeDependency({ predecessorCanonicalId: 'a', successorCanonicalId: 'b', type: 'FS' }),
        ],
      });
      const result = transformCanonicalTimeplan(timeplan);
      expect(result.timeplan.dependencies).toHaveLength(1);
      expect(result.summary.duplicateDependenciesRemoved).toBe(2);
    });

    it('keeps dependencies with different types', () => {
      const timeplan = makeTimeplan({
        items: [
          makeItem({ canonicalId: 'a', externalTaskId: 'ext-a' }),
          makeItem({ canonicalId: 'b', externalTaskId: 'ext-b' }),
        ],
        dependencies: [
          makeDependency({ predecessorCanonicalId: 'a', successorCanonicalId: 'b', type: 'FS' }),
          makeDependency({ predecessorCanonicalId: 'a', successorCanonicalId: 'b', type: 'SS' }),
        ],
      });
      const result = transformCanonicalTimeplan(timeplan);
      expect(result.timeplan.dependencies).toHaveLength(2);
      expect(result.summary.duplicateDependenciesRemoved).toBe(0);
    });

    it('produces DUPLICATE_DEPENDENCY_REMOVED warning', () => {
      const timeplan = makeTimeplan({
        items: [
          makeItem({ canonicalId: 'a', externalTaskId: 'ext-a' }),
          makeItem({ canonicalId: 'b', externalTaskId: 'ext-b' }),
        ],
        dependencies: [
          makeDependency({ predecessorCanonicalId: 'a', successorCanonicalId: 'b', type: 'FS' }),
          makeDependency({ predecessorCanonicalId: 'a', successorCanonicalId: 'b', type: 'FS' }),
        ],
      });
      const result = transformCanonicalTimeplan(timeplan);
      const warn = result.warnings.find(w => w.code === 'DUPLICATE_DEPENDENCY_REMOVED');
      expect(warn).toBeDefined();
    });

    it('normalizes non-finite lag to 0', () => {
      const timeplan = makeTimeplan({
        items: [
          makeItem({ canonicalId: 'a', externalTaskId: 'ext-a' }),
          makeItem({ canonicalId: 'b', externalTaskId: 'ext-b' }),
        ],
        dependencies: [
          makeDependency({ predecessorCanonicalId: 'a', successorCanonicalId: 'b', lagDays: NaN }),
        ],
      });
      const result = transformCanonicalTimeplan(timeplan);
      expect(result.timeplan.dependencies[0].lagDays).toBe(0);
    });
  });

  describe('Deterministic output', () => {
    it('produces identical output when called twice with same input', () => {
      const timeplan = makeHierarchyTimeplan();
      const result1 = transformCanonicalTimeplan(timeplan);
      const result2 = transformCanonicalTimeplan(timeplan);
      expect(JSON.stringify(result1.timeplan)).toBe(JSON.stringify(result2.timeplan));
      expect(JSON.stringify(result1.warnings)).toBe(JSON.stringify(result2.warnings));
      expect(JSON.stringify(result1.summary)).toBe(JSON.stringify(result2.summary));
    });

    it('does not mutate the input timeplan', () => {
      const timeplan = makeTimeplan({
        items: [makeItem({ name: '  Trimme  ', percentComplete: 150 })],
      });
      const originalItems = JSON.stringify(timeplan.items);
      transformCanonicalTimeplan(timeplan);
      expect(JSON.stringify(timeplan.items)).toBe(originalItems);
    });
  });

  describe('Parent reference normalization', () => {
    it('converts empty string parentCanonicalId to null', () => {
      const timeplan = makeTimeplan({
        items: [makeItem({ parentCanonicalId: '' })],
      });
      const result = transformCanonicalTimeplan(timeplan);
      expect(result.timeplan.items[0].parentCanonicalId).toBeNull();
    });

    it('preserves null parentCanonicalId', () => {
      const timeplan = makeTimeplan({
        items: [makeItem({ parentCanonicalId: null })],
      });
      const result = transformCanonicalTimeplan(timeplan);
      expect(result.timeplan.items[0].parentCanonicalId).toBeNull();
    });

    it('preserves valid parentCanonicalId references', () => {
      const timeplan = makeTimeplan({
        items: [
          makeItem({ canonicalId: 'parent-1', externalTaskId: 'ext-p', itemType: 'SUMMARY_TASK' }),
          makeItem({ canonicalId: 'child-1', externalTaskId: 'ext-c', parentCanonicalId: 'parent-1' }),
        ],
      });
      const result = transformCanonicalTimeplan(timeplan);
      expect(result.timeplan.items[1].parentCanonicalId).toBe('parent-1');
    });
  });

  describe('Item type normalization', () => {
    it('defaults invalid item type to TASK', () => {
      const timeplan = makeTimeplan({
        items: [makeItem({ itemType: 'INVALID_TYPE' as any })],
      });
      const result = transformCanonicalTimeplan(timeplan);
      expect(result.timeplan.items[0].itemType).toBe('TASK');
    });

    it('preserves valid item types', () => {
      for (const type of ['TASK', 'SUMMARY_TASK', 'MILESTONE'] as const) {
        const timeplan = makeTimeplan({ items: [makeItem({ itemType: type })] });
        const result = transformCanonicalTimeplan(timeplan);
        expect(result.timeplan.items[0].itemType).toBe(type);
      }
    });

    it('produces ITEM_TYPE_DEFAULTED warning', () => {
      const timeplan = makeTimeplan({
        items: [makeItem({ itemType: 'PHASE' as any })],
      });
      const result = transformCanonicalTimeplan(timeplan);
      const warn = result.warnings.find(w => w.code === 'ITEM_TYPE_DEFAULTED');
      expect(warn).toBeDefined();
      expect(warn!.originalValue).toBe('PHASE');
      expect(warn!.normalizedValue).toBe('TASK');
    });
  });

  describe('Null/undefined input handling', () => {
    it('returns failure for null input', () => {
      const result = transformCanonicalTimeplan(null as any);
      expect(result.success).toBe(false);
      expect(result.error).toContain('null or undefined');
    });

    it('returns failure for undefined input', () => {
      const result = transformCanonicalTimeplan(undefined as any);
      expect(result.success).toBe(false);
      expect(result.error).toContain('null or undefined');
    });

    it('returns failure for timeplan with no items array', () => {
      const timeplan = { source: {}, project: {} } as any;
      const result = transformCanonicalTimeplan(timeplan);
      expect(result.success).toBe(false);
      expect(result.error).toContain('no items array');
    });

    it('handles empty items array successfully', () => {
      const timeplan = makeTimeplan({ items: [] });
      const result = transformCanonicalTimeplan(timeplan);
      expect(result.success).toBe(true);
      expect(result.timeplan.items).toHaveLength(0);
      expect(result.summary.totalItems).toBe(0);
    });
  });

  describe('Summary statistics', () => {
    it('reports correct total items count', () => {
      const timeplan = makeHierarchyTimeplan();
      const result = transformCanonicalTimeplan(timeplan);
      expect(result.summary.totalItems).toBe(5);
    });

    it('reports correct total dependencies count', () => {
      const timeplan = makeHierarchyTimeplan();
      const result = transformCanonicalTimeplan(timeplan);
      expect(result.summary.totalDependencies).toBe(2);
    });

    it('increments itemsNormalized for each normalized item', () => {
      const timeplan = makeTimeplan({
        items: [
          makeItem({ canonicalId: 'a', externalTaskId: 'ext-a', name: '  trimmed  ' }),
          makeItem({ canonicalId: 'b', externalTaskId: 'ext-b', name: 'clean' }),
          makeItem({ canonicalId: 'c', externalTaskId: 'ext-c', percentComplete: 200 }),
        ],
      });
      const result = transformCanonicalTimeplan(timeplan);
      expect(result.summary.itemsNormalized).toBe(2);
    });
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// B. VALIDATION ENGINE TESTS
// ═══════════════════════════════════════════════════════════════════════════════

describe('TPI-5: Validation Engine', () => {
  describe('Valid timeplan', () => {
    it('passes validation for a well-formed timeplan', () => {
      const timeplan = makeTimeplan();
      const result = validateCanonicalTimeplan(timeplan);
      expect(result.valid).toBe(true);
      expect(result.errors).toHaveLength(0);
    });

    it('reports correct summary counts for valid timeplan', () => {
      const timeplan = makeTimeplan();
      const result = validateCanonicalTimeplan(timeplan);
      expect(result.summary.totalItems).toBe(2);
      expect(result.summary.validItems).toBe(2);
      expect(result.summary.errorCount).toBe(0);
    });
  });

  describe('MISSING_TASK_NAME', () => {
    it('reports error for empty name', () => {
      const timeplan = makeTimeplan({
        items: [makeItem({ name: '' })],
      });
      const result = validateCanonicalTimeplan(timeplan);
      expect(result.valid).toBe(false);
      const err = result.errors.find(e => e.code === 'MISSING_TASK_NAME');
      expect(err).toBeDefined();
    });

    it('reports error for whitespace-only name', () => {
      const timeplan = makeTimeplan({
        items: [makeItem({ name: '   ' })],
      });
      const result = validateCanonicalTimeplan(timeplan);
      expect(result.valid).toBe(false);
      const err = result.errors.find(e => e.code === 'MISSING_TASK_NAME');
      expect(err).toBeDefined();
    });

    it('reports error for null name', () => {
      const timeplan = makeTimeplan({
        items: [makeItem({ name: null as any })],
      });
      const result = validateCanonicalTimeplan(timeplan);
      expect(result.valid).toBe(false);
    });
  });

  describe('DUPLICATE_EXTERNAL_ID', () => {
    it('reports error when two items share the same externalTaskId', () => {
      const timeplan = makeTimeplan({
        items: [
          makeItem({ canonicalId: 'a', externalTaskId: 'same-id', name: 'Task A' }),
          makeItem({ canonicalId: 'b', externalTaskId: 'same-id', name: 'Task B' }),
        ],
      });
      const result = validateCanonicalTimeplan(timeplan);
      expect(result.valid).toBe(false);
      const errs = result.errors.filter(e => e.code === 'DUPLICATE_EXTERNAL_ID');
      expect(errs.length).toBeGreaterThanOrEqual(2);
    });

    it('does not report error for unique externalTaskIds', () => {
      const timeplan = makeTimeplan({
        items: [
          makeItem({ canonicalId: 'a', externalTaskId: 'ext-a' }),
          makeItem({ canonicalId: 'b', externalTaskId: 'ext-b' }),
        ],
      });
      const result = validateCanonicalTimeplan(timeplan);
      const errs = result.errors.filter(e => e.code === 'DUPLICATE_EXTERNAL_ID');
      expect(errs).toHaveLength(0);
    });
  });

  describe('INVALID_DATE_FORMAT', () => {
    it('reports error for non-ISO start date', () => {
      const timeplan = makeTimeplan({
        items: [makeItem({ startDate: '06/01/2024' })],
      });
      const result = validateCanonicalTimeplan(timeplan);
      expect(result.valid).toBe(false);
      const err = result.errors.find(e => e.code === 'INVALID_DATE_FORMAT');
      expect(err).toBeDefined();
    });

    it('reports error for impossible calendar date', () => {
      const timeplan = makeTimeplan({
        items: [makeItem({ startDate: '2024-13-01' })],
      });
      const result = validateCanonicalTimeplan(timeplan);
      expect(result.valid).toBe(false);
      const err = result.errors.find(e => e.code === 'INVALID_DATE_FORMAT');
      expect(err).toBeDefined();
    });

    it('reports error for Feb 30', () => {
      const timeplan = makeTimeplan({
        items: [makeItem({ finishDate: '2024-02-30' })],
      });
      const result = validateCanonicalTimeplan(timeplan);
      expect(result.valid).toBe(false);
    });

    it('accepts valid ISO date', () => {
      const timeplan = makeTimeplan({
        items: [makeItem({ startDate: '2024-06-15', finishDate: '2024-06-30' })],
      });
      const result = validateCanonicalTimeplan(timeplan);
      const dateErrors = result.errors.filter(e => e.code === 'INVALID_DATE_FORMAT');
      expect(dateErrors).toHaveLength(0);
    });
  });

  describe('FINISH_BEFORE_START', () => {
    it('reports error when finish date is before start date', () => {
      const timeplan = makeTimeplan({
        items: [makeItem({ startDate: '2024-06-15', finishDate: '2024-06-01' })],
      });
      const result = validateCanonicalTimeplan(timeplan);
      expect(result.valid).toBe(false);
      const err = result.errors.find(e => e.code === 'FINISH_BEFORE_START');
      expect(err).toBeDefined();
    });

    it('does not report error when finish equals start (zero-duration task)', () => {
      const timeplan = makeTimeplan({
        items: [makeItem({ startDate: '2024-06-15', finishDate: '2024-06-15' })],
      });
      const result = validateCanonicalTimeplan(timeplan);
      const err = result.errors.find(e => e.code === 'FINISH_BEFORE_START');
      expect(err).toBeUndefined();
    });

    it('does not check when one date is missing', () => {
      const timeplan = makeTimeplan({
        items: [makeItem({ startDate: '2024-06-15', finishDate: undefined })],
      });
      const result = validateCanonicalTimeplan(timeplan);
      const err = result.errors.find(e => e.code === 'FINISH_BEFORE_START');
      expect(err).toBeUndefined();
    });
  });

  describe('INVALID_DURATION', () => {
    it('reports error for negative duration on a task', () => {
      const timeplan = makeTimeplan({
        items: [makeItem({ durationDays: -5, itemType: 'TASK' })],
      });
      const result = validateCanonicalTimeplan(timeplan);
      expect(result.valid).toBe(false);
      const err = result.errors.find(e => e.code === 'INVALID_DURATION');
      expect(err).toBeDefined();
    });

    it('does not report error for zero duration on milestone', () => {
      const timeplan = makeTimeplan({
        items: [makeItem({ durationDays: 0, itemType: 'MILESTONE', startDate: '2024-06-01', finishDate: '2024-06-01' })],
      });
      const result = validateCanonicalTimeplan(timeplan);
      const err = result.errors.find(e => e.code === 'INVALID_DURATION');
      expect(err).toBeUndefined();
    });

    it('accepts zero duration on a task', () => {
      const timeplan = makeTimeplan({
        items: [makeItem({ durationDays: 0, itemType: 'TASK' })],
      });
      const result = validateCanonicalTimeplan(timeplan);
      const err = result.errors.find(e => e.code === 'INVALID_DURATION');
      expect(err).toBeUndefined();
    });
  });

  describe('INVALID_PERCENT_COMPLETE', () => {
    it('reports error for percent complete > 100', () => {
      const timeplan = makeTimeplan({
        items: [makeItem({ percentComplete: 150 })],
      });
      const result = validateCanonicalTimeplan(timeplan);
      expect(result.valid).toBe(false);
      const err = result.errors.find(e => e.code === 'INVALID_PERCENT_COMPLETE');
      expect(err).toBeDefined();
    });

    it('reports error for negative percent complete', () => {
      const timeplan = makeTimeplan({
        items: [makeItem({ percentComplete: -10 })],
      });
      const result = validateCanonicalTimeplan(timeplan);
      expect(result.valid).toBe(false);
    });

    it('reports error for non-finite percent complete', () => {
      const timeplan = makeTimeplan({
        items: [makeItem({ percentComplete: Infinity })],
      });
      const result = validateCanonicalTimeplan(timeplan);
      expect(result.valid).toBe(false);
    });

    it('accepts valid percent complete values', () => {
      for (const pct of [0, 25, 50, 75, 100]) {
        const timeplan = makeTimeplan({
          items: [makeItem({ percentComplete: pct })],
        });
        const result = validateCanonicalTimeplan(timeplan);
        const err = result.errors.find(e => e.code === 'INVALID_PERCENT_COMPLETE');
        expect(err).toBeUndefined();
      }
    });
  });

  describe('INVALID_HIERARCHY (parent not found)', () => {
    it('reports error when parentCanonicalId references non-existent item', () => {
      const timeplan = makeTimeplan({
        items: [makeItem({ parentCanonicalId: 'non-existent-parent' })],
      });
      const result = validateCanonicalTimeplan(timeplan);
      expect(result.valid).toBe(false);
      const err = result.errors.find(e => e.code === 'INVALID_HIERARCHY');
      expect(err).toBeDefined();
    });

    it('does not report error for null parent (root items)', () => {
      const timeplan = makeTimeplan({
        items: [makeItem({ parentCanonicalId: null })],
      });
      const result = validateCanonicalTimeplan(timeplan);
      const err = result.errors.filter(e => e.code === 'INVALID_HIERARCHY');
      expect(err).toHaveLength(0);
    });

    it('accepts valid parent references', () => {
      const timeplan = makeTimeplan({
        items: [
          makeItem({ canonicalId: 'parent', externalTaskId: 'ext-p', itemType: 'SUMMARY_TASK' }),
          makeItem({ canonicalId: 'child', externalTaskId: 'ext-c', parentCanonicalId: 'parent' }),
        ],
      });
      const result = validateCanonicalTimeplan(timeplan);
      const err = result.errors.filter(e => e.code === 'INVALID_HIERARCHY');
      expect(err).toHaveLength(0);
    });
  });

  describe('SELF_PARENT', () => {
    it('reports error when a task references itself as parent', () => {
      const timeplan = makeTimeplan({
        items: [makeItem({ canonicalId: 'self-ref', parentCanonicalId: 'self-ref' })],
      });
      const result = validateCanonicalTimeplan(timeplan);
      expect(result.valid).toBe(false);
      const err = result.errors.find(e =>
        e.code === 'INVALID_HIERARCHY' && e.message.toLowerCase().includes('self-parent')
      );
      expect(err).toBeDefined();
    });
  });

  describe('Circular parent detection', () => {
    it('detects simple two-node parent cycle (A→B→A)', () => {
      const timeplan = makeTimeplan({
        items: [
          makeItem({ canonicalId: 'a', externalTaskId: 'ext-a', parentCanonicalId: 'b' }),
          makeItem({ canonicalId: 'b', externalTaskId: 'ext-b', parentCanonicalId: 'a' }),
        ],
      });
      const result = validateCanonicalTimeplan(timeplan);
      expect(result.valid).toBe(false);
      const cycleErrors = result.errors.filter(e =>
        e.message.toLowerCase().includes('circular parent')
      );
      expect(cycleErrors.length).toBeGreaterThan(0);
    });

    it('detects three-node parent cycle (A→B→C→A)', () => {
      const timeplan = makeTimeplan({
        items: [
          makeItem({ canonicalId: 'a', externalTaskId: 'ext-a', parentCanonicalId: 'c' }),
          makeItem({ canonicalId: 'b', externalTaskId: 'ext-b', parentCanonicalId: 'a' }),
          makeItem({ canonicalId: 'c', externalTaskId: 'ext-c', parentCanonicalId: 'b' }),
        ],
      });
      const result = validateCanonicalTimeplan(timeplan);
      expect(result.valid).toBe(false);
    });

    it('does not report cycle for valid deep hierarchy', () => {
      const timeplan = makeTimeplan({
        items: [
          makeItem({ canonicalId: 'a', externalTaskId: 'ext-a', parentCanonicalId: null, itemType: 'SUMMARY_TASK' }),
          makeItem({ canonicalId: 'b', externalTaskId: 'ext-b', parentCanonicalId: 'a', itemType: 'SUMMARY_TASK', outlineLevel: 2 }),
          makeItem({ canonicalId: 'c', externalTaskId: 'ext-c', parentCanonicalId: 'b', outlineLevel: 3 }),
          makeItem({ canonicalId: 'd', externalTaskId: 'ext-d', parentCanonicalId: 'c', outlineLevel: 4 }),
        ],
      });
      const result = validateCanonicalTimeplan(timeplan);
      const cycleErrors = result.errors.filter(e =>
        e.message.toLowerCase().includes('circular parent')
      );
      expect(cycleErrors).toHaveLength(0);
    });
  });

  describe('INVALID_DEPENDENCY_REFERENCE', () => {
    it('reports error when predecessor does not exist', () => {
      const timeplan = makeTimeplan({
        items: [makeItem({ canonicalId: 'a', externalTaskId: 'ext-a' })],
        dependencies: [makeDependency({ predecessorCanonicalId: 'nonexistent', successorCanonicalId: 'a' })],
      });
      const result = validateCanonicalTimeplan(timeplan);
      expect(result.valid).toBe(false);
      const err = result.errors.find(e => e.code === 'INVALID_DEPENDENCY_REFERENCE');
      expect(err).toBeDefined();
    });

    it('reports error when successor does not exist', () => {
      const timeplan = makeTimeplan({
        items: [makeItem({ canonicalId: 'a', externalTaskId: 'ext-a' })],
        dependencies: [makeDependency({ predecessorCanonicalId: 'a', successorCanonicalId: 'nonexistent' })],
      });
      const result = validateCanonicalTimeplan(timeplan);
      expect(result.valid).toBe(false);
    });

    it('accepts dependencies with valid references', () => {
      const timeplan = makeTimeplan({
        items: [
          makeItem({ canonicalId: 'a', externalTaskId: 'ext-a' }),
          makeItem({ canonicalId: 'b', externalTaskId: 'ext-b', startDate: '2024-07-01', finishDate: '2024-07-15' }),
        ],
        dependencies: [makeDependency({ predecessorCanonicalId: 'a', successorCanonicalId: 'b' })],
      });
      const result = validateCanonicalTimeplan(timeplan);
      const err = result.errors.filter(e => e.code === 'INVALID_DEPENDENCY_REFERENCE');
      expect(err).toHaveLength(0);
    });
  });

  describe('SELF_DEPENDENCY', () => {
    it('reports error when a task depends on itself', () => {
      const timeplan = makeTimeplan({
        items: [makeItem({ canonicalId: 'a', externalTaskId: 'ext-a' })],
        dependencies: [makeDependency({ predecessorCanonicalId: 'a', successorCanonicalId: 'a' })],
      });
      const result = validateCanonicalTimeplan(timeplan);
      expect(result.valid).toBe(false);
      const err = result.errors.find(e =>
        e.code === 'INVALID_DEPENDENCY_REFERENCE' && e.message.toLowerCase().includes('self-dependency')
      );
      expect(err).toBeDefined();
    });
  });

  describe('DUPLICATE_DEPENDENCY', () => {
    it('reports warning for duplicate dependency', () => {
      const timeplan = makeTimeplan({
        items: [
          makeItem({ canonicalId: 'a', externalTaskId: 'ext-a' }),
          makeItem({ canonicalId: 'b', externalTaskId: 'ext-b', startDate: '2024-07-01', finishDate: '2024-07-15' }),
        ],
        dependencies: [
          makeDependency({ predecessorCanonicalId: 'a', successorCanonicalId: 'b', type: 'FS' }),
          makeDependency({ predecessorCanonicalId: 'a', successorCanonicalId: 'b', type: 'FS' }),
        ],
      });
      const result = validateCanonicalTimeplan(timeplan);
      // Duplicate dependency is a warning (non-blocking)
      const warn = result.warnings.find(w =>
        w.message.toLowerCase().includes('duplicate dependency')
      );
      expect(warn).toBeDefined();
    });
  });

  describe('INVALID_DEPENDENCY_TYPE', () => {
    it('reports error for invalid dependency type', () => {
      const timeplan = makeTimeplan({
        items: [
          makeItem({ canonicalId: 'a', externalTaskId: 'ext-a' }),
          makeItem({ canonicalId: 'b', externalTaskId: 'ext-b', startDate: '2024-07-01', finishDate: '2024-07-15' }),
        ],
        dependencies: [makeDependency({ predecessorCanonicalId: 'a', successorCanonicalId: 'b', type: 'XY' as any })],
      });
      const result = validateCanonicalTimeplan(timeplan);
      expect(result.valid).toBe(false);
      const err = result.errors.find(e =>
        e.message.toLowerCase().includes('invalid dependency type')
      );
      expect(err).toBeDefined();
    });

    it('accepts all valid dependency types', () => {
      for (const depType of ['FS', 'SS', 'FF', 'SF'] as const) {
        const timeplan = makeTimeplan({
          items: [
            makeItem({ canonicalId: 'a', externalTaskId: 'ext-a' }),
            makeItem({ canonicalId: 'b', externalTaskId: 'ext-b', startDate: '2024-07-01', finishDate: '2024-07-15' }),
          ],
          dependencies: [makeDependency({ predecessorCanonicalId: 'a', successorCanonicalId: 'b', type: depType })],
        });
        const result = validateCanonicalTimeplan(timeplan);
        const typeErrors = result.errors.filter(e =>
          e.message.toLowerCase().includes('invalid dependency type')
        );
        expect(typeErrors).toHaveLength(0);
      }
    });
  });

  describe('CIRCULAR_DEPENDENCY', () => {
    it('detects simple two-node cycle (A→B→A)', () => {
      const timeplan = makeTimeplan({
        items: [
          makeItem({ canonicalId: 'a', externalTaskId: 'ext-a' }),
          makeItem({ canonicalId: 'b', externalTaskId: 'ext-b', startDate: '2024-07-01', finishDate: '2024-07-15' }),
        ],
        dependencies: [
          makeDependency({ predecessorCanonicalId: 'a', successorCanonicalId: 'b' }),
          makeDependency({ predecessorCanonicalId: 'b', successorCanonicalId: 'a' }),
        ],
      });
      const result = validateCanonicalTimeplan(timeplan);
      expect(result.valid).toBe(false);
      const err = result.errors.find(e => e.code === 'CIRCULAR_DEPENDENCY');
      expect(err).toBeDefined();
    });

    it('detects three-node cycle (A→B→C→A)', () => {
      const timeplan = makeTimeplan({
        items: [
          makeItem({ canonicalId: 'a', externalTaskId: 'ext-a' }),
          makeItem({ canonicalId: 'b', externalTaskId: 'ext-b', startDate: '2024-07-01', finishDate: '2024-07-15' }),
          makeItem({ canonicalId: 'c', externalTaskId: 'ext-c', startDate: '2024-08-01', finishDate: '2024-08-15' }),
        ],
        dependencies: [
          makeDependency({ predecessorCanonicalId: 'a', successorCanonicalId: 'b' }),
          makeDependency({ predecessorCanonicalId: 'b', successorCanonicalId: 'c' }),
          makeDependency({ predecessorCanonicalId: 'c', successorCanonicalId: 'a' }),
        ],
      });
      const result = validateCanonicalTimeplan(timeplan);
      expect(result.valid).toBe(false);
      const err = result.errors.find(e => e.code === 'CIRCULAR_DEPENDENCY');
      expect(err).toBeDefined();
    });

    it('does not report cycle for valid linear chain', () => {
      const timeplan = makeTimeplan({
        items: [
          makeItem({ canonicalId: 'a', externalTaskId: 'ext-a' }),
          makeItem({ canonicalId: 'b', externalTaskId: 'ext-b', startDate: '2024-07-01', finishDate: '2024-07-15' }),
          makeItem({ canonicalId: 'c', externalTaskId: 'ext-c', startDate: '2024-08-01', finishDate: '2024-08-15' }),
        ],
        dependencies: [
          makeDependency({ predecessorCanonicalId: 'a', successorCanonicalId: 'b' }),
          makeDependency({ predecessorCanonicalId: 'b', successorCanonicalId: 'c' }),
        ],
      });
      const result = validateCanonicalTimeplan(timeplan);
      const err = result.errors.find(e => e.code === 'CIRCULAR_DEPENDENCY');
      expect(err).toBeUndefined();
    });
  });

  describe('EMPTY_TIMEPLAN', () => {
    it('reports error for timeplan with zero items', () => {
      const timeplan = makeTimeplan({ items: [] });
      const result = validateCanonicalTimeplan(timeplan);
      expect(result.valid).toBe(false);
      const err = result.errors.find(e => e.code === 'EMPTY_TIMEPLAN');
      expect(err).toBeDefined();
    });

    it('reports error for timeplan with undefined items', () => {
      const timeplan = { ...makeTimeplan(), items: undefined } as any;
      const result = validateCanonicalTimeplan(timeplan);
      expect(result.valid).toBe(false);
    });
  });

  describe('Warnings: MISSING_DATES', () => {
    it('produces warning when task has no start and no finish date', () => {
      const timeplan = makeTimeplan({
        items: [makeItem({ startDate: undefined, finishDate: undefined })],
      });
      const result = validateCanonicalTimeplan(timeplan);
      const warn = result.warnings.find(w => w.code === 'MISSING_DATES');
      expect(warn).toBeDefined();
    });

    it('does not warn if at least one date is present', () => {
      const timeplan = makeTimeplan({
        items: [makeItem({ startDate: '2024-06-01', finishDate: undefined })],
      });
      const result = validateCanonicalTimeplan(timeplan);
      const warn = result.warnings.find(w => w.code === 'MISSING_DATES');
      expect(warn).toBeUndefined();
    });
  });

  describe('Warnings: MISSING_DURATION', () => {
    it('produces warning when TASK has no duration', () => {
      const timeplan = makeTimeplan({
        items: [makeItem({ durationDays: undefined, itemType: 'TASK' })],
      });
      const result = validateCanonicalTimeplan(timeplan);
      const warn = result.warnings.find(w => w.code === 'MISSING_DURATION');
      expect(warn).toBeDefined();
    });

    it('does not warn for MILESTONE without duration', () => {
      const timeplan = makeTimeplan({
        items: [makeItem({ durationDays: undefined, itemType: 'MILESTONE', startDate: '2024-06-01', finishDate: '2024-06-01' })],
      });
      const result = validateCanonicalTimeplan(timeplan);
      const warn = result.warnings.find(w => w.code === 'MISSING_DURATION');
      expect(warn).toBeUndefined();
    });
  });

  describe('Warnings: SUMMARY_TASK_WITH_DURATION', () => {
    it('produces warning when summary task has explicit positive duration', () => {
      const timeplan = makeTimeplan({
        items: [makeItem({ itemType: 'SUMMARY_TASK', durationDays: 30 })],
      });
      const result = validateCanonicalTimeplan(timeplan);
      const warn = result.warnings.find(w => w.code === 'SUMMARY_TASK_WITH_DURATION');
      expect(warn).toBeDefined();
    });

    it('does not warn for summary task with zero duration', () => {
      const timeplan = makeTimeplan({
        items: [makeItem({ itemType: 'SUMMARY_TASK', durationDays: 0 })],
      });
      const result = validateCanonicalTimeplan(timeplan);
      const warn = result.warnings.find(w => w.code === 'SUMMARY_TASK_WITH_DURATION');
      expect(warn).toBeUndefined();
    });
  });

  describe('UNKNOWN_DEPARTMENT warning', () => {
    it('produces warning when department does not match known departments', () => {
      const timeplan = makeTimeplan({
        items: [makeItem({ departmentRaw: 'Unknown Dept' })],
      });
      const result = validateCanonicalTimeplan(timeplan, {
        knownDepartments: ['Engineering', 'Design', 'Quality'],
      });
      const warn = result.warnings.find(w => w.code === 'UNKNOWN_DEPARTMENT');
      expect(warn).toBeDefined();
    });

    it('does not warn when department matches (case-insensitive)', () => {
      const timeplan = makeTimeplan({
        items: [makeItem({ departmentRaw: 'engineering' })],
      });
      const result = validateCanonicalTimeplan(timeplan, {
        knownDepartments: ['Engineering', 'Design'],
      });
      const warn = result.warnings.find(w => w.code === 'UNKNOWN_DEPARTMENT');
      expect(warn).toBeUndefined();
    });

    it('does not warn when no knownDepartments provided', () => {
      const timeplan = makeTimeplan({
        items: [makeItem({ departmentRaw: 'Any Dept' })],
      });
      const result = validateCanonicalTimeplan(timeplan);
      const warn = result.warnings.find(w => w.code === 'UNKNOWN_DEPARTMENT');
      expect(warn).toBeUndefined();
    });
  });

  describe('Validation status', () => {
    it('returns valid=true with warnings when only warnings exist', () => {
      const timeplan = makeTimeplan({
        items: [makeItem({ durationDays: undefined, startDate: undefined, finishDate: undefined })],
      });
      const result = validateCanonicalTimeplan(timeplan);
      expect(result.valid).toBe(true);
      expect(result.warnings.length).toBeGreaterThan(0);
    });

    it('returns valid=false with errors when blocking issues exist', () => {
      const timeplan = makeTimeplan({
        items: [makeItem({ name: '' })],
      });
      const result = validateCanonicalTimeplan(timeplan);
      expect(result.valid).toBe(false);
      expect(result.errors.length).toBeGreaterThan(0);
    });

    it('accumulates multiple errors from different items', () => {
      const timeplan = makeTimeplan({
        items: [
          makeItem({ canonicalId: 'a', externalTaskId: 'ext-a', name: '' }),
          makeItem({ canonicalId: 'b', externalTaskId: 'ext-b', startDate: '2024-06-20', finishDate: '2024-06-01' }),
        ],
      });
      const result = validateCanonicalTimeplan(timeplan);
      expect(result.valid).toBe(false);
      expect(result.errors.length).toBeGreaterThanOrEqual(2);
    });
  });

  describe('INVALID_ITEM_TYPE (post-transformation check)', () => {
    it('reports error for unrecognized item type', () => {
      const timeplan = makeTimeplan({
        items: [makeItem({ itemType: 'PHASE' as any })],
      });
      const result = validateCanonicalTimeplan(timeplan);
      expect(result.valid).toBe(false);
    });
  });

  describe('Multiple validation rules interaction', () => {
    it('reports multiple errors for one deeply invalid item', () => {
      const timeplan = makeTimeplan({
        items: [makeItem({
          name: '',
          startDate: '2024-06-30',
          finishDate: '2024-06-01',
          percentComplete: 200,
          durationDays: -5,
          parentCanonicalId: 'nonexistent',
        })],
      });
      const result = validateCanonicalTimeplan(timeplan);
      expect(result.valid).toBe(false);
      // Should have at least: MISSING_TASK_NAME, FINISH_BEFORE_START, INVALID_PERCENT_COMPLETE, INVALID_DURATION, INVALID_HIERARCHY
      expect(result.errors.length).toBeGreaterThanOrEqual(5);
    });
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// C. PREVIEW ENGINE TESTS
// ═══════════════════════════════════════════════════════════════════════════════

describe('TPI-5: Preview Engine', () => {
  describe('determineValidationStatus', () => {
    it('returns VALID when no errors and no warnings', () => {
      const result = { valid: true, errors: [] as any[], warnings: [] as any[], summary: { totalItems: 1, validItems: 1, errorCount: 0, warningCount: 0 } };
      expect(determineValidationStatus(result as any)).toBe('VALID');
    });

    it('returns VALID_WITH_WARNINGS when no errors but has warnings', () => {
      const result = {
        valid: true,
        errors: [] as any[],
        warnings: [{ severity: 'warning' as const, code: 'MISSING_DATES' as const, message: 'test' }],
        summary: { totalItems: 1, validItems: 1, errorCount: 0, warningCount: 1 },
      };
      expect(determineValidationStatus(result as any)).toBe('VALID_WITH_WARNINGS');
    });

    it('returns INVALID when errors exist', () => {
      const result = {
        valid: false,
        errors: [{ severity: 'error' as const, code: 'MISSING_TASK_NAME' as const, message: 'test' }],
        warnings: [] as any[],
        summary: { totalItems: 1, validItems: 0, errorCount: 1, warningCount: 0 },
      };
      expect(determineValidationStatus(result as any)).toBe('INVALID');
    });

    it('returns INVALID when both errors and warnings exist', () => {
      const result = {
        valid: false,
        errors: [{ severity: 'error' as const, code: 'MISSING_TASK_NAME' as const, message: 'test' }],
        warnings: [{ severity: 'warning' as const, code: 'MISSING_DATES' as const, message: 'test' }],
        summary: { totalItems: 1, validItems: 0, errorCount: 1, warningCount: 1 },
      };
      expect(determineValidationStatus(result as any)).toBe('INVALID');
    });
  });

  describe('generateFullImportPreview — Correct counts', () => {
    it('reports correct totalItems', () => {
      const timeplan = makeHierarchyTimeplan();
      const validationResult = validateCanonicalTimeplan(timeplan);
      const preview = generateFullImportPreview(timeplan, validationResult);
      expect(preview.summary.totalItems).toBe(5);
    });

    it('reports correct task/summary/milestone breakdown', () => {
      const timeplan = makeHierarchyTimeplan();
      const validationResult = validateCanonicalTimeplan(timeplan);
      const preview = generateFullImportPreview(timeplan, validationResult);
      expect(preview.summary.taskCount).toBe(3); // child-1, child-2, grandchild-1
      expect(preview.summary.summaryTaskCount).toBe(1); // root-1
      expect(preview.summary.milestoneCount).toBe(1); // milestone-1
    });

    it('reports correct dependency count', () => {
      const timeplan = makeHierarchyTimeplan();
      const validationResult = validateCanonicalTimeplan(timeplan);
      const preview = generateFullImportPreview(timeplan, validationResult);
      expect(preview.summary.dependencyCount).toBe(2);
    });
  });

  describe('generateFullImportPreview — Date range', () => {
    it('reports correct earliest start date', () => {
      const timeplan = makeHierarchyTimeplan();
      const validationResult = validateCanonicalTimeplan(timeplan);
      const preview = generateFullImportPreview(timeplan, validationResult);
      expect(preview.dateRange.earliestStart).toBe('2024-06-01');
    });

    it('reports correct latest finish date', () => {
      const timeplan = makeHierarchyTimeplan();
      const validationResult = validateCanonicalTimeplan(timeplan);
      const preview = generateFullImportPreview(timeplan, validationResult);
      expect(preview.dateRange.latestFinish).toBe('2024-08-01');
    });

    it('calculates correct span in days', () => {
      const timeplan = makeTimeplan({
        items: [
          makeItem({ canonicalId: 'a', externalTaskId: 'ext-a', startDate: '2024-01-01', finishDate: '2024-01-31' }),
          makeItem({ canonicalId: 'b', externalTaskId: 'ext-b', startDate: '2024-02-01', finishDate: '2024-02-28' }),
        ],
      });
      const validationResult = validateCanonicalTimeplan(timeplan);
      const preview = generateFullImportPreview(timeplan, validationResult);
      // From Jan 1 to Feb 28 = 58 days
      expect(preview.dateRange.spanDays).toBe(58);
    });

    it('handles items without dates in count', () => {
      const timeplan = makeTimeplan({
        items: [
          makeItem({ canonicalId: 'a', externalTaskId: 'ext-a', startDate: undefined, finishDate: undefined }),
          makeItem({ canonicalId: 'b', externalTaskId: 'ext-b', startDate: '2024-06-01', finishDate: '2024-06-15' }),
        ],
      });
      const validationResult = validateCanonicalTimeplan(timeplan);
      const preview = generateFullImportPreview(timeplan, validationResult);
      expect(preview.dateRange.itemsWithoutDates).toBe(1);
    });
  });

  describe('generateFullImportPreview — Hierarchy', () => {
    it('reports correct max depth', () => {
      const timeplan = makeHierarchyTimeplan();
      const validationResult = validateCanonicalTimeplan(timeplan);
      const preview = generateFullImportPreview(timeplan, validationResult);
      expect(preview.hierarchy.maxDepth).toBe(3);
    });

    it('reports correct root item count', () => {
      const timeplan = makeHierarchyTimeplan();
      const validationResult = validateCanonicalTimeplan(timeplan);
      const preview = generateFullImportPreview(timeplan, validationResult);
      // root-1 and milestone-1 have null parent
      expect(preview.hierarchy.rootItemCount).toBe(2);
    });

    it('provides correct depth distribution', () => {
      const timeplan = makeHierarchyTimeplan();
      const validationResult = validateCanonicalTimeplan(timeplan);
      const preview = generateFullImportPreview(timeplan, validationResult);
      expect(preview.hierarchy.depthDistribution[1]).toBe(2); // root-1, milestone-1
      expect(preview.hierarchy.depthDistribution[2]).toBe(2); // child-1, child-2
      expect(preview.hierarchy.depthDistribution[3]).toBe(1); // grandchild-1
    });
  });

  describe('generateFullImportPreview — Validation status', () => {
    it('sets validationStatus to VALID for clean timeplan', () => {
      const timeplan = makeTimeplan({
        items: [
          makeItem({ canonicalId: 'a', externalTaskId: 'ext-a', durationDays: 10 }),
        ],
      });
      const validationResult = validateCanonicalTimeplan(timeplan, { skipDependencyWarnings: true });
      const preview = generateFullImportPreview(timeplan, validationResult);
      // May still have MISSING_DATES or MISSING_DURATION warnings depending on fixture
      expect(['VALID', 'VALID_WITH_WARNINGS']).toContain(preview.validationStatus);
    });

    it('sets validationStatus to INVALID when errors exist', () => {
      const timeplan = makeTimeplan({
        items: [makeItem({ name: '' })],
      });
      const validationResult = validateCanonicalTimeplan(timeplan);
      const preview = generateFullImportPreview(timeplan, validationResult);
      expect(preview.validationStatus).toBe('INVALID');
    });

    it('sets canProceed to true for VALID', () => {
      const timeplan = makeTimeplan();
      const validationResult = validateCanonicalTimeplan(timeplan, { skipDependencyWarnings: true });
      const preview = generateFullImportPreview(timeplan, validationResult);
      expect(preview.validation.canProceed).toBe(true);
    });

    it('sets canProceed to true for VALID_WITH_WARNINGS', () => {
      const timeplan = makeTimeplan({
        items: [makeItem({ durationDays: undefined, startDate: undefined, finishDate: undefined })],
      });
      const validationResult = validateCanonicalTimeplan(timeplan);
      const preview = generateFullImportPreview(timeplan, validationResult);
      expect(preview.validation.canProceed).toBe(true);
    });

    it('sets canProceed to false for INVALID', () => {
      const timeplan = makeTimeplan({
        items: [makeItem({ name: '' })],
      });
      const validationResult = validateCanonicalTimeplan(timeplan);
      const preview = generateFullImportPreview(timeplan, validationResult);
      expect(preview.validation.canProceed).toBe(false);
    });
  });

  describe('generateFullImportPreview — Task list', () => {
    it('includes all tasks in the task list', () => {
      const timeplan = makeHierarchyTimeplan();
      const validationResult = validateCanonicalTimeplan(timeplan);
      const preview = generateFullImportPreview(timeplan, validationResult);
      expect(preview.tasks).toHaveLength(5);
    });

    it('task entries contain correct fields', () => {
      const timeplan = makeTimeplan({
        items: [makeItem({
          canonicalId: 'task-x',
          externalTaskId: 'ext-x',
          name: 'My Task',
          itemType: 'TASK',
          outlineLevel: 2,
          startDate: '2024-06-01',
          finishDate: '2024-06-15',
          durationDays: 10,
          percentComplete: 50,
          priority: 'high',
          status: 'in_progress',
          wbs: '1.2',
          departmentRaw: 'Engineering',
          ownerRaw: 'John',
          parentCanonicalId: null,
        })],
      });
      const validationResult = validateCanonicalTimeplan(timeplan);
      const preview = generateFullImportPreview(timeplan, validationResult);
      const task = preview.tasks[0];
      expect(task.canonicalId).toBe('task-x');
      expect(task.externalTaskId).toBe('ext-x');
      expect(task.name).toBe('My Task');
      expect(task.itemType).toBe('TASK');
      expect(task.outlineLevel).toBe(2);
      expect(task.startDate).toBe('2024-06-01');
      expect(task.finishDate).toBe('2024-06-15');
      expect(task.durationDays).toBe(10);
      expect(task.percentComplete).toBe(50);
      expect(task.priority).toBe('high');
      expect(task.wbs).toBe('1.2');
      expect(task.department).toBe('Engineering');
      expect(task.owner).toBe('John');
    });
  });

  describe('generateFullImportPreview — Dependencies with resolved names', () => {
    it('resolves predecessor and successor names', () => {
      const timeplan = makeTimeplan({
        items: [
          makeItem({ canonicalId: 'a', externalTaskId: 'ext-a', name: 'Foundation' }),
          makeItem({ canonicalId: 'b', externalTaskId: 'ext-b', name: 'Framing', startDate: '2024-07-01', finishDate: '2024-07-15' }),
        ],
        dependencies: [makeDependency({ predecessorCanonicalId: 'a', successorCanonicalId: 'b', type: 'FS', lagDays: 2 })],
      });
      const validationResult = validateCanonicalTimeplan(timeplan);
      const preview = generateFullImportPreview(timeplan, validationResult);
      expect(preview.dependencies).toHaveLength(1);
      expect(preview.dependencies[0].predecessorName).toBe('Foundation');
      expect(preview.dependencies[0].successorName).toBe('Framing');
      expect(preview.dependencies[0].type).toBe('FS');
      expect(preview.dependencies[0].lagDays).toBe(2);
    });

    it('falls back to canonicalId when name not found', () => {
      // This tests an edge case where the dependency references an ID not in items
      const timeplan = makeTimeplan({
        items: [
          makeItem({ canonicalId: 'a', externalTaskId: 'ext-a', name: 'Task A' }),
        ],
        dependencies: [makeDependency({ predecessorCanonicalId: 'a', successorCanonicalId: 'missing-id' })],
      });
      const validationResult = validateCanonicalTimeplan(timeplan);
      const preview = generateFullImportPreview(timeplan, validationResult);
      expect(preview.dependencies[0].successorName).toBe('missing-id');
    });
  });

  describe('generateFullImportPreview — Error/warning attribution to tasks', () => {
    it('marks tasks with errors as hasErrors=true', () => {
      const timeplan = makeTimeplan({
        items: [
          makeItem({ canonicalId: 'bad-task', externalTaskId: 'ext-bad', name: '' }),
          makeItem({ canonicalId: 'good-task', externalTaskId: 'ext-good', name: 'Good Task', startDate: '2024-07-01', finishDate: '2024-07-15' }),
        ],
      });
      const validationResult = validateCanonicalTimeplan(timeplan);
      const preview = generateFullImportPreview(timeplan, validationResult);
      const badTask = preview.tasks.find(t => t.canonicalId === 'bad-task');
      const goodTask = preview.tasks.find(t => t.canonicalId === 'good-task');
      expect(badTask!.hasErrors).toBe(true);
      expect(goodTask!.hasErrors).toBe(false);
    });

    it('marks tasks with warnings as hasWarnings=true', () => {
      const timeplan = makeTimeplan({
        items: [
          makeItem({
            canonicalId: 'warn-task',
            externalTaskId: 'ext-warn',
            name: 'Warn Task',
            departmentRaw: 'Unknown Dept',
            startDate: '2024-06-01',
            finishDate: '2024-06-15',
            durationDays: 10,
          }),
        ],
      });
      const validationResult = validateCanonicalTimeplan(timeplan, {
        knownDepartments: ['Engineering'],
      });
      const preview = generateFullImportPreview(timeplan, validationResult);
      const warnTask = preview.tasks.find(t => t.canonicalId === 'warn-task');
      expect(warnTask!.hasWarnings).toBe(true);
    });
  });

  describe('generateFullImportPreview — Dependency breakdown', () => {
    it('counts dependency types correctly', () => {
      const timeplan = makeTimeplan({
        items: [
          makeItem({ canonicalId: 'a', externalTaskId: 'ext-a' }),
          makeItem({ canonicalId: 'b', externalTaskId: 'ext-b', startDate: '2024-07-01', finishDate: '2024-07-15' }),
          makeItem({ canonicalId: 'c', externalTaskId: 'ext-c', startDate: '2024-08-01', finishDate: '2024-08-15' }),
        ],
        dependencies: [
          makeDependency({ predecessorCanonicalId: 'a', successorCanonicalId: 'b', type: 'FS', lagDays: 0 }),
          makeDependency({ predecessorCanonicalId: 'a', successorCanonicalId: 'c', type: 'SS', lagDays: 5 }),
          makeDependency({ predecessorCanonicalId: 'b', successorCanonicalId: 'c', type: 'FF', lagDays: 0 }),
        ],
      });
      const validationResult = validateCanonicalTimeplan(timeplan);
      const preview = generateFullImportPreview(timeplan, validationResult);
      expect(preview.dependencyBreakdown.fs).toBe(1);
      expect(preview.dependencyBreakdown.ss).toBe(1);
      expect(preview.dependencyBreakdown.ff).toBe(1);
      expect(preview.dependencyBreakdown.sf).toBe(0);
      expect(preview.dependencyBreakdown.withLag).toBe(1);
    });
  });

  describe('generateFullImportPreview — Transformation summary inclusion', () => {
    it('includes transformation summary when provided', () => {
      const timeplan = makeTimeplan();
      const transformResult = transformCanonicalTimeplan(timeplan);
      const validationResult = validateCanonicalTimeplan(transformResult.timeplan);
      const preview = generateFullImportPreview(transformResult.timeplan, validationResult, transformResult);
      expect(preview.transformationSummary).toBeDefined();
      expect(preview.transformationSummary!.totalItems).toBe(2);
    });

    it('transformationSummary is undefined when not provided', () => {
      const timeplan = makeTimeplan();
      const validationResult = validateCanonicalTimeplan(timeplan);
      const preview = generateFullImportPreview(timeplan, validationResult);
      expect(preview.transformationSummary).toBeUndefined();
    });
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// D. STATE MACHINE TESTS
// ═══════════════════════════════════════════════════════════════════════════════

describe('TPI-5: State Machine', () => {
  describe('Valid transitions — isValidTransition()', () => {
    it('uploaded → analyzing is valid', () => {
      expect(isValidTransition('uploaded', 'analyzing')).toBe(true);
    });

    it('uploaded → failed is valid', () => {
      expect(isValidTransition('uploaded', 'failed')).toBe(true);
    });

    it('analyzing → mapping_required is valid', () => {
      expect(isValidTransition('analyzing', 'mapping_required')).toBe(true);
    });

    it('analyzing → transforming is valid (TPI-5)', () => {
      expect(isValidTransition('analyzing', 'transforming')).toBe(true);
    });

    it('analyzing → validating is valid', () => {
      expect(isValidTransition('analyzing', 'validating')).toBe(true);
    });

    it('analyzing → failed is valid', () => {
      expect(isValidTransition('analyzing', 'failed')).toBe(true);
    });

    it('mapping_required → transforming is valid (TPI-5)', () => {
      expect(isValidTransition('mapping_required', 'transforming')).toBe(true);
    });

    it('mapping_required → validating is valid', () => {
      expect(isValidTransition('mapping_required', 'validating')).toBe(true);
    });

    it('mapping_required → failed is valid', () => {
      expect(isValidTransition('mapping_required', 'failed')).toBe(true);
    });

    it('transforming → validating is valid (TPI-5)', () => {
      expect(isValidTransition('transforming', 'validating')).toBe(true);
    });

    it('transforming → failed is valid (TPI-5)', () => {
      expect(isValidTransition('transforming', 'failed')).toBe(true);
    });

    it('validating → preview_ready is valid (TPI-5)', () => {
      expect(isValidTransition('validating', 'preview_ready')).toBe(true);
    });

    it('validating → ready is valid', () => {
      expect(isValidTransition('validating', 'ready')).toBe(true);
    });

    it('validating → failed is valid', () => {
      expect(isValidTransition('validating', 'failed')).toBe(true);
    });

    it('preview_ready → ready is valid (TPI-5)', () => {
      expect(isValidTransition('preview_ready', 'ready')).toBe(true);
    });

    it('preview_ready → failed is valid (TPI-5)', () => {
      expect(isValidTransition('preview_ready', 'failed')).toBe(true);
    });

    it('ready → importing is valid', () => {
      expect(isValidTransition('ready', 'importing')).toBe(true);
    });

    it('ready → failed is valid', () => {
      expect(isValidTransition('ready', 'failed')).toBe(true);
    });

    it('importing → completed is valid', () => {
      expect(isValidTransition('importing', 'completed')).toBe(true);
    });

    it('importing → failed is valid', () => {
      expect(isValidTransition('importing', 'failed')).toBe(true);
    });
  });

  describe('Invalid transitions — isValidTransition()', () => {
    it('uploaded → completed is invalid', () => {
      expect(isValidTransition('uploaded', 'completed')).toBe(false);
    });

    it('uploaded → ready is invalid', () => {
      expect(isValidTransition('uploaded', 'ready')).toBe(false);
    });

    it('analyzing → completed is invalid', () => {
      expect(isValidTransition('analyzing', 'completed')).toBe(false);
    });

    it('ready → analyzing is invalid (no going backwards)', () => {
      expect(isValidTransition('ready', 'analyzing')).toBe(false);
    });

    it('importing → ready is invalid (no going backwards)', () => {
      expect(isValidTransition('importing', 'ready')).toBe(false);
    });

    it('validating → uploaded is invalid', () => {
      expect(isValidTransition('validating', 'uploaded')).toBe(false);
    });

    it('transforming → uploaded is invalid', () => {
      expect(isValidTransition('transforming', 'uploaded')).toBe(false);
    });

    it('preview_ready → validating is invalid (no going backwards)', () => {
      expect(isValidTransition('preview_ready', 'validating')).toBe(false);
    });
  });

  describe('Terminal states', () => {
    it('completed transitions to reconciling (TPI-7)', () => {
      const allowed = getAllowedTransitions('completed');
      expect(allowed).toEqual(['reconciling']);
    });

    it('failed has no valid transitions', () => {
      const allowed = getAllowedTransitions('failed');
      expect(allowed).toHaveLength(0);
    });

    it('rolled_back has no valid transitions', () => {
      const allowed = getAllowedTransitions('rolled_back');
      expect(allowed).toHaveLength(0);
    });

    it('completed → any is always invalid', () => {
      const allStatuses: ImportJobStatus[] = [
        'uploaded', 'analyzing', 'mapping_required', 'transforming',
        'validating', 'preview_ready', 'ready', 'importing',
        'completed', 'failed', 'rolled_back',
      ];
      for (const target of allStatuses) {
        expect(isValidTransition('completed', target)).toBe(false);
      }
    });

    it('failed → any is always invalid', () => {
      const allStatuses: ImportJobStatus[] = [
        'uploaded', 'analyzing', 'mapping_required', 'transforming',
        'validating', 'preview_ready', 'ready', 'importing',
        'completed', 'failed', 'rolled_back',
      ];
      for (const target of allStatuses) {
        expect(isValidTransition('failed', target)).toBe(false);
      }
    });
  });

  describe('TPI-5 states are recognized', () => {
    it('transforming is a valid state with allowed transitions', () => {
      const allowed = getAllowedTransitions('transforming');
      expect(allowed).toContain('validating');
      expect(allowed).toContain('failed');
    });

    it('preview_ready is a valid state with allowed transitions', () => {
      const allowed = getAllowedTransitions('preview_ready');
      expect(allowed).toContain('ready');
      expect(allowed).toContain('failed');
    });

    it('analyzing can transition to transforming', () => {
      const allowed = getAllowedTransitions('analyzing');
      expect(allowed).toContain('transforming');
    });

    it('mapping_required can transition to transforming', () => {
      const allowed = getAllowedTransitions('mapping_required');
      expect(allowed).toContain('transforming');
    });

    it('validating can transition to preview_ready', () => {
      const allowed = getAllowedTransitions('validating');
      expect(allowed).toContain('preview_ready');
    });
  });

  describe('getAllowedTransitions()', () => {
    it('returns correct transitions for uploaded', () => {
      const allowed = getAllowedTransitions('uploaded');
      expect(allowed).toEqual(expect.arrayContaining(['analyzing', 'failed']));
      expect(allowed).toHaveLength(2);
    });

    it('returns correct transitions for analyzing', () => {
      const allowed = getAllowedTransitions('analyzing');
      expect(allowed).toEqual(expect.arrayContaining(['mapping_required', 'transforming', 'validating', 'failed']));
      expect(allowed).toHaveLength(4);
    });

    it('returns correct transitions for transforming', () => {
      const allowed = getAllowedTransitions('transforming');
      expect(allowed).toEqual(expect.arrayContaining(['validating', 'failed']));
      expect(allowed).toHaveLength(2);
    });

    it('returns correct transitions for validating', () => {
      const allowed = getAllowedTransitions('validating');
      expect(allowed).toEqual(expect.arrayContaining(['preview_ready', 'ready', 'failed']));
      expect(allowed).toHaveLength(3);
    });

    it('returns correct transitions for ready', () => {
      const allowed = getAllowedTransitions('ready');
      expect(allowed).toEqual(expect.arrayContaining(['importing', 'failed']));
      expect(allowed).toHaveLength(2);
    });

    it('returns correct transitions for importing', () => {
      const allowed = getAllowedTransitions('importing');
      expect(allowed).toEqual(expect.arrayContaining(['completed', 'failed']));
      expect(allowed).toHaveLength(2);
    });

    it('returns empty array for unknown status', () => {
      const allowed = getAllowedTransitions('nonexistent_status' as any);
      expect(allowed).toHaveLength(0);
    });
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// E. INTEGRATION TESTS
// ═══════════════════════════════════════════════════════════════════════════════

describe('TPI-5: Integration — Full Pipeline', () => {
  it('transform → validate → preview pipeline succeeds for valid data', () => {
    const rawTimeplan = makeHierarchyTimeplan();

    // Step 1: Transform
    const transformResult = transformCanonicalTimeplan(rawTimeplan);
    expect(transformResult.success).toBe(true);

    // Step 2: Validate
    const validationResult = validateCanonicalTimeplan(transformResult.timeplan);
    expect(validationResult.valid).toBe(true);

    // Step 3: Preview
    const preview = generateFullImportPreview(transformResult.timeplan, validationResult, transformResult);
    expect(preview.validationStatus).not.toBe('INVALID');
    expect(preview.validation.canProceed).toBe(true);
    expect(preview.tasks.length).toBe(5);
    expect(preview.dependencies.length).toBe(2);
    expect(preview.transformationSummary).toBeDefined();
  });

  it('transform → validate → preview pipeline detects invalid data', () => {
    const rawTimeplan = makeTimeplan({
      items: [
        makeItem({ canonicalId: 'a', externalTaskId: 'ext-a', name: '  ' }), // invalid: blank name
        makeItem({ canonicalId: 'b', externalTaskId: 'ext-b', name: 'Valid Task', startDate: '2024-06-30', finishDate: '2024-06-01' }), // invalid: finish before start
      ],
    });

    const transformResult = transformCanonicalTimeplan(rawTimeplan);
    expect(transformResult.success).toBe(true); // transformation always succeeds if input is structurally valid

    const validationResult = validateCanonicalTimeplan(transformResult.timeplan);
    expect(validationResult.valid).toBe(false);
    expect(validationResult.errors.length).toBeGreaterThan(0);

    const preview = generateFullImportPreview(transformResult.timeplan, validationResult, transformResult);
    expect(preview.validationStatus).toBe('INVALID');
    expect(preview.validation.canProceed).toBe(false);
    expect(preview.validation.errorCount).toBeGreaterThan(0);
  });

  it('pipeline is deterministic — same input twice produces same output', () => {
    const rawTimeplan = makeHierarchyTimeplan();

    // Run pipeline twice
    const transformResult1 = transformCanonicalTimeplan(rawTimeplan);
    const validationResult1 = validateCanonicalTimeplan(transformResult1.timeplan);
    const preview1 = generateFullImportPreview(transformResult1.timeplan, validationResult1, transformResult1);

    const transformResult2 = transformCanonicalTimeplan(rawTimeplan);
    const validationResult2 = validateCanonicalTimeplan(transformResult2.timeplan);
    const preview2 = generateFullImportPreview(transformResult2.timeplan, validationResult2, transformResult2);

    // Compare key fields
    expect(JSON.stringify(preview1.tasks)).toBe(JSON.stringify(preview2.tasks));
    expect(JSON.stringify(preview1.dependencies)).toBe(JSON.stringify(preview2.dependencies));
    expect(preview1.validationStatus).toBe(preview2.validationStatus);
    expect(preview1.summary).toEqual(preview2.summary);
    expect(preview1.hierarchy).toEqual(preview2.hierarchy);
    expect(preview1.dateRange).toEqual(preview2.dateRange);
  });

  it('transformation normalization prevents validation errors', () => {
    // Data that WOULD fail validation without transformation
    const rawTimeplan = makeTimeplan({
      items: [
        makeItem({
          canonicalId: 'a',
          externalTaskId: 'ext-a',
          name: '  Valid After Trim  ',
          percentComplete: 150, // Will be clamped to 100
          priority: 'urgent' as any, // Will be defaulted to medium
          status: 'active' as any, // Will be defaulted to not_started
          startDate: '2024-06-01T08:00:00Z' as any, // Will be stripped to date-only
          finishDate: '2024-06-15T17:00:00Z' as any,
          itemType: 'TASK',
          durationDays: 10,
        }),
      ],
    });

    const transformResult = transformCanonicalTimeplan(rawTimeplan);
    expect(transformResult.success).toBe(true);

    // After transformation, validation should pass
    const validationResult = validateCanonicalTimeplan(transformResult.timeplan);
    expect(validationResult.valid).toBe(true);
    expect(validationResult.errors).toHaveLength(0);
  });

  it('end-to-end with complex timeplan including dependencies and hierarchy', () => {
    const timeplan = makeTimeplan({
      items: [
        makeItem({ canonicalId: 'phase-1', externalTaskId: 'ext-p1', name: '  Phase 1  ', itemType: 'SUMMARY_TASK', outlineLevel: 1, startDate: '2024-01-01', finishDate: '2024-06-30', durationDays: 180 }),
        makeItem({ canonicalId: 'task-1a', externalTaskId: 'ext-t1a', name: 'Design', outlineLevel: 2, parentCanonicalId: 'phase-1', startDate: '2024-01-01', finishDate: '2024-02-28', durationDays: 60 }),
        makeItem({ canonicalId: 'task-1b', externalTaskId: 'ext-t1b', name: 'Build', outlineLevel: 2, parentCanonicalId: 'phase-1', startDate: '2024-03-01', finishDate: '2024-05-31', durationDays: 90 }),
        makeItem({ canonicalId: 'task-1c', externalTaskId: 'ext-t1c', name: 'Test', outlineLevel: 2, parentCanonicalId: 'phase-1', startDate: '2024-06-01', finishDate: '2024-06-30', durationDays: 30 }),
        makeItem({ canonicalId: 'ms-1', externalTaskId: 'ext-ms1', name: 'Phase 1 Done', itemType: 'MILESTONE', outlineLevel: 1, startDate: '2024-06-30', finishDate: '2024-06-30', durationDays: 0 }),
      ],
      dependencies: [
        makeDependency({ predecessorCanonicalId: 'task-1a', successorCanonicalId: 'task-1b', type: 'FS' }),
        makeDependency({ predecessorCanonicalId: 'task-1b', successorCanonicalId: 'task-1c', type: 'FS' }),
        makeDependency({ predecessorCanonicalId: 'task-1c', successorCanonicalId: 'ms-1', type: 'FS' }),
      ],
    });

    const transformResult = transformCanonicalTimeplan(timeplan);
    expect(transformResult.success).toBe(true);
    expect(transformResult.timeplan.items[0].name).toBe('Phase 1'); // trimmed

    const validationResult = validateCanonicalTimeplan(transformResult.timeplan);
    expect(validationResult.valid).toBe(true);

    const preview = generateFullImportPreview(transformResult.timeplan, validationResult, transformResult);
    expect(preview.validationStatus).not.toBe('INVALID');
    expect(preview.summary.taskCount).toBe(3);
    expect(preview.summary.summaryTaskCount).toBe(1);
    expect(preview.summary.milestoneCount).toBe(1);
    expect(preview.dependencies).toHaveLength(3);
    expect(preview.dateRange.earliestStart).toBe('2024-01-01');
    expect(preview.dateRange.latestFinish).toBe('2024-06-30');
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// F. FORMAT NEUTRALITY TESTS
// ═══════════════════════════════════════════════════════════════════════════════

describe('TPI-5: Format Neutrality', () => {
  it('transformation produces identical results regardless of externalSource (Excel)', () => {
    const excelTimeplan = makeTimeplan({
      sourceFormat: 'excel',
      items: [
        makeItem({ canonicalId: 'a', externalTaskId: 'ext-a', externalSource: 'excel' as any, name: '  Task A  ', percentComplete: 150 }),
      ],
    });
    const result = transformCanonicalTimeplan(excelTimeplan);
    expect(result.success).toBe(true);
    expect(result.timeplan.items[0].name).toBe('Task A');
    expect(result.timeplan.items[0].percentComplete).toBe(100);
  });

  it('transformation produces identical results regardless of externalSource (XML)', () => {
    const xmlTimeplan = makeTimeplan({
      sourceFormat: 'ms_project_xml',
      items: [
        makeItem({ canonicalId: 'a', externalTaskId: 'ext-a', externalSource: 'ms_project_xml' as any, name: '  Task A  ', percentComplete: 150 }),
      ],
    });
    const result = transformCanonicalTimeplan(xmlTimeplan);
    expect(result.success).toBe(true);
    expect(result.timeplan.items[0].name).toBe('Task A');
    expect(result.timeplan.items[0].percentComplete).toBe(100);
  });

  it('same canonical data produces same transformation regardless of source', () => {
    const makeSourceTimeplan = (source: string) => makeTimeplan({
      sourceFormat: source,
      items: [
        makeItem({
          canonicalId: 'task-1',
          externalTaskId: 'ext-1',
          externalSource: source as any,
          name: '  Common Task  ',
          startDate: '2024-06-01T00:00:00Z' as any,
          finishDate: '2024-06-15T23:59:59Z' as any,
          durationDays: 14,
          percentComplete: 55.7,
          priority: 'invalid_prio' as any,
          status: 'invalid_status' as any,
        }),
      ],
    });

    const excelResult = transformCanonicalTimeplan(makeSourceTimeplan('excel'));
    const xmlResult = transformCanonicalTimeplan(makeSourceTimeplan('ms_project_xml'));

    // Core normalized values should be identical regardless of source format
    expect(excelResult.timeplan.items[0].name).toBe(xmlResult.timeplan.items[0].name);
    expect(excelResult.timeplan.items[0].startDate).toBe(xmlResult.timeplan.items[0].startDate);
    expect(excelResult.timeplan.items[0].finishDate).toBe(xmlResult.timeplan.items[0].finishDate);
    expect(excelResult.timeplan.items[0].percentComplete).toBe(xmlResult.timeplan.items[0].percentComplete);
    expect(excelResult.timeplan.items[0].priority).toBe(xmlResult.timeplan.items[0].priority);
    expect(excelResult.timeplan.items[0].status).toBe(xmlResult.timeplan.items[0].status);
  });

  it('validation applies the same rules to Excel-sourced data', () => {
    const excelTimeplan = makeTimeplan({
      sourceFormat: 'excel',
      items: [
        makeItem({ canonicalId: 'a', externalTaskId: 'ext-a', externalSource: 'excel' as any, name: '' }),
      ],
    });
    const result = validateCanonicalTimeplan(excelTimeplan);
    expect(result.valid).toBe(false);
    expect(result.errors.some(e => e.code === 'MISSING_TASK_NAME')).toBe(true);
  });

  it('validation applies the same rules to XML-sourced data', () => {
    const xmlTimeplan = makeTimeplan({
      sourceFormat: 'ms_project_xml',
      items: [
        makeItem({ canonicalId: 'a', externalTaskId: 'ext-a', externalSource: 'ms_project_xml' as any, name: '' }),
      ],
    });
    const result = validateCanonicalTimeplan(xmlTimeplan);
    expect(result.valid).toBe(false);
    expect(result.errors.some(e => e.code === 'MISSING_TASK_NAME')).toBe(true);
  });

  it('preview generation is source-agnostic', () => {
    const makeSourceTimeplan = (source: string) => makeTimeplan({
      sourceFormat: source,
      items: [
        makeItem({ canonicalId: 'a', externalTaskId: 'ext-a', externalSource: source as any, name: 'Task A', startDate: '2024-06-01', finishDate: '2024-06-15', durationDays: 10 }),
        makeItem({ canonicalId: 'b', externalTaskId: 'ext-b', externalSource: source as any, name: 'Task B', startDate: '2024-06-16', finishDate: '2024-06-30', durationDays: 10 }),
      ],
      dependencies: [makeDependency({ predecessorCanonicalId: 'a', successorCanonicalId: 'b' })],
    });

    const excelTimeplan = makeSourceTimeplan('excel');
    const xmlTimeplan = makeSourceTimeplan('ms_project_xml');

    const excelValidation = validateCanonicalTimeplan(excelTimeplan);
    const xmlValidation = validateCanonicalTimeplan(xmlTimeplan);

    const excelPreview = generateFullImportPreview(excelTimeplan, excelValidation);
    const xmlPreview = generateFullImportPreview(xmlTimeplan, xmlValidation);

    // Structure should be identical
    expect(excelPreview.summary.totalItems).toBe(xmlPreview.summary.totalItems);
    expect(excelPreview.summary.dependencyCount).toBe(xmlPreview.summary.dependencyCount);
    expect(excelPreview.dateRange.earliestStart).toBe(xmlPreview.dateRange.earliestStart);
    expect(excelPreview.dateRange.latestFinish).toBe(xmlPreview.dateRange.latestFinish);
    expect(excelPreview.hierarchy.maxDepth).toBe(xmlPreview.hierarchy.maxDepth);
    expect(excelPreview.validationStatus).toBe(xmlPreview.validationStatus);
  });
});
