globalThis.process ??= {};
globalThis.process.env ??= {};
import { r as logAudit } from "./audit_BpYC0cKo.mjs";
import { p as DEFAULT_WORKING_PATTERN, r as createCalendar } from "./calendar-service_CrKNFkHO.mjs";
import { t as bulkCreateExceptions } from "./calendar-exception-service_ogekr1Me.mjs";
//#region src/lib/calendar/seed.ts
/**
* Internal provisioning profile registry.
*
* Each entry defines a complete working week pattern that can be selected
* during calendar provisioning. The registry is the single source of truth
* for all predefined profiles.
*
* Future profiles (automotive, aerospace, electronics, medical, regional, etc.)
* can be added here without modifying any provisioning logic.
*/
var CALENDAR_PROFILES = {
	standard_5day: {
		label: "Standard 5-Day",
		description: "Monday–Friday working, Saturday–Sunday off. Common in IT, services, European manufacturing, offices.",
		default_timezone: "Asia/Kolkata",
		working_days: [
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
				is_working_day: false
			}
		]
	},
	manufacturing_6day: {
		label: "Manufacturing 6-Day",
		description: "Monday–Saturday working, Sunday off. Common in Indian manufacturing, sheet metal, rubber, automotive shops.",
		default_timezone: "Asia/Kolkata",
		working_days: DEFAULT_WORKING_PATTERN
	}
};
/**
* Resolve a profile from the internal registry.
* Returns the CalendarProfile or null if the profile key is not registered.
*/
function resolveProfile(profileKey) {
	return CALENDAR_PROFILES[profileKey] || null;
}
CALENDAR_PROFILES.standard_5day.working_days;
CALENDAR_PROFILES.manufacturing_6day.working_days;
var DEFAULT_CALENDAR_NAME = "Default Calendar";
var DEFAULT_CALENDAR_CODE = "DEFAULT";
var DEFAULT_TIMEZONE = "Asia/Kolkata";
/**
* Ensure a company has a default calendar. Idempotent.
*
* This is the primary entry point for provisioning. It follows the same pattern
* as `ensureDefaultDepartments()` — check if a default exists, provision only if not.
*
* Safe to call multiple times. Never creates duplicates. Never modifies existing calendars.
*
* @param db - Database connection
* @param companyId - Company to provision for
* @param userId - User ID performing the action (system user for auto-provisioning)
* @param userEmail - User email for audit trail
* @param config - Optional seed configuration (defaults to standard_5day profile)
* @returns ProvisioningResult with the calendar (new or existing)
*/
async function ensureDefaultCalendar(db, companyId, userId, userEmail, config) {
	if (!companyId || !companyId.trim()) return {
		success: false,
		error: "Company ID is required."
	};
	const existing = await db.prepare(`SELECT * FROM calendar_master WHERE company_id = ? AND is_default = 1 AND is_active = 1 LIMIT 1`).bind(companyId).first();
	if (existing) {
		const workingDays = await db.prepare(`SELECT * FROM calendar_working_days WHERE calendar_id = ? ORDER BY weekday ASC`).bind(existing.id).all();
		const calendar = {
			...existing,
			working_days: workingDays.results || []
		};
		await logAudit(db, {
			userId,
			userEmail,
			action: "calendar.provision_skipped",
			entityType: "calendar",
			entityId: existing.id,
			newValue: {
				reason: "default_calendar_already_exists",
				calendar_code: existing.calendar_code
			}
		});
		return {
			success: true,
			data: {
				provisioned: false,
				calendar,
				exceptions_created: 0
			}
		};
	}
	const existingByCode = await db.prepare(`SELECT id FROM calendar_master WHERE company_id = ? AND UPPER(calendar_code) = 'DEFAULT' LIMIT 1`).bind(companyId).first();
	if (existingByCode) {
		const calRow = await db.prepare(`SELECT * FROM calendar_master WHERE id = ? AND company_id = ?`).bind(existingByCode.id, companyId).first();
		const workingDays = await db.prepare(`SELECT * FROM calendar_working_days WHERE calendar_id = ? ORDER BY weekday ASC`).bind(existingByCode.id).all();
		const calendar = {
			...calRow,
			working_days: workingDays.results || []
		};
		await logAudit(db, {
			userId,
			userEmail,
			action: "calendar.provision_skipped",
			entityType: "calendar",
			entityId: existingByCode.id,
			newValue: {
				reason: "default_code_calendar_already_exists",
				calendar_code: calRow?.calendar_code
			}
		});
		return {
			success: true,
			data: {
				provisioned: false,
				calendar,
				exceptions_created: 0
			}
		};
	}
	return provisionDefaultCalendar(db, companyId, userId, userEmail, config);
}
/**
* Provision a new default calendar for a company.
*
* This function ALWAYS creates a calendar. It does NOT check for existing defaults.
* For idempotent provisioning, use `ensureDefaultCalendar()` instead.
*
* @param db - Database connection
* @param companyId - Company to provision for
* @param userId - User performing the action
* @param userEmail - User email for audit
* @param config - Optional seed configuration
* @returns ServiceResult with the provisioned calendar
*/
async function provisionDefaultCalendar(db, companyId, userId, userEmail, config) {
	const resolvedConfig = resolveConfig(config);
	const workingDays = seedDefaultWorkingWeek(resolvedConfig);
	const createResult = await createCalendar(db, companyId, {
		calendar_code: DEFAULT_CALENDAR_CODE,
		calendar_name: DEFAULT_CALENDAR_NAME,
		description: resolvedConfig.description || "Company default working calendar. Provisioned automatically during workspace setup.",
		timezone: resolvedConfig.timezone || DEFAULT_TIMEZONE,
		is_default: true,
		working_days: workingDays
	}, userId, userEmail);
	if (!createResult.success) {
		await logAudit(db, {
			userId,
			userEmail,
			action: "calendar.provision_failed",
			entityType: "calendar",
			entityId: companyId,
			newValue: {
				error: createResult.error,
				errors: createResult.errors
			}
		});
		return {
			success: false,
			error: createResult.error,
			errors: createResult.errors
		};
	}
	const calendar = createResult.data;
	let exceptionsCreated = 0;
	if (resolvedConfig.initial_exceptions && resolvedConfig.initial_exceptions.length > 0) {
		const exceptionsResult = await seedDefaultExceptions(db, companyId, calendar.id, userId, userEmail, resolvedConfig.initial_exceptions);
		if (exceptionsResult.success && exceptionsResult.data) exceptionsCreated = exceptionsResult.data;
	}
	await logAudit(db, {
		userId,
		userEmail,
		action: "calendar.provisioned",
		entityType: "calendar",
		entityId: calendar.id,
		newValue: {
			profile: resolvedConfig.profile,
			calendar_code: DEFAULT_CALENDAR_CODE,
			calendar_name: DEFAULT_CALENDAR_NAME,
			timezone: resolvedConfig.timezone || DEFAULT_TIMEZONE,
			exceptions_created: exceptionsCreated
		}
	});
	return {
		success: true,
		data: {
			provisioned: true,
			calendar,
			exceptions_created: exceptionsCreated
		}
	};
}
/**
* Resolve the working day pattern for a given seed configuration.
*
* Resolves profiles from the internal CALENDAR_PROFILES registry.
* Returns a concrete WorkingDayInput[] array based on the profile or custom input.
* This is a pure function with no side effects.
*
* @param config - Seed configuration
* @returns Array of 7 WorkingDayInput entries
*/
function seedDefaultWorkingWeek(config) {
	if (config.profile === "custom") {
		if (!config.working_days || config.working_days.length !== 7) return [...CALENDAR_PROFILES.standard_5day.working_days];
		return [...config.working_days];
	}
	const profile = resolveProfile(config.profile);
	if (!profile) return [...CALENDAR_PROFILES.standard_5day.working_days];
	return [...profile.working_days];
}
/**
* Seed default exceptions (holidays) for a newly provisioned calendar.
*
* Uses the existing bulkCreateExceptions service for validation and audit.
* Only called during initial provisioning — never modifies an existing calendar's exceptions.
*
* @param db - Database connection
* @param companyId - Company that owns the calendar
* @param calendarId - Calendar to add exceptions to
* @param userId - User performing the action
* @param userEmail - User email for audit
* @param exceptions - Exception definitions to create
* @returns Number of exceptions successfully created
*/
async function seedDefaultExceptions(db, companyId, calendarId, userId, userEmail, exceptions) {
	if (!exceptions || exceptions.length === 0) return {
		success: true,
		data: 0
	};
	const result = await bulkCreateExceptions(db, companyId, {
		calendar_id: calendarId,
		exceptions: exceptions.map((e) => ({
			...e,
			calendar_id: calendarId
		}))
	}, userId, userEmail);
	if (!result.success) return {
		success: false,
		error: result.error
	};
	return {
		success: true,
		data: result.data?.created || 0
	};
}
/**
* Resolve partial configuration into a complete SeedCalendarConfig.
* Applies sensible defaults for any missing fields.
*/
function resolveConfig(config) {
	if (!config) return {
		profile: "standard_5day",
		timezone: DEFAULT_TIMEZONE
	};
	return {
		profile: config.profile || "standard_5day",
		working_days: config.working_days,
		initial_exceptions: config.initial_exceptions,
		timezone: config.timezone || DEFAULT_TIMEZONE,
		description: config.description
	};
}
//#endregion
export { ensureDefaultCalendar as t };
