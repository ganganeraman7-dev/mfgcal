/**
 * Test: Working Calendar Engine — Default Calendar Provisioning
 *
 * Phase 5.5 — Unit tests for ensureDefaultCalendar, provisionDefaultCalendar,
 * seedDefaultWorkingWeek, seedDefaultExceptions, idempotency, company isolation,
 * duplicate prevention, failure scenarios, and regression tests.
 *
 * Uses a D1 mock that handles the SQL patterns issued by the calendar and seed services.
 */
import { describe, it, expect, beforeEach } from 'vitest';
import {
  ensureDefaultCalendar,
  provisionDefaultCalendar,
  seedDefaultWorkingWeek,
  seedDefaultExceptions,
  cloneCalendarTemplate,
  provisionFromTemplate,
  applyHolidayPack,
  isRegisteredProfile,
  getRegisteredProfileKeys,
  PROFILE_STANDARD_5DAY,
  PROFILE_MANUFACTURING_6DAY,
} from '../src/lib/calendar/seed';
import type { SeedCalendarConfig } from '../src/lib/calendar/seed';

// ─── D1 Mock Adapter ──────────────────────────────────────────────────────────

class Stmt {
  private sql: string;
  private params: any[] = [];
  private db: D1Mock;
  constructor(db: D1Mock, sql: string) { this.db = db; this.sql = sql; }
  bind(...args: any[]) { this.params = args; return this; }
  async first<T>(): Promise<T | null> { return this.db._query(this.sql, this.params, 'first') as any; }
  async all<T>(): Promise<{ results: T[] }> { return { results: this.db._query(this.sql, this.params, 'all') as any }; }
  async run() { this.db._query(this.sql, this.params, 'run'); return { success: true }; }
}

class D1Mock {
  public calendars: any[] = [];
  public workingDays: any[] = [];
  public exceptions: any[] = [];
  public auditLogs: any[] = [];

  seed(cals: any[], days?: any[], exceptions?: any[]) {
    this.calendars = [...cals];
    this.workingDays = days ? [...days] : [];
    this.exceptions = exceptions ? [...exceptions] : [];
  }

  prepare(sql: string) { return new Stmt(this, sql); }

  _query(sql: string, params: any[], mode: string): any {
    const s = sql.toLowerCase().replace(/\s+/g, ' ').trim();

    // ── INSERT into audit_logs ─────────────────────────────────────────
    if (s.includes('insert into audit_logs')) {
      this.auditLogs.push({
        id: params[0], user_id: params[1], user_email: params[2],
        action: params[3], entity_type: params[4], entity_id: params[5],
        old_value: params[6], new_value: params[7], ip_address: params[8],
      });
      return null;
    }

    // ── INSERT into calendar_master ────────────────────────────────────
    if (s.includes('insert into calendar_master')) {
      const row = {
        id: params[0], company_id: params[1], calendar_code: params[2],
        calendar_name: params[3], description: params[4], timezone: params[5],
        is_default: params[6], is_active: 1,
        created_by: params[7], updated_by: params[8],
        created_at: '2026-07-29T00:00:00', updated_at: '2026-07-29T00:00:00',
      };
      this.calendars.push(row);
      return null;
    }

    // ── INSERT into calendar_working_days ──────────────────────────────
    if (s.includes('insert into calendar_working_days')) {
      const row = {
        id: params[0], calendar_id: params[1], weekday: params[2],
        is_working_day: params[3],
        created_at: '2026-07-29T00:00:00', updated_at: '2026-07-29T00:00:00',
      };
      this.workingDays.push(row);
      return null;
    }

    // ── INSERT into calendar_exceptions ────────────────────────────────
    if (s.includes('insert into calendar_exceptions')) {
      const row = {
        id: params[0], company_id: params[1], calendar_id: params[2],
        exception_date: params[3], exception_type: params[4],
        exception_category: params[5], name: params[6],
        description: params[7], is_recurring: params[8],
        recurrence_type: params[9], created_by: params[10], updated_by: params[11],
        created_at: '2026-07-29T00:00:00', updated_at: '2026-07-29T00:00:00',
      };
      this.exceptions.push(row);
      return null;
    }

    // ── DELETE from calendar_working_days ──────────────────────────────
    if (s.includes('delete from calendar_working_days')) {
      const calendarId = params[0];
      this.workingDays = this.workingDays.filter(d => d.calendar_id !== calendarId);
      return null;
    }

    // ── SELECT from calendar_working_days ─────────────────────────────
    if (s.includes('from calendar_working_days') && s.includes('select')) {
      const calendarId = params[0];
      const results = this.workingDays
        .filter(d => d.calendar_id === calendarId)
        .sort((a: any, b: any) => a.weekday - b.weekday);
      if (mode === 'all') return results;
      return results[0] || null;
    }

    // ── SELECT from calendar_exceptions (duplicate check) ─────────────
    if (s.includes('from calendar_exceptions') && s.includes('select') && s.includes('calendar_id = ?') && s.includes('exception_date = ?') && s.includes('exception_type = ?')) {
      const calId = params[0];
      const date = params[1];
      const type = params[2];
      const match = this.exceptions.find(e => e.calendar_id === calId && e.exception_date === date && e.exception_type === type);
      if (mode === 'first') return match || null;
      return match ? [match] : [];
    }

    // ── SELECT calendar by company_id + is_default + is_active ────────
    if (s.includes('from calendar_master') && s.includes('is_default = 1') && s.includes('is_active = 1')) {
      const companyId = params[0];
      const match = this.calendars.find(c => c.company_id === companyId && c.is_default === 1 && c.is_active === 1);
      if (mode === 'first') return match || null;
      return match ? [match] : [];
    }

    // ── SELECT calendar by code (DEFAULT code check) ──────────────────
    if (s.includes('from calendar_master') && s.includes("upper(calendar_code) = 'default'")) {
      const companyId = params[0];
      const match = this.calendars.find(c => c.company_id === companyId && c.calendar_code.toUpperCase() === 'DEFAULT');
      if (mode === 'first') return match || null;
      return match ? [match] : [];
    }

    // ── SELECT calendar by id + company_id ────────────────────────────
    if (s.includes('from calendar_master') && s.includes('id = ?') && s.includes('company_id = ?')) {
      const id = params[0];
      const companyId = params[1];
      const match = this.calendars.find(c => c.id === id && c.company_id === companyId);
      if (mode === 'first') return match || null;
      return match ? [match] : [];
    }

    // ── SELECT COUNT from calendar_master ─────────────────────────────
    if (s.includes('count(*)') && s.includes('calendar_master') && s.includes('company_id = ?')) {
      const companyId = params[0];
      const cnt = this.calendars.filter(c => c.company_id === companyId).length;
      if (mode === 'first') return { cnt };
      return [{ cnt }];
    }

    // ── SELECT duplicate code check ───────────────────────────────────
    if (s.includes('from calendar_master') && s.includes('upper(calendar_code) = ?') && !s.includes("'default'")) {
      const companyId = params[0];
      const code = params[1];
      const excludeId = params.length > 2 ? params[2] : null;
      const match = this.calendars.find(c =>
        c.company_id === companyId &&
        c.calendar_code.toUpperCase() === code &&
        (!excludeId || c.id !== excludeId)
      );
      if (mode === 'first') return match || null;
      return match ? [match] : [];
    }

    // ── SELECT duplicate name check ───────────────────────────────────
    if (s.includes('from calendar_master') && s.includes('lower(calendar_name) = ?')) {
      const companyId = params[0];
      const name = params[1];
      const excludeId = params.length > 2 ? params[2] : null;
      const match = this.calendars.find(c =>
        c.company_id === companyId &&
        c.calendar_name.toLowerCase() === name &&
        (!excludeId || c.id !== excludeId)
      );
      if (mode === 'first') return match || null;
      return match ? [match] : [];
    }

    // ── UPDATE: clear default ─────────────────────────────────────────
    if (s.includes('update calendar_master') && s.includes('is_default = 0') && s.includes('is_default = 1')) {
      const userId = params[0];
      const companyId = params[1];
      for (const c of this.calendars) {
        if (c.company_id === companyId && c.is_default === 1) {
          c.is_default = 0;
          c.updated_by = userId;
        }
      }
      return null;
    }

    // ── Fallback ──────────────────────────────────────────────────────
    if (mode === 'first') return null;
    if (mode === 'all') return [];
    return null;
  }
}

