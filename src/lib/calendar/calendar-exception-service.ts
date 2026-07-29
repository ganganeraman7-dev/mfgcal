/**
 * Working Calendar Engine — Exception Service
 *
 * Phase 5.3: Calendar Exception CRUD, bulk operations, import/export.
 * Platform Service (Decision #21) — domain-agnostic, no imports from domain modules.
 * All operations are company-scoped. No cross-company data access.
 * Reuses existing Audit Engine for change tracking.
 */

import type {
  CalendarException,
  CreateExceptionInput,
  UpdateExceptionInput,
  BulkCreateExceptionsInput,
  BulkCreateResult,
  ListExceptionsOptions,
  ExceptionExportRow,
  ServiceResult,
  ValidationError,
  PaginatedResult,
  ExceptionSortField,
  ExceptionType,
  ExceptionCategory,
  RecurrenceType,
  CalendarAuditAction,
} from './types';
import {
  CALENDAR_LIMITS,
  PAGINATION_DEFAULTS,
  VALID_EXCEPTION_TYPES,
  VALID_EXCEPTION_CATEGORIES,
  VALID_RECURRENCE_TYPES,
} from './types';
import { logAudit } from '../audit';

// ─── Internal Helpers (NOT exported) ──────────────────────────────────────────

/** Validate date format (YYYY-MM-DD) and ensure it's a valid calendar date */
function isValidDateFormat(dateStr: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return false;
  const [year, month, day] = dateStr.split('-').map(Number);
  const d = new Date(year, month - 1, day);
  return d.getFullYear() === year && d.getMonth() === month - 1 && d.getDate() === day;
}

/**
 * Validate a single exception input.
 */
function validateExceptionInput(input: CreateExceptionInput): ValidationError[] {
  const errors: ValidationError[] = [];

  // Required: calendar_id
  if (!input.calendar_id || !input.calendar_id.trim()) {
    errors.push({ field: 'calendar_id', message: 'Calendar ID is required.', code: 'required' });
  }

  // Required: exception_date
  if (!input.exception_date || !input.exception_date.trim()) {
    errors.push({ field: 'exception_date', message: 'Exception date is required.', code: 'required' });
  } else if (!isValidDateFormat(input.exception_date.trim())) {
    errors.push({ field: 'exception_date', message: 'Invalid date format. Use YYYY-MM-DD.', code: 'format' });
  }

  // Required: exception_type
  if (!input.exception_type || !input.exception_type.trim()) {
    errors.push({ field: 'exception_type', message: 'Exception type is required.', code: 'required' });
  } else if (!VALID_EXCEPTION_TYPES.includes(input.exception_type as ExceptionType)) {
    errors.push({ field: 'exception_type', message: `Invalid exception type. Must be one of: ${VALID_EXCEPTION_TYPES.join(', ')}.`, code: 'invalid' });
  }

  // Required: exception_category
  if (!input.exception_category || !input.exception_category.trim()) {
    errors.push({ field: 'exception_category', message: 'Exception category is required.', code: 'required' });
  } else if (!VALID_EXCEPTION_CATEGORIES.includes(input.exception_category as ExceptionCategory)) {
    errors.push({ field: 'exception_category', message: `Invalid exception category. Must be one of: ${VALID_EXCEPTION_CATEGORIES.join(', ')}.`, code: 'invalid' });
  }

  // Required: name
  if (!input.name || !input.name.trim()) {
    errors.push({ field: 'name', message: 'Exception name is required.', code: 'required' });
  } else if (input.name.trim().length > CALENDAR_LIMITS.EXCEPTION_NAME_MAX) {
    errors.push({ field: 'name', message: `Exception name must be at most ${CALENDAR_LIMITS.EXCEPTION_NAME_MAX} characters.`, code: 'max_length' });
  }

  // Optional: description
  if (input.description && input.description.length > CALENDAR_LIMITS.EXCEPTION_DESCRIPTION_MAX) {
    errors.push({ field: 'description', message: `Description must be at most ${CALENDAR_LIMITS.EXCEPTION_DESCRIPTION_MAX} characters.`, code: 'max_length' });
  }

  // Optional: recurrence_type
  if (input.recurrence_type && !VALID_RECURRENCE_TYPES.includes(input.recurrence_type as RecurrenceType)) {
    errors.push({ field: 'recurrence_type', message: `Invalid recurrence type. Must be one of: ${VALID_RECURRENCE_TYPES.join(', ')}.`, code: 'invalid' });
  }

  return errors;
}

