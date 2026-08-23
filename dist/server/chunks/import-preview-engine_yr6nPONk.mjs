globalThis.process ??= {};
globalThis.process.env ??= {};
//#region src/lib/timeplan-import/import-preview-engine.ts
function generateSummary(timeplan) {
	let taskCount = 0;
	let summaryTaskCount = 0;
	let milestoneCount = 0;
	let itemsWithBaseline = 0;
	let itemsWithProgress = 0;
	let itemsWithConstraints = 0;
	for (const item of timeplan.items) {
		switch (item.itemType) {
			case "TASK":
				taskCount++;
				break;
			case "SUMMARY_TASK":
				summaryTaskCount++;
				break;
			case "MILESTONE":
				milestoneCount++;
				break;
		}
		if (item.baseline) itemsWithBaseline++;
		if (item.percentComplete !== void 0 && item.percentComplete > 0) itemsWithProgress++;
		if (item.constraintType && item.constraintType !== "none") itemsWithConstraints++;
	}
	return {
		totalItems: timeplan.items.length,
		taskCount,
		summaryTaskCount,
		milestoneCount,
		dependencyCount: timeplan.dependencies.length,
		resourceCount: timeplan.resources.length,
		itemsWithBaseline,
		itemsWithProgress,
		itemsWithConstraints
	};
}
function generateHierarchy(timeplan) {
	let maxDepth = 0;
	let rootItemCount = 0;
	const depthDistribution = {};
	for (const item of timeplan.items) {
		if (item.outlineLevel > maxDepth) maxDepth = item.outlineLevel;
		if (item.parentCanonicalId === null) rootItemCount++;
		depthDistribution[item.outlineLevel] = (depthDistribution[item.outlineLevel] || 0) + 1;
	}
	return {
		maxDepth,
		rootItemCount,
		depthDistribution
	};
}
function generateDateRange(timeplan) {
	let earliestStart = null;
	let latestFinish = null;
	let itemsWithoutDates = 0;
	for (const item of timeplan.items) {
		if (!item.startDate && !item.finishDate) {
			itemsWithoutDates++;
			continue;
		}
		if (item.startDate) {
			if (!earliestStart || item.startDate < earliestStart) earliestStart = item.startDate;
		}
		if (item.finishDate) {
			if (!latestFinish || item.finishDate > latestFinish) latestFinish = item.finishDate;
		}
	}
	let spanDays = null;
	if (earliestStart && latestFinish) {
		const start = new Date(earliestStart);
		const end = new Date(latestFinish);
		spanDays = Math.round((end.getTime() - start.getTime()) / (1e3 * 60 * 60 * 24));
	}
	return {
		earliestStart,
		latestFinish,
		spanDays,
		itemsWithoutDates
	};
}
function generateResources(timeplan) {
	const departmentSet = /* @__PURE__ */ new Set();
	const ownerSet = /* @__PURE__ */ new Set();
	for (const item of timeplan.items) {
		if (item.departmentRaw) departmentSet.add(item.departmentRaw);
		if (item.ownerRaw) ownerSet.add(item.ownerRaw);
	}
	const namedResources = timeplan.resources.map((r) => r.name);
	return {
		departments: Array.from(departmentSet).sort(),
		owners: Array.from(ownerSet).sort(),
		namedResources
	};
}
function generateDependencyBreakdown(timeplan) {
	let fs = 0, ss = 0, ff = 0, sf = 0, withLag = 0;
	for (const dep of timeplan.dependencies) {
		switch (dep.type) {
			case "FS":
				fs++;
				break;
			case "SS":
				ss++;
				break;
			case "FF":
				ff++;
				break;
			case "SF":
				sf++;
				break;
		}
		if (dep.lagDays !== 0) withLag++;
	}
	return {
		fs,
		ss,
		ff,
		sf,
		withLag
	};
}
/**
* TPI-5: Generate a full import preview from transformed and validated data.
*
* CRITICAL CONSISTENCY RULE:
* This preview is generated from the EXACT same normalized canonical timeplan
* that TPI-6 will consume for execution. The preview and execution use the
* same source of truth — preventing the UI from showing one thing while
* execution does another.
*
* @param timeplan - The TRANSFORMED canonical timeplan (post-normalization)
* @param validationResult - The validation result from validateCanonicalTimeplan()
* @param transformationResult - Optional transformation result for summary display
* @returns FullImportPreview for display to the user
*/
function generateFullImportPreview(timeplan, validationResult, transformationResult) {
	const validationStatus = determineValidationStatus(validationResult);
	const summary = generateSummary(timeplan);
	const hierarchy = generateHierarchy(timeplan);
	const dateRange = generateDateRange(timeplan);
	const resources = generateResources(timeplan);
	const dependencyBreakdown = generateDependencyBreakdown(timeplan);
	const itemMap = /* @__PURE__ */ new Map();
	for (const item of timeplan.items) itemMap.set(item.canonicalId, item);
	const itemErrors = /* @__PURE__ */ new Set();
	const itemWarnings = /* @__PURE__ */ new Set();
	for (const err of validationResult.errors) if (err.canonicalId) itemErrors.add(err.canonicalId);
	for (const warn of validationResult.warnings) if (warn.canonicalId) itemWarnings.add(warn.canonicalId);
	const tasks = timeplan.items.map((item) => ({
		canonicalId: item.canonicalId,
		externalTaskId: item.externalTaskId,
		name: item.name,
		itemType: item.itemType,
		outlineLevel: item.outlineLevel,
		parentCanonicalId: item.parentCanonicalId,
		startDate: item.startDate || null,
		finishDate: item.finishDate || null,
		durationDays: item.durationDays ?? null,
		percentComplete: item.percentComplete ?? null,
		priority: item.priority || null,
		status: item.status || null,
		wbs: item.wbs || null,
		department: item.departmentRaw || null,
		owner: item.ownerRaw || null,
		hasErrors: itemErrors.has(item.canonicalId),
		hasWarnings: itemWarnings.has(item.canonicalId)
	}));
	const dependencies = timeplan.dependencies.map((dep) => ({
		predecessorCanonicalId: dep.predecessorCanonicalId,
		predecessorName: itemMap.get(dep.predecessorCanonicalId)?.name || dep.predecessorCanonicalId,
		successorCanonicalId: dep.successorCanonicalId,
		successorName: itemMap.get(dep.successorCanonicalId)?.name || dep.successorCanonicalId,
		type: dep.type,
		lagDays: dep.lagDays
	}));
	return {
		validationStatus,
		summary,
		hierarchy,
		dateRange,
		resources,
		validation: {
			status: validationStatus,
			canProceed: validationStatus !== "INVALID",
			errorCount: validationResult.errors.length,
			warningCount: validationResult.warnings.length,
			errors: validationResult.errors.map((err) => ({
				code: err.code,
				severity: "error",
				message: err.message,
				taskName: err.canonicalId ? itemMap.get(err.canonicalId)?.name : void 0,
				canonicalId: err.canonicalId,
				field: err.field,
				sourceRow: err.sourceRow
			})),
			warnings: validationResult.warnings.map((warn) => ({
				code: warn.code,
				severity: "warning",
				message: warn.message,
				taskName: warn.canonicalId ? itemMap.get(warn.canonicalId)?.name : void 0,
				canonicalId: warn.canonicalId,
				field: warn.field,
				sourceRow: warn.sourceRow
			}))
		},
		tasks,
		dependencies,
		dependencyBreakdown,
		transformationSummary: transformationResult?.summary
	};
}
/**
* Determine the overall validation status from a validation result.
*/
function determineValidationStatus(result) {
	if (result.errors.length > 0) return "INVALID";
	if (result.warnings.length > 0) return "VALID_WITH_WARNINGS";
	return "VALID";
}
//#endregion
export { determineValidationStatus, generateFullImportPreview };
