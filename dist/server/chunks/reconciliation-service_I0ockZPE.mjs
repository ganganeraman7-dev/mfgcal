globalThis.process ??= {};
globalThis.process.env ??= {};
import { r as logAudit } from "./audit_BpYC0cKo.mjs";
import { r as getImportJob } from "./import-job-service_B8L_T1Sb.mjs";
//#region src/lib/timeplan-import/reconciliation-engine.ts
/**
* Run the deterministic reconciliation engine.
*
* Given the same inputs, this function ALWAYS produces the same output.
* No randomness, no timestamps in comparison logic, no AI/fuzzy matching.
*/
function reconcile(input) {
	const { projectId, importId, incoming, existingTasks, existingDependencies, baseline, baselineImportId } = input;
	const source = incoming.source.format;
	const warnings = [];
	const existingByExternalId = /* @__PURE__ */ new Map();
	const existingById = /* @__PURE__ */ new Map();
	for (const task of existingTasks) {
		existingById.set(task.id, task);
		if (task.external_source && task.external_task_id) {
			const key = buildExternalKey(task.external_source, task.external_task_id);
			if (existingByExternalId.has(key)) warnings.push({
				code: "DUPLICATE_EXTERNAL_ID_EXISTING",
				message: `Duplicate external identity in existing tasks: ${key}`,
				relatedId: task.id
			});
			existingByExternalId.set(key, task);
		}
	}
	const incomingByCanonicalId = /* @__PURE__ */ new Map();
	const incomingByExternalId = /* @__PURE__ */ new Map();
	for (const item of incoming.items) {
		incomingByCanonicalId.set(item.canonicalId, item);
		const key = buildExternalKey(item.externalSource, item.externalTaskId);
		if (incomingByExternalId.has(key)) warnings.push({
			code: "DUPLICATE_EXTERNAL_ID_INCOMING",
			message: `Duplicate external identity in incoming timeplan: ${key} (task: ${item.name})`,
			relatedId: item.canonicalId
		});
		incomingByExternalId.set(key, item);
	}
	const baselineByExternalId = /* @__PURE__ */ new Map();
	if (baseline) for (const item of baseline.items) {
		const key = buildExternalKey(item.externalSource, item.externalTaskId);
		baselineByExternalId.set(key, item);
	}
	const threeWayAvailable = baseline !== null && baselineByExternalId.size > 0;
	const items = [];
	const matchedExistingIds = /* @__PURE__ */ new Set();
	for (let i = 0; i < incoming.items.length; i++) {
		const item = incoming.items[i];
		const externalKey = buildExternalKey(item.externalSource, item.externalTaskId);
		if (!item.externalTaskId || !item.externalSource) {
			items.push({
				action: "UNMATCHED",
				canonicalId: item.canonicalId,
				existingTaskId: null,
				externalSource: item.externalSource || null,
				externalTaskId: item.externalTaskId || null,
				taskName: item.name,
				itemType: item.itemType,
				changedFields: [],
				reason: "Missing external identity (external_source or external_task_id)",
				sourceSequence: i
			});
			continue;
		}
		const existingMatch = existingByExternalId.get(externalKey);
		if (!existingMatch) {
			items.push({
				action: "CREATE",
				canonicalId: item.canonicalId,
				existingTaskId: null,
				externalSource: item.externalSource,
				externalTaskId: item.externalTaskId,
				taskName: item.name,
				itemType: item.itemType,
				changedFields: [],
				reason: "No existing task matches this external identity",
				sourceSequence: i,
				parentCanonicalId: item.parentCanonicalId
			});
			continue;
		}
		matchedExistingIds.add(existingMatch.id);
		const comparison = compareFields(item, existingMatch, threeWayAvailable ? baselineByExternalId.get(externalKey) : null);
		if (comparison.hasConflict) items.push({
			action: "CONFLICT",
			canonicalId: item.canonicalId,
			existingTaskId: existingMatch.id,
			externalSource: item.externalSource,
			externalTaskId: item.externalTaskId,
			taskName: item.name,
			itemType: item.itemType,
			changedFields: comparison.changes,
			reason: comparison.conflictReason || "Manual modification conflicts with incoming change",
			sourceSequence: i,
			parentCanonicalId: item.parentCanonicalId,
			existingParentTaskId: existingMatch.parent_task_id,
			parentChanged: comparison.parentChanged
		});
		else if (comparison.changes.length === 0 && !comparison.parentChanged) items.push({
			action: "UNCHANGED",
			canonicalId: item.canonicalId,
			existingTaskId: existingMatch.id,
			externalSource: item.externalSource,
			externalTaskId: item.externalTaskId,
			taskName: item.name,
			itemType: item.itemType,
			changedFields: [],
			reason: "All reconcilable fields are equivalent",
			sourceSequence: i,
			parentCanonicalId: item.parentCanonicalId,
			existingParentTaskId: existingMatch.parent_task_id,
			parentChanged: false
		});
		else items.push({
			action: "UPDATE",
			canonicalId: item.canonicalId,
			existingTaskId: existingMatch.id,
			externalSource: item.externalSource,
			externalTaskId: item.externalTaskId,
			taskName: item.name,
			itemType: item.itemType,
			changedFields: comparison.changes,
			reason: `${comparison.changes.length} field(s) changed${comparison.parentChanged ? " + hierarchy change" : ""}`,
			sourceSequence: i,
			parentCanonicalId: item.parentCanonicalId,
			existingParentTaskId: existingMatch.parent_task_id,
			parentChanged: comparison.parentChanged
		});
	}
	for (const existingTask of existingTasks) {
		if (matchedExistingIds.has(existingTask.id)) continue;
		if (existingTask.activity_source === "imported" && existingTask.external_source === source && existingTask.external_source !== null && existingTask.external_task_id !== null) {
			const externalKey = buildExternalKey(existingTask.external_source, existingTask.external_task_id);
			if (!incomingByExternalId.has(externalKey)) items.push({
				action: "REMOVE",
				canonicalId: null,
				existingTaskId: existingTask.id,
				externalSource: existingTask.external_source,
				externalTaskId: existingTask.external_task_id,
				taskName: existingTask.task_name,
				itemType: existingTask.is_milestone ? "MILESTONE" : "TASK",
				changedFields: [],
				reason: "Existing imported task no longer present in source",
				sourceSequence: existingTask.sequence_no + 1e5,
				existingParentTaskId: existingTask.parent_task_id
			});
		}
	}
	const dependencyChanges = reconcileDependencies(incoming, existingDependencies, existingTasks, existingByExternalId, incomingByCanonicalId, source, warnings);
	items.sort((a, b) => {
		const actionOrder = {
			CONFLICT: 0,
			CREATE: 1,
			UPDATE: 2,
			REMOVE: 3,
			UNCHANGED: 4,
			UNMATCHED: 5
		};
		const orderDiff = actionOrder[a.action] - actionOrder[b.action];
		if (orderDiff !== 0) return orderDiff;
		return a.sourceSequence - b.sourceSequence;
	});
	const conflicts = items.filter((i) => i.action === "CONFLICT");
	const hierarchyChanges = items.filter((i) => i.parentChanged === true).length;
	return {
		projectId,
		importId,
		source,
		status: "generated",
		summary: {
			totalItems: items.length,
			newTasks: items.filter((i) => i.action === "CREATE").length,
			modifiedTasks: items.filter((i) => i.action === "UPDATE").length,
			unchangedTasks: items.filter((i) => i.action === "UNCHANGED").length,
			removedCandidates: items.filter((i) => i.action === "REMOVE").length,
			unmatchedTasks: items.filter((i) => i.action === "UNMATCHED").length,
			conflicts: conflicts.length,
			dependenciesAdded: dependencyChanges.filter((d) => d.action === "ADD").length,
			dependenciesRemoved: dependencyChanges.filter((d) => d.action === "REMOVE").length,
			dependenciesModified: dependencyChanges.filter((d) => d.action === "UPDATE").length,
			dependenciesUnchanged: dependencyChanges.filter((d) => d.action === "UNCHANGED").length,
			hierarchyChanges,
			hasBlockingConflicts: conflicts.length > 0
		},
		items,
		dependencyChanges,
		conflicts,
		warnings,
		threeWayComparison: threeWayAvailable,
		baselineImportId,
		generatedAt: (/* @__PURE__ */ new Date()).toISOString(),
		version: 1
	};
}
/**
* Compare an incoming item against the existing task record.
* Optionally uses baseline for three-way conflict detection.
*/
function compareFields(incoming, existing, baseline) {
	const changes = [];
	let hasConflict = false;
	let conflictReason = null;
	const comparisons = [
		{
			field: "name",
			incomingVal: incoming.name,
			existingVal: existing.task_name,
			baselineVal: baseline?.name
		},
		{
			field: "startDate",
			incomingVal: incoming.startDate || null,
			existingVal: existing.planned_start || null,
			baselineVal: baseline?.startDate || null,
			normalize: normalizeDate
		},
		{
			field: "finishDate",
			incomingVal: incoming.finishDate || null,
			existingVal: existing.planned_finish || null,
			baselineVal: baseline?.finishDate || null,
			normalize: normalizeDate
		},
		{
			field: "durationDays",
			incomingVal: incoming.durationDays ?? 0,
			existingVal: existing.estimated_duration_days,
			baselineVal: baseline?.durationDays ?? 0,
			normalize: normalizeNumber
		},
		{
			field: "percentComplete",
			incomingVal: incoming.percentComplete ?? 0,
			existingVal: existing.progress_percentage,
			baselineVal: baseline?.percentComplete ?? 0,
			normalize: normalizeNumber
		},
		{
			field: "priority",
			incomingVal: incoming.priority || "medium",
			existingVal: existing.priority || "medium",
			baselineVal: baseline?.priority || "medium",
			normalize: normalizeString
		},
		{
			field: "status",
			incomingVal: incoming.status || "not_started",
			existingVal: existing.status || "not_started",
			baselineVal: baseline?.status || "not_started",
			normalize: normalizeString
		},
		{
			field: "itemType",
			incomingVal: incoming.itemType === "MILESTONE" ? true : false,
			existingVal: existing.is_milestone === 1,
			baselineVal: baseline ? baseline.itemType === "MILESTONE" : void 0
		},
		{
			field: "constraintType",
			incomingVal: incoming.constraintType || "none",
			existingVal: existing.constraint_type || "none",
			baselineVal: baseline?.constraintType || "none",
			normalize: normalizeString
		},
		{
			field: "constraintDate",
			incomingVal: incoming.constraintDate || null,
			existingVal: existing.constraint_date || null,
			baselineVal: baseline?.constraintDate || null,
			normalize: normalizeDate
		},
		{
			field: "description",
			incomingVal: incoming.description || null,
			existingVal: existing.description || null,
			baselineVal: baseline?.description || null,
			normalize: normalizeString
		},
		{
			field: "category",
			incomingVal: incoming.category || null,
			existingVal: existing.category || null,
			baselineVal: baseline?.category || null,
			normalize: normalizeString
		}
	];
	for (const comp of comparisons) {
		const normalize = comp.normalize || ((v) => v);
		const incomingNorm = normalize(comp.incomingVal);
		const existingNorm = normalize(comp.existingVal);
		const baselineNorm = comp.baselineVal !== void 0 ? normalize(comp.baselineVal) : void 0;
		if (!valuesEqual(incomingNorm, existingNorm)) {
			const change = {
				field: comp.field,
				oldValue: comp.existingVal,
				newValue: comp.incomingVal,
				baselineValue: comp.baselineVal
			};
			if (baseline !== null && baselineNorm !== void 0) {
				const baselineMatchesCurrent = valuesEqual(baselineNorm, existingNorm);
				const baselineMatchesIncoming = valuesEqual(baselineNorm, incomingNorm);
				if (!baselineMatchesCurrent && !baselineMatchesIncoming) {
					hasConflict = true;
					conflictReason = conflictReason || `Field "${comp.field}" modified both locally and in source`;
					change.isConflict = true;
				}
				if (!baselineMatchesCurrent && baselineMatchesIncoming) continue;
			}
			changes.push(change);
		}
	}
	const parentChanged = detectParentChange(incoming, existing, baseline);
	return {
		changes,
		hasConflict,
		conflictReason,
		parentChanged
	};
}
/**
* Detect if the parent relationship changed.
* Uses outline level + parentCanonicalId vs existing parent_task_id.
*/
function detectParentChange(incoming, existing, baseline) {
	if (!incoming.parentCanonicalId && !existing.parent_task_id) return false;
	if (!incoming.parentCanonicalId !== !existing.parent_task_id) return true;
	if (baseline) {
		if (incoming.parentCanonicalId !== baseline.parentCanonicalId) return true;
	}
	return false;
}
/**
* Reconcile dependencies between incoming and existing.
* Only compares dependencies that involve imported tasks (same source).
*/
function reconcileDependencies(incoming, existingDeps, existingTasks, existingByExternalId, incomingByCanonicalId, source, warnings) {
	const changes = [];
	const existingDepsByExternalPair = /* @__PURE__ */ new Map();
	const existingTaskById = /* @__PURE__ */ new Map();
	for (const task of existingTasks) existingTaskById.set(task.id, task);
	for (const dep of existingDeps) {
		const predTask = existingTaskById.get(dep.predecessor_task_id);
		const succTask = existingTaskById.get(dep.successor_task_id);
		if (predTask?.external_source === source && predTask?.external_task_id && succTask?.external_source === source && succTask?.external_task_id) {
			const key = buildDepKey(predTask.external_task_id, succTask.external_task_id);
			existingDepsByExternalPair.set(key, {
				...dep,
				predExtId: predTask.external_task_id,
				succExtId: succTask.external_task_id
			});
		}
	}
	const incomingDepsByExternalPair = /* @__PURE__ */ new Map();
	for (const dep of incoming.dependencies) {
		const predItem = incomingByCanonicalId.get(dep.predecessorCanonicalId);
		const succItem = incomingByCanonicalId.get(dep.successorCanonicalId);
		if (!predItem || !succItem) {
			warnings.push({
				code: "ORPHAN_DEPENDENCY_INCOMING",
				message: `Incoming dependency references unknown task(s): ${dep.predecessorCanonicalId} → ${dep.successorCanonicalId}`
			});
			continue;
		}
		const key = buildDepKey(predItem.externalTaskId, succItem.externalTaskId);
		if (incomingDepsByExternalPair.has(key)) continue;
		incomingDepsByExternalPair.set(key, {
			...dep,
			predExtId: predItem.externalTaskId,
			succExtId: succItem.externalTaskId
		});
	}
	const matchedExistingDepKeys = /* @__PURE__ */ new Set();
	for (const [key, incomingDep] of incomingDepsByExternalPair) {
		const existingDep = existingDepsByExternalPair.get(key);
		if (!existingDep) changes.push({
			action: "ADD",
			predecessorExternalId: incomingDep.predExtId,
			successorExternalId: incomingDep.succExtId,
			predecessorCanonicalId: incomingDep.predecessorCanonicalId,
			successorCanonicalId: incomingDep.successorCanonicalId,
			existingPredecessorId: null,
			existingSuccessorId: null,
			type: incomingDep.type,
			lagDays: incomingDep.lagDays,
			reason: "New dependency not present in current project"
		});
		else {
			matchedExistingDepKeys.add(key);
			const typeChanged = incomingDep.type !== existingDep.dependency_type;
			const lagChanged = incomingDep.lagDays !== existingDep.lag_days;
			if (typeChanged || lagChanged) changes.push({
				action: "UPDATE",
				predecessorExternalId: incomingDep.predExtId,
				successorExternalId: incomingDep.succExtId,
				predecessorCanonicalId: incomingDep.predecessorCanonicalId,
				successorCanonicalId: incomingDep.successorCanonicalId,
				existingPredecessorId: existingDep.predecessor_task_id,
				existingSuccessorId: existingDep.successor_task_id,
				type: incomingDep.type,
				oldType: existingDep.dependency_type,
				lagDays: incomingDep.lagDays,
				oldLagDays: existingDep.lag_days,
				reason: `${typeChanged ? "Type changed" : ""}${typeChanged && lagChanged ? " + " : ""}${lagChanged ? "Lag changed" : ""}`
			});
			else changes.push({
				action: "UNCHANGED",
				predecessorExternalId: incomingDep.predExtId,
				successorExternalId: incomingDep.succExtId,
				predecessorCanonicalId: incomingDep.predecessorCanonicalId,
				successorCanonicalId: incomingDep.successorCanonicalId,
				existingPredecessorId: existingDep.predecessor_task_id,
				existingSuccessorId: existingDep.successor_task_id,
				type: incomingDep.type,
				lagDays: incomingDep.lagDays,
				reason: "Dependency unchanged"
			});
		}
	}
	for (const [key, existingDep] of existingDepsByExternalPair) if (!matchedExistingDepKeys.has(key)) changes.push({
		action: "REMOVE",
		predecessorExternalId: existingDep.predExtId,
		successorExternalId: existingDep.succExtId,
		predecessorCanonicalId: null,
		successorCanonicalId: null,
		existingPredecessorId: existingDep.predecessor_task_id,
		existingSuccessorId: existingDep.successor_task_id,
		type: existingDep.dependency_type,
		lagDays: existingDep.lag_days,
		reason: "Existing dependency no longer present in source"
	});
	changes.sort((a, b) => {
		const actionOrder = {
			ADD: 0,
			UPDATE: 1,
			REMOVE: 2,
			UNCHANGED: 3
		};
		const orderDiff = actionOrder[a.action] - actionOrder[b.action];
		if (orderDiff !== 0) return orderDiff;
		const keyA = `${a.predecessorExternalId}→${a.successorExternalId}`;
		const keyB = `${b.predecessorExternalId}→${b.successorExternalId}`;
		return keyA.localeCompare(keyB);
	});
	return changes;
}
/** Normalize date strings for comparison (strip time component, handle ISO variants) */
function normalizeDate(value) {
	if (value === null || value === void 0 || value === "") return null;
	const str = String(value).trim();
	const match = str.match(/^(\d{4}-\d{2}-\d{2})/);
	if (match) return match[1];
	return str;
}
/** Normalize numbers for comparison */
function normalizeNumber(value) {
	if (value === null || value === void 0) return 0;
	const num = Number(value);
	return isNaN(num) ? 0 : num;
}
/** Normalize strings for comparison (trim, lowercase not applied — exact match) */
function normalizeString(value) {
	if (value === null || value === void 0 || value === "") return null;
	return String(value).trim();
}
/** Compare two normalized values for equality */
function valuesEqual(a, b) {
	if (a === b) return true;
	if (a === null && b === null) return true;
	if (a === null || b === null) return false;
	if (a === void 0 && b === void 0) return true;
	if (a === void 0 || b === void 0) return false;
	if (typeof a === "number" && typeof b === "number") return Math.abs(a - b) < .001;
	return String(a) === String(b);
}
/** Build a unique key from external_source + external_task_id */
function buildExternalKey(source, taskId) {
	return `${source}::${taskId}`;
}
/** Build a unique key for a dependency pair */
function buildDepKey(predExternalId, succExternalId) {
	return `${predExternalId}→${succExternalId}`;
}
//#endregion
//#region src/lib/timeplan-import/reconciliation-apply-service.ts
function generateId() {
	const bytes = crypto.getRandomValues(/* @__PURE__ */ new Uint8Array(21));
	return Array.from(bytes).map((b) => b.toString(36)).join("").slice(0, 21);
}
function nowISO$1() {
	return (/* @__PURE__ */ new Date()).toISOString().replace("T", " ").slice(0, 19);
}
function generateTaskCode(sequenceNo) {
	return `IMP-${String(sequenceNo).padStart(3, "0")}`;
}
/**
* Apply a confirmed reconciliation atomically.
*
* All changes succeed together or all fail together.
* Uses db.batch() for atomic transactional writes.
*/
async function applyReconciliation(db, input) {
	const { importId, projectId, companyId, userId, userEmail, ipAddress, reconciliation, incoming, existingTasks, existingDependencies } = input;
	const now = nowISO$1();
	const warnings = [];
	if (reconciliation.status !== "confirmed") return {
		success: false,
		error: `Reconciliation is in "${reconciliation.status}" state, expected "confirmed".`
	};
	if (reconciliation.summary.hasBlockingConflicts) return {
		success: false,
		error: `Cannot apply reconciliation with ${reconciliation.summary.conflicts} unresolved conflict(s).`
	};
	const existingById = /* @__PURE__ */ new Map();
	const existingByExternalKey = /* @__PURE__ */ new Map();
	for (const task of existingTasks) {
		existingById.set(task.id, task);
		if (task.external_source && task.external_task_id) existingByExternalKey.set(`${task.external_source}::${task.external_task_id}`, task);
	}
	const incomingByCanonicalId = /* @__PURE__ */ new Map();
	for (const item of incoming.items) incomingByCanonicalId.set(item.canonicalId, item);
	const canonicalToTaskId = /* @__PURE__ */ new Map();
	for (const rItem of reconciliation.items) if (rItem.canonicalId && rItem.existingTaskId) canonicalToTaskId.set(rItem.canonicalId, rItem.existingTaskId);
	let sequenceBase = (await db.prepare(`SELECT COALESCE(MAX(sequence_no), 0) as max_seq FROM project_tasks WHERE project_id = ? AND company_id = ?`).bind(projectId, companyId).first())?.max_seq ?? 0;
	const statements = [];
	let tasksCreated = 0;
	let milestonesCreated = 0;
	const createItems = reconciliation.items.filter((i) => i.action === "CREATE");
	for (const rItem of createItems) {
		if (!rItem.canonicalId) continue;
		const item = incomingByCanonicalId.get(rItem.canonicalId);
		if (!item) {
			warnings.push(`CREATE item ${rItem.canonicalId} not found in incoming timeplan`);
			continue;
		}
		const taskId = generateId();
		canonicalToTaskId.set(item.canonicalId, taskId);
		sequenceBase++;
		const sequenceNo = sequenceBase;
		const sortOrder = sequenceNo * 10;
		const taskCode = generateTaskCode(sequenceNo);
		let parentTaskId = null;
		if (item.parentCanonicalId) {
			parentTaskId = canonicalToTaskId.get(item.parentCanonicalId) || null;
			if (!parentTaskId) {
				const parentItem = incomingByCanonicalId.get(item.parentCanonicalId);
				if (parentItem) {
					const parentExisting = existingByExternalKey.get(`${parentItem.externalSource}::${parentItem.externalTaskId}`);
					if (parentExisting) parentTaskId = parentExisting.id;
				}
			}
		}
		const isMilestone = item.itemType === "MILESTONE" ? 1 : 0;
		const duration = item.itemType === "MILESTONE" ? 0 : item.itemType === "SUMMARY_TASK" ? 0 : item.durationDays ?? 0;
		statements.push(db.prepare(`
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
      `).bind(taskId, companyId, projectId, taskCode, item.name, item.description || null, sequenceNo, sortOrder, item.category || null, isMilestone, duration, item.startDate || null, item.finishDate || null, item.status || "not_started", item.priority || "medium", item.percentComplete ?? 0, parentTaskId, item.externalSource, item.externalTaskId, importId, item.constraintType || "none", item.constraintDate || null, item.baseline?.baselineStart || null, item.baseline?.baselineFinish || null, item.baseline?.baselineDurationDays || null, userId, userId, now, now));
		tasksCreated++;
		if (isMilestone === 1) {
			const milestoneId = generateId();
			const plannedDate = item.startDate || item.finishDate || null;
			statements.push(db.prepare(`
          INSERT INTO project_milestones (
            id, company_id, project_id, task_id,
            milestone_name, planned_date, status, is_critical,
            created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, 'pending', 0, ?, ?)
        `).bind(milestoneId, companyId, projectId, taskId, item.name, plannedDate, now, now));
			milestonesCreated++;
		}
	}
	let tasksUpdated = 0;
	const updateItems = reconciliation.items.filter((i) => i.action === "UPDATE");
	for (const rItem of updateItems) {
		if (!rItem.existingTaskId || !rItem.canonicalId) continue;
		const item = incomingByCanonicalId.get(rItem.canonicalId);
		if (!item) {
			warnings.push(`UPDATE item ${rItem.canonicalId} not found in incoming timeplan`);
			continue;
		}
		const setClauses = [];
		const setValues = [];
		for (const change of rItem.changedFields) {
			if (change.isConflict) continue;
			switch (change.field) {
				case "name":
					setClauses.push("task_name = ?");
					setValues.push(change.newValue);
					break;
				case "startDate":
					setClauses.push("planned_start = ?");
					setValues.push(change.newValue || null);
					break;
				case "finishDate":
					setClauses.push("planned_finish = ?");
					setValues.push(change.newValue || null);
					break;
				case "durationDays":
					setClauses.push("estimated_duration_days = ?");
					setValues.push(change.newValue ?? 0);
					break;
				case "percentComplete":
					setClauses.push("progress_percentage = ?");
					setValues.push(change.newValue ?? 0);
					break;
				case "priority":
					setClauses.push("priority = ?");
					setValues.push(change.newValue || "medium");
					break;
				case "status":
					setClauses.push("status = ?");
					setValues.push(change.newValue || "not_started");
					break;
				case "itemType":
					setClauses.push("is_milestone = ?");
					setValues.push(change.newValue ? 1 : 0);
					break;
				case "constraintType":
					setClauses.push("constraint_type = ?");
					setValues.push(change.newValue || "none");
					break;
				case "constraintDate":
					setClauses.push("constraint_date = ?");
					setValues.push(change.newValue || null);
					break;
				case "description":
					setClauses.push("description = ?");
					setValues.push(change.newValue || null);
					break;
				case "category":
					setClauses.push("category = ?");
					setValues.push(change.newValue || null);
					break;
			}
		}
		if (rItem.parentChanged && item.parentCanonicalId !== void 0) {
			let newParentId = null;
			if (item.parentCanonicalId) {
				newParentId = canonicalToTaskId.get(item.parentCanonicalId) || null;
				if (!newParentId) {
					const parentItem = incomingByCanonicalId.get(item.parentCanonicalId);
					if (parentItem) {
						const parentExisting = existingByExternalKey.get(`${parentItem.externalSource}::${parentItem.externalTaskId}`);
						if (parentExisting) newParentId = parentExisting.id;
					}
				}
			}
			setClauses.push("parent_task_id = ?");
			setValues.push(newParentId);
		}
		if (setClauses.length === 0) continue;
		setClauses.push("import_id = ?");
		setValues.push(importId);
		setClauses.push("updated_by = ?");
		setValues.push(userId);
		setClauses.push("updated_at = ?");
		setValues.push(now);
		const sql = `UPDATE project_tasks SET ${setClauses.join(", ")} WHERE id = ? AND company_id = ?`;
		setValues.push(rItem.existingTaskId, companyId);
		statements.push(db.prepare(sql).bind(...setValues));
		tasksUpdated++;
	}
	let tasksRemoved = 0;
	let milestonesRemoved = 0;
	const removeItems = reconciliation.items.filter((i) => i.action === "REMOVE");
	for (const rItem of removeItems) {
		if (!rItem.existingTaskId) continue;
		statements.push(db.prepare(`DELETE FROM project_milestones WHERE task_id = ? AND company_id = ?`).bind(rItem.existingTaskId, companyId));
		statements.push(db.prepare(`DELETE FROM project_task_dependencies WHERE (predecessor_task_id = ? OR successor_task_id = ?) AND company_id = ?`).bind(rItem.existingTaskId, rItem.existingTaskId, companyId));
		statements.push(db.prepare(`UPDATE project_tasks SET parent_task_id = NULL, updated_at = ? WHERE parent_task_id = ? AND company_id = ?`).bind(now, rItem.existingTaskId, companyId));
		statements.push(db.prepare(`DELETE FROM project_tasks WHERE id = ? AND company_id = ?`).bind(rItem.existingTaskId, companyId));
		tasksRemoved++;
		if (existingById.get(rItem.existingTaskId)?.is_milestone === 1) milestonesRemoved++;
	}
	let dependenciesAdded = 0;
	let dependenciesRemoved = 0;
	let dependenciesModified = 0;
	const externalToTaskId = /* @__PURE__ */ new Map();
	for (const task of existingTasks) if (task.external_task_id) externalToTaskId.set(task.external_task_id, task.id);
	for (const rItem of createItems) if (rItem.canonicalId && rItem.externalTaskId) {
		const taskId = canonicalToTaskId.get(rItem.canonicalId);
		if (taskId) externalToTaskId.set(rItem.externalTaskId, taskId);
	}
	for (const depChange of reconciliation.dependencyChanges) {
		if (depChange.action === "UNCHANGED") continue;
		if (depChange.action === "ADD") {
			const predId = externalToTaskId.get(depChange.predecessorExternalId);
			const succId = externalToTaskId.get(depChange.successorExternalId);
			if (!predId || !succId) {
				warnings.push(`Cannot add dependency: task not found for ${depChange.predecessorExternalId} → ${depChange.successorExternalId}`);
				continue;
			}
			const depId = generateId();
			statements.push(db.prepare(`
          INSERT INTO project_task_dependencies (
            id, company_id, project_id,
            predecessor_task_id, successor_task_id,
            dependency_type, lag_days,
            created_by, updated_by, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `).bind(depId, companyId, projectId, predId, succId, depChange.type, depChange.lagDays, userId, userId, now, now));
			dependenciesAdded++;
		} else if (depChange.action === "REMOVE") {
			if (depChange.existingPredecessorId && depChange.existingSuccessorId) {
				statements.push(db.prepare(`
            DELETE FROM project_task_dependencies
            WHERE predecessor_task_id = ? AND successor_task_id = ? AND project_id = ? AND company_id = ?
          `).bind(depChange.existingPredecessorId, depChange.existingSuccessorId, projectId, companyId));
				dependenciesRemoved++;
			}
		} else if (depChange.action === "UPDATE") {
			if (depChange.existingPredecessorId && depChange.existingSuccessorId) {
				statements.push(db.prepare(`
            UPDATE project_task_dependencies
            SET dependency_type = ?, lag_days = ?, updated_by = ?, updated_at = ?
            WHERE predecessor_task_id = ? AND successor_task_id = ? AND project_id = ? AND company_id = ?
          `).bind(depChange.type, depChange.lagDays, userId, now, depChange.existingPredecessorId, depChange.existingSuccessorId, projectId, companyId));
				dependenciesModified++;
			}
		}
	}
	if (statements.length > 0) try {
		await db.batch(statements);
	} catch (err) {
		return {
			success: false,
			error: `Reconciliation apply failed (atomic rollback — no data written): ${err.message || "unknown error"}`
		};
	}
	try {
		const totalTasks = await db.prepare(`SELECT COUNT(*) as count FROM project_tasks WHERE project_id = ? AND company_id = ?`).bind(projectId, companyId).first();
		if (totalTasks) await db.prepare(`UPDATE projects SET total_tasks = ?, updated_at = ? WHERE id = ? AND company_id = ?`).bind(totalTasks.count, now, projectId, companyId).run();
		await db.prepare(`
      INSERT INTO project_timeline_events (
        id, company_id, project_id, event_type, title, description,
        performed_by, performed_at, metadata
      ) VALUES (?, ?, ?, 'timeplan_reconciled', ?, ?, ?, ?, ?)
    `).bind(generateId(), companyId, projectId, `Timeplan reconciled from ${incoming.source.fileName}`, `Reconciliation applied: ${tasksCreated} created, ${tasksUpdated} updated, ${tasksRemoved} removed, ${dependenciesAdded} deps added, ${dependenciesRemoved} deps removed.`, userId, now, JSON.stringify({
			import_id: importId,
			source_format: incoming.source.format,
			tasks_created: tasksCreated,
			tasks_updated: tasksUpdated,
			tasks_removed: tasksRemoved,
			dependencies_added: dependenciesAdded,
			dependencies_removed: dependenciesRemoved,
			dependencies_modified: dependenciesModified
		})).run();
	} catch (err) {
		warnings.push(`Metadata update failed: ${err.message}. Core reconciliation data is intact.`);
	}
	return {
		success: true,
		data: {
			tasksCreated,
			tasksUpdated,
			tasksRemoved,
			dependenciesAdded,
			dependenciesRemoved,
			dependenciesModified,
			milestonesCreated,
			milestonesRemoved,
			appliedAt: (/* @__PURE__ */ new Date()).toISOString(),
			warnings
		}
	};
}
//#endregion
//#region src/lib/timeplan-import/reconciliation-service.ts
function nowISO() {
	return (/* @__PURE__ */ new Date()).toISOString().replace("T", " ").slice(0, 19);
}
/**
* Transition reconciliation status with optimistic concurrency.
*/
async function transitionReconciliationStatus(db, companyId, importId, expectedStatus, newStatus) {
	const result = await db.prepare(`
    UPDATE timeplan_imports
    SET status = ?, updated_at = ?
    WHERE id = ? AND company_id = ? AND status = ?
  `).bind(newStatus, nowISO(), importId, companyId, expectedStatus).run();
	if (!result.meta?.changes || result.meta.changes === 0) return {
		success: false,
		error: `State transition failed: expected status "${expectedStatus}" but import was already modified.`
	};
	return { success: true };
}
/**
* Run reconciliation for a completed import against an existing project.
*
* Prerequisites:
*   - Import must be in 'completed' or 'reconciliation_ready' or 'update_failed' state
*   - Import must have a transformed_snapshot
*   - Project must have existing imported tasks from the same source
*
* Steps:
*   1. Verify preconditions
*   2. Load CURRENT project data
*   3. Load BASELINE from the previous completed import
*   4. Parse INCOMING from transformed_snapshot
*   5. Run reconciliation engine
*   6. Persist result
*   7. Transition to reconciliation_ready
*/
async function runReconciliation(db, params) {
	const { importId, projectId, companyId, userId, userEmail, ipAddress } = params;
	const jobResult = await getImportJob(db, companyId, importId);
	if (!jobResult.success) return {
		success: false,
		error: `Import not found: ${jobResult.error}`
	};
	const job = jobResult.data;
	const allowedStates = [
		"completed",
		"reconciliation_ready",
		"update_failed"
	];
	if (!allowedStates.includes(job.status)) return {
		success: false,
		error: `Import is in '${job.status}' state. Reconciliation requires: ${allowedStates.join(", ")}.`
	};
	if (!await db.prepare(`SELECT id FROM projects WHERE id = ? AND company_id = ?`).bind(projectId, companyId).first()) return {
		success: false,
		error: "Project not found or access denied"
	};
	if (job.project_id !== projectId) return {
		success: false,
		error: "Import does not belong to the specified project"
	};
	if (!job.transformed_snapshot) return {
		success: false,
		error: "No transformed snapshot available on this import"
	};
	let incoming;
	try {
		incoming = JSON.parse(job.transformed_snapshot);
	} catch {
		return {
			success: false,
			error: "Failed to parse transformed snapshot"
		};
	}
	const transResult = await transitionReconciliationStatus(db, companyId, importId, job.status, "reconciling");
	if (!transResult.success) return {
		success: false,
		error: transResult.error || "Failed to transition to reconciling state"
	};
	await logAudit(db, {
		userId,
		userEmail,
		action: "timeplan_import.reconciliation_started",
		entityType: "timeplan_import",
		entityId: importId,
		newValue: {
			project_id: projectId,
			source_format: incoming.source.format
		},
		ipAddress
	});
	try {
		const existingTasks = await loadExistingTasks(db, projectId, companyId);
		const existingDependencies = await loadExistingDependencies(db, projectId, companyId);
		const existingMilestones = await loadExistingMilestones(db, projectId, companyId);
		const baselineResult = await loadBaseline(db, projectId, companyId, importId, incoming.source.format);
		const result = reconcile({
			projectId,
			importId,
			incoming,
			existingTasks,
			existingDependencies,
			existingMilestones,
			baseline: baselineResult.baseline,
			baselineImportId: baselineResult.baselineImportId
		});
		await db.prepare(`
      UPDATE timeplan_imports
      SET reconciliation_snapshot = ?,
          reconciliation_summary = ?,
          reconciliation_status = 'generated',
          status = 'reconciliation_ready',
          updated_at = ?
      WHERE id = ? AND company_id = ?
    `).bind(JSON.stringify(result), JSON.stringify(result.summary), nowISO(), importId, companyId).run();
		await logAudit(db, {
			userId,
			userEmail,
			action: "timeplan_import.reconciliation_generated",
			entityType: "timeplan_import",
			entityId: importId,
			newValue: {
				project_id: projectId,
				summary: result.summary,
				three_way: result.threeWayComparison,
				baseline_import_id: result.baselineImportId
			},
			ipAddress
		});
		return {
			success: true,
			data: result
		};
	} catch (err) {
		await db.prepare(`
      UPDATE timeplan_imports SET status = 'failed', failure_reason = ?, updated_at = ?
      WHERE id = ? AND company_id = ?
    `).bind(err.message || "Reconciliation failed", nowISO(), importId, companyId).run();
		await logAudit(db, {
			userId,
			userEmail,
			action: "timeplan_import.reconciliation_failed",
			entityType: "timeplan_import",
			entityId: importId,
			newValue: { reason: err.message || "unknown" },
			ipAddress
		});
		return {
			success: false,
			error: `Reconciliation failed: ${err.message || "unknown error"}`
		};
	}
}
/**
* Retrieve the stored reconciliation result for an import.
*/
async function getReconciliation(db, companyId, importId) {
	const job = await db.prepare(`SELECT reconciliation_snapshot, status FROM timeplan_imports WHERE id = ? AND company_id = ?`).bind(importId, companyId).first();
	if (!job) return {
		success: false,
		error: "Import not found"
	};
	if (!job.reconciliation_snapshot) return {
		success: false,
		error: "No reconciliation result available. Run reconciliation first."
	};
	try {
		return {
			success: true,
			data: JSON.parse(job.reconciliation_snapshot)
		};
	} catch {
		return {
			success: false,
			error: "Failed to parse stored reconciliation result"
		};
	}
}
/**
* Confirm a reconciliation result (user has reviewed and accepted the changes).
* Transitions: reconciliation_ready → reconciliation_confirmed
*/
async function confirmReconciliation(db, params) {
	const { importId, companyId, userId, userEmail, ipAddress } = params;
	const job = await db.prepare(`SELECT status, reconciliation_snapshot FROM timeplan_imports WHERE id = ? AND company_id = ?`).bind(importId, companyId).first();
	if (!job) return {
		success: false,
		error: "Import not found"
	};
	if (job.status !== "reconciliation_ready") return {
		success: false,
		error: `Cannot confirm reconciliation in state: ${job.status}. Expected: reconciliation_ready.`
	};
	if (!job.reconciliation_snapshot) return {
		success: false,
		error: "No reconciliation result to confirm"
	};
	const result = JSON.parse(job.reconciliation_snapshot);
	if (result.summary.hasBlockingConflicts) return {
		success: false,
		error: `Cannot confirm: ${result.summary.conflicts} unresolved conflict(s) remain.`
	};
	const transResult = await transitionReconciliationStatus(db, companyId, importId, "reconciliation_ready", "reconciliation_confirmed");
	if (!transResult.success) return {
		success: false,
		error: transResult.error || "State transition failed"
	};
	const confirmedResult = {
		...result,
		status: "confirmed"
	};
	await db.prepare(`
    UPDATE timeplan_imports
    SET reconciliation_snapshot = ?,
        reconciliation_status = 'confirmed',
        reconciliation_confirmed_at = ?,
        updated_at = ?
    WHERE id = ? AND company_id = ?
  `).bind(JSON.stringify(confirmedResult), nowISO(), nowISO(), importId, companyId).run();
	await logAudit(db, {
		userId,
		userEmail,
		action: "timeplan_import.reconciliation_confirmed",
		entityType: "timeplan_import",
		entityId: importId,
		newValue: { summary: result.summary },
		ipAddress
	});
	return { success: true };
}
/**
* Apply a confirmed reconciliation.
*
* Concurrency: Uses optimistic state transition (reconciliation_confirmed → updating)
* to ensure only one apply request succeeds.
*
* Idempotency: If already in 'update_completed', returns error (already applied).
*/
async function applyConfirmedReconciliation(db, params) {
	const { importId, projectId, companyId, userId, userEmail, ipAddress } = params;
	const job = await db.prepare(`SELECT * FROM timeplan_imports WHERE id = ? AND company_id = ?`).bind(importId, companyId).first();
	if (!job) return {
		success: false,
		error: "Import not found"
	};
	if (job.project_id !== projectId) return {
		success: false,
		error: "Import does not belong to the specified project"
	};
	if (job.status === "update_completed") return {
		success: false,
		error: "Reconciliation has already been applied. Cannot apply twice."
	};
	if (job.status !== "reconciliation_confirmed") return {
		success: false,
		error: `Cannot apply reconciliation in state: ${job.status}. Expected: reconciliation_confirmed.`
	};
	if (!job.reconciliation_snapshot) return {
		success: false,
		error: "No reconciliation result available"
	};
	if (!job.transformed_snapshot) return {
		success: false,
		error: "No transformed snapshot available"
	};
	const transResult = await transitionReconciliationStatus(db, companyId, importId, "reconciliation_confirmed", "updating");
	if (!transResult.success) return {
		success: false,
		error: `Concurrent apply detected: ${transResult.error}`
	};
	await logAudit(db, {
		userId,
		userEmail,
		action: "timeplan_import.reconciliation_applied",
		entityType: "timeplan_import",
		entityId: importId,
		newValue: {
			project_id: projectId,
			phase: "started"
		},
		ipAddress
	});
	try {
		const applyResult = await applyReconciliation(db, {
			importId,
			projectId,
			companyId,
			userId,
			userEmail,
			ipAddress,
			reconciliation: JSON.parse(job.reconciliation_snapshot),
			incoming: JSON.parse(job.transformed_snapshot),
			existingTasks: await loadExistingTasks(db, projectId, companyId),
			existingDependencies: await loadExistingDependencies(db, projectId, companyId)
		});
		if (!applyResult.success) {
			await db.prepare(`
        UPDATE timeplan_imports
        SET status = 'update_failed', failure_reason = ?, reconciliation_status = 'failed', updated_at = ?
        WHERE id = ? AND company_id = ?
      `).bind(applyResult.error, nowISO(), importId, companyId).run();
			await logAudit(db, {
				userId,
				userEmail,
				action: "timeplan_import.reconciliation_failed",
				entityType: "timeplan_import",
				entityId: importId,
				newValue: {
					reason: applyResult.error,
					phase: "apply"
				},
				ipAddress
			});
			return {
				success: false,
				error: applyResult.error || "Reconciliation apply failed"
			};
		}
		await db.prepare(`
      UPDATE timeplan_imports
      SET status = 'update_completed',
          reconciliation_status = 'applied',
          reconciliation_applied_at = ?,
          records_created = ?,
          records_updated = ?,
          updated_at = ?
      WHERE id = ? AND company_id = ?
    `).bind(nowISO(), applyResult.data.tasksCreated, applyResult.data.tasksUpdated, nowISO(), importId, companyId).run();
		await logAudit(db, {
			userId,
			userEmail,
			action: "timeplan_import.reconciliation_applied",
			entityType: "timeplan_import",
			entityId: importId,
			newValue: {
				project_id: projectId,
				phase: "completed",
				...applyResult.data
			},
			ipAddress
		});
		return {
			success: true,
			data: applyResult.data
		};
	} catch (err) {
		const errorMsg = err.message || "Unexpected error during reconciliation apply";
		await db.prepare(`
      UPDATE timeplan_imports
      SET status = 'update_failed', failure_reason = ?, reconciliation_status = 'failed', updated_at = ?
      WHERE id = ? AND company_id = ?
    `).bind(errorMsg, nowISO(), importId, companyId).run();
		await logAudit(db, {
			userId,
			userEmail,
			action: "timeplan_import.reconciliation_failed",
			entityType: "timeplan_import",
			entityId: importId,
			newValue: {
				reason: errorMsg,
				phase: "apply",
				unexpected: true
			},
			ipAddress
		});
		return {
			success: false,
			error: errorMsg
		};
	}
}
/** Load all existing tasks for a project (company-scoped) */
async function loadExistingTasks(db, projectId, companyId) {
	return (await db.prepare(`
    SELECT id, company_id, project_id, task_name, description,
           sequence_no, sort_order, category, is_milestone,
           estimated_duration_days, planned_start, planned_finish,
           status, priority, progress_percentage,
           parent_task_id, activity_source,
           external_source, external_task_id, import_id,
           constraint_type, constraint_date,
           baseline_start, baseline_finish, baseline_duration,
           assigned_department, assigned_user_id
    FROM project_tasks
    WHERE project_id = ? AND company_id = ?
    ORDER BY sequence_no ASC
  `).bind(projectId, companyId).all()).results || [];
}
/** Load all existing dependencies for a project */
async function loadExistingDependencies(db, projectId, companyId) {
	return (await db.prepare(`
    SELECT id, predecessor_task_id, successor_task_id, dependency_type, lag_days
    FROM project_task_dependencies
    WHERE project_id = ? AND company_id = ?
  `).bind(projectId, companyId).all()).results || [];
}
/** Load all existing milestones for a project */
async function loadExistingMilestones(db, projectId, companyId) {
	return (await db.prepare(`
    SELECT id, task_id, milestone_name, planned_date, status, is_critical
    FROM project_milestones
    WHERE project_id = ? AND company_id = ?
  `).bind(projectId, companyId).all()).results || [];
}
/**
* Load baseline from the PREVIOUS completed import for the same project and source.
* The baseline is the transformed_snapshot from the most recent completed import
* that is NOT the current import being reconciled.
*/
async function loadBaseline(db, projectId, companyId, currentImportId, sourceFormat) {
	const baselineJob = await db.prepare(`
    SELECT id, transformed_snapshot
    FROM timeplan_imports
    WHERE project_id = ? AND company_id = ? AND source_format = ?
      AND id != ?
      AND status IN ('completed', 'update_completed')
      AND transformed_snapshot IS NOT NULL
    ORDER BY completed_at DESC, created_at DESC
    LIMIT 1
  `).bind(projectId, companyId, sourceFormat, currentImportId).first();
	if (!baselineJob || !baselineJob.transformed_snapshot) return {
		baseline: null,
		baselineImportId: null
	};
	try {
		return {
			baseline: JSON.parse(baselineJob.transformed_snapshot),
			baselineImportId: baselineJob.id
		};
	} catch {
		return {
			baseline: null,
			baselineImportId: null
		};
	}
}
//#endregion
export { applyConfirmedReconciliation, confirmReconciliation, getReconciliation, runReconciliation };
