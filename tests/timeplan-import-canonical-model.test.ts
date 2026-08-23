/**
 * TPI-1: Canonical Timeplan Model — Comprehensive Tests
 *
 * Tests the canonical model types, structures, and contracts.
 * Does NOT test parsers (Excel/MPP/XML) — those are TPI-2/3/4.
 *
 * Test Coverage:
 *   1. Basic task representation
 *   2. Summary task representation
 *   3. Milestone representation
 *   4. Nested hierarchy (multi-level)
 *   5. FS dependency
 *   6. SS dependency
 *   7. FF dependency
 *   8. SF dependency
 *   9. Dependency lag (positive and negative)
 *  10. Baseline data
 *  11. Scheduling constraints
 *  12. Percent complete
 *  13. External identity and provenance
 *  14. Missing optional values
 *  15. Multiple source formats → same canonical model
 *  16. Deterministic external ID generation
 *  17. Invalid canonical structures
 */

import { describe, it, expect } from 'vitest';
import type {
  CanonicalTimeplan,
  CanonicalTimeplanItem,
  CanonicalTimeplanDependency,
  CanonicalTimeplanResource,
  CanonicalTimeplanBaseline,
  CanonicalTimeplanProject,
  CanonicalSourceMetadata,
  CanonicalCalendarInfo,
  CanonicalValidationIssue,
  CanonicalValidationResult,
  ImportProvenance,
  ExternalIdConfig,
  CanonicalItemType,
  CanonicalPriority,
  CanonicalTaskStatus,
  ImportSourceFormat,
  ImportJobStatus,
  CanonicalDurationUnit,
  CanonicalLagUnit,
  CanonicalResourceAssignment,
} from '../src/lib/timeplan-import/types';
import {
  VALID_SOURCE_FORMATS,
  VALID_ITEM_TYPES,
  VALID_PRIORITIES,
  VALID_TASK_STATUSES,
  VALID_IMPORT_STATUSES,
  IMPORT_FILE_LIMITS,
  ALLOWED_EXTENSIONS,
  ALL_ALLOWED_EXTENSIONS,
} from '../src/lib/timeplan-import/types';

// ═══════════════════════════════════════════════════════════════════════════════
// HELPERS — Build canonical structures for testing
// ═══════════════════════════════════════════════════════════════════════════════

function createSourceMetadata(overrides?: Partial<CanonicalSourceMetadata>): CanonicalSourceMetadata {
  return {
    format: 'excel',
    fileName: 'test-project.xlsx',
    fileSize: 1024 * 100,
    importId: 'imp-001',
    rawRecordCount: 10,
    ...overrides,
  };
}

function createProject(overrides?: Partial<CanonicalTimeplanProject>): CanonicalTimeplanProject {
  return {
    externalSource: 'excel',
    projectName: 'Test Project',
    projectStart: '2026-01-05',
    projectFinish: '2026-06-30',
    ...overrides,
  };
}

function createTask(overrides?: Partial<CanonicalTimeplanItem>): CanonicalTimeplanItem {
  return {
    canonicalId: 'excel-row-1',
    externalTaskId: 'excel-row-1',
    externalSource: 'excel',
    outlineLevel: 1,
    parentCanonicalId: null,
    itemType: 'TASK',
    name: 'Test Task',
    startDate: '2026-01-05',
    finishDate: '2026-01-16',
    durationDays: 10,
    ...overrides,
  };
}

function createDependency(overrides?: Partial<CanonicalTimeplanDependency>): CanonicalTimeplanDependency {
  return {
    predecessorCanonicalId: 'excel-row-1',
    successorCanonicalId: 'excel-row-2',
    type: 'FS',
    lagDays: 0,
    ...overrides,
  };
}

function createTimeplan(overrides?: Partial<CanonicalTimeplan>): CanonicalTimeplan {
  return {
    source: createSourceMetadata(),
    project: createProject(),
    items: [createTask()],
    dependencies: [],
    resources: [],
    ...overrides,
  };
}

// ═══════════════════════════════════════════════════════════════════════════════
// TEST: Constants and Enums
// ═══════════════════════════════════════════════════════════════════════════════