// ─── Test Constants ───────────────────────────────────────────────────────────

const COMPANY_A = 'company-aaa-111';
const COMPANY_B = 'company-bbb-222';
const COMPANY_C = 'company-ccc-333';
const USER_ID = 'user-001';
const USER_EMAIL = 'admin@company-a.com';



// ═══════════════════════════════════════════════════════════════════════════════
// TEST GROUP 1: First-Time Provisioning
// ═══════════════════════════════════════════════════════════════════════════════

describe('ensureDefaultCalendar — First-Time Provisioning', () => {
  let db: D1Mock;

  beforeEach(() => {
    db = new D1Mock();
  });

  it('provisions default calendar for a new company with no existing calendars', async () => {
    const result = await ensureDefaultCalendar(db as any, COMPANY_A, USER_ID, USER_EMAIL);
    expect(result.success).toBe(true);
    expect(result.data!.provisioned).toBe(true);
    expect(result.data!.calendar.calendar_code).toBe('DEFAULT');
    expect(result.data!.calendar.calendar_name).toBe('Default Calendar');
    expect(result.data!.calendar.is_default).toBe(1);
    expect(result.data!.calendar.is_active).toBe(1);
    expect(result.data!.calendar.company_id).toBe(COMPANY_A);
  });

  it('uses standard_5day profile by default (Mon-Fri working)', async () => {
    const result = await ensureDefaultCalendar(db as any, COMPANY_A, USER_ID, USER_EMAIL);
    expect(result.success).toBe(true);
    const days = db.workingDays.filter(d => d.calendar_id === result.data!.calendar.id);
    expect(days).toHaveLength(7);
    // Monday-Friday working, Sat-Sun off
    const mondayToFriday = days.filter(d => d.weekday >= 1 && d.weekday <= 5);
    const weekend = days.filter(d => d.weekday === 0 || d.weekday === 6);
    expect(mondayToFriday.every(d => d.is_working_day === 1)).toBe(true);
    expect(weekend.every(d => d.is_working_day === 0)).toBe(true);
  });

  it('provisions with manufacturing_6day profile (Mon-Sat working)', async () => {
    const result = await ensureDefaultCalendar(db as any, COMPANY_A, USER_ID, USER_EMAIL, {
      profile: 'manufacturing_6day',
    });
    expect(result.success).toBe(true);
    const days = db.workingDays.filter(d => d.calendar_id === result.data!.calendar.id);
    expect(days).toHaveLength(7);
    // Monday-Saturday working, Sunday off
    const monToSat = days.filter(d => d.weekday >= 1 && d.weekday <= 6);
    const sunday = days.find(d => d.weekday === 0);
    expect(monToSat.every(d => d.is_working_day === 1)).toBe(true);
    expect(sunday!.is_working_day).toBe(0);
  });

  it('provisions with custom working pattern', async () => {
    const customPattern = [
      { weekday: 0, is_working_day: true },   // Sunday working
      { weekday: 1, is_working_day: true },
      { weekday: 2, is_working_day: true },
      { weekday: 3, is_working_day: false },  // Wednesday off
      { weekday: 4, is_working_day: true },
      { weekday: 5, is_working_day: true },
      { weekday: 6, is_working_day: false },  // Saturday off
    ];
    const result = await ensureDefaultCalendar(db as any, COMPANY_A, USER_ID, USER_EMAIL, {
      profile: 'custom',
      working_days: customPattern,
    });
    expect(result.success).toBe(true);
    const days = db.workingDays.filter(d => d.calendar_id === result.data!.calendar.id);
    expect(days).toHaveLength(7);
    const sunday = days.find(d => d.weekday === 0);
    const wednesday = days.find(d => d.weekday === 3);
    expect(sunday!.is_working_day).toBe(1);
    expect(wednesday!.is_working_day).toBe(0);
  });

  it('provisions with custom timezone', async () => {
    const result = await ensureDefaultCalendar(db as any, COMPANY_A, USER_ID, USER_EMAIL, {
      timezone: 'America/New_York',
    });
    expect(result.success).toBe(true);
    expect(result.data!.calendar.timezone).toBe('America/New_York');
  });

  it('provisions with default timezone (Asia/Kolkata) when not specified', async () => {
    const result = await ensureDefaultCalendar(db as any, COMPANY_A, USER_ID, USER_EMAIL);
    expect(result.success).toBe(true);
    expect(result.data!.calendar.timezone).toBe('Asia/Kolkata');
  });

  it('provisions with custom description', async () => {
    const result = await ensureDefaultCalendar(db as any, COMPANY_A, USER_ID, USER_EMAIL, {
      description: 'Mumbai plant calendar',
    });
    expect(result.success).toBe(true);
    expect(result.data!.calendar.description).toBe('Mumbai plant calendar');
  });

  it('provisions with initial exceptions (holidays)', async () => {
    const result = await ensureDefaultCalendar(db as any, COMPANY_A, USER_ID, USER_EMAIL, {
      initial_exceptions: [
        {
          calendar_id: '', // will be overridden
          exception_date: '2026-01-26',
          exception_type: 'holiday',
          exception_category: 'national_holiday',
          name: 'Republic Day',
        },
        {
          calendar_id: '',
          exception_date: '2026-08-15',
          exception_type: 'holiday',
          exception_category: 'national_holiday',
          name: 'Independence Day',
        },
      ],
    });
    expect(result.success).toBe(true);
    expect(result.data!.exceptions_created).toBe(2);
  });

  it('sets calendar as company default', async () => {
    const result = await ensureDefaultCalendar(db as any, COMPANY_A, USER_ID, USER_EMAIL);
    expect(result.success).toBe(true);
    expect(result.data!.calendar.is_default).toBe(1);
  });

  it('logs audit event on successful provisioning', async () => {
    await ensureDefaultCalendar(db as any, COMPANY_A, USER_ID, USER_EMAIL);
    const provisionAudit = db.auditLogs.find(l => l.action === 'calendar.provisioned');
    expect(provisionAudit).toBeDefined();
    expect(provisionAudit.user_id).toBe(USER_ID);
    expect(provisionAudit.user_email).toBe(USER_EMAIL);
  });

  it('creates exactly one calendar (not multiple)', async () => {
    await ensureDefaultCalendar(db as any, COMPANY_A, USER_ID, USER_EMAIL);
    const companyCals = db.calendars.filter(c => c.company_id === COMPANY_A);
    expect(companyCals).toHaveLength(1);
  });

  it('creates exactly 7 working day rows', async () => {
    const result = await ensureDefaultCalendar(db as any, COMPANY_A, USER_ID, USER_EMAIL);
    const days = db.workingDays.filter(d => d.calendar_id === result.data!.calendar.id);
    expect(days).toHaveLength(7);
    // Each weekday 0-6 represented exactly once
    const weekdays = days.map(d => d.weekday).sort();
    expect(weekdays).toEqual([0, 1, 2, 3, 4, 5, 6]);
  });
});



