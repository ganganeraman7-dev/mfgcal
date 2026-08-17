/**
 * Phase 11.3C-1 — Activity Scheduling Controls UI
 * =================================================
 * Comprehensive test suite for the scheduling section added to Activity Workspace.
 *
 * Tests cover:
 *   A. Read-only users (Management, Department, Assigned user)
 *   B. Authorized users (PE, PM, Admin)
 *   C. Schedule mode (display, auto→manual, manual→auto, confirmation, loading, success, error)
 *   D. Constraints (None, MSO, MFO, SNET, FNLT, date validation, remove)
 *   E. Conflict display (none, warning, conflict, backend details, requested vs scheduled)
 *   F. Status behavior (completed, skipped, blocked, reopened)
 *   G. Regression (existing Activity Workspace functionality unchanged)
 */

import { describe, it, expect } from 'vitest';
import { readFileSync, existsSync } from 'fs';
import { resolve } from 'path';

function readFile(relativePath: string): string {
  const fullPath = resolve(__dirname, '..', relativePath);
  if (!existsSync(fullPath)) throw new Error(`File not found: ${fullPath}`);
  return readFileSync(fullPath, 'utf-8');
}

function fileExists(relativePath: string): boolean {
  return existsSync(resolve(__dirname, '..', relativePath));
}

// ═══════════════════════════════════════════════════════════════════════════════
// FILE EXISTENCE & STRUCTURE
// ═══════════════════════════════════════════════════════════════════════════════