/**
 * Validate update exception input.
 */
function validateExceptionUpdate(input: UpdateExceptionInput): ValidationError[] {
  const errors: ValidationError[] = [];

  if (input.exception_date !== undefined) {
    if (!input.exception_date || !input.exception_date.trim()) {
      errors.push({ field: 'exception_date', message: 'Exception date cannot be empty.', code: 'required' });
    } else if (!isValidDateFormat(input.exception_date.trim())) {
      errors.push({ field: 'exception_date', message: 'Invalid date format. Use YYYY-MM-DD.', code: 'format' });
    }
  }

  if (input.exception_type !== undefined) {
    if (!input.exception_type || !input.exception_type.trim()) {
      errors.push({ field: 'exception_type', message: 'Exception type cannot be empty.', code: 'required' });
    } else if (!VALID_EXCEPTION_TYPES.includes(input.exception_type as ExceptionType)) {
      errors.push({ field: 'exception_type', message: `Invalid exception type. Must be one of: ${VALID_EXCEPTION_TYPES.join(', ')}.`, code: 'invalid' });
    }
  }

  if (input.exception_category !== undefined) {
    if (!input.exception_category || !input.exception_category.trim()) {
      errors.push({ field: 'exception_category', message: 'Exception category cannot be empty.', code: 'required' });
    } else if (!VALID_EXCEPTION_CATEGORIES.includes(input.exception_category as ExceptionCategory)) {
      errors.push({ field: 'exception_category', message: `Invalid exception category. Must be one of: ${VALID_EXCEPTION_CATEGORIES.join(', ')}.`, code: 'invalid' });
    }
  }

  if (input.name !== undefined) {
    if (!input.name || !input.name.trim()) {
      errors.push({ field: 'name', message: 'Exception name cannot be empty.', code: 'required' });
    } else if (input.name.trim().length > CALENDAR_LIMITS.EXCEPTION_NAME_MAX) {
      errors.push({ field: 'name', message: `Exception name must be at most ${CALENDAR_LIMITS.EXCEPTION_NAME_MAX} characters.`, code: 'max_length' });
    }
  }

  if (input.description !== undefined && input.description !== null) {
    if (input.description.length > CALENDAR_LIMITS.EXCEPTION_DESCRIPTION_MAX) {
      errors.push({ field: 'description', message: `Description must be at most ${CALENDAR_LIMITS.EXCEPTION_DESCRIPTION_MAX} characters.`, code: 'max_length' });
    }
  }

  if (input.recurrence_type !== undefined) {
    if (!VALID_RECURRENCE_TYPES.includes(input.recurrence_type as RecurrenceType)) {
      errors.push({ field: 'recurrence_type', message: `Invalid recurrence type. Must be one of: ${VALID_RECURRENCE_TYPES.join(', ')}.`, code: 'invalid' });
    }
  }

  return errors;
}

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

// ─── Exception CRUD Operations ────────────────────────────────────────────────

/**
 * Create a single calendar exception.
 * Validates input, checks calendar ownership, prevents duplicates.
 */