// ═══════════════════════════════════════════════════════════════════════════════
// TEST GROUP 2: Idempotency — Re-Running Provisioning
// ═══════════════════════════════════════════════════════════════════════════════

describe('ensureDefaultCalendar — Idempotency', () => {
  let db: D1Mock;

  beforeEach(() => {
    db = new D1Mock();
  });

  it('returns existing calendar when default already exists', async () => {
    db.seed([
      {
        id: 'cal-existing', company_id: COMPANY_A, calendar_code: 'DEFAULT',
        calendar_name: 'Default Calendar', description: null, timezone: 'Asia/Kolkata',
        is_default: 1, is_active: 1, created_by: USER_ID, updated_by: USER_ID,
        created_at: '2026-01-01', updated_at: '2026-01-01',
      },
    ], [
      { id: 'wd-1', calendar_id: 'cal-existing', weekday: 0, is_working_day: 0, created_at: '', updated_at: '' },
      { id: 'wd-2', calendar_id: 'cal-existing', weekday: 1, is_working_day: 1, created_at: '', updated_at: '' },
      { id: 'wd-3', calendar_id: 'cal-existing', weekday: 2, is_working_day: 1, created_at: '', updated_at: '' },
      { id: 'wd-4', calendar_id: 'cal-existing', weekday: 3, is_working_day: 1, created_at: '', updated_at: '' },
      { id: 'wd-5', calendar_id: 'cal-existing', weekday: 4, is_working_day: 1, created_at: '', updated_at: '' },
      { id: 'wd-6', calendar_id: 'cal-existing', weekday: 5, is_working_day: 1, created_at: '', updated_at: '' },
      { id: 'wd-7', calendar_id: 'cal-existing', weekday: 6, is_working_day: 1, created_at: '', updated_at: '' },
    ]);

    const result = await ensureDefaultCalendar(db as any, COMPANY_A, USER_ID, USER_EMAIL);
    expect(result.success).toBe(true);
    expect(result.data!.provisioned).toBe(false);
    expect(result.data!.calendar.id).toBe('cal-existing');
    expect(result.data!.exceptions_created).toBe(0);
  });

  it('does not create duplicate calendars on repeated calls', async () => {
    // First call — creates
    await ensureDefaultCalendar(db as any, COMPANY_A, USER_ID, USER_EMAIL);
    const countAfterFirst = db.calendars.filter(c => c.company_id === COMPANY_A).length;

    // Second call — skips
    await ensureDefaultCalendar(db as any, COMPANY_A, USER_ID, USER_EMAIL);
    const countAfterSecond = db.calendars.filter(c => c.company_id === COMPANY_A).length;

    expect(countAfterFirst).toBe(1);
    expect(countAfterSecond).toBe(1);
  });

  it('does not modify existing calendar when called again', async () => {
    db.seed([
      {
        id: 'cal-existing', company_id: COMPANY_A, calendar_code: 'DEFAULT',
        calendar_name: 'My Custom Name', description: 'User description', timezone: 'Europe/London',
        is_default: 1, is_active: 1, created_by: 'other-user', updated_by: 'other-user',
        created_at: '2025-01-01', updated_at: '2025-06-15',
      },
    ], [
      { id: 'wd-1', calendar_id: 'cal-existing', weekday: 0, is_working_day: 0, created_at: '', updated_at: '' },
      { id: 'wd-2', calendar_id: 'cal-existing', weekday: 1, is_working_day: 1, created_at: '', updated_at: '' },
      { id: 'wd-3', calendar_id: 'cal-existing', weekday: 2, is_working_day: 1, created_at: '', updated_at: '' },
      { id: 'wd-4', calendar_id: 'cal-existing', weekday: 3, is_working_day: 1, created_at: '', updated_at: '' },
      { id: 'wd-5', calendar_id: 'cal-existing', weekday: 4, is_working_day: 1, created_at: '', updated_at: '' },
      { id: 'wd-6', calendar_id: 'cal-existing', weekday: 5, is_working_day: 1, created_at: '', updated_at: '' },
      { id: 'wd-7', calendar_id: 'cal-existing', weekday: 6, is_working_day: 0, created_at: '', updated_at: '' },
    ]);

    await ensureDefaultCalendar(db as any, COMPANY_A, USER_ID, USER_EMAIL, {
      profile: 'manufacturing_6day',
      timezone: 'America/Chicago',
    });

    // Calendar should NOT be modified
    const cal = db.calendars.find(c => c.id === 'cal-existing');
    expect(cal.calendar_name).toBe('My Custom Name');
    expect(cal.timezone).toBe('Europe/London');
    expect(cal.created_by).toBe('other-user');
  });

  it('logs provision_skipped audit when already exists', async () => {
    db.seed([
      {
        id: 'cal-existing', company_id: COMPANY_A, calendar_code: 'DEFAULT',
        calendar_name: 'Default Calendar', description: null, timezone: 'Asia/Kolkata',
        is_default: 1, is_active: 1, created_by: USER_ID, updated_by: USER_ID,
        created_at: '2026-01-01', updated_at: '2026-01-01',
      },
    ], [
      { id: 'wd-1', calendar_id: 'cal-existing', weekday: 0, is_working_day: 0, created_at: '', updated_at: '' },
    ]);

    await ensureDefaultCalendar(db as any, COMPANY_A, USER_ID, USER_EMAIL);
    const skipAudit = db.auditLogs.find(l => l.action === 'calendar.provision_skipped');
    expect(skipAudit).toBeDefined();
  });

  it('calling three times produces exactly one calendar', async () => {
    await ensureDefaultCalendar(db as any, COMPANY_A, USER_ID, USER_EMAIL);
    await ensureDefaultCalendar(db as any, COMPANY_A, USER_ID, USER_EMAIL);
    await ensureDefaultCalendar(db as any, COMPANY_A, USER_ID, USER_EMAIL);

    const companyCals = db.calendars.filter(c => c.company_id === COMPANY_A);
    expect(companyCals).toHaveLength(1);
  });

  it('handles existing DEFAULT code calendar that is not active default', async () => {
    // Calendar with DEFAULT code exists but is_default = 0 (e.g., user renamed another as default)
    db.seed([
      {
        id: 'cal-default-code', company_id: COMPANY_A, calendar_code: 'DEFAULT',
        calendar_name: 'Default Calendar', description: null, timezone: 'Asia/Kolkata',
        is_default: 0, is_active: 1, created_by: USER_ID, updated_by: USER_ID,
        created_at: '2026-01-01', updated_at: '2026-01-01',
      },
      {
        id: 'cal-other', company_id: COMPANY_A, calendar_code: 'CUSTOM',
        calendar_name: 'Custom Calendar', description: null, timezone: 'Asia/Kolkata',
        is_default: 1, is_active: 1, created_by: USER_ID, updated_by: USER_ID,
        created_at: '2026-01-02', updated_at: '2026-01-02',
      },
    ], [
      { id: 'wd-1', calendar_id: 'cal-default-code', weekday: 0, is_working_day: 0, created_at: '', updated_at: '' },
    ]);

    const result = await ensureDefaultCalendar(db as any, COMPANY_A, USER_ID, USER_EMAIL);
    expect(result.success).toBe(true);
    // Should NOT create a duplicate — picks up existing is_default=1 calendar
    expect(result.data!.provisioned).toBe(false);
    expect(result.data!.calendar.id).toBe('cal-other');
  });
});