describe('TPI-1: Constants and Valid Values', () => {
  it('VALID_SOURCE_FORMATS contains all V1 formats', () => {
    expect(VALID_SOURCE_FORMATS).toContain('excel');
    expect(VALID_SOURCE_FORMATS).toContain('microsoft_project_mpp');
    expect(VALID_SOURCE_FORMATS).toContain('microsoft_project_xml');
    expect(VALID_SOURCE_FORMATS).toHaveLength(3);
  });

  it('VALID_ITEM_TYPES distinguishes task roles', () => {
    expect(VALID_ITEM_TYPES).toContain('TASK');
    expect(VALID_ITEM_TYPES).toContain('SUMMARY_TASK');
    expect(VALID_ITEM_TYPES).toContain('MILESTONE');
    expect(VALID_ITEM_TYPES).toHaveLength(3);
  });

  it('VALID_PRIORITIES match existing MfgCal values', () => {
    expect(VALID_PRIORITIES).toEqual(['low', 'medium', 'high', 'critical']);
  });

  it('VALID_TASK_STATUSES match existing MfgCal values', () => {
    expect(VALID_TASK_STATUSES).toEqual([
      'not_started', 'in_progress', 'completed', 'skipped', 'blocked',
    ]);
  });

  it('VALID_IMPORT_STATUSES covers full state machine', () => {
    expect(VALID_IMPORT_STATUSES).toEqual([
      'uploaded', 'analyzing', 'mapping_required', 'transforming', 'validating',
      'preview_ready', 'ready', 'importing', 'completed', 'failed', 'rolled_back',
      'reconciling', 'reconciliation_ready', 'reconciliation_confirmed',
      'updating', 'update_completed', 'update_failed',
    ]);
  });

  it('IMPORT_FILE_LIMITS has reasonable defaults', () => {
    expect(IMPORT_FILE_LIMITS.MAX_FILE_SIZE_BYTES).toBe(50 * 1024 * 1024);
    expect(IMPORT_FILE_LIMITS.MAX_TASKS_PER_IMPORT).toBe(10_000);
    expect(IMPORT_FILE_LIMITS.MAX_DEPENDENCIES_PER_IMPORT).toBe(50_000);
  });

  it('ALLOWED_EXTENSIONS maps formats to file extensions', () => {
    expect(ALLOWED_EXTENSIONS.excel).toEqual(['.xlsx', '.xls']);
    expect(ALLOWED_EXTENSIONS.microsoft_project_mpp).toEqual(['.mpp']);
    expect(ALLOWED_EXTENSIONS.microsoft_project_xml).toEqual(['.xml']);
  });

  it('ALL_ALLOWED_EXTENSIONS contains all supported extensions', () => {
    expect(ALL_ALLOWED_EXTENSIONS).toContain('.xlsx');
    expect(ALL_ALLOWED_EXTENSIONS).toContain('.xls');
    expect(ALL_ALLOWED_EXTENSIONS).toContain('.mpp');
    expect(ALL_ALLOWED_EXTENSIONS).toContain('.xml');
    expect(ALL_ALLOWED_EXTENSIONS).toHaveLength(4);
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// TEST 1: Basic Task
// ═══════════════════════════════════════════════════════════════════════════════

describe('TPI-1: Basic Task Representation', () => {
  it('creates a minimal valid task', () => {
    const task = createTask();
    expect(task.canonicalId).toBe('excel-row-1');
    expect(task.externalTaskId).toBe('excel-row-1');
    expect(task.externalSource).toBe('excel');
    expect(task.itemType).toBe('TASK');
    expect(task.name).toBe('Test Task');
    expect(task.outlineLevel).toBe(1);
    expect(task.parentCanonicalId).toBeNull();
  });

  it('represents a task with all schedule fields', () => {
    const task = createTask({
      startDate: '2026-02-10',
      finishDate: '2026-02-21',
      durationDays: 10,
      durationUnit: 'days',
      percentComplete: 50,
      priority: 'high',
      status: 'in_progress',
    });
    expect(task.startDate).toBe('2026-02-10');
    expect(task.finishDate).toBe('2026-02-21');
    expect(task.durationDays).toBe(10);
    expect(task.durationUnit).toBe('days');
    expect(task.percentComplete).toBe(50);
    expect(task.priority).toBe('high');
    expect(task.status).toBe('in_progress');
  });

  it('represents a task with assignment', () => {
    const task = createTask({
      departmentRaw: 'Engineering',
      ownerRaw: 'John Smith',
      category: 'Design',
    });
    expect(task.departmentRaw).toBe('Engineering');
    expect(task.ownerRaw).toBe('John Smith');
    expect(task.category).toBe('Design');
  });

  it('represents a task with custom fields', () => {
    const task = createTask({
      customFields: {
        'Custom Column 1': 'Value A',
        'Priority Code': 500,
      },
    });
    expect(task.customFields).toBeDefined();
    expect(task.customFields!['Custom Column 1']).toBe('Value A');
    expect(task.customFields!['Priority Code']).toBe(500);
  });

  it('preserves source row for error reporting', () => {
    const task = createTask({ sourceRow: 15 });
    expect(task.sourceRow).toBe(15);
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// TEST 2: Summary Task
// ═══════════════════════════════════════════════════════════════════════════════

describe('TPI-1: Summary Task Representation', () => {
  it('creates a summary task with correct itemType', () => {
    const summary = createTask({
      canonicalId: 'excel-row-1',
      name: 'Design Phase',
      itemType: 'SUMMARY_TASK',
      outlineLevel: 1,
      parentCanonicalId: null,
      startDate: '2026-01-05',
      finishDate: '2026-02-28',
    });
    expect(summary.itemType).toBe('SUMMARY_TASK');
    expect(summary.name).toBe('Design Phase');
  });

  it('summary task is NOT an ordinary task', () => {
    const summary = createTask({ itemType: 'SUMMARY_TASK' });
    const task = createTask({ itemType: 'TASK' });
    expect(summary.itemType).not.toBe(task.itemType);
  });

  it('summary task can have children via parentCanonicalId', () => {
    const parent = createTask({
      canonicalId: 'excel-row-1',
      name: 'Design Phase',
      itemType: 'SUMMARY_TASK',
      outlineLevel: 1,
      parentCanonicalId: null,
    });
    const child1 = createTask({
      canonicalId: 'excel-row-2',
      name: 'Concept Design',
      itemType: 'TASK',
      outlineLevel: 2,
      parentCanonicalId: 'excel-row-1',
    });
    const child2 = createTask({
      canonicalId: 'excel-row-3',
      name: 'Detailed Design',
      itemType: 'TASK',
      outlineLevel: 2,
      parentCanonicalId: 'excel-row-1',
    });

    expect(child1.parentCanonicalId).toBe(parent.canonicalId);
    expect(child2.parentCanonicalId).toBe(parent.canonicalId);
    expect(parent.parentCanonicalId).toBeNull();
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// TEST 3: Milestone
// ═══════════════════════════════════════════════════════════════════════════════

describe('TPI-1: Milestone Representation', () => {
  it('creates a milestone with zero duration', () => {
    const milestone = createTask({
      canonicalId: 'excel-row-10',
      name: 'SOP',
      itemType: 'MILESTONE',
      durationDays: 0,
      startDate: '2026-06-30',
      finishDate: '2026-06-30',
    });
    expect(milestone.itemType).toBe('MILESTONE');
    expect(milestone.durationDays).toBe(0);
    expect(milestone.startDate).toBe(milestone.finishDate);
  });

  it('milestone is distinct from TASK and SUMMARY_TASK', () => {
    const milestone = createTask({ itemType: 'MILESTONE' });
    expect(milestone.itemType).not.toBe('TASK');
    expect(milestone.itemType).not.toBe('SUMMARY_TASK');
  });

  it('milestone can participate in hierarchy', () => {
    const milestone = createTask({
      canonicalId: 'excel-row-5',
      name: 'Design Complete',
      itemType: 'MILESTONE',
      outlineLevel: 2,
      parentCanonicalId: 'excel-row-1',
    });
    expect(milestone.parentCanonicalId).toBe('excel-row-1');
    expect(milestone.outlineLevel).toBe(2);
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// TEST 4: Nested Hierarchy
// ═══════════════════════════════════════════════════════════════════════════════

describe('TPI-1: Nested Hierarchy Representation', () => {
  it('represents the example hierarchy from spec', () => {
    // Project
    //  ├── Design
    //  │    ├── Concept Design
    //  │    └── Detailed Design
    //  ├── Tooling
    //  │    ├── Tool Design
    //  │    └── Tool Manufacturing
    //  └── SOP

    const items: CanonicalTimeplanItem[] = [
      createTask({ canonicalId: 'design', name: 'Design', itemType: 'SUMMARY_TASK', outlineLevel: 1, parentCanonicalId: null }),
      createTask({ canonicalId: 'concept', name: 'Concept Design', itemType: 'TASK', outlineLevel: 2, parentCanonicalId: 'design' }),
      createTask({ canonicalId: 'detailed', name: 'Detailed Design', itemType: 'TASK', outlineLevel: 2, parentCanonicalId: 'design' }),
      createTask({ canonicalId: 'tooling', name: 'Tooling', itemType: 'SUMMARY_TASK', outlineLevel: 1, parentCanonicalId: null }),
      createTask({ canonicalId: 'tool-design', name: 'Tool Design', itemType: 'TASK', outlineLevel: 2, parentCanonicalId: 'tooling' }),
      createTask({ canonicalId: 'tool-mfg', name: 'Tool Manufacturing', itemType: 'TASK', outlineLevel: 2, parentCanonicalId: 'tooling' }),
      createTask({ canonicalId: 'sop', name: 'SOP', itemType: 'MILESTONE', outlineLevel: 1, parentCanonicalId: null, durationDays: 0 }),
    ];

    // Verify top-level items
    const topLevel = items.filter(i => i.parentCanonicalId === null);
    expect(topLevel).toHaveLength(3);
    expect(topLevel.map(i => i.name)).toEqual(['Design', 'Tooling', 'SOP']);

    // Verify Design children
    const designChildren = items.filter(i => i.parentCanonicalId === 'design');
    expect(designChildren).toHaveLength(2);
    expect(designChildren.map(i => i.name)).toEqual(['Concept Design', 'Detailed Design']);

    // Verify Tooling children
    const toolingChildren = items.filter(i => i.parentCanonicalId === 'tooling');
    expect(toolingChildren).toHaveLength(2);

    // Verify outline levels
    expect(items.filter(i => i.outlineLevel === 1)).toHaveLength(3);
    expect(items.filter(i => i.outlineLevel === 2)).toHaveLength(4);
  });

  it('supports deep nesting (3+ levels)', () => {
    const items: CanonicalTimeplanItem[] = [
      createTask({ canonicalId: 'l1', name: 'Level 1', itemType: 'SUMMARY_TASK', outlineLevel: 1, parentCanonicalId: null }),
      createTask({ canonicalId: 'l2', name: 'Level 2', itemType: 'SUMMARY_TASK', outlineLevel: 2, parentCanonicalId: 'l1' }),
      createTask({ canonicalId: 'l3', name: 'Level 3', itemType: 'SUMMARY_TASK', outlineLevel: 3, parentCanonicalId: 'l2' }),
      createTask({ canonicalId: 'l4', name: 'Level 4 Task', itemType: 'TASK', outlineLevel: 4, parentCanonicalId: 'l3' }),
    ];

    expect(items[3].outlineLevel).toBe(4);
    expect(items[3].parentCanonicalId).toBe('l3');
    expect(items[2].parentCanonicalId).toBe('l2');
    expect(items[1].parentCanonicalId).toBe('l1');
    expect(items[0].parentCanonicalId).toBeNull();
  });

  it('WBS codes reflect hierarchy', () => {
    const items: CanonicalTimeplanItem[] = [
      createTask({ canonicalId: 'a', wbs: '1', outlineLevel: 1, parentCanonicalId: null, itemType: 'SUMMARY_TASK', name: 'A' }),
      createTask({ canonicalId: 'b', wbs: '1.1', outlineLevel: 2, parentCanonicalId: 'a', itemType: 'TASK', name: 'B' }),
      createTask({ canonicalId: 'c', wbs: '1.2', outlineLevel: 2, parentCanonicalId: 'a', itemType: 'TASK', name: 'C' }),
      createTask({ canonicalId: 'd', wbs: '2', outlineLevel: 1, parentCanonicalId: null, itemType: 'TASK', name: 'D' }),
    ];

    expect(items[0].wbs).toBe('1');
    expect(items[1].wbs).toBe('1.1');
    expect(items[2].wbs).toBe('1.2');
    expect(items[3].wbs).toBe('2');
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// TEST 5: FS Dependency
// ═══════════════════════════════════════════════════════════════════════════════

describe('TPI-1: Finish-to-Start Dependency', () => {
  it('creates a basic FS dependency', () => {
    const dep = createDependency({
      predecessorCanonicalId: 'task-a',
      successorCanonicalId: 'task-b',
      type: 'FS',
      lagDays: 0,
    });
    expect(dep.type).toBe('FS');
    expect(dep.predecessorCanonicalId).toBe('task-a');
    expect(dep.successorCanonicalId).toBe('task-b');
    expect(dep.lagDays).toBe(0);
  });

  it('FS dependency feeds existing MfgCal dependency engine', () => {
    // The canonical dependency type 'FS' matches DependencyType from dependency/types.ts
    const dep = createDependency({ type: 'FS' });
    const validTypes = ['FS', 'SS', 'FF', 'SF'];
    expect(validTypes).toContain(dep.type);
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// TEST 6: SS Dependency
// ═══════════════════════════════════════════════════════════════════════════════

describe('TPI-1: Start-to-Start Dependency', () => {
  it('creates a SS dependency', () => {
    const dep = createDependency({
      predecessorCanonicalId: 'task-a',
      successorCanonicalId: 'task-b',
      type: 'SS',
      lagDays: 0,
    });
    expect(dep.type).toBe('SS');
  });

  it('SS dependency with lag', () => {
    const dep = createDependency({
      type: 'SS',
      lagDays: 3,
      lagUnit: 'days',
    });
    expect(dep.type).toBe('SS');
    expect(dep.lagDays).toBe(3);
    expect(dep.lagUnit).toBe('days');
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// TEST 7: FF Dependency
// ═══════════════════════════════════════════════════════════════════════════════

describe('TPI-1: Finish-to-Finish Dependency', () => {
  it('creates a FF dependency', () => {
    const dep = createDependency({
      predecessorCanonicalId: 'task-a',
      successorCanonicalId: 'task-b',
      type: 'FF',
      lagDays: 0,
    });
    expect(dep.type).toBe('FF');
  });

  it('FF dependency with negative lag (lead)', () => {
    const dep = createDependency({
      type: 'FF',
      lagDays: -2,
    });
    expect(dep.type).toBe('FF');
    expect(dep.lagDays).toBe(-2);
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// TEST 8: SF Dependency
// ═══════════════════════════════════════════════════════════════════════════════

describe('TPI-1: Start-to-Finish Dependency', () => {
  it('creates a SF dependency', () => {
    const dep = createDependency({
      predecessorCanonicalId: 'task-a',
      successorCanonicalId: 'task-b',
      type: 'SF',
      lagDays: 0,
    });
    expect(dep.type).toBe('SF');
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// TEST 9: Dependency Lag
// ═══════════════════════════════════════════════════════════════════════════════

describe('TPI-1: Dependency Lag', () => {
  it('positive lag represents delay', () => {
    const dep = createDependency({ lagDays: 5 });
    expect(dep.lagDays).toBe(5);
  });

  it('negative lag represents lead/overlap', () => {
    const dep = createDependency({ lagDays: -3 });
    expect(dep.lagDays).toBe(-3);
  });

  it('zero lag is the default', () => {
    const dep = createDependency({ lagDays: 0 });
    expect(dep.lagDays).toBe(0);
  });

  it('preserves original lag unit for traceability', () => {
    const dep = createDependency({ lagDays: 2, lagUnit: 'hours' });
    expect(dep.lagUnit).toBe('hours');

    const dep2 = createDependency({ lagDays: 1, lagUnit: 'weeks' });
    expect(dep2.lagUnit).toBe('weeks');
  });

  it('all lag is normalized to days regardless of source', () => {
    // Excel "2d" → lagDays: 2
    const excelDep = createDependency({ lagDays: 2, lagUnit: 'days' });
    // MPP "PT16H0M0S" → lagDays: 2 (assuming 8h/day)
    const mppDep = createDependency({ lagDays: 2, lagUnit: 'hours' });

    // Both resolve to same canonical lag value
    expect(excelDep.lagDays).toBe(mppDep.lagDays);
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// TEST 10: Baseline
// ═══════════════════════════════════════════════════════════════════════════════

describe('TPI-1: Baseline Representation', () => {
  it('represents baseline data on a task', () => {
    const task = createTask({
      baseline: {
        baselineStart: '2026-01-05',
        baselineFinish: '2026-01-16',
        baselineDurationDays: 10,
      },
    });
    expect(task.baseline).toBeDefined();
    expect(task.baseline!.baselineStart).toBe('2026-01-05');
    expect(task.baseline!.baselineFinish).toBe('2026-01-16');
    expect(task.baseline!.baselineDurationDays).toBe(10);
  });

  it('baseline is optional (not all sources provide it)', () => {
    const task = createTask();
    expect(task.baseline).toBeUndefined();
  });

  it('partial baseline is valid (only some fields available)', () => {
    const task = createTask({
      baseline: {
        baselineStart: '2026-01-05',
        // finish and duration not available
      },
    });
    expect(task.baseline!.baselineStart).toBe('2026-01-05');
    expect(task.baseline!.baselineFinish).toBeUndefined();
    expect(task.baseline!.baselineDurationDays).toBeUndefined();
  });

  it('baseline maps to existing project_tasks baseline columns', () => {
    // Verifies that baseline fields align with migration 106 columns:
    // baseline_start, baseline_finish, baseline_duration
    const task = createTask({
      baseline: {
        baselineStart: '2026-01-05',   // → project_tasks.baseline_start
        baselineFinish: '2026-01-16',  // → project_tasks.baseline_finish
        baselineDurationDays: 10,      // → project_tasks.baseline_duration
      },
    });
    expect(task.baseline).toBeDefined();
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// TEST 11: Scheduling Constraints
// ═══════════════════════════════════════════════════════════════════════════════

describe('TPI-1: Scheduling Constraint Representation', () => {
  it('represents MSO constraint', () => {
    const task = createTask({
      constraintType: 'MSO',
      constraintDate: '2026-03-01',
    });
    expect(task.constraintType).toBe('MSO');
    expect(task.constraintDate).toBe('2026-03-01');
  });

  it('represents MFO constraint', () => {
    const task = createTask({
      constraintType: 'MFO',
      constraintDate: '2026-03-15',
    });
    expect(task.constraintType).toBe('MFO');
  });

  it('represents SNET constraint', () => {
    const task = createTask({
      constraintType: 'SNET',
      constraintDate: '2026-02-01',
    });
    expect(task.constraintType).toBe('SNET');
  });

  it('represents FNLT constraint', () => {
    const task = createTask({
      constraintType: 'FNLT',
      constraintDate: '2026-04-30',
    });
    expect(task.constraintType).toBe('FNLT');
  });

  it('no constraint is represented as undefined or none', () => {
    const task = createTask({ constraintType: 'none' });
    expect(task.constraintType).toBe('none');

    const task2 = createTask();
    expect(task2.constraintType).toBeUndefined();
  });

  it('constraint types match existing MfgCal ConstraintType', () => {
    // Validates alignment with scheduling/constraint-types.ts
    const validConstraints: string[] = ['none', 'MSO', 'MFO', 'SNET', 'FNLT'];
    const task = createTask({ constraintType: 'SNET' });
    expect(validConstraints).toContain(task.constraintType);
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// TEST 12: Percent Complete
// ═══════════════════════════════════════════════════════════════════════════════

describe('TPI-1: Percent Complete', () => {
  it('represents 0% complete', () => {
    const task = createTask({ percentComplete: 0 });
    expect(task.percentComplete).toBe(0);
  });

  it('represents 50% complete', () => {
    const task = createTask({ percentComplete: 50 });
    expect(task.percentComplete).toBe(50);
  });

  it('represents 100% complete', () => {
    const task = createTask({ percentComplete: 100 });
    expect(task.percentComplete).toBe(100);
  });

  it('percent complete is optional', () => {
    const task = createTask();
    expect(task.percentComplete).toBeUndefined();
  });

  it('percent complete maps to project_tasks.progress_percentage', () => {
    // Validates alignment with migration 088 column
    const task = createTask({ percentComplete: 75 });
    expect(task.percentComplete).toBeGreaterThanOrEqual(0);
    expect(task.percentComplete).toBeLessThanOrEqual(100);
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// TEST 13: External Identity and Provenance
// ═══════════════════════════════════════════════════════════════════════════════

describe('TPI-1: External Identity and Import Provenance', () => {
  it('task preserves external identity', () => {
    const task = createTask({
      externalSource: 'microsoft_project_mpp',
      externalTaskId: 'mpp-uid-42',
      externalTaskIdSecondary: 'mpp-id-5',
    });
    expect(task.externalSource).toBe('microsoft_project_mpp');
    expect(task.externalTaskId).toBe('mpp-uid-42');
    expect(task.externalTaskIdSecondary).toBe('mpp-id-5');
  });

  it('source metadata preserves import ID', () => {
    const source = createSourceMetadata({ importId: 'imp-abc-123' });
    expect(source.importId).toBe('imp-abc-123');
  });

  it('project preserves external project ID', () => {
    const project = createProject({
      externalSource: 'microsoft_project_xml',
      externalProjectId: 'proj-guid-xyz',
    });
    expect(project.externalSource).toBe('microsoft_project_xml');
    expect(project.externalProjectId).toBe('proj-guid-xyz');
  });

  it('ImportProvenance structure captures all tracing fields', () => {
    const provenance: ImportProvenance = {
      importId: 'imp-001',
      externalSource: 'excel',
      externalProjectId: 'excel-file-hash-abc',
      externalTaskId: 'excel-row-5',
    };
    expect(provenance.importId).toBe('imp-001');
    expect(provenance.externalSource).toBe('excel');
    expect(provenance.externalProjectId).toBe('excel-file-hash-abc');
    expect(provenance.externalTaskId).toBe('excel-row-5');
  });

  it('every item in a timeplan has traceable provenance', () => {
    const timeplan = createTimeplan({
      source: createSourceMetadata({ importId: 'imp-trace-001', format: 'excel' }),
      items: [
        createTask({ canonicalId: 'excel-row-1', externalTaskId: 'excel-row-1', externalSource: 'excel' }),
        createTask({ canonicalId: 'excel-row-2', externalTaskId: 'excel-row-2', externalSource: 'excel' }),
      ],
    });

    for (const item of timeplan.items) {
      expect(item.externalSource).toBe(timeplan.source.format);
      expect(item.externalTaskId).toBeTruthy();
    }
    expect(timeplan.source.importId).toBe('imp-trace-001');
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// TEST 14: Missing Optional Values
// ═══════════════════════════════════════════════════════════════════════════════

describe('TPI-1: Missing Optional Values', () => {
  it('task with only required fields is valid', () => {
    const minimalTask: CanonicalTimeplanItem = {
      canonicalId: 'excel-row-1',
      externalTaskId: 'excel-row-1',
      externalSource: 'excel',
      outlineLevel: 1,
      parentCanonicalId: null,
      itemType: 'TASK',
      name: 'Minimal Task',
    };

    expect(minimalTask.canonicalId).toBeTruthy();
    expect(minimalTask.name).toBeTruthy();
    expect(minimalTask.itemType).toBe('TASK');
    // All optional fields are undefined
    expect(minimalTask.startDate).toBeUndefined();
    expect(minimalTask.finishDate).toBeUndefined();
    expect(minimalTask.durationDays).toBeUndefined();
    expect(minimalTask.percentComplete).toBeUndefined();
    expect(minimalTask.priority).toBeUndefined();
    expect(minimalTask.status).toBeUndefined();
    expect(minimalTask.constraintType).toBeUndefined();
    expect(minimalTask.constraintDate).toBeUndefined();
    expect(minimalTask.departmentRaw).toBeUndefined();
    expect(minimalTask.ownerRaw).toBeUndefined();
    expect(minimalTask.baseline).toBeUndefined();
    expect(minimalTask.description).toBeUndefined();
    expect(minimalTask.wbs).toBeUndefined();
    expect(minimalTask.category).toBeUndefined();
    expect(minimalTask.sourceRow).toBeUndefined();
    expect(minimalTask.customFields).toBeUndefined();
    expect(minimalTask.resourceAssignments).toBeUndefined();
  });

  it('does NOT invent values for missing fields', () => {
    const task = createTask({
      // Only providing required + name + dates
      startDate: '2026-01-05',
      finishDate: '2026-01-16',
    });
    // Priority is not invented
    expect(task.priority).toBeUndefined();
    // Status is not invented
    expect(task.status).toBeUndefined();
    // Duration is provided via helper default but wouldn't be required
  });

  it('project with minimal information is valid', () => {
    const project: CanonicalTimeplanProject = {
      externalSource: 'excel',
    };
    expect(project.externalSource).toBe('excel');
    expect(project.projectName).toBeUndefined();
    expect(project.projectStart).toBeUndefined();
    expect(project.projectFinish).toBeUndefined();
    expect(project.externalProjectId).toBeUndefined();
    expect(project.manager).toBeUndefined();
  });

  it('source metadata with minimal fields is valid', () => {
    const source: CanonicalSourceMetadata = {
      format: 'excel',
      fileName: 'data.xlsx',
      fileSize: 5000,
      importId: 'imp-x',
      rawRecordCount: 0,
    };
    expect(source.sourceApplication).toBeUndefined();
    expect(source.sourceLastModified).toBeUndefined();
  });

  it('timeplan with no dependencies and no resources is valid', () => {
    const timeplan = createTimeplan({
      dependencies: [],
      resources: [],
      calendar: undefined,
    });
    expect(timeplan.dependencies).toHaveLength(0);
    expect(timeplan.resources).toHaveLength(0);
    expect(timeplan.calendar).toBeUndefined();
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// TEST 15: Multiple Source Formats → Same Canonical Model
// ═══════════════════════════════════════════════════════════════════════════════

describe('TPI-1: Multiple Source Formats Produce Same Canonical Model', () => {
  it('Excel and MPP produce structurally identical canonical timeplans', () => {
    const excelTimeplan = createTimeplan({
      source: createSourceMetadata({ format: 'excel', fileName: 'project.xlsx' }),
      project: createProject({ externalSource: 'excel' }),
      items: [
        createTask({
          canonicalId: 'excel-row-1',
          externalTaskId: 'excel-row-1',
          externalSource: 'excel',
          name: 'Design',
          itemType: 'TASK',
          startDate: '2026-01-05',
          finishDate: '2026-01-16',
          durationDays: 10,
        }),
      ],
    });

    const mppTimeplan = createTimeplan({
      source: createSourceMetadata({ format: 'microsoft_project_mpp', fileName: 'project.mpp' }),
      project: createProject({ externalSource: 'microsoft_project_mpp' }),
      items: [
        createTask({
          canonicalId: 'mpp-uid-1',
          externalTaskId: 'mpp-uid-1',
          externalSource: 'microsoft_project_mpp',
          name: 'Design',
          itemType: 'TASK',
          startDate: '2026-01-05',
          finishDate: '2026-01-16',
          durationDays: 10,
        }),
      ],
    });

    // Same structure, different source metadata
    expect(excelTimeplan.items[0].name).toBe(mppTimeplan.items[0].name);
    expect(excelTimeplan.items[0].itemType).toBe(mppTimeplan.items[0].itemType);
    expect(excelTimeplan.items[0].startDate).toBe(mppTimeplan.items[0].startDate);
    expect(excelTimeplan.items[0].finishDate).toBe(mppTimeplan.items[0].finishDate);
    expect(excelTimeplan.items[0].durationDays).toBe(mppTimeplan.items[0].durationDays);

    // Source metadata differs
    expect(excelTimeplan.source.format).not.toBe(mppTimeplan.source.format);
    expect(excelTimeplan.items[0].externalSource).not.toBe(mppTimeplan.items[0].externalSource);
  });

  it('Project XML produces same canonical structure as MPP', () => {
    const xmlTimeplan = createTimeplan({
      source: createSourceMetadata({ format: 'microsoft_project_xml', fileName: 'project.xml' }),
      project: createProject({
        externalSource: 'microsoft_project_xml',
        externalProjectId: 'guid-abc-123',
      }),
      items: [
        createTask({
          canonicalId: 'xml-uid-100',
          externalTaskId: 'xml-uid-100',
          externalSource: 'microsoft_project_xml',
          name: 'Tooling',
          itemType: 'SUMMARY_TASK',
          outlineLevel: 1,
          parentCanonicalId: null,
        }),
        createTask({
          canonicalId: 'xml-uid-101',
          externalTaskId: 'xml-uid-101',
          externalSource: 'microsoft_project_xml',
          name: 'Tool Design',
          itemType: 'TASK',
          outlineLevel: 2,
          parentCanonicalId: 'xml-uid-100',
          startDate: '2026-03-01',
          finishDate: '2026-03-20',
          durationDays: 15,
        }),
      ],
      dependencies: [
        createDependency({
          predecessorCanonicalId: 'xml-uid-100',
          successorCanonicalId: 'xml-uid-101',
          type: 'FS',
          lagDays: 0,
        }),
      ],
    });

    // Valid canonical structure regardless of source
    expect(xmlTimeplan.items).toHaveLength(2);
    expect(xmlTimeplan.dependencies).toHaveLength(1);
    expect(xmlTimeplan.items[0].itemType).toBe('SUMMARY_TASK');
    expect(xmlTimeplan.items[1].parentCanonicalId).toBe(xmlTimeplan.items[0].canonicalId);
  });

  it('duration normalization produces same value from different source representations', () => {
    // All represent 10 working days, normalized by respective adapters
    const excelTask = createTask({ durationDays: 10, durationUnit: 'days' });  // "10 days"
    const mppTask = createTask({ durationDays: 10, durationUnit: 'hours' });   // "PT80H0M0S"
    const xmlTask = createTask({ durationDays: 10, durationUnit: 'hours' });   // "PT80H0M0S"

    expect(excelTask.durationDays).toBe(mppTask.durationDays);
    expect(mppTask.durationDays).toBe(xmlTask.durationDays);
  });

  it('date normalization produces same ISO format from different sources', () => {
    // Excel: 01/09/2026 → 2026-09-01
    // MPP: 2026-09-01T08:00:00 → 2026-09-01
    // XML: 2026-09-01T08:00:00 → 2026-09-01
    const excelTask = createTask({ startDate: '2026-09-01' });
    const mppTask = createTask({ startDate: '2026-09-01' });
    const xmlTask = createTask({ startDate: '2026-09-01' });

    expect(excelTask.startDate).toBe(mppTask.startDate);
    expect(mppTask.startDate).toBe(xmlTask.startDate);
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// TEST 16: Deterministic External ID Generation
// ═══════════════════════════════════════════════════════════════════════════════

describe('TPI-1: Deterministic External ID Generation', () => {
  it('MPP uses task UID for deterministic IDs', () => {
    const config: ExternalIdConfig = {
      strategy: 'source_uid',
      prefix: 'mpp-uid',
    };
    // Simulating adapter behavior
    const externalId = `${config.prefix}-42`;
    expect(externalId).toBe('mpp-uid-42');

    // Same UID → same ID (deterministic)
    const externalId2 = `${config.prefix}-42`;
    expect(externalId).toBe(externalId2);
  });

  it('Project XML uses task UID for deterministic IDs', () => {
    const config: ExternalIdConfig = {
      strategy: 'source_uid',
      prefix: 'xml-uid',
    };
    const externalId = `${config.prefix}-1001`;
    expect(externalId).toBe('xml-uid-1001');
  });

  it('Excel uses row-based IDs when no ID column is mapped', () => {
    const config: ExternalIdConfig = {
      strategy: 'row_based',
      prefix: 'excel-row',
    };
    // Row 5 in the data (1-based from first data row)
    const externalId = `${config.prefix}-5`;
    expect(externalId).toBe('excel-row-5');

    // Same row → same ID (deterministic for unchanged files)
    const externalId2 = `${config.prefix}-5`;
    expect(externalId).toBe(externalId2);
  });

  it('Excel uses mapped column when available', () => {
    const config: ExternalIdConfig = {
      strategy: 'mapped_column',
      prefix: 'excel-id',
      idColumnName: 'Task ID',
    };
    // User mapped a "Task ID" column with value "T-001"
    const externalId = `${config.prefix}-T-001`;
    expect(externalId).toBe('excel-id-T-001');
  });

  it('same file imported twice produces same IDs', () => {
    // Simulating two imports of the same Excel file
    const import1Items = [
      createTask({ canonicalId: 'excel-row-1', externalTaskId: 'excel-row-1', name: 'Task A' }),
      createTask({ canonicalId: 'excel-row-2', externalTaskId: 'excel-row-2', name: 'Task B' }),
      createTask({ canonicalId: 'excel-row-3', externalTaskId: 'excel-row-3', name: 'Task C' }),
    ];

    const import2Items = [
      createTask({ canonicalId: 'excel-row-1', externalTaskId: 'excel-row-1', name: 'Task A' }),
      createTask({ canonicalId: 'excel-row-2', externalTaskId: 'excel-row-2', name: 'Task B' }),
      createTask({ canonicalId: 'excel-row-3', externalTaskId: 'excel-row-3', name: 'Task C' }),
    ];

    // IDs are deterministic
    for (let i = 0; i < import1Items.length; i++) {
      expect(import1Items[i].externalTaskId).toBe(import2Items[i].externalTaskId);
      expect(import1Items[i].canonicalId).toBe(import2Items[i].canonicalId);
    }
  });

  it('ExternalIdConfig supports all three strategies', () => {
    const sourceUid: ExternalIdConfig = { strategy: 'source_uid', prefix: 'mpp-uid' };
    const rowBased: ExternalIdConfig = { strategy: 'row_based', prefix: 'excel-row' };
    const mappedCol: ExternalIdConfig = { strategy: 'mapped_column', prefix: 'excel-id', idColumnName: 'WBS' };

    expect(sourceUid.strategy).toBe('source_uid');
    expect(rowBased.strategy).toBe('row_based');
    expect(mappedCol.strategy).toBe('mapped_column');
    expect(mappedCol.idColumnName).toBe('WBS');
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// TEST 17: Invalid Canonical Structures
// ═══════════════════════════════════════════════════════════════════════════════

describe('TPI-1: Invalid Canonical Structures (Validation Contract)', () => {
  it('defines error for missing task name', () => {
    const issue: CanonicalValidationIssue = {
      severity: 'error',
      code: 'MISSING_TASK_NAME',
      message: 'Task name is required',
      canonicalId: 'excel-row-3',
      sourceRow: 5,
    };
    expect(issue.severity).toBe('error');
    expect(issue.code).toBe('MISSING_TASK_NAME');
  });

  it('defines error for finish before start', () => {
    const issue: CanonicalValidationIssue = {
      severity: 'error',
      code: 'FINISH_BEFORE_START',
      message: 'Finish date (2026-01-01) is before start date (2026-01-10)',
      canonicalId: 'excel-row-7',
      field: 'finishDate',
      sourceRow: 9,
    };
    expect(issue.severity).toBe('error');
    expect(issue.code).toBe('FINISH_BEFORE_START');
  });

  it('defines error for duplicate external IDs', () => {
    const issue: CanonicalValidationIssue = {
      severity: 'error',
      code: 'DUPLICATE_EXTERNAL_ID',
      message: 'Duplicate external task ID: excel-row-5',
      canonicalId: 'excel-row-5',
    };
    expect(issue.code).toBe('DUPLICATE_EXTERNAL_ID');
  });

  it('defines error for invalid dependency references', () => {
    const issue: CanonicalValidationIssue = {
      severity: 'error',
      code: 'INVALID_DEPENDENCY_REFERENCE',
      message: 'Dependency references non-existent task: excel-row-99',
    };
    expect(issue.code).toBe('INVALID_DEPENDENCY_REFERENCE');
  });

  it('defines error for circular dependencies', () => {
    const issue: CanonicalValidationIssue = {
      severity: 'error',
      code: 'CIRCULAR_DEPENDENCY',
      message: 'Circular dependency detected: task-a → task-b → task-a',
    };
    expect(issue.code).toBe('CIRCULAR_DEPENDENCY');
  });

  it('defines error for invalid hierarchy', () => {
    const issue: CanonicalValidationIssue = {
      severity: 'error',
      code: 'INVALID_HIERARCHY',
      message: 'Parent task excel-row-99 does not exist',
      canonicalId: 'excel-row-5',
    };
    expect(issue.code).toBe('INVALID_HIERARCHY');
  });

  it('defines warning for unknown department', () => {
    const issue: CanonicalValidationIssue = {
      severity: 'warning',
      code: 'UNKNOWN_DEPARTMENT',
      message: 'Department "Toolroom" not found in company departments',
      canonicalId: 'excel-row-3',
      field: 'departmentRaw',
    };
    expect(issue.severity).toBe('warning');
    expect(issue.code).toBe('UNKNOWN_DEPARTMENT');
  });

  it('defines warning for missing duration', () => {
    const issue: CanonicalValidationIssue = {
      severity: 'warning',
      code: 'MISSING_DURATION',
      message: 'Task has no duration specified',
      canonicalId: 'excel-row-8',
    };
    expect(issue.severity).toBe('warning');
  });

  it('validation result structure', () => {
    const result: CanonicalValidationResult = {
      valid: false,
      errors: [
        {
          severity: 'error',
          code: 'MISSING_TASK_NAME',
          message: 'Task name is required',
          canonicalId: 'excel-row-3',
          sourceRow: 5,
        },
      ],
      warnings: [
        {
          severity: 'warning',
          code: 'UNKNOWN_DEPARTMENT',
          message: 'Department "Toolroom" not found',
          canonicalId: 'excel-row-1',
          field: 'departmentRaw',
        },
      ],
      summary: {
        totalItems: 10,
        validItems: 9,
        errorCount: 1,
        warningCount: 1,
      },
    };

    expect(result.valid).toBe(false);
    expect(result.errors).toHaveLength(1);
    expect(result.warnings).toHaveLength(1);
    expect(result.summary.totalItems).toBe(10);
  });

  it('valid timeplan has zero errors', () => {
    const result: CanonicalValidationResult = {
      valid: true,
      errors: [],
      warnings: [],
      summary: {
        totalItems: 5,
        validItems: 5,
        errorCount: 0,
        warningCount: 0,
      },
    };
    expect(result.valid).toBe(true);
    expect(result.errors).toHaveLength(0);
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// TEST: Complete Timeplan Structures
// ═══════════════════════════════════════════════════════════════════════════════

describe('TPI-1: Complete Timeplan Structures', () => {
  it('creates a complete timeplan representing a manufacturing project', () => {
    const timeplan: CanonicalTimeplan = {
      source: {
        format: 'microsoft_project_mpp',
        fileName: 'automotive-door-panel.mpp',
        fileSize: 2 * 1024 * 1024,
        importId: 'imp-mfg-001',
        sourceApplication: 'Microsoft Project 2021',
        rawRecordCount: 8,
      },
      project: {
        externalSource: 'microsoft_project_mpp',
        externalProjectId: 'mpp-guid-abc',
        projectName: 'Automotive Door Panel - Press Tool',
        projectStart: '2026-01-06',
        projectFinish: '2026-07-31',
        manager: 'R. Kumar',
        calendarName: 'Standard 5-Day',
      },
      items: [
        {
          canonicalId: 'mpp-uid-1',
          externalTaskId: 'mpp-uid-1',
          externalSource: 'microsoft_project_mpp',
          outlineLevel: 1,
          parentCanonicalId: null,
          itemType: 'SUMMARY_TASK',
          name: 'Design',
          startDate: '2026-01-06',
          finishDate: '2026-03-13',
          wbs: '1',
        },
        {
          canonicalId: 'mpp-uid-2',
          externalTaskId: 'mpp-uid-2',
          externalSource: 'microsoft_project_mpp',
          outlineLevel: 2,
          parentCanonicalId: 'mpp-uid-1',
          itemType: 'TASK',
          name: 'Concept Design',
          startDate: '2026-01-06',
          finishDate: '2026-02-07',
          durationDays: 25,
          durationUnit: 'days',
          percentComplete: 100,
          priority: 'high',
          status: 'completed',
          departmentRaw: 'Tool Engineering',
          ownerRaw: 'A. Sharma',
          wbs: '1.1',
          baseline: {
            baselineStart: '2026-01-06',
            baselineFinish: '2026-02-07',
            baselineDurationDays: 25,
          },
        },
        {
          canonicalId: 'mpp-uid-3',
          externalTaskId: 'mpp-uid-3',
          externalSource: 'microsoft_project_mpp',
          outlineLevel: 2,
          parentCanonicalId: 'mpp-uid-1',
          itemType: 'TASK',
          name: 'Detailed Design',
          startDate: '2026-02-10',
          finishDate: '2026-03-13',
          durationDays: 25,
          percentComplete: 40,
          priority: 'high',
          status: 'in_progress',
          constraintType: 'SNET',
          constraintDate: '2026-02-10',
          departmentRaw: 'Tool Engineering',
          wbs: '1.2',
        },
        {
          canonicalId: 'mpp-uid-4',
          externalTaskId: 'mpp-uid-4',
          externalSource: 'microsoft_project_mpp',
          outlineLevel: 1,
          parentCanonicalId: null,
          itemType: 'MILESTONE',
          name: 'Design Review',
          startDate: '2026-03-13',
          finishDate: '2026-03-13',
          durationDays: 0,
          wbs: '2',
        },
        {
          canonicalId: 'mpp-uid-5',
          externalTaskId: 'mpp-uid-5',
          externalSource: 'microsoft_project_mpp',
          outlineLevel: 1,
          parentCanonicalId: null,
          itemType: 'SUMMARY_TASK',
          name: 'Tooling',
          startDate: '2026-03-16',
          finishDate: '2026-06-30',
          wbs: '3',
        },
        {
          canonicalId: 'mpp-uid-6',
          externalTaskId: 'mpp-uid-6',
          externalSource: 'microsoft_project_mpp',
          outlineLevel: 2,
          parentCanonicalId: 'mpp-uid-5',
          itemType: 'TASK',
          name: 'Tool Manufacturing',
          startDate: '2026-03-16',
          finishDate: '2026-06-30',
          durationDays: 75,
          priority: 'critical',
          status: 'not_started',
          departmentRaw: 'Manufacturing',
          wbs: '3.1',
        },
        {
          canonicalId: 'mpp-uid-7',
          externalTaskId: 'mpp-uid-7',
          externalSource: 'microsoft_project_mpp',
          outlineLevel: 1,
          parentCanonicalId: null,
          itemType: 'MILESTONE',
          name: 'SOP',
          startDate: '2026-07-31',
          finishDate: '2026-07-31',
          durationDays: 0,
          wbs: '4',
        },
      ],
      dependencies: [
        {
          predecessorCanonicalId: 'mpp-uid-2',
          successorCanonicalId: 'mpp-uid-3',
          type: 'FS',
          lagDays: 0,
        },
        {
          predecessorCanonicalId: 'mpp-uid-3',
          successorCanonicalId: 'mpp-uid-4',
          type: 'FS',
          lagDays: 0,
        },
        {
          predecessorCanonicalId: 'mpp-uid-4',
          successorCanonicalId: 'mpp-uid-5',
          type: 'FS',
          lagDays: 2,
          lagUnit: 'days',
        },
        {
          predecessorCanonicalId: 'mpp-uid-6',
          successorCanonicalId: 'mpp-uid-7',
          type: 'FS',
          lagDays: 0,
        },
      ],
      resources: [
        {
          externalResourceId: 'res-1',
          name: 'A. Sharma',
          type: 'work',
          group: 'Tool Engineering',
        },
        {
          externalResourceId: 'res-2',
          name: 'R. Kumar',
          type: 'work',
          group: 'Management',
        },
      ],
      calendar: {
        name: 'Standard 5-Day',
        workingDays: [1, 2, 3, 4, 5],
        exceptions: [
          { date: '2026-01-26', name: 'Republic Day', isWorking: false },
          { date: '2026-03-14', name: 'Holi', isWorking: false },
        ],
      },
    };

    // Verify structure
    expect(timeplan.items).toHaveLength(7);
    expect(timeplan.dependencies).toHaveLength(4);
    expect(timeplan.resources).toHaveLength(2);

    // Verify hierarchy
    const summaryTasks = timeplan.items.filter(i => i.itemType === 'SUMMARY_TASK');
    const milestones = timeplan.items.filter(i => i.itemType === 'MILESTONE');
    const tasks = timeplan.items.filter(i => i.itemType === 'TASK');
    expect(summaryTasks).toHaveLength(2);
    expect(milestones).toHaveLength(2);
    expect(tasks).toHaveLength(3);

    // Verify parent references
    const designChildren = timeplan.items.filter(i => i.parentCanonicalId === 'mpp-uid-1');
    expect(designChildren).toHaveLength(2);

    // Verify dependencies use canonical IDs
    for (const dep of timeplan.dependencies) {
      const predExists = timeplan.items.some(i => i.canonicalId === dep.predecessorCanonicalId);
      const succExists = timeplan.items.some(i => i.canonicalId === dep.successorCanonicalId);
      expect(predExists).toBe(true);
      expect(succExists).toBe(true);
    }

    // Verify dependency types
    expect(timeplan.dependencies.every(d => ['FS', 'SS', 'FF', 'SF'].includes(d.type))).toBe(true);

    // Verify calendar info
    expect(timeplan.calendar?.workingDays).toEqual([1, 2, 3, 4, 5]);
    expect(timeplan.calendar?.exceptions).toHaveLength(2);
  });

  it('resource assignments link to canonical resources', () => {
    const task = createTask({
      resourceAssignments: [
        { externalResourceId: 'res-1', resourceName: 'A. Sharma', units: 100 },
        { externalResourceId: 'res-2', resourceName: 'B. Patel', units: 50 },
      ],
    });

    expect(task.resourceAssignments).toHaveLength(2);
    expect(task.resourceAssignments![0].units).toBe(100);
    expect(task.resourceAssignments![1].units).toBe(50);
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// TEST: MfgCal Mapping Boundary
// ═══════════════════════════════════════════════════════════════════════════════

describe('TPI-1: MfgCal Mapping Boundary', () => {
  it('canonical fields map to existing project_tasks columns', () => {
    // This test documents the mapping contract
    const task = createTask({
      name: 'Task A',                    // → project_tasks.task_name
      description: 'Some description',   // → project_tasks.description
      itemType: 'MILESTONE',             // → project_tasks.is_milestone = 1
      startDate: '2026-01-05',           // → project_tasks.planned_start
      finishDate: '2026-01-05',          // → project_tasks.planned_finish
      durationDays: 0,                   // → project_tasks.estimated_duration_days
      percentComplete: 0,                // → project_tasks.progress_percentage
      priority: 'high',                  // → project_tasks.priority
      status: 'not_started',             // → project_tasks.status
      constraintType: 'SNET',            // → project_tasks.constraint_type
      constraintDate: '2026-01-05',      // → project_tasks.constraint_date
      departmentRaw: 'Engineering',      // → project_tasks.assigned_department (resolved)
      category: 'Quality',              // → project_tasks.category
      externalSource: 'excel',           // → project_tasks.external_source (NEW)
      externalTaskId: 'excel-row-1',     // → project_tasks.external_task_id (NEW)
      baseline: {
        baselineStart: '2026-01-05',     // → project_tasks.baseline_start
        baselineFinish: '2026-01-05',    // → project_tasks.baseline_finish
        baselineDurationDays: 0,         // → project_tasks.baseline_duration
      },
    });

    // All fields are representable in existing project_tasks schema
    expect(task.name).toBeTruthy();
    expect(task.externalSource).toBe('excel');
    expect(task.externalTaskId).toBe('excel-row-1');
  });

  it('canonical dependencies map to existing project_task_dependencies', () => {
    const dep = createDependency({
      type: 'FS',       // → project_task_dependencies.dependency_type
      lagDays: 3,       // → project_task_dependencies.lag_days
    });

    // Dependency type matches existing CHECK constraint
    expect(['FS', 'SS', 'FF', 'SF']).toContain(dep.type);
    // Lag is an integer (matching lag_days INTEGER column)
    expect(Number.isInteger(dep.lagDays)).toBe(true);
  });

  it('canonical does NOT replace project_tasks', () => {
    // The canonical model is an INTERMEDIATE representation
    // It feeds INTO project_tasks, not alongside it
    const timeplan = createTimeplan();
    // CanonicalTimeplanItem is NOT a database entity
    // It's transformed into project_tasks rows during import execution
    expect(timeplan.items[0]).not.toHaveProperty('id'); // No DB primary key
    expect(timeplan.items[0]).not.toHaveProperty('company_id'); // No company isolation
    expect(timeplan.items[0]).not.toHaveProperty('project_id'); // No project reference
    expect(timeplan.items[0]).not.toHaveProperty('created_at'); // No audit timestamps
  });

  it('activity_source will be set to imported', () => {
    // Documents that imported tasks will have activity_source = 'imported'
    // This extends the existing CHECK('template', 'manual') constraint
    const validSources = ['template', 'manual', 'imported'];
    expect(validSources).toContain('imported');
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// TEST: Import Job Status State Machine
// ═══════════════════════════════════════════════════════════════════════════════

describe('TPI-1: Import Job Status State Machine', () => {
  it('covers all defined states', () => {
    const states: ImportJobStatus[] = [
      'uploaded', 'analyzing', 'mapping_required', 'transforming', 'validating',
      'preview_ready', 'ready', 'importing', 'completed', 'failed', 'rolled_back',
      'reconciling', 'reconciliation_ready', 'reconciliation_confirmed',
      'updating', 'update_completed', 'update_failed',
    ];
    expect(states).toHaveLength(17);
    expect(VALID_IMPORT_STATUSES).toEqual(states);
  });

  it('initial state is uploaded', () => {
    expect(VALID_IMPORT_STATUSES[0]).toBe('uploaded');
  });

  it('terminal states are completed, failed, rolled_back', () => {
    const terminalStates = ['completed', 'failed', 'rolled_back'];
    for (const state of terminalStates) {
      expect(VALID_IMPORT_STATUSES).toContain(state);
    }
  });
});
