globalThis.process ??= {};
globalThis.process.env ??= {};
import { r as logAudit } from "./audit_BpYC0cKo.mjs";
//#region src/lib/calendar/types.ts
/** Weekday label map */
var WEEKDAY_LABELS = {
	0: "Sunday",
	1: "Monday",
	2: "Tuesday",
	3: "Wednesday",
	4: "Thursday",
	5: "Friday",
	6: "Saturday"
};
/** Valid exception types for validation */
var VALID_EXCEPTION_TYPES = [
	"holiday",
	"working_day",
	"half_day"
];
/** Valid exception categories for validation */
var VALID_EXCEPTION_CATEGORIES = [
	"national_holiday",
	"company_holiday",
	"plant_shutdown",
	"maintenance_shutdown",
	"festival_holiday",
	"emergency_shutdown",
	"special_working_day",
	"half_day",
	"other"
];
/** Valid recurrence types for validation */
var VALID_RECURRENCE_TYPES = ["none", "yearly"];
/** Exception type display labels */
var EXCEPTION_TYPE_LABELS = {
	holiday: "Holiday (Non-Working)",
	working_day: "Special Working Day",
	half_day: "Half Day"
};
/** Exception category display labels */
var EXCEPTION_CATEGORY_LABELS = {
	national_holiday: "National Holiday",
	company_holiday: "Company Holiday",
	plant_shutdown: "Plant Shutdown",
	maintenance_shutdown: "Maintenance Shutdown",
	festival_holiday: "Festival Holiday",
	emergency_shutdown: "Emergency Shutdown",
	special_working_day: "Special Working Day",
	half_day: "Half Day",
	other: "Other"
};
/** Validation limits */
var CALENDAR_LIMITS = {
	CALENDAR_CODE_MAX: 50,
	CALENDAR_NAME_MAX: 100,
	DESCRIPTION_MAX: 500,
	TIMEZONE_MAX: 100,
	EXCEPTION_NAME_MAX: 200,
	EXCEPTION_DESCRIPTION_MAX: 500,
	BULK_IMPORT_MAX: 500
};
/** Pagination defaults */
var PAGINATION_DEFAULTS = {
	PAGE: 1,
	PER_PAGE: 20,
	MAX_PER_PAGE: 100
};
/** Default working day pattern: Monday to Saturday (manufacturing standard) */
var DEFAULT_WORKING_PATTERN = [
	{
		weekday: 0,
		is_working_day: false
	},
	{
		weekday: 1,
		is_working_day: true
	},
	{
		weekday: 2,
		is_working_day: true
	},
	{
		weekday: 3,
		is_working_day: true
	},
	{
		weekday: 4,
		is_working_day: true
	},
	{
		weekday: 5,
		is_working_day: true
	},
	{
		weekday: 6,
		is_working_day: true
	}
];
//#endregion
//#region src/lib/calendar/calendar-service.ts
/**
* Validate calendar code format.
* Must be alphanumeric with hyphens/underscores, starting with a letter.
*/
function isValidCalendarCode(code) {
	return /^[A-Za-z][A-Za-z0-9_-]*$/.test(code);
}
/**
* Validate timezone string.
* Accepts IANA timezone format (e.g., "Asia/Kolkata", "America/New_York", "UTC").
*/
function isValidTimezone(tz) {
	return /^[A-Za-z_]+\/[A-Za-z_]+$/.test(tz) || tz === "UTC";
}
/**
* Validate working day pattern input.
* Must have exactly 7 entries (one per weekday 0-6), at least 1 working day.
*/
function validateWorkingDays(days) {
	const errors = [];
	if (days.length !== 7) {
		errors.push({
			field: "working_days",
			message: "Working days must have exactly 7 entries (one per weekday).",
			code: "invalid_count"
		});
		return errors;
	}
	const weekdaysSeen = /* @__PURE__ */ new Set();
	for (const d of days) {
		if (d.weekday < 0 || d.weekday > 6 || !Number.isInteger(d.weekday)) errors.push({
			field: "working_days",
			message: `Invalid weekday value: ${d.weekday}. Must be 0-6.`,
			code: "invalid_weekday"
		});
		if (weekdaysSeen.has(d.weekday)) errors.push({
			field: "working_days",
			message: `Duplicate weekday: ${d.weekday}.`,
			code: "duplicate_weekday"
		});
		weekdaysSeen.add(d.weekday);
	}
	if (!days.some((d) => d.is_working_day)) errors.push({
		field: "working_days",
		message: "Calendar must have at least one working day.",
		code: "no_working_days"
	});
	return errors;
}
/**
* Validate input for creating a calendar.
*/
function validateCreate(input) {
	const errors = [];
	if (!input.calendar_code || !input.calendar_code.trim()) errors.push({
		field: "calendar_code",
		message: "Calendar code is required.",
		code: "required"
	});
	else if (input.calendar_code.trim().length > CALENDAR_LIMITS.CALENDAR_CODE_MAX) errors.push({
		field: "calendar_code",
		message: `Calendar code must be at most ${CALENDAR_LIMITS.CALENDAR_CODE_MAX} characters.`,
		code: "max_length"
	});
	else if (!isValidCalendarCode(input.calendar_code.trim())) errors.push({
		field: "calendar_code",
		message: "Calendar code must start with a letter and contain only letters, numbers, hyphens, and underscores.",
		code: "format"
	});
	if (!input.calendar_name || !input.calendar_name.trim()) errors.push({
		field: "calendar_name",
		message: "Calendar name is required.",
		code: "required"
	});
	else if (input.calendar_name.trim().length > CALENDAR_LIMITS.CALENDAR_NAME_MAX) errors.push({
		field: "calendar_name",
		message: `Calendar name must be at most ${CALENDAR_LIMITS.CALENDAR_NAME_MAX} characters.`,
		code: "max_length"
	});
	if (input.description && input.description.length > CALENDAR_LIMITS.DESCRIPTION_MAX) errors.push({
		field: "description",
		message: `Description must be at most ${CALENDAR_LIMITS.DESCRIPTION_MAX} characters.`,
		code: "max_length"
	});
	if (input.timezone) {
		if (input.timezone.length > CALENDAR_LIMITS.TIMEZONE_MAX) errors.push({
			field: "timezone",
			message: `Timezone must be at most ${CALENDAR_LIMITS.TIMEZONE_MAX} characters.`,
			code: "max_length"
		});
		else if (!isValidTimezone(input.timezone)) errors.push({
			field: "timezone",
			message: "Invalid timezone format. Use IANA format (e.g., \"Asia/Kolkata\").",
			code: "format"
		});
	}
	if (input.working_days) errors.push(...validateWorkingDays(input.working_days));
	return errors;
}
/**
* Validate input for updating a calendar.
* Only validates provided (non-undefined) fields.
*/
function validateUpdate(input) {
	const errors = [];
	if (input.calendar_code !== void 0) {
		if (!input.calendar_code || !input.calendar_code.trim()) errors.push({
			field: "calendar_code",
			message: "Calendar code cannot be empty.",
			code: "required"
		});
		else if (input.calendar_code.trim().length > CALENDAR_LIMITS.CALENDAR_CODE_MAX) errors.push({
			field: "calendar_code",
			message: `Calendar code must be at most ${CALENDAR_LIMITS.CALENDAR_CODE_MAX} characters.`,
			code: "max_length"
		});
		else if (!isValidCalendarCode(input.calendar_code.trim())) errors.push({
			field: "calendar_code",
			message: "Calendar code must start with a letter and contain only letters, numbers, hyphens, and underscores.",
			code: "format"
		});
	}
	if (input.calendar_name !== void 0) {
		if (!input.calendar_name || !input.calendar_name.trim()) errors.push({
			field: "calendar_name",
			message: "Calendar name cannot be empty.",
			code: "required"
		});
		else if (input.calendar_name.trim().length > CALENDAR_LIMITS.CALENDAR_NAME_MAX) errors.push({
			field: "calendar_name",
			message: `Calendar name must be at most ${CALENDAR_LIMITS.CALENDAR_NAME_MAX} characters.`,
			code: "max_length"
		});
	}
	if (input.description !== void 0 && input.description !== null) {
		if (input.description.length > CALENDAR_LIMITS.DESCRIPTION_MAX) errors.push({
			field: "description",
			message: `Description must be at most ${CALENDAR_LIMITS.DESCRIPTION_MAX} characters.`,
			code: "max_length"
		});
	}
	if (input.timezone !== void 0) {
		if (!input.timezone || !input.timezone.trim()) errors.push({
			field: "timezone",
			message: "Timezone cannot be empty.",
			code: "required"
		});
		else if (input.timezone.length > CALENDAR_LIMITS.TIMEZONE_MAX) errors.push({
			field: "timezone",
			message: `Timezone must be at most ${CALENDAR_LIMITS.TIMEZONE_MAX} characters.`,
			code: "max_length"
		});
		else if (!isValidTimezone(input.timezone)) errors.push({
			field: "timezone",
			message: "Invalid timezone format. Use IANA format (e.g., \"Asia/Kolkata\").",
			code: "format"
		});
	}
	if (input.working_days !== void 0) errors.push(...validateWorkingDays(input.working_days));
	return errors;
}
/**
* Check if a calendar_code already exists for this company (excluding a given ID).
*/
async function isCodeDuplicate(db, companyId, code, excludeId) {
	const normalizedCode = code.trim().toUpperCase();
	const query = excludeId ? `SELECT id FROM calendar_master WHERE company_id = ? AND UPPER(calendar_code) = ? AND id != ?` : `SELECT id FROM calendar_master WHERE company_id = ? AND UPPER(calendar_code) = ?`;
	const params = excludeId ? [
		companyId,
		normalizedCode,
		excludeId
	] : [companyId, normalizedCode];
	return !!await db.prepare(query).bind(...params).first();
}
/**
* Check if a calendar_name already exists for this company (excluding a given ID).
*/
async function isNameDuplicate(db, companyId, name, excludeId) {
	const normalizedName = name.trim().toLowerCase();
	const query = excludeId ? `SELECT id FROM calendar_master WHERE company_id = ? AND LOWER(calendar_name) = ? AND id != ?` : `SELECT id FROM calendar_master WHERE company_id = ? AND LOWER(calendar_name) = ?`;
	const params = excludeId ? [
		companyId,
		normalizedName,
		excludeId
	] : [companyId, normalizedName];
	return !!await db.prepare(query).bind(...params).first();
}
/**
* Log an audit event for calendar operations.
*/
async function auditCalendarAction(db, action, userId, userEmail, calendarId, oldValue, newValue, ipAddress) {
	await logAudit(db, {
		userId,
		userEmail,
		action,
		entityType: "calendar",
		entityId: calendarId,
		oldValue,
		newValue,
		ipAddress
	});
}
/**
* Insert 7 working day rows for a calendar.
*/
async function insertWorkingDays(db, calendarId, pattern) {
	for (const day of pattern) {
		const id = crypto.randomUUID();
		await db.prepare(`INSERT INTO calendar_working_days (id, calendar_id, weekday, is_working_day) VALUES (?, ?, ?, ?)`).bind(id, calendarId, day.weekday, day.is_working_day ? 1 : 0).run();
	}
}
/**
* Get working days for a calendar.
*/
async function getWorkingDaysForCalendar(db, calendarId) {
	return (await db.prepare(`SELECT * FROM calendar_working_days WHERE calendar_id = ? ORDER BY weekday ASC`).bind(calendarId).all()).results || [];
}
/**
* Create a new calendar with its working day pattern.
* Creates 7 calendar_working_days rows atomically alongside the calendar.
* Business Rule: The first calendar created for a company automatically becomes the default,
* ensuring every company always has exactly one default calendar.
*/
async function createCalendar(db, companyId, input, userId, userEmail, ipAddress) {
	const errors = validateCreate(input);
	if (errors.length > 0) return {
		success: false,
		error: "Validation failed.",
		errors
	};
	const code = input.calendar_code.trim();
	const name = input.calendar_name.trim();
	if (await isCodeDuplicate(db, companyId, code)) return {
		success: false,
		error: "Validation failed.",
		errors: [{
			field: "calendar_code",
			message: "A calendar with this code already exists.",
			code: "duplicate"
		}]
	};
	if (await isNameDuplicate(db, companyId, name)) return {
		success: false,
		error: "Validation failed.",
		errors: [{
			field: "calendar_name",
			message: "A calendar with this name already exists.",
			code: "duplicate"
		}]
	};
	const id = crypto.randomUUID();
	const timezone = input.timezone?.trim() || "Asia/Kolkata";
	const isDefault = ((await db.prepare(`SELECT COUNT(*) as cnt FROM calendar_master WHERE company_id = ?`).bind(companyId).first())?.cnt || 0) === 0 ? 1 : input.is_default ? 1 : 0;
	if (isDefault) await db.prepare(`UPDATE calendar_master SET is_default = 0, updated_at = datetime('now'), updated_by = ? WHERE company_id = ? AND is_default = 1`).bind(userId, companyId).run();
	await db.prepare(`INSERT INTO calendar_master (id, company_id, calendar_code, calendar_name, description, timezone, is_default, is_active, created_by, updated_by)
     VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?, ?)`).bind(id, companyId, code, name, input.description?.trim() || null, timezone, isDefault, userId, userId).run();
	await insertWorkingDays(db, id, input.working_days || DEFAULT_WORKING_PATTERN);
	const calendar = await db.prepare(`SELECT * FROM calendar_master WHERE id = ? AND company_id = ?`).bind(id, companyId).first();
	const workingDays = await getWorkingDaysForCalendar(db, id);
	const result = {
		...calendar,
		working_days: workingDays
	};
	await auditCalendarAction(db, "calendar.created", userId, userEmail, id, null, result, ipAddress);
	return {
		success: true,
		data: result
	};
}
/**
* Get a single calendar by ID with its working day pattern.
* Returns null if not found or does not belong to the company.
*/
async function getCalendar(db, companyId, calendarId) {
	const row = await db.prepare(`SELECT * FROM calendar_master WHERE id = ? AND company_id = ?`).bind(calendarId, companyId).first();
	if (!row) return null;
	const workingDays = await getWorkingDaysForCalendar(db, calendarId);
	return {
		...row,
		working_days: workingDays
	};
}
/**
* Get the default active calendar for a company.
*/
async function getDefaultCalendar(db, companyId) {
	const row = await db.prepare(`SELECT * FROM calendar_master WHERE company_id = ? AND is_default = 1 AND is_active = 1 LIMIT 1`).bind(companyId).first();
	if (!row) return null;
	const workingDays = await getWorkingDaysForCalendar(db, row.id);
	return {
		...row,
		working_days: workingDays
	};
}
/**
* List calendars with filtering, searching, sorting, and pagination.
*/
async function listCalendars(db, companyId, options = {}) {
	const { search, is_active, is_default, sort_by = "created_at", sort_dir = "desc", page = PAGINATION_DEFAULTS.PAGE, per_page = PAGINATION_DEFAULTS.PER_PAGE } = options;
	const safePage = Math.max(1, page);
	const safePerPage = Math.min(Math.max(1, per_page), PAGINATION_DEFAULTS.MAX_PER_PAGE);
	const offset = (safePage - 1) * safePerPage;
	const conditions = ["company_id = ?"];
	const params = [companyId];
	if (is_active !== void 0) {
		conditions.push("is_active = ?");
		params.push(is_active ? 1 : 0);
	}
	if (is_default !== void 0) {
		conditions.push("is_default = ?");
		params.push(is_default ? 1 : 0);
	}
	if (search && search.trim()) {
		const term = `%${search.trim()}%`;
		conditions.push("(calendar_name LIKE ? OR calendar_code LIKE ? OR description LIKE ?)");
		params.push(term, term, term);
	}
	const whereClause = conditions.join(" AND ");
	const safeSortBy = [
		"calendar_name",
		"calendar_code",
		"created_at",
		"updated_at",
		"is_default"
	].includes(sort_by) ? sort_by : "created_at";
	const safeSortDir = sort_dir === "asc" ? "ASC" : "DESC";
	const total = (await db.prepare(`SELECT COUNT(*) as cnt FROM calendar_master WHERE ${whereClause}`).bind(...params).first())?.cnt || 0;
	return {
		items: (await db.prepare(`SELECT * FROM calendar_master WHERE ${whereClause} ORDER BY ${safeSortBy} ${safeSortDir} LIMIT ? OFFSET ?`).bind(...params, safePerPage, offset).all()).results || [],
		total,
		page: safePage,
		per_page: safePerPage,
		total_pages: Math.ceil(total / safePerPage)
	};
}
/**
* Update a calendar's metadata and/or working day pattern.
*/
async function updateCalendar(db, companyId, calendarId, input, userId, userEmail, ipAddress) {
	const errors = validateUpdate(input);
	if (errors.length > 0) return {
		success: false,
		error: "Validation failed.",
		errors
	};
	const existing = await db.prepare(`SELECT * FROM calendar_master WHERE id = ? AND company_id = ?`).bind(calendarId, companyId).first();
	if (!existing) return {
		success: false,
		error: "Calendar not found."
	};
	const code = input.calendar_code?.trim();
	const name = input.calendar_name?.trim();
	if (code && await isCodeDuplicate(db, companyId, code, calendarId)) return {
		success: false,
		error: "Validation failed.",
		errors: [{
			field: "calendar_code",
			message: "A calendar with this code already exists.",
			code: "duplicate"
		}]
	};
	if (name && await isNameDuplicate(db, companyId, name, calendarId)) return {
		success: false,
		error: "Validation failed.",
		errors: [{
			field: "calendar_name",
			message: "A calendar with this name already exists.",
			code: "duplicate"
		}]
	};
	const setClauses = ["updated_at = datetime('now')", "updated_by = ?"];
	const updateParams = [userId];
	if (code !== void 0) {
		setClauses.push("calendar_code = ?");
		updateParams.push(code);
	}
	if (name !== void 0) {
		setClauses.push("calendar_name = ?");
		updateParams.push(name);
	}
	if (input.description !== void 0) {
		setClauses.push("description = ?");
		updateParams.push(input.description?.trim() || null);
	}
	if (input.timezone !== void 0) {
		setClauses.push("timezone = ?");
		updateParams.push(input.timezone.trim());
	}
	if (input.is_default !== void 0) {
		const isDefault = input.is_default ? 1 : 0;
		if (isDefault && !existing.is_active) return {
			success: false,
			error: "Archived calendars cannot be set as default."
		};
		if (!isDefault && existing.is_default) return {
			success: false,
			error: "Cannot remove default status. Use \"Set Default\" on another calendar to transfer the default."
		};
		if (isDefault) await db.prepare(`UPDATE calendar_master SET is_default = 0, updated_at = datetime('now'), updated_by = ? WHERE company_id = ? AND is_default = 1 AND id != ?`).bind(userId, companyId, calendarId).run();
		setClauses.push("is_default = ?");
		updateParams.push(isDefault);
	}
	updateParams.push(calendarId, companyId);
	await db.prepare(`UPDATE calendar_master SET ${setClauses.join(", ")} WHERE id = ? AND company_id = ?`).bind(...updateParams).run();
	if (input.working_days) {
		await db.prepare(`DELETE FROM calendar_working_days WHERE calendar_id = ?`).bind(calendarId).run();
		await insertWorkingDays(db, calendarId, input.working_days);
	}
	const updated = await getCalendar(db, companyId, calendarId);
	await auditCalendarAction(db, input.working_days ? "calendar.working_week_updated" : "calendar.updated", userId, userEmail, calendarId, existing, updated, ipAddress);
	return {
		success: true,
		data: updated
	};
}
/**
* Archive a calendar (soft deactivate).
* Business Rule: Default calendar cannot be archived — another calendar must be promoted first.
* The system must never leave a company without a default calendar.
*/
async function archiveCalendar(db, companyId, calendarId, userId, userEmail, ipAddress) {
	const existing = await db.prepare(`SELECT * FROM calendar_master WHERE id = ? AND company_id = ?`).bind(calendarId, companyId).first();
	if (!existing) return {
		success: false,
		error: "Calendar not found."
	};
	if (existing.is_default) return {
		success: false,
		error: "Default calendar cannot be archived. Set another calendar as default first."
	};
	if (!existing.is_active) return {
		success: false,
		error: "Calendar is already archived."
	};
	await db.prepare(`UPDATE calendar_master SET is_active = 0, updated_at = datetime('now'), updated_by = ? WHERE id = ? AND company_id = ?`).bind(userId, calendarId, companyId).run();
	const updated = await db.prepare(`SELECT * FROM calendar_master WHERE id = ? AND company_id = ?`).bind(calendarId, companyId).first();
	await auditCalendarAction(db, "calendar.archived", userId, userEmail, calendarId, existing, updated, ipAddress);
	return {
		success: true,
		data: updated
	};
}
/**
* Restore an archived calendar.
*/
async function restoreCalendar(db, companyId, calendarId, userId, userEmail, ipAddress) {
	const existing = await db.prepare(`SELECT * FROM calendar_master WHERE id = ? AND company_id = ?`).bind(calendarId, companyId).first();
	if (!existing) return {
		success: false,
		error: "Calendar not found."
	};
	if (existing.is_active) return {
		success: false,
		error: "Calendar is already active."
	};
	await db.prepare(`UPDATE calendar_master SET is_active = 1, updated_at = datetime('now'), updated_by = ? WHERE id = ? AND company_id = ?`).bind(userId, calendarId, companyId).run();
	const updated = await db.prepare(`SELECT * FROM calendar_master WHERE id = ? AND company_id = ?`).bind(calendarId, companyId).first();
	await auditCalendarAction(db, "calendar.restored", userId, userEmail, calendarId, existing, updated, ipAddress);
	return {
		success: true,
		data: updated
	};
}
/**
* Activate a calendar (alias for restore — semantic clarity).
*/
async function activateCalendar(db, companyId, calendarId, userId, userEmail, ipAddress) {
	const existing = await db.prepare(`SELECT * FROM calendar_master WHERE id = ? AND company_id = ?`).bind(calendarId, companyId).first();
	if (!existing) return {
		success: false,
		error: "Calendar not found."
	};
	if (existing.is_active) return {
		success: false,
		error: "Calendar is already active."
	};
	await db.prepare(`UPDATE calendar_master SET is_active = 1, updated_at = datetime('now'), updated_by = ? WHERE id = ? AND company_id = ?`).bind(userId, calendarId, companyId).run();
	const updated = await db.prepare(`SELECT * FROM calendar_master WHERE id = ? AND company_id = ?`).bind(calendarId, companyId).first();
	await auditCalendarAction(db, "calendar.activated", userId, userEmail, calendarId, existing, updated, ipAddress);
	return {
		success: true,
		data: updated
	};
}
/**
* Deactivate a calendar.
* Business Rule: Default calendar cannot be deactivated — another calendar must be promoted first.
* The system must never leave a company without a default calendar.
*/
async function deactivateCalendar(db, companyId, calendarId, userId, userEmail, ipAddress) {
	const existing = await db.prepare(`SELECT * FROM calendar_master WHERE id = ? AND company_id = ?`).bind(calendarId, companyId).first();
	if (!existing) return {
		success: false,
		error: "Calendar not found."
	};
	if (existing.is_default) return {
		success: false,
		error: "Default calendar cannot be deactivated. Set another calendar as default first."
	};
	if (!existing.is_active) return {
		success: false,
		error: "Calendar is already inactive."
	};
	await db.prepare(`UPDATE calendar_master SET is_active = 0, updated_at = datetime('now'), updated_by = ? WHERE id = ? AND company_id = ?`).bind(userId, calendarId, companyId).run();
	const updated = await db.prepare(`SELECT * FROM calendar_master WHERE id = ? AND company_id = ?`).bind(calendarId, companyId).first();
	await auditCalendarAction(db, "calendar.deactivated", userId, userEmail, calendarId, existing, updated, ipAddress);
	return {
		success: true,
		data: updated
	};
}
/**
* Set a calendar as the company default.
* Unsets any previous default. Calendar must be active.
*/
async function setDefaultCalendar(db, companyId, calendarId, userId, userEmail, ipAddress) {
	const existing = await db.prepare(`SELECT * FROM calendar_master WHERE id = ? AND company_id = ?`).bind(calendarId, companyId).first();
	if (!existing) return {
		success: false,
		error: "Calendar not found."
	};
	if (!existing.is_active) return {
		success: false,
		error: "Archived calendars cannot be set as default."
	};
	if (existing.is_default) return {
		success: false,
		error: "Calendar is already the default."
	};
	await db.prepare(`UPDATE calendar_master SET is_default = 0, updated_at = datetime('now'), updated_by = ? WHERE company_id = ? AND is_default = 1`).bind(userId, companyId).run();
	await db.prepare(`UPDATE calendar_master SET is_default = 1, updated_at = datetime('now'), updated_by = ? WHERE id = ? AND company_id = ?`).bind(userId, calendarId, companyId).run();
	const updated = await db.prepare(`SELECT * FROM calendar_master WHERE id = ? AND company_id = ?`).bind(calendarId, companyId).first();
	await auditCalendarAction(db, "calendar.default_changed", userId, userEmail, calendarId, existing, updated, ipAddress);
	return {
		success: true,
		data: updated
	};
}
/**
* Update only the working week pattern for a calendar.
*/
async function updateWorkingWeek(db, companyId, calendarId, workingDays, userId, userEmail, ipAddress) {
	const errors = validateWorkingDays(workingDays);
	if (errors.length > 0) return {
		success: false,
		error: "Validation failed.",
		errors
	};
	const existing = await db.prepare(`SELECT * FROM calendar_master WHERE id = ? AND company_id = ?`).bind(calendarId, companyId).first();
	if (!existing) return {
		success: false,
		error: "Calendar not found."
	};
	const oldWorkingDays = await getWorkingDaysForCalendar(db, calendarId);
	await db.prepare(`DELETE FROM calendar_working_days WHERE calendar_id = ?`).bind(calendarId).run();
	await insertWorkingDays(db, calendarId, workingDays);
	await db.prepare(`UPDATE calendar_master SET updated_at = datetime('now'), updated_by = ? WHERE id = ? AND company_id = ?`).bind(userId, calendarId, companyId).run();
	const updated = await getCalendar(db, companyId, calendarId);
	await auditCalendarAction(db, "calendar.working_week_updated", userId, userEmail, calendarId, {
		...existing,
		working_days: oldWorkingDays
	}, updated, ipAddress);
	return {
		success: true,
		data: updated
	};
}
//#endregion
export { VALID_EXCEPTION_CATEGORIES as _, getCalendar as a, WEEKDAY_LABELS as b, restoreCalendar as c, updateWorkingWeek as d, CALENDAR_LIMITS as f, PAGINATION_DEFAULTS as g, EXCEPTION_TYPE_LABELS as h, deactivateCalendar as i, setDefaultCalendar as l, EXCEPTION_CATEGORY_LABELS as m, archiveCalendar as n, getDefaultCalendar as o, DEFAULT_WORKING_PATTERN as p, createCalendar as r, listCalendars as s, activateCalendar as t, updateCalendar as u, VALID_EXCEPTION_TYPES as v, VALID_RECURRENCE_TYPES as y };