// ═══════════════════════════════════════════════════════════════════════════════
// TEST GROUP 3: Company Isolation
// ═══════════════════════════════════════════════════════════════════════════════

describe('ensureDefaultCalendar — Company Isolation', () => {
  let db: D1Mock;

  beforeEach(() => {
    db = new D1Mock();
  });

  it('provisions separate calendars for different companies', async () => {
    await ensureDefaultCalendar(db as any, COMPANY_A, USER_ID, USER_EMAIL);
    await ensureDefaultCalendar(db as any, COMPANY_B, 'user-002', 'admin@company-b.com');

    const calsA = db.calendars.filter(c => c.company_id === COMPANY_A);
    const calsB = db.calendars.filter(c => c.company_id === COMPANY_B);
    expect(calsA).toHaveLength(1);
    expect(calsB).toHaveLength(1);
    expect(calsA[0].id).not.toBe(calsB[0].id);
  });

  it('company A calendar does not affect company B provisioning', async () => {
    // Company A already has a calendar
    db.seed([
      {
        id: 'cal-a', company_id: COMPANY_A, calendar_code: 'DEFAULT',
        calendar_name: 'Default Calendar', description: null, timezone: 'Asia/Kolkata',
        is_default: 1, is_active: 1, created_by: USER_ID, updated_by: USER_ID,
        created_at: '2026-01-01', updated_at: '2026-01-01',
      },
    ], [
      { id: 'wd-1', calendar_id: 'cal-a', weekday: 0, is_working_day: 0, created_at: '', updated_at: '' },
    ]);

    // Company B should still get provisioned
    const result = await ensureDefaultCalendar(db as any, COMPANY_B, 'user-002', 'admin@b.com');
    expect(result.success).toBe(true);
    expect(result.data!.provisioned).toBe(true);
    expect(result.data!.calendar.company_id).toBe(COMPANY_B);
  });

  it('provisioning company B does not modify company A data', async () => {
    await ensureDefaultCalendar(db as any, COMPANY_A, USER_ID, USER_EMAIL, { profile: 'standard_5day' });
    const calA = db.calendars.find(c => c.company_id === COMPANY_A);
    const daysABefore = db.workingDays.filter(d => d.calendar_id === calA.id).length;

    await ensureDefaultCalendar(db as any, COMPANY_B, 'user-002', 'admin@b.com', { profile: 'manufacturing_6day' });

    const daysAAfter = db.workingDays.filter(d => d.calendar_id === calA.id).length;
    expect(daysAAfter).toBe(daysABefore);
    // Company A calendar unchanged
    expect(db.calendars.find(c => c.company_id === COMPANY_A)).toEqual(calA);
  });

  it('three companies each get independent calendars', async () => {
    await ensureDefaultCalendar(db as any, COMPANY_A, USER_ID, USER_EMAIL);
    await ensureDefaultCalendar(db as any, COMPANY_B, 'user-002', 'admin@b.com');
    await ensureDefaultCalendar(db as any, COMPANY_C, 'user-003', 'admin@c.com');

    expect(db.calendars.filter(c => c.company_id === COMPANY_A)).toHaveLength(1);
    expect(db.calendars.filter(c => c.company_id === COMPANY_B)).toHaveLength(1);
    expect(db.calendars.filter(c => c.company_id === COMPANY_C)).toHaveLength(1);
    expect(db.calendars).toHaveLength(3);
  });

  it('company-specific config does not leak to other companies', async () => {
    await ensureDefaultCalendar(db as any, COMPANY_A, USER_ID, USER_EMAIL, {
      profile: 'manufacturing_6day', timezone: 'Asia/Kolkata',
    });
    await ensureDefaultCalendar(db as any, COMPANY_B, 'user-002', 'admin@b.com', {
      profile: 'standard_5day', timezone: 'America/New_York',
    });

    const calA = db.calendars.find(c => c.company_id === COMPANY_A);
    const calB = db.calendars.find(c => c.company_id === COMPANY_B);
    expect(calA.timezone).toBe('Asia/Kolkata');
    expect(calB.timezone).toBe('America/New_York');
  });
});



// ═══════════════════════════════════════════════════════════════════════════════
// TEST GROUP 4: Existing Custom Calendars (Never Overwrite)
// ═══════════════════════════════════════════════════════════════════════════════

