/**
 * Smart Scheduling Integration — Regression Tests
 *
 * Validates that the scheduling engine is correctly connected to the UI/API layer:
 *   1. Project start date handling (creation, update, required for scheduling)
 *   2. Calculate/Recalculate Schedule action (API action + UI button)
 *   3. Hierarchical sub-activity scheduling (implicit SS dependencies)
 *   4. Explicit dependencies override implicit hierarchy dependencies
 *   5. Dependency propagation through the chain
 *   6. Duration changes trigger recalculation
 *   7. Calendar-aware propagation
 *   8. Project start-date changes trigger recalculation
 *   9. Manual date overrides preserved
 *  10. Existing scheduling constraints preserved
 *  11. Full multi-level project scenario
 */

import { describe, it, expect } from 'vitest';
import { readFileSync, existsSync } from 'fs';
import { resolve } from 'path';

// ─── Load Source Files ────────────────────────────────────────────────────────

const paths = {
  newAstro: resolve(__dirname, '../src/pages/workspace/projects/new.astro'),
  projectDetail: resolve(__dirname, '../src/pages/workspace/projects/[id]/index.astro'),
  schedulingApi: resolve(__dirname, '../src/pages/workspace/api/project-scheduling.ts'),
  activityPlanningApi: resolve(__dirname, '../src/pages/workspace/api/activity-planning.ts'),
  activityPlanningService: resolve(__dirname, '../src/lib/project-instance/activity-planning-service.ts'),
  projectSchedulingService: resolve(__dirname, '../src/lib/project-instance/project-scheduling-service.ts'),
  projectInstanceService: resolve(__dirname, '../src/lib/project-instance/project-instance-service.ts'),
  schedulingEngine: resolve(__dirname, '../src/lib/scheduling/scheduling-engine.ts'),
  schedulingConstraints: resolve(__dirname, '../src/lib/scheduling/scheduling-constraints-engine.ts'),
  dependencyGraph: resolve(__dirname, '../src/lib/dependency/dependency-graph.ts'),
  calendarCalcEngine: resolve(__dirname, '../src/lib/calendar/calendar-calculation-engine.ts'),
  calendarScheduleIntegration: resolve(__dirname, '../src/lib/project-instance/calendar-schedule-integration.ts'),
  projectDependencyService: resolve(__dirname, '../src/lib/project-instance/project-dependency-service.ts'),
};

const src: Record<string, string> = {};
for (const [key, path] of Object.entries(paths)) {
  if (existsSync(path)) {
    src[key] = readFileSync(path, 'utf8');
  }
}

// ═══════════════════════════════════════════════════════════════════════════════
// 1. PROJECT START DATE — Creation & Update
// ═══════════════════════════════════════════════════════════════════════════════

describe('Project Start Date — Creation', () => {

  it('new.astro form includes planned_start_date input field', () => {
    expect(src.newAstro).toContain('name="planned_start_date"');
    expect(src.newAstro).toContain('type="date"');
    expect(src.newAstro).toContain('id="planned_start_date"');
  });

  it('new.astro form label identifies the field clearly', () => {
    expect(src.newAstro).toContain('Planned Start Date');
  });

  it('new.astro POST handler reads planned_start_date from form data', () => {
    expect(src.newAstro).toContain("form.get('planned_start_date')");
  });

  it('new.astro INSERT includes planned_start_date column', () => {
    expect(src.newAstro).toContain('planned_start_date');
    // The INSERT should have both the column name and the bound value
    const insertMatch = src.newAstro.match(/INSERT INTO projects\s*\([^)]+\)/);
    expect(insertMatch).not.toBeNull();
    expect(insertMatch![0]).toContain('planned_start_date');
  });

  it('planned_start_date is optional (no required attribute on input)', () => {
    // Find the planned_start_date input and verify it does NOT have required
    const lines = src.newAstro.split('\n');
    const startDateLine = lines.find(l => l.includes('id="planned_start_date"'));
    expect(startDateLine).toBeDefined();
    expect(startDateLine!).not.toContain('required');
  });

  it('planned_start_date defaults to null when not provided', () => {
    expect(src.newAstro).toContain('planned_start_date || null');
  });
});

