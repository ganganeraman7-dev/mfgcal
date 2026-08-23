globalThis.process ??= {};
globalThis.process.env ??= {};
import { a as VALID_PRIORITIES, i as VALID_ITEM_TYPES, o as VALID_TASK_STATUSES } from "./types_Cy2r8sKf.mjs";
//#region src/lib/timeplan-import/import-transformation-engine.ts
/**
* Transform a canonical timeplan into a normalized representation.
*
* This function is DETERMINISTIC: the same input always produces the same output.
* It does NOT mutate the input — returns a new object.
* It does NOT access the database or any external service.
*
* @param timeplan - Raw canonical timeplan from adapter
* @returns TransformationResult with normalized timeplan and warnings
*/
function transformCanonicalTimeplan(timeplan) {
	if (!timeplan) return {
		timeplan,
		warnings: [],
		summary: createEmptySummary(),
		success: false,
		error: "Input timeplan is null or undefined"
	};
	if (!timeplan.items || !Array.isArray(timeplan.items)) return {
		timeplan,
		warnings: [],
		summary: createEmptySummary(),
		success: false,
		error: "Input timeplan has no items array"
	};
	const warnings = [];
	const mSummary = {
		totalItems: timeplan.items.length,
		itemsNormalized: 0,
		totalDependencies: timeplan.dependencies?.length ?? 0,
		duplicateDependenciesRemoved: 0,
		namesTrimmed: 0,
		datesNormalized: 0,
		durationsNormalized: 0,
		prioritiesDefaulted: 0,
		statusesDefaulted: 0,
		percentCompletesClamped: 0
	};
	const transformedItems = [];
	for (const item of timeplan.items) {
		const { normalized, itemWarnings, wasNormalized } = normalizeItem(item);
		transformedItems.push(normalized);
		warnings.push(...itemWarnings);
		if (wasNormalized) mSummary.itemsNormalized++;
		for (const w of itemWarnings) {
			if (w.field === "name") mSummary.namesTrimmed++;
			if (w.field === "startDate" || w.field === "finishDate") mSummary.datesNormalized++;
			if (w.field === "durationDays") mSummary.durationsNormalized++;
			if (w.field === "priority") mSummary.prioritiesDefaulted++;
			if (w.field === "status") mSummary.statusesDefaulted++;
			if (w.field === "percentComplete") mSummary.percentCompletesClamped++;
		}
	}
	const { normalized: transformedDeps, removed, depWarnings } = normalizeDependencies(timeplan.dependencies || []);
	warnings.push(...depWarnings);
	mSummary.duplicateDependenciesRemoved = removed;
	const transformedResources = normalizeResources(timeplan.resources || []);
	return {
		timeplan: {
			source: timeplan.source,
			project: timeplan.project,
			items: transformedItems,
			dependencies: transformedDeps,
			resources: transformedResources,
			calendar: timeplan.calendar
		},
		warnings,
		summary: mSummary,
		success: true
	};
}
function normalizeItem(item) {
	const itemWarnings = [];
	let wasNormalized = false;
	let name = item.name;
	if (name && name !== name.trim()) {
		itemWarnings.push({
			code: "NAME_TRIMMED",
			message: `Task name trimmed from "${name}" to "${name.trim()}"`,
			canonicalId: item.canonicalId,
			field: "name",
			originalValue: name,
			normalizedValue: name.trim()
		});
		name = name.trim();
		wasNormalized = true;
	}
	let itemType = item.itemType;
	if (!VALID_ITEM_TYPES.includes(itemType)) {
		itemWarnings.push({
			code: "ITEM_TYPE_DEFAULTED",
			message: `Invalid item type "${itemType}" defaulted to "TASK"`,
			canonicalId: item.canonicalId,
			field: "itemType",
			originalValue: itemType,
			normalizedValue: "TASK"
		});
		itemType = "TASK";
		wasNormalized = true;
	}
	const startDate = normalizeDate(item.startDate, item.canonicalId, "startDate", itemWarnings);
	const finishDate = normalizeDate(item.finishDate, item.canonicalId, "finishDate", itemWarnings);
	if (startDate !== item.startDate || finishDate !== item.finishDate) wasNormalized = true;
	let durationDays = item.durationDays;
	if (durationDays !== void 0) {
		if (!Number.isFinite(durationDays)) {
			itemWarnings.push({
				code: "DURATION_NORMALIZED",
				message: `Non-finite duration "${durationDays}" set to undefined`,
				canonicalId: item.canonicalId,
				field: "durationDays",
				originalValue: durationDays,
				normalizedValue: void 0
			});
			durationDays = void 0;
			wasNormalized = true;
		} else if (itemType === "MILESTONE" && durationDays !== 0) {
			itemWarnings.push({
				code: "MILESTONE_DURATION_ZEROED",
				message: `Milestone duration ${durationDays} normalized to 0`,
				canonicalId: item.canonicalId,
				field: "durationDays",
				originalValue: durationDays,
				normalizedValue: 0
			});
			durationDays = 0;
			wasNormalized = true;
		}
	}
	let percentComplete = item.percentComplete;
	if (percentComplete !== void 0) if (!Number.isFinite(percentComplete)) {
		percentComplete = void 0;
		wasNormalized = true;
	} else if (percentComplete < 0) {
		itemWarnings.push({
			code: "PERCENT_COMPLETE_CLAMPED",
			message: `Percent complete ${percentComplete} clamped to 0`,
			canonicalId: item.canonicalId,
			field: "percentComplete",
			originalValue: percentComplete,
			normalizedValue: 0
		});
		percentComplete = 0;
		wasNormalized = true;
	} else if (percentComplete > 100) {
		itemWarnings.push({
			code: "PERCENT_COMPLETE_CLAMPED",
			message: `Percent complete ${percentComplete} clamped to 100`,
			canonicalId: item.canonicalId,
			field: "percentComplete",
			originalValue: percentComplete,
			normalizedValue: 100
		});
		percentComplete = 100;
		wasNormalized = true;
	} else {
		const rounded = Math.round(percentComplete);
		if (rounded !== percentComplete) {
			percentComplete = rounded;
			wasNormalized = true;
		}
	}
	let priority = item.priority;
	if (priority !== void 0 && !VALID_PRIORITIES.includes(priority)) {
		itemWarnings.push({
			code: "PRIORITY_DEFAULTED",
			message: `Invalid priority "${priority}" defaulted to "medium"`,
			canonicalId: item.canonicalId,
			field: "priority",
			originalValue: priority,
			normalizedValue: "medium"
		});
		priority = "medium";
		wasNormalized = true;
	}
	let status = item.status;
	if (status !== void 0 && !VALID_TASK_STATUSES.includes(status)) {
		itemWarnings.push({
			code: "STATUS_DEFAULTED",
			message: `Invalid status "${status}" defaulted to "not_started"`,
			canonicalId: item.canonicalId,
			field: "status",
			originalValue: status,
			normalizedValue: "not_started"
		});
		status = "not_started";
		wasNormalized = true;
	}
	let outlineLevel = item.outlineLevel;
	if (!Number.isFinite(outlineLevel) || outlineLevel < 1) {
		outlineLevel = 1;
		wasNormalized = true;
	} else outlineLevel = Math.round(outlineLevel);
	let parentCanonicalId = item.parentCanonicalId;
	if (parentCanonicalId === "") {
		parentCanonicalId = null;
		wasNormalized = true;
	}
	let description = item.description;
	if (description !== void 0 && description !== null) {
		const trimmed = description.trim();
		if (trimmed.length === 0) description = void 0;
		else if (trimmed !== description) {
			description = trimmed;
			wasNormalized = true;
		}
	}
	return {
		normalized: {
			canonicalId: item.canonicalId,
			externalTaskId: item.externalTaskId,
			externalTaskIdSecondary: item.externalTaskIdSecondary,
			externalSource: item.externalSource,
			wbs: item.wbs,
			outlineLevel,
			parentCanonicalId,
			itemType,
			name,
			description,
			category: item.category?.trim() || void 0,
			startDate,
			finishDate,
			durationDays,
			durationUnit: item.durationUnit,
			percentComplete,
			priority,
			status,
			constraintType: item.constraintType,
			constraintDate: normalizeDate(item.constraintDate, item.canonicalId, "constraintDate", []),
			departmentRaw: item.departmentRaw?.trim() || void 0,
			ownerRaw: item.ownerRaw?.trim() || void 0,
			resourceAssignments: item.resourceAssignments,
			baseline: item.baseline ? {
				baselineStart: normalizeDate(item.baseline.baselineStart, item.canonicalId, "baselineStart", []),
				baselineFinish: normalizeDate(item.baseline.baselineFinish, item.canonicalId, "baselineFinish", []),
				baselineDurationDays: item.baseline.baselineDurationDays
			} : void 0,
			sourceRow: item.sourceRow,
			customFields: item.customFields
		},
		itemWarnings,
		wasNormalized
	};
}
function normalizeDependencies(dependencies) {
	const depWarnings = [];
	const seen = /* @__PURE__ */ new Set();
	const normalized = [];
	let removed = 0;
	for (const dep of dependencies) {
		const key = `${dep.predecessorCanonicalId}|${dep.successorCanonicalId}|${dep.type}`;
		if (seen.has(key)) {
			depWarnings.push({
				code: "DUPLICATE_DEPENDENCY_REMOVED",
				message: `Duplicate dependency removed: ${dep.predecessorCanonicalId} → ${dep.successorCanonicalId} (${dep.type})`,
				field: "dependencies"
			});
			removed++;
			continue;
		}
		seen.add(key);
		let lagDays = dep.lagDays;
		if (!Number.isFinite(lagDays)) lagDays = 0;
		normalized.push({
			predecessorCanonicalId: dep.predecessorCanonicalId,
			successorCanonicalId: dep.successorCanonicalId,
			type: dep.type,
			lagDays,
			lagUnit: dep.lagUnit
		});
	}
	return {
		normalized,
		removed,
		depWarnings
	};
}
function normalizeResources(resources) {
	const seen = /* @__PURE__ */ new Set();
	const normalized = [];
	for (const res of resources) {
		if (seen.has(res.externalResourceId)) continue;
		seen.add(res.externalResourceId);
		normalized.push({
			externalResourceId: res.externalResourceId,
			name: res.name.trim(),
			type: res.type,
			group: res.group?.trim(),
			email: res.email?.trim()
		});
	}
	return normalized;
}
var ISO_DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;
/**
* Normalize a date value to YYYY-MM-DD format.
* Returns undefined for null/undefined/empty/invalid values.
* Strips time components if present.
*/
function normalizeDate(dateStr, canonicalId, field, warnings) {
	if (dateStr === void 0 || dateStr === null || dateStr === "") return;
	if (ISO_DATE_REGEX.test(dateStr)) return dateStr;
	if (dateStr.length >= 10 && /^\d{4}-\d{2}-\d{2}/.test(dateStr)) {
		const extracted = dateStr.substring(0, 10);
		if (ISO_DATE_REGEX.test(extracted)) {
			warnings.push({
				code: "DATE_TIME_STRIPPED",
				message: `Date-time "${dateStr}" normalized to date-only "${extracted}"`,
				canonicalId,
				field,
				originalValue: dateStr,
				normalizedValue: extracted
			});
			return extracted;
		}
	}
	warnings.push({
		code: "DATE_INVALID",
		message: `Could not normalize date value "${dateStr}"`,
		canonicalId,
		field,
		originalValue: dateStr,
		normalizedValue: void 0
	});
}
function createEmptySummary() {
	return {
		totalItems: 0,
		itemsNormalized: 0,
		totalDependencies: 0,
		duplicateDependenciesRemoved: 0,
		namesTrimmed: 0,
		datesNormalized: 0,
		durationsNormalized: 0,
		prioritiesDefaulted: 0,
		statusesDefaulted: 0,
		percentCompletesClamped: 0
	};
}
//#endregion
export { transformCanonicalTimeplan };
