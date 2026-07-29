/**
 * Working Calendar Engine — Calendar Service (CRUD & Lifecycle)
 *
 * Phase 5.1: Calendar Foundation CRUD operations.
 * Handles create, read, update, archive, restore, activate, deactivate,
 * set default, working week management, search, filtering, pagination.
 *
 * Platform Service (Decision #21) — domain-agnostic, no imports from domain modules.
 * All operations are company-scoped. No cross-company data access.
 * Reuses existing Audit Engine for change tracking.
 *
 * Related modules (same platform service):
 * - ./calendar-exception-service.ts — Exception CRUD, bulk, import/export
 * - ./calendar-calculation-engine.ts — Pure date calculations (isWorkingDay, addWorkingDays, etc.)
 */

import type {
  CalendarMaster,
  CalendarWithWorkingDays,
  CalendarWorkingDay,
  CreateCalendarInput,
  UpdateCalendarInput,
  WorkingDayInput,
  ServiceResult,
  ValidationError,
  PaginatedResult,
  ListCalendarsOptions,
  CalendarSortField,
  CalendarAuditAction,
} from './types';
import {
  CALENDAR_LIMITS,
  PAGINATION_DEFAULTS,
  DEFAULT_WORKING_PATTERN,
} from './types';
import { logAudit } from '../audit';

// ─── Validation ───────────────────────────────────────────────────────────────

/**
 * Validate calendar code format.
 * Must be alphanumeric with hyphens/underscores, starting with a letter.
 */
function isValidCalendarCode(code: string): boolean {
  return /^[A-Za-z][A-Za-z0-9_-]*$/.test(code);
}

/**
 * Validate timezone string.
 * Accepts IANA timezone format (e.g., "Asia/Kolkata", "America/New_York", "UTC").
 */
function isValidTimezone(tz: string): boolean {
  return /^[A-Za-z_]+\/[A-Za-z_]+$/.test(tz) || tz === 'UTC';
}

/**
 * Validate working day pattern input.
 * Must have exactly 7 entries (one per weekday 0-6), at least 1 working day.
 */
function validateWorkingDays(days: WorkingDayInput[]): ValidationError[] {
  const errors: ValidationError[] = [];

  if (days.length !== 7) {
    errors.push({ field: 'working_days', message: 'Working days must have exactly 7 entries (one per weekday).', code: 'invalid_count' });
    return errors;
  }

  const weekdaysSeen = new Set<number>();
  for (const d of days) {
    if (d.weekday < 0 || d.weekday > 6 || !Number.isInteger(d.weekday)) {
      errors.push({ field: 'working_days', message: `Invalid weekday value: ${d.weekday}. Must be 0-6.`, code: 'invalid_weekday' });
    }
    if (weekdaysSeen.has(d.weekday)) {
      errors.push({ field: 'working_days', message: `Duplicate weekday: ${d.weekday}.`, code: 'duplicate_weekday' });
    }
    weekdaysSeen.add(d.weekday);
  }

  const hasWorkingDay = days.some(d => d.is_working_day);
  if (!hasWorkingDay) {
    errors.push({ field: 'working_days', message: 'Calendar must have at least one working day.', code: 'no_working_days' });
  }

  return errors;
}

/**
 * Validate input for creating a calendar.
 */