export async function createException(
  db: D1Database,
  companyId: string,
  input: CreateExceptionInput,
  userId: string,
  userEmail: string,
  ipAddress?: string,
): Promise<ServiceResult<CalendarException>> {
  // Validate input
  const errors = validateExceptionInput(input);
  if (errors.length > 0) {
    return { success: false, error: 'Validation failed.', errors };
  }

  const calendarId = input.calendar_id.trim();
  const exceptionDate = input.exception_date.trim();
  const name = input.name.trim();

  // Verify calendar exists and belongs to this company
  const calendar = await db.prepare(
    `SELECT id, company_id FROM calendar_master WHERE id = ? AND company_id = ?`
  ).bind(calendarId, companyId).first<{ id: string; company_id: string }>();
  if (!calendar) {
    return { success: false, error: 'Calendar not found or does not belong to this company.' };
  }

  // Check for duplicate (same calendar + date + type)
  const duplicate = await db.prepare(
    `SELECT id FROM calendar_exceptions WHERE calendar_id = ? AND exception_date = ? AND exception_type = ?`
  ).bind(calendarId, exceptionDate, input.exception_type).first();
  if (duplicate) {
    return { success: false, error: 'Validation failed.', errors: [{ field: 'exception_date', message: `An exception of type "${input.exception_type}" already exists for this date on this calendar.`, code: 'duplicate' }] };
  }

  const id = crypto.randomUUID();
  const isRecurring = input.is_recurring ? 1 : 0;
  const recurrenceType = input.is_recurring ? (input.recurrence_type || 'yearly') : 'none';

  await db.prepare(
    `INSERT INTO calendar_exceptions (id, company_id, calendar_id, exception_date, exception_type, exception_category, name, description, is_recurring, recurrence_type, created_by, updated_by)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).bind(
    id, companyId, calendarId, exceptionDate,
    input.exception_type, input.exception_category,
    name, input.description?.trim() || null,
    isRecurring, recurrenceType, userId, userId,
  ).run();

  const created = await db.prepare(
    `SELECT * FROM calendar_exceptions WHERE id = ? AND company_id = ?`
  ).bind(id, companyId).first<CalendarException>();

  // Audit
  await auditCalendarAction(db, 'calendar.exception_created', userId, userEmail, calendarId, null, created, ipAddress);

  return { success: true, data: created! };
}

/**
 * Get a single exception by ID.
 * Returns null if not found or not owned by company.
 */
export async function getException(
  db: D1Database,
  companyId: string,
  exceptionId: string,
): Promise<CalendarException | null> {
  return await db.prepare(
    `SELECT * FROM calendar_exceptions WHERE id = ? AND company_id = ?`
  ).bind(exceptionId, companyId).first<CalendarException>() || null;
}

/**
 * Update an existing calendar exception.
 */
export async function updateException(
  db: D1Database,
  companyId: string,
  exceptionId: string,
  input: UpdateExceptionInput,
  userId: string,
  userEmail: string,
  ipAddress?: string,
): Promise<ServiceResult<CalendarException>> {
  // Validate input
  const errors = validateExceptionUpdate(input);
  if (errors.length > 0) {
    return { success: false, error: 'Validation failed.', errors };
  }

  // Fetch existing exception
  const existing = await db.prepare(
    `SELECT * FROM calendar_exceptions WHERE id = ? AND company_id = ?`
  ).bind(exceptionId, companyId).first<CalendarException>();
  if (!existing) {
    return { success: false, error: 'Exception not found.' };
  }

  // If date or type is changing, check for duplicate
  const newDate = input.exception_date?.trim() || existing.exception_date;
  const newType = input.exception_type || existing.exception_type;
  if (newDate !== existing.exception_date || newType !== existing.exception_type) {
    const duplicate = await db.prepare(
      `SELECT id FROM calendar_exceptions WHERE calendar_id = ? AND exception_date = ? AND exception_type = ? AND id != ?`
    ).bind(existing.calendar_id, newDate, newType, exceptionId).first();
    if (duplicate) {
      return { success: false, error: 'Validation failed.', errors: [{ field: 'exception_date', message: `An exception of type "${newType}" already exists for this date on this calendar.`, code: 'duplicate' }] };
    }
  }

  // Build update
  const setClauses: string[] = ["updated_at = datetime('now')", 'updated_by = ?'];
  const updateParams: any[] = [userId];

  if (input.exception_date !== undefined) { setClauses.push('exception_date = ?'); updateParams.push(input.exception_date.trim()); }
  if (input.exception_type !== undefined) { setClauses.push('exception_type = ?'); updateParams.push(input.exception_type); }
  if (input.exception_category !== undefined) { setClauses.push('exception_category = ?'); updateParams.push(input.exception_category); }
  if (input.name !== undefined) { setClauses.push('name = ?'); updateParams.push(input.name.trim()); }
  if (input.description !== undefined) { setClauses.push('description = ?'); updateParams.push(input.description?.trim() || null); }
  if (input.is_recurring !== undefined) {
    setClauses.push('is_recurring = ?');
    updateParams.push(input.is_recurring ? 1 : 0);
    // Also update recurrence_type if is_recurring changes
    if (input.is_recurring) {
      setClauses.push('recurrence_type = ?');
      updateParams.push(input.recurrence_type || 'yearly');
    } else {
      setClauses.push('recurrence_type = ?');
      updateParams.push('none');
    }
  } else if (input.recurrence_type !== undefined) {
    setClauses.push('recurrence_type = ?');
    updateParams.push(input.recurrence_type);
  }

  updateParams.push(exceptionId, companyId);
  await db.prepare(
    `UPDATE calendar_exceptions SET ${setClauses.join(', ')} WHERE id = ? AND company_id = ?`
  ).bind(...updateParams).run();

  const updated = await db.prepare(
    `SELECT * FROM calendar_exceptions WHERE id = ? AND company_id = ?`
  ).bind(exceptionId, companyId).first<CalendarException>();

  // Audit
  await auditCalendarAction(db, 'calendar.exception_updated', userId, userEmail, existing.calendar_id, existing, updated, ipAddress);

  return { success: true, data: updated! };
}

/**
 * Delete a calendar exception by ID.
 */
export async function deleteException(
  db: D1Database,
  companyId: string,
  exceptionId: string,
  userId: string,
  userEmail: string,
  ipAddress?: string,
): Promise<ServiceResult<void>> {
  // Fetch existing for audit
  const existing = await db.prepare(
    `SELECT * FROM calendar_exceptions WHERE id = ? AND company_id = ?`
  ).bind(exceptionId, companyId).first<CalendarException>();
  if (!existing) {
    return { success: false, error: 'Exception not found.' };
  }

  await db.prepare(
    `DELETE FROM calendar_exceptions WHERE id = ? AND company_id = ?`
  ).bind(exceptionId, companyId).run();

  // Audit
  await auditCalendarAction(db, 'calendar.exception_deleted', userId, userEmail, existing.calendar_id, existing, null, ipAddress);

  return { success: true };
}

/**
 * List exceptions with filtering, search, sorting, and pagination.
 * Supports filtering by calendar, date range, type, category, and recurrence.
 */
export async function listExceptions(
  db: D1Database,
  companyId: string,
  options: ListExceptionsOptions = {},
): Promise<PaginatedResult<CalendarException>> {
  const {
    calendar_id,
    date_from,
    date_to,
    exception_type,
    exception_category,
    is_recurring,
    search,
    sort_by = 'exception_date',
    sort_dir = 'asc',
    page = PAGINATION_DEFAULTS.PAGE,
    per_page = PAGINATION_DEFAULTS.PER_PAGE,
  } = options;

  const safePage = Math.max(1, page);
  const safePerPage = Math.min(Math.max(1, per_page), PAGINATION_DEFAULTS.MAX_PER_PAGE);
  const offset = (safePage - 1) * safePerPage;

  // Build WHERE clause
  const conditions: string[] = ['company_id = ?'];
  const params: any[] = [companyId];

  if (calendar_id) {
    conditions.push('calendar_id = ?');
    params.push(calendar_id);
  }

  if (date_from) {
    conditions.push('exception_date >= ?');
    params.push(date_from);
  }

  if (date_to) {
    conditions.push('exception_date <= ?');
    params.push(date_to);
  }

  if (exception_type) {
    conditions.push('exception_type = ?');
    params.push(exception_type);
  }

  if (exception_category) {
    conditions.push('exception_category = ?');
    params.push(exception_category);
  }

  if (is_recurring !== undefined) {
    conditions.push('is_recurring = ?');
    params.push(is_recurring ? 1 : 0);
  }

  if (search && search.trim()) {
    const term = `%${search.trim()}%`;
    conditions.push('(name LIKE ? OR description LIKE ?)');
    params.push(term, term);
  }

  const whereClause = conditions.join(' AND ');

  // Validate sort field
  const validSortFields: ExceptionSortField[] = ['exception_date', 'name', 'exception_type', 'exception_category', 'created_at'];
  const safeSortBy = validSortFields.includes(sort_by as ExceptionSortField) ? sort_by : 'exception_date';
  const safeSortDir = sort_dir === 'desc' ? 'DESC' : 'ASC';

  // Count total
  const countRow = await db.prepare(
    `SELECT COUNT(*) as cnt FROM calendar_exceptions WHERE ${whereClause}`
  ).bind(...params).first<{ cnt: number }>();
  const total = countRow?.cnt || 0;

  // Fetch page
  const dataResult = await db.prepare(
    `SELECT * FROM calendar_exceptions WHERE ${whereClause} ORDER BY ${safeSortBy} ${safeSortDir} LIMIT ? OFFSET ?`
  ).bind(...params, safePerPage, offset).all<CalendarException>();

  return {
    items: dataResult.results || [],
    total,
    page: safePage,
    per_page: safePerPage,
    total_pages: Math.ceil(total / safePerPage),
  };
}

/**
 * Bulk create calendar exceptions.
 * Skips duplicates (same calendar + date + type) and reports them in the result.
 * Validates each exception individually.
 */
export async function bulkCreateExceptions(
  db: D1Database,
  companyId: string,
  input: BulkCreateExceptionsInput,
  userId: string,
  userEmail: string,
  ipAddress?: string,
): Promise<ServiceResult<BulkCreateResult>> {
  const { calendar_id, exceptions } = input;

  if (!calendar_id || !calendar_id.trim()) {
    return { success: false, error: 'Calendar ID is required.' };
  }

  if (!exceptions || !Array.isArray(exceptions) || exceptions.length === 0) {
    return { success: false, error: 'At least one exception is required.' };
  }

  if (exceptions.length > CALENDAR_LIMITS.BULK_IMPORT_MAX) {
    return { success: false, error: `Bulk import limited to ${CALENDAR_LIMITS.BULK_IMPORT_MAX} exceptions at a time.` };
  }

  // Verify calendar exists and belongs to this company
  const calendar = await db.prepare(
    `SELECT id, company_id FROM calendar_master WHERE id = ? AND company_id = ?`
  ).bind(calendar_id.trim(), companyId).first<{ id: string; company_id: string }>();
  if (!calendar) {
    return { success: false, error: 'Calendar not found or does not belong to this company.' };
  }

  const result: BulkCreateResult = { created: 0, skipped: 0, errors: [] };

  for (let i = 0; i < exceptions.length; i++) {
    const exc = exceptions[i];
    // Override calendar_id from the bulk input
    const exceptionInput: CreateExceptionInput = { ...exc, calendar_id: calendar_id.trim() };

    // Validate
    const errors = validateExceptionInput(exceptionInput);
    if (errors.length > 0) {
      result.errors.push({ index: i, date: exc.exception_date || 'unknown', error: errors.map(e => e.message).join(' ') });
      continue;
    }

    const exceptionDate = exceptionInput.exception_date.trim();

    // Check for duplicate
    const duplicate = await db.prepare(
      `SELECT id FROM calendar_exceptions WHERE calendar_id = ? AND exception_date = ? AND exception_type = ?`
    ).bind(calendar_id.trim(), exceptionDate, exceptionInput.exception_type).first();
    if (duplicate) {
      result.skipped++;
      continue;
    }

    // Insert
    const id = crypto.randomUUID();
    const isRecurring = exceptionInput.is_recurring ? 1 : 0;
    const recurrenceType = exceptionInput.is_recurring ? (exceptionInput.recurrence_type || 'yearly') : 'none';

    await db.prepare(
      `INSERT INTO calendar_exceptions (id, company_id, calendar_id, exception_date, exception_type, exception_category, name, description, is_recurring, recurrence_type, created_by, updated_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).bind(
      id, companyId, calendar_id.trim(), exceptionDate,
      exceptionInput.exception_type, exceptionInput.exception_category,
      exceptionInput.name.trim(), exceptionInput.description?.trim() || null,
      isRecurring, recurrenceType, userId, userId,
    ).run();

    result.created++;
  }

  // Audit
  await auditCalendarAction(db, 'calendar.exceptions_bulk_created', userId, userEmail, calendar_id.trim(), null, result, ipAddress);

  return { success: true, data: result };
}

