/**
 * Calendar Calculation Engine — Phase 5.4
 *
 * Platform Service (Decision #21): Domain-agnostic calendar calculation engine.
 * This module performs pure read-only calculations against calendar data.
 * It has ZERO domain imports, ZERO mutations, and ZERO side effects.
 *
 * Resolution Priority:
 *   1. Calendar Exception (highest priority) — overrides weekly pattern
 *   2. Working Week Pattern (fallback) — defines default working/non-working days
 *
 * Performance Strategy:
 *   - Batch-load working week (7 rows) once per calculation
 *   - Batch-load exceptions for the relevant date range
 *   - In-memory resolution — no per-day database queries
 *   - No external cache (Redis etc.) — simple request-level cache
 */

import type {
  ExceptionType,
  ExceptionCategory,
  WorkingWeekMap,
  ResolvedException,
  WorkingDayCheckResult,
  WorkingDayCalculationResult,
  WorkingDayCountResult,
  ServiceResult,
} from './types';

// ─── Internal Helpers ─────────────────────────────────────────────────────────

function parseDate(dateStr: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return null;
  const [year, month, day] = dateStr.split('-').map(Number);
  const d = new Date(Date.UTC(year, month - 1, day));
  if (d.getUTCFullYear() !== year || d.getUTCMonth() !== month - 1 || d.getUTCDate() !== day) {
    return null;
  }
  return d;
}