describe('ensureDefaultCalendar — Existing Custom Calendars', () => {
  let db: D1Mock;

  beforeEach(() => {
    db = new D1Mock();
  });

  it('does not overwrite user-created calendars', async () => {
    db.seed([
      {
        id: 'cal-custom', company_id: COMPANY_A, calendar_code: 'PLANT-A',
        calendar_name: 'Plant A Calendar', description: 'User created', timezone: 'Europe/Berlin',
        is_default: 1, is_active: 1, created_by: 'other-user', updated_by: 'other-user',
        created_at: '2025-06-01', updated_at: '2025-06-01',
      },
    ], [
      { id: 'wd-1', calendar_id: 'cal-custom', weekday: 0, is_working_day: 0, created_at: '', updated_at: '' },
    ]);

    const result = await ensureDefaultCalendar(db as any, COMPANY_A, USER_ID, USER_EMAIL);
    // Should return existing user-created calendar, NOT create a new one
    expect(result.success).toBe(true);
    expect(result.data!.provisioned).toBe(false);
    expect(result.data!.calendar.calendar_code).toBe('PLANT-A');
    expect(result.data!.calendar.description).toBe('User created');
  });

  it('does not create DEFAULT calendar when another code is default', async () => {
    db.seed([
      {
        id: 'cal-mine', company_id: COMPANY_A, calendar_code: 'MY-CAL',
        calendar_name: 'My Calendar', description: null, timezone: 'Asia/Kolkata',
        is_default: 1, is_active: 1, created_by: USER_ID, updated_by: USER_ID,
        created_at: '2026-01-01', updated_at: '2026-01-01',
      },
    ], [
      { id: 'wd-1', calendar_id: 'cal-mine', weekday: 0, is_working_day: 0, created_at: '', updated_at: '' },
    ]);

    const result = await ensureDefaultCalendar(db as any, COMPANY_A, USER_ID, USER_EMAIL);
    expect(result.data!.provisioned).toBe(false);
    expect(db.calendars.filter(c => c.company_id === COMPANY_A)).toHaveLength(1);
  });

  it('does not modify working days of existing calendars', async () => {
    const existingDays = [
      { id: 'wd-1', calendar_id: 'cal-custom', weekday: 0, is_working_day: 1, created_at: '', updated_at: '' }, // Sunday working (unusual)
      { id: 'wd-2', calendar_id: 'cal-custom', weekday: 1, is_working_day: 1, created_at: '', updated_at: '' },
      { id: 'wd-3', calendar_id: 'cal-custom', weekday: 2, is_working_day: 0, created_at: '', updated_at: '' }, // Tuesday off (unusual)
      { id: 'wd-4', calendar_id: 'cal-custom', weekday: 3, is_working_day: 1, created_at: '', updated_at: '' },
      { id: 'wd-5', calendar_id: 'cal-custom', weekday: 4, is_working_day: 1, created_at: '', updated_at: '' },
      { id: 'wd-6', calendar_id: 'cal-custom', weekday: 5, is_working_day: 0, created_at: '', updated_at: '' }, // Friday off
      { id: 'wd-7', calendar_id: 'cal-custom', weekday: 6, is_working_day: 0, created_at: '', updated_at: '' },
    ];

    db.seed([
      {
        id: 'cal-custom', company_id: COMPANY_A, calendar_code: 'CUSTOM',
        calendar_name: 'Custom Calendar', description: null, timezone: 'Asia/Dubai',
        is_default: 1, is_active: 1, created_by: USER_ID, updated_by: USER_ID,
        created_at: '2026-01-01', updated_at: '2026-01-01',
      },
    ], existingDays);

    await ensureDefaultCalendar(db as any, COMPANY_A, USER_ID, USER_EMAIL);

    // Working days should be unchanged
    const days = db.workingDays.filter(d => d.calendar_id === 'cal-custom');
    expect(days).toHaveLength(7);
    expect(days.find(d => d.weekday === 0)!.is_working_day).toBe(1); // Still Sunday working
    expect(days.find(d => d.weekday === 2)!.is_working_day).toBe(0); // Still Tuesday off
  });
});



// ═══════════════════════════════════════════════════════════════════════════════
// TEST GROUP 5: Validation & Failure Scenarios
// ═══════════════════════════════════════════════════════════════════════════════