/**
 * Export exceptions for a calendar as a flat array suitable for JSON/CSV export.
 */
export async function exportExceptions(
  db: D1Database,
  companyId: string,
  calendarId: string,
  userId: string,
  userEmail: string,
  options: { date_from?: string; date_to?: string } = {},
  ipAddress?: string,
): Promise<ServiceResult<ExceptionExportRow[]>> {
  // Verify calendar exists and belongs to this company
  const calendar = await db.prepare(
    `SELECT id, company_id FROM calendar_master WHERE id = ? AND company_id = ?`
  ).bind(calendarId, companyId).first<{ id: string; company_id: string }>();
  if (!calendar) {
    return { success: false, error: 'Calendar not found or does not belong to this company.' };
  }

  const conditions: string[] = ['calendar_id = ?', 'company_id = ?'];
  const params: any[] = [calendarId, companyId];

  if (options.date_from) {
    conditions.push('exception_date >= ?');
    params.push(options.date_from);
  }
  if (options.date_to) {
    conditions.push('exception_date <= ?');
    params.push(options.date_to);
  }

  const result = await db.prepare(
    `SELECT exception_date, exception_type, exception_category, name, description, is_recurring, recurrence_type
     FROM calendar_exceptions WHERE ${conditions.join(' AND ')} ORDER BY exception_date ASC`
  ).bind(...params).all<any>();

  const rows: ExceptionExportRow[] = (result.results || []).map((r: any) => ({
    exception_date: r.exception_date,
    exception_type: r.exception_type,
    exception_category: r.exception_category,
    name: r.name,
    description: r.description,
    is_recurring: r.is_recurring === 1,
    recurrence_type: r.recurrence_type,
  }));

  // Audit
  await auditCalendarAction(db, 'calendar.exceptions_exported', userId, userEmail, calendarId, null, { count: rows.length }, ipAddress);

  return { success: true, data: rows };
}