function formatDate(d: Date): string {
  const year = d.getUTCFullYear();
  const month = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function addCalendarDays(d: Date, days: number): Date {
  const result = new Date(d.getTime());
  result.setUTCDate(result.getUTCDate() + days);
  return result;
}

function getWeekday(d: Date): number {
  return d.getUTCDay();
}

function isLeapYear(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || (year % 400 === 0);
}

// ─── Data Loading (Batch) ─────────────────────────────────────────────────────

export async function resolveWorkingWeek(
  db: D1Database,
  calendarId: string,
): Promise<WorkingWeekMap> {
  const rows = await db.prepare(
    `SELECT weekday, is_working_day FROM calendar_working_days WHERE calendar_id = ? ORDER BY weekday ASC`
  ).bind(calendarId).all<{ weekday: number; is_working_day: number }>();

  const map: WorkingWeekMap = new Map();
  for (const row of (rows.results || [])) {
    map.set(row.weekday, row.is_working_day === 1);
  }
  return map;
}

export async function resolveExceptions(
  db: D1Database,
  calendarId: string,
  dateFrom: string,
  dateTo: string,
): Promise<Map<string, ResolvedException>> {
  const directResult = await db.prepare(
    `SELECT exception_date, exception_type, exception_category, name, is_recurring, recurrence_type
     FROM calendar_exceptions
     WHERE calendar_id = ? AND is_recurring = 0 AND exception_date >= ? AND exception_date <= ?`
  ).bind(calendarId, dateFrom, dateTo).all<{
    exception_date: string;
    exception_type: ExceptionType;
    exception_category: ExceptionCategory;
    name: string;
    is_recurring: number;
    recurrence_type: string;
  }>();

  const recurringResult = await db.prepare(
    `SELECT exception_date, exception_type, exception_category, name, is_recurring, recurrence_type
     FROM calendar_exceptions
     WHERE calendar_id = ? AND is_recurring = 1`
  ).bind(calendarId).all<{
    exception_date: string;
    exception_type: ExceptionType;
    exception_category: ExceptionCategory;
    name: string;
    is_recurring: number;
    recurrence_type: string;
  }>();

  const exceptionMap = new Map<string, ResolvedException>();

  for (const row of (directResult.results || [])) {
    exceptionMap.set(row.exception_date, {
      date: row.exception_date,
      exception_type: row.exception_type,
      exception_category: row.exception_category,
      name: row.name,
      is_recurring: false,
    });
  }

  const fromDate = parseDate(dateFrom);
  const toDate = parseDate(dateTo);
  if (fromDate && toDate) {
    const startYear = fromDate.getUTCFullYear();
    const endYear = toDate.getUTCFullYear();

    for (const row of (recurringResult.results || [])) {
      const [, origMonth, origDay] = row.exception_date.split('-').map(Number);

      for (let year = startYear; year <= endYear; year++) {
        if (origMonth === 2 && origDay === 29) {
          if (!isLeapYear(year)) continue;
        }

        const recurringDate = `${year}-${String(origMonth).padStart(2, '0')}-${String(origDay).padStart(2, '0')}`;

        if (recurringDate >= dateFrom && recurringDate <= dateTo) {
          if (!exceptionMap.has(recurringDate)) {
            exceptionMap.set(recurringDate, {
              date: recurringDate,
              exception_type: row.exception_type,
              exception_category: row.exception_category,
              name: row.name,
              is_recurring: true,
            });
          }
        }
      }
    }
  }

  return exceptionMap;
}

// ─── Core Calculation Functions ───────────────────────────────────────────────

export async function isWorkingDay(
  db: D1Database,
  calendarId: string,
  date: string,
): Promise<ServiceResult<WorkingDayCheckResult>> {
  const parsedDate = parseDate(date);
  if (!parsedDate) {
    return { success: false, error: 'Invalid date format. Use YYYY-MM-DD.' };
  }

  const weekMap = await resolveWorkingWeek(db, calendarId);
  if (weekMap.size === 0) {
    return { success: false, error: 'Calendar not found or has no working day pattern.' };
  }

  const exceptions = await resolveExceptions(db, calendarId, date, date);

  const exception = exceptions.get(date);
  if (exception) {
    const isWorking = exception.exception_type === 'working_day' || exception.exception_type === 'half_day';
    return {
      success: true,
      data: {
        date,
        is_working_day: isWorking,
        reason: 'exception_override',
        exception_type: exception.exception_type,
        exception_name: exception.name,
      },
    };
  }

  const weekday = getWeekday(parsedDate);
  const isWorking = weekMap.get(weekday) ?? false;

  return {
    success: true,
    data: {
      date,
      is_working_day: isWorking,
      reason: 'weekly_pattern',
    },
  };
}

export async function getNextWorkingDay(
  db: D1Database,
  calendarId: string,
  date: string,
): Promise<ServiceResult<string>> {
  const parsedDate = parseDate(date);
  if (!parsedDate) {
    return { success: false, error: 'Invalid date format. Use YYYY-MM-DD.' };
  }

  const weekMap = await resolveWorkingWeek(db, calendarId);
  if (weekMap.size === 0) {
    return { success: false, error: 'Calendar not found or has no working day pattern.' };
  }

  const rangeEnd = formatDate(addCalendarDays(parsedDate, 365));
  const exceptions = await resolveExceptions(db, calendarId, date, rangeEnd);

  let current = parsedDate;
  for (let i = 0; i < 365; i++) {
    const currentStr = formatDate(current);
    const exception = exceptions.get(currentStr);

    if (exception) {
      if (exception.exception_type === 'working_day' || exception.exception_type === 'half_day') {
        return { success: true, data: currentStr };
      }
    } else {
      const weekday = getWeekday(current);
      if (weekMap.get(weekday)) {
        return { success: true, data: currentStr };
      }
    }

    current = addCalendarDays(current, 1);
  }

  return { success: false, error: 'No working day found within 365 days. Calendar may be misconfigured.' };
}

export async function getPreviousWorkingDay(
  db: D1Database,
  calendarId: string,
  date: string,
): Promise<ServiceResult<string>> {
  const parsedDate = parseDate(date);
  if (!parsedDate) {
    return { success: false, error: 'Invalid date format. Use YYYY-MM-DD.' };
  }

  const weekMap = await resolveWorkingWeek(db, calendarId);
  if (weekMap.size === 0) {
    return { success: false, error: 'Calendar not found or has no working day pattern.' };
  }

  const rangeStart = formatDate(addCalendarDays(parsedDate, -365));
  const exceptions = await resolveExceptions(db, calendarId, rangeStart, date);

  let current = parsedDate;
  for (let i = 0; i < 365; i++) {
    const currentStr = formatDate(current);
    const exception = exceptions.get(currentStr);

    if (exception) {
      if (exception.exception_type === 'working_day' || exception.exception_type === 'half_day') {
        return { success: true, data: currentStr };
      }
    } else {
      const weekday = getWeekday(current);
      if (weekMap.get(weekday)) {
        return { success: true, data: currentStr };
      }
    }

    current = addCalendarDays(current, -1);
  }

  return { success: false, error: 'No working day found within 365 days backward. Calendar may be misconfigured.' };
}

export async function addWorkingDays(
  db: D1Database,
  calendarId: string,
  startDate: string,
  days: number,
): Promise<ServiceResult<WorkingDayCalculationResult>> {
  const parsedStart = parseDate(startDate);
  if (!parsedStart) {
    return { success: false, error: 'Invalid start date format. Use YYYY-MM-DD.' };
  }

  if (!Number.isInteger(days) || days < 0) {
    return { success: false, error: 'Days must be a non-negative integer.' };
  }

  const weekMap = await resolveWorkingWeek(db, calendarId);
  if (weekMap.size === 0) {
    return { success: false, error: 'Calendar not found or has no working day pattern.' };
  }

  if (days === 0) {
    const nextResult = await getNextWorkingDay(db, calendarId, startDate);
    if (!nextResult.success) return { success: false, error: nextResult.error };
    const endDate = nextResult.data!;
    const endParsed = parseDate(endDate)!;
    return {
      success: true,
      data: {
        start_date: startDate,
        end_date: endDate,
        working_days_added: 0,
        calendar_days_spanned: Math.round((endParsed.getTime() - parsedStart.getTime()) / (1000 * 60 * 60 * 24)),
      },
    };
  }

  const estimatedCalendarDays = days * 3 + 30;
  const rangeEnd = formatDate(addCalendarDays(parsedStart, estimatedCalendarDays));
  let exceptions = await resolveExceptions(db, calendarId, startDate, rangeEnd);

  let current = parsedStart;
  let workingDaysCounted = 0;
  let calendarDaysAdvanced = 0;
  const maxIterations = days * 7 + 365;

  while (workingDaysCounted < days && calendarDaysAdvanced < maxIterations) {
    current = addCalendarDays(current, 1);
    calendarDaysAdvanced++;
    const currentStr = formatDate(current);

    if (currentStr > rangeEnd) {
      const newEnd = formatDate(addCalendarDays(current, estimatedCalendarDays));
      const additionalExceptions = await resolveExceptions(db, calendarId, currentStr, newEnd);
      for (const [key, value] of additionalExceptions) {
        exceptions.set(key, value);
      }
    }

    const exception = exceptions.get(currentStr);
    if (exception) {
      if (exception.exception_type === 'working_day' || exception.exception_type === 'half_day') {
        workingDaysCounted++;
      }
    } else {
      const weekday = getWeekday(current);
      if (weekMap.get(weekday)) {
        workingDaysCounted++;
      }
    }
  }

  if (workingDaysCounted < days) {
    return { success: false, error: `Could not find ${days} working days within safety limit. Calendar may be misconfigured.` };
  }

  return {
    success: true,
    data: {
      start_date: startDate,
      end_date: formatDate(current),
      working_days_added: days,
      calendar_days_spanned: calendarDaysAdvanced,
    },
  };
}

export async function subtractWorkingDays(
  db: D1Database,
  calendarId: string,
  startDate: string,
  days: number,
): Promise<ServiceResult<WorkingDayCalculationResult>> {
  const parsedStart = parseDate(startDate);
  if (!parsedStart) {
    return { success: false, error: 'Invalid start date format. Use YYYY-MM-DD.' };
  }

  if (!Number.isInteger(days) || days < 0) {
    return { success: false, error: 'Days must be a non-negative integer.' };
  }

  const weekMap = await resolveWorkingWeek(db, calendarId);
  if (weekMap.size === 0) {
    return { success: false, error: 'Calendar not found or has no working day pattern.' };
  }

  if (days === 0) {
    const prevResult = await getPreviousWorkingDay(db, calendarId, startDate);
    if (!prevResult.success) return { success: false, error: prevResult.error };
    const endDate = prevResult.data!;
    const endParsed = parseDate(endDate)!;
    return {
      success: true,
      data: {
        start_date: startDate,
        end_date: endDate,
        working_days_added: 0,
        calendar_days_spanned: Math.round((parsedStart.getTime() - endParsed.getTime()) / (1000 * 60 * 60 * 24)),
      },
    };
  }

  const estimatedCalendarDays = days * 3 + 30;
  const rangeStart = formatDate(addCalendarDays(parsedStart, -estimatedCalendarDays));
  let exceptions = await resolveExceptions(db, calendarId, rangeStart, startDate);

  let current = parsedStart;
  let workingDaysCounted = 0;
  let calendarDaysReversed = 0;
  const maxIterations = days * 7 + 365;

  while (workingDaysCounted < days && calendarDaysReversed < maxIterations) {
    current = addCalendarDays(current, -1);
    calendarDaysReversed++;
    const currentStr = formatDate(current);

    if (currentStr < rangeStart) {
      const newStart = formatDate(addCalendarDays(current, -estimatedCalendarDays));
      const additionalExceptions = await resolveExceptions(db, calendarId, newStart, currentStr);
      for (const [key, value] of additionalExceptions) {
        exceptions.set(key, value);
      }
    }

    const exception = exceptions.get(currentStr);
    if (exception) {
      if (exception.exception_type === 'working_day' || exception.exception_type === 'half_day') {
        workingDaysCounted++;
      }
    } else {
      const weekday = getWeekday(current);
      if (weekMap.get(weekday)) {
        workingDaysCounted++;
      }
    }
  }

  if (workingDaysCounted < days) {
    return { success: false, error: `Could not find ${days} working days within safety limit. Calendar may be misconfigured.` };
  }

  return {
    success: true,
    data: {
      start_date: startDate,
      end_date: formatDate(current),
      working_days_added: -days,
      calendar_days_spanned: calendarDaysReversed,
    },
  };
}

export async function countWorkingDays(
  db: D1Database,
  calendarId: string,
  startDate: string,
  endDate: string,
): Promise<ServiceResult<WorkingDayCountResult>> {
  const parsedStart = parseDate(startDate);
  if (!parsedStart) {
    return { success: false, error: 'Invalid start date format. Use YYYY-MM-DD.' };
  }

  const parsedEnd = parseDate(endDate);
  if (!parsedEnd) {
    return { success: false, error: 'Invalid end date format. Use YYYY-MM-DD.' };
  }

  if (startDate > endDate) {
    return { success: false, error: 'Start date must be on or before end date.' };
  }

  const weekMap = await resolveWorkingWeek(db, calendarId);
  if (weekMap.size === 0) {
    return { success: false, error: 'Calendar not found or has no working day pattern.' };
  }

  const exceptions = await resolveExceptions(db, calendarId, startDate, endDate);

  let workingDays = 0;
  let current = parsedStart;
  const calendarDays = Math.round((parsedEnd.getTime() - parsedStart.getTime()) / (1000 * 60 * 60 * 24)) + 1;

  for (let i = 0; i < calendarDays; i++) {
    const currentStr = formatDate(current);
    const exception = exceptions.get(currentStr);

    if (exception) {
      if (exception.exception_type === 'working_day' || exception.exception_type === 'half_day') {
        workingDays++;
      }
    } else {
      const weekday = getWeekday(current);
      if (weekMap.get(weekday)) {
        workingDays++;
      }
    }

    current = addCalendarDays(current, 1);
  }

  return {
    success: true,
    data: {
      start_date: startDate,
      end_date: endDate,
      working_days: workingDays,
      calendar_days: calendarDays,
      non_working_days: calendarDays - workingDays,
    },
  };
}



// ─── Per-Request Cached Variants (No DB Access) ───────────────────────────────

/**
 * Pre-loaded calendar context for use with cached calculation functions.
 * Allows multiple calculations in the same request without redundant DB queries.
 */
export interface CalendarContext {
  weekMap: WorkingWeekMap;
  exceptions: Map<string, ResolvedException>;
}

/**
 * Synchronous variant of getNextWorkingDay — uses pre-loaded calendar context.
 * Finds the next working day on or after the given date.
 */
export function getNextWorkingDayWithContext(
  weekMap: WorkingWeekMap,
  exceptions: Map<string, ResolvedException>,
  date: string,
): ServiceResult<string> {
  const parsedDate = parseDate(date);
  if (!parsedDate) {
    return { success: false, error: 'Invalid date format. Use YYYY-MM-DD.' };
  }

  let current = parsedDate;
  for (let i = 0; i < 365; i++) {
    const currentStr = formatDate(current);
    const exception = exceptions.get(currentStr);

    if (exception) {
      if (exception.exception_type === 'working_day' || exception.exception_type === 'half_day') {
        return { success: true, data: currentStr };
      }
    } else {
      const weekday = getWeekday(current);
      if (weekMap.get(weekday)) {
        return { success: true, data: currentStr };
      }
    }

    current = addCalendarDays(current, 1);
  }

  return { success: false, error: 'No working day found within 365 days. Calendar may be misconfigured.' };
}

/**
 * Synchronous variant of getPreviousWorkingDay — uses pre-loaded calendar context.
 * Finds the previous working day on or before the given date.
 */
export function getPreviousWorkingDayWithContext(
  weekMap: WorkingWeekMap,
  exceptions: Map<string, ResolvedException>,
  date: string,
): ServiceResult<string> {
  const parsedDate = parseDate(date);
  if (!parsedDate) {
    return { success: false, error: 'Invalid date format. Use YYYY-MM-DD.' };
  }

  let current = parsedDate;
  for (let i = 0; i < 365; i++) {
    const currentStr = formatDate(current);
    const exception = exceptions.get(currentStr);

    if (exception) {
      if (exception.exception_type === 'working_day' || exception.exception_type === 'half_day') {
        return { success: true, data: currentStr };
      }
    } else {
      const weekday = getWeekday(current);
      if (weekMap.get(weekday)) {
        return { success: true, data: currentStr };
      }
    }

    current = addCalendarDays(current, -1);
  }

  return { success: false, error: 'No working day found within 365 days backward. Calendar may be misconfigured.' };
}

/**
 * Synchronous variant of addWorkingDays — uses pre-loaded calendar context.
 * Same algorithm but does not query the database.
 * If iteration goes beyond the pre-loaded exceptions range, it works using just the weekMap.
 */
export function addWorkingDaysWithContext(
  weekMap: WorkingWeekMap,
  exceptions: Map<string, ResolvedException>,
  startDate: string,
  days: number,
): ServiceResult<WorkingDayCalculationResult> {
  const parsedStart = parseDate(startDate);
  if (!parsedStart) {
    return { success: false, error: 'Invalid start date format. Use YYYY-MM-DD.' };
  }

  if (!Number.isInteger(days) || days < 0) {
    return { success: false, error: 'Days must be a non-negative integer.' };
  }

  if (days === 0) {
    const nextResult = getNextWorkingDayWithContext(weekMap, exceptions, startDate);
    if (!nextResult.success) return { success: false, error: nextResult.error };
    const endDate = nextResult.data!;
    const endParsed = parseDate(endDate)!;
    return {
      success: true,
      data: {
        start_date: startDate,
        end_date: endDate,
        working_days_added: 0,
        calendar_days_spanned: Math.round((endParsed.getTime() - parsedStart.getTime()) / (1000 * 60 * 60 * 24)),
      },
    };
  }

  let current = parsedStart;
  let workingDaysCounted = 0;
  let calendarDaysAdvanced = 0;
  const maxIterations = days * 7 + 365;

  while (workingDaysCounted < days && calendarDaysAdvanced < maxIterations) {
    current = addCalendarDays(current, 1);
    calendarDaysAdvanced++;
    const currentStr = formatDate(current);

    const exception = exceptions.get(currentStr);
    if (exception) {
      if (exception.exception_type === 'working_day' || exception.exception_type === 'half_day') {
        workingDaysCounted++;
      }
    } else {
      const weekday = getWeekday(current);
      if (weekMap.get(weekday)) {
        workingDaysCounted++;
      }
    }
  }

  if (workingDaysCounted < days) {
    return { success: false, error: `Could not find ${days} working days within safety limit. Calendar may be misconfigured.` };
  }

  return {
    success: true,
    data: {
      start_date: startDate,
      end_date: formatDate(current),
      working_days_added: days,
      calendar_days_spanned: calendarDaysAdvanced,
    },
  };
}

/**
 * Synchronous variant of subtractWorkingDays — uses pre-loaded calendar context.
 * Same algorithm but does not query the database.
 */
export function subtractWorkingDaysWithContext(
  weekMap: WorkingWeekMap,
  exceptions: Map<string, ResolvedException>,
  startDate: string,
  days: number,
): ServiceResult<WorkingDayCalculationResult> {
  const parsedStart = parseDate(startDate);
  if (!parsedStart) {
    return { success: false, error: 'Invalid start date format. Use YYYY-MM-DD.' };
  }

  if (!Number.isInteger(days) || days < 0) {
    return { success: false, error: 'Days must be a non-negative integer.' };
  }

  if (days === 0) {
    const prevResult = getPreviousWorkingDayWithContext(weekMap, exceptions, startDate);
    if (!prevResult.success) return { success: false, error: prevResult.error };
    const endDate = prevResult.data!;
    const endParsed = parseDate(endDate)!;
    return {
      success: true,
      data: {
        start_date: startDate,
        end_date: endDate,
        working_days_added: 0,
        calendar_days_spanned: Math.round((parsedStart.getTime() - endParsed.getTime()) / (1000 * 60 * 60 * 24)),
      },
    };
  }

  let current = parsedStart;
  let workingDaysCounted = 0;
  let calendarDaysReversed = 0;
  const maxIterations = days * 7 + 365;

  while (workingDaysCounted < days && calendarDaysReversed < maxIterations) {
    current = addCalendarDays(current, -1);
    calendarDaysReversed++;
    const currentStr = formatDate(current);

    const exception = exceptions.get(currentStr);
    if (exception) {
      if (exception.exception_type === 'working_day' || exception.exception_type === 'half_day') {
        workingDaysCounted++;
      }
    } else {
      const weekday = getWeekday(current);
      if (weekMap.get(weekday)) {
        workingDaysCounted++;
      }
    }
  }

  if (workingDaysCounted < days) {
    return { success: false, error: `Could not find ${days} working days within safety limit. Calendar may be misconfigured.` };
  }

  return {
    success: true,
    data: {
      start_date: startDate,
      end_date: formatDate(current),
      working_days_added: -days,
      calendar_days_spanned: calendarDaysReversed,
    },
  };
}

/**
 * Synchronous variant of countWorkingDays — uses pre-loaded calendar context.
 * Same algorithm but does not query the database.
 */
export function countWorkingDaysWithContext(
  weekMap: WorkingWeekMap,
  exceptions: Map<string, ResolvedException>,
  startDate: string,
  endDate: string,
): ServiceResult<WorkingDayCountResult> {
  const parsedStart = parseDate(startDate);
  if (!parsedStart) {
    return { success: false, error: 'Invalid start date format. Use YYYY-MM-DD.' };
  }

  const parsedEnd = parseDate(endDate);
  if (!parsedEnd) {
    return { success: false, error: 'Invalid end date format. Use YYYY-MM-DD.' };
  }

  if (startDate > endDate) {
    return { success: false, error: 'Start date must be on or before end date.' };
  }

  let workingDays = 0;
  let current = parsedStart;
  const calendarDays = Math.round((parsedEnd.getTime() - parsedStart.getTime()) / (1000 * 60 * 60 * 24)) + 1;

  for (let i = 0; i < calendarDays; i++) {
    const currentStr = formatDate(current);
    const exception = exceptions.get(currentStr);

    if (exception) {
      if (exception.exception_type === 'working_day' || exception.exception_type === 'half_day') {
        workingDays++;
      }
    } else {
      const weekday = getWeekday(current);
      if (weekMap.get(weekday)) {
        workingDays++;
      }
    }

    current = addCalendarDays(current, 1);
  }

  return {
    success: true,
    data: {
      start_date: startDate,
      end_date: endDate,
      working_days: workingDays,
      calendar_days: calendarDays,
      non_working_days: calendarDays - workingDays,
    },
  };
}