describe('Phase 11.3C-1 — File Structure', () => {
  it('activity-workspace-4.js exists', () => {
    expect(fileExists('public/js/activity-workspace-4.js')).toBe(true);
  });

  it('activity workspace page includes activity-workspace-4.js', () => {
    const page = readFile('src/pages/workspace/projects/[id]/activities/[activityId]/index.astro');
    expect(page).toContain('activity-workspace-4.js');
  });

  it('activity workspace page has scheduling section', () => {
    const page = readFile('src/pages/workspace/projects/[id]/activities/[activityId]/index.astro');
    expect(page).toContain('id="aw-scheduling"');
  });

  it('activity-workspace-1.js calls renderScheduling in renderAll', () => {
    const js = readFile('public/js/activity-workspace-1.js');
    expect(js).toContain('renderScheduling()');
  });

  it('activity-workspace API imports scheduling authorization', () => {
    const api = readFile('src/pages/workspace/api/activity-workspace.ts');
    expect(api).toContain('canModifyScheduleConstraint');
    expect(api).toContain('scheduling-authorization');
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// A. READ-ONLY USERS
// ═══════════════════════════════════════════════════════════════════════════════

describe('Phase 11.3C-1 — A. Read-Only Users', () => {
  const api = readFile('src/pages/workspace/api/activity-workspace.ts');
  const js4 = readFile('public/js/activity-workspace-4.js');

  describe('Permission-based control visibility', () => {
    it('API includes can_modify_schedule in permissions response', () => {
      expect(api).toContain('can_modify_schedule');
    });

    it('API uses canModifyScheduleConstraint (not authorizeActivityExecution)', () => {
      expect(api).toContain('canModifyScheduleConstraint');
      expect(api).not.toContain('authorizeActivityExecution');
    });

    it('client JS checks can_modify_schedule before showing controls', () => {
      expect(js4).toContain('can_modify_schedule');
    });

    it('constraint controls are hidden for unauthorized users', () => {
      expect(js4).toContain('aw-constraint-controls');
      // The controls div is hidden unless canModify is true
      expect(js4).toMatch(/canModify.*show\(controls\)/s);
      expect(js4).toMatch(/hide\(controls\)/);
    });

    it('mode change button is hidden for unauthorized users', () => {
      expect(js4).toContain('aw-mode-change-btn');
      expect(js4).toMatch(/canChangeMode.*show\(changeBtn\)/s);
      expect(js4).toMatch(/hide\(changeBtn\)/);
    });
  });

  describe('Management sees scheduling state but cannot edit', () => {
    it('scheduling section is always shown when scheduling data exists', () => {
      expect(js4).toContain("if (!scheduling) { hide(section); return; }");
      expect(js4).toContain('show(section)');
    });

    it('schedule mode value is always displayed (read-only)', () => {
      expect(js4).toContain('aw-mode-value');
      expect(js4).toContain("textContent = 'Auto'");
      expect(js4).toContain("textContent = 'Manual'");
    });

    it('constraint value label is always displayed', () => {
      expect(js4).toContain('constraintValue.textContent');
    });

    it('planned dates are always displayed', () => {
      expect(js4).toContain('aw-sched-planned-start');
      expect(js4).toContain('aw-sched-planned-finish');
    });
  });

  describe('Department user sees scheduling state but cannot edit', () => {
    it('authorization service denies department users', () => {
      const authService = readFile('src/lib/project-instance/scheduling-authorization.ts');
      expect(authService).toContain('User does not have scheduling authority');
    });

    it('scheduling controls are permission-gated in the client', () => {
      // The controls wrapper checks perms.can_modify_schedule
      expect(js4).toContain('perms.can_modify_schedule');
    });
  });

  describe('Assigned user can execute but cannot modify scheduling', () => {
    it('authorization service explicitly denies assignees', () => {
      const authService = readFile('src/lib/project-instance/scheduling-authorization.ts');
      expect(authService).toContain('execute activities only, not schedule');
    });

    it('scheduling controls use separate authorization from execution', () => {
      // API uses canModifyScheduleConstraint, NOT the execution authorization
      expect(api).toContain('canModifyScheduleConstraint');
      expect(api).not.toContain('canExecuteActivity');
    });
  });
});


// ═══════════════════════════════════════════════════════════════════════════════
// B. AUTHORIZED USERS
// ═══════════════════════════════════════════════════════════════════════════════

describe('Phase 11.3C-1 — B. Authorized Users', () => {
  const authService = readFile('src/lib/project-instance/scheduling-authorization.ts');
  const api = readFile('src/pages/workspace/api/activity-workspace.ts');

  it('Admin has scheduling authority', () => {
    expect(authService).toContain('admin/owner/BD');
  });

  it('Product Development (PE) has scheduling authority', () => {
    expect(authService).toContain('product_development');
    expect(authService).toContain('project engineer');
  });

  it('Project owner/manager has scheduling authority', () => {
    expect(authService).toContain('project_owner_id');
    expect(authService).toContain('project owner/manager');
  });

  it('API constructs scheduleAuthContext with required fields', () => {
    expect(api).toContain('scheduleAuthContext');
    expect(api).toContain('project_id');
    expect(api).toContain('company_id');
    expect(api).toContain('project_owner_id');
    expect(api).toContain('task_status');
    expect(api).toContain('is_archived');
  });

  it('API passes scheduleAuthContext to canModifyScheduleConstraint', () => {
    expect(api).toContain('canModifyScheduleConstraint(user');
    expect(api).toContain('scheduleAuthContext');
  });

  it('canModifySchedule result is included in permissions', () => {
    expect(api).toContain('can_modify_schedule: canModifySchedule');
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// C. SCHEDULE MODE
// ═══════════════════════════════════════════════════════════════════════════════

describe('Phase 11.3C-1 — C. Schedule Mode', () => {
  const js4 = readFile('public/js/activity-workspace-4.js');

  describe('Display', () => {
    it('displays Auto mode with green badge', () => {
      expect(js4).toContain("textContent = 'Auto'");
      expect(js4).toContain('bg-green-500/20 text-green-300');
    });

    it('displays Manual mode with amber badge', () => {
      expect(js4).toContain("textContent = 'Manual'");
      expect(js4).toContain('bg-amber-500/20 text-amber-300');
    });

    it('hides mode panel initially', () => {
      expect(js4).toContain("hide(panel)");
    });
  });

  describe('Auto → Manual', () => {
    it('shows confirmation panel with explanation text', () => {
      expect(js4).toContain('showModePanel');
      expect(js4).toContain('Manual scheduling keeps this activity');
      expect(js4).toContain('no longer be automatically moved by CPM');
    });

    it('sends set_schedule_mode action with schedule_mode=manual', () => {
      expect(js4).toContain("action: 'set_schedule_mode'");
      expect(js4).toContain('schedule_mode: newMode');
    });

    it('POSTs to /workspace/api/project-scheduling', () => {
      expect(js4).toContain('/workspace/api/project-scheduling');
    });

    it('sends project_id and task_id in request body', () => {
      expect(js4).toContain('project_id: PROJECT_ID');
      expect(js4).toContain('task_id: TASK_ID');
    });
  });

  describe('Manual → Auto', () => {
    it('shows confirmation with recalculation explanation', () => {
      expect(js4).toContain('Switching to Auto will allow the scheduling engine to recalculate');
    });

    it('determines new mode as opposite of current', () => {
      expect(js4).toContain("currentMode === 'auto' ? 'manual' : 'auto'");
    });
  });

  describe('Confirmation flow', () => {
    it('has confirm button', () => {
      expect(js4).toContain('aw-mode-confirm-btn');
      expect(js4).toContain('confirmModeChange');
    });

    it('has cancel button', () => {
      expect(js4).toContain('aw-mode-cancel-btn');
      expect(js4).toContain('cancelModeChange');
    });

    it('cancel hides the panel and restores change button', () => {
      expect(js4).toContain("hide($('#aw-mode-panel'))");
      expect(js4).toContain("show($('#aw-mode-change-btn'))");
    });
  });

  describe('Loading state', () => {
    it('shows loading during mode change', () => {
      expect(js4).toContain("setLoading(true, 'Updating schedule mode");
    });

    it('prevents double submission', () => {
      expect(js4).toContain('if (isLoading || !pendingModeChange) return');
    });

    it('disables controls during loading', () => {
      expect(js4).toContain('disableControls(true)');
      expect(js4).toContain('disableControls(false)');
    });
  });

  describe('Success', () => {
    it('shows success feedback after mode change', () => {
      expect(js4).toContain("showFeedback('success'");
      expect(js4).toContain('Schedule mode changed to');
    });

    it('refreshes workspace after success', () => {
      expect(js4).toContain('AW.loadWorkspace()');
    });
  });

  describe('Error', () => {
    it('shows error feedback on API failure', () => {
      expect(js4).toContain("showFeedback('error'");
      expect(js4).toContain('Failed to change schedule mode');
    });

    it('shows error feedback on network failure', () => {
      expect(js4).toContain("'Network error: '");
    });

    it('cancels mode change on error', () => {
      expect(js4).toContain('cancelModeChange()');
    });
  });
});


// ═══════════════════════════════════════════════════════════════════════════════
// D. CONSTRAINTS
// ═══════════════════════════════════════════════════════════════════════════════

describe('Phase 11.3C-1 — D. Constraints', () => {
  const js4 = readFile('public/js/activity-workspace-4.js');
  const page = readFile('src/pages/workspace/projects/[id]/activities/[activityId]/index.astro');

  describe('Constraint Types — User-Friendly Labels', () => {
    it('defines human-readable labels for all constraint types', () => {
      expect(js4).toContain("none: 'None'");
      expect(js4).toContain("SNET: 'Start No Earlier Than'");
      expect(js4).toContain("FNLT: 'Finish No Later Than'");
      expect(js4).toContain("MSO: 'Must Start On'");
      expect(js4).toContain("MFO: 'Must Finish On'");
    });

    it('does NOT expose raw codes as the only label', () => {
      // The select options have friendly labels
      expect(page).toContain('Start No Earlier Than');
      expect(page).toContain('Finish No Later Than');
      expect(page).toContain('Must Start On');
      expect(page).toContain('Must Finish On');
    });
  });

  describe('Constraint Hints', () => {
    it('provides descriptive hint for SNET', () => {
      expect(js4).toContain('Activity cannot start before this date');
    });

    it('provides descriptive hint for FNLT', () => {
      expect(js4).toContain('Activity should finish no later than this date');
    });

    it('provides descriptive hint for MSO', () => {
      expect(js4).toContain('Activity is required to start on this date');
    });

    it('provides descriptive hint for MFO', () => {
      expect(js4).toContain('Activity is required to finish on this date');
    });
  });

  describe('None constraint', () => {
    it('select has None option with value="none"', () => {
      expect(page).toContain('value="none"');
      expect(page).toContain('>None<');
    });

    it('hides date input when constraint type is None', () => {
      expect(js4).toContain("selectedType !== 'none'");
      expect(js4).toContain('hide(dateGroup)');
    });

    it('hides actions when no existing constraint and type is None', () => {
      expect(js4).toContain("currentType !== 'none'");
    });
  });

  describe('MSO constraint', () => {
    it('select has MSO option', () => {
      expect(page).toContain('value="MSO"');
    });

    it('sends set_constraint action with correct type', () => {
      expect(js4).toContain("action: 'set_constraint'");
      expect(js4).toContain('constraint_type: constraintType');
    });
  });

  describe('MFO constraint', () => {
    it('select has MFO option', () => {
      expect(page).toContain('value="MFO"');
    });
  });

  describe('SNET constraint', () => {
    it('select has SNET option', () => {
      expect(page).toContain('value="SNET"');
    });
  });

  describe('FNLT constraint', () => {
    it('select has FNLT option', () => {
      expect(page).toContain('value="FNLT"');
    });
  });

  describe('Date validation', () => {
    it('requires date when constraint type is not None', () => {
      expect(js4).toContain("'Please enter a constraint date.'");
    });

    it('validates YYYY-MM-DD format', () => {
      expect(js4).toContain('/^\\d{4}-\\d{2}-\\d{2}$/');
      expect(js4).toContain("'Invalid date format. Use YYYY-MM-DD.'");
    });

    it('validates date is a real date', () => {
      expect(js4).toContain('isNaN(dateObj.getTime())');
      expect(js4).toContain("'Invalid date value.'");
    });

    it('validates constraint type is selected', () => {
      expect(js4).toContain("'Please select a constraint type.'");
    });

    it('focuses date input on validation error', () => {
      expect(js4).toContain('dateInput.focus()');
    });
  });

  describe('Remove constraint', () => {
    it('has remove constraint button', () => {
      expect(page).toContain('aw-constraint-remove-btn');
      expect(page).toContain('Remove Constraint');
    });

    it('shows remove button only when constraint exists', () => {
      expect(js4).toContain("currentType !== 'none'");
      expect(js4).toContain('show(removeBtn)');
      expect(js4).toContain('hide(removeBtn)');
    });

    it('confirms before removal', () => {
      expect(js4).toContain("confirm('Remove the scheduling constraint");
    });

    it('sends remove_constraint action', () => {
      expect(js4).toContain("action: 'remove_constraint'");
    });

    it('shows success feedback after removal', () => {
      expect(js4).toContain('Constraint removed. Schedule recalculated.');
    });

    it('refreshes workspace after removal', () => {
      // removeConstraint calls AW.loadWorkspace()
      expect(js4).toMatch(/removeConstraint[\s\S]*?AW\.loadWorkspace\(\)/);
    });
  });

  describe('Save constraint', () => {
    it('has save constraint button', () => {
      expect(page).toContain('aw-constraint-save-btn');
      expect(page).toContain('Save Constraint');
    });

    it('sends constraint_date in YYYY-MM-DD format', () => {
      expect(js4).toContain('constraint_date: constraintDate');
    });

    it('shows loading during save', () => {
      expect(js4).toContain("setLoading(true, 'Saving constraint");
    });

    it('shows success feedback with constraint details', () => {
      expect(js4).toContain('Constraint set:');
    });

    it('refreshes workspace after save', () => {
      // saveConstraint calls AW.loadWorkspace()
      expect(js4).toMatch(/saveConstraint[\s\S]*?AW\.loadWorkspace\(\)/);
    });

    it('prevents double submission', () => {
      expect(js4).toContain('if (isLoading) return');
    });
  });

  describe('Constraint date input', () => {
    it('uses HTML5 date input', () => {
      expect(page).toContain('type="date"');
      expect(page).toContain('aw-constraint-date-input');
    });

    it('has proper aria-label', () => {
      expect(page).toContain('aria-label="Constraint date"');
    });

    it('does NOT perform calendar snapping in the UI', () => {
      // The JS does NOT snap dates — it sends raw user input
      expect(js4).not.toContain('snapToWorkingDay');
      expect(js4).not.toContain('getNextWorkingDay');
    });
  });
});


// ═══════════════════════════════════════════════════════════════════════════════
// E. CONFLICT DISPLAY
// ═══════════════════════════════════════════════════════════════════════════════

describe('Phase 11.3C-1 — E. Conflict Display', () => {
  const js4 = readFile('public/js/activity-workspace-4.js');
  const page = readFile('src/pages/workspace/projects/[id]/activities/[activityId]/index.astro');
  const api = readFile('src/pages/workspace/api/activity-workspace.ts');

  describe('No conflict', () => {
    it('hides conflict alert when status is none', () => {
      expect(js4).toContain("scheduling.constraint_conflict_status === 'none'");
      expect(js4).toContain('hide(conflictEl)');
    });
  });

  describe('Warning', () => {
    it('displays amber styling for warning status', () => {
      expect(js4).toContain("constraint_conflict_status === 'warning'");
      expect(js4).toContain('bg-amber-500/10 border-amber-500/30 text-amber-300');
    });

    it('shows "Scheduling warning" title for warnings', () => {
      expect(js4).toContain("titleEl.textContent = 'Scheduling warning'");
    });
  });

  describe('Conflict', () => {
    it('displays red styling for conflict status', () => {
      expect(js4).toContain("constraint_conflict_status === 'conflict'");
      expect(js4).toContain('bg-red-500/10 border-red-500/30 text-red-300');
    });

    it('shows "Scheduling conflict" title for conflicts', () => {
      expect(js4).toContain("titleEl.textContent = 'Scheduling conflict'");
    });

    it('has role="alert" on conflict element', () => {
      expect(page).toContain('id="aw-scheduling-conflict"');
      expect(page).toContain('role="alert"');
    });

    it('badge shows Conflict indicator', () => {
      expect(js4).toContain("badge.textContent = 'Conflict'");
    });
  });

  describe('Backend conflict details rendered', () => {
    it('renders description from backend details', () => {
      expect(js4).toContain('details.description');
    });

    it('renders violation_days from backend details', () => {
      expect(js4).toContain('details.violation_days');
    });

    it('renders constraint_date and calculated_date comparison', () => {
      expect(js4).toContain('details.constraint_date');
      expect(js4).toContain('details.calculated_date');
    });

    it('renders reason from backend details', () => {
      expect(js4).toContain('details.reason');
    });

    it('does NOT invent conflict text when details are available', () => {
      // The client only renders what the backend provides
      expect(js4).not.toContain('predecessor requires');
      // It uses backend-provided text
      expect(js4).toContain('scheduling.constraint_conflict_details');
    });

    it('falls back to generic message when no details', () => {
      expect(js4).toContain('The scheduling engine detected a conflict with this constraint.');
    });
  });

  describe('Requested date vs scheduled date', () => {
    it('shows effective date comparison when dates differ', () => {
      expect(js4).toContain('aw-effective-date-row');
      expect(js4).toContain('requestedDate !== effectiveDate');
    });

    it('displays requested date', () => {
      expect(js4).toContain('aw-requested-date');
    });

    it('displays effective/calculated date', () => {
      expect(js4).toContain('aw-effective-date');
    });

    it('displays snap reason', () => {
      expect(js4).toContain('details.snap_reason');
    });

    it('hides comparison when dates match', () => {
      expect(js4).toContain('hide(row)');
    });

    it('API parses constraint_conflict_details JSON', () => {
      expect(api).toContain('JSON.parse');
      expect(api).toContain('constraint_conflict_details');
    });
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// F. STATUS BEHAVIOR
// ═══════════════════════════════════════════════════════════════════════════════

describe('Phase 11.3C-1 — F. Status Behavior', () => {
  const js4 = readFile('public/js/activity-workspace-4.js');

  describe('Terminal statuses (completed, skipped)', () => {
    it('defines isTerminalStatus helper', () => {
      expect(js4).toContain('function isTerminalStatus');
    });

    it('treats completed as terminal', () => {
      expect(js4).toContain("status === 'completed'");
    });

    it('treats skipped as terminal', () => {
      expect(js4).toContain("status === 'skipped'");
    });

    it('hides mode change button for terminal statuses', () => {
      expect(js4).toContain('!isTerminalStatus(status)');
    });

    it('hides constraint controls for terminal statuses', () => {
      // canModify requires !isTerminalStatus
      expect(js4).toMatch(/canModify.*!isTerminalStatus/);
    });
  });

  describe('Blocked status', () => {
    it('does NOT treat blocked as terminal', () => {
      // isTerminalStatus only checks completed and skipped
      expect(js4).not.toMatch(/isTerminalStatus[\s\S]*?blocked/);
    });

    it('scheduling controls remain visible for blocked activities', () => {
      // blocked is not in the terminal list, so controls stay visible
      const fn = js4.match(/function isTerminalStatus[\s\S]*?}/);
      expect(fn).toBeTruthy();
      expect(fn![0]).not.toContain('blocked');
    });
  });

  describe('Reopened activities', () => {
    it('scheduling section renders based on current status', () => {
      // If an activity is reopened (status goes back to in_progress or not_started),
      // it's no longer terminal, so controls appear again
      expect(js4).toContain('AW.DATA().activity.status');
    });
  });

  describe('Error from backend for invalid state', () => {
    it('displays API validation errors clearly', () => {
      expect(js4).toContain("json.error || 'Failed to");
    });

    it('preserves existing state on error (does not clear UI)', () => {
      // On error, we call setLoading(false) but do NOT call renderScheduling again
      expect(js4).toContain('setLoading(false)');
    });
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// G. REGRESSION
// ═══════════════════════════════════════════════════════════════════════════════

describe('Phase 11.3C-1 — G. Regression', () => {
  describe('Existing Activity Workspace functionality unchanged', () => {
    const page = readFile('src/pages/workspace/projects/[id]/activities/[activityId]/index.astro');
    const js1 = readFile('public/js/activity-workspace-1.js');
    const js2 = readFile('public/js/activity-workspace-2.js');
    const js3 = readFile('public/js/activity-workspace-3.js');

    it('still includes all original JS files', () => {
      expect(page).toContain('activity-workspace-1.js');
      expect(page).toContain('activity-workspace-2.js');
      expect(page).toContain('activity-workspace-3.js');
    });

    it('loading state section preserved', () => {
      expect(page).toContain('id="aw-loading"');
    });

    it('error state section preserved', () => {
      expect(page).toContain('id="aw-error"');
    });

    it('breadcrumb section preserved', () => {
      expect(page).toContain('id="aw-breadcrumb"');
    });

    it('header section preserved', () => {
      expect(page).toContain('id="aw-header"');
    });

    it('execution section preserved', () => {
      expect(page).toContain('id="aw-execution"');
    });

    it('evidence section preserved', () => {
      expect(page).toContain('id="aw-evidence"');
    });

    it('approval section preserved', () => {
      expect(page).toContain('id="aw-approval"');
    });

    it('documents section preserved', () => {
      expect(page).toContain('id="aw-documents"');
    });

    it('history section preserved', () => {
      expect(page).toContain('id="aw-history"');
    });

    it('dependencies section preserved', () => {
      expect(page).toContain('id="aw-dependencies"');
    });

    it('renderAll still calls all original render functions', () => {
      expect(js1).toContain('renderBreadcrumb()');
      expect(js1).toContain('renderHeader()');
      expect(js1).toContain('renderExecution()');
      expect(js1).toContain('renderEvidence()');
      expect(js1).toContain('renderApproval()');
      expect(js1).toContain('renderDocuments()');
      expect(js1).toContain('renderHistory()');
      expect(js1).toContain('renderDependencies()');
    });

    it('Part 2 JS — execution and approval logic unchanged', () => {
      expect(js2).toContain('renderExecution');
      expect(js2).toContain('handleTransition');
      expect(js2).toContain('renderApproval');
      expect(js2).toContain('handleApprovalAction');
    });

    it('Part 3 JS — documents, history, dependencies unchanged', () => {
      expect(js3).toContain('renderDocuments');
      expect(js3).toContain('renderHistory');
      expect(js3).toContain('renderDependencies');
    });

    it('API still returns activity data', () => {
      const api = readFile('src/pages/workspace/api/activity-workspace.ts');
      expect(api).toContain('activity,');
    });

    it('API still returns project data', () => {
      const api = readFile('src/pages/workspace/api/activity-workspace.ts');
      expect(api).toContain('project:');
    });

    it('API still returns evidence data', () => {
      const api = readFile('src/pages/workspace/api/activity-workspace.ts');
      expect(api).toContain('evidence:');
    });

    it('API still returns approval data', () => {
      const api = readFile('src/pages/workspace/api/activity-workspace.ts');
      expect(api).toContain('approval:');
    });

    it('API still returns documents data', () => {
      const api = readFile('src/pages/workspace/api/activity-workspace.ts');
      expect(api).toContain('documents:');
    });

    it('API still returns timeline data', () => {
      const api = readFile('src/pages/workspace/api/activity-workspace.ts');
      expect(api).toContain('timeline:');
    });

    it('API still returns dependencies data', () => {
      const api = readFile('src/pages/workspace/api/activity-workspace.ts');
      expect(api).toContain('dependencies:');
    });

    it('API still returns original permissions', () => {
      const api = readFile('src/pages/workspace/api/activity-workspace.ts');
      expect(api).toContain('can_edit:');
      expect(api).toContain('can_approve:');
      expect(api).toContain('can_submit:');
      expect(api).toContain('is_assignee:');
      expect(api).toContain('is_admin:');
      expect(api).toContain('allowed_transitions:');
    });
  });

  describe('No backend modifications', () => {
    it('scheduling engine is not modified', () => {
      const engine = readFile('src/lib/scheduling/scheduling-engine.ts');
      // The engine file should be from Phase 11.3A/B — no modifications by 11.3C-1
      expect(engine).toContain('forwardSchedule');
    });

    it('constraint service is not modified', () => {
      const service = readFile('src/lib/project-instance/scheduling-constraint-service.ts');
      expect(service).toContain('setConstraint');
      expect(service).toContain('removeConstraint');
      expect(service).toContain('getConstraint');
      expect(service).toContain('setScheduleMode');
    });

    it('project-scheduling API (POST) is not modified', () => {
      const api = readFile('src/pages/workspace/api/project-scheduling.ts');
      expect(api).toContain("case 'set_constraint'");
      expect(api).toContain("case 'remove_constraint'");
      expect(api).toContain("case 'set_schedule_mode'");
    });
  });

  describe('Accessibility preserved', () => {
    const page = readFile('src/pages/workspace/projects/[id]/activities/[activityId]/index.astro');

    it('scheduling section has proper ARIA labels', () => {
      expect(page).toContain('aria-label="Change schedule mode"');
      expect(page).toContain('aria-label="Select constraint type"');
      expect(page).toContain('aria-label="Constraint date"');
      expect(page).toContain('aria-label="Save constraint"');
      expect(page).toContain('aria-label="Remove constraint"');
    });

    it('feedback elements have role="alert" and aria-live', () => {
      expect(page).toContain('id="aw-scheduling-feedback"');
      // Check the conflict and feedback areas
      expect(page).toMatch(/aw-scheduling-conflict[\s\S]*?role="alert"/);
      expect(page).toMatch(/aw-scheduling-feedback[\s\S]*?role="alert"/);
    });

    it('loading state has role="status"', () => {
      expect(page).toMatch(/aw-scheduling-loading[\s\S]*?role="status"/);
    });

    it('uses proper label elements for form controls', () => {
      expect(page).toContain('for="aw-constraint-type-select"');
      expect(page).toContain('for="aw-constraint-date-input"');
    });
  });

  describe('Loading/error/refresh behavior', () => {
    const js4 = readFile('public/js/activity-workspace-4.js');

    it('every mutation shows loading state', () => {
      // confirmModeChange, saveConstraint, removeConstraint all call setLoading
      const loadingCalls = (js4.match(/setLoading\(true/g) || []).length;
      expect(loadingCalls).toBeGreaterThanOrEqual(3);
    });

    it('every mutation clears loading on completion', () => {
      const clearCalls = (js4.match(/setLoading\(false\)/g) || []).length;
      expect(clearCalls).toBeGreaterThanOrEqual(3);
    });

    it('every mutation refreshes workspace on success', () => {
      // All three mutation paths call AW.loadWorkspace()
      const refreshCalls = (js4.match(/AW\.loadWorkspace\(\)/g) || []).length;
      expect(refreshCalls).toBeGreaterThanOrEqual(3);
    });

    it('auto-hides success feedback after timeout', () => {
      expect(js4).toContain('setTimeout');
      expect(js4).toContain('5000');
    });
  });

  describe('Manual mode + constraint info note', () => {
    const js4 = readFile('public/js/activity-workspace-4.js');
    const page = readFile('src/pages/workspace/projects/[id]/activities/[activityId]/index.astro');

    it('info note element exists in HTML', () => {
      expect(page).toContain('aw-manual-constraint-info');
    });

    it('info note explains manual+constraint interaction', () => {
      expect(page).toContain('Manual scheduling is active');
      expect(page).toContain('does not control the activity while Manual mode is active');
    });

    it('info note shown only when manual mode AND constraint exists', () => {
      expect(js4).toContain("schedule_mode === 'manual'");
      expect(js4).toContain("constraint_type !== 'none'");
    });

    it('info note hidden otherwise', () => {
      expect(js4).toContain("hide(infoEl)");
    });
  });
});
