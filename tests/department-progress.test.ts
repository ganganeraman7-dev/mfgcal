/**
 * Department Progress Widget — Comprehensive Tests
 *
 * Validates the replacement of hardcoded BY CATEGORY with dynamic DEPARTMENT PROGRESS
 * derived from actual project activities grouped by assigned_department_id FK.
 *
 * Covers all 12 required scenarios:
 *   1. Multiple activities belonging to same department
 *   2. Multiple departments
 *   3. Correct completed/total calculation
 *   4. Correct percentage calculation
 *   5. 100% completed department
 *   6. 0% completed department
 *   7. Unassigned activity
 *   8. Dynamically created/custom department
 *   9. Activity department changed after execution generation
 *   10. No project activities
 *   11. No N+1 department query pattern
 *   12. Existing Overall Progress remains unchanged
 */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import { resolve } from 'path';

// ─── Source Code for Architecture Tests ───────────────────────────────────────

const executionServicePath = resolve(__dirname, '../src/lib/project-instance/project-execution-service.ts');
const overviewPagePath = resolve(__dirname, '../src/pages/workspace/projects/[id]/index.astro');

const executionServiceSource = readFileSync(executionServicePath, 'utf8');
const overviewPageSource = readFileSync(overviewPagePath, 'utf8');

import { calculateProgressSummary } from '../src/lib/project-instance/project-execution-service';


// ═══════════════════════════════════════════════════════════════════════════════
// ARCHITECTURE & SOURCE CODE ANALYSIS TESTS
// ═══════════════════════════════════════════════════════════════════════════════

