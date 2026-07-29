globalThis.process ??= {};
globalThis.process.env ??= {};
//#region src/lib/project/types.ts
/**
* Valid version status transitions.
* draft → published, archived
* published → archived, deprecated
* archived → draft (restore)
* deprecated → (terminal, no transitions out)
*/
var VALID_VERSION_TRANSITIONS = {
	draft: ["published", "archived"],
	published: ["archived", "deprecated"],
	archived: ["draft"],
	deprecated: []
};
/** Maximum field lengths for validation */
var PROJECT_TEMPLATE_LIMITS = {
	TEMPLATE_CODE_MAX: 50,
	TEMPLATE_NAME_MAX: 200,
	DESCRIPTION_MAX: 1e3,
	MAX_DURATION_DAYS: 3650,
	MIN_DURATION_DAYS: 1,
	VERSION_NOTES_MAX: 2e3
};
/** Maximum field lengths for milestone validation */
var MILESTONE_LIMITS = {
	MILESTONE_CODE_MAX: 50,
	MILESTONE_NAME_MAX: 200,
	DESCRIPTION_MAX: 2e3,
	CATEGORY_MAX: 100,
	MAX_DURATION_DAYS: 365,
	MIN_DURATION_DAYS: 1,
	MAX_SEQUENCE_NO: 9999,
	MAX_SORT_ORDER: 99999
};
/** Default pagination values */
var PAGINATION_DEFAULTS = {
	PAGE: 1,
	PER_PAGE: 25,
	MAX_PER_PAGE: 100
};
//#endregion
export { VALID_VERSION_TRANSITIONS as i, PAGINATION_DEFAULTS as n, PROJECT_TEMPLATE_LIMITS as r, MILESTONE_LIMITS as t };