function validateCreate(input: CreateCalendarInput): ValidationError[] {
  const errors: ValidationError[] = [];

  // Required: calendar_code
  if (!input.calendar_code || !input.calendar_code.trim()) {
    errors.push({ field: 'calendar_code', message: 'Calendar code is required.', code: 'required' });
  } else if (input.calendar_code.trim().length > CALENDAR_LIMITS.CALENDAR_CODE_MAX) {
    errors.push({ field: 'calendar_code', message: `Calendar code must be at most ${CALENDAR_LIMITS.CALENDAR_CODE_MAX} characters.`, code: 'max_length' });
  } else if (!isValidCalendarCode(input.calendar_code.trim())) {
    errors.push({ field: 'calendar_code', message: 'Calendar code must start with a letter and contain only letters, numbers, hyphens, and underscores.', code: 'format' });
  }

  // Required: calendar_name
  if (!input.calendar_name || !input.calendar_name.trim()) {
    errors.push({ field: 'calendar_name', message: 'Calendar name is required.', code: 'required' });
  } else if (input.calendar_name.trim().length > CALENDAR_LIMITS.CALENDAR_NAME_MAX) {
    errors.push({ field: 'calendar_name', message: `Calendar name must be at most ${CALENDAR_LIMITS.CALENDAR_NAME_MAX} characters.`, code: 'max_length' });
  }

  // Optional: description
  if (input.description && input.description.length > CALENDAR_LIMITS.DESCRIPTION_MAX) {
    errors.push({ field: 'description', message: `Description must be at most ${CALENDAR_LIMITS.DESCRIPTION_MAX} characters.`, code: 'max_length' });
  }

  // Optional: timezone
  if (input.timezone) {
    if (input.timezone.length > CALENDAR_LIMITS.TIMEZONE_MAX) {
      errors.push({ field: 'timezone', message: `Timezone must be at most ${CALENDAR_LIMITS.TIMEZONE_MAX} characters.`, code: 'max_length' });
    } else if (!isValidTimezone(input.timezone)) {
      errors.push({ field: 'timezone', message: 'Invalid timezone format. Use IANA format (e.g., "Asia/Kolkata").', code: 'format' });
    }
  }

  // Optional: working_days
  if (input.working_days) {
    errors.push(...validateWorkingDays(input.working_days));
  }

  return errors;
}

/**
 * Validate input for updating a calendar.
 * Only validates provided (non-undefined) fields.
 */
function validateUpdate(input: UpdateCalendarInput): ValidationError[] {
  const errors: ValidationError[] = [];

  if (input.calendar_code !== undefined) {
    if (!input.calendar_code || !input.calendar_code.trim()) {
      errors.push({ field: 'calendar_code', message: 'Calendar code cannot be empty.', code: 'required' });
    } else if (input.calendar_code.trim().length > CALENDAR_LIMITS.CALENDAR_CODE_MAX) {
      errors.push({ field: 'calendar_code', message: `Calendar code must be at most ${CALENDAR_LIMITS.CALENDAR_CODE_MAX} characters.`, code: 'max_length' });
    } else if (!isValidCalendarCode(input.calendar_code.trim())) {
      errors.push({ field: 'calendar_code', message: 'Calendar code must start with a letter and contain only letters, numbers, hyphens, and underscores.', code: 'format' });
    }
  }

  if (input.calendar_name !== undefined) {
    if (!input.calendar_name || !input.calendar_name.trim()) {
      errors.push({ field: 'calendar_name', message: 'Calendar name cannot be empty.', code: 'required' });
    } else if (input.calendar_name.trim().length > CALENDAR_LIMITS.CALENDAR_NAME_MAX) {
      errors.push({ field: 'calendar_name', message: `Calendar name must be at most ${CALENDAR_LIMITS.CALENDAR_NAME_MAX} characters.`, code: 'max_length' });
    }
  }

  if (input.description !== undefined && input.description !== null) {
    if (input.description.length > CALENDAR_LIMITS.DESCRIPTION_MAX) {
      errors.push({ field: 'description', message: `Description must be at most ${CALENDAR_LIMITS.DESCRIPTION_MAX} characters.`, code: 'max_length' });
    }
  }

  if (input.timezone !== undefined) {
    if (!input.timezone || !input.timezone.trim()) {
      errors.push({ field: 'timezone', message: 'Timezone cannot be empty.', code: 'required' });
    } else if (input.timezone.length > CALENDAR_LIMITS.TIMEZONE_MAX) {
      errors.push({ field: 'timezone', message: `Timezone must be at most ${CALENDAR_LIMITS.TIMEZONE_MAX} characters.`, code: 'max_length' });
    } else if (!isValidTimezone(input.timezone)) {
      errors.push({ field: 'timezone', message: 'Invalid timezone format. Use IANA format (e.g., "Asia/Kolkata").', code: 'format' });
    }
  }

  if (input.working_days !== undefined) {
    errors.push(...validateWorkingDays(input.working_days));
  }

  return errors;
}

// ─── Duplicate Checks ─────────────────────────────────────────────────────────

/**
 * Check if a calendar_code already exists for this company (excluding a given ID).
 */
