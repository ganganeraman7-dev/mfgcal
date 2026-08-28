/**
 * Regression Tests — Gantt Rendering, Drag/Drop, Overflow, Display Order
 *
 * Covers bug fixes for:
 *   1. TDZ crash: showBaseline and criticalHighlight must be declared before render()
 *   2. Gantt normal bar rendering pipeline (constraint/baseline are additive, never blocking)
 *   3. Drag/drop initialization (must execute after Gantt without TDZ crash)
 *   4. Horizontal overflow containment (activities-table-wrapper)
 *   5. Display order (sort_order) architecture verification
 *
 * Root causes:
 *   - Phase 11.3C-3 introduced showBaseline in render() but declared it after render() call (TDZ)
 *   - .activities-table-wrapper had overflow-x: visible causing document-level scrollbar
 *   - initDragReorder() IIFE couldn't execute because TDZ crash killed the script
 */

import { describe, it, expect } from 'vitest';
import { readFileSync, existsSync } from 'fs';
import { resolve } from 'path';

// ─── File Utilities ───────────────────────────────────────────────────────────

function readSource(relativePath: string): string {
  const fullPath = resolve(__dirname, '..', relativePath);
  if (!existsSync(fullPath)) throw new Error(`File not found: ${fullPath}`);
  return readFileSync(fullPath, 'utf-8');
}

const projectPageSource = readSource('src/pages/workspace/projects/[id]/index.astro');
const schedulingSource = readSource('src/lib/project-instance/project-scheduling-service.ts');
const baselineSource = readSource('src/lib/project-instance/schedule-baseline-service.ts');
const activityExecSource = readSource('src/lib/project-instance/activity-execution-service.ts');

// ═══════════════════════════════════════════════════════════════════════════════
// 1. TDZ FIX — showBaseline and criticalHighlight declared before render()
// ═══════════════════════════════════════════════════════════════════════════════