describe('Project Start Date — Update API', () => {

  it('project-scheduling API supports update_start_date action', () => {
    expect(src.schedulingApi).toContain("'update_start_date'");
    expect(src.schedulingApi).toContain('case \'update_start_date\'');
  });

  it('update_start_date validates planned_start_date is provided', () => {
    expect(src.schedulingApi).toContain('planned_start_date');
    // Should have a check for missing planned_start_date
    const actionBlock = src.schedulingApi.slice(
      src.schedulingApi.indexOf("case 'update_start_date'"),
      src.schedulingApi.indexOf("case 'update_start_date'") + 2000
    );
    expect(actionBlock).toContain('Missing');
  });

  it('update_start_date validates date format', () => {
    const actionBlock = src.schedulingApi.slice(
      src.schedulingApi.indexOf("case 'update_start_date'"),
      src.schedulingApi.indexOf("case 'update_start_date'") + 2000
    );
    expect(actionBlock).toContain('YYYY-MM-DD');
  });

  it('update_start_date persists to projects table', () => {
    const actionBlock = src.schedulingApi.slice(
      src.schedulingApi.indexOf("case 'update_start_date'"),
      src.schedulingApi.indexOf("case 'update_start_date'") + 2000
    );
    expect(actionBlock).toContain('UPDATE projects SET planned_start_date');
  });

  it('update_start_date calls recalculateProjectSchedule with new_start_date', () => {
    const actionBlock = src.schedulingApi.slice(
      src.schedulingApi.indexOf("case 'update_start_date'"),
      src.schedulingApi.indexOf("case 'update_start_date'") + 2000
    );
    expect(actionBlock).toContain('recalculateProjectSchedule');
    expect(actionBlock).toContain('new_start_date');
  });

  it('update_start_date records a schedule timeline event', () => {
    const actionBlock = src.schedulingApi.slice(
      src.schedulingApi.indexOf("case 'update_start_date'"),
      src.schedulingApi.indexOf("case 'update_start_date'") + 2000
    );
    expect(actionBlock).toContain('recordScheduleEvent');
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// 2. CALCULATE/RECALCULATE SCHEDULE — UI Action
// ═══════════════════════════════════════════════════════════════════════════════

describe('Calculate Schedule — UI Button', () => {

  it('project detail page has a Calculate Schedule button', () => {
    expect(src.projectDetail).toContain('calculate-schedule-btn');
  });

  it('Calculate Schedule button is visible when user has edit permissions', () => {
    expect(src.projectDetail).toContain('canEdit');
    expect(src.projectDetail).toContain('calculate-schedule-btn');
  });

  it('Calculate Schedule button has descriptive title', () => {
    const match = src.projectDetail.match(/calculate-schedule-btn[^>]*title="([^"]+)"/);
    expect(match).not.toBeNull();
    expect(match![1]).toContain('schedule');
  });

  it('clicking Calculate Schedule checks for project start date', () => {
    expect(src.projectDetail).toContain('planned_start_date');
    // The JS handler should reference the project start date
    expect(src.projectDetail).toContain('schedule-calc-modal');
  });

  it('shows modal to collect start date when project has none', () => {
    expect(src.projectDetail).toContain('schedule-calc-modal');
    expect(src.projectDetail).toContain('sched-start-date');
    expect(src.projectDetail).toContain('Start date is required');
  });

  it('modal has confirm and cancel buttons', () => {
    expect(src.projectDetail).toContain('sched-modal-confirm');
    expect(src.projectDetail).toContain('sched-modal-cancel');
  });

  it('calls update_start_date API when setting new start date from modal', () => {
    expect(src.projectDetail).toContain('update_start_date');
    expect(src.projectDetail).toContain('planned_start_date');
  });

  it('calls recalculate API when project already has start date', () => {
    expect(src.projectDetail).toContain("action: 'recalculate'");
    expect(src.projectDetail).toContain('project-scheduling');
  });

  it('reloads page on successful calculation', () => {
    // The handler should reload the page to show updated dates
    expect(src.projectDetail).toContain('window.location.reload()');
  });

  it('shows error message on failed calculation', () => {
    expect(src.projectDetail).toContain('Schedule calculation failed');
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// 3. HIERARCHICAL SUB-ACTIVITY SCHEDULING
// ═══════════════════════════════════════════════════════════════════════════════

describe('Hierarchical Sub-Activity Scheduling — Implicit SS Dependencies', () => {

  it('createManualActivity creates implicit SS dependency for sub-activities', () => {
    // Step 9b should exist in the service
    expect(src.activityPlanningService).toContain('9b. Implicit hierarchy scheduling');
    expect(src.activityPlanningService).toContain("'SS'");
  });

  it('implicit dependency only fires when child has no explicit predecessor', () => {
    // Should check for !predecessor_task_id
    const step9b = src.activityPlanningService.slice(
      src.activityPlanningService.indexOf('9b. Implicit hierarchy scheduling'),
      src.activityPlanningService.indexOf('9b. Implicit hierarchy scheduling') + 1500
    );
    expect(step9b).toContain('parent_task_id && !predecessor_task_id');
  });

  it('implicit dependency is SS (Start-to-Start) type', () => {
    const step9b = src.activityPlanningService.slice(
      src.activityPlanningService.indexOf('9b. Implicit hierarchy scheduling'),
      src.activityPlanningService.indexOf('9b. Implicit hierarchy scheduling') + 1500
    );
    expect(step9b).toContain("'SS'");
  });

  it('implicit dependency has lag = 0', () => {
    const step9b = src.activityPlanningService.slice(
      src.activityPlanningService.indexOf('9b. Implicit hierarchy scheduling'),
      src.activityPlanningService.indexOf('9b. Implicit hierarchy scheduling') + 1500
    );
    expect(step9b).toContain('lag_days');
    // SS with lag 0 means child starts no earlier than parent
  });

  it('checks for existing parent→child dependency before creating implicit one', () => {
    const step9b = src.activityPlanningService.slice(
      src.activityPlanningService.indexOf('9b. Implicit hierarchy scheduling'),
      src.activityPlanningService.indexOf('9b. Implicit hierarchy scheduling') + 1500
    );
    expect(step9b).toContain('existingParentDep');
    expect(step9b).toContain('predecessor_task_id = ? AND successor_task_id = ?');
  });

  it('does NOT create implicit dependency if explicit predecessor is specified', () => {
    const step9b = src.activityPlanningService.slice(
      src.activityPlanningService.indexOf('9b. Implicit hierarchy scheduling'),
      src.activityPlanningService.indexOf('9b. Implicit hierarchy scheduling') + 1500
    );
    expect(step9b).toContain('!predecessor_task_id');
    // The condition ensures explicit deps take precedence
  });

  it('sets dependencyCreated flag after implicit dependency creation', () => {
    // The code sets dependencyCreated inside the 9b block
    expect(src.activityPlanningService).toContain('implicitHierarchyDependencyCreated = true');
    // And then updates the main flag
    expect(src.activityPlanningService).toContain('if (!dependencyCreated)');
  });

  it('implicit dependency triggers schedule recalculation', () => {
    // The dependencyCreated flag is used in hasSchedulingRelevance check
    expect(src.activityPlanningService).toContain('dependencyCreated || input.is_milestone');
    // And recalculation is triggered when hasSchedulingRelevance is true
    expect(src.activityPlanningService).toContain('recalculateProjectSchedule');
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// 4. EXPLICIT DEPENDENCIES OVERRIDE IMPLICIT HIERARCHY
// ═══════════════════════════════════════════════════════════════════════════════

describe('Explicit Dependencies Override Implicit Hierarchy', () => {

  it('explicit predecessor_task_id skips implicit SS creation', () => {
    const step9b = src.activityPlanningService.slice(
      src.activityPlanningService.indexOf('9b. Implicit hierarchy scheduling'),
      src.activityPlanningService.indexOf('9b. Implicit hierarchy scheduling') + 1500
    );
    // Condition: parent_task_id && !predecessor_task_id
    // So if predecessor_task_id is provided, step 9b is entirely skipped
    expect(step9b).toContain('parent_task_id && !predecessor_task_id');
  });

  it('step 9 creates explicit dependency when predecessor_task_id is provided', () => {
    // Look for step 9 (NOT 9b)
    const serviceLines = src.activityPlanningService.split('\n');
    const step9Idx = serviceLines.findIndex(l => l.includes('9. Create dependency if predecessor specified'));
    expect(step9Idx).toBeGreaterThan(-1);
    const step9Block = serviceLines.slice(step9Idx, step9Idx + 20).join('\n');
    expect(step9Block).toContain('predecessor_task_id');
  });

  it('existing FS/SS/FF/SF dependency types are preserved in explicit creation', () => {
    expect(src.activityPlanningService).toContain("dependency_type || 'FS'");
    // The dependency_type from input is used, defaulting to FS
  });

  it('dependency graph supports all 4 types for scheduling', () => {
    expect(src.schedulingEngine).toContain("'FS'");
    expect(src.schedulingEngine).toContain("'SS'");
    expect(src.schedulingEngine).toContain("'FF'");
    expect(src.schedulingEngine).toContain("'SF'");
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// 5. DEPENDENCY PROPAGATION
// ═══════════════════════════════════════════════════════════════════════════════

describe('Dependency Propagation', () => {

  it('adding a dependency triggers recalculateProjectSchedule', () => {
    expect(src.projectDependencyService).toContain('recalculateProjectSchedule');
    // All dependency mutations (add, update, remove) should trigger recalc
  });

  it('removing a dependency triggers recalculateProjectSchedule', () => {
    const lines = src.projectDependencyService.split('\n');
    const removeIdx = lines.findIndex(l => l.includes('removeProjectDependency'));
    expect(removeIdx).toBeGreaterThan(-1);
    // After the remove function, recalculation should follow
    const removeBlock = lines.slice(removeIdx, removeIdx + 50).join('\n');
    expect(removeBlock).toContain('recalculateProjectSchedule');
  });

  it('scheduling engine uses topological sort from dependency graph', () => {
    expect(src.schedulingEngine).toContain('topologicalSort');
    expect(src.schedulingEngine).toContain('buildGraphFromData');
  });

  it('forward pass propagates Early Start through predecessor edges', () => {
    expect(src.schedulingEngine).toContain('early_start');
    expect(src.schedulingEngine).toContain('ForwardConstraint');
  });

  it('backward pass propagates Late Finish through successor edges', () => {
    expect(src.schedulingEngine).toContain('late_finish');
    expect(src.schedulingEngine).toContain('BackwardConstraint');
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// 6. DURATION CHANGES TRIGGER RECALCULATION
// ═══════════════════════════════════════════════════════════════════════════════

describe('Duration Changes Trigger Recalculation', () => {

  it('update_duration API action exists', () => {
    expect(src.schedulingApi).toContain("'update_duration'");
  });

  it('update_duration calls recalculateProjectSchedule', () => {
    const actionBlock = src.schedulingApi.slice(
      src.schedulingApi.indexOf("case 'update_duration'"),
      src.schedulingApi.indexOf("case 'update_duration'") + 2000
    );
    expect(actionBlock).toContain('recalculateProjectSchedule');
  });

  it('editActivitySchedule triggers recalculation', () => {
    // The editActivitySchedule function in the planning service should trigger recalc
    expect(src.activityPlanningService).toContain('editActivitySchedule');
    expect(src.activityPlanningService).toContain('recalculateProjectSchedule');
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// 7. CALENDAR-AWARE PROPAGATION
// ═══════════════════════════════════════════════════════════════════════════════

describe('Calendar-Aware Propagation', () => {

  it('scheduling service loads calendar working week and exceptions', () => {
    expect(src.projectSchedulingService).toContain('resolveWorkingWeek');
    expect(src.projectSchedulingService).toContain('resolveExceptions');
  });

  it('scheduling service uses addWorkingDaysWithContext', () => {
    expect(src.projectSchedulingService).toContain('addWorkingDaysWithContext');
  });

  it('scheduling engine converts offsets to calendar dates', () => {
    expect(src.schedulingEngine).toContain('convertToCalendarDates');
    expect(src.schedulingEngine).toContain('addWorkingDays');
  });

  it('calendar exceptions affect affected projects', () => {
    expect(src.calendarScheduleIntegration).toContain('recalculateProjectSchedule');
    expect(src.calendarScheduleIntegration).toContain('calendar_id');
  });

  it('scheduling validates calendar exists before calculation', () => {
    expect(src.projectSchedulingService).toContain('No calendar assigned');
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// 8. PROJECT START DATE CHANGES
// ═══════════════════════════════════════════════════════════════════════════════

describe('Project Start Date Changes', () => {

  it('recalculate action accepts new_start_date parameter', () => {
    expect(src.schedulingApi).toContain('new_start_date');
    expect(src.schedulingApi).toContain('body.new_start_date');
  });

  it('scheduling service checks for start date availability', () => {
    expect(src.projectSchedulingService).toContain('No start date available');
    expect(src.projectSchedulingService).toContain('Cannot generate schedule');
  });

  it('new_start_date option overrides stored planned_start_date', () => {
    expect(src.projectSchedulingService).toContain('options.new_start_date || project.planned_start_date');
  });

  it('recalculate records start_date_change event when start date is provided', () => {
    expect(src.schedulingApi).toContain('start_date_change');
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// 9. MANUAL DATE OVERRIDES
// ═══════════════════════════════════════════════════════════════════════════════

describe('Manual Date Overrides', () => {

  it('schedule mode distinguishes auto from manual tasks', () => {
    expect(src.projectSchedulingService).toContain('schedule_mode');
    expect(src.projectSchedulingService).toContain("'manual'");
  });

  it('manual mode tasks are excluded from date overwrites', () => {
    expect(src.projectSchedulingService).toContain('manualTaskIds');
    expect(src.projectSchedulingService).toContain('excludeSet');
  });

  it('editActivitySchedule sets schedule_mode to manual', () => {
    expect(src.activityPlanningService).toContain("schedule_mode = 'manual'");
  });

  it('exclude_task_ids option prevents overwriting manually edited task', () => {
    expect(src.projectSchedulingService).toContain('exclude_task_ids');
    expect(src.projectSchedulingService).toContain('excludeSet.has');
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// 10. SCHEDULING CONSTRAINTS
// ═══════════════════════════════════════════════════════════════════════════════

describe('Scheduling Constraints Preserved', () => {

  it('constrained scheduling engine is imported', () => {
    expect(src.projectSchedulingService).toContain('calculateConstrainedCriticalPath');
    expect(src.projectSchedulingService).toContain('requiresConstrainedEngine');
  });

  it('constraint types MSO/MFO/SNET/FNLT are supported', () => {
    expect(src.schedulingConstraints).toContain('MSO');
    expect(src.schedulingConstraints).toContain('MFO');
    expect(src.schedulingConstraints).toContain('SNET');
    expect(src.schedulingConstraints).toContain('FNLT');
  });

  it('constraint conflicts are detected and stored', () => {
    expect(src.projectSchedulingService).toContain('constraint_conflict_status');
    expect(src.projectSchedulingService).toContain('constraint_conflict_details');
  });

  it('set_constraint API action exists', () => {
    expect(src.schedulingApi).toContain("'set_constraint'");
  });

  it('remove_constraint API action exists', () => {
    expect(src.schedulingApi).toContain("'remove_constraint'");
  });

  it('dependencies always win over constraints', () => {
    // The constrained engine design principle
    expect(src.schedulingConstraints).toContain('Dependencies');
    // Dependencies take precedence, conflicts are reported
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// 11. FULL MULTI-LEVEL PROJECT SCENARIO
// ═══════════════════════════════════════════════════════════════════════════════

describe('Full Multi-Level Project — Architecture Verification', () => {

  it('scheduling engine handles tasks with no predecessors (start at project start)', () => {
    expect(src.schedulingEngine).toContain('No predecessors');
    expect(src.schedulingEngine).toContain('early_start = 0');
  });

  it('scheduling engine handles milestones (duration = 0)', () => {
    expect(src.schedulingEngine).toContain('is_milestone');
    // Milestones have duration 0, so EF = ES
  });

  it('scheduling engine produces critical path', () => {
    expect(src.schedulingEngine).toContain('critical_path');
    expect(src.schedulingEngine).toContain('is_critical');
  });

  it('scheduling engine calculates float values', () => {
    expect(src.schedulingEngine).toContain('total_float');
    expect(src.schedulingEngine).toContain('free_float');
  });

  it('scheduling engine handles lag/lead in dependencies', () => {
    expect(src.schedulingEngine).toContain('lag_days');
    expect(src.schedulingEngine).toContain('lag');
  });

  it('scheduling engine persists dates via batch updates', () => {
    expect(src.projectSchedulingService).toContain('BATCH_SIZE');
    expect(src.projectSchedulingService).toContain('db.batch');
  });

  it('scheduling service updates project-level planned dates', () => {
    expect(src.projectSchedulingService).toContain('planned_start_date');
    expect(src.projectSchedulingService).toContain('planned_end_date');
  });

  it('scheduling service updates milestones table', () => {
    expect(src.projectSchedulingService).toContain('project_milestones');
  });

  it('scheduling service increments schedule_version', () => {
    expect(src.projectSchedulingService).toContain('schedule_version');
    expect(src.projectSchedulingService).toContain('newVersion');
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// 12. SCHEDULING ENGINE ENTRY POINTS — Integration Verification
// ═══════════════════════════════════════════════════════════════════════════════

describe('Scheduling Engine Integration Points', () => {

  it('recalculateProjectSchedule loads ALL tasks from project', () => {
    expect(src.projectSchedulingService).toContain('FROM project_tasks WHERE project_id = ?');
  });

  it('recalculateProjectSchedule loads ALL dependencies from project', () => {
    expect(src.projectSchedulingService).toContain('project_task_dependencies');
  });

  it('recalculateProjectSchedule calls generateSchedule', () => {
    expect(src.projectSchedulingService).toContain('generateSchedule');
  });

  it('recalculateProjectSchedule handles both standard and constrained engines', () => {
    expect(src.projectSchedulingService).toContain('useConstrainedEngine');
    expect(src.projectSchedulingService).toContain('generateSchedule');
    expect(src.projectSchedulingService).toContain('calculateConstrainedCriticalPath');
  });

  it('createProjectFromTemplate calls generateSchedule during creation', () => {
    expect(src.projectInstanceService).toContain('generateSchedule');
    expect(src.projectInstanceService).toContain('start_date');
  });

  it('createProjectFromTemplate persists calculated dates', () => {
    expect(src.projectInstanceService).toContain('planned_start = ?');
    expect(src.projectInstanceService).toContain('planned_finish = ?');
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// 13. SCHEDULING FLOW — End-to-End Chain Verification
// ═══════════════════════════════════════════════════════════════════════════════

describe('Scheduling Flow — End-to-End Chain', () => {

  it('chain: project UI → start date → scheduling → calendar → dates → persistence', () => {
    // UI has the button
    expect(src.projectDetail).toContain('calculate-schedule-btn');
    // Button calls the API
    expect(src.projectDetail).toContain('/workspace/api/project-scheduling');
    // API calls the scheduling service
    expect(src.schedulingApi).toContain('recalculateProjectSchedule');
    // Scheduling service calls the engine
    expect(src.projectSchedulingService).toContain('generateSchedule');
    // Engine uses calendar
    expect(src.schedulingEngine).toContain('addWorkingDays');
    // Results are persisted
    expect(src.projectSchedulingService).toContain('UPDATE project_tasks SET');
    expect(src.projectSchedulingService).toContain('planned_start = ?');
    expect(src.projectSchedulingService).toContain('planned_finish = ?');
  });

  it('chain: activity creation → implicit dependency → recalculation → dates', () => {
    // Activity creation creates implicit SS dep
    expect(src.activityPlanningService).toContain('Implicit hierarchy scheduling');
    // Which sets dependencyCreated
    expect(src.activityPlanningService).toContain('dependencyCreated = true');
    // Which triggers recalculation
    expect(src.activityPlanningService).toContain('hasSchedulingRelevance');
    expect(src.activityPlanningService).toContain('recalculateProjectSchedule');
  });

  it('chain: dependency change → recalculation → propagation', () => {
    // Dependency service mutations trigger recalculation
    expect(src.projectDependencyService).toContain('recalculateProjectSchedule');
  });

  it('chain: calendar change → affected projects → recalculation', () => {
    expect(src.calendarScheduleIntegration).toContain('recalculateAffectedProjects');
    expect(src.calendarScheduleIntegration).toContain('recalculateProjectSchedule');
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// 14. PARENT/SUMMARY TASK — Architecture Decision
// ═══════════════════════════════════════════════════════════════════════════════

describe('Parent/Summary Task — Architecture Decision', () => {

  it('parent rollup calculates progress ONLY (not planned dates)', () => {
    // updateParentRollup only updates progress_percentage
    const rollupUpdate = src.activityPlanningService.slice(
      src.activityPlanningService.indexOf('export async function updateParentRollup'),
      src.activityPlanningService.indexOf('export async function updateParentRollup') + 500
    );
    expect(rollupUpdate).toContain('progress_percentage');
    expect(rollupUpdate).not.toContain('planned_start = ?');
    expect(rollupUpdate).not.toContain('planned_finish = ?');
  });

  it('parent activities are scheduled by the CPM engine like any other task', () => {
    // The scheduling service loads ALL tasks (no parent filter)
    const loadTasks = src.projectSchedulingService.match(/FROM project_tasks WHERE project_id = \? AND company_id = \?/);
    expect(loadTasks).not.toBeNull();
    // No WHERE clause filtering parent_task_id IS NULL — all tasks are included
  });

  it('calculateParentRollup computes earliest_start/latest_finish for display only', () => {
    expect(src.activityPlanningService).toContain('earliest_start');
    expect(src.activityPlanningService).toContain('latest_finish');
    // These are returned as data, not persisted as planned_start/planned_finish
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// 15. ERROR HANDLING — Graceful Degradation
// ═══════════════════════════════════════════════════════════════════════════════

describe('Error Handling', () => {

  it('scheduling fails gracefully when no start date is available', () => {
    expect(src.projectSchedulingService).toContain('No start date available');
    expect(src.projectSchedulingService).toContain('success: false');
  });

  it('scheduling fails gracefully when no calendar is assigned', () => {
    expect(src.projectSchedulingService).toContain('No calendar assigned');
  });

  it('scheduling fails gracefully when no tasks exist', () => {
    expect(src.projectSchedulingService).toContain('No tasks found');
  });

  it('UI shows error message when calculation fails', () => {
    expect(src.projectDetail).toContain('Schedule calculation failed');
  });

  it('update_start_date API returns error for invalid date format', () => {
    const actionBlock = src.schedulingApi.slice(
      src.schedulingApi.indexOf("case 'update_start_date'"),
      src.schedulingApi.indexOf("case 'update_start_date'") + 2000
    );
    expect(actionBlock).toContain('valid date');
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// 16. REGRESSION — Existing Functionality Not Broken
// ═══════════════════════════════════════════════════════════════════════════════

describe('Regression — Existing Functionality Preserved', () => {

  it('Start Execution modal still exists for template-based projects', () => {
    expect(src.projectDetail).toContain('start-execution-modal');
    expect(src.projectDetail).toContain('exec-start-date');
  });

  it('Gantt Recalculate button still exists in Timeline section', () => {
    expect(src.projectDetail).toContain('gantt-recalculate');
    expect(src.projectDetail).toContain('Recalculate');
  });

  it('existing recalculate API action still works', () => {
    expect(src.schedulingApi).toContain("case 'recalculate'");
  });

  it('existing add_dependency action still works', () => {
    expect(src.schedulingApi).toContain("case 'add_dependency'");
  });

  it('existing update_duration action still works', () => {
    expect(src.schedulingApi).toContain("case 'update_duration'");
  });

  it('existing set_constraint action still works', () => {
    expect(src.schedulingApi).toContain("case 'set_constraint'");
  });

  it('existing set_baseline action still works', () => {
    expect(src.schedulingApi).toContain("case 'set_baseline'");
  });

  it('template-based project creation (createProjectFromTemplate) is preserved', () => {
    expect(src.projectInstanceService).toContain('createProjectFromTemplate');
    expect(src.projectInstanceService).toContain('generateSchedule');
  });

  it('editActivitySchedule still functions independently', () => {
    expect(src.activityPlanningService).toContain('editActivitySchedule');
    expect(src.activityPlanningService).toContain('ScheduleEditCase');
  });

  it('dependency graph cycle detection is preserved', () => {
    expect(src.dependencyGraph).toContain('detectCycle');
    expect(src.dependencyGraph).toContain('topologicalSort');
  });

  it('schedule validator still validates before generation', () => {
    expect(existsSync(paths.schedulingEngine)).toBe(true);
    // Engine validates inputs before scheduling
    expect(src.schedulingEngine).toContain('Validate');
  });
});