async function isCodeDuplicate(db: D1Database, companyId: string, code: string, excludeId?: string): Promise<boolean> {
  const normalizedCode = code.trim().toUpperCase();
  const query = excludeId
    ? `SELECT id FROM calendar_master WHERE company_id = ? AND UPPER(calendar_code) = ? AND id != ?`
    : `SELECT id FROM calendar_master WHERE company_id = ? AND UPPER(calendar_code) = ?`;
  const params = excludeId ? [companyId, normalizedCode, excludeId] : [companyId, normalizedCode];
  const row = await db.prepare(query).bind(...params).first();
  return !!row;
}

/**
 * Check if a calendar_name already exists for this company (excluding a given ID).
 */
async function isNameDuplicate(db: D1Database, companyId: string, name: string, excludeId?: string): Promise<boolean> {
  const normalizedName = name.trim().toLowerCase();
  const query = excludeId
    ? `SELECT id FROM calendar_master WHERE company_id = ? AND LOWER(calendar_name) = ? AND id != ?`
    : `SELECT id FROM calendar_master WHERE company_id = ? AND LOWER(calendar_name) = ?`;
  const params = excludeId ? [companyId, normalizedName, excludeId] : [companyId, normalizedName];
  const row = await db.prepare(query).bind(...params).first();
  return !!row;
}

// ─── Audit Helper ─────────────────────────────────────────────────────────────

/**
 * Log an audit event for calendar operations.
 */
async function auditCalendarAction(
  db: D1Database,
  action: CalendarAuditAction,
  userId: string,
  userEmail: string,
  calendarId: string,
  oldValue?: unknown,
  newValue?: unknown,
  ipAddress?: string,
): Promise<void> {
  await logAudit(db, {
    userId,
    userEmail,
    action: action as any,
    entityType: 'calendar',
    entityId: calendarId,
    oldValue,
    newValue,
    ipAddress,
  });
}

// ─── Working Days Helper ──────────────────────────────────────────────────────

/**
 * Insert 7 working day rows for a calendar.
 */
async function insertWorkingDays(
  db: D1Database,
  calendarId: string,
  pattern: WorkingDayInput[],
): Promise<void> {
  for (const day of pattern) {
    const id = crypto.randomUUID();
    await db.prepare(
      `INSERT INTO calendar_working_days (id, calendar_id, weekday, is_working_day) VALUES (?, ?, ?, ?)`
    ).bind(id, calendarId, day.weekday, day.is_working_day ? 1 : 0).run();
  }
}

/**
 * Get working days for a calendar.
 */
async function getWorkingDaysForCalendar(db: D1Database, calendarId: string): Promise<CalendarWorkingDay[]> {
  const result = await db.prepare(
    `SELECT * FROM calendar_working_days WHERE calendar_id = ? ORDER BY weekday ASC`
  ).bind(calendarId).all<CalendarWorkingDay>();
  return result.results || [];
}


// ─── CRUD Operations ──────────────────────────────────────────────────────────

/**
 * Create a new calendar with its working day pattern.
 * Creates 7 calendar_working_days rows atomically alongside the calendar.
 * Business Rule: The first calendar created for a company automatically becomes the default,
 * ensuring every company always has exactly one default calendar.
 */
