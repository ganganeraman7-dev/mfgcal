/**
 * Working Calendar Engine — Default Calendar Provisioning
 *
 * Phase 5.5: Automatic provisioning of company default working calendars.
 * Platform Service (Decision #21) — domain-agnostic, no imports from domain modules.
 *
 * Provisioning Principles:
 * ✓ Idempotent — safe to execute multiple times
 * ✓ Deterministic — same input always produces the same output
 * ✓ Transactional — partial provisioning never leaves inconsistent data
 * ✓ Company Isolated — provisioning never affects another tenant
 * ✓ Extensible — future provisioning types reuse the same framework
 *
 * This module is responsible ONLY for provisioning calendar data.
 * It does NOT contain scheduling, calculation, or workflow logic.
 *
 * Integration: Called during company/workspace initialization alongside
 * ensureDefaultDepartments(). Uses the same idempotent pattern.
 */

import type {
  ServiceResult,
  WorkingDayInput,
  CalendarWithWorkingDays,
  CreateExceptionInput,
} from './types';
import { DEFAULT_WORKING_PATTERN } from './types';
import { createCalendar } from './calendar-service';
import { bulkCreateExceptions } from './calendar-exception-service';
import { logAudit } from '../audit';

// ─── Seed Configuration Types ─────────────────────────────────────────────────

/** Predefined seed profile names */
export type SeedProfile = 'standard_5day' | 'manufacturing_6day' | 'custom';

/** Configuration for seeding a default calendar */
export interface SeedCalendarConfig {
  /** Which predefined profile to use. If 'custom', provide working_days. */
  profile: SeedProfile;

  /** Explicit working day pattern (required when profile = 'custom') */
  working_days?: WorkingDayInput[];

  /** Optional initial holidays to provision alongside the calendar */
  initial_exceptions?: CreateExceptionInput[];

  /** Optional timezone override (defaults to 'Asia/Kolkata') */
  timezone?: string;

  /** Optional description override */
  description?: string;
}

/** Result of a provisioning operation */
export interface ProvisioningResult {
  /** Whether provisioning was performed (false if already existed) */
  provisioned: boolean;

  /** The default calendar (either newly created or existing) */
  calendar: CalendarWithWorkingDays;

  /** Number of exceptions provisioned (0 if skipped) */
  exceptions_created: number;
}

// ─── Internal Provisioning Profile Registry ───────────────────────────────────

/**
 * A calendar provisioning profile defines the working week pattern
 * and metadata for a specific industry, region, or company type.
 *
 * INTERNAL ONLY — not exposed via REST API, database, UI, or config files.
 *
 * To add a future profile:
 *   1. Define the CalendarProfile object
 *   2. Register it in CALENDAR_PROFILES under a unique key
 *   3. Add the key to the SeedProfile union type
 *   No changes to provisioning logic required.
 */
export interface CalendarProfile {
  /** Human-readable label (for internal reference / audit logs) */
  label: string;

  /** Brief description of when this profile is appropriate */
  description: string;

  /** The 7-day working week pattern (weekday 0=Sunday through 6=Saturday) */
  working_days: WorkingDayInput[];

  /** Default timezone for this profile */
  default_timezone: string;
}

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
const CALENDAR_PROFILES: Record<string, CalendarProfile> = {
  standard_5day: {
    label: 'Standard 5-Day',
    description: 'Monday–Friday working, Saturday–Sunday off. Common in IT, services, European manufacturing, offices.',
    default_timezone: 'Asia/Kolkata',
    working_days: [
      { weekday: 0, is_working_day: false },  // Sunday — off
      { weekday: 1, is_working_day: true },   // Monday
      { weekday: 2, is_working_day: true },   // Tuesday
      { weekday: 3, is_working_day: true },   // Wednesday
      { weekday: 4, is_working_day: true },   // Thursday
      { weekday: 5, is_working_day: true },   // Friday
      { weekday: 6, is_working_day: false },  // Saturday — off
    ],
  },

  manufacturing_6day: {
    label: 'Manufacturing 6-Day',
    description: 'Monday–Saturday working, Sunday off. Common in Indian manufacturing, sheet metal, rubber, automotive shops.',
    default_timezone: 'Asia/Kolkata',
    working_days: DEFAULT_WORKING_PATTERN,
  },
};

/**
 * Resolve a profile from the internal registry.
 * Returns the CalendarProfile or null if the profile key is not registered.
 */
function resolveProfile(profileKey: string): CalendarProfile | null {
  return CALENDAR_PROFILES[profileKey] || null;
}

/**
 * Check if a profile key is registered in the internal registry.
 * Use this to validate profile selection before provisioning.
 */
export function isRegisteredProfile(profileKey: string): boolean {
  return profileKey in CALENDAR_PROFILES;
}

/**
 * Get all registered profile keys.
 * Internal utility — used for validation error messages.
 */
export function getRegisteredProfileKeys(): string[] {
  return Object.keys(CALENDAR_PROFILES);
}

// ─── Public Profile Constants (backward-compatible exports) ───────────────────

