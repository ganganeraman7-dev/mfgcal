globalThis.process ??= {};
globalThis.process.env ??= {};
//#region src/lib/project-instance/project-instance-validator.ts
/**
* Validate all inputs for project creation from a template.
* Returns structured results with errors (blocking) and warnings (advisory).
*/
async function validateProjectCreation(db, companyId, input) {
	const errors = [];
	const warnings = [];
	if (!input.project_name || input.project_name.trim().length === 0) errors.push({
		code: "project_name_required",
		field: "project_name",
		message: "Project name is required"
	});
	else if (input.project_name.trim().length > 200) errors.push({
		code: "project_name_too_long",
		field: "project_name",
		message: "Project name must be 200 characters or less"
	});
	if (!input.start_date || input.start_date.trim().length === 0) errors.push({
		code: "start_date_required",
		field: "start_date",
		message: "Start date is required"
	});
	else if (!isValidDate(input.start_date)) errors.push({
		code: "invalid_start_date",
		field: "start_date",
		message: "Start date must be a valid date in YYYY-MM-DD format"
	});
	if (input.deadline) {
		if (!isValidDate(input.deadline)) errors.push({
			code: "invalid_deadline",
			field: "deadline",
			message: "Deadline must be a valid date in YYYY-MM-DD format"
		});
		else if (input.start_date && isValidDate(input.start_date) && input.deadline < input.start_date) errors.push({
			code: "deadline_before_start",
			field: "deadline",
			message: "Deadline cannot be before start date"
		});
	}
	if (!input.template_id || input.template_id.trim().length === 0) errors.push({
		code: "template_not_found",
		field: "template_id",
		message: "Template ID is required"
	});
	else {
		const template = await db.prepare(`SELECT * FROM project_templates WHERE id = ? AND company_id = ?`).bind(input.template_id, companyId).first();
		if (!template) if (await db.prepare(`SELECT id FROM project_templates WHERE id = ?`).bind(input.template_id).first()) errors.push({
			code: "template_wrong_company",
			field: "template_id",
			message: "Template does not belong to this company"
		});
		else errors.push({
			code: "template_not_found",
			field: "template_id",
			message: "Template not found"
		});
		else {
			if (template.is_active !== 1) errors.push({
				code: "template_not_active",
				field: "template_id",
				message: "Template is not active"
			});
			const versionStatus = template.version_status;
			if (versionStatus && versionStatus !== "published") errors.push({
				code: "template_not_published",
				field: "template_id",
				message: `Template version is ${versionStatus}, must be published`
			});
			const milestoneCount = await db.prepare(`SELECT COUNT(*) as count FROM project_template_milestones WHERE project_template_id = ? AND company_id = ? AND is_active = 1`).bind(input.template_id, companyId).first();
			if (!milestoneCount || milestoneCount.count === 0) errors.push({
				code: "template_no_milestones",
				field: "template_id",
				message: "Template has no active milestones"
			});
			else {
				const allMilestones = (await db.prepare(`SELECT * FROM project_template_milestones WHERE project_template_id = ? AND company_id = ? AND is_active = 1`).bind(input.template_id, companyId).all()).results || [];
				const depCount = await db.prepare(`SELECT COUNT(*) as count FROM project_template_task_dependencies WHERE project_template_id = ? AND company_id = ? AND is_active = 1`).bind(input.template_id, companyId).first();
				if (!depCount || depCount.count === 0) warnings.push({
					code: "no_dependencies",
					field: null,
					message: "Template has no dependencies defined — tasks will all start on the project start date"
				});
				if (allMilestones.filter((m) => m.is_required === 1).length === 0) warnings.push({
					code: "all_tasks_optional",
					field: null,
					message: "All tasks in the template are optional"
				});
				const zeroDuration = allMilestones.filter((m) => m.estimated_duration_days === 0 || m.estimated_duration_days === null);
				if (zeroDuration.length > 0) warnings.push({
					code: "zero_duration_tasks",
					field: null,
					message: `${zeroDuration.length} task(s) have zero duration (treated as milestones)`
				});
				if (allMilestones.length > 100) warnings.push({
					code: "large_template",
					field: null,
					message: `Template has ${allMilestones.length} milestones — generation may take longer`
				});
				if (depCount && depCount.count > 0) try {
					const { buildGraphFromData, topologicalSort } = await import("./dependency-graph_CprdKplO.mjs").then((n) => n.n);
					const deps = (await db.prepare(`SELECT predecessor_task_id, successor_task_id FROM project_template_task_dependencies WHERE project_template_id = ? AND company_id = ? AND is_active = 1`).bind(input.template_id, companyId).all()).results || [];
					if (!topologicalSort(buildGraphFromData(allMilestones.map((m) => m.id), deps.map((d) => ({
						from: d.predecessor_task_id,
						to: d.successor_task_id,
						type: "FS",
						lagDays: 0,
						dependencyId: ""
					})))).success) errors.push({
						code: "dependency_cycle",
						field: null,
						message: "Template dependencies contain a cycle — cannot schedule"
					});
				} catch (e) {
					warnings.push({
						code: "no_dependencies",
						field: null,
						message: `Could not validate dependency graph: ${e.message}`
					});
				}
			}
		}
	}
	if (!input.calendar_id || input.calendar_id.trim().length === 0) errors.push({
		code: "calendar_not_found",
		field: "calendar_id",
		message: "Calendar ID is required"
	});
	else {
		const calendar = await db.prepare(`SELECT id, company_id, is_active FROM calendar_master WHERE id = ? AND company_id = ?`).bind(input.calendar_id, companyId).first();
		if (!calendar) if (await db.prepare(`SELECT id FROM calendar_master WHERE id = ?`).bind(input.calendar_id).first()) errors.push({
			code: "calendar_wrong_company",
			field: "calendar_id",
			message: "Calendar does not belong to this company"
		});
		else errors.push({
			code: "calendar_not_found",
			field: "calendar_id",
			message: "Calendar not found"
		});
		else if (calendar.is_active !== 1) errors.push({
			code: "calendar_not_active",
			field: "calendar_id",
			message: "Calendar is not active"
		});
	}
	if (input.deadline && isValidDate(input.deadline) && input.start_date && isValidDate(input.start_date)) {
		const startDate = new Date(input.start_date);
		const deadlineDate = new Date(input.deadline);
		const calendarDays = Math.floor((deadlineDate.getTime() - startDate.getTime()) / (1e3 * 60 * 60 * 24));
		if (calendarDays < 7) warnings.push({
			code: "deadline_tight",
			field: "deadline",
			message: `Deadline is only ${calendarDays} calendar days from start date`
		});
	}
	return {
		is_valid: errors.length === 0,
		errors,
		warnings
	};
}
/**
* Validate a date string is in YYYY-MM-DD format and represents a real date.
*/
function isValidDate(dateStr) {
	if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return false;
	const [year, month, day] = dateStr.split("-").map(Number);
	const date = new Date(year, month - 1, day);
	return date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day;
}
//#endregion
export { validateProjectCreation };