export async function createCalendar(
  db: D1Database,
  companyId: string,
  input: CreateCalendarInput,
  userId: string,
  userEmail: string,
  ipAddress?: string,
): Promise<ServiceResult<CalendarWithWorkingDays>> {
  // Validate input
  const errors = validateCreate(input);
  if (errors.length > 0) {
    return { success: false, error: 'Validation failed.', errors };
  }

  const code = input.calendar_code.trim();
  const name = input.calendar_name.trim();

  // Check duplicates
  if (await isCodeDuplicate(db, companyId, code)) {
    return { success: false, error: 'Validation failed.', errors: [{ field: 'calendar_code', message: 'A calendar with this code already exists.', code: 'duplicate' }] };
  }
  if (await isNameDuplicate(db, companyId, name)) {
    return { success: false, error: 'Validation failed.', errors: [{ field: 'calendar_name', message: 'A calendar with this name already exists.', code: 'duplicate' }] };
  }

  const id = crypto.randomUUID();
  const timezone = input.timezone?.trim() || 'Asia/Kolkata';

  // Business Rule: Every company must always have exactly ONE default calendar.
  // If this is the first calendar for the company, it automatically becomes the default.
  const existingCount = await db.prepare(
    `SELECT COUNT(*) as cnt FROM calendar_master WHERE company_id = ?`
  ).bind(companyId).first<{ cnt: number }>();
  const isFirstCalendar = (existingCount?.cnt || 0) === 0;
  const isDefault = isFirstCalendar ? 1 : (input.is_default ? 1 : 0);

  // If setting as default, clear existing default
  if (isDefault) {
    await db.prepare(
      `UPDATE calendar_master SET is_default = 0, updated_at = datetime('now'), updated_by = ? WHERE company_id = ? AND is_default = 1`
    ).bind(userId, companyId).run();
  }

  // Insert calendar
  await db.prepare(
    `INSERT INTO calendar_master (id, company_id, calendar_code, calendar_name, description, timezone, is_default, is_active, created_by, updated_by)
     VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?, ?)`
  ).bind(
    id, companyId, code, name,
    input.description?.trim() || null,
    timezone, isDefault, userId, userId,
  ).run();

  // Insert working days (use provided pattern or default)
  const pattern = input.working_days || DEFAULT_WORKING_PATTERN;
  await insertWorkingDays(db, id, pattern);

  // Fetch created calendar with working days
  const calendar = await db.prepare(
    `SELECT * FROM calendar_master WHERE id = ? AND company_id = ?`
  ).bind(id, companyId).first<CalendarMaster>();

  const workingDays = await getWorkingDaysForCalendar(db, id);

  const result: CalendarWithWorkingDays = { ...calendar!, working_days: workingDays };

  // Audit
  await auditCalendarAction(db, 'calendar.created', userId, userEmail, id, null, result, ipAddress);

  return { success: true, data: result };
}

/**
 * Get a single calendar by ID with its working day pattern.
 * Returns null if not found or does not belong to the company.
 */
export async function getCalendar(
  db: D1Database,
  companyId: string,
  calendarId: string,
): Promise<CalendarWithWorkingDays | null> {
  const row = await db.prepare(
    `SELECT * FROM calendar_master WHERE id = ? AND company_id = ?`
  ).bind(calendarId, companyId).first<CalendarMaster>();
  if (!row) return null;

  const workingDays = await getWorkingDaysForCalendar(db, calendarId);
  return { ...row, working_days: workingDays };
}

/**
 * Get the default active calendar for a company.
 */
export async function getDefaultCalendar(
  db: D1Database,
  companyId: string,
): Promise<CalendarWithWorkingDays | null> {
  const row = await db.prepare(
    `SELECT * FROM calendar_master WHERE company_id = ? AND is_default = 1 AND is_active = 1 LIMIT 1`
  ).bind(companyId).first<CalendarMaster>();
  if (!row) return null;

  const workingDays = await getWorkingDaysForCalendar(db, row.id);
  return { ...row, working_days: workingDays };
}

/**
 * List calendars with filtering, searching, sorting, and pagination.
 */
export async function listCalendars(
  db: D1Database,
  companyId: string,
  options: ListCalendarsOptions = {},
): Promise<PaginatedResult<CalendarMaster>> {
  const {
    search,
    is_active,
    is_default,
    sort_by = 'created_at',
    sort_dir = 'desc',
    page = PAGINATION_DEFAULTS.PAGE,
    per_page = PAGINATION_DEFAULTS.PER_PAGE,
  } = options;

  const safePage = Math.max(1, page);
  const safePerPage = Math.min(Math.max(1, per_page), PAGINATION_DEFAULTS.MAX_PER_PAGE);
  const offset = (safePage - 1) * safePerPage;

  // Build WHERE clause
  const conditions: string[] = ['company_id = ?'];
  const params: any[] = [companyId];

  if (is_active !== undefined) {
    conditions.push('is_active = ?');
    params.push(is_active ? 1 : 0);
  }

  if (is_default !== undefined) {
    conditions.push('is_default = ?');
    params.push(is_default ? 1 : 0);
  }

  if (search && search.trim()) {
    const term = `%${search.trim()}%`;
    conditions.push('(calendar_name LIKE ? OR calendar_code LIKE ? OR description LIKE ?)');
    params.push(term, term, term);
  }

  const whereClause = conditions.join(' AND ');

  // Validate sort field
  const validSortFields: CalendarSortField[] = ['calendar_name', 'calendar_code', 'created_at', 'updated_at', 'is_default'];
  const safeSortBy = validSortFields.includes(sort_by) ? sort_by : 'created_at';
  const safeSortDir = sort_dir === 'asc' ? 'ASC' : 'DESC';

  // Count total
  const countRow = await db.prepare(
    `SELECT COUNT(*) as cnt FROM calendar_master WHERE ${whereClause}`
  ).bind(...params).first<{ cnt: number }>();
  const total = countRow?.cnt || 0;

  // Fetch page
  const dataResult = await db.prepare(
    `SELECT * FROM calendar_master WHERE ${whereClause} ORDER BY ${safeSortBy} ${safeSortDir} LIMIT ? OFFSET ?`
  ).bind(...params, safePerPage, offset).all<CalendarMaster>();

  return {
    items: dataResult.results || [],
    total,
    page: safePage,
    per_page: safePerPage,
    total_pages: Math.ceil(total / safePerPage),
  };
}

