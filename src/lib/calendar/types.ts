/**
 * Working Calendar Engine — Type Definitions
 *
 * Phase 5.1: Calendar Foundation types.
 * Platform Service (Decision #21) — domain-agnostic, no imports from domain modules.
 *
 * Future phases will extend this file with exception types, calculation types, etc.
 */

// ─── Calendar Master ──────────────────────────────────────────────────────────

/** Database row shape for calendar_master */
export interface CalendarMaster {
  id: string;
  company_id: string;
  calendar_code: string;
  calendar_name: string;
  description: string | null;
  timezone: string;
  is_default: number; // 0 or 1 (SQLite integer boolean)
  is_active: number;  // 0 or 1
  created_by: string;
  updated_by: string;
  created_at: string;
  updated_at: string;
}

/** Calendar with its working day pattern joined */
export interface CalendarWithWorkingDays extends CalendarMaster {
  working_days: CalendarWorkingDay[];
}

// ─── Calendar Working Days ────────────────────────────────────────────────────

/** Database row shape for calendar_working_days */
export interface CalendarWorkingDay {
  id: string;
  calendar_id: string;
  weekday: number; // 0=Sunday, 1=Monday, ... 6=Saturday
  is_working_day: number; // 0 or 1
  created_at: string;
  updated_at: string;
}

/** Weekday constants for readability */
export const WEEKDAYS = {
  SUNDAY: 0,
  MONDAY: 1,
  TUESDAY: 2,
  WEDNESDAY: 3,
  THURSDAY: 4,
  FRIDAY: 5,
  SATURDAY: 6,
} as const;

/** Weekday label map */
export const WEEKDAY_LABELS: Record<number, string> = {
  0: 'Sunday',
  1: 'Monday',
  2: 'Tuesday',
  3: 'Wednesday',
  4: 'Thursday',
  5: 'Friday',
  6: 'Saturday',
};

// ─── Input Types ──────────────────────────────────────────────────────────────

/** Working day pattern input (one entry per weekday) */
export interface WorkingDayInput {
  weekday: number;       // 0-6
  is_working_day: boolean;
}

/** Input for creating a new calendar */
export interface CreateCalendarInput {
  calendar_code: string;
  calendar_name: string;
  description?: string | null;
  timezone?: string;
  is_default?: boolean;
  working_days?: WorkingDayInput[];
}

/** Input for updating an existing calendar */
export interface UpdateCalendarInput {
  calendar_code?: string;
  calendar_name?: string;
  description?: string | null;
  timezone?: string;
  is_default?: boolean;
  working_days?: WorkingDayInput[];
}

// ─── Service Result Types ─────────────────────────────────────────────────────

/** Standard service result with success/error pattern */
export interface ServiceResult<T = void> {
  success: boolean;
  data?: T;
  error?: string;
  errors?: ValidationError[];
}

/** Validation error with field-level detail */
export interface ValidationError {
  field: string;
  message: string;
  code: string;
}

/** Paginated list result */
export interface PaginatedResult<T> {
  items: T[];
  total: number;
  page: number;
  per_page: number;
  total_pages: number;
}

// ─── Query Parameters ─────────────────────────────────────────────────────────

/** Supported sort fields for calendar list */
export type CalendarSortField =
  | 'calendar_name'
  | 'calendar_code'
  | 'created_at'
  | 'updated_at'
  | 'is_default';

/** Sort direction */
export type SortDirection = 'asc' | 'desc';

/** Filter and pagination options for listing calendars */
export interface ListCalendarsOptions {
  search?: string;
  is_active?: boolean;
  is_default?: boolean;
  sort_by?: CalendarSortField;
  sort_dir?: SortDirection;
  page?: number;
  per_page?: number;
}

// ─── Calendar Exceptions ──────────────────────────────────────────────────────

/** Exception types — drives calculation logic */
export type ExceptionType = 'holiday' | 'working_day' | 'half_day';