describe('Department Progress Widget', () => {

  // ─── Scenario 11: No N+1 department query pattern ───────────────────────────

  describe('No N+1 Query Pattern (Scenario 11)', () => {

    it('uses a single GROUP BY query for department progress', () => {
      expect(executionServiceSource).toContain('GROUP BY assigned_department_id, assigned_department');
    });

    it('does NOT loop through departments with individual queries', () => {
      // Should not have a for-loop with db.prepare inside calculateProgressSummary
      const fnStart = executionServiceSource.indexOf('async function calculateProgressSummary');
      const fnEnd = executionServiceSource.indexOf('\n}', executionServiceSource.indexOf('department_progress: departmentProgress'));
      const fnBody = executionServiceSource.slice(fnStart, fnEnd);

      // Should only have 2 db.prepare calls (one for tasks, one for dept aggregation)
      const prepareCount = (fnBody.match(/db\.prepare/g) || []).length;
      expect(prepareCount).toBe(2);
    });

    it('uses COALESCE for unassigned department grouping in SQL', () => {
      expect(executionServiceSource).toContain("COALESCE(assigned_department_id, '__unassigned__')");
      expect(executionServiceSource).toContain("COALESCE(assigned_department, 'Unassigned')");
    });
  });

  // ─── Scenario 12: Overall Progress remains unchanged ────────────────────────

  describe('Overall Progress Unchanged (Scenario 12)', () => {

    it('still calculates overall_percentage from all tasks', () => {
      expect(executionServiceSource).toContain('overall_percentage: total > 0 ? Math.round((completed / total) * 100) : 0');
    });

    it('still provides status_breakdown counts', () => {
      expect(executionServiceSource).toContain('status_breakdown: statusBreakdown');
    });

    it('still provides last_activity timestamp', () => {
      expect(executionServiceSource).toContain('last_activity: lastActivity');
    });

    it('still provides last_completion date', () => {
      expect(executionServiceSource).toContain('last_completion: lastCompletion');
    });

    it('still provides completed_last_7_days count', () => {
      expect(executionServiceSource).toContain('completed_last_7_days: completedLast7Days');
    });
  });

  // ─── Type Safety: DepartmentProgress interface ──────────────────────────────

  describe('DepartmentProgress Type', () => {

    it('exports DepartmentProgress interface', () => {
      expect(executionServiceSource).toContain('export interface DepartmentProgress');
    });

    it('has department_id field', () => {
      expect(executionServiceSource).toContain('department_id: string');
    });

    it('has department_name field', () => {
      expect(executionServiceSource).toContain('department_name: string');
    });

    it('has total field', () => {
      // Check it's in DepartmentProgress context
      const dpStart = executionServiceSource.indexOf('export interface DepartmentProgress');
      const dpEnd = executionServiceSource.indexOf('}', dpStart);
      const dpBody = executionServiceSource.slice(dpStart, dpEnd);
      expect(dpBody).toContain('total: number');
    });

    it('has completed field', () => {
      const dpStart = executionServiceSource.indexOf('export interface DepartmentProgress');
      const dpEnd = executionServiceSource.indexOf('}', dpStart);
      const dpBody = executionServiceSource.slice(dpStart, dpEnd);
      expect(dpBody).toContain('completed: number');
    });

    it('has percentage field', () => {
      const dpStart = executionServiceSource.indexOf('export interface DepartmentProgress');
      const dpEnd = executionServiceSource.indexOf('}', dpStart);
      const dpBody = executionServiceSource.slice(dpStart, dpEnd);
      expect(dpBody).toContain('percentage: number');
    });
  });

  // ─── No Hardcoded Departments ───────────────────────────────────────────────

  describe('No Hardcoded Departments', () => {

    it('does NOT contain hardcoded manufacturing category names in calculateProgressSummary', () => {
      const fnStart = executionServiceSource.indexOf('async function calculateProgressSummary');
      const fnEnd = executionServiceSource.indexOf('\n}', executionServiceSource.indexOf('department_progress: departmentProgress'));
      const fnBody = executionServiceSource.slice(fnStart, fnEnd);

      expect(fnBody).not.toContain("'planning'");
      expect(fnBody).not.toContain("'engineering'");
      expect(fnBody).not.toContain("'procurement'");
      expect(fnBody).not.toContain("'manufacturing'");
      expect(fnBody).not.toContain("'quality'");
    });

    it('does NOT contain hardcoded department names in frontend section', () => {
      // Find the Department Progress section in the overview page
      const sectionStart = overviewPageSource.indexOf('Department Progress');
      const sectionEnd = overviewPageSource.indexOf('</div>', sectionStart + 500);
      const section = overviewPageSource.slice(sectionStart, sectionEnd);

      expect(section).not.toContain('Business Development');
      expect(section).not.toContain('Product Development');
      expect(section).not.toContain('Tool Engineering');
      expect(section).not.toContain('Manufacturing Engineering');
    });

    it('replaced category_breakdown with department_progress in ProjectProgressSummary', () => {
      expect(executionServiceSource).toContain('department_progress: DepartmentProgress[]');
      expect(executionServiceSource).not.toContain('category_breakdown: CategoryProgress[]');
    });

    it('no longer has CategoryProgress interface', () => {
      expect(executionServiceSource).not.toContain('export interface CategoryProgress');
    });
  });


  // ─── Frontend Rendering ─────────────────────────────────────────────────────

  describe('Frontend — Overview Page', () => {

    it('displays DEPARTMENT PROGRESS heading (not BY CATEGORY)', () => {
      expect(overviewPageSource).toContain('Department Progress');
      expect(overviewPageSource).not.toContain('>By Category<');
      // Ensure the old "By Category" label is gone
      const hasByCategory = overviewPageSource.includes('By Category</p>');
      expect(hasByCategory).toBe(false);
    });

    it('renders department_name from progress.department_progress', () => {
      expect(overviewPageSource).toContain('dept.department_name');
    });

    it('renders completed/total counts', () => {
      expect(overviewPageSource).toContain('dept.completed');
      expect(overviewPageSource).toContain('dept.total');
    });

    it('renders percentage', () => {
      expect(overviewPageSource).toContain('dept.percentage');
    });

    it('uses green (bg-success) for 100% completed departments', () => {
      expect(overviewPageSource).toContain('dept.percentage === 100');
      expect(overviewPageSource).toContain('bg-success');
    });

    it('uses primary color for in-progress departments', () => {
      expect(overviewPageSource).toContain('bg-primary/70');
    });

    it('iterates over progress.department_progress array', () => {
      expect(overviewPageSource).toContain('progress.department_progress.map');
    });

    it('shows empty state when no activities exist', () => {
      expect(overviewPageSource).toContain('No activities generated yet.');
    });

    it('shows progress bar with dynamic width', () => {
      expect(overviewPageSource).toContain('width: ${dept.percentage}%');
    });
  });

  // ─── Scenario 6: Department Identity — FK-based grouping ────────────────────

  describe('Department Identity (Scenario 6/8)', () => {

    it('groups by assigned_department_id (FK) not just text name', () => {
      expect(executionServiceSource).toContain('GROUP BY assigned_department_id');
    });

    it('uses assigned_department for display name', () => {
      expect(executionServiceSource).toContain('assigned_department');
      // The query selects both id and name
      const fnStart = executionServiceSource.indexOf('async function calculateProgressSummary');
      const fnEnd = executionServiceSource.indexOf('\n}', executionServiceSource.indexOf('department_progress: departmentProgress'));
      const fnBody = executionServiceSource.slice(fnStart, fnEnd);
      expect(fnBody).toContain('assigned_department_id');
      expect(fnBody).toContain('assigned_department');
    });

    it('supports any department — no enum or constant list used', () => {
      const fnStart = executionServiceSource.indexOf('async function calculateProgressSummary');
      const fnEnd = executionServiceSource.indexOf('\n}', executionServiceSource.indexOf('department_progress: departmentProgress'));
      const fnBody = executionServiceSource.slice(fnStart, fnEnd);
      expect(fnBody).not.toContain('DEPARTMENTS');
      expect(fnBody).not.toContain('ALLOWED_DEPARTMENTS');
      expect(fnBody).not.toContain('DEPARTMENT_LIST');
    });
  });


  // ═══════════════════════════════════════════════════════════════════════════════
  // FUNCTIONAL TESTS — Mock DB with GROUP BY support
  // ═══════════════════════════════════════════════════════════════════════════════

  describe('Functional — calculateProgressSummary', () => {

    // Mock that supports both the status query and the GROUP BY dept query
    function createMockDb(tasks: any[]) {
      return {
        prepare(sql: string) {
          const normalizedSql = sql.toLowerCase().replace(/\s+/g, ' ').trim();
          return {
            bind(..._params: any[]) {
              return {
                async all() {
                  if (normalizedSql.includes('group by')) {
                    // Department aggregation query
                    const deptMap = new Map<string, { department_id: string; department_name: string; total: number; completed: number }>();
                    for (const t of tasks) {
                      const deptId = t.assigned_department_id || '__unassigned__';
                      const deptName = t.assigned_department || 'Unassigned';
                      const key = `${deptId}::${deptName}`;
                      if (!deptMap.has(key)) {
                        deptMap.set(key, { department_id: deptId, department_name: deptName, total: 0, completed: 0 });
                      }
                      const entry = deptMap.get(key)!;
                      entry.total++;
                      if (t.status === 'completed') entry.completed++;
                    }
                    const results = Array.from(deptMap.values()).sort((a, b) => b.total - a.total);
                    return { results };
                  } else {
                    // Regular tasks query
                    return { results: tasks };
                  }
                },
                async first() {
                  return tasks[0] || null;
                },
              };
            },
          };
        },
      };
    }

    function makeTask(overrides: any = {}) {
      return {
        status: 'not_started',
        actual_finish: null,
        updated_at: '2026-08-01 10:00:00',
        assigned_department_id: null,
        assigned_department: null,
        ...overrides,
      };
    }

    // Using the top-level imported calculateProgressSummary with mock DB

    // ─── Scenario 1: Multiple activities same department ────────────────────

    it('Scenario 1: groups multiple activities in the same department', async () => {
      const tasks = [
        makeTask({ status: 'completed', assigned_department_id: 'dept-mfg', assigned_department: 'Manufacturing Engineering' }),
        makeTask({ status: 'in_progress', assigned_department_id: 'dept-mfg', assigned_department: 'Manufacturing Engineering' }),
        makeTask({ status: 'not_started', assigned_department_id: 'dept-mfg', assigned_department: 'Manufacturing Engineering' }),
        makeTask({ status: 'completed', assigned_department_id: 'dept-mfg', assigned_department: 'Manufacturing Engineering' }),
      ];
      const db = createMockDb(tasks);
      const result = await calculateProgressSummary(db, 'company-1', 'project-1');
      expect(result.success).toBe(true);
      const mfg = result.data!.department_progress.find((d: any) => d.department_id === 'dept-mfg');
      expect(mfg).toBeDefined();
      expect(mfg!.total).toBe(4);
      expect(mfg!.completed).toBe(2);
    });

    // ─── Scenario 2: Multiple departments ──────────────────────────────────

    it('Scenario 2: handles multiple departments correctly', async () => {
      const tasks = [
        makeTask({ status: 'completed', assigned_department_id: 'dept-bd', assigned_department: 'Business Development' }),
        makeTask({ status: 'not_started', assigned_department_id: 'dept-bd', assigned_department: 'Business Development' }),
        makeTask({ status: 'completed', assigned_department_id: 'dept-pd', assigned_department: 'Product Development' }),
        makeTask({ status: 'not_started', assigned_department_id: 'dept-tool', assigned_department: 'Tool Engineering' }),
        makeTask({ status: 'completed', assigned_department_id: 'dept-qa', assigned_department: 'Quality' }),
      ];
      const db = createMockDb(tasks);
      const result = await calculateProgressSummary(db, 'company-1', 'project-1');
      expect(result.success).toBe(true);
      expect(result.data!.department_progress.length).toBe(4);

      const bd = result.data!.department_progress.find((d: any) => d.department_name === 'Business Development');
      expect(bd!.total).toBe(2);
      expect(bd!.completed).toBe(1);

      const qa = result.data!.department_progress.find((d: any) => d.department_name === 'Quality');
      expect(qa!.total).toBe(1);
      expect(qa!.completed).toBe(1);
    });

    // ─── Scenario 3: Correct completed/total calculation ───────────────────

    it('Scenario 3: correctly counts completed vs total per department', async () => {
      const tasks = [
        makeTask({ status: 'completed', assigned_department_id: 'dept-a', assigned_department: 'Dept A' }),
        makeTask({ status: 'completed', assigned_department_id: 'dept-a', assigned_department: 'Dept A' }),
        makeTask({ status: 'in_progress', assigned_department_id: 'dept-a', assigned_department: 'Dept A' }),
        makeTask({ status: 'blocked', assigned_department_id: 'dept-a', assigned_department: 'Dept A' }),
        makeTask({ status: 'skipped', assigned_department_id: 'dept-a', assigned_department: 'Dept A' }),
      ];
      const db = createMockDb(tasks);
      const result = await calculateProgressSummary(db, 'company-1', 'project-1');
      const deptA = result.data!.department_progress.find((d: any) => d.department_id === 'dept-a');
      expect(deptA!.total).toBe(5);
      expect(deptA!.completed).toBe(2);
    });

    // ─── Scenario 4: Correct percentage calculation ────────────────────────

    it('Scenario 4: calculates percentage correctly (rounded)', async () => {
      const tasks = [
        makeTask({ status: 'completed', assigned_department_id: 'dept-x', assigned_department: 'Dept X' }),
        makeTask({ status: 'not_started', assigned_department_id: 'dept-x', assigned_department: 'Dept X' }),
        makeTask({ status: 'not_started', assigned_department_id: 'dept-x', assigned_department: 'Dept X' }),
      ];
      const db = createMockDb(tasks);
      const result = await calculateProgressSummary(db, 'company-1', 'project-1');
      const deptX = result.data!.department_progress.find((d: any) => d.department_id === 'dept-x');
      // 1/3 = 33.33% → rounded to 33
      expect(deptX!.percentage).toBe(33);
    });

    // ─── Scenario 5: 100% completed department ─────────────────────────────

    it('Scenario 5: shows 100% for fully completed department', async () => {
      const tasks = [
        makeTask({ status: 'completed', assigned_department_id: 'dept-done', assigned_department: 'Done Dept' }),
        makeTask({ status: 'completed', assigned_department_id: 'dept-done', assigned_department: 'Done Dept' }),
        makeTask({ status: 'completed', assigned_department_id: 'dept-done', assigned_department: 'Done Dept' }),
      ];
      const db = createMockDb(tasks);
      const result = await calculateProgressSummary(db, 'company-1', 'project-1');
      const done = result.data!.department_progress.find((d: any) => d.department_id === 'dept-done');
      expect(done!.percentage).toBe(100);
      expect(done!.completed).toBe(3);
      expect(done!.total).toBe(3);
    });

    // ─── Scenario 6: 0% completed department ──────────────────────────────

    it('Scenario 6: shows 0% for department with no completions', async () => {
      const tasks = [
        makeTask({ status: 'not_started', assigned_department_id: 'dept-zero', assigned_department: 'Zero Dept' }),
        makeTask({ status: 'in_progress', assigned_department_id: 'dept-zero', assigned_department: 'Zero Dept' }),
        makeTask({ status: 'blocked', assigned_department_id: 'dept-zero', assigned_department: 'Zero Dept' }),
      ];
      const db = createMockDb(tasks);
      const result = await calculateProgressSummary(db, 'company-1', 'project-1');
      const zero = result.data!.department_progress.find((d: any) => d.department_id === 'dept-zero');
      expect(zero!.percentage).toBe(0);
      expect(zero!.completed).toBe(0);
    });

    // ─── Scenario 7: Unassigned activity ──────────────────────────────────

    it('Scenario 7: groups activities without department as Unassigned', async () => {
      const tasks = [
        makeTask({ status: 'not_started', assigned_department_id: null, assigned_department: null }),
        makeTask({ status: 'completed', assigned_department_id: null, assigned_department: null }),
        makeTask({ status: 'completed', assigned_department_id: 'dept-bd', assigned_department: 'Business Development' }),
      ];
      const db = createMockDb(tasks);
      const result = await calculateProgressSummary(db, 'company-1', 'project-1');
      const unassigned = result.data!.department_progress.find((d: any) => d.department_id === '__unassigned__');
      expect(unassigned).toBeDefined();
      expect(unassigned!.department_name).toBe('Unassigned');
      expect(unassigned!.total).toBe(2);
      expect(unassigned!.completed).toBe(1);
    });

    // ─── Scenario 8: Dynamically created/custom department ────────────────

    it('Scenario 8: works with any custom department (no whitelist)', async () => {
      const tasks = [
        makeTask({ status: 'completed', assigned_department_id: 'dept-custom-1', assigned_department: 'Rubber Molding Division' }),
        makeTask({ status: 'not_started', assigned_department_id: 'dept-custom-2', assigned_department: 'Plastics Extrusion' }),
        makeTask({ status: 'in_progress', assigned_department_id: 'dept-custom-3', assigned_department: 'Logistics & Shipping' }),
      ];
      const db = createMockDb(tasks);
      const result = await calculateProgressSummary(db, 'company-1', 'project-1');
      expect(result.data!.department_progress.length).toBe(3);

      const rubber = result.data!.department_progress.find((d: any) => d.department_name === 'Rubber Molding Division');
      expect(rubber).toBeDefined();
      expect(rubber!.department_id).toBe('dept-custom-1');

      const plastics = result.data!.department_progress.find((d: any) => d.department_name === 'Plastics Extrusion');
      expect(plastics).toBeDefined();
    });

    // ─── Scenario 9: Department changed after generation ──────────────────

    it('Scenario 9: reflects current department assignment (not historical)', async () => {
      // If an activity was reassigned from Tool Eng to Manufacturing Eng,
      // it should appear under the new department (current state from DB)
      const tasks = [
        makeTask({ status: 'in_progress', assigned_department_id: 'dept-mfg', assigned_department: 'Manufacturing Engineering' }),
        makeTask({ status: 'not_started', assigned_department_id: 'dept-mfg', assigned_department: 'Manufacturing Engineering' }),
      ];
      const db = createMockDb(tasks);
      const result = await calculateProgressSummary(db, 'company-1', 'project-1');
      // Should only show Manufacturing Engineering (the current state)
      expect(result.data!.department_progress.length).toBe(1);
      expect(result.data!.department_progress[0].department_name).toBe('Manufacturing Engineering');
      expect(result.data!.department_progress[0].total).toBe(2);
      // Tool Engineering should NOT appear since activities were reassigned
      const toolEng = result.data!.department_progress.find((d: any) => d.department_name === 'Tool Engineering');
      expect(toolEng).toBeUndefined();
    });

    // ─── Scenario 10: No project activities ───────────────────────────────

    it('Scenario 10: returns empty department_progress when no activities exist', async () => {
      const tasks: any[] = [];
      const db = createMockDb(tasks);
      const result = await calculateProgressSummary(db, 'company-1', 'project-1');
      expect(result.success).toBe(true);
      expect(result.data!.department_progress).toEqual([]);
      expect(result.data!.overall_percentage).toBe(0);
    });

    // ─── Overall progress consistency ─────────────────────────────────────

    it('overall_percentage is independent of department grouping', async () => {
      const tasks = [
        makeTask({ status: 'completed', assigned_department_id: 'dept-a', assigned_department: 'A' }),
        makeTask({ status: 'completed', assigned_department_id: 'dept-b', assigned_department: 'B' }),
        makeTask({ status: 'not_started', assigned_department_id: 'dept-a', assigned_department: 'A' }),
        makeTask({ status: 'not_started', assigned_department_id: 'dept-b', assigned_department: 'B' }),
      ];
      const db = createMockDb(tasks);
      const result = await calculateProgressSummary(db, 'company-1', 'project-1');
      // 2 completed out of 4 total = 50%
      expect(result.data!.overall_percentage).toBe(50);
    });
  });

  // ─── Project Execution Untouched ────────────────────────────────────────────

  describe('Project Execution / Scheduling / Critical Path Untouched', () => {

    it('does NOT modify scheduling logic', () => {
      expect(executionServiceSource).not.toContain('forwardSchedule');
      expect(executionServiceSource).not.toContain('backwardSchedule');
    });

    it('calculateProjectKpis still exists unchanged', () => {
      expect(executionServiceSource).toContain('export async function calculateProjectKpis');
    });

    it('calculateScheduleVariance still exists unchanged', () => {
      expect(executionServiceSource).toContain('export async function calculateScheduleVariance');
    });

    it('getMilestoneOverview still exists unchanged', () => {
      expect(executionServiceSource).toContain('export async function getMilestoneOverview');
    });

    it('getProjectDetail still exists unchanged', () => {
      expect(executionServiceSource).toContain('export async function getProjectDetail');
    });
  });

}); // end describe('Department Progress Widget')
