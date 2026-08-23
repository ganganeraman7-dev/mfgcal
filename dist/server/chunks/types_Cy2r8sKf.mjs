globalThis.process ??= {};
globalThis.process.env ??= {};
//#region src/lib/timeplan-import/types.ts
/** All valid item types */
var VALID_ITEM_TYPES = [
	"TASK",
	"SUMMARY_TASK",
	"MILESTONE"
];
/** All valid priorities */
var VALID_PRIORITIES = [
	"low",
	"medium",
	"high",
	"critical"
];
/** All valid statuses */
var VALID_TASK_STATUSES = [
	"not_started",
	"in_progress",
	"completed",
	"skipped",
	"blocked"
];
/** Maximum file sizes by format */
var IMPORT_FILE_LIMITS = {
	/** Maximum file size in bytes (50 MB) */
	MAX_FILE_SIZE_BYTES: 50 * 1024 * 1024,
	/** Maximum tasks per import */
	MAX_TASKS_PER_IMPORT: 1e4,
	/** Maximum dependencies per import */
	MAX_DEPENDENCIES_PER_IMPORT: 5e4
};
/** Allowed file extensions */
var ALLOWED_EXTENSIONS = {
	excel: [".xlsx", ".xls"],
	microsoft_project_mpp: [".mpp"],
	microsoft_project_xml: [".xml"]
};
/** All allowed extensions flattened */
var ALL_ALLOWED_EXTENSIONS = [
	".xlsx",
	".xls",
	".mpp",
	".xml"
];
//#endregion
export { VALID_PRIORITIES as a, VALID_ITEM_TYPES as i, ALL_ALLOWED_EXTENSIONS as n, VALID_TASK_STATUSES as o, IMPORT_FILE_LIMITS as r, ALLOWED_EXTENSIONS as t };