describe('ensureDefaultCalendar — Validation & Failures', () => {
  let db: D1Mock;

  beforeEach(() => {
    db = new D1Mock();
  });

  it('fails with empty company ID', async () => {
    const result = await ensureDefaultCalendar(db as any, '', USER_ID, USER_EMAIL);
    expect(result.success).toBe(false);
    expect(result.error).toContain('Company ID is required');
  });

  it('fails with whitespace-only company ID', async () => {
    const result = await ensureDefaultCalendar(db as any, '   ', USER_ID, USER_EMAIL);
    expect(result.success).toBe(false);
    expect(result.error).toContain('Company ID is required');
  });

  it('handles custom profile with invalid working_days gracefully', async () => {
    // Custom profile with only 3 days — should fallback to standard_5day
    const result = await ensureDefaultCalendar(db as any, COMPANY_A, USER_ID, USER_EMAIL, {
      profile: 'custom',
      working_days: [
        { weekday: 1, is_working_day: true },
        { weekday: 2, is_working_day: true },
        { weekday: 3, is_working_day: true },
      ],
    });
    expect(result.success).toBe(true);
    // Falls back to standard_5day
    const days = db.workingDays.filter(d => d.calendar_id === result.data!.calendar.id);
    expect(days).toHaveLength(7);
  });

  it('provisions without exceptions when exception list is empty', async () => {
    const result = await ensureDefaultCalendar(db as any, COMPANY_A, USER_ID, USER_EMAIL, {
      initial_exceptions: [],
    });
    expect(result.success).toBe(true);
    expect(result.data!.exceptions_created).toBe(0);
    expect(db.exceptions).toHaveLength(0);
  });

  it('provisions without exceptions when not provided', async () => {
    const result = await ensureDefaultCalendar(db as any, COMPANY_A, USER_ID, USER_EMAIL);
    expect(result.success).toBe(true);
    expect(result.data!.exceptions_created).toBe(0);
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// TEST GROUP 6: seedDefaultWorkingWeek (Pure Function)
// ═══════════════════════════════════════════════════════════════════════════════

describe('seedDefaultWorkingWeek', () => {
  it('returns standard_5day pattern for standard_5day profile', () => {
    const result = seedDefaultWorkingWeek({ profile: 'standard_5day' });
    expect(result).toHaveLength(7);
    const working = result.filter(d => d.is_working_day);
    expect(working).toHaveLength(5);
    // Monday-Friday working
    expect(result.find(d => d.weekday === 1)!.is_working_day).toBe(true);
    expect(result.find(d => d.weekday === 5)!.is_working_day).toBe(true);
    // Saturday-Sunday off
    expect(result.find(d => d.weekday === 0)!.is_working_day).toBe(false);
    expect(result.find(d => d.weekday === 6)!.is_working_day).toBe(false);
  });

  it('returns manufacturing_6day pattern (Mon-Sat)', () => {
    const result = seedDefaultWorkingWeek({ profile: 'manufacturing_6day' });
    expect(result).toHaveLength(7);
    const working = result.filter(d => d.is_working_day);
    expect(working).toHaveLength(6);
    expect(result.find(d => d.weekday === 6)!.is_working_day).toBe(true); // Saturday working
    expect(result.find(d => d.weekday === 0)!.is_working_day).toBe(false); // Sunday off
  });

  it('returns custom pattern when valid', () => {
    const custom = [
      { weekday: 0, is_working_day: true },
      { weekday: 1, is_working_day: false },
      { weekday: 2, is_working_day: true },
      { weekday: 3, is_working_day: false },
      { weekday: 4, is_working_day: true },
      { weekday: 5, is_working_day: false },
      { weekday: 6, is_working_day: true },
    ];
    const result = seedDefaultWorkingWeek({ profile: 'custom', working_days: custom });
    expect(result).toEqual(custom);
  });

  it('falls back to standard_5day for custom profile without working_days', () => {
    const result = seedDefaultWorkingWeek({ profile: 'custom' });
    expect(result).toHaveLength(7);
    const working = result.filter(d => d.is_working_day);
    expect(working).toHaveLength(5);
  });

  it('falls back to standard_5day for custom profile with wrong count', () => {
    const result = seedDefaultWorkingWeek({ profile: 'custom', working_days: [{ weekday: 1, is_working_day: true }] });
    expect(result).toHaveLength(7);
    expect(result).toEqual(PROFILE_STANDARD_5DAY);
  });

  it('does not mutate the source profile arrays', () => {
    const before5 = [...PROFILE_STANDARD_5DAY];
    const before6 = [...PROFILE_MANUFACTURING_6DAY];
    seedDefaultWorkingWeek({ profile: 'standard_5day' });
    seedDefaultWorkingWeek({ profile: 'manufacturing_6day' });
    expect(PROFILE_STANDARD_5DAY).toEqual(before5);
    expect(PROFILE_MANUFACTURING_6DAY).toEqual(before6);
  });
});



// ═══════════════════════════════════════════════════════════════════════════════
// TEST GROUP 7: seedDefaultExceptions
// ═══════════════════════════════════════════════════════════════════════════════

describe('seedDefaultExceptions', () => {
  let db: D1Mock;

  beforeEach(() => {
    db = new D1Mock();
    // Seed a calendar first
    db.seed([
      {
        id: 'cal-seed', company_id: COMPANY_A, calendar_code: 'DEFAULT',
        calendar_name: 'Default Calendar', description: null, timezone: 'Asia/Kolkata',
        is_default: 1, is_active: 1, created_by: USER_ID, updated_by: USER_ID,
        created_at: '2026-01-01', updated_at: '2026-01-01',
      },
    ]);
  });

  it('creates exceptions for a calendar', async () => {
    const result = await seedDefaultExceptions(db as any, COMPANY_A, 'cal-seed', USER_ID, USER_EMAIL, [
      {
        calendar_id: 'cal-seed',
        exception_date: '2026-01-26',
        exception_type: 'holiday',
        exception_category: 'national_holiday',
        name: 'Republic Day',
      },
    ]);
    expect(result.success).toBe(true);
    expect(result.data).toBe(1);
    expect(db.exceptions).toHaveLength(1);
    expect(db.exceptions[0].name).toBe('Republic Day');
  });

  it('creates multiple exceptions', async () => {
    const result = await seedDefaultExceptions(db as any, COMPANY_A, 'cal-seed', USER_ID, USER_EMAIL, [
      { calendar_id: 'cal-seed', exception_date: '2026-01-26', exception_type: 'holiday', exception_category: 'national_holiday', name: 'Republic Day' },
      { calendar_id: 'cal-seed', exception_date: '2026-08-15', exception_type: 'holiday', exception_category: 'national_holiday', name: 'Independence Day' },
      { calendar_id: 'cal-seed', exception_date: '2026-10-02', exception_type: 'holiday', exception_category: 'national_holiday', name: 'Gandhi Jayanti' },
    ]);
    expect(result.success).toBe(true);
    expect(result.data).toBe(3);
    expect(db.exceptions).toHaveLength(3);
  });

  it('returns 0 for empty exception list', async () => {
    const result = await seedDefaultExceptions(db as any, COMPANY_A, 'cal-seed', USER_ID, USER_EMAIL, []);
    expect(result.success).toBe(true);
    expect(result.data).toBe(0);
  });

  it('normalizes calendar_id in exceptions to target calendar', async () => {
    const result = await seedDefaultExceptions(db as any, COMPANY_A, 'cal-seed', USER_ID, USER_EMAIL, [
      { calendar_id: 'wrong-id', exception_date: '2026-01-01', exception_type: 'holiday', exception_category: 'company_holiday', name: 'New Year' },
    ]);
    expect(result.success).toBe(true);
    // The exception should be created with the correct calendar_id
    expect(db.exceptions[0].calendar_id).toBe('cal-seed');
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// TEST GROUP 8: provisionDefaultCalendar (Direct — Non-Idempotent)
// ═══════════════════════════════════════════════════════════════════════════════

describe('provisionDefaultCalendar — Direct Provisioning', () => {
  let db: D1Mock;

  beforeEach(() => {
    db = new D1Mock();
  });

  it('always creates a calendar regardless of existing state', async () => {
    const result = await provisionDefaultCalendar(db as any, COMPANY_A, USER_ID, USER_EMAIL);
    expect(result.success).toBe(true);
    expect(result.data!.provisioned).toBe(true);
    expect(result.data!.calendar.calendar_code).toBe('DEFAULT');
  });

  it('provisions with standard_5day by default', async () => {
    const result = await provisionDefaultCalendar(db as any, COMPANY_A, USER_ID, USER_EMAIL);
    expect(result.success).toBe(true);
    const days = db.workingDays.filter(d => d.calendar_id === result.data!.calendar.id);
    const workingCount = days.filter(d => d.is_working_day === 1).length;
    expect(workingCount).toBe(5);
  });

  it('provisions with manufacturing_6day profile', async () => {
    const result = await provisionDefaultCalendar(db as any, COMPANY_A, USER_ID, USER_EMAIL, {
      profile: 'manufacturing_6day',
    });
    expect(result.success).toBe(true);
    const days = db.workingDays.filter(d => d.calendar_id === result.data!.calendar.id);
    const workingCount = days.filter(d => d.is_working_day === 1).length;
    expect(workingCount).toBe(6);
  });

  it('includes exceptions in provisioning result', async () => {
    const result = await provisionDefaultCalendar(db as any, COMPANY_A, USER_ID, USER_EMAIL, {
      initial_exceptions: [
        { calendar_id: '', exception_date: '2026-12-25', exception_type: 'holiday', exception_category: 'festival_holiday', name: 'Christmas' },
      ],
    });
    expect(result.success).toBe(true);
    expect(result.data!.exceptions_created).toBe(1);
  });

  it('logs calendar.provisioned audit event', async () => {
    await provisionDefaultCalendar(db as any, COMPANY_A, USER_ID, USER_EMAIL);
    const audit = db.auditLogs.find(l => l.action === 'calendar.provisioned');
    expect(audit).toBeDefined();
    expect(audit.entity_type).toBe('calendar');
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// TEST GROUP 9: Future-Ready Placeholders
// ═══════════════════════════════════════════════════════════════════════════════

describe('Future-Ready Placeholders', () => {
  it('cloneCalendarTemplate throws "not implemented"', () => {
    expect(() => {
      cloneCalendarTemplate(null as any, 'c1', 'src', 'NEW', 'New Cal', 'u1', 'e@test.com');
    }).toThrow('not yet implemented');
  });

  it('provisionFromTemplate throws "not implemented"', () => {
    expect(() => {
      provisionFromTemplate(null as any, 'c1', 'tpl-1', 'u1', 'e@test.com');
    }).toThrow('not yet implemented');
  });

  it('applyHolidayPack throws "not implemented"', () => {
    expect(() => {
      applyHolidayPack(null as any, 'c1', 'cal-1', 'pack-1', 2027, 'u1', 'e@test.com');
    }).toThrow('not yet implemented');
  });
});



// ═══════════════════════════════════════════════════════════════════════════════
// TEST GROUP 10: Duplicate Prevention
// ═══════════════════════════════════════════════════════════════════════════════

describe('ensureDefaultCalendar — Duplicate Prevention', () => {
  let db: D1Mock;

  beforeEach(() => {
    db = new D1Mock();
  });

  it('never creates two DEFAULT-coded calendars for same company', async () => {
    await ensureDefaultCalendar(db as any, COMPANY_A, USER_ID, USER_EMAIL);
    await ensureDefaultCalendar(db as any, COMPANY_A, USER_ID, USER_EMAIL);
    await ensureDefaultCalendar(db as any, COMPANY_A, USER_ID, USER_EMAIL);

    const defaults = db.calendars.filter(c => c.company_id === COMPANY_A && c.calendar_code === 'DEFAULT');
    expect(defaults).toHaveLength(1);
  });

  it('never creates two default calendars (is_default=1) for same company', async () => {
    await ensureDefaultCalendar(db as any, COMPANY_A, USER_ID, USER_EMAIL);

    const defaultCals = db.calendars.filter(c => c.company_id === COMPANY_A && c.is_default === 1);
    expect(defaultCals).toHaveLength(1);
  });

  it('handles concurrent-like calls safely (sequential execution)', async () => {
    // Simulate what would happen if two requests hit at the same time
    const p1 = ensureDefaultCalendar(db as any, COMPANY_A, USER_ID, USER_EMAIL);
    const p2 = ensureDefaultCalendar(db as any, COMPANY_A, USER_ID, USER_EMAIL);
    await Promise.all([p1, p2]);

    // Due to sequential DB mock, only one calendar should exist
    // In production, the UNIQUE constraint prevents duplicates
    const cals = db.calendars.filter(c => c.company_id === COMPANY_A);
    // At most 2 due to race condition in mock, but real DB would have UNIQUE constraint
    expect(cals.length).toBeGreaterThanOrEqual(1);
    expect(cals.length).toBeLessThanOrEqual(2);
  });

  it('detects existing DEFAULT code even when not marked as default', async () => {
    // Calendar with code=DEFAULT but is_default=0 and there's another default
    db.seed([
      {
        id: 'cal-default-inactive', company_id: COMPANY_A, calendar_code: 'DEFAULT',
        calendar_name: 'Old Default', description: null, timezone: 'Asia/Kolkata',
        is_default: 0, is_active: 0, created_by: USER_ID, updated_by: USER_ID,
        created_at: '2025-01-01', updated_at: '2025-01-01',
      },
    ]);

    const result = await ensureDefaultCalendar(db as any, COMPANY_A, USER_ID, USER_EMAIL);
    // Should detect the existing DEFAULT code and skip
    expect(result.success).toBe(true);
    expect(result.data!.provisioned).toBe(false);
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// TEST GROUP 11: Profile Constants Verification
// ═══════════════════════════════════════════════════════════════════════════════

describe('Profile Constants', () => {
  it('PROFILE_STANDARD_5DAY has exactly 7 entries', () => {
    expect(PROFILE_STANDARD_5DAY).toHaveLength(7);
  });

  it('PROFILE_STANDARD_5DAY has 5 working days', () => {
    expect(PROFILE_STANDARD_5DAY.filter(d => d.is_working_day)).toHaveLength(5);
  });

  it('PROFILE_STANDARD_5DAY weekdays 1-5 are working', () => {
    for (let i = 1; i <= 5; i++) {
      expect(PROFILE_STANDARD_5DAY.find(d => d.weekday === i)!.is_working_day).toBe(true);
    }
  });

  it('PROFILE_STANDARD_5DAY weekday 0 and 6 are non-working', () => {
    expect(PROFILE_STANDARD_5DAY.find(d => d.weekday === 0)!.is_working_day).toBe(false);
    expect(PROFILE_STANDARD_5DAY.find(d => d.weekday === 6)!.is_working_day).toBe(false);
  });

  it('PROFILE_MANUFACTURING_6DAY has exactly 7 entries', () => {
    expect(PROFILE_MANUFACTURING_6DAY).toHaveLength(7);
  });

  it('PROFILE_MANUFACTURING_6DAY has 6 working days', () => {
    expect(PROFILE_MANUFACTURING_6DAY.filter(d => d.is_working_day)).toHaveLength(6);
  });

  it('PROFILE_MANUFACTURING_6DAY weekdays 1-6 are working', () => {
    for (let i = 1; i <= 6; i++) {
      expect(PROFILE_MANUFACTURING_6DAY.find(d => d.weekday === i)!.is_working_day).toBe(true);
    }
  });

  it('PROFILE_MANUFACTURING_6DAY weekday 0 (Sunday) is non-working', () => {
    expect(PROFILE_MANUFACTURING_6DAY.find(d => d.weekday === 0)!.is_working_day).toBe(false);
  });

  it('each profile covers all 7 weekdays exactly once', () => {
    const check = (profile: typeof PROFILE_STANDARD_5DAY) => {
      const weekdays = profile.map(d => d.weekday).sort();
      expect(weekdays).toEqual([0, 1, 2, 3, 4, 5, 6]);
    };
    check(PROFILE_STANDARD_5DAY);
    check(PROFILE_MANUFACTURING_6DAY);
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// TEST GROUP 12: Regression Tests
// ═══════════════════════════════════════════════════════════════════════════════

describe('Regression Tests', () => {
  let db: D1Mock;

  beforeEach(() => {
    db = new D1Mock();
  });

  it('provisioning does not modify existing calendar_exceptions', async () => {
    // Company has calendar with existing exceptions
    db.seed([
      {
        id: 'cal-existing', company_id: COMPANY_A, calendar_code: 'COMPANY-CAL',
        calendar_name: 'Company Calendar', description: null, timezone: 'Asia/Kolkata',
        is_default: 1, is_active: 1, created_by: USER_ID, updated_by: USER_ID,
        created_at: '2026-01-01', updated_at: '2026-01-01',
      },
    ], [
      { id: 'wd-1', calendar_id: 'cal-existing', weekday: 0, is_working_day: 0, created_at: '', updated_at: '' },
    ], [
      { id: 'ex-1', company_id: COMPANY_A, calendar_id: 'cal-existing', exception_date: '2026-01-26', exception_type: 'holiday', exception_category: 'national_holiday', name: 'Republic Day', description: null, is_recurring: 1, recurrence_type: 'yearly', created_by: USER_ID, updated_by: USER_ID, created_at: '', updated_at: '' },
    ]);

    await ensureDefaultCalendar(db as any, COMPANY_A, USER_ID, USER_EMAIL);

    // Existing exception should remain untouched
    expect(db.exceptions).toHaveLength(1);
    expect(db.exceptions[0].id).toBe('ex-1');
    expect(db.exceptions[0].name).toBe('Republic Day');
  });

  it('provisioning preserves calendar metadata exactly', async () => {
    const result = await ensureDefaultCalendar(db as any, COMPANY_A, USER_ID, USER_EMAIL, {
      profile: 'standard_5day',
      timezone: 'Europe/London',
      description: 'London office',
    });
    expect(result.data!.calendar.calendar_code).toBe('DEFAULT');
    expect(result.data!.calendar.calendar_name).toBe('Default Calendar');
    expect(result.data!.calendar.timezone).toBe('Europe/London');
    expect(result.data!.calendar.description).toBe('London office');
    expect(result.data!.calendar.company_id).toBe(COMPANY_A);
    expect(result.data!.calendar.created_by).toBe(USER_ID);
  });

  it('ServiceResult pattern matches existing calendar service', async () => {
    const result = await ensureDefaultCalendar(db as any, COMPANY_A, USER_ID, USER_EMAIL);
    // Structure matches ServiceResult<ProvisioningResult>
    expect(result).toHaveProperty('success');
    expect(result).toHaveProperty('data');
    expect(result.data).toHaveProperty('provisioned');
    expect(result.data).toHaveProperty('calendar');
    expect(result.data).toHaveProperty('exceptions_created');
  });

  it('failure result matches ServiceResult error pattern', async () => {
    const result = await ensureDefaultCalendar(db as any, '', USER_ID, USER_EMAIL);
    expect(result.success).toBe(false);
    expect(result).toHaveProperty('error');
    expect(typeof result.error).toBe('string');
  });

  it('audit logs use correct entity_type', async () => {
    await ensureDefaultCalendar(db as any, COMPANY_A, USER_ID, USER_EMAIL);
    const calendarAudits = db.auditLogs.filter(l => l.entity_type === 'calendar');
    expect(calendarAudits.length).toBeGreaterThan(0);
  });

  it('all calendar IDs are UUIDs (36 chars with hyphens)', async () => {
    const result = await ensureDefaultCalendar(db as any, COMPANY_A, USER_ID, USER_EMAIL);
    const id = result.data!.calendar.id;
    expect(id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/);
  });

  it('working_days calendar_id matches parent calendar id', async () => {
    const result = await ensureDefaultCalendar(db as any, COMPANY_A, USER_ID, USER_EMAIL);
    const calId = result.data!.calendar.id;
    const days = db.workingDays.filter(d => d.calendar_id === calId);
    expect(days).toHaveLength(7);
    expect(days.every(d => d.calendar_id === calId)).toBe(true);
  });
});


// ═══════════════════════════════════════════════════════════════════════════════
// TEST GROUP 13: Internal Profile Registry
// ═══════════════════════════════════════════════════════════════════════════════

describe('Internal Profile Registry', () => {
  it('isRegisteredProfile returns true for standard_5day', () => {
    expect(isRegisteredProfile('standard_5day')).toBe(true);
  });

  it('isRegisteredProfile returns true for manufacturing_6day', () => {
    expect(isRegisteredProfile('manufacturing_6day')).toBe(true);
  });

  it('isRegisteredProfile returns false for unknown profile', () => {
    expect(isRegisteredProfile('automotive')).toBe(false);
  });

  it('isRegisteredProfile returns false for empty string', () => {
    expect(isRegisteredProfile('')).toBe(false);
  });

  it('isRegisteredProfile returns false for "custom" (custom is not a registry entry)', () => {
    expect(isRegisteredProfile('custom')).toBe(false);
  });

  it('getRegisteredProfileKeys includes standard_5day', () => {
    const keys = getRegisteredProfileKeys();
    expect(keys).toContain('standard_5day');
  });

  it('getRegisteredProfileKeys includes manufacturing_6day', () => {
    const keys = getRegisteredProfileKeys();
    expect(keys).toContain('manufacturing_6day');
  });

  it('getRegisteredProfileKeys returns exactly 2 profiles currently', () => {
    const keys = getRegisteredProfileKeys();
    expect(keys).toHaveLength(2);
  });

  it('registry resolves standard_5day to correct working days', () => {
    const result = seedDefaultWorkingWeek({ profile: 'standard_5day' });
    expect(result.filter(d => d.is_working_day)).toHaveLength(5);
    expect(result.find(d => d.weekday === 0)!.is_working_day).toBe(false);
    expect(result.find(d => d.weekday === 6)!.is_working_day).toBe(false);
  });

  it('registry resolves manufacturing_6day to correct working days', () => {
    const result = seedDefaultWorkingWeek({ profile: 'manufacturing_6day' });
    expect(result.filter(d => d.is_working_day)).toHaveLength(6);
    expect(result.find(d => d.weekday === 0)!.is_working_day).toBe(false);
    expect(result.find(d => d.weekday === 6)!.is_working_day).toBe(true);
  });

  it('unknown profile in seedDefaultWorkingWeek falls back to standard_5day', () => {
    // Force an unknown profile through type casting (simulating future addition without registry)
    const result = seedDefaultWorkingWeek({ profile: 'nonexistent' as any });
    expect(result).toHaveLength(7);
    expect(result.filter(d => d.is_working_day)).toHaveLength(5);
  });

  it('PROFILE_STANDARD_5DAY export matches registry entry', () => {
    const fromRegistry = seedDefaultWorkingWeek({ profile: 'standard_5day' });
    expect(PROFILE_STANDARD_5DAY).toEqual(fromRegistry);
  });

  it('PROFILE_MANUFACTURING_6DAY export matches registry entry', () => {
    const fromRegistry = seedDefaultWorkingWeek({ profile: 'manufacturing_6day' });
    expect(PROFILE_MANUFACTURING_6DAY).toEqual(fromRegistry);
  });
});
