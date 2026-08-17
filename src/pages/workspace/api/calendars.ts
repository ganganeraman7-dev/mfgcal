/**
 * Working Calendars — REST API Endpoint
 *
 * Phase 5.1: Calendar Foundation API.
 * Phase 5.6: Calculation, Simulation, and Summary endpoints.
 * Supports GET, POST, PUT, PATCH, DELETE operations.
 * All operations require admin permissions.
 * Company-scoped — all queries are isolated by company_id.
 *
 * Platform Service (Decision #21) — generic /api/calendars namespace.
 * Follows the same pattern as /workspace/api/project-templates.ts
 */
import { env } from 'cloudflare:workers';
export const prerender = false;
import type { APIRoute } from 'astro';
import { isOwnerOrAdmin } from '../../../lib/rbac';
import { getClientIp } from '../../../lib/audit';
import {
  createCalendar,
  getCalendar,
  getDefaultCalendar,
  listCalendars,
  updateCalendar,
  archiveCalendar,
  restoreCalendar,
  activateCalendar,
  deactivateCalendar,
  setDefaultCalendar,
  updateWorkingWeek,
} from '../../../lib/calendar/calendar-service';
import {
  createException,
  getException,
  updateException,
  deleteException,
  listExceptions,
  bulkCreateExceptions,
  exportExceptions,
  importExceptions,
} from '../../../lib/calendar/calendar-exception-service';
import { recalculateAffectedProjects } from '../../../lib/project-instance/calendar-schedule-integration';
import {
  isWorkingDay,
  getNextWorkingDay,
  getPreviousWorkingDay,
  addWorkingDays,
  subtractWorkingDays,
  countWorkingDays,
  resolveWorkingWeek,
} from '../../../lib/calendar/calendar-calculation-engine';
import type { ListCalendarsOptions, ListExceptionsOptions, CalendarSortField, ExceptionSortField, SortDirection, ExceptionType, ExceptionCategory } from '../../../lib/calendar/types';

const json = (data: any, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });

// ─── Internal Helpers ─────────────────────────────────────────────────────────

/**
 * Validate that a calendar belongs to the given company. Returns the calendar or null.
 */
async function verifyCalendarOwnership(db: any, companyId: string, calendarId: string): Promise<any | null> {
  const row = await db.prepare(
    `SELECT * FROM calendar_master WHERE id = ? AND company_id = ?`
  ).bind(calendarId, companyId).first();
  return row || null;
}

/**
 * Validate date format (YYYY-MM-DD) for API parameter validation.
 */
function isValidDate(dateStr: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return false;
  const [year, month, day] = dateStr.split('-').map(Number);
  const d = new Date(Date.UTC(year, month - 1, day));
  return d.getUTCFullYear() === year && d.getUTCMonth() === month - 1 && d.getUTCDate() === day;
}

// ─── GET: List, get, calculate, or summarize ──────────────────────────────────

