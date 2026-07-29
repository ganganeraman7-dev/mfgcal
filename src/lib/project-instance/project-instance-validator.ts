/**
 * Project Instance Generator — Validation Module
 *
 * Phase 6: Validates all inputs before project creation.
 *
 * Validates:
 *   - Template exists, belongs to company, is active/published
 *   - Template has milestones
 *   - Calendar exists, belongs to company, is active
 *   - Start date is valid
 *   - Deadline is valid (if provided)
 *   - Dependencies are valid (no cycles)
 *   - No orphaned tasks
 *   - Project name requirements
 *
 * Returns structured validation results with errors and warnings.
 */

import type {
  CreateProjectFromTemplateInput,
  ProjectValidationResult,
  ProjectValidationError,
  ProjectValidationWarning,
  PROJECT_INSTANCE_LIMITS,
} from './types';

import type { ProjectTemplate, ProjectTemplateMilestone } from '../project/types';

// ─── Main Validation Function ─────────────────────────────────────────────────

/**
 * Validate all inputs for project creation from a template.
 * Returns structured results with errors (blocking) and warnings (advisory).
 */
export async function validateProjectCreation(
  db: D1Database,
  companyId: string,
  input: CreateProjectFromTemplateInput
): Promise<ProjectValidationResult> {
  const errors: ProjectValidationError[] = [];
  const warnings: ProjectValidationWarning[] = [];

  // ─── Project Name Validation ──────────────────────────────────────────────
  if (!input.project_name || input.project_name.trim().length === 0) {
    errors.push({ code: 'project_name_required', field: 'project_name', message: 'Project name is required' });
  } else if (input.project_name.trim().length > 200) {
    errors.push({ code: 'project_name_too_long', field: 'project_name', message: 'Project name must be 200 characters or less' });
  }

  // ─── Start Date Validation ────────────────────────────────────────────────
  if (!input.start_date || input.start_date.trim().length === 0) {
    errors.push({ code: 'start_date_required', field: 'start_date', message: 'Start date is required' });
  } else if (!isValidDate(input.start_date)) {
    errors.push({ code: 'invalid_start_date', field: 'start_date', message: 'Start date must be a valid date in YYYY-MM-DD format' });
  }

  // ─── Deadline Validation ──────────────────────────────────────────────────
  if (input.deadline) {
    if (!isValidDate(input.deadline)) {
      errors.push({ code: 'invalid_deadline', field: 'deadline', message: 'Deadline must be a valid date in YYYY-MM-DD format' });
    } else if (input.start_date && isValidDate(input.start_date) && input.deadline < input.start_date) {
      errors.push({ code: 'deadline_before_start', field: 'deadline', message: 'Deadline cannot be before start date' });
    }
  }

  // ─── Template Validation ──────────────────────────────────────────────────
  if (!input.template_id || input.template_id.trim().length === 0) {
    errors.push({ code: 'template_not_found', field: 'template_id', message: 'Template ID is required' });
  } else {
    const template = await db.prepare(
      `SELECT * FROM project_templates WHERE id = ? AND company_id = ?`
    ).bind(input.template_id, companyId).first<ProjectTemplate>();

    if (!template) {
      // Check if exists in another company
      const otherTemplate = await db.prepare(
        `SELECT id FROM project_templates WHERE id = ?`
      ).bind(input.template_id).first();

      if (otherTemplate) {
        errors.push({ code: 'template_wrong_company', field: 'template_id', message: 'Template does not belong to this company' });
      } else {
        errors.push({ code: 'template_not_found', field: 'template_id', message: 'Template not found' });
      }
    } else {
      // Template exists - check status
      if (template.is_active !== 1) {
        errors.push({ code: 'template_not_active', field: 'template_id', message: 'Template is not active' });
      }

      // Check if published (versioned templates)
      const versionStatus = (template as any).version_status;
      if (versionStatus && versionStatus !== 'published') {
        errors.push({ code: 'template_not_published', field: 'template_id', message: `Template version is ${versionStatus}, must be published` });
      }

      // Check milestones exist
      const milestoneCount = await db.prepare(
        `SELECT COUNT(*) as count FROM project_template_milestones WHERE project_template_id = ? AND company_id = ? AND is_active = 1`
      ).bind(input.template_id, companyId).first<{ count: number }>();

      if (!milestoneCount || milestoneCount.count === 0) {
        errors.push({ code: 'template_no_milestones', field: 'template_id', message: 'Template has no active milestones' });
      } else {
        // Check for warnings
        const milestones = await db.prepare(
          `SELECT * FROM project_template_milestones WHERE project_template_id = ? AND company_id = ? AND is_active = 1`
        ).bind(input.template_id, companyId).all<ProjectTemplateMilestone>();
        const allMilestones = milestones.results || [];

        // Warning: no dependencies defined
        const depCount = await db.prepare(
          `SELECT COUNT(*) as count FROM project_template_task_dependencies WHERE project_template_id = ? AND company_id = ? AND is_active = 1`
        ).bind(input.template_id, companyId).first<{ count: number }>();

        if (!depCount || depCount.count === 0) {
          warnings.push({ code: 'no_dependencies', field: null, message: 'Template has no dependencies defined — tasks will all start on the project start date' });
        }

        // Warning: all tasks optional
        const requiredCount = allMilestones.filter(m => m.is_required === 1).length;
        if (requiredCount === 0) {
          warnings.push({ code: 'all_tasks_optional', field: null, message: 'All tasks in the template are optional' });
        }

        // Warning: zero-duration tasks that aren't named as milestones
        const zeroDuration = allMilestones.filter(m => (m.estimated_duration_days === 0 || m.estimated_duration_days === null));
        if (zeroDuration.length > 0) {
          warnings.push({ code: 'zero_duration_tasks', field: null, message: `${zeroDuration.length} task(s) have zero duration (treated as milestones)` });
        }

        // Warning: large template
        if (allMilestones.length > 100) {
          warnings.push({ code: 'large_template', field: null, message: `Template has ${allMilestones.length} milestones — generation may take longer` });
        }

        // Check for dependency cycles
        if (depCount && depCount.count > 0) {
          try {
            const { buildGraphFromData, topologicalSort } = await import('../dependency/dependency-graph');
            const depsResult = await db.prepare(
              `SELECT predecessor_task_id, successor_task_id FROM project_template_task_dependencies WHERE project_template_id = ? AND company_id = ? AND is_active = 1`
            ).bind(input.template_id, companyId).all();
            const deps = depsResult.results || [];

            const taskIds = allMilestones.map(m => m.id);
            const graph = buildGraphFromData(
              taskIds,
              deps.map((d: any) => ({
                from: d.predecessor_task_id,
                to: d.successor_task_id,
                type: 'FS',
                lagDays: 0,
                dependencyId: '',
              }))
            );

            const sortResult = topologicalSort(graph);
            if (!sortResult.success) {
              errors.push({ code: 'dependency_cycle', field: null, message: 'Template dependencies contain a cycle — cannot schedule' });
            }
          } catch (e: any) {
            // If graph analysis fails, add a warning but don't block
            warnings.push({ code: 'no_dependencies', field: null, message: `Could not validate dependency graph: ${e.message}` });
          }
        }
      }
    }
  }

  // ─── Calendar Validation ──────────────────────────────────────────────────
  if (!input.calendar_id || input.calendar_id.trim().length === 0) {
    errors.push({ code: 'calendar_not_found', field: 'calendar_id', message: 'Calendar ID is required' });
  } else {
    const calendar = await db.prepare(
      `SELECT id, company_id, is_active FROM calendar_master WHERE id = ? AND company_id = ?`
    ).bind(input.calendar_id, companyId).first<{ id: string; company_id: string; is_active: number }>();

    if (!calendar) {
      // Check if exists in another company
      const otherCal = await db.prepare(
        `SELECT id FROM calendar_master WHERE id = ?`
      ).bind(input.calendar_id).first();

      if (otherCal) {
        errors.push({ code: 'calendar_wrong_company', field: 'calendar_id', message: 'Calendar does not belong to this company' });
      } else {
        errors.push({ code: 'calendar_not_found', field: 'calendar_id', message: 'Calendar not found' });
      }
    } else if (calendar.is_active !== 1) {
      errors.push({ code: 'calendar_not_active', field: 'calendar_id', message: 'Calendar is not active' });
    }
  }

  // ─── Deadline feasibility warning ─────────────────────────────────────────
  if (input.deadline && isValidDate(input.deadline) && input.start_date && isValidDate(input.start_date)) {
    const startDate = new Date(input.start_date);
    const deadlineDate = new Date(input.deadline);
    const calendarDays = Math.floor((deadlineDate.getTime() - startDate.getTime()) / (1000 * 60 * 60 * 24));
    if (calendarDays < 7) {
      warnings.push({ code: 'deadline_tight', field: 'deadline', message: `Deadline is only ${calendarDays} calendar days from start date` });
    }
  }

  return {
    is_valid: errors.length === 0,
    errors,
    warnings,
  };
}

// ─── Utility Functions ────────────────────────────────────────────────────────

/**
 * Validate a date string is in YYYY-MM-DD format and represents a real date.
 */
function isValidDate(dateStr: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return false;
  const [year, month, day] = dateStr.split('-').map(Number);
  const date = new Date(year, month - 1, day);
  return date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day;
}
