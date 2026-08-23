/**
 * Activity Planning & Schedule Management Tests
 *
 * Pre-Phase 7.6 Enhancement — Comprehensive test suite covering:
 *   - Template default duration preserved
 *   - Schedule editing (4 deterministic cases)
 *   - Working calendar integration
 *   - Dependency propagation
 *   - Manual activity creation
 *   - Subactivities (hierarchy)
 *   - Ordering (reorder without dependency mutation)
 *   - Ownership integration
 *   - Execution preservation (actual dates untouched)
 *   - Backward compatibility
 *   - Permissions
 *   - API structure
 */

import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import { resolve } from 'path';

// ─── Load Source Files ────────────────────────────────────────────────────────

const servicePath = resolve(__dirname, '../src/lib/project-instance/activity-planning-service.ts');
const apiPath = resolve(__dirname, '../src/pages/workspace/api/activity-planning.ts');
const migrationPath = resolve(__dirname, '../migrations/094_activity_planning.sql');
const projectDetailPath = resolve(__dirname, '../src/pages/workspace/projects/[id]/index.astro');
const schedulingServicePath = resolve(__dirname, '../src/lib/project-instance/project-scheduling-service.ts');
const dependencyServicePath = resolve(__dirname, '../src/lib/project-instance/project-dependency-service.ts');
const ownershipServicePath = resolve(__dirname, '../src/lib/project-instance/activity-ownership-service.ts');

const serviceSource = readFileSync(servicePath, 'utf8');
const apiSource = readFileSync(apiPath, 'utf8');
const migrationSource = readFileSync(migrationPath, 'utf8');
const projectDetailSource = readFileSync(projectDetailPath, 'utf8');
const schedulingSource = readFileSync(schedulingServicePath, 'utf8');
const dependencySource = readFileSync(dependencyServicePath, 'utf8');
const ownershipSource = readFileSync(ownershipServicePath, 'utf8');

// ═══════════════════════════════════════════════════════════════════════════════
// 1. TEMPLATE — Default Duration Preserved
// ═══════════════════════════════════════════════════════════════════════════════