export const GET: APIRoute = async ({ locals, url }) => {
  const user = locals.user;
  if (!user) return json({ error: 'Unauthorized' }, 401);
  if (!user.company_id) return json({ error: 'No workspace' }, 403);
  if (!isOwnerOrAdmin(user.access_type || user.role)) {
    return json({ error: 'Forbidden. Admin access required.' }, 403);
  }

  const db = env.DB;
  const companyId = user.company_id;

  // ─── Calculation endpoints (read-only) ───────────────────────────────────

  const calcAction = url.searchParams.get('calc');
  if (calcAction) {
    const calId = url.searchParams.get('calendar_id');
    if (!calId) return json({ error: 'calendar_id is required for calculation.' }, 400);

    // Verify ownership
    const calendar = await verifyCalendarOwnership(db, companyId, calId);
    if (!calendar) return json({ error: 'Calendar not found.' }, 404);

    switch (calcAction) {
      case 'is_working_day': {
        const date = url.searchParams.get('date');
        if (!date) return json({ error: 'date parameter is required.' }, 400);
        if (!isValidDate(date)) return json({ error: 'Invalid date format. Use YYYY-MM-DD.' }, 400);
        const result = await isWorkingDay(db, calId, date);
        return json(result, result.success ? 200 : 400);
      }
      case 'next_working_day': {
        const date = url.searchParams.get('date');
        if (!date) return json({ error: 'date parameter is required.' }, 400);
        if (!isValidDate(date)) return json({ error: 'Invalid date format. Use YYYY-MM-DD.' }, 400);
        const result = await getNextWorkingDay(db, calId, date);
        return json(result, result.success ? 200 : 400);
      }
      case 'previous_working_day': {
        const date = url.searchParams.get('date');
        if (!date) return json({ error: 'date parameter is required.' }, 400);
        if (!isValidDate(date)) return json({ error: 'Invalid date format. Use YYYY-MM-DD.' }, 400);
        const result = await getPreviousWorkingDay(db, calId, date);
        return json(result, result.success ? 200 : 400);
      }
      case 'count_working_days': {
        const startDate = url.searchParams.get('start_date');
        const endDate = url.searchParams.get('end_date');
        if (!startDate) return json({ error: 'start_date parameter is required.' }, 400);
        if (!endDate) return json({ error: 'end_date parameter is required.' }, 400);
        if (!isValidDate(startDate)) return json({ error: 'Invalid start_date format. Use YYYY-MM-DD.' }, 400);
        if (!isValidDate(endDate)) return json({ error: 'Invalid end_date format. Use YYYY-MM-DD.' }, 400);
        const result = await countWorkingDays(db, calId, startDate, endDate);
        return json(result, result.success ? 200 : 400);
      }
      default:
        return json({ error: `Unknown calculation: ${calcAction}. Valid: is_working_day, next_working_day, previous_working_day, count_working_days` }, 400);
    }
  }

  // ─── Summary endpoint ────────────────────────────────────────────────────

  const summaryId = url.searchParams.get('summary');
  if (summaryId) {
    const calendar = await verifyCalendarOwnership(db, companyId, summaryId);
    if (!calendar) return json({ error: 'Calendar not found.' }, 404);

    // Resolve year/month for summary scope
    const year = parseInt(url.searchParams.get('year') || new Date().getUTCFullYear().toString(), 10);
    const month = url.searchParams.get('month') ? parseInt(url.searchParams.get('month')!, 10) : null;

    if (isNaN(year) || year < 1900 || year > 2100) {
      return json({ error: 'Invalid year. Must be between 1900 and 2100.' }, 400);
    }
    if (month !== null && (isNaN(month) || month < 1 || month > 12)) {
      return json({ error: 'Invalid month. Must be between 1 and 12.' }, 400);
    }

    // Calculate date range
    let dateFrom: string;
    let dateTo: string;
    if (month) {
      dateFrom = `${year}-${String(month).padStart(2, '0')}-01`;
      const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
      dateTo = `${year}-${String(month).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`;
    } else {
      dateFrom = `${year}-01-01`;
      dateTo = `${year}-12-31`;
    }

    // Get working week pattern
    const weekMap = await resolveWorkingWeek(db, summaryId);
    const workingDaysPattern: Array<{ weekday: number; label: string; is_working: boolean }> = [];
    const WEEKDAY_LABELS: Record<number, string> = {
      0: 'Sunday', 1: 'Monday', 2: 'Tuesday', 3: 'Wednesday',
      4: 'Thursday', 5: 'Friday', 6: 'Saturday',
    };
    for (let i = 0; i < 7; i++) {
      workingDaysPattern.push({
        weekday: i,
        label: WEEKDAY_LABELS[i],
        is_working: weekMap.get(i) ?? false,
      });
    }

    // Count working days using calculation engine
    const countResult = await countWorkingDays(db, summaryId, dateFrom, dateTo);
    const workingDaysCount = countResult.success ? countResult.data!.working_days : 0;
    const calendarDaysCount = countResult.success ? countResult.data!.calendar_days : 0;
    const nonWorkingDaysCount = countResult.success ? countResult.data!.non_working_days : 0;

    // Get exception statistics
    const exceptionsResult = await db.prepare(
      `SELECT exception_type, exception_category, COUNT(*) as count
       FROM calendar_exceptions
       WHERE calendar_id = ? AND (
         (is_recurring = 0 AND exception_date >= ? AND exception_date <= ?)
         OR is_recurring = 1
       )
       GROUP BY exception_type, exception_category`
    ).bind(summaryId, dateFrom, dateTo).all<{
      exception_type: string;
      exception_category: string;
      count: number;
    }>();

    let holidayCount = 0;
    let workingDayOverrideCount = 0;
    let halfDayCount = 0;
    const categoryBreakdown: Record<string, number> = {};

    for (const row of (exceptionsResult.results || [])) {
      if (row.exception_type === 'holiday') holidayCount += row.count;
      else if (row.exception_type === 'working_day') workingDayOverrideCount += row.count;
      else if (row.exception_type === 'half_day') halfDayCount += row.count;
      categoryBreakdown[row.exception_category] = (categoryBreakdown[row.exception_category] || 0) + row.count;
    }

    // Total exception count (all types, all time)
    const totalExceptionsRow = await db.prepare(
      `SELECT COUNT(*) as total FROM calendar_exceptions WHERE calendar_id = ?`
    ).bind(summaryId).first<{ total: number }>();

    const summary = {
      calendar: {
        id: calendar.id,
        calendar_code: calendar.calendar_code,
        calendar_name: calendar.calendar_name,
        description: calendar.description,
        timezone: calendar.timezone,
        is_default: calendar.is_default === 1,
        is_active: calendar.is_active === 1,
        created_at: calendar.created_at,
        updated_at: calendar.updated_at,
      },
      working_week: workingDaysPattern,
      period: {
        year,
        month: month || null,
        date_from: dateFrom,
        date_to: dateTo,
      },
      statistics: {
        calendar_days: calendarDaysCount,
        working_days: workingDaysCount,
        non_working_days: nonWorkingDaysCount,
        holidays: holidayCount,
        working_day_overrides: workingDayOverrideCount,
        half_days: halfDayCount,
        total_exceptions: totalExceptionsRow?.total || 0,
      },
      category_breakdown: categoryBreakdown,
    };

    return json({ success: true, data: summary });
  }

  // ─── Exception endpoints ─────────────────────────────────────────────────
  const exceptionId = url.searchParams.get('exception_id');
  if (exceptionId) {
    const exception = await getException(db, companyId, exceptionId);
    if (!exception) return json({ error: 'Exception not found.' }, 404);
    return json({ success: true, data: exception });
  }

  // List exceptions for a calendar
  const exceptionsFor = url.searchParams.get('exceptions_for');
  if (exceptionsFor || url.searchParams.get('list') === 'exceptions') {
    const options: ListExceptionsOptions = {};
    if (exceptionsFor) options.calendar_id = exceptionsFor;

    const calIdParam = url.searchParams.get('calendar_id');
    if (calIdParam) options.calendar_id = calIdParam;

    const dateFrom = url.searchParams.get('date_from');
    if (dateFrom) options.date_from = dateFrom;

    const dateTo = url.searchParams.get('date_to');
    if (dateTo) options.date_to = dateTo;

    const excType = url.searchParams.get('exception_type') as ExceptionType | null;
    if (excType) options.exception_type = excType;

    const excCategory = url.searchParams.get('exception_category') as ExceptionCategory | null;
    if (excCategory) options.exception_category = excCategory;

    const recurring = url.searchParams.get('is_recurring');
    if (recurring === 'true') options.is_recurring = true;
    else if (recurring === 'false') options.is_recurring = false;

    const excSearch = url.searchParams.get('search') || url.searchParams.get('q');
    if (excSearch) options.search = excSearch;

    const excSortBy = url.searchParams.get('sort_by') as ExceptionSortField | null;
    if (excSortBy) options.sort_by = excSortBy;

    const excSortDir = url.searchParams.get('sort_dir') as SortDirection | null;
    if (excSortDir) options.sort_dir = excSortDir;

    const excPage = url.searchParams.get('page');
    if (excPage) options.page = parseInt(excPage, 10);

    const excPerPage = url.searchParams.get('per_page');
    if (excPerPage) options.per_page = parseInt(excPerPage, 10);

    const result = await listExceptions(db, companyId, options);
    return json({ success: true, data: result });
  }

  // ─── Calendar endpoints ──────────────────────────────────────────────────

  // Single calendar by ID
  const calendarId = url.searchParams.get('id');
  if (calendarId) {
    const calendar = await getCalendar(db, companyId, calendarId);
    if (!calendar) return json({ error: 'Calendar not found.' }, 404);
    return json({ success: true, data: calendar });
  }

  // Default calendar lookup
  if (url.searchParams.get('default') === 'true') {
    const calendar = await getDefaultCalendar(db, companyId);
    return json({ success: true, data: calendar });
  }

  // List with filters
  const options: ListCalendarsOptions = {};

  const search = url.searchParams.get('search') || url.searchParams.get('q');
  if (search) options.search = search;

  const isActive = url.searchParams.get('is_active');
  if (isActive === 'true') options.is_active = true;
  else if (isActive === 'false') options.is_active = false;

  const isDefault = url.searchParams.get('is_default');
  if (isDefault === 'true') options.is_default = true;
  else if (isDefault === 'false') options.is_default = false;

  const sortBy = url.searchParams.get('sort_by') as CalendarSortField | null;
  if (sortBy) options.sort_by = sortBy;

  const sortDir = url.searchParams.get('sort_dir') as SortDirection | null;
  if (sortDir) options.sort_dir = sortDir;

  const page = url.searchParams.get('page');
  if (page) options.page = parseInt(page, 10);

  const perPage = url.searchParams.get('per_page');
  if (perPage) options.per_page = parseInt(perPage, 10);

  const result = await listCalendars(db, companyId, options);
  return json({ success: true, data: result });
};