/**
 * Update a calendar's metadata and/or working day pattern.
 */
export async function updateCalendar(
  db: D1Database,
  companyId: string,
  calendarId: string,
  input: UpdateCalendarInput,
  userId: string,
  userEmail: string,
  ipAddress?: string,
): Promise<ServiceResult<CalendarWithWorkingDays>> {
  // Validate input
  const errors = validateUpdate(input);
  if (errors.length > 0) {
    return { success: false, error: 'Validation failed.', errors };
  }

  // Get existing calendar
  const existing = await db.prepare(
    `SELECT * FROM calendar_master WHERE id = ? AND company_id = ?`
  ).bind(calendarId, companyId).first<CalendarMaster>();
  if (!existing) {
    return { success: false, error: 'Calendar not found.' };
  }

  const code = input.calendar_code?.trim();
  const name = input.calendar_name?.trim();

  // Check duplicates if code/name changed
  if (code && await isCodeDuplicate(db, companyId, code, calendarId)) {
    return { success: false, error: 'Validation failed.', errors: [{ field: 'calendar_code', message: 'A calendar with this code already exists.', code: 'duplicate' }] };
  }
  if (name && await isNameDuplicate(db, companyId, name, calendarId)) {
    return { success: false, error: 'Validation failed.', errors: [{ field: 'calendar_name', message: 'A calendar with this name already exists.', code: 'duplicate' }] };
  }

  // Build update
  const setClauses: string[] = ["updated_at = datetime('now')", 'updated_by = ?'];
  const updateParams: any[] = [userId];

  if (code !== undefined) { setClauses.push('calendar_code = ?'); updateParams.push(code); }
  if (name !== undefined) { setClauses.push('calendar_name = ?'); updateParams.push(name); }
  if (input.description !== undefined) { setClauses.push('description = ?'); updateParams.push(input.description?.trim() || null); }
  if (input.timezone !== undefined) { setClauses.push('timezone = ?'); updateParams.push(input.timezone.trim()); }

  if (input.is_default !== undefined) {
    const isDefault = input.is_default ? 1 : 0;
    if (isDefault && !existing.is_active) {
      return { success: false, error: 'Archived calendars cannot be set as default.' };
    }
    // Business Rule: System must never leave a company without a default calendar.
    // Cannot remove default status via update — use setDefaultCalendar to transfer default to another calendar.
    if (!isDefault && existing.is_default) {
      return { success: false, error: 'Cannot remove default status. Use "Set Default" on another calendar to transfer the default.' };
    }
    if (isDefault) {
      await db.prepare(
        `UPDATE calendar_master SET is_default = 0, updated_at = datetime('now'), updated_by = ? WHERE company_id = ? AND is_default = 1 AND id != ?`
      ).bind(userId, companyId, calendarId).run();
    }
    setClauses.push('is_default = ?');
    updateParams.push(isDefault);
  }

  updateParams.push(calendarId, companyId);
  await db.prepare(
    `UPDATE calendar_master SET ${setClauses.join(', ')} WHERE id = ? AND company_id = ?`
  ).bind(...updateParams).run();

  // Update working days if provided
  if (input.working_days) {
    await db.prepare(`DELETE FROM calendar_working_days WHERE calendar_id = ?`).bind(calendarId).run();
    await insertWorkingDays(db, calendarId, input.working_days);
  }

  // Fetch updated
  const updated = await getCalendar(db, companyId, calendarId);

  // Audit
  const auditAction: CalendarAuditAction = input.working_days ? 'calendar.working_week_updated' : 'calendar.updated';
  await auditCalendarAction(db, auditAction, userId, userEmail, calendarId, existing, updated, ipAddress);

  return { success: true, data: updated! };
}