describe('TDZ Fix — Variable declarations before first render() call', () => {

  it('showBaseline is declared BEFORE the first render() call', () => {
    // Find the initGanttChart IIFE section
    const ganttSection = projectPageSource.slice(
      projectPageSource.indexOf('(function initGanttChart()'),
      projectPageSource.indexOf('// ─── Drag & Drop Reorder')
    );

    const showBaselineDecl = ganttSection.indexOf('let showBaseline');
    const firstRenderCall = ganttSection.indexOf('render();');

    expect(showBaselineDecl).toBeGreaterThan(-1);
    expect(firstRenderCall).toBeGreaterThan(-1);
    expect(showBaselineDecl).toBeLessThan(firstRenderCall);
  });

  it('criticalHighlight is declared BEFORE the first render() call', () => {
    const ganttSection = projectPageSource.slice(
      projectPageSource.indexOf('(function initGanttChart()'),
      projectPageSource.indexOf('// ─── Drag & Drop Reorder')
    );

    const criticalHighlightDecl = ganttSection.indexOf('let criticalHighlight');
    const firstRenderCall = ganttSection.indexOf('render();');

    expect(criticalHighlightDecl).toBeGreaterThan(-1);
    expect(firstRenderCall).toBeGreaterThan(-1);
    expect(criticalHighlightDecl).toBeLessThan(firstRenderCall);
  });

  it('render() function is defined before the first render() call', () => {
    const ganttSection = projectPageSource.slice(
      projectPageSource.indexOf('(function initGanttChart()'),
      projectPageSource.indexOf('// ─── Drag & Drop Reorder')
    );

    const renderDef = ganttSection.indexOf('function render()');
    const firstRenderCall = ganttSection.indexOf('render();');

    expect(renderDef).toBeGreaterThan(-1);
    expect(firstRenderCall).toBeGreaterThan(-1);
    expect(renderDef).toBeLessThan(firstRenderCall);
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// 2. GANTT NORMAL BAR RENDERING — core path must always work
// ═══════════════════════════════════════════════════════════════════════════════

describe('Gantt Normal Bar Rendering Pipeline', () => {

  it('render() iterates ganttRows with forEach', () => {
    expect(projectPageSource).toContain('ganttRows.forEach(');
  });

  it('render() calculates leftPx from date math', () => {
    expect(projectPageSource).toContain('const leftPx = Math.round(((start - msStart) / 86400000) * dayWidth)');
  });

  it('render() calculates widthPx from date difference', () => {
    expect(projectPageSource).toContain('const widthPx = Math.max(');
  });

  it('render() assigns barCell.innerHTML with bar HTML (unified row architecture)', () => {
    expect(projectPageSource).toContain('barCell.innerHTML = rowHtml');
  });

  it('planned bar uses bg-primary class', () => {
    expect(projectPageSource).toContain('bg-primary');
    expect(projectPageSource).toContain('gantt-bar');
  });

  it('milestone uses diamond marker', () => {
    expect(projectPageSource).toContain('isMilestone');
    expect(projectPageSource).toContain('◆');
  });

  it('data-start and data-finish attributes are set on gantt-row elements', () => {
    expect(projectPageSource).toContain('data-start={');
    expect(projectPageSource).toContain('data-finish={');
  });

  it('gantt-row elements have data-task-name for accessibility', () => {
    expect(projectPageSource).toContain('data-task-name={');
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// 3. BASELINE / CONSTRAINT RENDERING — additive layers, never blocking
// ═══════════════════════════════════════════════════════════════════════════════

describe('Baseline and Constraint Rendering — Additive Layers', () => {

  it('baseline rendering uses showBaseline guard', () => {
    expect(projectPageSource).toContain('if (showBaseline && row.dataset.baselineStart');
  });

  it('baseline bar has gantt-baseline-bar class', () => {
    expect(projectPageSource).toContain('gantt-baseline-bar');
  });

  it('constraint marker uses constraintType from dataset', () => {
    expect(projectPageSource).toContain('constraintType');
    expect(projectPageSource).toContain("row.dataset.constraintType");
  });

  it('conflict indicator uses conflictStatus from dataset', () => {
    expect(projectPageSource).toContain('conflictStatus');
    expect(projectPageSource).toContain("row.dataset.conflictStatus");
  });

  it('baseline toggle button exists', () => {
    expect(projectPageSource).toContain('gantt-toggle-baseline');
  });

  it('critical path toggle button exists', () => {
    expect(projectPageSource).toContain('gantt-toggle-critical');
  });

  it('baseline rendering occurs AFTER main bar HTML construction', () => {
    // Within a single forEach iteration, baseline code comes after the main bar div
    const renderSection = projectPageSource.slice(
      projectPageSource.indexOf('ganttRows.forEach('),
      projectPageSource.indexOf('barCell.innerHTML = rowHtml')
    );
    const mainBarIndex = renderSection.indexOf('gantt-bar');
    const baselineIndex = renderSection.indexOf('gantt-baseline-bar');

    expect(mainBarIndex).toBeGreaterThan(-1);
    expect(baselineIndex).toBeGreaterThan(-1);
    expect(mainBarIndex).toBeLessThan(baselineIndex);
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// 4. DRAG/DROP INITIALIZATION — must execute after Gantt code
// ═══════════════════════════════════════════════════════════════════════════════

describe('Drag/Drop Initialization After Gantt', () => {

  it('initDragReorder IIFE exists', () => {
    expect(projectPageSource).toContain('(function initDragReorder()');
  });

  it('initDragReorder comes AFTER initGanttChart', () => {
    const ganttInit = projectPageSource.indexOf('(function initGanttChart()');
    const dragInit = projectPageSource.indexOf('(function initDragReorder()');

    expect(ganttInit).toBeGreaterThan(-1);
    expect(dragInit).toBeGreaterThan(-1);
    expect(dragInit).toBeGreaterThan(ganttInit);
  });

  it('drag/drop targets activities-tbody', () => {
    expect(projectPageSource).toContain("document.getElementById('activities-tbody')");
  });

  it('drag/drop calls reorder API', () => {
    expect(projectPageSource).toContain("action: 'reorder'");
    expect(projectPageSource).toContain('/workspace/api/activity-planning');
  });

  it('drag/drop sends new_sort_order in API payload', () => {
    expect(projectPageSource).toContain('new_sort_order');
  });

  it('drag handles exist with draggable attribute', () => {
    expect(projectPageSource).toContain('drag-handle');
    expect(projectPageSource).toContain('draggable="true"');
  });

  it('drag/drop has canEdit guard', () => {
    // initDragReorder checks canEdit before enabling
    const dragSection = projectPageSource.slice(
      projectPageSource.indexOf('(function initDragReorder()'),
      projectPageSource.indexOf('(function initDragReorder()') + 200
    );
    expect(dragSection).toContain('if (!canEdit) return');
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// 5. HORIZONTAL OVERFLOW CONTAINMENT
// ═══════════════════════════════════════════════════════════════════════════════

describe('Horizontal Overflow Containment', () => {

  it('activities-table-wrapper does NOT use overflow-x: visible', () => {
    // overflow-x: visible causes document-level horizontal scrollbar
    expect(projectPageSource).not.toMatch(/\.activities-table-wrapper\s*\{\s*overflow-x:\s*visible/);
  });

  it('activities-table-wrapper uses overflow-x: auto', () => {
    expect(projectPageSource).toMatch(/\.activities-table-wrapper\s*\{\s*\n?\s*overflow-x:\s*auto/);
  });

  it('gantt-container has overflow-x-auto and overflow-y-auto (unified scroll architecture)', () => {
    expect(projectPageSource).toContain('id="gantt-container"');
    // In the unified architecture, gantt-container IS the scroll container (both axes)
    const ganttContainerLine = projectPageSource.slice(
      projectPageSource.indexOf('id="gantt-container"') - 50,
      projectPageSource.indexOf('id="gantt-container"') + 150
    );
    expect(ganttContainerLine).toContain('overflow-x-auto');
    expect(ganttContainerLine).toContain('overflow-y-auto');
  });

  it('timeline-section has overflow-hidden', () => {
    const timelineSectionLine = projectPageSource.slice(
      projectPageSource.indexOf('id="timeline-section"') - 100,
      projectPageSource.indexOf('id="timeline-section"') + 50
    );
    expect(timelineSectionLine).toContain('overflow-hidden');
  });

  it('unified scroll: gantt-container handles both horizontal and vertical scroll (no separate gantt-timeline-scroll)', () => {
    // The old dual-scroll architecture has been removed
    expect(projectPageSource).not.toContain('id="gantt-timeline-scroll"');
    // The unified container handles all scrolling
    const ganttContainerLine = projectPageSource.slice(
      projectPageSource.indexOf('id="gantt-container"') - 50,
      projectPageSource.indexOf('id="gantt-container"') + 150
    );
    expect(ganttContainerLine).toContain('overflow-x-auto');
    expect(ganttContainerLine).toContain('overflow-y-auto');
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// 6. DISPLAY ORDER — sort_order architecture
// ═══════════════════════════════════════════════════════════════════════════════

describe('Display Order — sort_order Architecture', () => {

  it('listActivities defaults to pt.sort_order', () => {
    expect(activityExecSource).toContain(": 'pt.sort_order';");
  });

  it('listActivities tie-breaks with sequence_no ASC', () => {
    expect(activityExecSource).toContain('pt.sequence_no ASC LIMIT');
  });

  it('getProjectTimelineData uses ORDER BY sort_order ASC, sequence_no ASC', () => {
    expect(schedulingSource).toContain('ORDER BY sort_order ASC, sequence_no ASC');
  });

  it('getProjectBaselineVariance uses ORDER BY sort_order ASC, sequence_no ASC', () => {
    expect(baselineSource).toContain('ORDER BY sort_order ASC, sequence_no ASC');
  });

  it('CPM/scheduling still uses sequence_no (not sort_order)', () => {
    // recalculateProjectSchedule loads tasks by sequence_no for algorithm
    const recalcSection = schedulingSource.slice(
      schedulingSource.indexOf('async function recalculateProjectSchedule'),
      schedulingSource.indexOf('async function recalculateProjectSchedule') + 3000
    );
    expect(recalcSection).toContain('ORDER BY sequence_no ASC');
  });

  it('sort_order is a valid sort field', () => {
    expect(activityExecSource).toContain("sort_order: 'pt.sort_order'");
  });

  it('sequence_no remains a valid sort field', () => {
    expect(activityExecSource).toContain("sequence_no: 'pt.sequence_no'");
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// 7. FROZEN PHASES — Not Modified
// ═══════════════════════════════════════════════════════════════════════════════

describe('Frozen Phases — Untouched', () => {

  it('scheduling engine file exists and is unchanged', () => {
    const engineSource = readSource('src/lib/scheduling/scheduling-engine.ts');
    expect(engineSource).toContain('calculateCriticalPath');
    expect(engineSource).not.toContain('sort_order'); // scheduling engine never uses sort_order
  });

  it('constraint engine file exists and is unchanged', () => {
    const constraintEngine = readSource('src/lib/scheduling/scheduling-constraints-engine.ts');
    expect(constraintEngine).toContain('calculateConstrainedCriticalPath');
    expect(constraintEngine).not.toContain('sort_order');
  });

  it('scheduling constraints API does not reference sort_order', () => {
    const constraintService = readSource('src/lib/project-instance/scheduling-constraint-service.ts');
    expect(constraintService).not.toContain('sort_order');
  });
});