// ─── POST: Create or perform actions ──────────────────────────────────────────

export const POST: APIRoute = async ({ locals, request }) => {
  const user = locals.user;
  if (!user) return json({ error: 'Unauthorized' }, 401);
  if (!user.company_id) return json({ error: 'No workspace' }, 403);
  if (!isOwnerOrAdmin(user.access_type || user.role)) {
    return json({ error: 'Forbidden. Admin access required.' }, 403);
  }

  const db = env.DB;
  const companyId = user.company_id;
  const ip = getClientIp(request);

  let body: any;
  try {
    body = await request.json();
  } catch {
    return json({ error: 'Invalid JSON body.' }, 400);
  }

  const { action } = body;

  // Action-based routing
  if (action) {
    const calendarId = body.calendar_id || body.id;
    if (!calendarId) return json({ error: 'calendar_id is required.' }, 400);

    switch (action) {
      case 'archive': {
        const result = await archiveCalendar(db, companyId, calendarId, user.id, user.email, ip);
        return json(result, result.success ? 200 : 400);
      }
      case 'restore': {
        const result = await restoreCalendar(db, companyId, calendarId, user.id, user.email, ip);
        return json(result, result.success ? 200 : 400);
      }
      case 'activate': {
        const result = await activateCalendar(db, companyId, calendarId, user.id, user.email, ip);
        return json(result, result.success ? 200 : 400);
      }
      case 'deactivate': {
        const result = await deactivateCalendar(db, companyId, calendarId, user.id, user.email, ip);
        return json(result, result.success ? 200 : 400);
      }
      case 'set_default': {
        const result = await setDefaultCalendar(db, companyId, calendarId, user.id, user.email, ip);
        return json(result, result.success ? 200 : 400);
      }
      case 'update_working_week': {
        if (!body.working_days || !Array.isArray(body.working_days)) {
          return json({ error: 'working_days array is required.' }, 400);
        }
        const result = await updateWorkingWeek(db, companyId, calendarId, body.working_days, user.id, user.email, ip);
        return json(result, result.success ? 200 : 400);
      }
      // ─── Exception Actions ─────────────────────────────────────────────
      case 'create_exception': {
        const result = await createException(db, companyId, {
          calendar_id: calendarId,
          exception_date: body.exception_date,
          exception_type: body.exception_type,
          exception_category: body.exception_category,
          name: body.name,
          description: body.description,
          is_recurring: body.is_recurring,
          recurrence_type: body.recurrence_type,
        }, user.id, user.email, ip);
        // Phase 11.2: Trigger recalculation of affected projects (non-blocking)
        if (result.success) {
          try {
            await recalculateAffectedProjects(db, companyId, calendarId, user.id);
          } catch (e: any) {
            console.error(`[Calendar] Schedule recalculation after exception create failed: ${e.message}`);
          }
        }
        return json(result, result.success ? 201 : 400);
      }
      case 'update_exception': {
        const excId = body.exception_id;
        if (!excId) return json({ error: 'exception_id is required.' }, 400);
        const input: any = {};
        if (body.exception_date !== undefined) input.exception_date = body.exception_date;
        if (body.exception_type !== undefined) input.exception_type = body.exception_type;
        if (body.exception_category !== undefined) input.exception_category = body.exception_category;
        if (body.name !== undefined) input.name = body.name;
        if (body.description !== undefined) input.description = body.description;
        if (body.is_recurring !== undefined) input.is_recurring = body.is_recurring;
        if (body.recurrence_type !== undefined) input.recurrence_type = body.recurrence_type;
        const result = await updateException(db, companyId, excId, input, user.id, user.email, ip);
        // Phase 11.2: Trigger recalculation of affected projects (non-blocking)
        if (result.success) {
          try {
            await recalculateAffectedProjects(db, companyId, calendarId, user.id);
          } catch (e: any) {
            console.error(`[Calendar] Schedule recalculation after exception update failed: ${e.message}`);
          }
        }
        return json(result, result.success ? 200 : 400);
      }
      case 'delete_exception': {
        const excId = body.exception_id;
        if (!excId) return json({ error: 'exception_id is required.' }, 400);
        const result = await deleteException(db, companyId, excId, user.id, user.email, ip);
        // Phase 11.2: Trigger recalculation of affected projects (non-blocking)
        if (result.success) {
          try {
            await recalculateAffectedProjects(db, companyId, calendarId, user.id);
          } catch (e: any) {
            console.error(`[Calendar] Schedule recalculation after exception delete failed: ${e.message}`);
          }
        }
        return json(result, result.success ? 200 : 400);
      }
      case 'bulk_create_exceptions': {
        if (!body.exceptions || !Array.isArray(body.exceptions)) {
          return json({ error: 'exceptions array is required.' }, 400);
        }
        const result = await bulkCreateExceptions(db, companyId, {
          calendar_id: calendarId,
          exceptions: body.exceptions,
        }, user.id, user.email, ip);
        // Phase 11.2: Trigger recalculation of affected projects (non-blocking)
        if (result.success && result.data && result.data.created > 0) {
          try {
            await recalculateAffectedProjects(db, companyId, calendarId, user.id);
          } catch (e: any) {
            console.error(`[Calendar] Schedule recalculation after bulk exception create failed: ${e.message}`);
          }
        }
        return json(result, result.success ? 201 : 400);
      }
      case 'export_exceptions': {
        const options: { date_from?: string; date_to?: string } = {};
        if (body.date_from) options.date_from = body.date_from;
        if (body.date_to) options.date_to = body.date_to;
        const result = await exportExceptions(db, companyId, calendarId, user.id, user.email, options, ip);
        return json(result, result.success ? 200 : 400);
      }
      case 'import_exceptions': {
        if (!body.data || !Array.isArray(body.data)) {
          return json({ error: 'data array is required.' }, 400);
        }
        const result = await importExceptions(db, companyId, calendarId, body.data, user.id, user.email, ip);
        return json(result, result.success ? 201 : 400);
      }
      // ─── Calculation Actions (Phase 5.6) ─────────────────────────────────
      case 'add_working_days': {
        // Verify calendar ownership
        const calOwner = await verifyCalendarOwnership(db, companyId, calendarId);
        if (!calOwner) return json({ error: 'Calendar not found.' }, 404);

        const startDate = body.start_date;
        if (!startDate) return json({ error: 'start_date is required.' }, 400);
        if (!isValidDate(startDate)) return json({ error: 'Invalid start_date format. Use YYYY-MM-DD.' }, 400);

        const days = body.days;
        if (days === undefined || days === null) return json({ error: 'days is required.' }, 400);
        if (!Number.isInteger(days) || days < 0) return json({ error: 'days must be a non-negative integer.' }, 400);

        const result = await addWorkingDays(db, calendarId, startDate, days);
        return json(result, result.success ? 200 : 400);
      }
      case 'subtract_working_days': {
        const calOwner = await verifyCalendarOwnership(db, companyId, calendarId);
        if (!calOwner) return json({ error: 'Calendar not found.' }, 404);

        const startDate = body.start_date;
        if (!startDate) return json({ error: 'start_date is required.' }, 400);
        if (!isValidDate(startDate)) return json({ error: 'Invalid start_date format. Use YYYY-MM-DD.' }, 400);

        const days = body.days;
        if (days === undefined || days === null) return json({ error: 'days is required.' }, 400);
        if (!Number.isInteger(days) || days < 0) return json({ error: 'days must be a non-negative integer.' }, 400);

        const result = await subtractWorkingDays(db, calendarId, startDate, days);
        return json(result, result.success ? 200 : 400);
      }
      // ─── Simulation Action (Phase 5.6) ───────────────────────────────────
      case 'simulate': {
        const calOwner = await verifyCalendarOwnership(db, companyId, calendarId);
        if (!calOwner) return json({ error: 'Calendar not found.' }, 404);

        const operations = body.operations;
        if (!operations || !Array.isArray(operations) || operations.length === 0) {
          return json({ error: 'operations array is required (non-empty).' }, 400);
        }
        if (operations.length > 20) {
          return json({ error: 'Maximum 20 operations per simulation request.' }, 400);
        }

        const results: Array<{
          operation: string;
          input: any;
          result: any;
          success: boolean;
          error?: string;
        }> = [];

        for (const op of operations) {
          const opType = op.type || op.operation;
          if (!opType) {
            results.push({ operation: 'unknown', input: op, result: null, success: false, error: 'operation type is required.' });
            continue;
          }

          switch (opType) {
            case 'is_working_day': {
              if (!op.date || !isValidDate(op.date)) {
                results.push({ operation: opType, input: op, result: null, success: false, error: 'Invalid or missing date.' });
                break;
              }
              const r = await isWorkingDay(db, calendarId, op.date);
              results.push({ operation: opType, input: { date: op.date }, result: r.data || null, success: r.success, error: r.error });
              break;
            }
            case 'next_working_day': {
              if (!op.date || !isValidDate(op.date)) {
                results.push({ operation: opType, input: op, result: null, success: false, error: 'Invalid or missing date.' });
                break;
              }
              const r = await getNextWorkingDay(db, calendarId, op.date);
              results.push({ operation: opType, input: { date: op.date }, result: r.success ? r.data : null, success: r.success, error: r.error });
              break;
            }
            case 'previous_working_day': {
              if (!op.date || !isValidDate(op.date)) {
                results.push({ operation: opType, input: op, result: null, success: false, error: 'Invalid or missing date.' });
                break;
              }
              const r = await getPreviousWorkingDay(db, calendarId, op.date);
              results.push({ operation: opType, input: { date: op.date }, result: r.success ? r.data : null, success: r.success, error: r.error });
              break;
            }
            case 'add_working_days': {
              if (!op.start_date || !isValidDate(op.start_date)) {
                results.push({ operation: opType, input: op, result: null, success: false, error: 'Invalid or missing start_date.' });
                break;
              }
              if (!Number.isInteger(op.days) || op.days < 0) {
                results.push({ operation: opType, input: op, result: null, success: false, error: 'days must be a non-negative integer.' });
                break;
              }
              const r = await addWorkingDays(db, calendarId, op.start_date, op.days);
              results.push({ operation: opType, input: { start_date: op.start_date, days: op.days }, result: r.data || null, success: r.success, error: r.error });
              break;
            }
            case 'subtract_working_days': {
              if (!op.start_date || !isValidDate(op.start_date)) {
                results.push({ operation: opType, input: op, result: null, success: false, error: 'Invalid or missing start_date.' });
                break;
              }
              if (!Number.isInteger(op.days) || op.days < 0) {
                results.push({ operation: opType, input: op, result: null, success: false, error: 'days must be a non-negative integer.' });
                break;
              }
              const r = await subtractWorkingDays(db, calendarId, op.start_date, op.days);
              results.push({ operation: opType, input: { start_date: op.start_date, days: op.days }, result: r.data || null, success: r.success, error: r.error });
              break;
            }
            case 'count_working_days': {
              if (!op.start_date || !isValidDate(op.start_date)) {
                results.push({ operation: opType, input: op, result: null, success: false, error: 'Invalid or missing start_date.' });
                break;
              }
              if (!op.end_date || !isValidDate(op.end_date)) {
                results.push({ operation: opType, input: op, result: null, success: false, error: 'Invalid or missing end_date.' });
                break;
              }
              const r = await countWorkingDays(db, calendarId, op.start_date, op.end_date);
              results.push({ operation: opType, input: { start_date: op.start_date, end_date: op.end_date }, result: r.data || null, success: r.success, error: r.error });
              break;
            }
            default:
              results.push({ operation: opType, input: op, result: null, success: false, error: `Unknown operation: ${opType}. Valid: is_working_day, next_working_day, previous_working_day, add_working_days, subtract_working_days, count_working_days` });
          }
        }

        return json({
          success: true,
          data: {
            calendar_id: calendarId,
            calendar_name: calOwner.calendar_name,
            operations_count: operations.length,
            results,
          },
        });
      }
      default:
        return json({ error: `Unknown action: ${action}` }, 400);
    }
  }

  // No action = create new calendar
  const result = await createCalendar(db, companyId, {
    calendar_code: body.calendar_code,
    calendar_name: body.calendar_name,
    description: body.description,
    timezone: body.timezone,
    is_default: body.is_default,
    working_days: body.working_days,
  }, user.id, user.email, ip);

  return json(result, result.success ? 201 : 400);
};