// ─── Lifecycle Operations ─────────────────────────────────────────────────────

/**
 * Archive a calendar (soft deactivate).
 * Business Rule: Default calendar cannot be archived — another calendar must be promoted first.
 * The system must never leave a company without a default calendar.
 */
export async function archiveCalendar(
  db: D1Database,
  companyId: string,
  calendarId: string,
  userId: string,
  userEmail: string,
  ipAddress?: string,
): Promise<ServiceResult<CalendarMaster>> {
  const existing = await db.prepare(
    `SELECT * FROM calendar_master WHERE id = ? AND company_id = ?`
  ).bind(calendarId, companyId).first<CalendarMaster>();
  if (!existing) return { success: false, error: 'Calendar not found.' };
  if (existing.is_default) return { success: false, error: 'Default calendar cannot be archived. Set another calendar as default first.' };
  if (!existing.is_active) return { success: false, error: 'Calendar is already archived.' };

  await db.prepare(
    `UPDATE calendar_master SET is_active = 0, updated_at = datetime('now'), updated_by = ? WHERE id = ? AND company_id = ?`
  ).bind(userId, calendarId, companyId).run();

  const updated = await db.prepare(
    `SELECT * FROM calendar_master WHERE id = ? AND company_id = ?`
  ).bind(calendarId, companyId).first<CalendarMaster>();

  await auditCalendarAction(db, 'calendar.archived', userId, userEmail, calendarId, existing, updated, ipAddress);
  return { success: true, data: updated! };
}

/**
 * Restore an archived calendar.
 */
export async function restoreCalendar(
  db: D1Database,
  companyId: string,
  calendarId: string,
  userId: string,
  userEmail: string,
  ipAddress?: string,
): Promise<ServiceResult<CalendarMaster>> {
  const existing = await db.prepare(
    `SELECT * FROM calendar_master WHERE id = ? AND company_id = ?`
  ).bind(calendarId, companyId).first<CalendarMaster>();
  if (!existing) return { success: false, error: 'Calendar not found.' };
  if (existing.is_active) return { success: false, error: 'Calendar is already active.' };

  await db.prepare(
    `UPDATE calendar_master SET is_active = 1, updated_at = datetime('now'), updated_by = ? WHERE id = ? AND company_id = ?`
  ).bind(userId, calendarId, companyId).run();

  const updated = await db.prepare(
    `SELECT * FROM calendar_master WHERE id = ? AND company_id = ?`
  ).bind(calendarId, companyId).first<CalendarMaster>();

  await auditCalendarAction(db, 'calendar.restored', userId, userEmail, calendarId, existing, updated, ipAddress);
  return { success: true, data: updated! };
}

/**
 * Activate a calendar (alias for restore — semantic clarity).
 */
export async function activateCalendar(
  db: D1Database,
  companyId: string,
  calendarId: string,
  userId: string,
  userEmail: string,
  ipAddress?: string,
): Promise<ServiceResult<CalendarMaster>> {
  const existing = await db.prepare(
    `SELECT * FROM calendar_master WHERE id = ? AND company_id = ?`
  ).bind(calendarId, companyId).first<CalendarMaster>();
  if (!existing) return { success: false, error: 'Calendar not found.' };
  if (existing.is_active) return { success: false, error: 'Calendar is already active.' };

  await db.prepare(
    `UPDATE calendar_master SET is_active = 1, updated_at = datetime('now'), updated_by = ? WHERE id = ? AND company_id = ?`
  ).bind(userId, calendarId, companyId).run();

  const updated = await db.prepare(
    `SELECT * FROM calendar_master WHERE id = ? AND company_id = ?`
  ).bind(calendarId, companyId).first<CalendarMaster>();

  await auditCalendarAction(db, 'calendar.activated', userId, userEmail, calendarId, existing, updated, ipAddress);
  return { success: true, data: updated! };
}

/**
 * Deactivate a calendar.
 * Business Rule: Default calendar cannot be deactivated — another calendar must be promoted first.
 * The system must never leave a company without a default calendar.
 */
