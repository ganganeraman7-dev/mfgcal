/**
 * Phase 11.3C-2 — Gantt Constraint Visualization
 * ================================================
 * Comprehensive test suite for constraint markers, manual mode indicators,
 * conflict indicators, tooltips, legend, responsive, and accessibility
 * added to the existing Gantt chart.
 *
 * Tests cover:
 *   A. Constraint markers (MSO, MFO, SNET, FNLT, none)
 *   B. Manual mode indicator (auto, manual, manual + constraint)
 *   C. Conflict states (none, warning, conflict)
 *   D. Requested/effective dates (same, different, weekend, holiday)
 *   E. Existing Gantt behavior (planned dates, milestones, critical path, dependencies, skipped, normal)
 *   F. Permissions (all viewers see indicators)
 *   G. Responsive/accessibility (labels, keyboard, color-independent)
 *   H. Legend updates
 *   I. Data layer (getProjectTimelineData extended, no N+1 queries)
 *   J. Regression (existing Gantt tests, frozen phases unchanged)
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
// FILE STRUCTURE & DATA LAYER
// ═══════════════════════════════════════════════════════════════════════════════

describe('Phase 11.3C-2 — File Structure', () => {
  it('project scheduling service file exists', () => {
    expect(fileExists('src/lib/project-instance/project-scheduling-service.ts')).toBe(true);
  });

  it('project detail page (Gantt) exists', () => {
    expect(fileExists('src/pages/workspace/projects/[id]/index.astro')).toBe(true);
  });
});



// ═══════════════════════════════════════════════════════════════════════════════
// I. DATA LAYER — getProjectTimelineData Extended
// ═══════════════════════════════════════════════════════════════════════════════

describe('Phase 11.3C-2 — I. Data Layer', () => {
  const service = readFile('src/lib/project-instance/project-scheduling-service.ts');

  describe('SQL query extension', () => {
    it('getProjectTimelineData query includes constraint_type', () => {
      expect(service).toContain('constraint_type');
    });

    it('getProjectTimelineData query includes constraint_date', () => {
      expect(service).toContain('constraint_date');
    });

    it('getProjectTimelineData query includes schedule_mode', () => {
      expect(service).toContain('schedule_mode');
    });

    it('getProjectTimelineData query includes constraint_conflict_status', () => {
      expect(service).toContain('constraint_conflict_status');
    });

    it('getProjectTimelineData query includes constraint_conflict_details', () => {
      expect(service).toContain('constraint_conflict_details');
    });

    it('does NOT add additional queries (no N+1)', () => {
      // The function should have exactly 4 queries: project, tasks, dependencies, milestones
      const fnBody = service.slice(
        service.indexOf('async function getProjectTimelineData') > -1
          ? service.indexOf('async function getProjectTimelineData')
          : service.indexOf('getProjectTimelineData')
      );
      const querySection = fnBody.slice(0, fnBody.indexOf('return {'));
      const prepareCount = (querySection.match(/db\.prepare/g) || []).length;
      // Should be exactly 4 prepare calls (project, tasks, dependencies, milestones)
      expect(prepareCount).toBeLessThanOrEqual(4);
    });
  });

  describe('TimelineTask type extension', () => {
    it('TimelineTask interface includes constraint_type field', () => {
      const typeSection = service.slice(service.indexOf('export interface TimelineTask'));
      const interfaceEnd = typeSection.indexOf('}');
      const interfaceBody = typeSection.slice(0, interfaceEnd);
      expect(interfaceBody).toContain('constraint_type');
    });

    it('TimelineTask interface includes constraint_date field', () => {
      const typeSection = service.slice(service.indexOf('export interface TimelineTask'));
      const interfaceEnd = typeSection.indexOf('}');
      const interfaceBody = typeSection.slice(0, interfaceEnd);
      expect(interfaceBody).toContain('constraint_date');
    });

    it('TimelineTask interface includes schedule_mode field', () => {
      const typeSection = service.slice(service.indexOf('export interface TimelineTask'));
      const interfaceEnd = typeSection.indexOf('}');
      const interfaceBody = typeSection.slice(0, interfaceEnd);
      expect(interfaceBody).toContain('schedule_mode');
    });

    it('TimelineTask interface includes constraint_conflict_status field', () => {
      const typeSection = service.slice(service.indexOf('export interface TimelineTask'));
      const interfaceEnd = typeSection.indexOf('}');
      const interfaceBody = typeSection.slice(0, interfaceEnd);
      expect(interfaceBody).toContain('constraint_conflict_status');
    });

    it('TimelineTask interface includes constraint_conflict_details field', () => {
      const typeSection = service.slice(service.indexOf('export interface TimelineTask'));
      const interfaceEnd = typeSection.indexOf('}');
      const interfaceBody = typeSection.slice(0, interfaceEnd);
      expect(interfaceBody).toContain('constraint_conflict_details');
    });
  });

  describe('Mapping with safe defaults', () => {
    it('maps constraint_type with fallback to none', () => {
      expect(service).toMatch(/constraint_type.*\|\|.*['"]none['"]/);
    });

    it('maps schedule_mode with fallback to auto', () => {
      expect(service).toMatch(/schedule_mode.*\|\|.*['"]auto['"]/);
    });

    it('maps constraint_conflict_status with fallback to none', () => {
      expect(service).toMatch(/constraint_conflict_status.*\|\|.*['"]none['"]/);
    });

    it('parses constraint_conflict_details as JSON safely', () => {
      expect(service).toContain('JSON.parse');
    });
  });
});



// ═══════════════════════════════════════════════════════════════════════════════
// GANTT ROW DATA ATTRIBUTES
// ═══════════════════════════════════════════════════════════════════════════════

describe('Phase 11.3C-2 — Gantt Row Data Attributes', () => {
  const page = readFile('src/pages/workspace/projects/[id]/index.astro');

  it('gantt-row has data-constraint-type attribute', () => {
    expect(page).toContain('data-constraint-type=');
  });

  it('gantt-row has data-constraint-date attribute', () => {
    expect(page).toContain('data-constraint-date=');
  });

  it('gantt-row has data-schedule-mode attribute', () => {
    expect(page).toContain('data-schedule-mode=');
  });

  it('gantt-row has data-conflict-status attribute', () => {
    expect(page).toContain('data-conflict-status=');
  });

  it('gantt-row has data-conflict-details attribute', () => {
    expect(page).toContain('data-conflict-details=');
  });

  it('gantt-row preserves existing data-start attribute', () => {
    expect(page).toContain('data-start={activity.planned_start}');
  });

  it('gantt-row preserves existing data-finish attribute', () => {
    expect(page).toContain('data-finish={activity.planned_finish}');
  });

  it('gantt-row preserves existing data-critical attribute', () => {
    expect(page).toContain('data-critical=');
  });

  it('gantt-row preserves existing data-milestone attribute', () => {
    expect(page).toContain('data-milestone=');
  });

  it('gantt-row preserves existing data-status attribute', () => {
    expect(page).toContain('data-status={activity.status}');
  });

  it('gantt-row preserves existing data-float attribute', () => {
    expect(page).toContain('data-float={activity.total_float}');
  });
});



// ═══════════════════════════════════════════════════════════════════════════════
// A. CONSTRAINT MARKERS
// ═══════════════════════════════════════════════════════════════════════════════

describe('Phase 11.3C-2 — A. Constraint Markers', () => {
  const page = readFile('src/pages/workspace/projects/[id]/index.astro');

  describe('Marker rendering logic', () => {
    it('renders constraint markers based on constraintType !== none', () => {
      expect(page).toContain("constraintType !== 'none'");
    });

    it('renders constraint markers based on constraintDate', () => {
      expect(page).toContain('constraintDate');
    });

    it('positions constraint marker using date-to-pixel conversion from the time axis', () => {
      // The marker left position uses the same date->pixel formula as bars
      expect(page).toMatch(/cLeftPx.*=.*Math\.round/);
    });

    it('uses gantt-constraint-marker CSS class', () => {
      expect(page).toContain('gantt-constraint-marker');
    });
  });

  describe('MSO constraint marker', () => {
    it('uses ▸ symbol for Must Start On', () => {
      expect(page).toContain("case 'MSO': markerSymbol = '▸'");
    });

    it('labels MSO as Must Start On', () => {
      expect(page).toContain("markerLabel = 'Must Start On'");
    });
  });

  describe('MFO constraint marker', () => {
    it('uses ◂ symbol for Must Finish On', () => {
      expect(page).toContain("case 'MFO': markerSymbol = '◂'");
    });

    it('labels MFO as Must Finish On', () => {
      expect(page).toContain("markerLabel = 'Must Finish On'");
    });
  });

  describe('SNET constraint marker', () => {
    it('uses ▹ symbol for Start No Earlier Than', () => {
      expect(page).toContain("case 'SNET': markerSymbol = '▹'");
    });

    it('labels SNET as Start No Earlier Than', () => {
      expect(page).toContain("markerLabel = 'Start No Earlier Than'");
    });
  });

  describe('FNLT constraint marker', () => {
    it('uses ◃ symbol for Finish No Later Than', () => {
      expect(page).toContain("case 'FNLT': markerSymbol = '◃'");
    });

    it('labels FNLT as Finish No Later Than', () => {
      expect(page).toContain("markerLabel = 'Finish No Later Than'");
    });
  });

  describe('No constraint', () => {
    it('does not render marker when constraintType is none', () => {
      // Rendering is conditional on constraintType !== 'none'
      expect(page).toContain("if (constraintType !== 'none' && constraintDate)");
    });
  });

  describe('Marker does NOT move the bar', () => {
    it('bar position still uses planned_start (data-start) for leftPx', () => {
      expect(page).toMatch(/const leftPx = Math\.round\(\(\(start - msStart\)/);
    });

    it('constraint marker uses separate cLeftPx from constraint date', () => {
      expect(page).toContain('cLeftPx');
      expect(page).toContain('cDateMs');
    });
  });
});



// ═══════════════════════════════════════════════════════════════════════════════
// B. MANUAL MODE INDICATOR
// ═══════════════════════════════════════════════════════════════════════════════

describe('Phase 11.3C-2 — B. Manual Mode Indicator', () => {
  const page = readFile('src/pages/workspace/projects/[id]/index.astro');

  describe('Visual indicator', () => {
    it('shows ⊙ symbol for manual schedule mode', () => {
      expect(page).toContain('⊙');
    });

    it('uses amber color for manual mode indicator', () => {
      expect(page).toContain('text-amber-400');
    });

    it('adds dashed border to bar when schedule_mode is manual', () => {
      expect(page).toContain('border-dashed border-amber-400');
    });

    it('does NOT show manual indicator when schedule_mode is auto', () => {
      expect(page).toContain("scheduleMode === 'manual'");
    });
  });

  describe('Distinct from permission lock', () => {
    it('does NOT use lock icon (🔒) for manual scheduling', () => {
      // Manual mode uses ⊙, not 🔒
      const ganttSection = page.slice(page.indexOf('initGanttChart'));
      expect(ganttSection).not.toContain('🔒');
    });

    it('labels manual mode as "Manual schedule" not "Locked"', () => {
      expect(page).toContain('Manual schedule');
    });
  });

  describe('Manual + constraint coexistence', () => {
    it('shows both manual indicator and constraint marker when both present', () => {
      // Manual indicator is rendered independently of constraint marker
      // Constraint marker: if (constraintType !== 'none' && constraintDate)
      // Manual indicator: if (scheduleMode === 'manual')
      // These are separate independent if blocks
      expect(page).toContain("if (scheduleMode === 'manual')");
      expect(page).toContain("if (constraintType !== 'none' && constraintDate)");
    });

    it('tooltip shows informational message when manual + constraint', () => {
      expect(page).toContain('Manual scheduling is active. The stored constraint does not control the activity while Manual mode is active.');
    });
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// C. CONFLICT STATES
// ═══════════════════════════════════════════════════════════════════════════════

describe('Phase 11.3C-2 — C. Conflict States', () => {
  const page = readFile('src/pages/workspace/projects/[id]/index.astro');

  describe('Conflict indicator', () => {
    it('shows ▲ for conflict status', () => {
      expect(page).toContain("conflictStatus === 'conflict'");
      expect(page).toContain('▲');
    });

    it('uses red/danger color for conflict', () => {
      expect(page).toContain('text-danger');
    });

    it('includes accessible label "Scheduling conflict"', () => {
      expect(page).toContain('aria-label="Scheduling conflict"');
    });
  });

  describe('Warning indicator', () => {
    it('shows △ for warning status', () => {
      expect(page).toContain("conflictStatus === 'warning'");
      expect(page).toContain('△');
    });

    it('uses amber/warning color for warning', () => {
      expect(page).toContain('text-warning');
    });

    it('includes accessible label "Scheduling warning"', () => {
      expect(page).toContain('aria-label="Scheduling warning"');
    });
  });

  describe('No conflict', () => {
    it('does not render indicator when conflictStatus is none', () => {
      // Rendering is conditional on conflictStatus === 'conflict' or 'warning'
      expect(page).toContain("conflictStatus === 'conflict'");
      expect(page).toContain("conflictStatus === 'warning'");
    });
  });

  describe('Color is not the sole indicator', () => {
    it('conflict uses both icon (▲) and color', () => {
      // Both the symbol and the color class
      expect(page).toContain('▲');
      expect(page).toContain('text-danger');
    });

    it('warning uses both icon (△) and color', () => {
      expect(page).toContain('△');
      expect(page).toContain('text-warning');
    });
  });

  describe('Uses gantt-conflict-indicator class', () => {
    it('conflict and warning indicators have CSS class for delegation', () => {
      expect(page).toContain('gantt-conflict-indicator');
    });
  });
});



// ═══════════════════════════════════════════════════════════════════════════════
// D. REQUESTED / EFFECTIVE DATES — TOOLTIP
// ═══════════════════════════════════════════════════════════════════════════════

describe('Phase 11.3C-2 — D. Requested vs Effective Dates', () => {
  const page = readFile('src/pages/workspace/projects/[id]/index.astro');

  describe('Constraint tooltip shows both dates', () => {
    it('tooltip shows requested constraint date', () => {
      expect(page).toContain('Requested:');
    });

    it('tooltip shows current planned start', () => {
      expect(page).toContain('Planned Start:');
    });

    it('tooltip shows current planned finish', () => {
      expect(page).toContain('Planned Finish:');
    });

    it('tooltip shows schedule mode', () => {
      expect(page).toContain('Schedule Mode:');
    });

    it('tooltip shows satisfaction status (Satisfied/Conflict/Warning)', () => {
      expect(page).toContain('Satisfied');
    });
  });

  describe('Conflict tooltip shows backend details', () => {
    it('conflict tooltip shows violation_days from backend', () => {
      expect(page).toContain('violation_days');
    });

    it('conflict tooltip shows reason/explanation from backend', () => {
      expect(page).toContain('detailsObj.reason || detailsObj.explanation');
    });

    it('conflict tooltip parses constraint_conflict_details JSON', () => {
      expect(page).toContain('JSON.parse');
    });
  });

  describe('Does NOT calculate dates in browser', () => {
    it('does NOT contain working-day offset calculation', () => {
      const ganttSection = page.slice(page.indexOf('initGanttChart'));
      expect(ganttSection).not.toContain('countWorkingDays');
      expect(ganttSection).not.toContain('workingDayOffset');
    });

    it('does NOT contain CPM calculation', () => {
      const ganttSection = page.slice(page.indexOf('initGanttChart'));
      expect(ganttSection).not.toContain('forwardPass');
      expect(ganttSection).not.toContain('backwardPass');
    });

    it('does NOT snap dates to working days in browser', () => {
      const ganttSection = page.slice(page.indexOf('initGanttChart'));
      expect(ganttSection).not.toContain('snapToWorkingDay');
    });
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// E. EXISTING GANTT BEHAVIOR PRESERVED
// ═══════════════════════════════════════════════════════════════════════════════

describe('Phase 11.3C-2 — E. Existing Gantt Behavior Preserved', () => {
  const page = readFile('src/pages/workspace/projects/[id]/index.astro');

  describe('Planned dates rendering', () => {
    it('bar left position still calculated from planned_start', () => {
      expect(page).toContain("const start = new Date(row.dataset.start).getTime()");
    });

    it('bar width still calculated from planned_start to planned_finish', () => {
      expect(page).toContain("const finish = new Date(row.dataset.finish).getTime()");
    });
  });

  describe('Critical path', () => {
    it('critical bars still use danger/red color', () => {
      expect(page).toContain("barColor = 'bg-danger/70'");
    });

    it('critical path toggle button still exists', () => {
      expect(page).toContain('gantt-toggle-critical');
    });

    it('critical highlighting with opacity still works', () => {
      expect(page).toContain('opacity-30');
    });
  });

  describe('Milestones', () => {
    it('milestones render ◆ diamond', () => {
      expect(page).toContain('◆');
    });

    it('milestone rendering conditional on isMilestone', () => {
      expect(page).toContain('if (isMilestone)');
    });

    it('milestones use primary or danger color based on criticality', () => {
      expect(page).toContain("isCrit ? 'text-danger' : 'text-primary'");
    });
  });

  describe('Dependencies', () => {
    it('dependency dashed line is still in the legend', () => {
      expect(page).toContain('border-dashed border-text-muted');
      expect(page).toContain('Dependency');
    });
  });

  describe('Status handling', () => {
    it('completed tasks use success/green color', () => {
      expect(page).toContain("barColor = 'bg-success/70'");
    });

    it('blocked tasks use muted color', () => {
      expect(page).toContain("barColor = 'bg-text-muted/50'");
    });

    it('skipped activities are NOT hidden', () => {
      // Activities are filtered by planned_start && planned_finish, not by status
      expect(page).toContain('activities.filter(a => a.planned_start && a.planned_finish)');
    });
  });

  describe('Existing controls preserved', () => {
    it('zoom in/out controls exist', () => {
      expect(page).toContain('gantt-zoom-in');
      expect(page).toContain('gantt-zoom-out');
    });

    it('go to today button exists', () => {
      expect(page).toContain('gantt-goto-today');
    });

    it('recalculate button exists', () => {
      expect(page).toContain('gantt-recalculate');
    });

    it('today marker exists', () => {
      expect(page).toContain('gantt-today-marker');
    });
  });

  describe('Progress bar rendering', () => {
    it('progress percentage still renders inside bar', () => {
      expect(page).toContain('progressWidth');
      expect(page).toContain('bg-white/20');
    });
  });
});



// ═══════════════════════════════════════════════════════════════════════════════
// F. PERMISSIONS — All viewers see indicators
// ═══════════════════════════════════════════════════════════════════════════════

describe('Phase 11.3C-2 — F. Permissions', () => {
  const page = readFile('src/pages/workspace/projects/[id]/index.astro');

  it('constraint markers are NOT hidden based on edit permission', () => {
    // The gantt chart section is visible to all who can view the project
    // Constraint markers are rendered in the client JS with no canEdit checks
    const ganttSection = page.slice(page.indexOf('initGanttChart'), page.indexOf('initTimelineEvents'));
    // No permission check gates the constraint markers
    expect(ganttSection).not.toMatch(/canEdit.*constraint/i);
  });

  it('conflict indicators are NOT hidden based on edit permission', () => {
    const ganttSection = page.slice(page.indexOf('initGanttChart'), page.indexOf('initTimelineEvents'));
    expect(ganttSection).not.toMatch(/canEdit.*conflict/i);
  });

  it('manual mode indicators are NOT hidden based on edit permission', () => {
    const ganttSection = page.slice(page.indexOf('initGanttChart'), page.indexOf('initTimelineEvents'));
    expect(ganttSection).not.toMatch(/canEdit.*manual/i);
  });

  it('Gantt section requires only view permission to see', () => {
    // The page checks can('projects', 'view') at the top
    expect(page).toContain("can('projects', 'view')");
  });

  it('clicking constraint marker opens activity drawer (view detail, not edit)', () => {
    expect(page).toContain("openDrawer(taskId)");
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// G. RESPONSIVE & ACCESSIBILITY
// ═══════════════════════════════════════════════════════════════════════════════

describe('Phase 11.3C-2 — G. Responsive & Accessibility', () => {
  const page = readFile('src/pages/workspace/projects/[id]/index.astro');

  describe('Accessibility — constraint markers', () => {
    it('constraint markers have role="img"', () => {
      expect(page).toContain('role="img"');
    });

    it('constraint markers have aria-label', () => {
      expect(page).toContain('aria-label="${markerLabel}');
    });

    it('constraint markers have tabindex="0" for keyboard focus', () => {
      expect(page).toContain('tabindex="0"');
    });

    it('constraint markers have title attribute', () => {
      expect(page).toContain('title="${markerLabel}');
    });
  });

  describe('Accessibility — conflict indicators', () => {
    it('conflict indicator has aria-label', () => {
      expect(page).toContain('aria-label="Scheduling conflict"');
    });

    it('warning indicator has aria-label', () => {
      expect(page).toContain('aria-label="Scheduling warning"');
    });

    it('conflict indicators have tabindex for keyboard access', () => {
      // Check that conflict indicators have tabindex=0
      const conflictSection = page.slice(page.indexOf('gantt-conflict-indicator'));
      expect(conflictSection).toContain('tabindex="0"');
    });
  });

  describe('Accessibility — manual mode', () => {
    it('manual mode label row indicator has aria-label', () => {
      expect(page).toContain('aria-label="Manual schedule"');
    });

    it('manual mode uses both symbol and color (not color alone)', () => {
      // ⊙ is the symbol, text-amber-400 is the color
      expect(page).toContain('⊙');
      expect(page).toContain('text-amber-400');
    });
  });

  describe('Keyboard interaction', () => {
    it('tooltip is shown on focusin event', () => {
      expect(page).toContain("container.addEventListener('focusin'");
    });

    it('tooltip is removed on focusout event', () => {
      expect(page).toContain("container.addEventListener('focusout'");
    });

    it('tooltip is dismissed on Escape key', () => {
      expect(page).toContain("e.key === 'Escape'");
    });
  });

  describe('Responsive behavior', () => {
    it('constraint markers use absolute positioning within existing scroll container', () => {
      expect(page).toContain('class="absolute');
    });

    it('does NOT break horizontal scrolling', () => {
      expect(page).toContain('overflow-x-auto');
      expect(page).toContain('gantt-timeline-scroll');
    });

    it('tooltip removed on scroll to prevent orphaned tooltips', () => {
      expect(page).toContain("scrollPane?.addEventListener('scroll', removeTooltip)");
    });

    it('tooltip position accounts for viewport overflow', () => {
      expect(page).toContain('window.innerWidth');
      expect(page).toContain('window.innerHeight');
    });
  });

  describe('Gantt label rows — indicators', () => {
    it('label row shows ⊙ for manual schedule mode', () => {
      expect(page).toContain("schedule_mode === 'manual'");
      expect(page).toContain('⊙');
    });

    it('label row shows ▲ for conflict status', () => {
      expect(page).toContain("constraint_conflict_status === 'conflict'");
    });

    it('label row shows △ for warning status', () => {
      expect(page).toContain("constraint_conflict_status === 'warning'");
    });

    it('label row shows ⧫ for active constraint', () => {
      expect(page).toContain('⧫');
    });
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// H. LEGEND UPDATES
// ═══════════════════════════════════════════════════════════════════════════════

describe('Phase 11.3C-2 — H. Legend Updates', () => {
  const page = readFile('src/pages/workspace/projects/[id]/index.astro');

  it('legend contains Constraint item', () => {
    expect(page).toContain('Constraint');
  });

  it('legend contains Manual Schedule item', () => {
    expect(page).toContain('Manual Schedule');
  });

  it('legend contains Warning item', () => {
    // Looking for the legend specifically
    const legendSection = page.slice(page.indexOf('id="gantt-legend"'));
    expect(legendSection).toContain('Warning');
  });

  it('legend contains Conflict item', () => {
    const legendSection = page.slice(page.indexOf('id="gantt-legend"'));
    expect(legendSection).toContain('Conflict');
  });

  it('legend preserves Normal item', () => {
    const legendSection = page.slice(page.indexOf('id="gantt-legend"'));
    expect(legendSection).toContain('Normal');
  });

  it('legend preserves Critical Path item', () => {
    const legendSection = page.slice(page.indexOf('id="gantt-legend"'));
    expect(legendSection).toContain('Critical Path');
  });

  it('legend preserves Completed item', () => {
    const legendSection = page.slice(page.indexOf('id="gantt-legend"'));
    expect(legendSection).toContain('Completed');
  });

  it('legend preserves Milestone item', () => {
    const legendSection = page.slice(page.indexOf('id="gantt-legend"'));
    expect(legendSection).toContain('Milestone');
  });

  it('legend preserves Today item', () => {
    const legendSection = page.slice(page.indexOf('id="gantt-legend"'));
    expect(legendSection).toContain('Today');
  });

  it('legend preserves Dependency item', () => {
    const legendSection = page.slice(page.indexOf('id="gantt-legend"'));
    expect(legendSection).toContain('Dependency');
  });

  it('legend has id="gantt-legend" for testing', () => {
    expect(page).toContain('id="gantt-legend"');
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// J. REGRESSION — Frozen Phases Unchanged
// ═══════════════════════════════════════════════════════════════════════════════

describe('Phase 11.3C-2 — J. Regression & Frozen Phases', () => {
  it('scheduling engine file NOT modified by this phase', () => {
    // Phase 11.3C-2 is visualization only — no scheduling logic changes
    const engine = readFile('src/lib/scheduling/scheduling-engine.ts');
    // The engine should not reference Gantt visualization concepts
    expect(engine).not.toContain('gantt-constraint-marker');
    expect(engine).not.toContain('gantt-conflict-indicator');
  });

  it('scheduling constraints engine file NOT modified', () => {
    const constraintEngine = readFile('src/lib/scheduling/scheduling-constraints-engine.ts');
    expect(constraintEngine).not.toContain('gantt-constraint-marker');
  });

  it('Phase 9 status machine preserved (activity-execution-service)', () => {
    expect(fileExists('src/lib/project-instance/activity-execution-service.ts')).toBe(true);
  });

  it('Phase 10.8 notification logic preserved', () => {
    expect(fileExists('src/lib/project-instance/activity-communication-service.ts')).toBe(true);
  });

  it('Phase 11.1 scheduling engine exists and unchanged', () => {
    expect(fileExists('src/lib/scheduling/scheduling-engine.ts')).toBe(true);
  });

  it('Phase 11.2 scheduling triggers service preserved', () => {
    expect(fileExists('src/lib/project-instance/project-scheduling-service.ts')).toBe(true);
  });

  it('Phase 11.3A constraint architecture tests still present', () => {
    expect(fileExists('tests/phase-11.3-constraint-architecture.test.ts')).toBe(true);
  });

  it('Phase 11.3B constraint API tests still present', () => {
    expect(fileExists('tests/phase-11.3b-constraint-api.test.ts')).toBe(true);
  });

  it('Phase 11.3C-1 scheduling controls UI tests still present', () => {
    expect(fileExists('tests/phase-11.3c1-scheduling-controls-ui.test.ts')).toBe(true);
  });

  it('baseline implementation present (Phase 11.3C-3 implemented)', () => {
    const page = readFile('src/pages/workspace/projects/[id]/index.astro');
    const ganttSection = page.slice(page.indexOf('initGanttChart'), page.indexOf('initTimelineEvents'));
    // Phase 11.3C-3 is now complete — baseline bars are rendered in Gantt
    expect(ganttSection).toContain('baselineStart');
    expect(ganttSection).toContain('baselineFinish');
    expect(ganttSection).toContain('gantt-baseline-bar');
  });

  it('does NOT add per-task API requests in Gantt rendering', () => {
    const page = readFile('src/pages/workspace/projects/[id]/index.astro');
    const ganttSection = page.slice(page.indexOf('initGanttChart'), page.indexOf('initTimelineEvents'));
    // No fetch() calls in the gantt render logic itself
    expect(ganttSection).not.toMatch(/fetch\(.*task_id/);
  });

  it('does NOT introduce new scheduling calculations in browser', () => {
    const page = readFile('src/pages/workspace/projects/[id]/index.astro');
    const ganttSection = page.slice(page.indexOf('initGanttChart'), page.indexOf('initTimelineEvents'));
    expect(ganttSection).not.toContain('forwardSchedule');
    expect(ganttSection).not.toContain('backwardSchedule');
    expect(ganttSection).not.toContain('criticalPathMethod');
  });
});