/** Exception categories — classification metadata for reporting/filtering */
export type ExceptionCategory =
  | 'national_holiday'
  | 'company_holiday'
  | 'plant_shutdown'
  | 'maintenance_shutdown'
  | 'festival_holiday'
  | 'emergency_shutdown'
  | 'special_working_day'
  | 'half_day'
  | 'other';

/** Recurrence types */
export type RecurrenceType = 'none' | 'yearly';

/** Valid exception types for validation */
export const VALID_EXCEPTION_TYPES: ExceptionType[] = ['holiday', 'working_day', 'half_day'];

/** Valid exception categories for validation */
export const VALID_EXCEPTION_CATEGORIES: ExceptionCategory[] = [
  'national_holiday', 'company_holiday', 'plant_shutdown',
  'maintenance_shutdown', 'festival_holiday', 'emergency_shutdown',
  'special_working_day', 'half_day', 'other',
];

/** Valid recurrence types for validation */
export const VALID_RECURRENCE_TYPES: RecurrenceType[] = ['none', 'yearly'];

/** Exception type display labels */
export const EXCEPTION_TYPE_LABELS: Record<ExceptionType, string> = {
  holiday: 'Holiday (Non-Working)',
  working_day: 'Special Working Day',
  half_day: 'Half Day',
};

/** Exception category display labels */
export const EXCEPTION_CATEGORY_LABELS: Record<ExceptionCategory, string> = {
  national_holiday: 'National Holiday',
  company_holiday: 'Company Holiday',
  plant_shutdown: 'Plant Shutdown',
  maintenance_shutdown: 'Maintenance Shutdown',
  festival_holiday: 'Festival Holiday',
  emergency_shutdown: 'Emergency Shutdown',
  special_working_day: 'Special Working Day',
  half_day: 'Half Day',
  other: 'Other',
};

/** Database row shape for calendar_exceptions */
export interface CalendarException {
  id: string;
  company_id: string;
  calendar_id: string;
  exception_date: string; // YYYY-MM-DD format
  exception_type: ExceptionType;
  exception_category: ExceptionCategory;
  name: string;
  description: string | null;
  is_recurring: number; // 0 or 1 (SQLite integer boolean)
  recurrence_type: RecurrenceType;
  created_by: string;
  updated_by: string;
  created_at: string;
  updated_at: string;
}

/** Input for creating a single calendar exception */
export interface CreateExceptionInput {
  calendar_id: string;
  exception_date: string; // YYYY-MM-DD
  exception_type: ExceptionType;
  exception_category: ExceptionCategory;
  name: string;
  description?: string | null;
  is_recurring?: boolean;
  recurrence_type?: RecurrenceType;
}

/** Input for updating a calendar exception */
export interface UpdateExceptionInput {
  exception_date?: string;
  exception_type?: ExceptionType;
  exception_category?: ExceptionCategory;
  name?: string;
  description?: string | null;
  is_recurring?: boolean;
  recurrence_type?: RecurrenceType;
}

/** Input for bulk creating calendar exceptions */
export interface BulkCreateExceptionsInput {
  calendar_id: string;
  exceptions: CreateExceptionInput[];
}

/** Result of a bulk create operation */
export interface BulkCreateResult {
  created: number;
  skipped: number;
  errors: Array<{ index: number; date: string; error: string }>;
}

/** Filter/pagination options for listing exceptions */
export interface ListExceptionsOptions {
  calendar_id?: string;
  date_from?: string;
  date_to?: string;
  exception_type?: ExceptionType;
  exception_category?: ExceptionCategory;
  is_recurring?: boolean;
  search?: string;
  sort_by?: ExceptionSortField;
  sort_dir?: SortDirection;
  page?: number;
  per_page?: number;
}

/** Supported sort fields for exception list */
export type ExceptionSortField =
  | 'exception_date'
  | 'name'
  | 'exception_type'
  | 'exception_category'
  | 'created_at';

/** Export format for exceptions (for import/export) */
export interface ExceptionExportRow {
  exception_date: string;
  exception_type: ExceptionType;
  exception_category: ExceptionCategory;
  name: string;
  description: string | null;
  is_recurring: boolean;
  recurrence_type: RecurrenceType;
}