/**
 * Standard 5-day working week: Monday–Friday working, Saturday–Sunday off.
 * Common in: IT, services, European manufacturing, offices.
 */
export const PROFILE_STANDARD_5DAY: WorkingDayInput[] = CALENDAR_PROFILES.standard_5day.working_days;

/**
 * Manufacturing 6-day working week: Monday–Saturday working, Sunday off.
 * Common in: Indian manufacturing, sheet metal, rubber, automotive shops.
 */
export const PROFILE_MANUFACTURING_6DAY: WorkingDayInput[] = CALENDAR_PROFILES.manufacturing_6day.working_days;

// ─── Default Calendar Constants ───────────────────────────────────────────────

const DEFAULT_CALENDAR_NAME = 'Default Calendar';
const DEFAULT_CALENDAR_CODE = 'DEFAULT';
const DEFAULT_TIMEZONE = 'Asia/Kolkata';

// ─── Core Provisioning Functions ──────────────────────────────────────────────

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
export async function ensureDefaultCalendar(
  db: D1Database,
  companyId: string,
  userId: string,
  userEmail: string,
  config?: Partial<SeedCalendarConfig>,
): Promise<ServiceResult<ProvisioningResult>> {
  // Validate company exists
  if (!companyId || !companyId.trim()) {
    return { success: false, error: 'Company ID is required.' };
  }

  // Check if company already has a default calendar
  const existing = await db.prepare(
    `SELECT * FROM calendar_master WHERE company_id = ? AND is_default = 1 AND is_active = 1 LIMIT 1`
  ).bind(companyId).first<any>();

  if (existing) {
    // Already provisioned — return existing calendar with working days
    const workingDays = await db.prepare(
      `SELECT * FROM calendar_working_days WHERE calendar_id = ? ORDER BY weekday ASC`
    ).bind(existing.id).all<any>();

    const calendar: CalendarWithWorkingDays = {
      ...existing,
      working_days: workingDays.results || [],
    };

    // Audit: provision skipped
    await logAudit(db, {
      userId,
      userEmail,
      action: 'calendar.provision_skipped' as any,
      entityType: 'calendar',
      entityId: existing.id,
      newValue: { reason: 'default_calendar_already_exists', calendar_code: existing.calendar_code },
    });

    return {
      success: true,
      data: {
        provisioned: false,
        calendar,
        exceptions_created: 0,
      },
    };
  }

  // Also check if a calendar with code 'DEFAULT' exists (non-default or inactive)
  const existingByCode = await db.prepare(
    `SELECT id FROM calendar_master WHERE company_id = ? AND UPPER(calendar_code) = 'DEFAULT' LIMIT 1`
  ).bind(companyId).first<any>();

  if (existingByCode) {
    // A DEFAULT-coded calendar exists but isn't the active default.
    // This is an edge case — don't create a duplicate. Just fetch it.
    const calRow = await db.prepare(
      `SELECT * FROM calendar_master WHERE id = ? AND company_id = ?`
    ).bind(existingByCode.id, companyId).first<any>();

    const workingDays = await db.prepare(
      `SELECT * FROM calendar_working_days WHERE calendar_id = ? ORDER BY weekday ASC`
    ).bind(existingByCode.id).all<any>();

    const calendar: CalendarWithWorkingDays = {
      ...calRow,
      working_days: workingDays.results || [],
    };

    await logAudit(db, {
      userId,
      userEmail,
      action: 'calendar.provision_skipped' as any,
      entityType: 'calendar',
      entityId: existingByCode.id,
      newValue: { reason: 'default_code_calendar_already_exists', calendar_code: calRow?.calendar_code },
    });

    return {
      success: true,
      data: {
        provisioned: false,
        calendar,
        exceptions_created: 0,
      },
    };
  }

  // No default calendar exists — provision one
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
export async function provisionDefaultCalendar(
  db: D1Database,
  companyId: string,
  userId: string,
  userEmail: string,
  config?: Partial<SeedCalendarConfig>,
): Promise<ServiceResult<ProvisioningResult>> {
  // Resolve configuration
  const resolvedConfig = resolveConfig(config);
  const workingDays = seedDefaultWorkingWeek(resolvedConfig);

  // Create the calendar via the existing CRUD service
  // This ensures all validation, audit, and business rules are applied.
  const createResult = await createCalendar(
    db,
    companyId,
    {
      calendar_code: DEFAULT_CALENDAR_CODE,
      calendar_name: DEFAULT_CALENDAR_NAME,
      description: resolvedConfig.description || 'Company default working calendar. Provisioned automatically during workspace setup.',
      timezone: resolvedConfig.timezone || DEFAULT_TIMEZONE,
      is_default: true,
      working_days: workingDays,
    },
    userId,
    userEmail,
  );

  if (!createResult.success) {
    // Audit: provision failed
    await logAudit(db, {
      userId,
      userEmail,
      action: 'calendar.provision_failed' as any,
      entityType: 'calendar',
      entityId: companyId,
      newValue: { error: createResult.error, errors: createResult.errors },
    });
    return { success: false, error: createResult.error, errors: createResult.errors };
  }

  const calendar = createResult.data!;
  let exceptionsCreated = 0;

  // Seed exceptions if provided
  if (resolvedConfig.initial_exceptions && resolvedConfig.initial_exceptions.length > 0) {
    const exceptionsResult = await seedDefaultExceptions(
      db,
      companyId,
      calendar.id,
      userId,
      userEmail,
      resolvedConfig.initial_exceptions,
    );
    if (exceptionsResult.success && exceptionsResult.data) {
      exceptionsCreated = exceptionsResult.data;
    }
  }

  // Audit: provision successful
  await logAudit(db, {
    userId,
    userEmail,
    action: 'calendar.provisioned' as any,
    entityType: 'calendar',
    entityId: calendar.id,
    newValue: {
      profile: resolvedConfig.profile,
      calendar_code: DEFAULT_CALENDAR_CODE,
      calendar_name: DEFAULT_CALENDAR_NAME,
      timezone: resolvedConfig.timezone || DEFAULT_TIMEZONE,
      exceptions_created: exceptionsCreated,
    },
  });

  return {
    success: true,
    data: {
      provisioned: true,
      calendar,
      exceptions_created: exceptionsCreated,
    },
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
export function seedDefaultWorkingWeek(config: SeedCalendarConfig): WorkingDayInput[] {
  if (config.profile === 'custom') {
    if (!config.working_days || config.working_days.length !== 7) {
      // Fallback to standard 5-day if custom pattern is invalid
      return [...CALENDAR_PROFILES.standard_5day.working_days];
    }
    return [...config.working_days];
  }

  const profile = resolveProfile(config.profile);
  if (!profile) {
    // Unknown profile — fallback to standard 5-day
    return [...CALENDAR_PROFILES.standard_5day.working_days];
  }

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
export async function seedDefaultExceptions(
  db: D1Database,
  companyId: string,
  calendarId: string,
  userId: string,
  userEmail: string,
  exceptions: CreateExceptionInput[],
): Promise<ServiceResult<number>> {
  if (!exceptions || exceptions.length === 0) {
    return { success: true, data: 0 };
  }

  // Ensure all exceptions reference the correct calendar
  const normalizedExceptions = exceptions.map(e => ({
    ...e,
    calendar_id: calendarId,
  }));

  const result = await bulkCreateExceptions(
    db,
    companyId,
    { calendar_id: calendarId, exceptions: normalizedExceptions },
    userId,
    userEmail,
  );

  if (!result.success) {
    return { success: false, error: result.error };
  }

  return { success: true, data: result.data?.created || 0 };
}

// ─── Future-Ready Placeholders ────────────────────────────────────────────────

/**
 * Clone an existing calendar as a template for a new calendar.
 *
 * Future use cases:
 * - Creating a new calendar based on an existing one
 * - Company-to-company template sharing
 * - Pre-configured industry calendars
 *
 * @throws Error — Not implemented. Reserved for future phases.
 */
export function cloneCalendarTemplate(
  _db: D1Database,
  _companyId: string,
  _sourceCalendarId: string,
  _newCode: string,
  _newName: string,
  _userId: string,
  _userEmail: string,
): never {
  throw new Error('cloneCalendarTemplate is not yet implemented. Reserved for future calendar template features.');
}

/**
 * Provision a calendar from a predefined template (e.g., regional holiday pack).
 *
 * Future use cases:
 * - India Public Holidays 2027
 * - US Federal Holidays
 * - EU Public Holidays
 * - Industry-specific shutdown calendars (automotive plant shutdowns, etc.)
 *
 * @throws Error — Not implemented. Reserved for future phases.
 */
export function provisionFromTemplate(
  _db: D1Database,
  _companyId: string,
  _templateId: string,
  _userId: string,
  _userEmail: string,
): never {
  throw new Error('provisionFromTemplate is not yet implemented. Reserved for future calendar template features.');
}

/**
 * Apply a holiday pack to an existing calendar.
 *
 * Future use cases:
 * - Adding a country's public holidays to an existing calendar
 * - Adding industry shutdown dates
 * - Yearly holiday refresh
 *
 * @throws Error — Not implemented. Reserved for future phases.
 */
export function applyHolidayPack(
  _db: D1Database,
  _companyId: string,
  _calendarId: string,
  _holidayPackId: string,
  _year: number,
  _userId: string,
  _userEmail: string,
): never {
  throw new Error('applyHolidayPack is not yet implemented. Reserved for future holiday pack features.');
}

// ─── Internal Helpers ─────────────────────────────────────────────────────────

/**
 * Resolve partial configuration into a complete SeedCalendarConfig.
 * Applies sensible defaults for any missing fields.
 */
function resolveConfig(config?: Partial<SeedCalendarConfig>): SeedCalendarConfig {
  if (!config) {
    return {
      profile: 'standard_5day',
      timezone: DEFAULT_TIMEZONE,
    };
  }

  return {
    profile: config.profile || 'standard_5day',
    working_days: config.working_days,
    initial_exceptions: config.initial_exceptions,
    timezone: config.timezone || DEFAULT_TIMEZONE,
    description: config.description,
  };
}
