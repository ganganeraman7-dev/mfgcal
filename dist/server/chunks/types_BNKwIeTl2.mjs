globalThis.process ??= {};
globalThis.process.env ??= {};
//#region src/lib/dependency/types.ts
/** All valid dependency types */
var VALID_DEPENDENCY_TYPES = [
	"FS",
	"SS",
	"FF",
	"SF"
];
/** Dependency engine limits for validation */
var DEPENDENCY_LIMITS = {
	MAX_LAG_DAYS: 365,
	MIN_LAG_DAYS: -365,
	MAX_DEPENDENCIES_PER_TEMPLATE: 500,
	MAX_DEPENDENCIES_PER_TASK: 50
};
/** Default pagination values */
var PAGINATION_DEFAULTS = {
	PAGE: 1,
	PER_PAGE: 25,
	MAX_PER_PAGE: 100
};
//#endregion
export { PAGINATION_DEFAULTS as n, VALID_DEPENDENCY_TYPES as r, DEPENDENCY_LIMITS as t };