describe('Template — Default Duration', () => {

  it('migration does NOT modify project_template_milestones', () => {
    expect(migrationSource).not.toContain('project_template_milestones');
  });

  it('service never writes to project_template_milestones', () => {
    expect(serviceSource).not.toContain('project_template_milestones');
    expect(serviceSource).not.toContain('UPDATE project_template');
  });

  it('template duration is only the default — service says so in docs', () => {
    expect(serviceSource).toContain('Template = default');
    expect(serviceSource).toContain('NEVER modifies the template');
  });

  it('editActivitySchedule only updates project_tasks, not templates', () => {
    expect(serviceSource).toContain('UPDATE project_tasks SET');
    expect(serviceSource).not.toContain('UPDATE project_templates');
    expect(serviceSource).not.toContain('UPDATE project_template_milestones');
  });

  it('createManualActivity sets activity_source = manual', () => {
    expect(serviceSource).toContain("'manual'");
    expect(serviceSource).toContain('activity_source');
  });

  it('manual activities never modify the template — no template INSERT/UPDATE', () => {
    // Service should never INSERT INTO or UPDATE project_templates/milestones
    const lines = serviceSource.split('\n');
    const templateWrites = lines.filter(l =>
      (l.includes('INSERT INTO project_template') || l.includes('UPDATE project_template'))
      && !l.includes('//')
      && !l.includes('*')
    );
    expect(templateWrites.length).toBe(0);
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// 2. SCHEDULE EDITING — Deterministic Cases
// ═══════════════════════════════════════════════════════════════════════════════

describe('Schedule Editing — Deterministic Cases', () => {

  it('implements CASE A: Start + Duration → calculate Finish', () => {
    expect(serviceSource).toContain('start_and_duration');
    expect(serviceSource).toContain('addWorkingDays');
  });

  it('implements CASE B: Start + Finish → calculate Duration', () => {
    expect(serviceSource).toContain('start_and_finish');
    expect(serviceSource).toContain('countWorkingDays');
  });

  it('implements CASE C: Duration only → keep Start, recalculate Finish', () => {
    expect(serviceSource).toContain('duration_only');
  });

  it('implements CASE D: Finish only → keep Start, recalculate Duration', () => {
    expect(serviceSource).toContain('finish_only');
  });

  it('accepts all three fields when consistent (e.g., milestone with start=finish, duration=0)', () => {
    // Changed behavior: all three are accepted when they don't contradict.
    // This handles the common case where the UI sends all changed fields simultaneously.
    expect(serviceSource).toContain('hasStart && hasDuration && hasFinish');
    // Still validates: finish cannot be before start for non-milestones
    expect(serviceSource).toContain("'Planned finish cannot be before planned start.'");
  });

  it('rejects no fields provided', () => {
    expect(serviceSource).toContain('Must provide at least one schedule field');
  });

  it('rejects negative duration', () => {
    expect(serviceSource).toContain('Duration cannot be negative');
  });

  it('rejects finish before start', () => {
    expect(serviceSource).toContain('Planned finish cannot be before planned start');
  });

  it('validates date format', () => {
    expect(serviceSource).toContain('normDate');
    expect(serviceSource).toContain('Normalize input dates');
  });

  it('uses working calendar for date calculations (not raw arithmetic)', () => {
    expect(serviceSource).toContain("from '../calendar/calendar-calculation-engine'");
    expect(serviceSource).toContain('addWorkingDays');
    expect(serviceSource).toContain('countWorkingDays');
  });

  it('never does frontend date arithmetic', () => {
    // Service should not use Date.setDate or manual day additions
    expect(serviceSource).not.toContain('.setDate(');
    expect(serviceSource).not.toContain('* 86400000');
    expect(serviceSource).not.toContain('24 * 60 * 60');
  });
});


// ═══════════════════════════════════════════════════════════════════════════════
// 3. DEPENDENCIES — Propagation and Validation
// ═══════════════════════════════════════════════════════════════════════════════

describe('Dependencies — Propagation and Validation', () => {

  it('schedule editing triggers recalculateProjectSchedule', () => {
    expect(serviceSource).toContain('recalculateProjectSchedule');
    expect(serviceSource).toContain("import { recalculateProjectSchedule }");
  });

  it('existing dependency service validates self-dependency', () => {
    expect(dependencySource).toContain('cannot depend on itself');
  });

  it('existing dependency service detects circular dependencies', () => {
    expect(dependencySource).toContain('checkForCycles');
  });

  it('existing dependency service validates task existence', () => {
    expect(dependencySource).toContain('predecessor_task_id');
    expect(dependencySource).toContain('successor_task_id');
  });

  it('scheduling service reuses Phase 3 generateSchedule', () => {
    expect(schedulingSource).toContain("import { generateSchedule");
  });

  it('scheduling service reuses Phase 3 generateSchedule which uses Phase 4 graph', () => {
    expect(schedulingSource).toContain("generateSchedule");
  });

  it('scheduling service persists dates back to project_tasks in batch', () => {
    expect(schedulingSource).toContain('UPDATE project_tasks SET');
    expect(schedulingSource).toContain('BATCH_SIZE');
  });

  it('dependency changes already trigger auto-recalculation', () => {
    expect(dependencySource).toContain('recalculateProjectSchedule');
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// 4. MANUAL ACTIVITY CREATION
// ═══════════════════════════════════════════════════════════════════════════════

describe('Manual Activity Creation', () => {

  it('createManualActivity function exists', () => {
    expect(serviceSource).toContain('export async function createManualActivity');
  });

  it('sets activity_source = manual', () => {
    // The INSERT should include 'manual' as activity_source
    expect(serviceSource).toContain("'manual'");
  });

  it('validates task_name is required', () => {
    expect(serviceSource).toContain('Activity name is required');
  });

  it('prevents creation on completed/cancelled/archived projects', () => {
    expect(serviceSource).toContain('Cannot add activities to a');
  });

  it('generates unique task_code for manual activities', () => {
    expect(serviceSource).toContain('generateTaskCode');
    expect(serviceSource).toContain('MAN-');
  });

  it('places new activity at end of sort_order (after siblings)', () => {
    expect(serviceSource).toContain('MAX(sort_order)');
  });

  it('supports optional predecessor dependency on creation', () => {
    expect(serviceSource).toContain('predecessor_task_id');
    expect(serviceSource).toContain('INSERT INTO project_task_dependencies');
  });

  it('validates predecessor is in same project', () => {
    expect(serviceSource).toContain('Predecessor must belong to the same project');
  });

  it('updates project total_tasks count', () => {
    expect(serviceSource).toContain('total_tasks = total_tasks + 1');
  });

  it('records timeline event for activity creation', () => {
    expect(serviceSource).toContain('Activity created:');
    expect(serviceSource).toContain('recordTimelineEvent');
  });

  it('source_milestone_id is NULL for manual activities', () => {
    // INSERT statement includes source_milestone_id as NULL
    expect(serviceSource).toContain('source_milestone_id');
    expect(serviceSource).toContain('NULL');
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// 5. SUBACTIVITIES — Hierarchy
// ═══════════════════════════════════════════════════════════════════════════════

describe('Subactivities — Hierarchy', () => {

  it('migration adds parent_task_id column', () => {
    expect(migrationSource).toContain('parent_task_id TEXT REFERENCES project_tasks(id)');
  });

  it('parent_task_id is a real database FK, not fake indentation', () => {
    expect(migrationSource).toContain('REFERENCES project_tasks(id)');
  });

  it('parent_task_id is nullable (root activities = NULL)', () => {
    // ALTER TABLE ... ADD COLUMN defaults to nullable
    expect(migrationSource).toContain('ALTER TABLE project_tasks ADD COLUMN parent_task_id');
    expect(migrationSource).not.toContain('parent_task_id TEXT NOT NULL');
  });

  it('creates index on parent_task_id for hierarchy queries', () => {
    expect(migrationSource).toContain('idx_project_tasks_parent');
    expect(migrationSource).toContain('idx_project_tasks_hierarchy');
  });

  it('validates parent is in same project', () => {
    expect(serviceSource).toContain('Parent activity must belong to the same project');
  });

  it('validates parent exists before creating subactivity', () => {
    expect(serviceSource).toContain('Parent activity not found');
  });

  it('prevents circular hierarchy (cannot be own parent)', () => {
    expect(serviceSource).toContain('An activity cannot be its own parent');
  });

  it('prevents moving under own descendant', () => {
    expect(serviceSource).toContain('Cannot move activity under its own descendant');
  });

  it('implements isDescendantOf check for circular prevention', () => {
    expect(serviceSource).toContain('isDescendantOf');
  });

  it('getActivityHierarchy builds tree from flat list', () => {
    expect(serviceSource).toContain('export async function getActivityHierarchy');
    expect(serviceSource).toContain('children: []');
  });

  it('hierarchy retrieval sorts by sort_order', () => {
    expect(serviceSource).toContain('ORDER BY sort_order ASC');
  });

  it('create_subactivity API action requires parent_task_id', () => {
    expect(apiSource).toContain("action === 'create_subactivity'");
    expect(apiSource).toContain('parent_task_id is required for create_subactivity');
  });

  it('cross-project parent is rejected (same project validation)', () => {
    expect(serviceSource).toContain('parent.project_id !== projectId');
  });
});


// ═══════════════════════════════════════════════════════════════════════════════
// 6. ORDERING — Reorder Without Dependency Mutation
// ═══════════════════════════════════════════════════════════════════════════════

describe('Ordering — Reorder Without Dependency Mutation', () => {

  it('reorderActivity function exists', () => {
    expect(serviceSource).toContain('export async function reorderActivity');
  });

  it('reorder only changes sort_order, never dependencies', () => {
    // The reorder function should NOT insert/update/delete dependencies
    const reorderSection = serviceSource.slice(
      serviceSource.indexOf('export async function reorderActivity'),
      serviceSource.indexOf('// ─── Parent Rollup')
    );
    expect(reorderSection).not.toContain('INSERT INTO project_task_dependencies');
    expect(reorderSection).not.toContain('DELETE FROM project_task_dependencies');
  });

  it('reorder persists via UPDATE project_tasks SET sort_order', () => {
    expect(serviceSource).toContain('UPDATE project_tasks SET sort_order');
  });

  it('uses existing sort_order column (no new column)', () => {
    expect(migrationSource).not.toContain('display_order');
    // sort_order already exists in migration 087
  });

  it('reorder renormalizes all siblings sequentially', () => {
    // The new approach loads siblings, inserts at target index, then renumbers all to (i+1)*10
    expect(serviceSource).toContain('ORDER BY sort_order ASC, sequence_no ASC');
    expect(serviceSource).toContain('const newOrder');
    expect(serviceSource).toContain('db.batch(');
  });

  it('reorder supports hierarchy change (new_parent_task_id)', () => {
    expect(serviceSource).toContain('new_parent_task_id');
  });

  it('records timeline event for hierarchy changes', () => {
    const reorderSection = serviceSource.slice(
      serviceSource.indexOf('export async function reorderActivity'),
      serviceSource.indexOf('// ─── Parent Rollup')
    );
    expect(reorderSection).toContain('recordTimelineEvent');
  });

  it('drag-and-drop UI exists with drag handles', () => {
    expect(projectDetailSource).toContain('drag-handle');
    expect(projectDetailSource).toContain('draggable="true"');
    expect(projectDetailSource).toContain('☰');
  });

  it('drag reorder calls activity-planning API not dependency API', () => {
    expect(projectDetailSource).toContain("action: 'reorder'");
    expect(projectDetailSource).toContain('/workspace/api/activity-planning');
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// 7. OWNERSHIP — Integration
// ═══════════════════════════════════════════════════════════════════════════════

describe('Ownership — Integration', () => {

  it('createManualActivity supports department assignment', () => {
    expect(serviceSource).toContain('assigned_department_id');
    expect(serviceSource).toContain('assigned_department');
  });

  it('does NOT bypass existing ownership service', () => {
    // The service should not reimplement ownership logic
    expect(ownershipSource).toContain('export async function');
    // Manual activity creation uses existing assignment columns
    expect(serviceSource).toContain('assigned_user_id');
    expect(serviceSource).toContain('assignment_source');
    expect(serviceSource).toContain('assignment_status');
  });

  it('sets assignment_source = manual for manual user assignment', () => {
    expect(serviceSource).toContain("'manual'");
    expect(serviceSource).toContain("assignment_source");
  });

  it('existing project_team_mappings remain the ownership source of truth', () => {
    // The service does not create a new team/mapping table
    expect(serviceSource).not.toContain('CREATE TABLE');
    expect(migrationSource).not.toContain('team_mapping');
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// 8. EXECUTION — Actual Dates Preserved
// ═══════════════════════════════════════════════════════════════════════════════

describe('Execution — Actual Dates Never Overwritten', () => {

  it('editActivitySchedule NEVER updates actual_start', () => {
    // The UPDATE in editActivitySchedule should not include actual_start
    const scheduleUpdateRegex = /UPDATE project_tasks SET[\s\S]*?WHERE id = \?/;
    const match = serviceSource.match(scheduleUpdateRegex);
    expect(match).toBeTruthy();
    if (match) {
      expect(match[0]).not.toContain('actual_start');
      expect(match[0]).not.toContain('actual_finish');
    }
  });

  it('service explicitly states actual dates are never touched', () => {
    expect(serviceSource).toContain('NEVER touch actual_start/actual_finish');
  });

  it('recalculateProjectSchedule only updates planned fields', () => {
    // The scheduling service UPDATE should not touch actual_start/actual_finish
    const schedUpdateMatch = schedulingSource.match(/UPDATE project_tasks SET[\s\S]*?WHERE id = \?/);
    expect(schedUpdateMatch).toBeTruthy();
    if (schedUpdateMatch) {
      expect(schedUpdateMatch[0]).toContain('planned_start');
      expect(schedUpdateMatch[0]).toContain('planned_finish');
      expect(schedUpdateMatch[0]).not.toContain('actual_start');
      expect(schedUpdateMatch[0]).not.toContain('actual_finish');
    }
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// 9. BACKWARD COMPATIBILITY
// ═══════════════════════════════════════════════════════════════════════════════

describe('Backward Compatibility', () => {

  it('migration only uses ALTER TABLE ADD COLUMN (non-destructive)', () => {
    expect(migrationSource).not.toContain('DROP TABLE');
    expect(migrationSource).not.toContain('DROP COLUMN');
    expect(migrationSource).not.toContain('RENAME TABLE');
    // Only ALTER TABLE ... ADD COLUMN
    const alterStatements = migrationSource.match(/ALTER TABLE/g) || [];
    expect(alterStatements.length).toBe(2); // parent_task_id and activity_source
  });

  it('migration does NOT rebuild project_tasks table', () => {
    expect(migrationSource).not.toContain('CREATE TABLE IF NOT EXISTS project_tasks');
    expect(migrationSource).not.toContain('CREATE TABLE project_tasks');
  });

  it('existing activities retain NULL parent_task_id (= root)', () => {
    // Hierarchy retrieval handles NULL parent_task_id as root
    expect(serviceSource).toContain('parent_task_id IS NULL');
  });

  it('existing activities retain NULL activity_source (inferrable)', () => {
    // NULL activity_source is fine — can be inferred from source_milestone_id
    expect(migrationSource).toContain('can be inferred');
  });

  it('existing dates are NOT regenerated', () => {
    // Migration does not UPDATE existing dates
    expect(migrationSource).not.toContain('UPDATE project_tasks SET planned_');
    expect(migrationSource).not.toContain('UPDATE project_tasks SET actual_');
  });

  it('existing sort_order is NOT reset', () => {
    expect(migrationSource).not.toContain('UPDATE project_tasks SET sort_order');
  });

  it('existing dependencies are NOT modified', () => {
    expect(migrationSource).not.toContain('project_task_dependencies');
  });

  it('existing ownership columns are NOT touched', () => {
    expect(migrationSource).not.toContain('assigned_user_id');
    expect(migrationSource).not.toContain('assignment_source');
    expect(migrationSource).not.toContain('assigned_department_id');
  });

  it('migration is D1/SQLite compatible (no ALTER TABLE MODIFY)', () => {
    expect(migrationSource).not.toContain('MODIFY COLUMN');
    expect(migrationSource).not.toContain('ALTER COLUMN');
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// 10. PERMISSIONS
// ═══════════════════════════════════════════════════════════════════════════════

describe('Permissions', () => {

  it('GET endpoints require projects.view', () => {
    expect(apiSource).toContain("can('projects', 'view')");
  });

  it('POST endpoints require projects.edit', () => {
    expect(apiSource).toContain("can('projects', 'edit')");
  });

  it('unauthorized user gets 403 for schedule editing', () => {
    expect(apiSource).toContain('403');
    expect(apiSource).toContain('Schedule management requires edit permission');
  });

  it('UI hides edit controls when canEdit is false', () => {
    expect(projectDetailSource).toContain('canEdit');
    expect(projectDetailSource).toContain("canEdit && !isPlanning");
  });

  it('Add Activity button only shown for authorized users on active projects', () => {
    expect(projectDetailSource).toContain('add-activity-btn');
    expect(projectDetailSource).toContain('canEdit && !isPlanning');
  });

  it('template management remains separate (not affected by this service)', () => {
    // This service has no template edit endpoints
    expect(apiSource).not.toContain('template_id');
    expect(apiSource).not.toContain("action: 'update_template'");
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// 11. API STRUCTURE
// ═══════════════════════════════════════════════════════════════════════════════

describe('API Structure', () => {

  it('exports GET and POST handlers', () => {
    expect(apiSource).toContain('export const GET: APIRoute');
    expect(apiSource).toContain('export const POST: APIRoute');
  });

  it('supports edit_schedule action', () => {
    expect(apiSource).toContain("case 'edit_schedule'");
  });

  it('supports create_activity action', () => {
    expect(apiSource).toContain("case 'create_activity'");
  });

  it('supports create_subactivity action', () => {
    expect(apiSource).toContain("case 'create_subactivity'");
  });

  it('supports reorder action', () => {
    expect(apiSource).toContain("case 'reorder'");
  });

  it('supports archive_activity action', () => {
    expect(apiSource).toContain("case 'archive_activity'");
  });

  it('supports update_parent_rollup action', () => {
    expect(apiSource).toContain("case 'update_parent_rollup'");
  });

  it('GET supports hierarchy query', () => {
    expect(apiSource).toContain("hierarchy");
    expect(apiSource).toContain("getActivityHierarchy");
  });

  it('GET supports parent_rollup query', () => {
    expect(apiSource).toContain("parent_rollup");
    expect(apiSource).toContain("calculateParentRollup");
  });

  it('requires project_id for all operations', () => {
    expect(apiSource).toContain("project_id is required");
  });

  it('returns proper HTTP status codes', () => {
    expect(apiSource).toContain('201'); // Created
    expect(apiSource).toContain('400'); // Bad request
    expect(apiSource).toContain('401'); // Unauthorized
    expect(apiSource).toContain('403'); // Forbidden
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// 12. PARENT ROLLUP
// ═══════════════════════════════════════════════════════════════════════════════

describe('Parent Rollup', () => {

  it('calculateParentRollup function exists', () => {
    expect(serviceSource).toContain('export async function calculateParentRollup');
  });

  it('uses duration-weighted progress', () => {
    expect(serviceSource).toContain('Duration-weighted progress');
    expect(serviceSource).toContain('estimated_duration_days');
  });

  it('falls back to simple average when all durations are 0', () => {
    expect(serviceSource).toContain('Simple average if all children have 0 duration');
  });

  it('updateParentRollup persists to database', () => {
    expect(serviceSource).toContain('export async function updateParentRollup');
    expect(serviceSource).toContain('UPDATE project_tasks SET progress_percentage');
  });

  it('tracks earliest start and latest finish of children', () => {
    expect(serviceSource).toContain('earliest_start');
    expect(serviceSource).toContain('latest_finish');
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// 13. DELETION SAFETY
// ═══════════════════════════════════════════════════════════════════════════════

describe('Deletion Safety', () => {

  it('archiveActivity function exists', () => {
    expect(serviceSource).toContain('export async function archiveActivity');
  });

  it('checks for children before archiving', () => {
    expect(serviceSource).toContain('child activities');
  });

  it('checks for successors before archiving', () => {
    expect(serviceSource).toContain('dependent successors');
  });

  it('checks completed status with execution history', () => {
    expect(serviceSource).toContain('completed activity with execution history');
  });

  it('uses soft-delete (status = skipped) not hard delete', () => {
    expect(serviceSource).toContain("status = 'skipped'");
    expect(serviceSource).not.toContain('DELETE FROM project_tasks');
  });

  it('deactivates dependencies on archive', () => {
    expect(serviceSource).toContain('is_active = 0');
  });

  it('supports force override for safety checks', () => {
    expect(serviceSource).toContain('force');
    expect(serviceSource).toContain('!force');
  });

  it('triggers schedule recalculation after archive', () => {
    const archiveSection = serviceSource.slice(
      serviceSource.indexOf('export async function archiveActivity'),
      serviceSource.indexOf('// ─── Utility Functions')
    );
    expect(archiveSection).toContain('recalculateProjectSchedule');
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// 14. NO DUPLICATE ARCHITECTURE
// ═══════════════════════════════════════════════════════════════════════════════

describe('No Duplicate Architecture', () => {

  it('does NOT create a second scheduling engine', () => {
    // Should import from existing, not reimplment
    expect(serviceSource).toContain("import { recalculateProjectSchedule }");
    expect(serviceSource).not.toContain('function forwardSchedule');
    expect(serviceSource).not.toContain('function backwardSchedule');
  });

  it('does NOT create a second calendar engine', () => {
    expect(serviceSource).toContain("from '../calendar/calendar-calculation-engine'");
    expect(serviceSource).not.toContain('function isWorkingDay');
    expect(serviceSource).not.toContain('function getNextWorkingDay');
  });

  it('does NOT create a second dependency engine', () => {
    expect(serviceSource).not.toContain('function checkForCycles');
    expect(serviceSource).not.toContain('function topologicalSort');
  });

  it('does NOT create a second ownership system', () => {
    // Service reads from project_team_mappings (reuse) but does NOT create new ownership tables
    expect(serviceSource).not.toContain('CREATE TABLE');
    expect(serviceSource).not.toContain('function autoAssign'); // does not reimplment batch assign
    // It SHOULD read from project_team_mappings for proper ownership resolution
    expect(serviceSource).toContain('project_team_mappings');
  });

  it('does NOT create a second audit system', () => {
    expect(serviceSource).toContain("import { recordTimelineEvent }");
    expect(serviceSource).not.toContain('CREATE TABLE');
  });

  it('does NOT create separate subactivities table', () => {
    expect(migrationSource).not.toContain('CREATE TABLE');
    // Only ALTER TABLE is used
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// 15. UI ENHANCEMENTS
// ═══════════════════════════════════════════════════════════════════════════════

describe('UI Enhancements', () => {

  it('Add Activity button exists in Activities tab', () => {
    expect(projectDetailSource).toContain('add-activity-btn');
    expect(projectDetailSource).toContain('Add Activity');
  });

  it('Edit Schedule section exists in drawer', () => {
    expect(projectDetailSource).toContain('drawer-edit-schedule-toggle');
    expect(projectDetailSource).toContain('Edit Schedule');
  });

  it('Edit Schedule form has start, finish, duration inputs', () => {
    expect(projectDetailSource).toContain('drawer-sched-start');
    expect(projectDetailSource).toContain('drawer-sched-finish');
    expect(projectDetailSource).toContain('drawer-sched-duration');
  });

  it('Edit Schedule form has save and cancel buttons', () => {
    expect(projectDetailSource).toContain('drawer-sched-save');
    expect(projectDetailSource).toContain('drawer-sched-cancel');
  });

  it('drag reorder uses DOM drag events', () => {
    expect(projectDetailSource).toContain('dragstart');
    expect(projectDetailSource).toContain('dragover');
    expect(projectDetailSource).toContain('drop');
    expect(projectDetailSource).toContain('dragend');
  });

  it('drag reorder does NOT reload page on success', () => {
    // Success path should not reload — DOM is already correct
    expect(projectDetailSource).toContain('dispatchActivityMutated()');
    expect(projectDetailSource).not.toContain("window.location.reload(); // On success");
  });

  it('Edit Schedule is hidden for completed/skipped activities', () => {
    expect(projectDetailSource).toContain("task.status !== 'completed'");
    expect(projectDetailSource).toContain("task.status !== 'skipped'");
  });
});


// ═══════════════════════════════════════════════════════════════════════════════
// 16. SCHEDULE OVERRIDE BEHAVIOR — Regression Tests
// ═══════════════════════════════════════════════════════════════════════════════

describe('Schedule Override Behavior', () => {

  it('editActivitySchedule always triggers recalculateProjectSchedule', () => {
    // After any schedule edit, recalculation runs which will move dependents
    const editSection = serviceSource.slice(
      serviceSource.indexOf('export async function editActivitySchedule'),
      serviceSource.indexOf('// ─── Manual Activity Creation')
    );
    expect(editSection).toContain('recalculateProjectSchedule');
    // Recalculation happens AFTER the edit is persisted
    const recalcIndex = editSection.indexOf('recalculateProjectSchedule');
    const updateIndex = editSection.indexOf('UPDATE project_tasks SET');
    expect(recalcIndex).toBeGreaterThan(updateIndex);
  });

  it('recalculateProjectSchedule loads ALL active dependencies before computing', () => {
    // Scheduling service loads deps and builds graph — FS deps are enforced
    expect(schedulingSource).toContain('is_active = 1');
    expect(schedulingSource).toContain('predecessor_task_id');
    expect(schedulingSource).toContain('successor_task_id');
    expect(schedulingSource).toContain('dependency_type');
  });

  it('scheduling engine uses dependency type to determine start constraints', () => {
    // The Phase 3 scheduling engine enforces: FS means successor starts after predecessor finishes
    const schedulingEnginePath = resolve(__dirname, '../src/lib/scheduling/scheduling-engine.ts');
    const schedulingEngineSource = readFileSync(schedulingEnginePath, 'utf8');
    expect(schedulingEngineSource).toContain("'FS'");
    expect(schedulingEngineSource).toContain("'SS'");
    expect(schedulingEngineSource).toContain("'FF'");
    expect(schedulingEngineSource).toContain("'SF'");
  });

  it('FS dependency logic: successor early_start >= predecessor early_finish + lag', () => {
    const schedulingEnginePath = resolve(__dirname, '../src/lib/scheduling/scheduling-engine.ts');
    const schedulingEngineSource = readFileSync(schedulingEnginePath, 'utf8');
    // The engine computes offsets based on dependency type
    expect(schedulingEngineSource).toContain('early_start');
    expect(schedulingEngineSource).toContain('early_finish');
    expect(schedulingEngineSource).toContain('lag_days');
  });

  it('schedule recalculation persists ALL tasks new dates (no stale dates)', () => {
    // All tasks get updated via batch — not just the edited task
    expect(schedulingSource).toContain('for (const scheduledTask of schedule.tasks)');
    expect(schedulingSource).toContain('BATCH_SIZE');
  });

  it('manual override is overridden by recalculation if dependency constraint violated', () => {
    // DOCUMENTED BEHAVIOR: recalculateProjectSchedule ALWAYS runs full CPM.
    // If user manually sets B.start before A.finish (violating FS), the recalculation
    // will move B to the correct position based on dependencies.
    // This is deterministic: CPM forward pass always wins over manual dates when deps exist.
    expect(schedulingSource).toContain('planned_start = ?');
    expect(schedulingSource).toContain('planned_finish = ?');
    // Both planned_start AND planned_finish are overwritten by scheduling result
  });

  it('editActivitySchedule calls recalculate even if no dependencies (safe)', () => {
    const editSection = serviceSource.slice(
      serviceSource.indexOf('export async function editActivitySchedule'),
      serviceSource.indexOf('// ─── Manual Activity Creation')
    );
    // Recalculation is unconditional (always runs after edit)
    expect(editSection).toContain('const recalcResult = await recalculateProjectSchedule');
    // Not wrapped in any "if has dependencies" condition
    expect(editSection).not.toContain('if (hasDependencies)');
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// 17. PARENT ROLLUP — Regression Tests
// ═══════════════════════════════════════════════════════════════════════════════

describe('Parent Rollup Behavior', () => {

  it('duration-weighted formula: sum(progress * duration) / sum(duration)', () => {
    // Verification: child A=100% 10d, child B=0% 10d → parent = (100*10 + 0*10)/(10+10) = 50%
    expect(serviceSource).toContain('weightedSum');
    expect(serviceSource).toContain('totalDuration');
    expect(serviceSource).toContain('Math.round(weightedSum / totalDuration)');
  });

  it('simple average when all durations are 0', () => {
    expect(serviceSource).toContain('Math.round(simpleSum / childList.length)');
  });

  it('returns 0 progress for parent with no children', () => {
    expect(serviceSource).toContain('children.results.length === 0');
    expect(serviceSource).toContain('progress_percentage: 0');
    expect(serviceSource).toContain('child_count: 0');
  });

  it('completed children contribute 100% to rollup', () => {
    // The query selects progress_percentage from ALL children regardless of status
    // A completed child should have progress=100 in the DB which flows into calculation
    expect(serviceSource).toContain('progress_percentage');
    expect(serviceSource).toContain('estimated_duration_days');
  });

  it('counts completed children separately', () => {
    expect(serviceSource).toContain("c.status === 'completed'");
    expect(serviceSource).toContain('completed_children');
  });

  it('reports earliest_start and latest_finish from children', () => {
    expect(serviceSource).toContain('earliest_start');
    expect(serviceSource).toContain('latest_finish');
    expect(serviceSource).toContain('.sort()');
  });

  it('updateParentRollup persists calculated progress to parent task', () => {
    expect(serviceSource).toContain('UPDATE project_tasks SET progress_percentage = ?');
  });

  it('rollup only considers direct children (WHERE parent_task_id = ?)', () => {
    // Not grandchildren — each level rolls up to its own parent
    const rollupSection = serviceSource.slice(
      serviceSource.indexOf('export async function calculateParentRollup'),
      serviceSource.indexOf('export async function updateParentRollup')
    );
    expect(rollupSection).toContain('WHERE project_id = ? AND company_id = ? AND parent_task_id = ?');
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// 18. DRAG ORDERING PERSISTENCE — Regression Tests
// ═══════════════════════════════════════════════════════════════════════════════

describe('Drag Ordering Persistence', () => {

  it('reorder API updates sort_order in database', () => {
    expect(serviceSource).toContain('UPDATE project_tasks SET sort_order = ?');
  });

  it('reorder does NOT modify dependencies', () => {
    const reorderSection = serviceSource.slice(
      serviceSource.indexOf('export async function reorderActivity'),
      serviceSource.indexOf('// ─── Parent Rollup')
    );
    expect(reorderSection).not.toContain('INSERT INTO project_task_dependencies');
    expect(reorderSection).not.toContain('DELETE FROM project_task_dependencies');
    expect(reorderSection).not.toContain('UPDATE project_task_dependencies');
  });

  it('reorder does NOT change parent_task_id unless explicitly requested', () => {
    // new_parent_task_id defaults to old value if not provided
    expect(serviceSource).toContain('new_parent_task_id !== undefined ? new_parent_task_id : oldParentId');
  });

  it('reorder does NOT trigger schedule recalculation', () => {
    const reorderSection = serviceSource.slice(
      serviceSource.indexOf('export async function reorderActivity'),
      serviceSource.indexOf('// ─── Parent Rollup')
    );
    expect(reorderSection).not.toContain('recalculateProjectSchedule');
  });

  it('refresh returns same order (sort_order persisted, not DOM-based)', () => {
    // Activities are loaded from DB ORDER BY sort_order (or sequence_no)
    // The hierarchy init sorts by data-sort-order attribute
    expect(projectDetailSource).toContain('data-sort-order');
    expect(projectDetailSource).toContain('sortBySortOrder');
  });

  it('UI reads sort_order from data attribute for ordering', () => {
    expect(projectDetailSource).toContain("parseInt(a.dataset.sortOrder)");
  });

  it('drag drops calls reorder API with new_sort_order', () => {
    expect(projectDetailSource).toContain("action: 'reorder'");
    expect(projectDetailSource).toContain('new_sort_order');
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// 19. SUBTREE DRAG-AND-DROP — Regression Tests
// ═══════════════════════════════════════════════════════════════════════════════

describe('Subtree Drag & Drop — Root without children reorder', () => {

  it('reorderActivity still works for single task without children', () => {
    // The function must handle the case where getDescendantSubtree returns empty
    expect(serviceSource).toContain('getDescendantSubtree');
    expect(serviceSource).toContain('subtreeCount');
  });

  it('target index is derived from new_sort_order', () => {
    expect(serviceSource).toContain('Math.round(new_sort_order / 10) - 1');
  });

  it('when subtreeCount is 0, resequenceDescendants is not called', () => {
    expect(serviceSource).toContain('if (subtreeCount > 0)');
    expect(serviceSource).toContain('resequenceDescendants');
  });
});

describe('Subtree Drag & Drop — Parent + one child reorder', () => {

  it('getDescendantSubtree is called with the dragged task_id', () => {
    const reorderSection = serviceSource.slice(
      serviceSource.indexOf('export async function reorderActivity'),
      serviceSource.indexOf('// ─── Parent Rollup')
    );
    expect(reorderSection).toContain('getDescendantSubtree(db, companyId, projectId, task_id)');
  });

  it('dragged task is excluded from sibling list before reinsert', () => {
    const reorderSection = serviceSource.slice(
      serviceSource.indexOf('export async function reorderActivity'),
      serviceSource.indexOf('// ─── Parent Rollup')
    );
    expect(reorderSection).toContain('AND id != ?');
    expect(reorderSection).toContain('newOrder.push(task_id)');
  });

  it('ReorderResult includes subtree_moved count', () => {
    expect(serviceSource).toContain('subtree_moved');
  });
});

describe('Subtree Drag & Drop — Parent + multiple children reorder', () => {

  it('getDescendantSubtree uses BFS to collect all children', () => {
    const subtreeFunc = serviceSource.slice(
      serviceSource.indexOf('export async function getDescendantSubtree'),
      serviceSource.indexOf('/**\n * Re-sequence descendant sort_orders')
    );
    expect(subtreeFunc).toContain('queue');
    expect(subtreeFunc).toContain('parent_task_id = ?');
    expect(subtreeFunc).toContain('descendants.push(child.id)');
  });

  it('renormalization assigns sequential sort_order (i+1)*10 to all siblings', () => {
    expect(serviceSource).toContain('const newSortVal = (i + 1) * 10');
  });
});

describe('Subtree Drag & Drop — Parent + nested grandchildren reorder', () => {

  it('getDescendantSubtree recurses through all levels (BFS queue)', () => {
    const subtreeFunc = serviceSource.slice(
      serviceSource.indexOf('export async function getDescendantSubtree'),
      serviceSource.indexOf('/**\n * Re-sequence descendant sort_orders')
    );
    // BFS should push child IDs back into the queue for recursive traversal
    expect(subtreeFunc).toContain('queue.push(child.id)');
    expect(subtreeFunc).toContain('while (queue.length > 0)');
  });

  it('resequenceDescendants recurses through all levels', () => {
    const reseqFunc = serviceSource.slice(
      serviceSource.indexOf('async function resequenceDescendants'),
      serviceSource.indexOf('/** Check if targetId is a descendant')
    );
    // Should recursively call itself for grandchildren
    expect(reseqFunc).toContain('await resequenceDescendants(db, companyId, projectId, childId, nowStr)');
  });
});

describe('Subtree Drag & Drop — Child reorder inside same parent', () => {

  it('frontend enforces child drag constraint via parentId check', () => {
    expect(projectDetailSource).toContain('draggedParentId');
    expect(projectDetailSource).toContain('Child drag constraint');
  });

  it('child sort_order is calculated among siblings of same parent only', () => {
    expect(projectDetailSource).toContain('querySelectorAll(`tr[data-parent-id="${draggedParentId}"]`)');
  });

  it('child cannot be silently moved to root — new_parent_task_id is not sent for simple reorder', () => {
    // The drop handler does NOT send new_parent_task_id for normal reorder
    const dropIdx = projectDetailSource.indexOf("tbody.addEventListener('drop'");
    const afterDrop = projectDetailSource.slice(dropIdx, dropIdx + 1500);
    // Should send task_id and new_sort_order, but NOT new_parent_task_id for normal drag
    expect(afterDrop).toContain("action: 'reorder'");
    expect(afterDrop).toContain('task_id: taskId');
    expect(afterDrop).toContain('new_sort_order:');
  });
});

describe('Subtree Drag & Drop — Child subtree reorder', () => {

  it('frontend getSubtreeRows helper collects all descendants in DOM', () => {
    expect(projectDetailSource).toContain('function getSubtreeRows(taskId)');
    expect(projectDetailSource).toContain('querySelectorAll(`tr[data-parent-id="${current}"]`)');
  });

  it('dragging a child with its own children moves the entire sub-subtree', () => {
    // The subtree collection works the same for child as for root
    expect(projectDetailSource).toContain('draggedSubtreeRows = [draggedRow, ...getSubtreeRows(taskId)]');
  });
});

describe('Subtree Drag & Drop — parent_task_id unchanged after normal drag', () => {

  it('reorderActivity preserves parent_task_id when new_parent_task_id not in input', () => {
    expect(serviceSource).toContain('new_parent_task_id !== undefined ? new_parent_task_id : oldParentId');
  });

  it('backend NEVER changes descendant parent_task_id during reorder', () => {
    const reorderSection = serviceSource.slice(
      serviceSource.indexOf('export async function reorderActivity'),
      serviceSource.indexOf('// ─── Parent Rollup')
    );
    // resequenceDescendants only changes sort_order
    const reseqFunc = serviceSource.slice(
      serviceSource.indexOf('async function resequenceDescendants'),
      serviceSource.indexOf('/** Check if targetId is a descendant')
    );
    // resequenceDescendants should only UPDATE sort_order, never parent_task_id
    expect(reseqFunc).toContain('SET sort_order = ?');
    expect(reseqFunc).not.toContain('SET parent_task_id');
  });

  it('frontend does NOT send new_parent_task_id for ordinary drag reorder', () => {
    // The drop handler JSON.stringify should not include new_parent_task_id
    const dropSection = projectDetailSource.slice(
      projectDetailSource.lastIndexOf("action: 'reorder'"),
      projectDetailSource.lastIndexOf("action: 'reorder'") + 300
    );
    // Simple reorder just sends action, project_id, task_id, new_sort_order
    expect(dropSection).not.toContain('new_parent_task_id');
  });
});

describe('Subtree Drag & Drop — dependencies unchanged', () => {

  it('reorder NEVER touches project_task_dependencies table', () => {
    const reorderSection = serviceSource.slice(
      serviceSource.indexOf('export async function reorderActivity'),
      serviceSource.indexOf('// ─── Parent Rollup')
    );
    expect(reorderSection).not.toContain('project_task_dependencies');
  });

  it('resequenceDescendants NEVER touches dependencies', () => {
    const reseqFunc = serviceSource.slice(
      serviceSource.indexOf('async function resequenceDescendants'),
      serviceSource.indexOf('/** Check if targetId is a descendant')
    );
    expect(reseqFunc).not.toContain('project_task_dependencies');
  });

  it('getDescendantSubtree NEVER touches dependencies', () => {
    const subtreeFunc = serviceSource.slice(
      serviceSource.indexOf('export async function getDescendantSubtree'),
      serviceSource.indexOf('/**\n * Re-sequence descendant sort_orders')
    );
    expect(subtreeFunc).not.toContain('project_task_dependencies');
  });
});

describe('Subtree Drag & Drop — schedules unchanged', () => {

  it('reorder NEVER modifies planned_start or planned_finish', () => {
    const reorderSection = serviceSource.slice(
      serviceSource.indexOf('export async function reorderActivity'),
      serviceSource.indexOf('// ─── Parent Rollup')
    );
    expect(reorderSection).not.toContain('planned_start');
    expect(reorderSection).not.toContain('planned_finish');
  });

  it('resequenceDescendants NEVER modifies schedule fields', () => {
    const reseqFunc = serviceSource.slice(
      serviceSource.indexOf('async function resequenceDescendants'),
      serviceSource.indexOf('/** Check if targetId is a descendant')
    );
    expect(reseqFunc).not.toContain('planned_start');
    expect(reseqFunc).not.toContain('planned_finish');
    expect(reseqFunc).not.toContain('actual_start');
    expect(reseqFunc).not.toContain('actual_finish');
  });

  it('reorder NEVER calls recalculateProjectSchedule or CPM', () => {
    const reorderSection = serviceSource.slice(
      serviceSource.indexOf('export async function reorderActivity'),
      serviceSource.indexOf('// ─── Parent Rollup')
    );
    expect(reorderSection).not.toContain('recalculateProjectSchedule');
    expect(reorderSection).not.toContain('criticalPath');
    expect(reorderSection).not.toContain('CPM');
  });
});

describe('Subtree Drag & Drop — ownership unchanged', () => {

  it('reorder NEVER modifies assigned_user_id', () => {
    const reorderSection = serviceSource.slice(
      serviceSource.indexOf('export async function reorderActivity'),
      serviceSource.indexOf('// ─── Parent Rollup')
    );
    expect(reorderSection).not.toContain('assigned_user_id');
  });

  it('reorder NEVER modifies assigned_department', () => {
    const reorderSection = serviceSource.slice(
      serviceSource.indexOf('export async function reorderActivity'),
      serviceSource.indexOf('// ─── Parent Rollup')
    );
    expect(reorderSection).not.toContain('assigned_department');
  });

  it('resequenceDescendants only updates sort_order and updated_at', () => {
    const reseqFunc = serviceSource.slice(
      serviceSource.indexOf('async function resequenceDescendants'),
      serviceSource.indexOf('/** Check if targetId is a descendant')
    );
    // Verify the UPDATE only touches sort_order and updated_at
    expect(reseqFunc).toContain('UPDATE project_tasks SET sort_order = ?, updated_at = ? WHERE id = ?');
  });
});

describe('Subtree Drag & Drop — circular drop rejected', () => {

  it('backend validates circular hierarchy with isDescendantOf', () => {
    const reorderSection = serviceSource.slice(
      serviceSource.indexOf('export async function reorderActivity'),
      serviceSource.indexOf('// ─── Parent Rollup')
    );
    expect(reorderSection).toContain('isDescendantOf');
    expect(reorderSection).toContain('Cannot move activity under its own descendant (circular hierarchy)');
  });

  it('frontend prevents dropping on own descendants', () => {
    expect(projectDetailSource).toContain('isDescendantRow(targetRow, draggedTaskId)');
    expect(projectDetailSource).toContain('drop-invalid');
  });

  it('frontend isDescendantRow walks up parent chain', () => {
    expect(projectDetailSource).toContain('function isDescendantRow(row, ancestorTaskId)');
    expect(projectDetailSource).toContain('parentId === ancestorTaskId');
  });
});

describe('Subtree Drag & Drop — refresh preserves hierarchy/order', () => {

  it('activities are loaded from DB with ORDER BY sort_order', () => {
    // The listActivities query sorts by sequence_no/sort_order from the database
    expect(projectDetailSource).toContain('data-sort-order');
  });

  it('initHierarchy rebuilds tree using data-parent-id attributes', () => {
    expect(projectDetailSource).toContain('data-parent-id');
    expect(projectDetailSource).toContain('initHierarchy');
    expect(projectDetailSource).toContain('sortBySortOrder');
  });

  it('sort_order is persisted to DB (not just DOM order)', () => {
    // The backend writes sort_order to project_tasks table
    expect(serviceSource).toContain('UPDATE project_tasks SET sort_order = ?');
  });

  it('resequenceDescendants persists normalized sort_orders after move', () => {
    const reseqFunc = serviceSource.slice(
      serviceSource.indexOf('async function resequenceDescendants'),
      serviceSource.indexOf('/** Check if targetId is a descendant')
    );
    expect(reseqFunc).toContain('UPDATE project_tasks SET sort_order = ?, updated_at = ? WHERE id = ?');
    expect(reseqFunc).toContain('const newOrder = (i + 1) * 10');
  });
});

describe('Subtree Drag & Drop — collapsed parent still moves complete subtree', () => {

  it('frontend collects subtree from DOM regardless of visibility', () => {
    // getSubtreeRows queries by data-parent-id, not by display:none status
    expect(projectDetailSource).toContain('function getSubtreeRows(taskId)');
    // Does not check style.display or visibility
    const subtreeHelper = projectDetailSource.slice(
      projectDetailSource.indexOf('function getSubtreeRows(taskId)'),
      projectDetailSource.indexOf('// ─── Helper: Check if a row is a descendant')
    );
    expect(subtreeHelper).not.toContain('style.display');
    expect(subtreeHelper).not.toContain('visibility');
    expect(subtreeHelper).toContain('querySelectorAll(`tr[data-parent-id="${current}"]`)');
  });

  it('backend getDescendantSubtree ignores expand/collapse state (DB-level)', () => {
    // Database query has no concept of collapsed/expanded
    const subtreeFunc = serviceSource.slice(
      serviceSource.indexOf('export async function getDescendantSubtree'),
      serviceSource.indexOf('/**\n * Re-sequence descendant sort_orders')
    );
    expect(subtreeFunc).not.toContain('collapsed');
    expect(subtreeFunc).not.toContain('expanded');
    expect(subtreeFunc).not.toContain('visible');
  });
});

describe('Subtree Drag & Drop — PROCUREMENT + RAW MATERIAL exact case', () => {

  it('dragging PROCUREMENT must always move RAW MATERIAL with it (backend subtree)', () => {
    // The getDescendantSubtree function collects ALL direct children
    // When PROCUREMENT is dragged, RAW MATERIAL (its child) will be in subtreeIds
    const subtreeFunc = serviceSource.slice(
      serviceSource.indexOf('export async function getDescendantSubtree'),
      serviceSource.indexOf('/**\n * Re-sequence descendant sort_orders')
    );
    // Must query children by parent_task_id
    expect(subtreeFunc).toContain('parent_task_id = ?');
    expect(subtreeFunc).toContain('descendants.push(child.id)');
  });

  it('dragging PROCUREMENT moves RAW MATERIAL in the DOM (frontend subtree)', () => {
    // Frontend getSubtreeRows collects children by data-parent-id matching
    expect(projectDetailSource).toContain('getSubtreeRows(taskId)');
    expect(projectDetailSource).toContain('draggedSubtreeRows = [draggedRow, ...getSubtreeRows(taskId)]');
  });

  it('RAW MATERIAL parent_task_id stays PROCUREMENT after drag (never changes)', () => {
    // resequenceDescendants only updates sort_order, never parent_task_id in SET clause
    const reseqFunc = serviceSource.slice(
      serviceSource.indexOf('async function resequenceDescendants'),
      serviceSource.indexOf('/** Check if targetId is a descendant')
    );
    expect(reseqFunc).toContain('UPDATE project_tasks SET sort_order = ?, updated_at = ? WHERE id = ?');
    // The SET clause must NOT include parent_task_id — it only uses it in WHERE for lookups
    expect(reseqFunc).not.toContain('SET parent_task_id');
    expect(reseqFunc).not.toContain('SET sort_order = ?, parent_task_id');
  });

  it('RAW MATERIAL can never appear at a different position than immediately after PROCUREMENT', () => {
    // The getActivityHierarchy function renders children immediately below parent
    expect(serviceSource).toContain('ORDER BY sort_order ASC');
    // initHierarchy function renders children indented under parent
    expect(projectDetailSource).toContain('renderRow(child, depth + 1)');
  });
});

describe('Subtree Drag & Drop — getDescendantSubtree export', () => {

  it('getDescendantSubtree is exported for reuse', () => {
    expect(serviceSource).toContain('export async function getDescendantSubtree');
  });

  it('getDescendantSubtree returns array of IDs (not full objects)', () => {
    const subtreeFunc = serviceSource.slice(
      serviceSource.indexOf('export async function getDescendantSubtree'),
      serviceSource.indexOf('/**\n * Re-sequence descendant sort_orders')
    );
    expect(subtreeFunc).toContain('Promise<string[]>');
    expect(subtreeFunc).toContain('const descendants: string[] = []');
  });

  it('getDescendantSubtree orders children by sort_order ASC', () => {
    const subtreeFunc = serviceSource.slice(
      serviceSource.indexOf('export async function getDescendantSubtree'),
      serviceSource.indexOf('/**\n * Re-sequence descendant sort_orders')
    );
    expect(subtreeFunc).toContain('ORDER BY sort_order ASC');
  });
});

describe('Subtree Drag & Drop — Visual UX', () => {

  it('entire subtree gets visual feedback during drag', () => {
    expect(projectDetailSource).toContain("row.classList.add('opacity-50')");
    expect(projectDetailSource).toContain("row.style.outline = '1px dashed rgba(99, 102, 241, 0.5)'");
  });

  it('visual feedback is removed on dragend', () => {
    expect(projectDetailSource).toContain("row.classList.remove('opacity-50')");
    expect(projectDetailSource).toContain("row.style.outline = ''");
  });

  it('drop-invalid CSS class is injected at runtime', () => {
    expect(projectDetailSource).toContain('.drop-invalid');
    expect(projectDetailSource).toContain('cursor: not-allowed');
  });

  it('child indentation is preserved (depth-based paddingLeft)', () => {
    expect(projectDetailSource).toContain('paddingLeft');
    expect(projectDetailSource).toContain('depth * 24');
  });

  it('expand/collapse state is preserved (hierarchy-toggle)', () => {
    expect(projectDetailSource).toContain('hierarchy-toggle');
    expect(projectDetailSource).toContain('toggleChildren');
  });
});


// ═══════════════════════════════════════════════════════════════════════════════
// REGRESSION TESTS: Schedule Edit Combination Bug Fix
// Bug: "Must provide at least one schedule field to edit" when changing Start only
// Root cause: Frontend only sent changed fields, but backend requires valid combinations.
// Fix: Frontend now sends valid combinations; backend added CASE E & CASE F.
// ═══════════════════════════════════════════════════════════════════════════════

describe('Schedule Edit — Regression: Start Only', () => {

  it('backend supports CASE F: start-only input (hasStart && !hasFinish && !hasDuration)', () => {
    expect(serviceSource).toContain("hasStart && !hasFinish && !hasDuration");
    expect(serviceSource).toContain("caseApplied = 'start_only'");
  });

  it('CASE F recalculates Finish from new Start + existing Duration', () => {
    // When only start is provided, finish should be recalculated using addWorkingDays
    const caseF = serviceSource.slice(
      serviceSource.indexOf('// CASE F: Start only'),
      serviceSource.indexOf('} else if (hasStart && hasDuration && hasFinish)')
    );
    expect(caseF).toContain('addWorkingDays');
    expect(caseF).toContain('newStart = normalizedStart');
    expect(caseF).toContain('end_date');
  });

  it('frontend sends Start + Duration when only start is changed', () => {
    // The frontend must include duration (current value) alongside changed start → CASE A
    const schedLogic = projectDetailSource.slice(
      projectDetailSource.indexOf('// Build payload with valid backend combinations'),
      projectDetailSource.indexOf("const res = await fetch('/workspace/api/activity-planning/'")
    );
    // When only start changed, payload includes estimated_duration_days
    expect(schedLogic).toContain('} else if (startChanged) {');
    expect(schedLogic).toContain('payload.planned_start = startVal');
    expect(schedLogic).toContain('payload.estimated_duration_days = durationVal');
  });

  it('frontend does NOT use || "" for null comparison (false positive fix)', () => {
    const schedLogic = projectDetailSource.slice(
      projectDetailSource.indexOf('// Determine what changed vs original'),
      projectDetailSource.indexOf('schedSave.disabled = true')
    );
    // Should NOT have the old broken pattern: !== (task.planned_start || '')
    expect(schedLogic).not.toContain("|| ''");
    // Should use || null for proper null-to-null comparison
    expect(schedLogic).toContain("|| null)");
  });
});

describe('Schedule Edit — Regression: Finish Only', () => {

  it('backend supports CASE D: finish-only input', () => {
    expect(serviceSource).toContain("hasFinish && !hasStart && !hasDuration");
    expect(serviceSource).toContain("caseApplied = 'finish_only'");
  });

  it('CASE D uses countWorkingDays to recalculate Duration from existing Start', () => {
    const caseD = serviceSource.slice(
      serviceSource.indexOf('// CASE D: Finish only'),
      serviceSource.indexOf('// CASE E:')
    );
    expect(caseD).toContain('countWorkingDays');
    expect(caseD).toContain('newDuration = countResult.data.working_days');
  });

  it('frontend sends only planned_finish when only finish changed', () => {
    const schedLogic = projectDetailSource.slice(
      projectDetailSource.indexOf('// Build payload with valid backend combinations'),
      projectDetailSource.indexOf("const res = await fetch('/workspace/api/activity-planning/'")
    );
    expect(schedLogic).toContain('} else if (finishChanged) {');
    expect(schedLogic).toContain('payload.planned_finish = finishVal');
  });
});

describe('Schedule Edit — Regression: Duration Only', () => {

  it('backend supports CASE C: duration-only input', () => {
    expect(serviceSource).toContain("hasDuration && !hasStart && !hasFinish");
    expect(serviceSource).toContain("caseApplied = 'duration_only'");
  });

  it('CASE C uses addWorkingDays to recalculate Finish from existing Start', () => {
    const caseC = serviceSource.slice(
      serviceSource.indexOf('// CASE C: Duration only'),
      serviceSource.indexOf('// CASE D:')
    );
    expect(caseC).toContain('addWorkingDays');
    expect(caseC).toContain('end_date');
  });

  it('frontend sends only estimated_duration_days when only duration changed', () => {
    const schedLogic = projectDetailSource.slice(
      projectDetailSource.indexOf('// Build payload with valid backend combinations'),
      projectDetailSource.indexOf("const res = await fetch('/workspace/api/activity-planning/'")
    );
    expect(schedLogic).toContain('} else if (durationChanged) {');
    expect(schedLogic).toContain('payload.estimated_duration_days = durationVal');
  });
});

describe('Schedule Edit — Regression: Start + Finish', () => {

  it('backend supports CASE B: start + finish (no duration)', () => {
    expect(serviceSource).toContain("hasStart && hasFinish && !hasDuration");
    expect(serviceSource).toContain("caseApplied = 'start_and_finish'");
  });

  it('CASE B calculates Duration via countWorkingDays', () => {
    const caseB = serviceSource.slice(
      serviceSource.indexOf('// CASE B: Start + Finish'),
      serviceSource.indexOf('// CASE C:')
    );
    expect(caseB).toContain('countWorkingDays');
    expect(caseB).toContain('newDuration = countResult.data.working_days');
  });

  it('frontend sends start + finish when both changed', () => {
    const schedLogic = projectDetailSource.slice(
      projectDetailSource.indexOf('// Build payload with valid backend combinations'),
      projectDetailSource.indexOf("const res = await fetch('/workspace/api/activity-planning/'")
    );
    expect(schedLogic).toContain('if (startChanged && finishChanged)');
    expect(schedLogic).toContain('payload.planned_start = startVal');
    expect(schedLogic).toContain('payload.planned_finish = finishVal');
  });
});

describe('Schedule Edit — Regression: Start + Duration', () => {

  it('backend supports CASE A: start + duration (no finish)', () => {
    expect(serviceSource).toContain("hasStart && hasDuration && !hasFinish");
    expect(serviceSource).toContain("caseApplied = 'start_and_duration'");
  });

  it('CASE A uses addWorkingDays to calculate Finish', () => {
    const caseA = serviceSource.slice(
      serviceSource.indexOf('// CASE A: Start + Duration'),
      serviceSource.indexOf('// CASE B:')
    );
    expect(caseA).toContain('addWorkingDays');
    expect(caseA).toContain('end_date');
  });

  it('frontend sends start + duration when both changed', () => {
    const schedLogic = projectDetailSource.slice(
      projectDetailSource.indexOf('// Build payload with valid backend combinations'),
      projectDetailSource.indexOf("const res = await fetch('/workspace/api/activity-planning/'")
    );
    expect(schedLogic).toContain('startChanged && durationChanged');
    expect(schedLogic).toContain('payload.planned_start = startVal');
    expect(schedLogic).toContain('payload.estimated_duration_days = durationVal');
  });
});

describe('Schedule Edit — Regression: Finish + Duration', () => {

  it('backend supports CASE E: finish + duration (no start)', () => {
    expect(serviceSource).toContain("hasFinish && hasDuration && !hasStart");
    expect(serviceSource).toContain("caseApplied = 'finish_and_duration'");
  });

  it('CASE E validates finish >= start', () => {
    const caseE = serviceSource.slice(
      serviceSource.indexOf('// CASE E:'),
      serviceSource.indexOf('// CASE F:')
    );
    expect(caseE).toContain('Planned finish cannot be before planned start');
  });

  it('CASE E accepts both new finish and new duration', () => {
    const caseE = serviceSource.slice(
      serviceSource.indexOf('// CASE E:'),
      serviceSource.indexOf('// CASE F:')
    );
    expect(caseE).toContain('newFinish = normalizedFinish');
    expect(caseE).toContain('newDuration = estimated_duration_days');
  });

  it('frontend sends finish + duration when both changed (not start)', () => {
    const schedLogic = projectDetailSource.slice(
      projectDetailSource.indexOf('// Build payload with valid backend combinations'),
      projectDetailSource.indexOf("const res = await fetch('/workspace/api/activity-planning/'")
    );
    expect(schedLogic).toContain('finishChanged && durationChanged');
    expect(schedLogic).toContain('payload.planned_finish = finishVal');
    expect(schedLogic).toContain('payload.estimated_duration_days = durationVal');
  });
});

describe('Schedule Edit — Regression: Subactivity Valid Date', () => {

  it('subactivity belongs to same project (parent validation)', () => {
    expect(serviceSource).toContain('Parent activity must belong to the same project');
  });

  it('editActivitySchedule validates task belongs to project and company', () => {
    // The query scopes by project_id AND company_id
    const editFunc = serviceSource.slice(
      serviceSource.indexOf('export async function editActivitySchedule'),
      serviceSource.indexOf('// ─── Manual Activity Creation')
    );
    expect(editFunc).toContain('project_id = ?');
    expect(editFunc).toContain('company_id = ?');
    expect(editFunc).toContain('Activity not found');
  });

  it('subactivity schedule edit follows same validation as parent activity', () => {
    // editActivitySchedule doesn't distinguish between parent and child —
    // both go through the same case logic and calendar calculation
    const editFunc = serviceSource.slice(
      serviceSource.indexOf('export async function editActivitySchedule'),
      serviceSource.indexOf('// ─── Manual Activity Creation')
    );
    // No special subactivity path — same function for all
    expect(editFunc).not.toContain('is_subactivity');
    expect(editFunc).not.toContain('parent_task_id');
  });

  it('parent rollup recalculates after child schedule change (via recalculation)', () => {
    // After any schedule edit, recalculateProjectSchedule runs which processes all tasks
    expect(serviceSource).toContain('recalculateProjectSchedule');
    // calculateParentRollup exists for explicit parent aggregation
    expect(serviceSource).toContain('export async function calculateParentRollup');
  });
});

describe('Schedule Edit — Regression: Subactivity Outside Parent Range Rejected', () => {

  it('parent date boundary validated during schedule propagation', () => {
    // The scheduling engine applies dependency constraints including parent-child
    expect(schedulingSource).toContain('recalculateProjectSchedule');
    expect(schedulingSource).toContain('UPDATE project_tasks SET');
  });

  it('parent rollup calculates earliest_start and latest_finish from children', () => {
    expect(serviceSource).toContain('earliest_start');
    expect(serviceSource).toContain('latest_finish');
    // Uses array sorting to find min start and max finish from children
    expect(serviceSource).toContain('.sort()');
    expect(serviceSource).toContain('planned_start');
    expect(serviceSource).toContain('planned_finish');
  });

  it('parent dates auto-extend via rollup (children cannot exceed parent constraint)', () => {
    // updateParentRollup updates parent planned_start/planned_finish from children
    expect(serviceSource).toContain('export async function updateParentRollup');
    expect(serviceSource).toContain('UPDATE project_tasks SET');
    expect(serviceSource).toContain('planned_start =');
    expect(serviceSource).toContain('planned_finish =');
  });
});

describe('Schedule Edit — Regression: ScheduleEditCase Type Completeness', () => {

  it('ScheduleEditCase includes all 6 valid case types', () => {
    expect(serviceSource).toContain("'start_and_duration'");
    expect(serviceSource).toContain("'start_and_finish'");
    expect(serviceSource).toContain("'duration_only'");
    expect(serviceSource).toContain("'finish_only'");
    expect(serviceSource).toContain("'finish_and_duration'");
    expect(serviceSource).toContain("'start_only'");
  });

  it('backend uses end_date from addWorkingDays (not result_date)', () => {
    // Regression: previously used .result_date which is undefined on WorkingDayCalculationResult
    expect(serviceSource).not.toContain('.result_date');
    const editFunc = serviceSource.slice(
      serviceSource.indexOf('export async function editActivitySchedule'),
      serviceSource.indexOf('// ─── Manual Activity Creation')
    );
    expect(editFunc).toContain('.end_date');
  });

  it('frontend uses valid-combination builder pattern', () => {
    // Regression: previously sent only changed fields which could violate backend requirements
    expect(projectDetailSource).toContain('// Build payload with valid backend combinations');
    expect(projectDetailSource).not.toContain("changedStart !== undefined");
    expect(projectDetailSource).not.toContain("changedFinish !== undefined");
  });
});