// ─── PUT: Full update ─────────────────────────────────────────────────────────

export const PUT: APIRoute = async ({ locals, request }) => {
  const user = locals.user;
  if (!user) return json({ error: 'Unauthorized' }, 401);
  if (!user.company_id) return json({ error: 'No workspace' }, 403);
  if (!isOwnerOrAdmin(user.access_type || user.role)) {
    return json({ error: 'Forbidden. Admin access required.' }, 403);
  }

  const db = env.DB;
  const companyId = user.company_id;
  const ip = getClientIp(request);

  let body: any;
  try {
    body = await request.json();
  } catch {
    return json({ error: 'Invalid JSON body.' }, 400);
  }

  const calendarId = body.id || body.calendar_id;
  if (!calendarId) return json({ error: 'id is required.' }, 400);

  const result = await updateCalendar(db, companyId, calendarId, {
    calendar_code: body.calendar_code,
    calendar_name: body.calendar_name,
    description: body.description,
    timezone: body.timezone,
    is_default: body.is_default,
    working_days: body.working_days,
  }, user.id, user.email, ip);

  return json(result, result.success ? 200 : 400);
};

// ─── PATCH: Partial update ────────────────────────────────────────────────────

export const PATCH: APIRoute = async ({ locals, request }) => {
  const user = locals.user;
  if (!user) return json({ error: 'Unauthorized' }, 401);
  if (!user.company_id) return json({ error: 'No workspace' }, 403);
  if (!isOwnerOrAdmin(user.access_type || user.role)) {
    return json({ error: 'Forbidden. Admin access required.' }, 403);
  }

  const db = env.DB;
  const companyId = user.company_id;
  const ip = getClientIp(request);

  let body: any;
  try {
    body = await request.json();
  } catch {
    return json({ error: 'Invalid JSON body.' }, 400);
  }

  const calendarId = body.id || body.calendar_id;
  if (!calendarId) return json({ error: 'id is required.' }, 400);

  // Only include explicitly provided fields
  const input: any = {};
  if (body.calendar_code !== undefined) input.calendar_code = body.calendar_code;
  if (body.calendar_name !== undefined) input.calendar_name = body.calendar_name;
  if (body.description !== undefined) input.description = body.description;
  if (body.timezone !== undefined) input.timezone = body.timezone;
  if (body.is_default !== undefined) input.is_default = body.is_default;
  if (body.working_days !== undefined) input.working_days = body.working_days;

  const result = await updateCalendar(db, companyId, calendarId, input, user.id, user.email, ip);
  return json(result, result.success ? 200 : 400);
};

// ─── DELETE: Archive (soft delete) ────────────────────────────────────────────

export const DELETE: APIRoute = async ({ locals, request, url }) => {
  const user = locals.user;
  if (!user) return json({ error: 'Unauthorized' }, 401);
  if (!user.company_id) return json({ error: 'No workspace' }, 403);
  if (!isOwnerOrAdmin(user.access_type || user.role)) {
    return json({ error: 'Forbidden. Admin access required.' }, 403);
  }

  const db = env.DB;
  const companyId = user.company_id;
  const ip = getClientIp(request);

  // Calendar ID from query param or body
  let calendarId = url.searchParams.get('id');
  if (!calendarId) {
    try {
      const body = await request.json();
      calendarId = body.id || body.calendar_id;
    } catch {
      // No body
    }
  }

  if (!calendarId) return json({ error: 'id is required.' }, 400);

  const result = await archiveCalendar(db, companyId, calendarId, user.id, user.email, ip);
  return json(result, result.success ? 200 : 400);
};
