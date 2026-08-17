globalThis.process ??= {};
globalThis.process.env ??= {};
import { r as logAudit } from "./audit_BpYC0cKo.mjs";
import { _ as VALID_EXCEPTION_CATEGORIES, f as CALENDAR_LIMITS, g as PAGINATION_DEFAULTS, v as VALID_EXCEPTION_TYPES, y as VALID_RECURRENCE_TYPES } from "./calendar-service_CrKNFkHO.mjs";
//#region src/lib/calendar/calendar-exception-service.ts
/** Validate date format (YYYY-MM-DD) and ensure it's a valid calendar date */
function isValidDateFormat(dateStr) {
	if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return false;
	const [year, month, day] = dateStr.split("-").map(Number);
	const d = new Date(year, month - 1, day);
	return d.getFullYear() === year && d.getMonth() === month - 1 && d.getDate() === day;
}
/**
* Validate a single exception input.
*/
function validateExceptionInput(input) {
	const errors = [];
	if (!input.calendar_id || !input.calendar_id.trim()) errors.push({
		field: "calendar_id",
		message: "Calendar ID is required.",
		code: "required"
	});
	if (!input.exception_date || !input.exception_date.trim()) errors.push({
		field: "exception_date",
		message: "Exception date is required.",
		code: "required"
	});
	else if (!isValidDateFormat(input.exception_date.trim())) errors.push({
		field: "exception_date",
		message: "Invalid date format. Use YYYY-MM-DD.",
		code: "format"
	});
	if (!input.exception_type || !input.exception_type.trim()) errors.push({
		field: "exception_type",
		message: "Exception type is required.",
		code: "required"
	});
	else if (!VALID_EXCEPTION_TYPES.includes(input.exception_type)) errors.push({
		field: "exception_type",
		message: `Invalid exception type. Must be one of: ${VALID_EXCEPTION_TYPES.join(", ")}.`,
		code: "invalid"
	});
	if (!input.exception_category || !input.exception_category.trim()) errors.push({
		field: "exception_category",
		message: "Exception category is required.",
		code: "required"
	});
	else if (!VALID_EXCEPTION_CATEGORIES.includes(input.exception_category)) errors.push({
		field: "exception_category",
		message: `Invalid exception category. Must be one of: ${VALID_EXCEPTION_CATEGORIES.join(", ")}.`,
		code: "invalid"
	});
	if (!input.name || !input.name.trim()) errors.push({
		field: "name",
		message: "Exception name is required.",
		code: "required"
	});
	else if (input.name.trim().length > CALENDAR_LIMITS.EXCEPTION_NAME_MAX) errors.push({
		field: "name",
		message: `Exception name must be at most ${CALENDAR_LIMITS.EXCEPTION_NAME_MAX} characters.`,
		code: "max_length"
	});
	if (input.description && input.description.length > CALENDAR_LIMITS.EXCEPTION_DESCRIPTION_MAX) errors.push({
		field: "description",
		message: `Description must be at most ${CALENDAR_LIMITS.EXCEPTION_DESCRIPTION_MAX} characters.`,
		code: "max_length"
	});
	if (input.recurrence_type && !VALID_RECURRENCE_TYPES.includes(input.recurrence_type)) errors.push({
		field: "recurrence_type",
		message: `Invalid recurrence type. Must be one of: ${VALID_RECURRENCE_TYPES.join(", ")}.`,
		code: "invalid"
	});
	return errors;
}
/**
* Validate update exception input.
*/
function validateExceptionUpdate(input) {
	const errors = [];
	if (input.exception_date !== void 0) {
		if (!input.exception_date || !input.exception_date.trim()) errors.push({
			field: "exception_date",
			message: "Exception date cannot be empty.",
			code: "required"
		});
		else if (!isValidDateFormat(input.exception_date.trim())) errors.push({
			field: "exception_date",
			message: "Invalid date format. Use YYYY-MM-DD.",
			code: "format"
		});
	}
	if (input.exception_type !== void 0) {
		if (!input.exception_type || !input.exception_type.trim()) errors.push({
			field: "exception_type",
			message: "Exception type cannot be empty.",
			code: "required"
		});
		else if (!VALID_EXCEPTION_TYPES.includes(input.exception_type)) errors.push({
			field: "exception_type",
			message: `Invalid exception type. Must be one of: ${VALID_EXCEPTION_TYPES.join(", ")}.`,
			code: "invalid"
		});
	}
	if (input.exception_category !== void 0) {
		if (!input.exception_category || !input.exception_category.trim()) errors.push({
			field: "exception_category",
			message: "Exception category cannot be empty.",
			code: "required"
		});
		else if (!VALID_EXCEPTION_CATEGORIES.includes(input.exception_category)) errors.push({
			field: "exception_category",
			message: `Invalid exception category. Must be one of: ${VALID_EXCEPTION_CATEGORIES.join(", ")}.`,
			code: "invalid"
		});
	}
	if (input.name !== void 0) {
		if (!input.name || !input.name.trim()) errors.push({
			field: "name",
			message: "Exception name cannot be empty.",
			code: "required"
		});
		else if (input.name.trim().length > CALENDAR_LIMITS.EXCEPTION_NAME_MAX) errors.push({
			field: "name",
			message: `Exception name must be at most ${CALENDAR_LIMITS.EXCEPTION_NAME_MAX} characters.`,
			code: "max_length"
		});
	}
	if (input.description !== void 0 && input.description !== null) {
		if (input.description.length > CALENDAR_LIMITS.EXCEPTION_DESCRIPTION_MAX) errors.push({
			field: "description",
			message: `Description must be at most ${CALENDAR_LIMITS.EXCEPTION_DESCRIPTION_MAX} characters.`,
			code: "max_length"
		});
	}
	if (input.recurrence_type !== void 0) {
		if (!VALID_RECURRENCE_TYPES.includes(input.recurrence_type)) errors.push({
			field: "recurrence_type",
			message: `Invalid recurrence type. Must be one of: ${VALID_RECURRENCE_TYPES.join(", ")}.`,
			code: "invalid"
		});
	}
	return errors;
}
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
* Create a single calendar exception.
* Validates input, checks calendar ownership, prevents duplicates.
*/
async function createException(db, companyId, input, userId, userEmail, ipAddress) {
	const errors = validateExceptionInput(input);
	if (errors.length > 0) return {
		success: false,
		error: "Validation failed.",
		errors
	};
	const calendarId = input.calendar_id.trim();
	const exceptionDate = input.exception_date.trim();
	const name = input.name.trim();
	if (!await db.prepare(`SELECT id, company_id FROM calendar_master WHERE id = ? AND company_id = ?`).bind(calendarId, companyId).first()) return {
		success: false,
		error: "Calendar not found or does not belong to this company."
	};
	if (await db.prepare(`SELECT id FROM calendar_exceptions WHERE calendar_id = ? AND exception_date = ? AND exception_type = ?`).bind(calendarId, exceptionDate, input.exception_type).first()) return {
		success: false,
		error: "Validation failed.",
		errors: [{
			field: "exception_date",
			message: `An exception of type "${input.exception_type}" already exists for this date on this calendar.`,
			code: "duplicate"
		}]
	};
	const id = crypto.randomUUID();
	const isRecurring = input.is_recurring ? 1 : 0;
	const recurrenceType = input.is_recurring ? input.recurrence_type || "yearly" : "none";
	await db.prepare(`INSERT INTO calendar_exceptions (id, company_id, calendar_id, exception_date, exception_type, exception_category, name, description, is_recurring, recurrence_type, created_by, updated_by)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).bind(id, companyId, calendarId, exceptionDate, input.exception_type, input.exception_category, name, input.description?.trim() || null, isRecurring, recurrenceType, userId, userId).run();
	const created = await db.prepare(`SELECT * FROM calendar_exceptions WHERE id = ? AND company_id = ?`).bind(id, companyId).first();
	await auditCalendarAction(db, "calendar.exception_created", userId, userEmail, calendarId, null, created, ipAddress);
	return {
		success: true,
		data: created
	};
}
/**
* Get a single exception by ID.
* Returns null if not found or not owned by company.
*/
async function getException(db, companyId, exceptionId) {
	return await db.prepare(`SELECT * FROM calendar_exceptions WHERE id = ? AND company_id = ?`).bind(exceptionId, companyId).first() || null;
}
/**
* Update an existing calendar exception.
*/
async function updateException(db, companyId, exceptionId, input, userId, userEmail, ipAddress) {
	const errors = validateExceptionUpdate(input);
	if (errors.length > 0) return {
		success: false,
		error: "Validation failed.",
		errors
	};
	const existing = await db.prepare(`SELECT * FROM calendar_exceptions WHERE id = ? AND company_id = ?`).bind(exceptionId, companyId).first();
	if (!existing) return {
		success: false,
		error: "Exception not found."
	};
	const newDate = input.exception_date?.trim() || existing.exception_date;
	const newType = input.exception_type || existing.exception_type;
	if (newDate !== existing.exception_date || newType !== existing.exception_type) {
		if (await db.prepare(`SELECT id FROM calendar_exceptions WHERE calendar_id = ? AND exception_date = ? AND exception_type = ? AND id != ?`).bind(existing.calendar_id, newDate, newType, exceptionId).first()) return {
			success: false,
			error: "Validation failed.",
			errors: [{
				field: "exception_date",
				message: `An exception of type "${newType}" already exists for this date on this calendar.`,
				code: "duplicate"
			}]
		};
	}
	const setClauses = ["updated_at = datetime('now')", "updated_by = ?"];
	const updateParams = [userId];
	if (input.exception_date !== void 0) {
		setClauses.push("exception_date = ?");
		updateParams.push(input.exception_date.trim());
	}
	if (input.exception_type !== void 0) {
		setClauses.push("exception_type = ?");
		updateParams.push(input.exception_type);
	}
	if (input.exception_category !== void 0) {
		setClauses.push("exception_category = ?");
		updateParams.push(input.exception_category);
	}
	if (input.name !== void 0) {
		setClauses.push("name = ?");
		updateParams.push(input.name.trim());
	}
	if (input.description !== void 0) {
		setClauses.push("description = ?");
		updateParams.push(input.description?.trim() || null);
	}
	if (input.is_recurring !== void 0) {
		setClauses.push("is_recurring = ?");
		updateParams.push(input.is_recurring ? 1 : 0);
		if (input.is_recurring) {
			setClauses.push("recurrence_type = ?");
			updateParams.push(input.recurrence_type || "yearly");
		} else {
			setClauses.push("recurrence_type = ?");
			updateParams.push("none");
		}
	} else if (input.recurrence_type !== void 0) {
		setClauses.push("recurrence_type = ?");
		updateParams.push(input.recurrence_type);
	}
	updateParams.push(exceptionId, companyId);
	await db.prepare(`UPDATE calendar_exceptions SET ${setClauses.join(", ")} WHERE id = ? AND company_id = ?`).bind(...updateParams).run();
	const updated = await db.prepare(`SELECT * FROM calendar_exceptions WHERE id = ? AND company_id = ?`).bind(exceptionId, companyId).first();
	await auditCalendarAction(db, "calendar.exception_updated", userId, userEmail, existing.calendar_id, existing, updated, ipAddress);
	return {
		success: true,
		data: updated
	};
}
/**
* Delete a calendar exception by ID.
*/
async function deleteException(db, companyId, exceptionId, userId, userEmail, ipAddress) {
	const existing = await db.prepare(`SELECT * FROM calendar_exceptions WHERE id = ? AND company_id = ?`).bind(exceptionId, companyId).first();
	if (!existing) return {
		success: false,
		error: "Exception not found."
	};
	await db.prepare(`DELETE FROM calendar_exceptions WHERE id = ? AND company_id = ?`).bind(exceptionId, companyId).run();
	await auditCalendarAction(db, "calendar.exception_deleted", userId, userEmail, existing.calendar_id, existing, null, ipAddress);
	return { success: true };
}
/**
* List exceptions with filtering, search, sorting, and pagination.
* Supports filtering by calendar, date range, type, category, and recurrence.
*/
async function listExceptions(db, companyId, options = {}) {
	const { calendar_id, date_from, date_to, exception_type, exception_category, is_recurring, search, sort_by = "exception_date", sort_dir = "asc", page = PAGINATION_DEFAULTS.PAGE, per_page = PAGINATION_DEFAULTS.PER_PAGE } = options;
	const safePage = Math.max(1, page);
	const safePerPage = Math.min(Math.max(1, per_page), PAGINATION_DEFAULTS.MAX_PER_PAGE);
	const offset = (safePage - 1) * safePerPage;
	const conditions = ["company_id = ?"];
	const params = [companyId];
	if (calendar_id) {
		conditions.push("calendar_id = ?");
		params.push(calendar_id);
	}
	if (date_from) {
		conditions.push("exception_date >= ?");
		params.push(date_from);
	}
	if (date_to) {
		conditions.push("exception_date <= ?");
		params.push(date_to);
	}
	if (exception_type) {
		conditions.push("exception_type = ?");
		params.push(exception_type);
	}
	if (exception_category) {
		conditions.push("exception_category = ?");
		params.push(exception_category);
	}
	if (is_recurring !== void 0) {
		conditions.push("is_recurring = ?");
		params.push(is_recurring ? 1 : 0);
	}
	if (search && search.trim()) {
		const term = `%${search.trim()}%`;
		conditions.push("(name LIKE ? OR description LIKE ?)");
		params.push(term, term);
	}
	const whereClause = conditions.join(" AND ");
	const safeSortBy = [
		"exception_date",
		"name",
		"exception_type",
		"exception_category",
		"created_at"
	].includes(sort_by) ? sort_by : "exception_date";
	const safeSortDir = sort_dir === "desc" ? "DESC" : "ASC";
	const total = (await db.prepare(`SELECT COUNT(*) as cnt FROM calendar_exceptions WHERE ${whereClause}`).bind(...params).first())?.cnt || 0;
	return {
		items: (await db.prepare(`SELECT * FROM calendar_exceptions WHERE ${whereClause} ORDER BY ${safeSortBy} ${safeSortDir} LIMIT ? OFFSET ?`).bind(...params, safePerPage, offset).all()).results || [],
		total,
		page: safePage,
		per_page: safePerPage,
		total_pages: Math.ceil(total / safePerPage)
	};
}
/**
* Bulk create calendar exceptions.
* Skips duplicates (same calendar + date + type) and reports them in the result.
* Validates each exception individually.
*/
async function bulkCreateExceptions(db, companyId, input, userId, userEmail, ipAddress) {
	const { calendar_id, exceptions } = input;
	if (!calendar_id || !calendar_id.trim()) return {
		success: false,
		error: "Calendar ID is required."
	};
	if (!exceptions || !Array.isArray(exceptions) || exceptions.length === 0) return {
		success: false,
		error: "At least one exception is required."
	};
	if (exceptions.length > CALENDAR_LIMITS.BULK_IMPORT_MAX) return {
		success: false,
		error: `Bulk import limited to ${CALENDAR_LIMITS.BULK_IMPORT_MAX} exceptions at a time.`
	};
	if (!await db.prepare(`SELECT id, company_id FROM calendar_master WHERE id = ? AND company_id = ?`).bind(calendar_id.trim(), companyId).first()) return {
		success: false,
		error: "Calendar not found or does not belong to this company."
	};
	const result = {
		created: 0,
		skipped: 0,
		errors: []
	};
	for (let i = 0; i < exceptions.length; i++) {
		const exc = exceptions[i];
		const exceptionInput = {
			...exc,
			calendar_id: calendar_id.trim()
		};
		const errors = validateExceptionInput(exceptionInput);
		if (errors.length > 0) {
			result.errors.push({
				index: i,
				date: exc.exception_date || "unknown",
				error: errors.map((e) => e.message).join(" ")
			});
			continue;
		}
		const exceptionDate = exceptionInput.exception_date.trim();
		if (await db.prepare(`SELECT id FROM calendar_exceptions WHERE calendar_id = ? AND exception_date = ? AND exception_type = ?`).bind(calendar_id.trim(), exceptionDate, exceptionInput.exception_type).first()) {
			result.skipped++;
			continue;
		}
		const id = crypto.randomUUID();
		const isRecurring = exceptionInput.is_recurring ? 1 : 0;
		const recurrenceType = exceptionInput.is_recurring ? exceptionInput.recurrence_type || "yearly" : "none";
		await db.prepare(`INSERT INTO calendar_exceptions (id, company_id, calendar_id, exception_date, exception_type, exception_category, name, description, is_recurring, recurrence_type, created_by, updated_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).bind(id, companyId, calendar_id.trim(), exceptionDate, exceptionInput.exception_type, exceptionInput.exception_category, exceptionInput.name.trim(), exceptionInput.description?.trim() || null, isRecurring, recurrenceType, userId, userId).run();
		result.created++;
	}
	await auditCalendarAction(db, "calendar.exceptions_bulk_created", userId, userEmail, calendar_id.trim(), null, result, ipAddress);
	return {
		success: true,
		data: result
	};
}
/**
* Export exceptions for a calendar as a flat array suitable for JSON/CSV export.
*/
async function exportExceptions(db, companyId, calendarId, userId, userEmail, options = {}, ipAddress) {
	if (!await db.prepare(`SELECT id, company_id FROM calendar_master WHERE id = ? AND company_id = ?`).bind(calendarId, companyId).first()) return {
		success: false,
		error: "Calendar not found or does not belong to this company."
	};
	const conditions = ["calendar_id = ?", "company_id = ?"];
	const params = [calendarId, companyId];
	if (options.date_from) {
		conditions.push("exception_date >= ?");
		params.push(options.date_from);
	}
	if (options.date_to) {
		conditions.push("exception_date <= ?");
		params.push(options.date_to);
	}
	const rows = ((await db.prepare(`SELECT exception_date, exception_type, exception_category, name, description, is_recurring, recurrence_type
     FROM calendar_exceptions WHERE ${conditions.join(" AND ")} ORDER BY exception_date ASC`).bind(...params).all()).results || []).map((r) => ({
		exception_date: r.exception_date,
		exception_type: r.exception_type,
		exception_category: r.exception_category,
		name: r.name,
		description: r.description,
		is_recurring: r.is_recurring === 1,
		recurrence_type: r.recurrence_type
	}));
	await auditCalendarAction(db, "calendar.exceptions_exported", userId, userEmail, calendarId, null, { count: rows.length }, ipAddress);
	return {
		success: true,
		data: rows
	};
}
/**
* Import exceptions from a flat array (same format as export).
* Uses bulkCreateExceptions internally for consistent duplicate handling.
*/
async function importExceptions(db, companyId, calendarId, data, userId, userEmail, ipAddress) {
	if (!data || !Array.isArray(data) || data.length === 0) return {
		success: false,
		error: "Import data is empty."
	};
	const result = await bulkCreateExceptions(db, companyId, {
		calendar_id: calendarId,
		exceptions: data.map((row) => ({
			calendar_id: calendarId,
			exception_date: row.exception_date,
			exception_type: row.exception_type,
			exception_category: row.exception_category,
			name: row.name,
			description: row.description,
			is_recurring: row.is_recurring,
			recurrence_type: row.recurrence_type
		}))
	}, userId, userEmail, ipAddress);
	if (result.success) await auditCalendarAction(db, "calendar.exceptions_imported", userId, userEmail, calendarId, null, result.data, ipAddress);
	return result;
}
//#endregion
export { getException as a, updateException as c, exportExceptions as i, createException as n, importExceptions as o, deleteException as r, listExceptions as s, bulkCreateExceptions as t };