// ─── Calculation Types (Phase 5.4) ────────────────────────────────────────────

/** Result of isWorkingDay check — includes resolution details */
export interface WorkingDayCheckResult {
  date: string;                   // YYYY-MM-DD
  is_working_day: boolean;
  reason: 'weekly_pattern' | 'exception_override';
  exception_type?: ExceptionType;
  exception_name?: string;
}

/** Result of addWorkingDays / subtractWorkingDays calculation */
export interface WorkingDayCalculationResult {
  start_date: string;             // YYYY-MM-DD
  end_date: string;               // YYYY-MM-DD (calculated result)
  working_days_added: number;     // positive for add, negative for subtract
  calendar_days_spanned: number;  // total calendar days between start and end
}

/** Result of countWorkingDays between two dates */
export interface WorkingDayCountResult {
  start_date: string;             // YYYY-MM-DD
  end_date: string;               // YYYY-MM-DD
  working_days: number;           // inclusive count
  calendar_days: number;          // total calendar days in range
  non_working_days: number;       // weekends + holidays
}

/** Internal: resolved working week pattern (weekday→boolean map) */
export type WorkingWeekMap = Map<number, boolean>;

/** Internal: resolved exception for a specific date */
export interface ResolvedException {
  date: string;                   // YYYY-MM-DD
  exception_type: ExceptionType;
  exception_category: ExceptionCategory;
  name: string;
  is_recurring: boolean;
}

// ─── Audit Actions ────────────────────────────────────────────────────────────

/** Calendar audit action types */
export type CalendarAuditAction =
  | 'calendar.created'
  | 'calendar.updated'
  | 'calendar.archived'
  | 'calendar.restored'
  | 'calendar.activated'
  | 'calendar.deactivated'
  | 'calendar.default_changed'
  | 'calendar.working_week_updated'
  | 'calendar.exception_created'
  | 'calendar.exception_updated'
  | 'calendar.exception_deleted'
  | 'calendar.exceptions_bulk_created'
  | 'calendar.exceptions_imported'
  | 'calendar.exceptions_exported';

// ─── Constants ────────────────────────────────────────────────────────────────

/** Validation limits */
export const CALENDAR_LIMITS = {
  CALENDAR_CODE_MAX: 50,
  CALENDAR_NAME_MAX: 100,
  DESCRIPTION_MAX: 500,
  TIMEZONE_MAX: 100,
  EXCEPTION_NAME_MAX: 200,
  EXCEPTION_DESCRIPTION_MAX: 500,
  BULK_IMPORT_MAX: 500,
} as const;

/** Pagination defaults */
export const PAGINATION_DEFAULTS = {
  PAGE: 1,
  PER_PAGE: 20,
  MAX_PER_PAGE: 100,
} as const;

/** Common timezone values (for validation reference, not an exhaustive list) */
export const COMMON_TIMEZONES = [
  'Asia/Kolkata',
  'America/New_York',
  'America/Chicago',
  'America/Denver',
  'America/Los_Angeles',
  'Europe/London',
  'Europe/Berlin',
  'Europe/Paris',
  'Asia/Tokyo',
  'Asia/Shanghai',
  'Asia/Dubai',
  'Australia/Sydney',
  'Pacific/Auckland',
  'UTC',
] as const;

/** Default working day pattern: Monday to Saturday (manufacturing standard) */
export const DEFAULT_WORKING_PATTERN: WorkingDayInput[] = [
  { weekday: 0, is_working_day: false },  // Sunday — off
  { weekday: 1, is_working_day: true },   // Monday
  { weekday: 2, is_working_day: true },   // Tuesday
  { weekday: 3, is_working_day: true },   // Wednesday
  { weekday: 4, is_working_day: true },   // Thursday
  { weekday: 5, is_working_day: true },   // Friday
  { weekday: 6, is_working_day: true },   // Saturday
];