/**
 * Import exceptions from a flat array (same format as export).
 * Uses bulkCreateExceptions internally for consistent duplicate handling.
 */
export async function importExceptions(
  db: D1Database,
  companyId: string,
  calendarId: string,
  data: ExceptionExportRow[],
  userId: string,
  userEmail: string,
  ipAddress?: string,
): Promise<ServiceResult<BulkCreateResult>> {
  if (!data || !Array.isArray(data) || data.length === 0) {
    return { success: false, error: 'Import data is empty.' };
  }

  // Map export rows to CreateExceptionInput format
  const exceptions: CreateExceptionInput[] = data.map(row => ({
    calendar_id: calendarId,
    exception_date: row.exception_date,
    exception_type: row.exception_type,
    exception_category: row.exception_category,
    name: row.name,
    description: row.description,
    is_recurring: row.is_recurring,
    recurrence_type: row.recurrence_type,
  }));

  const result = await bulkCreateExceptions(db, companyId, { calendar_id: calendarId, exceptions }, userId, userEmail, ipAddress);

  // Override audit action to 'imported' instead of 'bulk_created'
  if (result.success) {
    await auditCalendarAction(db, 'calendar.exceptions_imported', userId, userEmail, calendarId, null, result.data, ipAddress);
  }

  return result;
}