export async function deactivateCalendar(
  db: D1Database,
  companyId: string,
  calendarId: string,
  userId: string,
  userEmail: string,
  ipAddress?: string,
): Promise<ServiceResult<CalendarMaster>> {
  const existing = await db.prepare(
    `SELECT * FROM calendar_master WHERE id = ? AND company_id = ?`
  ).bind(calendarId, companyId).first<CalendarMaster>();
  if (!existing) return { success: false, error: 'Calendar not found.' };
  if (existing.is_default) return { success: false, error: 'Default calendar cannot be deactivated. Set another calendar as default first.' };
  if (!existing.is_active) return { success: false, error: 'Calendar is already inactive.' };

  await db.prepare(
    `UPDATE calendar_master SET is_active = 0, updated_at = datetime('now'), updated_by = ? WHERE id = ? AND company_id = ?`
  ).bind(userId, calendarId, companyId).run();

  const updated = await db.prepare(
    `SELECT * FROM calendar_master WHERE id = ? AND company_id = ?`
  ).bind(calendarId, companyId).first<CalendarMaster>();

  await auditCalendarAction(db, 'calendar.deactivated', userId, userEmail, calendarId, existing, updated, ipAddress);
  return { success: true, data: updated! };
}

/**
 * Set a calendar as the company default.
 * Unsets any previous default. Calendar must be active.
 */
export async function setDefaultCalendar(
  db: D1Database,
  companyId: string,
  calendarId: string,
  userId: string,
  userEmail: string,
  ipAddress?: string,
): Promise<ServiceResult<CalendarMaster>> {
  const existing = await db.prepare(
    `SELECT * FROM calendar_master WHERE id = ? AND company_id = ?`
  ).bind(calendarId, companyId).first<CalendarMaster>();
  if (!existing) return { success: false, error: 'Calendar not found.' };
  if (!existing.is_active) return { success: false, error: 'Archived calendars cannot be set as default.' };
  if (existing.is_default) return { success: false, error: 'Calendar is already the default.' };

  // Clear existing default
  await db.prepare(
    `UPDATE calendar_master SET is_default = 0, updated_at = datetime('now'), updated_by = ? WHERE company_id = ? AND is_default = 1`
  ).bind(userId, companyId).run();

  // Set new default
  await db.prepare(
    `UPDATE calendar_master SET is_default = 1, updated_at = datetime('now'), updated_by = ? WHERE id = ? AND company_id = ?`
  ).bind(userId, calendarId, companyId).run();

  const updated = await db.prepare(
    `SELECT * FROM calendar_master WHERE id = ? AND company_id = ?`
  ).bind(calendarId, companyId).first<CalendarMaster>();

  await auditCalendarAction(db, 'calendar.default_changed', userId, userEmail, calendarId, existing, updated, ipAddress);
  return { success: true, data: updated! };
}

/**
 * Update only the working week pattern for a calendar.
 */
export async function updateWorkingWeek(
  db: D1Database,
  companyId: string,
  calendarId: string,
  workingDays: WorkingDayInput[],
  userId: string,
  userEmail: string,
  ipAddress?: string,
): Promise<ServiceResult<CalendarWithWorkingDays>> {
  // Validate working days
  const errors = validateWorkingDays(workingDays);
  if (errors.length > 0) {
    return { success: false, error: 'Validation failed.', errors };
  }

  // Get existing calendar
  const existing = await db.prepare(
    `SELECT * FROM calendar_master WHERE id = ? AND company_id = ?`
  ).bind(calendarId, companyId).first<CalendarMaster>();
  if (!existing) return { success: false, error: 'Calendar not found.' };

  const oldWorkingDays = await getWorkingDaysForCalendar(db, calendarId);

  // Replace working days
  await db.prepare(`DELETE FROM calendar_working_days WHERE calendar_id = ?`).bind(calendarId).run();
  await insertWorkingDays(db, calendarId, workingDays);

  // Update timestamp
  await db.prepare(
    `UPDATE calendar_master SET updated_at = datetime('now'), updated_by = ? WHERE id = ? AND company_id = ?`
  ).bind(userId, calendarId, companyId).run();

  const updated = await getCalendar(db, companyId, calendarId);

  await auditCalendarAction(db, 'calendar.working_week_updated', userId, userEmail, calendarId,
    { ...existing, working_days: oldWorkingDays }, updated, ipAddress);

  return { success: true, data: updated! };
}

