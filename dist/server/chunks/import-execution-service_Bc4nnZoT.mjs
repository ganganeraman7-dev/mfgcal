globalThis.process ??= {};
globalThis.process.env ??= {};
import { i as generateSchedule } from "./scheduling-engine_DHUlJ51J.mjs";
import { r as logAudit } from "./audit_BpYC0cKo.mjs";
import { d as updateImportResults, l as transitionImportStatus, r as getImportJob } from "./import-job-service_B8L_T1Sb.mjs";
//#region src/lib/timeplan-import/import-execution-service.ts
function generateId() {
	const bytes = crypto.getRandomValues(/* @__PURE__ */ new Uint8Array(21));
	return Array.from(bytes).map((b) => b.toString(36)).join("").slice(0, 21);
}
function nowISO() {
	return (/* @__PURE__ */ new Date()).toISOString().replace("T", " ").slice(0, 19);
}
/**
* Generate a task code for imported tasks.
* Format: IMP-{sequenceNo} (padded to 3 digits)
*/
function generateTaskCode(sequenceNo) {
	return `IMP-${String(sequenceNo).padStart(3, "0")}`;
}
/**
* Execute an import — write the canonical timeplan into project_tasks.
*
* This function performs the actual database writes and is called
* only after the user has reviewed the preview and confirmed.
*
* Transaction Safety (TPI-2 Hardening):
*   D1's db.batch() executes all statements in a single implicit transaction.
*   If any statement fails, the entire batch is rolled back.
*   We batch all core writes (tasks + dependencies + milestones) together
*   to guarantee atomicity. If the batch fails, no partial import exists.
*
*   Scheduling updates and metadata are in a separate follow-up batch
*   because they are non-critical and can be retried.
*
*   If the import batch fails, the import_id on cleanup allows identification
*   of any orphaned records (should not happen with batch guarantee).
*/
async function executeImport(db, timeplan, options) {
	const { importId, projectId, companyId, userId, userEmail, calendarId, projectStartDate, projectDeadline, runScheduling = true, ipAddress } = options;
	const now = nowISO();
	const warnings = [];
	if (!await db.prepare(`SELECT id, project_number FROM projects WHERE id = ? AND company_id = ?`).bind(projectId, companyId).first()) return {
		success: false,
		error: "Project not found or access denied"
	};
	await logAudit(db, {
		userId,
		userEmail,
		action: "timeplan_import.confirmed",
		entityType: "timeplan_import",
		entityId: importId,
		newValue: {
			project_id: projectId,
			source_format: timeplan.source.format,
			file_name: timeplan.source.fileName,
			tasks_count: timeplan.items.length,
			dependencies_count: timeplan.dependencies.length
		},
		ipAddress: ipAddress || "unknown"
	});
	let sequenceBase = (await db.prepare(`SELECT COALESCE(MAX(sequence_no), 0) as max_seq FROM project_tasks WHERE project_id = ? AND company_id = ?`).bind(projectId, companyId).first())?.max_seq ?? 0;
	const canonicalToTaskId = /* @__PURE__ */ new Map();
	const createdTasks = [];
	const taskStatements = [];
	let itemsSkipped = 0;
	for (let i = 0; i < timeplan.items.length; i++) {
		const item = timeplan.items[i];
		const taskId = generateId();
		canonicalToTaskId.set(item.canonicalId, taskId);
		sequenceBase++;
		const sequenceNo = sequenceBase;
		const sortOrder = sequenceNo * 10;
		const taskCode = generateTaskCode(sequenceNo);
		const status = item.status || "not_started";
		const isMilestone = item.itemType === "MILESTONE" ? 1 : 0;
		let parentTaskId = null;
		if (item.parentCanonicalId) {
			parentTaskId = canonicalToTaskId.get(item.parentCanonicalId) || null;
			if (!parentTaskId) warnings.push(`Parent not found for task "${item.name}" (parent: ${item.parentCanonicalId}). Placed at root level.`);
		}
		const duration = item.itemType === "MILESTONE" ? 0 : item.itemType === "SUMMARY_TASK" ? 0 : item.durationDays ?? 0;
		taskStatements.push(db.prepare(`
        INSERT INTO project_tasks (
          id, company_id, project_id, task_code, task_name, description,
          sequence_no, sort_order, category, is_milestone,
          estimated_duration_days, planned_start, planned_finish,
          status, priority, progress_percentage,
          parent_task_id, activity_source,
          external_source, external_task_id, import_id,
          is_critical, total_float, free_float,
          early_start_offset, early_finish_offset, late_start_offset, late_finish_offset,
          constraint_type, constraint_date,
          baseline_start, baseline_finish, baseline_duration,
          created_by, updated_by, created_at, updated_at
        ) VALUES (
          ?, ?, ?, ?, ?, ?,
          ?, ?, ?, ?,
          ?, ?, ?,
          ?, ?, ?,
          ?, 'imported',
          ?, ?, ?,
          0, 0, 0,
          0, 0, 0, 0,
          ?, ?,
          ?, ?, ?,
          ?, ?, ?, ?
        )
      `).bind(taskId, companyId, projectId, taskCode, item.name, item.description || null, sequenceNo, sortOrder, item.category || null, isMilestone, duration, item.startDate || null, item.finishDate || null, status, item.priority || "medium", item.percentComplete ?? 0, parentTaskId, item.externalSource, item.externalTaskId, importId, item.constraintType || "none", item.constraintDate || null, item.baseline?.baselineStart || null, item.baseline?.baselineFinish || null, item.baseline?.baselineDurationDays || null, userId, userId, now, now));
		createdTasks.push({
			id: taskId,
			name: item.name,
			duration,
			isMilestone: isMilestone === 1
		});
	}
	const depStatements = [];
	let dependenciesCreated = 0;
	for (const dep of timeplan.dependencies) {
		const predecessorId = canonicalToTaskId.get(dep.predecessorCanonicalId);
		const successorId = canonicalToTaskId.get(dep.successorCanonicalId);
		if (!predecessorId || !successorId) {
			warnings.push(`Skipping dependency: predecessor (${dep.predecessorCanonicalId}) or successor (${dep.successorCanonicalId}) not found`);
			continue;
		}
		const depId = generateId();
		depStatements.push(db.prepare(`
        INSERT INTO project_task_dependencies (
          id, company_id, project_id,
          predecessor_task_id, successor_task_id,
          dependency_type, lag_days,
          created_by, updated_by, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).bind(depId, companyId, projectId, predecessorId, successorId, dep.type, dep.lagDays, userId, userId, now, now));
		dependenciesCreated++;
	}
	const milestoneStatements = [];
	let milestonesCreated = 0;
	for (const item of timeplan.items) {
		if (item.itemType !== "MILESTONE") continue;
		const taskId = canonicalToTaskId.get(item.canonicalId);
		if (!taskId) continue;
		const milestoneId = generateId();
		const plannedDate = item.startDate || item.finishDate || null;
		milestoneStatements.push(db.prepare(`
        INSERT INTO project_milestones (
          id, company_id, project_id, task_id,
          milestone_name, planned_date, status, is_critical,
          created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, 'pending', 0, ?, ?)
      `).bind(milestoneId, companyId, projectId, taskId, item.name, plannedDate, now, now));
		milestonesCreated++;
	}
	const coreStatements = [
		...taskStatements,
		...depStatements,
		...milestoneStatements
	];
	if (coreStatements.length > 0) try {
		await db.batch(coreStatements);
	} catch (err) {
		return {
			success: false,
			error: `Import batch failed (atomic rollback — no data written): ${err.message || "unknown error"}`
		};
	}
	let schedulingCompleted = false;
	if (runScheduling && createdTasks.length > 0 && calendarId) try {
		const scheduleResult = await generateSchedule(db, {
			template_id: importId,
			company_id: companyId,
			calendar_id: calendarId,
			tasks: createdTasks.map((t) => ({
				id: t.id,
				name: t.name,
				duration: t.duration,
				is_milestone: t.isMilestone
			})),
			dependencies: timeplan.dependencies.filter((d) => canonicalToTaskId.has(d.predecessorCanonicalId) && canonicalToTaskId.has(d.successorCanonicalId)).map((d) => ({
				id: generateId(),
				predecessor_id: canonicalToTaskId.get(d.predecessorCanonicalId),
				successor_id: canonicalToTaskId.get(d.successorCanonicalId),
				type: d.type,
				lag_days: d.lagDays
			})),
			start_date: projectStartDate,
			deadline: projectDeadline
		});
		if (scheduleResult.success && scheduleResult.data) {
			const scheduleUpdateStatements = [];
			for (const scheduledTask of scheduleResult.data.tasks) {
				scheduleUpdateStatements.push(db.prepare(`
              UPDATE project_tasks
              SET planned_start = ?, planned_finish = ?, is_critical = ?,
                  total_float = ?, free_float = ?, updated_at = ?
              WHERE id = ? AND company_id = ?
            `).bind(scheduledTask.early_start, scheduledTask.early_finish, scheduledTask.is_critical ? 1 : 0, scheduledTask.total_float, scheduledTask.free_float, now, scheduledTask.id, companyId));
				scheduleUpdateStatements.push(db.prepare(`
              UPDATE project_milestones SET planned_date = ?, is_critical = ?, updated_at = ?
              WHERE task_id = ? AND company_id = ?
            `).bind(scheduledTask.early_start, scheduledTask.is_critical ? 1 : 0, now, scheduledTask.id, companyId));
			}
			if (scheduleUpdateStatements.length > 0) await db.batch(scheduleUpdateStatements);
			schedulingCompleted = true;
		} else warnings.push(`Scheduling engine completed with issues: ${scheduleResult.error || "unknown"}`);
	} catch (err) {
		warnings.push(`Scheduling engine failed: ${err.message || "unknown error"}`);
	}
	const metadataStatements = [];
	if (timeplan.project.externalProjectId) metadataStatements.push(db.prepare(`
        UPDATE projects
        SET external_source = ?, external_project_id = ?, import_id = ?, updated_at = ?
        WHERE id = ? AND company_id = ?
      `).bind(timeplan.source.format, timeplan.project.externalProjectId, importId, now, projectId, companyId));
	const totalTasks = await db.prepare(`SELECT COUNT(*) as count FROM project_tasks WHERE project_id = ? AND company_id = ?`).bind(projectId, companyId).first();
	if (totalTasks) metadataStatements.push(db.prepare(`
        UPDATE projects SET total_tasks = ?, updated_at = ? WHERE id = ? AND company_id = ?
      `).bind(totalTasks.count, now, projectId, companyId));
	metadataStatements.push(db.prepare(`
      INSERT INTO project_timeline_events (
        id, company_id, project_id, event_type, title, description,
        performed_by, performed_at, metadata
      ) VALUES (?, ?, ?, 'timeplan_imported', ?, ?, ?, ?, ?)
    `).bind(generateId(), companyId, projectId, `Timeplan imported from ${timeplan.source.fileName}`, `Imported ${createdTasks.length} tasks, ${dependenciesCreated} dependencies, ${milestonesCreated} milestones from ${timeplan.source.format} source.`, userId, now, JSON.stringify({
		import_id: importId,
		source_format: timeplan.source.format,
		file_name: timeplan.source.fileName,
		tasks_created: createdTasks.length,
		dependencies_created: dependenciesCreated,
		milestones_created: milestonesCreated,
		scheduling_completed: schedulingCompleted
	})));
	if (metadataStatements.length > 0) try {
		await db.batch(metadataStatements);
	} catch (err) {
		warnings.push(`Metadata/timeline update failed: ${err.message || "unknown"}. Core import data is intact.`);
	}
	await logAudit(db, {
		userId,
		userEmail,
		action: "timeplan_import.completed",
		entityType: "timeplan_import",
		entityId: importId,
		newValue: {
			project_id: projectId,
			source_format: timeplan.source.format,
			file_name: timeplan.source.fileName,
			tasks_created: createdTasks.length,
			dependencies_created: dependenciesCreated,
			milestones_created: milestonesCreated
		},
		ipAddress: ipAddress || "unknown"
	});
	const taskIdMap = {};
	for (const [canonicalId, taskId] of canonicalToTaskId) taskIdMap[canonicalId] = taskId;
	return {
		success: true,
		data: {
			tasksCreated: createdTasks.length,
			dependenciesCreated,
			milestonesCreated,
			itemsSkipped,
			schedulingCompleted,
			taskIdMap,
			warnings
		}
	};
}
/**
* TPI-6: Execute a confirmed timeplan import — production entry point.
*
* This wrapper performs ALL precondition checks, acquires the concurrency lock
* via atomic state transition (ready → importing), then delegates to executeImport().
*
* Concurrency Safety:
*   The transitionImportStatus(db, companyId, importId, 'importing') call uses
*   optimistic concurrency (WHERE status = 'ready'). If another request already
*   moved the job to 'importing' or 'completed', the transition fails and this
*   function returns an error. This is the idempotency guard.
*
* Failure Handling:
*   If executeImport() throws or returns an error, the job is transitioned to 'failed'
*   and the failure reason is stored. Because executeImport() uses db.batch() for
*   core writes, a failure results in zero partial data (atomic rollback by D1).
*/
async function executeTimeplanImport(db, params) {
	const { importId, companyId, projectId, userId, userEmail, ipAddress } = params;
	const startTime = Date.now();
	try {
		const jobResult = await getImportJob(db, companyId, importId);
		if (!jobResult.success) return {
			success: false,
			error: `Import not found: ${jobResult.error}`
		};
		const job = jobResult.data;
		if (job.status !== "ready") return {
			success: false,
			error: `Import is in '${job.status}' state, expected 'ready'. Cannot execute.`
		};
		const project = await db.prepare(`SELECT id, calendar_id, planned_start_date, deadline FROM projects WHERE id = ? AND company_id = ?`).bind(projectId, companyId).first();
		if (!project) return {
			success: false,
			error: "Project not found or does not belong to this company."
		};
		if (!job.transformed_snapshot) return {
			success: false,
			error: "No transformed snapshot available. Validation must be completed first."
		};
		let timeplan;
		try {
			timeplan = JSON.parse(job.transformed_snapshot);
		} catch {
			return {
				success: false,
				error: "Failed to parse transformed snapshot. Data may be corrupted."
			};
		}
		if (job.validation_result) try {
			const valResult = JSON.parse(job.validation_result);
			if (!valResult.valid && valResult.errors && valResult.errors.length > 0) return {
				success: false,
				error: `Import has validation errors (${valResult.errors.length} error(s)). Cannot execute an invalid import.`
			};
		} catch {}
		const transitionResult = await transitionImportStatus(db, companyId, importId, "importing");
		if (!transitionResult.success) return {
			success: false,
			error: `Concurrent execution detected or state changed: ${transitionResult.error}`
		};
		await logAudit(db, {
			userId,
			userEmail,
			action: "timeplan_import.execution_started",
			entityType: "timeplan_import",
			entityId: importId,
			newValue: {
				project_id: projectId,
				tasks_count: timeplan.items.length,
				dependencies_count: timeplan.dependencies.length
			},
			ipAddress
		});
		const calendarId = project.calendar_id || "default";
		const projectStartDate = project.planned_start_date || (/* @__PURE__ */ new Date()).toISOString().slice(0, 10);
		const execResult = await executeImport(db, timeplan, {
			importId,
			projectId,
			companyId,
			userId,
			userEmail,
			calendarId,
			projectStartDate,
			projectDeadline: project.deadline || void 0,
			runScheduling: true,
			ipAddress
		});
		if (!execResult.success) {
			await transitionImportStatus(db, companyId, importId, "failed", execResult.error);
			await logAudit(db, {
				userId,
				userEmail,
				action: "timeplan_import.execution_failed",
				entityType: "timeplan_import",
				entityId: importId,
				newValue: {
					reason: execResult.error,
					duration_ms: Date.now() - startTime
				},
				ipAddress
			});
			return {
				success: false,
				error: execResult.error || "Import execution failed."
			};
		}
		const executionData = execResult.data;
		const completedAt = (/* @__PURE__ */ new Date()).toISOString();
		await transitionImportStatus(db, companyId, importId, "completed");
		await updateImportResults(db, companyId, importId, {
			records_created: executionData.tasksCreated + executionData.dependenciesCreated + executionData.milestonesCreated,
			records_updated: 0,
			records_skipped: executionData.itemsSkipped,
			warning_count: executionData.warnings.length,
			error_count: 0
		});
		await logAudit(db, {
			userId,
			userEmail,
			action: "timeplan_import.execution_completed",
			entityType: "timeplan_import",
			entityId: importId,
			newValue: {
				project_id: projectId,
				tasks_created: executionData.tasksCreated,
				dependencies_created: executionData.dependenciesCreated,
				milestones_created: executionData.milestonesCreated,
				scheduling_completed: executionData.schedulingCompleted,
				duration_ms: Date.now() - startTime
			},
			ipAddress
		});
		const summaryTasksCreated = timeplan.items.filter((i) => i.itemType === "SUMMARY_TASK").length;
		const resourceCount = timeplan.resources ? timeplan.resources.length : 0;
		return {
			success: true,
			data: {
				importId,
				projectId,
				companyId,
				tasksCreated: executionData.tasksCreated,
				summaryTasksCreated,
				milestonesCreated: executionData.milestonesCreated,
				dependenciesCreated: executionData.dependenciesCreated,
				resourceCount,
				executionDurationMs: Date.now() - startTime,
				snapshotIdentity: `${timeplan.source.format}:${timeplan.source.fileName}`,
				completedAt,
				schedulingCompleted: executionData.schedulingCompleted,
				warnings: executionData.warnings
			}
		};
	} catch (err) {
		const errorMessage = err.message || "Unexpected error during import execution";
		try {
			await transitionImportStatus(db, companyId, importId, "failed", errorMessage);
			await logAudit(db, {
				userId,
				userEmail,
				action: "timeplan_import.execution_failed",
				entityType: "timeplan_import",
				entityId: importId,
				newValue: {
					reason: errorMessage,
					duration_ms: Date.now() - startTime,
					unexpected: true
				},
				ipAddress
			});
		} catch {
			console.error("[TPI-6] Critical: failed to record failure state for import", importId, err);
		}
		return {
			success: false,
			error: errorMessage
		};
	}
}
//#endregion
export { executeTimeplanImport };
