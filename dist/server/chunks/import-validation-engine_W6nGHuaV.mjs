globalThis.process ??= {};
globalThis.process.env ??= {};
import { r as VALID_DEPENDENCY_TYPES } from "./types_BNKwIeTl2.mjs";
import { a as VALID_PRIORITIES, i as VALID_ITEM_TYPES } from "./types_Cy2r8sKf.mjs";
//#region src/lib/timeplan-import/import-validation-engine.ts
/** ISO 8601 date format regex (YYYY-MM-DD) */
var ISO_DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;
/**
* Validate a CanonicalTimeplan.
*
* Runs all validation rules and returns a structured result
* containing errors (blocking) and warnings (informational).
*
* The canonical timeplan is valid for import if and only if
* the result has zero errors.
*/
function validateCanonicalTimeplan(timeplan, options = {}) {
	const errors = [];
	const warnings = [];
	if (!timeplan.items || timeplan.items.length === 0) {
		errors.push({
			severity: "error",
			code: "EMPTY_TIMEPLAN",
			message: "Timeplan contains no items. At least one task is required."
		});
		return {
			valid: false,
			errors,
			warnings,
			summary: {
				totalItems: 0,
				validItems: 0,
				errorCount: 1,
				warningCount: 0
			}
		};
	}
	const canonicalIdSet = new Set(timeplan.items.map((item) => item.canonicalId));
	const externalIdMap = /* @__PURE__ */ new Map();
	for (const item of timeplan.items) {
		const existing = externalIdMap.get(item.externalTaskId) || [];
		existing.push(item.canonicalId);
		externalIdMap.set(item.externalTaskId, existing);
	}
	let validItems = 0;
	for (const item of timeplan.items) {
		let itemHasError = false;
		if (!item.name || item.name.trim().length === 0) {
			errors.push(createIssue("error", "MISSING_TASK_NAME", "Task name is required", item));
			itemHasError = true;
		}
		if (item.startDate !== void 0 && !isValidISODate(item.startDate)) {
			errors.push(createIssue("error", "INVALID_DATE_FORMAT", `Invalid start date format: ${item.startDate}. Expected YYYY-MM-DD.`, item, "startDate"));
			itemHasError = true;
		}
		if (item.finishDate !== void 0 && !isValidISODate(item.finishDate)) {
			errors.push(createIssue("error", "INVALID_DATE_FORMAT", `Invalid finish date format: ${item.finishDate}. Expected YYYY-MM-DD.`, item, "finishDate"));
			itemHasError = true;
		}
		if (item.constraintDate !== void 0 && !isValidISODate(item.constraintDate)) {
			errors.push(createIssue("error", "INVALID_DATE_FORMAT", `Invalid constraint date format: ${item.constraintDate}. Expected YYYY-MM-DD.`, item, "constraintDate"));
			itemHasError = true;
		}
		if (item.baseline?.baselineStart !== void 0 && !isValidISODate(item.baseline.baselineStart)) {
			errors.push(createIssue("error", "INVALID_DATE_FORMAT", `Invalid baseline start date format: ${item.baseline.baselineStart}. Expected YYYY-MM-DD.`, item, "baselineStart"));
			itemHasError = true;
		}
		if (item.baseline?.baselineFinish !== void 0 && !isValidISODate(item.baseline.baselineFinish)) {
			errors.push(createIssue("error", "INVALID_DATE_FORMAT", `Invalid baseline finish date format: ${item.baseline.baselineFinish}. Expected YYYY-MM-DD.`, item, "baselineFinish"));
			itemHasError = true;
		}
		if (item.startDate && item.finishDate && isValidISODate(item.startDate) && isValidISODate(item.finishDate)) {
			if (item.finishDate < item.startDate) {
				errors.push(createIssue("error", "FINISH_BEFORE_START", `Finish date (${item.finishDate}) is before start date (${item.startDate})`, item));
				itemHasError = true;
			}
		}
		if (item.parentCanonicalId !== null && !canonicalIdSet.has(item.parentCanonicalId)) {
			errors.push(createIssue("error", "INVALID_HIERARCHY", `Parent item not found: ${item.parentCanonicalId}`, item, "parentCanonicalId"));
			itemHasError = true;
		}
		if (item.percentComplete !== void 0) {
			if (item.percentComplete < 0 || item.percentComplete > 100 || !Number.isFinite(item.percentComplete)) {
				errors.push(createIssue("error", "INVALID_PERCENT_COMPLETE", `Percent complete must be 0–100, got: ${item.percentComplete}`, item, "percentComplete"));
				itemHasError = true;
			}
		}
		if (item.durationDays !== void 0 && item.durationDays < 0 && item.itemType !== "MILESTONE") {
			errors.push(createIssue("error", "INVALID_DURATION", `Negative duration (${item.durationDays}) on non-milestone task`, item, "durationDays"));
			itemHasError = true;
		}
		if (item.parentCanonicalId === item.canonicalId) {
			errors.push(createIssue("error", "INVALID_HIERARCHY", `Task references itself as parent (self-parent)`, item, "parentCanonicalId"));
			itemHasError = true;
		}
		if (!VALID_ITEM_TYPES.includes(item.itemType)) {
			errors.push(createIssue("error", "INVALID_HIERARCHY", `Invalid item type: "${item.itemType}". Must be TASK, SUMMARY_TASK, or MILESTONE.`, item, "itemType"));
			itemHasError = true;
		}
		if (!Number.isFinite(item.outlineLevel) || item.outlineLevel < 1 || !Number.isInteger(item.outlineLevel)) warnings.push(createIssue("warning", "INVALID_HIERARCHY", `Invalid outline level: ${item.outlineLevel}. Must be a positive integer.`, item, "outlineLevel"));
		if (item.priority !== void 0 && !VALID_PRIORITIES.includes(item.priority)) warnings.push(createIssue("warning", "UNSUPPORTED_FEATURE", `Invalid priority: "${item.priority}". Will default to "medium".`, item, "priority"));
		if (item.itemType === "TASK" && item.durationDays === void 0) warnings.push(createIssue("warning", "MISSING_DURATION", "Task has no duration specified", item, "durationDays"));
		if (item.itemType === "TASK" && item.startDate === void 0 && item.finishDate === void 0) warnings.push(createIssue("warning", "MISSING_DATES", "Task has neither start nor finish date", item));
		if (item.itemType === "SUMMARY_TASK" && item.durationDays !== void 0 && item.durationDays > 0) warnings.push(createIssue("warning", "SUMMARY_TASK_WITH_DURATION", `Summary task has explicit duration (${item.durationDays} days) — usually derived from children`, item, "durationDays"));
		if (item.departmentRaw && options.knownDepartments && options.knownDepartments.length > 0) {
			const normalized = item.departmentRaw.toLowerCase().trim();
			if (!options.knownDepartments.some((d) => d.toLowerCase().trim() === normalized)) warnings.push(createIssue("warning", "UNKNOWN_DEPARTMENT", `Department not found in company: "${item.departmentRaw}"`, item, "departmentRaw"));
		}
		if (item.ownerRaw && options.knownOwners && options.knownOwners.length > 0) {
			const normalized = item.ownerRaw.toLowerCase().trim();
			if (!options.knownOwners.some((o) => o.toLowerCase().trim() === normalized)) warnings.push(createIssue("warning", "UNKNOWN_OWNER", `Owner not found in company: "${item.ownerRaw}"`, item, "ownerRaw"));
		}
		if (!itemHasError) validItems++;
	}
	for (const [externalId, canonicalIds] of externalIdMap) if (canonicalIds.length > 1) for (const canonicalId of canonicalIds) {
		const item = timeplan.items.find((i) => i.canonicalId === canonicalId);
		errors.push({
			severity: "error",
			code: "DUPLICATE_EXTERNAL_ID",
			message: `Duplicate external task ID: "${externalId}" (shared by ${canonicalIds.length} items)`,
			canonicalId,
			field: "externalTaskId",
			sourceRow: item?.sourceRow
		});
	}
	const parentMap = /* @__PURE__ */ new Map();
	for (const item of timeplan.items) parentMap.set(item.canonicalId, item.parentCanonicalId);
	for (const item of timeplan.items) {
		if (item.parentCanonicalId === null) continue;
		if (item.parentCanonicalId === item.canonicalId) continue;
		const visited = /* @__PURE__ */ new Set();
		visited.add(item.canonicalId);
		let current = item.parentCanonicalId;
		while (current !== null) {
			if (visited.has(current)) {
				errors.push(createIssue("error", "INVALID_HIERARCHY", `Circular parent hierarchy detected: task is part of a parent cycle`, item, "parentCanonicalId"));
				break;
			}
			visited.add(current);
			const next = parentMap.get(current);
			current = next !== void 0 ? next : null;
		}
	}
	const depSeen = /* @__PURE__ */ new Set();
	for (const dep of timeplan.dependencies) {
		if (dep.predecessorCanonicalId === dep.successorCanonicalId) {
			errors.push({
				severity: "error",
				code: "INVALID_DEPENDENCY_REFERENCE",
				message: `Self-dependency: task "${dep.predecessorCanonicalId}" depends on itself`,
				canonicalId: dep.predecessorCanonicalId,
				field: "dependencies"
			});
			continue;
		}
		const depKey = `${dep.predecessorCanonicalId}|${dep.successorCanonicalId}|${dep.type}`;
		if (depSeen.has(depKey)) {
			warnings.push({
				severity: "warning",
				code: "ORPHANED_DEPENDENCY",
				message: `Duplicate dependency: ${dep.predecessorCanonicalId} → ${dep.successorCanonicalId} (${dep.type})`,
				field: "dependencies"
			});
			continue;
		}
		depSeen.add(depKey);
		if (!VALID_DEPENDENCY_TYPES.includes(dep.type)) errors.push({
			severity: "error",
			code: "INVALID_DEPENDENCY_REFERENCE",
			message: `Invalid dependency type: "${dep.type}". Must be FS, SS, FF, or SF.`,
			field: "type"
		});
		if (!Number.isFinite(dep.lagDays)) warnings.push({
			severity: "warning",
			code: "ORPHANED_DEPENDENCY",
			message: `Non-finite lag value (${dep.lagDays}) on dependency ${dep.predecessorCanonicalId} → ${dep.successorCanonicalId}. Defaulted to 0.`,
			field: "lagDays"
		});
		if (!canonicalIdSet.has(dep.predecessorCanonicalId)) errors.push({
			severity: "error",
			code: "INVALID_DEPENDENCY_REFERENCE",
			message: `Dependency predecessor not found: ${dep.predecessorCanonicalId}`,
			field: "predecessorCanonicalId"
		});
		if (!canonicalIdSet.has(dep.successorCanonicalId)) errors.push({
			severity: "error",
			code: "INVALID_DEPENDENCY_REFERENCE",
			message: `Dependency successor not found: ${dep.successorCanonicalId}`,
			field: "successorCanonicalId"
		});
	}
	if (timeplan.dependencies.length > 0) {
		const cycleResult = detectCycles(timeplan.items, timeplan.dependencies);
		if (cycleResult.hasCycle) errors.push({
			severity: "error",
			code: "CIRCULAR_DEPENDENCY",
			message: `Circular dependency detected involving items: ${cycleResult.cycleNodes.join(", ")}`
		});
	}
	if (!options.skipDependencyWarnings && timeplan.dependencies.length > 0) {
		const hasIncoming = new Set(timeplan.dependencies.map((d) => d.successorCanonicalId));
		const hasOutgoing = new Set(timeplan.dependencies.map((d) => d.predecessorCanonicalId));
		for (const item of timeplan.items) {
			if (item.itemType === "SUMMARY_TASK") continue;
			if (!hasIncoming.has(item.canonicalId) && !hasOutgoing.has(item.canonicalId) && timeplan.items.length > 1) warnings.push(createIssue("warning", "MISSING_DEPENDENCY", "Task has no predecessors or successors", item));
		}
	}
	return {
		valid: errors.length === 0,
		errors,
		warnings,
		summary: {
			totalItems: timeplan.items.length,
			validItems,
			errorCount: errors.length,
			warningCount: warnings.length
		}
	};
}
/**
* Validate an ISO 8601 date string (YYYY-MM-DD format).
* Also validates that the date is a real calendar date.
*/
function isValidISODate(dateStr) {
	if (!ISO_DATE_REGEX.test(dateStr)) return false;
	const [yearStr, monthStr, dayStr] = dateStr.split("-");
	const year = parseInt(yearStr, 10);
	const month = parseInt(monthStr, 10);
	const day = parseInt(dayStr, 10);
	if (month < 1 || month > 12) return false;
	if (day < 1 || day > 31) return false;
	const date = new Date(year, month - 1, day);
	return date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day;
}
/**
* Create a CanonicalValidationIssue for a specific item.
*/
function createIssue(severity, code, message, item, field) {
	return {
		severity,
		code,
		message,
		canonicalId: item.canonicalId,
		field,
		sourceRow: item.sourceRow
	};
}
/**
* Detect cycles in the dependency graph using Kahn's algorithm.
*
* Returns whether a cycle exists and which nodes are involved.
* Does NOT use the external dependency-graph module to avoid coupling —
* this is a simpler, self-contained implementation for canonical IDs.
*/
function detectCycles(items, dependencies) {
	const nodeIds = new Set(items.map((i) => i.canonicalId));
	const inDegree = /* @__PURE__ */ new Map();
	const adjacency = /* @__PURE__ */ new Map();
	for (const id of nodeIds) {
		inDegree.set(id, 0);
		adjacency.set(id, []);
	}
	for (const dep of dependencies) {
		if (!nodeIds.has(dep.predecessorCanonicalId) || !nodeIds.has(dep.successorCanonicalId)) continue;
		const current = inDegree.get(dep.successorCanonicalId) ?? 0;
		inDegree.set(dep.successorCanonicalId, current + 1);
		const adj = adjacency.get(dep.predecessorCanonicalId) ?? [];
		adj.push(dep.successorCanonicalId);
		adjacency.set(dep.predecessorCanonicalId, adj);
	}
	const queue = [];
	for (const [id, degree] of inDegree) if (degree === 0) queue.push(id);
	const processed = /* @__PURE__ */ new Set();
	while (queue.length > 0) {
		const current = queue.shift();
		processed.add(current);
		const neighbors = adjacency.get(current) ?? [];
		for (const neighbor of neighbors) {
			const deg = (inDegree.get(neighbor) ?? 0) - 1;
			inDegree.set(neighbor, deg);
			if (deg === 0) queue.push(neighbor);
		}
	}
	const cycleNodes = Array.from(nodeIds).filter((id) => !processed.has(id));
	return {
		hasCycle: cycleNodes.length > 0,
		cycleNodes
	};
}
//#endregion
export { validateCanonicalTimeplan };
